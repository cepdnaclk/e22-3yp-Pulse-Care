#ifndef PULSE_CARE_SENSOR_TYPES_HPP
#define PULSE_CARE_SENSOR_TYPES_HPP

#include <cstddef>
#include <cstdint>

namespace pulse_care {

/**
 * @brief Standard status codes shared across sensor drivers, acquisition,
 *        communication, and board modules.
 *
 * Kept independent of ESP-IDF esp_err_t so components can be unit tested on
 * the host machine without requiring the ESP-IDF toolchain.
 */
enum class SensorStatus : uint8_t {
    OK = 0,
    ERR_NOT_INITIALIZED,
    ERR_INVALID_ARG,
    ERR_HARDWARE_FAULT,
    ERR_NOT_IMPLEMENTED,
    ERR_BUFFER_FULL,
    ERR_BUFFER_EMPTY,
    ERR_CRC_MISMATCH,
    ERR_INVALID_PACKET,
    ERR_UNSUPPORTED_VERSION,
    ERR_TRANSPORT_FAILURE,
    ERR_TIMEOUT
};

/**
 * @brief Simulated physical activity states for motion-aware testing.
 */
enum class ActivityMode : uint8_t {
    REST = 0,
    WALKING,
    RUNNING
};

/**
 * @brief Single-channel ECG sample returned by an ECG sensor driver.
 */
struct EcgReading {
    uint64_t timestamp_us = 0;
    float ecg_mv = 0.0f;
    uint16_t raw_adc = 0;
    bool lead_off = false;
    bool valid = false;
};

/**
 * @brief Three-axis accelerometer sample returned by a motion sensor driver.
 */
struct AccelReading {
    uint64_t timestamp_us = 0;
    float ax_g = 0.0f;
    float ay_g = 0.0f;
    float az_g = 0.0f;
    bool valid = false;
};

/**
 * @brief Generic SpO2 and optional pulse-rate sample.
 *
 * Note: The physical SpO2 sensor model is not yet confirmed. Readings produced
 * by SimulatedSpo2Sensor explicitly set is_simulated = true and must never be
 * treated as real physiological measurements.
 */
struct Spo2Reading {
    uint64_t timestamp_us = 0;
    float spo2_percent = 0.0f;
    float pulse_rate_bpm = 0.0f;
    bool pulse_rate_valid = false;
    bool valid = false;
    bool is_simulated = false;
};

/**
 * @brief Synchronized ECG + accelerometer sample with common timestamp.
 *
 * Preserved for Stage 1 single-rate acquisition pipeline compatibility.
 */
struct SensorSample {
    uint32_t sequence_id = 0;
    uint64_t timestamp_us = 0;
    float ecg_mv = 0.0f;
    uint16_t ecg_raw_adc = 0;
    bool lead_off = false;
    float accel_x_g = 0.0f;
    float accel_y_g = 0.0f;
    float accel_z_g = 0.0f;
    bool valid = false;
};

/**
 * @brief Hardware-agnostic interface for single-channel ECG acquisition.
 *
 * Allows AD8232 (or any replacement ECG front-end) and the simulator to be
 * swapped without changing the acquisition or processing pipeline.
 */
class IEcgSensor {
public:
    virtual ~IEcgSensor() = default;
    virtual SensorStatus init() = 0;
    virtual SensorStatus read(uint64_t timestamp_us, EcgReading& out) = 0;
    virtual SensorStatus reset() = 0;
    virtual const char* name() const = 0;
    virtual bool is_simulated() const = 0;
};

/**
 * @brief Hardware-agnostic interface for 3-axis accelerometer acquisition.
 *
 * Allows MPU6050 (or any replacement IMU) and the simulator to be swapped
 * without changing the acquisition or processing pipeline.
 */
class IAccelSensor {
public:
    virtual ~IAccelSensor() = default;
    virtual SensorStatus init() = 0;
    virtual SensorStatus read(uint64_t timestamp_us, AccelReading& out) = 0;
    virtual SensorStatus reset() = 0;
    virtual const char* name() const = 0;
    virtual bool is_simulated() const = 0;
};

/**
 * @brief Generic hardware-agnostic interface for SpO2 acquisition.
 *
 * Keeps the physical SpO2 sensor model decoupled until hardware is confirmed.
 */
class ISpo2Sensor {
public:
    virtual ~ISpo2Sensor() = default;
    virtual SensorStatus init() = 0;
    virtual SensorStatus read(uint64_t timestamp_us, Spo2Reading& out) = 0;
    virtual SensorStatus reset() = 0;
    virtual const char* name() const = 0;
    virtual bool is_simulated() const = 0;
};

inline const char* sensor_status_to_string(SensorStatus status) {
    switch (status) {
        case SensorStatus::OK: return "OK";
        case SensorStatus::ERR_NOT_INITIALIZED: return "ERR_NOT_INITIALIZED";
        case SensorStatus::ERR_INVALID_ARG: return "ERR_INVALID_ARG";
        case SensorStatus::ERR_HARDWARE_FAULT: return "ERR_HARDWARE_FAULT";
        case SensorStatus::ERR_NOT_IMPLEMENTED: return "ERR_NOT_IMPLEMENTED";
        case SensorStatus::ERR_BUFFER_FULL: return "ERR_BUFFER_FULL";
        case SensorStatus::ERR_BUFFER_EMPTY: return "ERR_BUFFER_EMPTY";
        case SensorStatus::ERR_CRC_MISMATCH: return "ERR_CRC_MISMATCH";
        case SensorStatus::ERR_INVALID_PACKET: return "ERR_INVALID_PACKET";
        case SensorStatus::ERR_UNSUPPORTED_VERSION: return "ERR_UNSUPPORTED_VERSION";
        case SensorStatus::ERR_TRANSPORT_FAILURE: return "ERR_TRANSPORT_FAILURE";
        case SensorStatus::ERR_TIMEOUT: return "ERR_TIMEOUT";
        default: return "ERR_UNKNOWN";
    }
}

inline const char* activity_mode_to_string(ActivityMode mode) {
    switch (mode) {
        case ActivityMode::REST: return "REST";
        case ActivityMode::WALKING: return "WALKING";
        case ActivityMode::RUNNING: return "RUNNING";
        default: return "UNKNOWN";
    }
}

}  // namespace pulse_care

#endif  // PULSE_CARE_SENSOR_TYPES_HPP
