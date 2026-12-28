#ifndef PULSE_CARE_MPU6050_DRIVER_HPP
#define PULSE_CARE_MPU6050_DRIVER_HPP

#include "mpu6050_config.hpp"
#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Hardware driver placeholder for the proposed MPU6050 accelerometer.
 *
 * MPU6050 is not yet confirmed/attached in Stage 1. ESP-IDF I2C driver calls
 * will be completed in Stage 11 while preserving the IAccelSensor API.
 */
class Mpu6050Driver : public IAccelSensor {
public:
    explicit Mpu6050Driver(
        const Mpu6050HardwareConfig& config = Mpu6050HardwareConfig{});

    SensorStatus init() override;
    SensorStatus read(uint64_t timestamp_us, AccelReading& out) override;
    SensorStatus reset() override;
    const char* name() const override { return "MPU6050 (hardware)"; }
    bool is_simulated() const override { return false; }

    const Mpu6050HardwareConfig& config() const { return config_; }

private:
    Mpu6050HardwareConfig config_{};
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_MPU6050_DRIVER_HPP
