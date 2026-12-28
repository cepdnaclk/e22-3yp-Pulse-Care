#ifndef PULSE_CARE_MPU6050_CONFIG_HPP
#define PULSE_CARE_MPU6050_CONFIG_HPP

#include <cstdint>

#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Provisional hardware configuration for the proposed MPU6050 IMU.
 *
 * Matches code/configs/hardware_config.yaml. Verify against final PCB/wiring
 * before Stage 11 hardware integration.
 */
struct Mpu6050HardwareConfig {
    int i2c_port = 0;
    uint8_t i2c_address = 0x68U;
    int sda_gpio = 21;
    int scl_gpio = 22;
    uint32_t i2c_freq_hz = 400000U;
    uint8_t accel_range_g = 4U;
};

/**
 * @brief Parameters controlling synthetic 3-axis accelerometer simulation.
 */
struct AccelSimConfig {
    ActivityMode activity_mode = ActivityMode::REST;
    float noise_std_g = 0.02f;
    float accel_range_g = 4.0f;
    uint32_t seed = 101U;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_MPU6050_CONFIG_HPP
