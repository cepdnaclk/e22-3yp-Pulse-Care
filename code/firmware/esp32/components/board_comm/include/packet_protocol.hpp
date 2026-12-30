#ifndef PULSE_CARE_PACKET_PROTOCOL_HPP
#define PULSE_CARE_PACKET_PROTOCOL_HPP

#include <cstddef>
#include <cstdint>

#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Pulse Care inter-board binary telemetry packet protocol (v1).
 *
 * Designed to fit cleanly inside BOTH UART framing (sync bytes + CRC-16) and
 * ESP-NOW payloads (70 bytes << 250-byte ESP-NOW maximum) without committing
 * to either physical transport prematurely.
 *
 * Wire layout (70 bytes, little-endian):
 *   Offset  Size  Field
 *   0       2     sync (0xA5, 0x5A -> 0x5AA5 LE)
 *   2       1     version (1)
 *   3       1     flags (bitmask: presence, validity, lead-off, simulated)
 *   4       1     ext_flags (bitmask: pulse-rate presence & validity)
 *   5       1     reserved (0)
 *   6       4     sequence_id (uint32)
 *   10      8     packet_timestamp_us (uint64)
 *   18      8     ecg_timestamp_us (uint64)
 *   26      4     ecg_mv (float32)
 *   30      2     ecg_raw_adc (uint16)
 *   32      8     accel_timestamp_us (uint64)
 *   40      4     accel_x_g (float32)
 *   44      4     accel_y_g (float32)
 *   48      4     accel_z_g (float32)
 *   52      8     spo2_timestamp_us (uint64)
 *   60      4     spo2_percent (float32)
 *   64      4     pulse_rate_bpm (float32)
 *   68      2     crc16 (CRC-16/CCITT-FALSE over bytes [0..67])
 */
constexpr uint16_t kPacketSyncWord = 0x5AA5U;
constexpr uint8_t kProtocolVersion = 1U;
constexpr std::size_t kPacketFrameSize = 70U;

namespace packet_flags {
constexpr uint8_t kEcgPresent = 1U << 0;
constexpr uint8_t kEcgValid = 1U << 1;
constexpr uint8_t kEcgLeadOff = 1U << 2;
constexpr uint8_t kAccelPresent = 1U << 3;
constexpr uint8_t kAccelValid = 1U << 4;
constexpr uint8_t kSpo2Present = 1U << 5;
constexpr uint8_t kSpo2Valid = 1U << 6;
constexpr uint8_t kIsSimulated = 1U << 7;
}  // namespace packet_flags

namespace packet_ext_flags {
constexpr uint8_t kPulseRatePresent = 1U << 0;
constexpr uint8_t kPulseRateValid = 1U << 1;
}  // namespace packet_ext_flags

/**
 * @brief Decoded inter-board telemetry packet with independent sensor
 *        timestamps and per-sensor presence/validity flags.
 */
struct TelemetryPacket {
    uint8_t version = kProtocolVersion;
    uint32_t sequence_id = 0U;
    uint64_t packet_timestamp_us = 0U;
    bool is_simulated = false;

    bool has_ecg = false;
    EcgReading ecg{};

    bool has_accel = false;
    AccelReading accel{};

    bool has_spo2 = false;
    Spo2Reading spo2{};
};

/**
 * @brief Compute CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, no reflection).
 */
uint16_t compute_crc16_ccitt(const uint8_t* data, std::size_t length);

/**
 * @brief Serialize a TelemetryPacket into a 70-byte little-endian frame.
 */
SensorStatus encode_telemetry_packet(const TelemetryPacket& packet,
                                     uint8_t* out_buffer,
                                     std::size_t buffer_size,
                                     std::size_t& out_length);

/**
 * @brief Deserialize and integrity-check a 70-byte little-endian frame.
 *
 * Checks frame length, sync header, protocol version, reserved byte, CRC-16,
 * and finite float values for all sensors marked present.
 */
SensorStatus decode_telemetry_packet(const uint8_t* buffer,
                                     std::size_t length,
                                     TelemetryPacket& out_packet);

}  // namespace pulse_care

#endif  // PULSE_CARE_PACKET_PROTOCOL_HPP
