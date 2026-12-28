#ifndef PULSE_CARE_AD8232_CONFIG_HPP
#define PULSE_CARE_AD8232_CONFIG_HPP

#include <cstdint>

namespace pulse_care {

/**
 * @brief Provisional hardware configuration for the proposed AD8232 ECG module.
 *
 * Matches code/configs/hardware_config.yaml. Verify against final PCB/wiring
 * before Stage 11 hardware integration.
 */
struct Ad8232HardwareConfig {
    int output_gpio = 36;           // ADC1_CH0 (VP)
    int lo_plus_gpio = 32;          // Leads-off detect +
    int lo_minus_gpio = 33;         // Leads-off detect -
    uint8_t adc_bits = 12U;
    float adc_ref_voltage_v = 3.3f;
    float baseline_voltage_v = 1.65f;
};

/**
 * @brief Parameters controlling synthetic P-QRS-T ECG simulation.
 */
struct EcgSimConfig {
    float heart_rate_bpm = 72.0f;
    float amplitude_mv = 1.0f;
    float baseline_drift_mv = 0.08f;
    float noise_std_mv = 0.02f;
    float motion_artifact_gain = 0.25f;
    float adc_ref_voltage_v = 3.3f;
    float baseline_voltage_v = 1.65f;
    float analog_gain_v_per_mv = 0.5f;  // Scales +/-1.5 mV cleanly inside 0..3.3 V
    uint16_t adc_max_value = 4095U;
    uint32_t seed = 42U;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_AD8232_CONFIG_HPP
