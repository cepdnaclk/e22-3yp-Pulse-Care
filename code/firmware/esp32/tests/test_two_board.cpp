/**
 * @file test_two_board.cpp
 * @brief Host-side C++17 unit and integration tests for the two-ESP32
 *        architecture (SpO2 sim, binary packet protocol, fault-injecting
 *        transport, AcquisitionBoard, and ProcessingBoard).
 */

#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <limits>

#include "acquisition_board.hpp"
#include "ad8232_sim.hpp"
#include "mpu6050_sim.hpp"
#include "packet_protocol.hpp"
#include "processing_board.hpp"
#include "spo2_driver.hpp"
#include "spo2_sim.hpp"
#include "transport.hpp"

namespace {

int g_failures = 0;

void check(bool condition, const char* message) {
    if (!condition) {
        std::fprintf(stderr, "FAIL: %s\n", message);
        ++g_failures;
    }
}

void test_spo2_driver_and_simulator() {
    pulse_care::GenericSpo2Driver hw_stub{};
    pulse_care::Spo2Reading out{};
    check(!hw_stub.is_simulated(), "GenericSpo2Driver reports not simulated");
    check(hw_stub.init() == pulse_care::SensorStatus::ERR_NOT_IMPLEMENTED,
          "GenericSpo2Driver init returns ERR_NOT_IMPLEMENTED");
    check(hw_stub.read(0ULL, out) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "GenericSpo2Driver read before init fails");

    pulse_care::Spo2SimConfig cfg{};
    cfg.nominal_spo2_percent = 97.5f;
    cfg.nominal_pulse_rate_bpm = 74.0f;
    cfg.spo2_noise_std = 0.0f;
    cfg.pulse_noise_std = 0.0f;
    cfg.include_pulse_rate = true;
    pulse_care::SimulatedSpo2Sensor sim(cfg);

    check(sim.is_simulated(), "SimulatedSpo2Sensor reports simulated");
    check(sim.read(0ULL, out) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "SimulatedSpo2Sensor read before init fails");
    check(sim.init() == pulse_care::SensorStatus::OK,
          "SimulatedSpo2Sensor init succeeds");

    check(sim.read(0ULL, out) == pulse_care::SensorStatus::OK,
          "SimulatedSpo2Sensor read succeeds");
    check(out.valid && out.is_simulated && out.pulse_rate_valid,
          "SimulatedSpo2Sensor flags valid, is_simulated, pulse_rate_valid");
    check(std::fabs(out.spo2_percent - 97.5f) < 0.01f,
          "SimulatedSpo2Sensor outputs configured nominal SpO2 at t=0");
    check(std::fabs(out.pulse_rate_bpm - 76.0f) < 0.01f,
          "SimulatedSpo2Sensor outputs expected pulse rate at t=0");
    std::printf("REF_CPP_SPO2_T0=%.6f\n", static_cast<double>(out.spo2_percent));

    sim.set_include_pulse_rate(false);
    check(sim.read(1000000ULL, out) == pulse_care::SensorStatus::OK &&
              !out.pulse_rate_valid,
          "SimulatedSpo2Sensor handles disabled pulse rate");

    sim.set_sensor_valid(false);
    check(sim.read(2000000ULL, out) == pulse_care::SensorStatus::OK &&
              !out.valid && out.is_simulated,
          "SimulatedSpo2Sensor handles invalid flag while keeping is_simulated");

    pulse_care::Spo2SimConfig bad{};
    bad.nominal_spo2_percent = 120.0f;
    pulse_care::SimulatedSpo2Sensor bad_sim(bad);
    check(bad_sim.init() == pulse_care::SensorStatus::ERR_INVALID_ARG,
          "SimulatedSpo2Sensor rejects out-of-range SpO2");
}

void test_packet_protocol_roundtrip_and_integrity() {
    pulse_care::TelemetryPacket pkt{};
    pkt.version = pulse_care::kProtocolVersion;
    pkt.sequence_id = 42U;
    pkt.packet_timestamp_us = 1234567ULL;
    pkt.is_simulated = true;

    pkt.has_ecg = true;
    pkt.ecg.timestamp_us = 1234000ULL;
    pkt.ecg.ecg_mv = 0.875f;
    pkt.ecg.raw_adc = 2590U;
    pkt.ecg.lead_off = false;
    pkt.ecg.valid = true;

    pkt.has_accel = true;
    pkt.accel.timestamp_us = 1230000ULL;
    pkt.accel.ax_g = -0.12f;
    pkt.accel.ay_g = 0.34f;
    pkt.accel.az_g = 0.98f;
    pkt.accel.valid = true;

    pkt.has_spo2 = true;
    pkt.spo2.timestamp_us = 1000000ULL;
    pkt.spo2.spo2_percent = 98.2f;
    pkt.spo2.pulse_rate_bpm = 71.5f;
    pkt.spo2.pulse_rate_valid = true;
    pkt.spo2.valid = true;
    pkt.spo2.is_simulated = true;

    std::array<uint8_t, pulse_care::kPacketFrameSize> frame{};
    std::size_t len = 0U;
    check(pulse_care::encode_telemetry_packet(pkt, frame.data(), frame.size(), len) ==
              pulse_care::SensorStatus::OK,
          "Packet encode succeeds");
    check(len == 70U, "Packet wire size is 70 bytes");

    const uint16_t crc = pulse_care::compute_crc16_ccitt(frame.data(), len - 2U);
    std::printf("REF_CPP_PACKET_CRC16=0x%04X\n", static_cast<unsigned int>(crc));

    pulse_care::TelemetryPacket decoded{};
    check(pulse_care::decode_telemetry_packet(frame.data(), len, decoded) ==
              pulse_care::SensorStatus::OK,
          "Packet decode succeeds");
    check(decoded.sequence_id == 42U, "Decoded sequence_id matches");
    check(decoded.packet_timestamp_us == 1234567ULL, "Decoded packet timestamp matches");
    check(decoded.ecg.timestamp_us == 1234000ULL &&
              decoded.accel.timestamp_us == 1230000ULL &&
              decoded.spo2.timestamp_us == 1000000ULL,
          "Independent sensor timestamps preserved");
    check(decoded.has_ecg && decoded.has_accel && decoded.has_spo2 && decoded.is_simulated,
          "Presence and simulated flags preserved");
    check(std::fabs(decoded.ecg.ecg_mv - 0.875f) < 1e-6f &&
              decoded.ecg.raw_adc == 2590U,
          "ECG fields preserved");
    check(std::fabs(decoded.spo2.spo2_percent - 98.2f) < 1e-4f &&
              decoded.spo2.pulse_rate_valid,
          "SpO2 and pulse-rate fields preserved");

    // Partial presence packet (ECG only, no accel/SpO2).
    pulse_care::TelemetryPacket ecg_only{};
    ecg_only.sequence_id = 43U;
    ecg_only.packet_timestamp_us = 1238000ULL;
    ecg_only.has_ecg = true;
    ecg_only.ecg.timestamp_us = 1238000ULL;
    ecg_only.ecg.ecg_mv = 0.1f;
    ecg_only.ecg.valid = true;
    check(pulse_care::encode_telemetry_packet(ecg_only, frame.data(), frame.size(), len) ==
              pulse_care::SensorStatus::OK &&
              pulse_care::decode_telemetry_packet(frame.data(), len, decoded) ==
              pulse_care::SensorStatus::OK &&
              decoded.has_ecg && !decoded.has_accel && !decoded.has_spo2,
          "Partial ECG-only packet preserves absence flags");

    // Corrupted payload triggers CRC mismatch.
    frame[26] ^= 0x55U;
    check(pulse_care::decode_telemetry_packet(frame.data(), len, decoded) ==
              pulse_care::SensorStatus::ERR_CRC_MISMATCH,
          "Corrupted frame fails CRC check");

    // Bad length, bad sync, bad version.
    check(pulse_care::decode_telemetry_packet(frame.data(), 10U, decoded) ==
              pulse_care::SensorStatus::ERR_INVALID_PACKET,
          "Truncated frame rejected");
    frame[26] ^= 0x55U;
    frame[0] = 0x00U;
    check(pulse_care::decode_telemetry_packet(frame.data(), len, decoded) ==
              pulse_care::SensorStatus::ERR_INVALID_PACKET,
          "Bad sync header rejected");

    // Unsupported version rejected on encode.
    pulse_care::TelemetryPacket bad_ver = ecg_only;
    bad_ver.version = 99U;
    check(pulse_care::encode_telemetry_packet(bad_ver, frame.data(), frame.size(), len) ==
              pulse_care::SensorStatus::ERR_UNSUPPORTED_VERSION,
          "Unsupported protocol version rejected");

    // Non-finite float rejected even with valid CRC.
    pulse_care::TelemetryPacket nan_pkt = ecg_only;
    nan_pkt.ecg.ecg_mv = std::numeric_limits<float>::quiet_NaN();
    check(pulse_care::encode_telemetry_packet(nan_pkt, frame.data(), frame.size(), len) ==
              pulse_care::SensorStatus::OK &&
              pulse_care::decode_telemetry_packet(frame.data(), len, decoded) ==
              pulse_care::SensorStatus::ERR_INVALID_PACKET,
          "NaN float in ECG rejected on decode");
}

void test_processing_board_fault_handling() {
    pulse_care::SimulatedTransport transport{};
    transport.init();
    pulse_care::ProcessingBoardConfig cfg{};
    cfg.comm_timeout_us = 100000ULL;
    pulse_care::ProcessingBoard board2(transport, cfg);
    check(board2.init() == pulse_care::SensorStatus::OK, "Board 2 init succeeds");

    auto make_frame = [](uint32_t seq, uint64_t ts_us, bool lead_off, float spo2_pct) {
        pulse_care::TelemetryPacket p{};
        p.sequence_id = seq;
        p.packet_timestamp_us = ts_us;
        p.is_simulated = true;
        p.has_ecg = true;
        p.ecg.timestamp_us = ts_us;
        p.ecg.ecg_mv = 0.25f;
        p.ecg.valid = !lead_off;
        p.ecg.lead_off = lead_off;
        p.has_spo2 = true;
        p.spo2.timestamp_us = ts_us;
        p.spo2.spo2_percent = spo2_pct;
        p.spo2.pulse_rate_bpm = 70.0f;
        p.spo2.pulse_rate_valid = true;
        p.spo2.valid = true;
        p.spo2.is_simulated = true;

        std::array<uint8_t, pulse_care::kPacketFrameSize> buf{};
        std::size_t n = 0U;
        (void)pulse_care::encode_telemetry_packet(p, buf.data(), buf.size(), n);
        return buf;
    };

    const auto f0 = make_frame(0U, 0ULL, false, 98.0f);
    const auto f2 = make_frame(2U, 8000ULL, false, 150.0f);  // gap=1, invalid SpO2 > 100
    const auto f1 = make_frame(1U, 4000ULL, true, 97.0f);    // late out-of-order + lead-off
    const auto f3_bad = [&]() {
        auto tmp = make_frame(3U, 12000ULL, false, 98.0f);
        tmp[20] ^= 0xFFU;
        return tmp;
    }();
    const auto f5 = make_frame(5U, 20000ULL, false, 98.0f);  // missing seq 3 and 4

    check(board2.ingest_frame(f0.data(), f0.size(), 0ULL) == pulse_care::SensorStatus::OK,
          "Ingest seq 0 OK");
    check(board2.ingest_frame(f0.data(), f0.size(), 1000ULL) == pulse_care::SensorStatus::OK,
          "Duplicate seq 0 safely ignored");
    check(board2.ingest_frame(f2.data(), f2.size(), 8000ULL) == pulse_care::SensorStatus::OK,
          "Ingest seq 2 OK (detects gap)");
    check(board2.stats().packets_missing == 1U, "Missing count == 1 before late seq 1");
    check(board2.ingest_frame(f1.data(), f1.size(), 9000ULL) == pulse_care::SensorStatus::OK,
          "Late out-of-order seq 1 accepted");
    check(board2.ingest_frame(f3_bad.data(), f3_bad.size(), 12000ULL) ==
              pulse_care::SensorStatus::ERR_CRC_MISMATCH,
          "Corrupted seq 3 rejected with CRC error");
    check(board2.ingest_frame(f5.data(), f5.size(), 20000ULL) == pulse_care::SensorStatus::OK,
          "Ingest seq 5 OK (detects missing 3 & 4)");

    // Simulate communication timeout interruption.
    board2.check_comm_timeout(200000ULL);

    const pulse_care::ProcessingBoardStats s = board2.stats();
    check(s.packets_duplicate == 1U, "Duplicate count == 1");
    check(s.packets_out_of_order == 1U, "Out-of-order count == 1");
    check(s.packets_corrupted == 1U, "Corrupted count == 1");
    check(s.packets_missing == 2U, "Final missing count == 2 (seq 3 and 4)");
    check(s.lead_off_samples == 1U && s.invalid_ecg_samples == 1U,
          "Lead-off ECG sample tracked as invalid");
    check(s.invalid_spo2_samples == 1U, "Out-of-range SpO2 (150%) flagged invalid");
    check(s.comm_interruptions == 1U && !s.comm_link_ok,
          "Communication interruption detected after timeout");
    check(s.ecg_stored == 4U, "Duplicate & corrupted packets not stored in ECG buffer");
}

void test_end_to_end_two_board_and_overflow() {
    pulse_care::SimulatedEcgSensor ecg{};
    pulse_care::SimulatedMpu6050Sensor accel(
        pulse_care::AccelSimConfig{pulse_care::ActivityMode::WALKING, 0.02f, 4.0f, 101U});
    pulse_care::SimulatedSpo2Sensor spo2{};
    pulse_care::SimulatedTransportConfig tx_cfg{};
    tx_cfg.delay_ticks = 2U;
    pulse_care::SimulatedTransport transport(tx_cfg);

    pulse_care::AcquisitionBoardConfig b1_cfg{};
    b1_cfg.ecg_rate_hz = 250U;
    b1_cfg.accel_rate_hz = 100U;
    b1_cfg.spo2_rate_hz = 1U;
    b1_cfg.is_simulated = true;

    pulse_care::AcquisitionBoard board1(ecg, accel, spo2, transport, b1_cfg);
    pulse_care::ProcessingBoard board2(transport);

    check(board1.init() == pulse_care::SensorStatus::OK, "Board 1 init succeeds");
    check(board2.init() == pulse_care::SensorStatus::OK, "Board 2 init succeeds");

    // Deterministic single-shot faults during run.
    for (uint32_t t_ms = 0U; t_ms <= 2500U; ++t_ms) {
        if (t_ms == 100U) {
            transport.drop_next();
        } else if (t_ms == 200U) {
            transport.duplicate_next();
        } else if (t_ms == 300U) {
            transport.corrupt_next(26U);
        } else if (t_ms == 400U) {
            transport.hold_next_for_reorder();
        }

        const uint64_t now_us = static_cast<uint64_t>(t_ms) * 1000ULL;
        pulse_care::TelemetryPacket pkt{};
        bool sent = false;
        (void)board1.step(now_us, pkt, sent);
        transport.tick();
        std::size_t processed = 0U;
        (void)board2.poll(now_us, processed);
    }

    // Drain remaining delayed frames.
    for (uint32_t extra = 0U; extra < 5U; ++extra) {
        transport.tick();
        std::size_t processed = 0U;
        (void)board2.poll((2501ULL + extra) * 1000ULL, processed);
    }

    const pulse_care::AcquisitionBoardStats b1 = board1.stats();
    const pulse_care::ProcessingBoardStats b2 = board2.stats();

    check(b1.ecg_samples > b1.accel_samples && b1.accel_samples > b1.spo2_samples,
          "Independent sampling rates produced ECG > Accel > SpO2 counts");
    check(b2.packets_duplicate == 1U, "Transport duplicate detected by Board 2");
    check(b2.packets_corrupted == 1U, "Transport corruption detected by Board 2");
    check(b2.packets_out_of_order == 1U, "Transport reorder detected by Board 2");
    check(b2.packets_missing >= 1U, "Transport drop/corruption counted as missing");
    check(b2.ecg_dropped > 0U, "ECG ring buffer overflow tracked after >512 samples");
    check(board2.ecg_buffered_count() == pulse_care::ProcessingBoard::kEcgBufferCapacity,
          "ECG buffer capped at static capacity");

    // Verify nearest accelerometer synchronization lookup.
    const pulse_care::ProcessingSnapshot snap = board2.latest_snapshot();
    check(snap.has_ecg && snap.has_accel && snap.has_spo2,
          "Board 2 latest snapshot has all 3 sensor streams");
    check(snap.spo2.is_simulated, "Reconstructed SpO2 preserves is_simulated=true");

    pulse_care::AccelReading nearest{};
    check(board2.find_nearest_accel(snap.ecg.timestamp_us, nearest),
          "Board 2 finds nearest accel sample for ECG timestamp");
    const uint64_t diff = (nearest.timestamp_us >= snap.ecg.timestamp_us)
                              ? (nearest.timestamp_us - snap.ecg.timestamp_us)
                              : (snap.ecg.timestamp_us - nearest.timestamp_us);
    check(diff <= 10000ULL, "Nearest accel timestamp within one 100 Hz period (10 ms)");
}

}  // namespace

int main() {
    test_spo2_driver_and_simulator();
    test_packet_protocol_roundtrip_and_integrity();
    test_processing_board_fault_handling();
    test_end_to_end_two_board_and_overflow();

    if (g_failures == 0) {
        std::printf("PASS: All two-ESP32 C++ host tests passed.\n");
        return 0;
    }
    std::fprintf(stderr, "FAIL: %d two-board check(s) failed.\n", g_failures);
    return 1;
}
