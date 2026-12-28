#ifndef PULSE_CARE_AD8232_DRIVER_HPP
#define PULSE_CARE_AD8232_DRIVER_HPP

#include "ad8232_config.hpp"
#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Hardware driver placeholder for the proposed AD8232 ECG module.
 *
 * AD8232 is not yet confirmed/attached in Stage 1. ADC1 + leads-off GPIO
 * sampling will be completed in Stage 11 while preserving the IEcgSensor API.
 */
class Ad8232Driver : public IEcgSensor {
public:
    explicit Ad8232Driver(const Ad8232HardwareConfig& config = Ad8232HardwareConfig{});

    SensorStatus init() override;
    SensorStatus read(uint64_t timestamp_us, EcgReading& out) override;
    SensorStatus reset() override;
    const char* name() const override { return "AD8232 (hardware)"; }
    bool is_simulated() const override { return false; }

    const Ad8232HardwareConfig& config() const { return config_; }

private:
    Ad8232HardwareConfig config_{};
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_AD8232_DRIVER_HPP
