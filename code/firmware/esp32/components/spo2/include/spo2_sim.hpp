#ifndef PULSE_CARE_SPO2_SIM_HPP
#define PULSE_CARE_SPO2_SIM_HPP

#include <cstdint>

#include "sensor_types.hpp"
#include "spo2_config.hpp"

namespace pulse_care {

/**
 * @brief Deterministic simulated SpO2 sensor matching mock_spo2_sensor.py.
 *
 * Produces plausible configurable example SpO2 (%) and pulse-rate (bpm) values
 * strictly for software testing. Every reading explicitly sets
 * is_simulated = true.
 */
class SimulatedSpo2Sensor : public ISpo2Sensor {
public:
    explicit SimulatedSpo2Sensor(const Spo2SimConfig& config = Spo2SimConfig{});

    SensorStatus init() override;
    SensorStatus read(uint64_t timestamp_us, Spo2Reading& out) override;
    SensorStatus reset() override;
    const char* name() const override { return "SpO2 (SIMULATED - model TBD)"; }
    bool is_simulated() const override { return true; }

    void set_nominal_spo2(float spo2_percent);
    void set_nominal_pulse_rate(float pulse_rate_bpm);
    void set_sensor_valid(bool valid);
    void set_include_pulse_rate(bool include_pulse_rate);

    const Spo2SimConfig& config() const { return config_; }

private:
    float next_unit_normal();

    Spo2SimConfig config_{};
    uint32_t rng_state_ = 202U;
    bool sensor_valid_ = true;
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_SPO2_SIM_HPP
