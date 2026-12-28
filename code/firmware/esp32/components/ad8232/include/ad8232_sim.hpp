#ifndef PULSE_CARE_AD8232_SIM_HPP
#define PULSE_CARE_AD8232_SIM_HPP

#include <cstdint>

#include "ad8232_config.hpp"
#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Deterministic simulated ECG sensor matching Python mock_ecg_sensor.py.
 *
 * Generates a synthetic P-QRS-T waveform with configurable heart rate,
 * baseline wander, optional motion artifact coupling, noise, and lead-off flag.
 */
class SimulatedEcgSensor : public IEcgSensor {
public:
    explicit SimulatedEcgSensor(const EcgSimConfig& config = EcgSimConfig{});

    SensorStatus init() override;
    SensorStatus read(uint64_t timestamp_us, EcgReading& out) override;
    SensorStatus reset() override;
    const char* name() const override { return "AD8232 (simulated)"; }
    bool is_simulated() const override { return true; }

    void set_heart_rate_bpm(float bpm);
    void set_lead_off(bool lead_off);
    void set_motion_artifact_g(float accel_delta_g);

    const EcgSimConfig& config() const { return config_; }

private:
    float next_unit_normal();
    static float gaussian(float x, float mu, float sigma);
    static float pqrst_template(float phase);

    EcgSimConfig config_{};
    uint32_t rng_state_ = 42U;
    float motion_artifact_g_ = 0.0f;
    bool lead_off_ = false;
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_AD8232_SIM_HPP
