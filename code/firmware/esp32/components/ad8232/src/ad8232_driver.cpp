#include "ad8232_driver.hpp"

namespace pulse_care {

Ad8232Driver::Ad8232Driver(const Ad8232HardwareConfig& config)
    : config_(config) {}

SensorStatus Ad8232Driver::init() {
    if (config_.adc_ref_voltage_v <= 0.0f || config_.adc_bits == 0U) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    initialized_ = false;
    // Hardware ADC1 & GPIO leads-off initialization is deferred to Stage 11
    // after confirming physical sensor selection and wiring.
    return SensorStatus::ERR_NOT_IMPLEMENTED;
}

SensorStatus Ad8232Driver::read(uint64_t timestamp_us, EcgReading& out) {
    (void)timestamp_us;
    out = EcgReading{};
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }
    return SensorStatus::ERR_NOT_IMPLEMENTED;
}

SensorStatus Ad8232Driver::reset() {
    initialized_ = false;
    return SensorStatus::OK;
}

}  // namespace pulse_care
