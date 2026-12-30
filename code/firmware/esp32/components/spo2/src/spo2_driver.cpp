#include "spo2_driver.hpp"

namespace pulse_care {

SensorStatus GenericSpo2Driver::init() {
    initialized_ = false;
    // Physical SpO2 sensor model, interface, and pins are not confirmed yet.
    return SensorStatus::ERR_NOT_IMPLEMENTED;
}

SensorStatus GenericSpo2Driver::read(uint64_t timestamp_us, Spo2Reading& out) {
    (void)timestamp_us;
    out = Spo2Reading{};
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }
    return SensorStatus::ERR_NOT_IMPLEMENTED;
}

SensorStatus GenericSpo2Driver::reset() {
    initialized_ = false;
    return SensorStatus::OK;
}

}  // namespace pulse_care
