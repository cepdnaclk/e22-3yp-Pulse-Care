#ifndef PULSE_CARE_DATA_ACQUISITION_HPP
#define PULSE_CARE_DATA_ACQUISITION_HPP

#include <cstddef>
#include <cstdint>

#include "sample_buffer.hpp"
#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Runtime configuration for the synchronized acquisition pipeline.
 */
struct AcquisitionConfig {
    uint32_t sampling_rate_hz = 250U;
    uint32_t max_allowed_jitter_us = 2000U;
};

/**
 * @brief Counters tracking acquisition health and timing integrity.
 */
struct AcquisitionStats {
    uint32_t total_samples = 0U;
    uint32_t valid_samples = 0U;
    uint32_t invalid_samples = 0U;
    uint32_t ecg_read_errors = 0U;
    uint32_t accel_read_errors = 0U;
    uint32_t lead_off_samples = 0U;
    uint32_t dropped_samples = 0U;
    uint32_t non_monotonic_timestamps = 0U;
    uint64_t last_timestamp_us = 0U;
};

/**
 * @brief Coordinates synchronized acquisition from ECG and accelerometer sensors.
 *
 * Uses abstract IEcgSensor and IAccelSensor interfaces so hardware drivers
 * (AD8232, MPU6050, or replacements) and simulated sensors are interchangeable.
 */
class DataAcquisitionPipeline {
public:
    static constexpr std::size_t kDefaultBufferCapacity = 512U;

    DataAcquisitionPipeline(IEcgSensor& ecg_sensor,
                            IAccelSensor& accel_sensor,
                            const AcquisitionConfig& config = AcquisitionConfig{});

    SensorStatus init();
    SensorStatus acquire_sample(uint64_t timestamp_us, SensorSample& out_sample);
    bool pop_sample(SensorSample& out_sample);
    void reset();

    bool is_initialized() const { return initialized_; }
    const AcquisitionConfig& config() const { return config_; }
    uint32_t sample_interval_us() const;
    std::size_t buffered_count() const { return buffer_.size(); }
    std::size_t buffer_capacity() const { return buffer_.capacity(); }
    AcquisitionStats stats() const;

private:
    IEcgSensor& ecg_sensor_;
    IAccelSensor& accel_sensor_;
    AcquisitionConfig config_{};
    SampleRingBuffer<kDefaultBufferCapacity> buffer_{};
    AcquisitionStats stats_{};
    uint32_t next_sequence_id_ = 0U;
    bool initialized_ = false;
    bool has_last_timestamp_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_DATA_ACQUISITION_HPP
