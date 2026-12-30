#include "packet_protocol.hpp"

#include <cmath>
#include <cstring>

namespace pulse_care {
namespace {

void write_u16_le(uint8_t* dst, uint16_t value) {
    dst[0] = static_cast<uint8_t>(value & 0xFFU);
    dst[1] = static_cast<uint8_t>((value >> 8) & 0xFFU);
}

void write_u32_le(uint8_t* dst, uint32_t value) {
    dst[0] = static_cast<uint8_t>(value & 0xFFU);
    dst[1] = static_cast<uint8_t>((value >> 8) & 0xFFU);
    dst[2] = static_cast<uint8_t>((value >> 16) & 0xFFU);
    dst[3] = static_cast<uint8_t>((value >> 24) & 0xFFU);
}

void write_u64_le(uint8_t* dst, uint64_t value) {
    for (int i = 0; i < 8; ++i) {
        dst[i] = static_cast<uint8_t>((value >> (i * 8)) & 0xFFU);
    }
}

void write_f32_le(uint8_t* dst, float value) {
    uint32_t bits = 0U;
    std::memcpy(&bits, &value, sizeof(bits));
    write_u32_le(dst, bits);
}

uint16_t read_u16_le(const uint8_t* src) {
    return static_cast<uint16_t>(src[0]) |
           (static_cast<uint16_t>(src[1]) << 8);
}

uint32_t read_u32_le(const uint8_t* src) {
    return static_cast<uint32_t>(src[0]) |
           (static_cast<uint32_t>(src[1]) << 8) |
           (static_cast<uint32_t>(src[2]) << 16) |
           (static_cast<uint32_t>(src[3]) << 24);
}

uint64_t read_u64_le(const uint8_t* src) {
    uint64_t value = 0ULL;
    for (int i = 0; i < 8; ++i) {
        value |= (static_cast<uint64_t>(src[i]) << (i * 8));
    }
    return value;
}

float read_f32_le(const uint8_t* src) {
    const uint32_t bits = read_u32_le(src);
    float value = 0.0f;
    std::memcpy(&value, &bits, sizeof(value));
    return value;
}

}  // namespace

uint16_t compute_crc16_ccitt(const uint8_t* data, std::size_t length) {
    uint16_t crc = 0xFFFFU;
    if (data == nullptr) {
        return crc;
    }
    for (std::size_t i = 0U; i < length; ++i) {
        crc ^= static_cast<uint16_t>(data[i]) << 8;
        for (int bit = 0; bit < 8; ++bit) {
            if ((crc & 0x8000U) != 0U) {
                crc = static_cast<uint16_t>((crc << 1) ^ 0x1021U);
            } else {
                crc = static_cast<uint16_t>(crc << 1);
            }
        }
    }
    return crc;
}

SensorStatus encode_telemetry_packet(const TelemetryPacket& packet,
                                     uint8_t* out_buffer,
                                     std::size_t buffer_size,
                                     std::size_t& out_length) {
    out_length = 0U;
    if (out_buffer == nullptr || buffer_size < kPacketFrameSize) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    if (packet.version != kProtocolVersion) {
        return SensorStatus::ERR_UNSUPPORTED_VERSION;
    }

    std::memset(out_buffer, 0, kPacketFrameSize);

    uint8_t flags = 0U;
    uint8_t ext_flags = 0U;

    if (packet.has_ecg) {
        flags |= packet_flags::kEcgPresent;
        if (packet.ecg.valid) {
            flags |= packet_flags::kEcgValid;
        }
        if (packet.ecg.lead_off) {
            flags |= packet_flags::kEcgLeadOff;
        }
    }
    if (packet.has_accel) {
        flags |= packet_flags::kAccelPresent;
        if (packet.accel.valid) {
            flags |= packet_flags::kAccelValid;
        }
    }
    if (packet.has_spo2) {
        flags |= packet_flags::kSpo2Present;
        if (packet.spo2.valid) {
            flags |= packet_flags::kSpo2Valid;
        }
        if (packet.spo2.pulse_rate_valid || packet.spo2.pulse_rate_bpm > 0.0f) {
            ext_flags |= packet_ext_flags::kPulseRatePresent;
            if (packet.spo2.pulse_rate_valid) {
                ext_flags |= packet_ext_flags::kPulseRateValid;
            }
        }
    }
    if (packet.is_simulated || (packet.has_spo2 && packet.spo2.is_simulated)) {
        flags |= packet_flags::kIsSimulated;
    }

    write_u16_le(out_buffer + 0, kPacketSyncWord);
    out_buffer[2] = packet.version;
    out_buffer[3] = flags;
    out_buffer[4] = ext_flags;
    out_buffer[5] = 0U;
    write_u32_le(out_buffer + 6, packet.sequence_id);
    write_u64_le(out_buffer + 10, packet.packet_timestamp_us);

    write_u64_le(out_buffer + 18, packet.has_ecg ? packet.ecg.timestamp_us : 0ULL);
    write_f32_le(out_buffer + 26, packet.has_ecg ? packet.ecg.ecg_mv : 0.0f);
    write_u16_le(out_buffer + 30, packet.has_ecg ? packet.ecg.raw_adc : 0U);

    write_u64_le(out_buffer + 32, packet.has_accel ? packet.accel.timestamp_us : 0ULL);
    write_f32_le(out_buffer + 40, packet.has_accel ? packet.accel.ax_g : 0.0f);
    write_f32_le(out_buffer + 44, packet.has_accel ? packet.accel.ay_g : 0.0f);
    write_f32_le(out_buffer + 48, packet.has_accel ? packet.accel.az_g : 0.0f);

    write_u64_le(out_buffer + 52, packet.has_spo2 ? packet.spo2.timestamp_us : 0ULL);
    write_f32_le(out_buffer + 60, packet.has_spo2 ? packet.spo2.spo2_percent : 0.0f);
    write_f32_le(out_buffer + 64, packet.has_spo2 ? packet.spo2.pulse_rate_bpm : 0.0f);

    const uint16_t crc = compute_crc16_ccitt(out_buffer, kPacketFrameSize - 2U);
    write_u16_le(out_buffer + 68, crc);

    out_length = kPacketFrameSize;
    return SensorStatus::OK;
}

SensorStatus decode_telemetry_packet(const uint8_t* buffer,
                                     std::size_t length,
                                     TelemetryPacket& out_packet) {
    out_packet = TelemetryPacket{};
    if (buffer == nullptr || length != kPacketFrameSize) {
        return SensorStatus::ERR_INVALID_PACKET;
    }

    const uint16_t sync = read_u16_le(buffer + 0);
    if (sync != kPacketSyncWord) {
        return SensorStatus::ERR_INVALID_PACKET;
    }

    const uint8_t version = buffer[2];
    if (version != kProtocolVersion) {
        return SensorStatus::ERR_UNSUPPORTED_VERSION;
    }

    if (buffer[5] != 0U) {
        return SensorStatus::ERR_INVALID_PACKET;
    }

    const uint16_t expected_crc = compute_crc16_ccitt(buffer, kPacketFrameSize - 2U);
    const uint16_t received_crc = read_u16_le(buffer + 68);
    if (expected_crc != received_crc) {
        return SensorStatus::ERR_CRC_MISMATCH;
    }

    const uint8_t flags = buffer[3];
    const uint8_t ext_flags = buffer[4];

    TelemetryPacket pkt{};
    pkt.version = version;
    pkt.sequence_id = read_u32_le(buffer + 6);
    pkt.packet_timestamp_us = read_u64_le(buffer + 10);
    pkt.is_simulated = (flags & packet_flags::kIsSimulated) != 0U;

    pkt.has_ecg = (flags & packet_flags::kEcgPresent) != 0U;
    if (pkt.has_ecg) {
        pkt.ecg.timestamp_us = read_u64_le(buffer + 18);
        pkt.ecg.ecg_mv = read_f32_le(buffer + 26);
        pkt.ecg.raw_adc = read_u16_le(buffer + 30);
        pkt.ecg.lead_off = (flags & packet_flags::kEcgLeadOff) != 0U;
        pkt.ecg.valid = (flags & packet_flags::kEcgValid) != 0U;
        if (!std::isfinite(pkt.ecg.ecg_mv)) {
            return SensorStatus::ERR_INVALID_PACKET;
        }
    }

    pkt.has_accel = (flags & packet_flags::kAccelPresent) != 0U;
    if (pkt.has_accel) {
        pkt.accel.timestamp_us = read_u64_le(buffer + 32);
        pkt.accel.ax_g = read_f32_le(buffer + 40);
        pkt.accel.ay_g = read_f32_le(buffer + 44);
        pkt.accel.az_g = read_f32_le(buffer + 48);
        pkt.accel.valid = (flags & packet_flags::kAccelValid) != 0U;
        if (!std::isfinite(pkt.accel.ax_g) ||
            !std::isfinite(pkt.accel.ay_g) ||
            !std::isfinite(pkt.accel.az_g)) {
            return SensorStatus::ERR_INVALID_PACKET;
        }
    }

    pkt.has_spo2 = (flags & packet_flags::kSpo2Present) != 0U;
    if (pkt.has_spo2) {
        pkt.spo2.timestamp_us = read_u64_le(buffer + 52);
        pkt.spo2.spo2_percent = read_f32_le(buffer + 60);
        pkt.spo2.pulse_rate_bpm = read_f32_le(buffer + 64);
        pkt.spo2.valid = (flags & packet_flags::kSpo2Valid) != 0U;
        pkt.spo2.pulse_rate_valid =
            ((ext_flags & packet_ext_flags::kPulseRatePresent) != 0U) &&
            ((ext_flags & packet_ext_flags::kPulseRateValid) != 0U);
        pkt.spo2.is_simulated = pkt.is_simulated;
        if (!std::isfinite(pkt.spo2.spo2_percent) ||
            !std::isfinite(pkt.spo2.pulse_rate_bpm)) {
            return SensorStatus::ERR_INVALID_PACKET;
        }
    }

    out_packet = pkt;
    return SensorStatus::OK;
}

}  // namespace pulse_care
