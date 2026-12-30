#ifndef PULSE_CARE_ACQUISITION_BOARD_HPP
#define PULSE_CARE_ACQUISITION_BOARD_HPP

#include <cstdint>

#include "packet_protocol.hpp"
#include "sensor_types.hpp"
#include "transport.hpp"

namespace pulse_care {

/**
 * @brief Independent per-sensor sampling rates for ESP32 Board 1.
 *
 * ECG, accelerometer, and SpO2 do NOT need to share identical sampling rates.
 * Defaults are provisional and will be refined in Stage 2/3 dataset audit.
 */
struct AcquisitionBoardConfig {
    uint32_t ecg_rate_hz = 250U;
    uint32_t accel_rate_hz = 100U;
    uint32_t spo2_rate_hz = 1U;
    bool is_simulated = true;
};

/**
 * @brief Runtime statistics for ESP32 Board 1 (acquisition & transmit).
 */
struct AcquisitionBoardStats {
    uint32_t packets_created = 0U;
    uint32_t packets_sent = 0U;
    uint32_t send_errors = 0U;
    uint32_t ecg_samples = 0U;
    uint32_t accel_samples = 0U;
    uint32_t spo2_samples = 0U;
    uint32_t sensor_read_errors = 0U;
};

/**
 * @brief ESP32 Board 1 application logic: acquires AD8232 ECG, MPU6050 motion,
 *        and generic SpO2 at independent rates, builds TelemetryPackets with
 *        per-sensor timestamps/validity, and sends them over ITransport.
 *
 * Does NOT perform LMS filtering, SQA, R-peak detection, or CNN inference;
 * all processing runs on ESP32 Board 2.
 */
class AcquisitionBoard {
public:
    AcquisitionBoard(IEcgSensor& ecg_sensor,
                     IAccelSensor& accel_sensor,
                     ISpo2Sensor& spo2_sensor,
                     ITransport& transport,
                     const AcquisitionBoardConfig& config = AcquisitionBoardConfig{});

    SensorStatus init();
    void reset();

    /**
     * @brief Poll sensors due at timestamp_us, create a TelemetryPacket if any
     *        sensor is due, and transmit it over the configured transport.
     *
     * @param timestamp_us Current monotonic microsecond clock value.
     * @param out_packet Populated when a packet was created & attempted to send.
     * @param out_packet_sent True if a packet was transmitted this step.
     */
    SensorStatus step(uint64_t timestamp_us,
                      TelemetryPacket& out_packet,
                      bool& out_packet_sent);

    bool is_initialized() const { return initialized_; }
    const AcquisitionBoardConfig& config() const { return config_; }
    AcquisitionBoardStats stats() const { return stats_; }

private:
    IEcgSensor& ecg_sensor_;
    IAccelSensor& accel_sensor_;
    ISpo2Sensor& spo2_sensor_;
    ITransport& transport_;
    AcquisitionBoardConfig config_{};
    AcquisitionBoardStats stats_{};

    uint64_t ecg_interval_us_ = 4000ULL;
    uint64_t accel_interval_us_ = 10000ULL;
    uint64_t spo2_interval_us_ = 1000000ULL;
    uint64_t next_ecg_ts_us_ = 0ULL;
    uint64_t next_accel_ts_us_ = 0ULL;
    uint64_t next_spo2_ts_us_ = 0ULL;
    uint32_t next_sequence_id_ = 0U;
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_ACQUISITION_BOARD_HPP
