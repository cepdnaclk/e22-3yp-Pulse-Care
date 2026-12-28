#include "mpu6050_driver.hpp"

namespace pulse_care {

Mpu6050Driver::Mpu6050Driver(const Mpu6050HardwareConfig& config)
    : config_(config) {}

SensorStatus Mpu6050Driver::init() {
    if (config_.i2c_freq_hz == 0U || config_.accel_range_g == 0U) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    initialized_ = false;
    // Hardware I2C bus setup and WHO_AM_I probe are deferred to Stage 11
    // after confirming physical sensor selection and wiring.
    return SensorStatus::ERR_NOT_IMPLEMENTED;
}

SensorStatus Mpu6050Driver::read(uint64_t timestamp_us, AccelReading& out) {
    (void)timestamp_us;
    out = AccelReading{};
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }
    return SensorStatus::ERR_NOT_IMPLEMENTED;
}

SensorStatus Mpu6050Driver::reset() {
    initialized_ = false;
    return SensorStatus::OK;
}

}  // namespace pulse_care
