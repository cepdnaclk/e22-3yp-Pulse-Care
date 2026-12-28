#include "ad8232_sim.hpp"

#include <cmath>

namespace pulse_care {
namespace {

constexpr float kPi = 3.14159265358979323846f;
constexpr float kTwoPi = 2.0f * kPi;
constexpr float kBaselineWanderHz = 0.25f;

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

SimulatedEcgSensor::SimulatedEcgSensor(const EcgSimConfig& config)
    : config_(config), rng_state_(config.seed == 0U ? 1U : config.seed) {}

SensorStatus SimulatedEcgSensor::init() {
    if (config_.heart_rate_bpm <= 0.0f || config_.amplitude_mv <= 0.0f ||
        config_.adc_ref_voltage_v <= 0.0f || config_.adc_max_value == 0U) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    motion_artifact_g_ = 0.0f;
    lead_off_ = false;
    initialized_ = true;
    return SensorStatus::OK;
}

SensorStatus SimulatedEcgSensor::read(uint64_t timestamp_us, EcgReading& out) {
    out = EcgReading{};
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    out.timestamp_us = timestamp_us;
    out.lead_off = lead_off_;

    if (lead_off_) {
        out.ecg_mv = 0.0f;
        out.raw_adc = config_.adc_max_value / 2U;
        out.valid = false;
        return SensorStatus::OK;
    }

    const float t_sec = static_cast<float>(timestamp_us) * 1e-6f;
    const float beats_per_sec = config_.heart_rate_bpm / 60.0f;
    float phase = std::fmod(t_sec * beats_per_sec, 1.0f);
    if (phase < 0.0f) {
        phase += 1.0f;
    }

    const float ecg_clean = config_.amplitude_mv * pqrst_template(phase);
    const float drift =
        config_.baseline_drift_mv * std::sin(kTwoPi * kBaselineWanderHz * t_sec);
    const float artifact = config_.motion_artifact_gain * motion_artifact_g_;
    const float noise = config_.noise_std_mv * next_unit_normal();

    const float ecg_mv = ecg_clean + drift + artifact + noise;
    const float voltage_v = clamp_float(
        config_.baseline_voltage_v + (ecg_mv * config_.analog_gain_v_per_mv),
        0.0f,
        config_.adc_ref_voltage_v);
    const float adc_norm = voltage_v / config_.adc_ref_voltage_v;

    out.ecg_mv = ecg_mv;
    out.raw_adc = static_cast<uint16_t>(
        std::lround(adc_norm * static_cast<float>(config_.adc_max_value)));
    out.valid = true;
    return SensorStatus::OK;
}

SensorStatus SimulatedEcgSensor::reset() {
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    motion_artifact_g_ = 0.0f;
    lead_off_ = false;
    return SensorStatus::OK;
}

void SimulatedEcgSensor::set_heart_rate_bpm(float bpm) {
    if (bpm > 0.0f) {
        config_.heart_rate_bpm = bpm;
    }
}

void SimulatedEcgSensor::set_lead_off(bool lead_off) {
    lead_off_ = lead_off;
}

void SimulatedEcgSensor::set_motion_artifact_g(float accel_delta_g) {
    motion_artifact_g_ = accel_delta_g;
}

float SimulatedEcgSensor::next_unit_normal() {
    // Irwin-Hall approximation (sum of 12 uniforms - 6): mean 0, std 1.
    // Deterministic across platforms with zero heap allocation.
    float sum = 0.0f;
    for (int i = 0; i < 12; ++i) {
        rng_state_ = (1664525U * rng_state_) + 1013904223U;
        const float u = static_cast<float>(rng_state_ >> 8) / 16777216.0f;
        sum += u;
    }
    return sum - 6.0f;
}

float SimulatedEcgSensor::gaussian(float x, float mu, float sigma) {
    const float z = (x - mu) / sigma;
    return std::exp(-0.5f * z * z);
}

float SimulatedEcgSensor::pqrst_template(float phase) {
    // Normalized single-lead P-QRS-T waveform template matching mock_ecg_sensor.py.
    const float p_wave = 0.12f * gaussian(phase, 0.16f, 0.025f);
    const float q_wave = -0.15f * gaussian(phase, 0.255f, 0.008f);
    const float r_wave = 1.00f * gaussian(phase, 0.275f, 0.009f);
    const float s_wave = -0.25f * gaussian(phase, 0.295f, 0.009f);
    const float t_wave = 0.30f * gaussian(phase, 0.45f, 0.045f);
    return p_wave + q_wave + r_wave + s_wave + t_wave;
}

}  // namespace pulse_care
