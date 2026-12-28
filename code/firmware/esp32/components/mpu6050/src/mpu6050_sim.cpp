#include "mpu6050_sim.hpp"

#include <cmath>

namespace pulse_care {
namespace {

constexpr float kPi = 3.14159265358979323846f;
constexpr float kTwoPi = 2.0f * kPi;

float clamp_float(float value, float min_val, float max_val) {
    if (value < min_val) {
        return min_val;
    }
    if (value > max_val) {
        return max_val;
    }
    return value;
}

}  // namespace

SimulatedMpu6050Sensor::SimulatedMpu6050Sensor(const AccelSimConfig& config)
    : config_(config), rng_state_(config.seed == 0U ? 1U : config.seed) {}

SensorStatus SimulatedMpu6050Sensor::init() {
    if (config_.accel_range_g <= 0.0f || config_.noise_std_g < 0.0f) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    initialized_ = true;
    return SensorStatus::OK;
}

SensorStatus SimulatedMpu6050Sensor::read(uint64_t timestamp_us,
                                          AccelReading& out) {
    out = AccelReading{};
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    const float t_sec = static_cast<float>(timestamp_us) * 1e-6f;
    float ax = 0.0f;
    float ay = 0.0f;
    float az = 1.0f;  // Nominal gravity along Z axis

    switch (config_.activity_mode) {
        case ActivityMode::REST: {
            const float w = kTwoPi * 0.2f;
            ax = 0.02f * std::sin(w * t_sec);
            ay = 0.015f * std::cos(w * t_sec);
            az = 1.0f + 0.01f * std::sin(w * t_sec);
            break;
        }
        case ActivityMode::WALKING: {
            const float w = kTwoPi * 1.8f;
            ax = 0.22f * std::sin(w * t_sec);
            ay = 0.14f * std::sin((2.0f * w * t_sec) + 0.4f);
            az = 1.0f + 0.30f * std::sin(w * t_sec);
            break;
        }
        case ActivityMode::RUNNING: {
            const float w = kTwoPi * 3.0f;
            ax = 0.65f * std::sin(w * t_sec);
            ay = 0.45f * std::sin((2.0f * w * t_sec) + 0.7f);
            az = 1.0f + 0.95f * std::sin(w * t_sec);
            break;
        }
    }

    ax += config_.noise_std_g * next_unit_normal();
    ay += config_.noise_std_g * next_unit_normal();
    az += config_.noise_std_g * next_unit_normal();

    const float limit = config_.accel_range_g;
    out.timestamp_us = timestamp_us;
    out.ax_g = clamp_float(ax, -limit, limit);
    out.ay_g = clamp_float(ay, -limit, limit);
    out.az_g = clamp_float(az, -limit, limit);
    out.valid = true;
    return SensorStatus::OK;
}

SensorStatus SimulatedMpu6050Sensor::reset() {
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    return SensorStatus::OK;
}

void SimulatedMpu6050Sensor::set_activity_mode(ActivityMode mode) {
    config_.activity_mode = mode;
}

float SimulatedMpu6050Sensor::next_unit_normal() {
    float sum = 0.0f;
    for (int i = 0; i < 12; ++i) {
        rng_state_ = (1664525U * rng_state_) + 1013904223U;
        const float u = static_cast<float>(rng_state_ >> 8) / 16777216.0f;
        sum += u;
    }
    return sum - 6.0f;
}

}  // namespace pulse_care
