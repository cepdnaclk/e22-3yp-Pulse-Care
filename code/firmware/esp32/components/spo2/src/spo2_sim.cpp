#include "spo2_sim.hpp"

#include <cmath>

namespace pulse_care {
namespace {

constexpr float kPi = 3.14159265358979323846f;
constexpr float kTwoPi = 2.0f * kPi;
constexpr float kSpo2DriftHz = 0.05f;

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

SimulatedSpo2Sensor::SimulatedSpo2Sensor(const Spo2SimConfig& config)
    : config_(config), rng_state_(config.seed == 0U ? 1U : config.seed) {}

SensorStatus SimulatedSpo2Sensor::init() {
    if (config_.nominal_spo2_percent < 0.0f ||
        config_.nominal_spo2_percent > 100.0f ||
        config_.nominal_pulse_rate_bpm <= 0.0f ||
        config_.spo2_noise_std < 0.0f ||
        config_.pulse_noise_std < 0.0f) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    sensor_valid_ = true;
    initialized_ = true;
    return SensorStatus::OK;
}

SensorStatus SimulatedSpo2Sensor::read(uint64_t timestamp_us, Spo2Reading& out) {
    out = Spo2Reading{};
    out.timestamp_us = timestamp_us;
    out.is_simulated = true;

    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    if (!sensor_valid_) {
        out.valid = false;
        out.pulse_rate_valid = false;
        return SensorStatus::OK;
    }

    const float t_sec = static_cast<float>(timestamp_us) * 1e-6f;
    const float slow_wave = std::sin(kTwoPi * kSpo2DriftHz * t_sec);

    const float spo2 = clamp_float(
        config_.nominal_spo2_percent +
            (config_.spo2_variation_percent * slow_wave) +
            (config_.spo2_noise_std * next_unit_normal()),
        50.0f,
        100.0f);

    out.spo2_percent = spo2;
    out.valid = true;

    if (config_.include_pulse_rate) {
        const float pulse = clamp_float(
            config_.nominal_pulse_rate_bpm +
                (2.0f * std::cos(kTwoPi * kSpo2DriftHz * t_sec)) +
                (config_.pulse_noise_std * next_unit_normal()),
            30.0f,
            240.0f);
        out.pulse_rate_bpm = pulse;
        out.pulse_rate_valid = true;
    } else {
        out.pulse_rate_bpm = 0.0f;
        out.pulse_rate_valid = false;
    }

    return SensorStatus::OK;
}

SensorStatus SimulatedSpo2Sensor::reset() {
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    sensor_valid_ = true;
    return SensorStatus::OK;
}

void SimulatedSpo2Sensor::set_nominal_spo2(float spo2_percent) {
    if (spo2_percent >= 0.0f && spo2_percent <= 100.0f) {
        config_.nominal_spo2_percent = spo2_percent;
    }
}

void SimulatedSpo2Sensor::set_nominal_pulse_rate(float pulse_rate_bpm) {
    if (pulse_rate_bpm > 0.0f) {
        config_.nominal_pulse_rate_bpm = pulse_rate_bpm;
    }
}

void SimulatedSpo2Sensor::set_sensor_valid(bool valid) {
    sensor_valid_ = valid;
}

void SimulatedSpo2Sensor::set_include_pulse_rate(bool include_pulse_rate) {
    config_.include_pulse_rate = include_pulse_rate;
}

float SimulatedSpo2Sensor::next_unit_normal() {
    float sum = 0.0f;
    for (int i = 0; i < 12; ++i) {
        rng_state_ = (1664525U * rng_state_) + 1013904223U;
        const float u = static_cast<float>(rng_state_ >> 8) / 16777216.0f;
        sum += u;
    }
    return sum - 6.0f;
}

}  // namespace pulse_care
