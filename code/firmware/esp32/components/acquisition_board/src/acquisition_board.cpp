#include "acquisition_board.hpp"

#include <array>

namespace pulse_care {

AcquisitionBoard::AcquisitionBoard(IEcgSensor& ecg_sensor,
                                   IAccelSensor& accel_sensor,
                                   ISpo2Sensor& spo2_sensor,
                                   ITransport& transport,
                                   const AcquisitionBoardConfig& config)
    : ecg_sensor_(ecg_sensor),
      accel_sensor_(accel_sensor),
      spo2_sensor_(spo2_sensor),
      transport_(transport),
      config_(config) {}

SensorStatus AcquisitionBoard::init() {
    if (config_.ecg_rate_hz == 0U ||
        config_.accel_rate_hz == 0U ||
        config_.spo2_rate_hz == 0U) {
        return SensorStatus::ERR_INVALID_ARG;
    }

    SensorStatus status = ecg_sensor_.init();
    if (status != SensorStatus::OK) {
        return status;
    }
    status = accel_sensor_.init();
    if (status != SensorStatus::OK) {
        return status;
    }
    status = spo2_sensor_.init();
    if (status != SensorStatus::OK) {
        return status;
    }
    status = transport_.init();
    if (status != SensorStatus::OK) {
        return status;
    }

    ecg_interval_us_ = 1000000ULL / config_.ecg_rate_hz;
    accel_interval_us_ = 1000000ULL / config_.accel_rate_hz;
    spo2_interval_us_ = 1000000ULL / config_.spo2_rate_hz;
    reset();
    initialized_ = true;
    return SensorStatus::OK;
}

void AcquisitionBoard::reset() {
    ecg_sensor_.reset();
    accel_sensor_.reset();
    spo2_sensor_.reset();
    transport_.reset();
    stats_ = AcquisitionBoardStats{};
    next_ecg_ts_us_ = 0ULL;
    next_accel_ts_us_ = 0ULL;
    next_spo2_ts_us_ = 0ULL;
    next_sequence_id_ = 0U;
}

SensorStatus AcquisitionBoard::step(uint64_t timestamp_us,
                                    TelemetryPacket& out_packet,
                                    bool& out_packet_sent) {
    out_packet = TelemetryPacket{};
    out_packet_sent = false;
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    const bool ecg_due = (timestamp_us >= next_ecg_ts_us_);
    const bool accel_due = (timestamp_us >= next_accel_ts_us_);
    const bool spo2_due = (timestamp_us >= next_spo2_ts_us_);

    if (!ecg_due && !accel_due && !spo2_due) {
        return SensorStatus::OK;
    }

    TelemetryPacket packet{};
    packet.version = kProtocolVersion;
    packet.sequence_id = next_sequence_id_++;
    packet.packet_timestamp_us = timestamp_us;
    packet.is_simulated = config_.is_simulated ||
                          ecg_sensor_.is_simulated() ||
                          accel_sensor_.is_simulated() ||
                          spo2_sensor_.is_simulated();

    if (ecg_due) {
        EcgReading ecg{};
        const SensorStatus rc = ecg_sensor_.read(timestamp_us, ecg);
        if (rc != SensorStatus::OK) {
            ++stats_.sensor_read_errors;
            ecg.timestamp_us = timestamp_us;
            ecg.valid = false;
        }
        packet.has_ecg = true;
        packet.ecg = ecg;
        ++stats_.ecg_samples;
        next_ecg_ts_us_ = timestamp_us + ecg_interval_us_;
    }

    if (accel_due) {
        AccelReading accel{};
        const SensorStatus rc = accel_sensor_.read(timestamp_us, accel);
        if (rc != SensorStatus::OK) {
            ++stats_.sensor_read_errors;
            accel.timestamp_us = timestamp_us;
            accel.valid = false;
        }
        packet.has_accel = true;
        packet.accel = accel;
        ++stats_.accel_samples;
        next_accel_ts_us_ = timestamp_us + accel_interval_us_;
    }

    if (spo2_due) {
        Spo2Reading spo2{};
        const SensorStatus rc = spo2_sensor_.read(timestamp_us, spo2);
        if (rc != SensorStatus::OK) {
            ++stats_.sensor_read_errors;
            spo2.timestamp_us = timestamp_us;
            spo2.valid = false;
            spo2.pulse_rate_valid = false;
            spo2.is_simulated = spo2_sensor_.is_simulated();
        }
        packet.has_spo2 = true;
        packet.spo2 = spo2;
        ++stats_.spo2_samples;
        next_spo2_ts_us_ = timestamp_us + spo2_interval_us_;
    }

    ++stats_.packets_created;

    std::array<uint8_t, kPacketFrameSize> frame{};
    std::size_t frame_len = 0U;
    const SensorStatus enc_status =
        encode_telemetry_packet(packet, frame.data(), frame.size(), frame_len);
    if (enc_status != SensorStatus::OK) {
        ++stats_.send_errors;
        return enc_status;
    }

    const SensorStatus tx_status = transport_.send(frame.data(), frame_len);
    out_packet = packet;
    if (tx_status != SensorStatus::OK) {
        ++stats_.send_errors;
        return tx_status;
    }

    ++stats_.packets_sent;
    out_packet_sent = true;
    return SensorStatus::OK;
}

}  // namespace pulse_care
