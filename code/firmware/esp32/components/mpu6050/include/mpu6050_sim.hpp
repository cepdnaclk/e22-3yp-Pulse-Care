#ifndef PULSE_CARE_MPU6050_SIM_HPP
#define PULSE_CARE_MPU6050_SIM_HPP

#include <cstdint>

#include "mpu6050_config.hpp"
#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Deterministic simulated 3-axis accelerometer matching mock_mpu6050.py.
 */
class SimulatedMpu6050Sensor : public IAccelSensor {
public:
    explicit SimulatedMpu6050Sensor(
        const AccelSimConfig& config = AccelSimConfig{});

    SensorStatus init() override;
    SensorStatus read(uint64_t timestamp_us, AccelReading& out) override;
    SensorStatus reset() override;
    const char* name() const override { return "MPU6050 (simulated)"; }
    bool is_simulated() const override { return true; }

    void set_activity_mode(ActivityMode mode);
    ActivityMode activity_mode() const { return config_.activity_mode; }
    const AccelSimConfig& config() const { return config_; }

private:
    float next_unit_normal();

    AccelSimConfig config_{};
    uint32_t rng_state_ = 101U;
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_MPU6050_SIM_HPP
