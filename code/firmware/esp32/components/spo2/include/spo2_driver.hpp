#ifndef PULSE_CARE_SPO2_DRIVER_HPP
#define PULSE_CARE_SPO2_DRIVER_HPP

#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Placeholder hardware driver for the unconfirmed SpO2 sensor.
 *
 * Intentionally contains NO sensor model assumptions, bus details, or GPIO
 * pin assignments. Once the physical SpO2 module is selected, implement or
 * replace this class behind the ISpo2Sensor interface.
 */
class GenericSpo2Driver : public ISpo2Sensor {
public:
    GenericSpo2Driver() = default;

    SensorStatus init() override;
    SensorStatus read(uint64_t timestamp_us, Spo2Reading& out) override;
    SensorStatus reset() override;
    const char* name() const override { return "SpO2 (unconfirmed hardware)"; }
    bool is_simulated() const override { return false; }

private:
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_SPO2_DRIVER_HPP
