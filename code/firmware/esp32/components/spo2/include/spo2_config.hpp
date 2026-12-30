#ifndef PULSE_CARE_SPO2_CONFIG_HPP
#define PULSE_CARE_SPO2_CONFIG_HPP

#include <cstdint>

namespace pulse_care {

/**
 * @brief Simulation configuration for the generic SpO2 source.
 *
 * NOTE: The physical SpO2 sensor model, bus interface, and GPIO pins are NOT
 * confirmed yet. No hardware pin assignments or model-specific registers are
 * defined here.
 */
struct Spo2SimConfig {
    float nominal_spo2_percent = 98.0f;
    float nominal_pulse_rate_bpm = 72.0f;
    float spo2_variation_percent = 0.6f;
    float spo2_noise_std = 0.2f;
    float pulse_noise_std = 1.0f;
    bool include_pulse_rate = true;
    uint32_t seed = 202U;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_SPO2_CONFIG_HPP
