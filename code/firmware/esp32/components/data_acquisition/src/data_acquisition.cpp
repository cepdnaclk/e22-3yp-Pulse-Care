#include "data_acquisition.hpp"

namespace pulse_care {

DataAcquisitionPipeline::DataAcquisitionPipeline(IEcgSensor& ecg_sensor,
                                                 IAccelSensor& accel_sensor,
                                                 const AcquisitionConfig& config)
    : ecg_sensor_(ecg_sensor), accel_sensor_(accel_sensor), config_(config) {}

SensorStatus DataAcquisitionPipeline::init() {
    if (config_.sampling_rate_hz == 0U) {
        return SensorStatus::ERR_INVALID_ARG;
    }

    const SensorStatus ecg_status = ecg_sensor_.init();
    if (ecg_status != SensorStatus::OK) {
        return ecg_status;
    }

    const SensorStatus accel_status = accel_sensor_.init();
    if (accel_status != SensorStatus::OK) {
        return accel_status;
    }

    buffer_.clear();
    stats_ = AcquisitionStats{};
    next_sequence_id_ = 0U;
    has_last_timestamp_ = false;
    initialized_ = true;
    return SensorStatus::OK;
}

SensorStatus DataAcquisitionPipeline::acquire_sample(uint64_t timestamp_us,
                                                     SensorSample& out_sample) {
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    if (has_last_timestamp_ && timestamp_us <= stats_.last_timestamp_us) {
        ++stats_.non_monotonic_timestamps;
    }

    EcgReading ecg{};
    AccelReading accel{};
    const SensorStatus ecg_status = ecg_sensor_.read(timestamp_us, ecg);
    const SensorStatus accel_status = accel_sensor_.read(timestamp_us, accel);

    if (ecg_status != SensorStatus::OK) {
        ++stats_.ecg_read_errors;
    }
    if (accel_status != SensorStatus::OK) {
        ++stats_.accel_read_errors;
    }

    SensorSample sample{};
    sample.sequence_id = next_sequence_id_++;
    sample.timestamp_us = timestamp_us;
    sample.ecg_mv = ecg.ecg_mv;
    sample.ecg_raw_adc = ecg.raw_adc;
    sample.lead_off = ecg.lead_off;
    sample.accel_x_g = accel.ax_g;
    sample.accel_y_g = accel.ay_g;
    sample.accel_z_g = accel.az_g;
    sample.valid = (ecg_status == SensorStatus::OK) &&
                   (accel_status == SensorStatus::OK) &&
                   ecg.valid &&
                   accel.valid &&
                   !ecg.lead_off;

    ++stats_.total_samples;
    if (sample.lead_off) {
        ++stats_.lead_off_samples;
    }
    if (sample.valid) {
        ++stats_.valid_samples;
    } else {
        ++stats_.invalid_samples;
    }

    stats_.last_timestamp_us = timestamp_us;
    has_last_timestamp_ = true;

    buffer_.push(sample);
    stats_.dropped_samples = buffer_.dropped_count();
    out_sample = sample;

    if (ecg_status != SensorStatus::OK) {
        return ecg_status;
    }
    if (accel_status != SensorStatus::OK) {
        return accel_status;
    }
    return SensorStatus::OK;
}

bool DataAcquisitionPipeline::pop_sample(SensorSample& out_sample) {
    return buffer_.pop(out_sample);
}

void DataAcquisitionPipeline::reset() {
    ecg_sensor_.reset();
    accel_sensor_.reset();
    buffer_.clear();
    stats_ = AcquisitionStats{};
    next_sequence_id_ = 0U;
    has_last_timestamp_ = false;
}

uint32_t DataAcquisitionPipeline::sample_interval_us() const {
    if (config_.sampling_rate_hz == 0U) {
        return 0U;
    }
    return 1000000U / config_.sampling_rate_hz;
}

AcquisitionStats DataAcquisitionPipeline::stats() const {
    return stats_;
}

}  // namespace pulse_care
