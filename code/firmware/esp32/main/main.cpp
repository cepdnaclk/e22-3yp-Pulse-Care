/**
 * @file main.cpp
 * @brief Pulse Care ESP32 firmware entry point (Stage 1 software foundation).
 *
 * Uses simulated AD8232 ECG and MPU6050 accelerometer drivers behind abstract
 * IEcgSensor / IAccelSensor interfaces so physical hardware can be plugged in
 * during Stage 11 without changing the acquisition pipeline.
 *
 * Compiles under:
 *   1. ESP-IDF (target: esp32, ESP32 DevKit V1) via app_main().
 *   2. Host C++17 compiler (g++) via main() for hardware-free verification.
 */

#include <cstdint>
#include <cstdio>

#include "ad8232_sim.hpp"
#include "data_acquisition.hpp"
#include "mpu6050_sim.hpp"

#ifdef ESP_PLATFORM
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#endif

namespace {

constexpr uint32_t kSamplingRateHz = 250U;
constexpr char kTag[] = "pulse_care_main";

void log_sample(const pulse_care::SensorSample& sample) {
#ifdef ESP_PLATFORM
    ESP_LOGI(kTag,
             "seq=%lu t=%llu us ecg=%.3f mV adc=%u accel=(%.3f, %.3f, %.3f) g valid=%d",
             static_cast<unsigned long>(sample.sequence_id),
             static_cast<unsigned long long>(sample.timestamp_us),
             static_cast<double>(sample.ecg_mv),
             static_cast<unsigned int>(sample.ecg_raw_adc),
             static_cast<double>(sample.accel_x_g),
             static_cast<double>(sample.accel_y_g),
             static_cast<double>(sample.accel_z_g),
             sample.valid ? 1 : 0);
#else
    std::printf("[%s] seq=%lu t=%llu us ecg=%.3f mV adc=%u accel=(%.3f, %.3f, %.3f) g valid=%d\n",
                kTag,
                static_cast<unsigned long>(sample.sequence_id),
                static_cast<unsigned long long>(sample.timestamp_us),
                static_cast<double>(sample.ecg_mv),
                static_cast<unsigned int>(sample.ecg_raw_adc),
                static_cast<double>(sample.accel_x_g),
                static_cast<double>(sample.accel_y_g),
                static_cast<double>(sample.accel_z_g),
                sample.valid ? 1 : 0);
#endif
}

#ifdef ESP_PLATFORM
void acquisition_task(void* arg) {
    (void)arg;
    pulse_care::SimulatedEcgSensor ecg_sensor{};
    pulse_care::SimulatedMpu6050Sensor accel_sensor{};
    pulse_care::AcquisitionConfig acq_config{};
    acq_config.sampling_rate_hz = kSamplingRateHz;

    pulse_care::DataAcquisitionPipeline pipeline(ecg_sensor, accel_sensor, acq_config);
    const pulse_care::SensorStatus init_status = pipeline.init();
    if (init_status != pulse_care::SensorStatus::OK) {
        ESP_LOGE(kTag,
                 "Failed to initialize acquisition pipeline: %s",
                 pulse_care::sensor_status_to_string(init_status));
        vTaskDelete(nullptr);
        return;
    }

    ESP_LOGI(kTag,
             "Pulse Care Stage 1 started (target=ESP32, fs=%lu Hz, ecg=%s, accel=%s)",
             static_cast<unsigned long>(kSamplingRateHz),
             ecg_sensor.name(),
             accel_sensor.name());

    const TickType_t period_ticks = pdMS_TO_TICKS(1000U / kSamplingRateHz);
    TickType_t last_wake_tick = xTaskGetTickCount();

    while (true) {
        const uint64_t timestamp_us = static_cast<uint64_t>(esp_timer_get_time());
        pulse_care::SensorSample sample{};
        const pulse_care::SensorStatus status =
            pipeline.acquire_sample(timestamp_us, sample);

        if (status != pulse_care::SensorStatus::OK) {
            ESP_LOGW(kTag,
                     "Acquisition error: %s",
                     pulse_care::sensor_status_to_string(status));
        } else if ((sample.sequence_id % kSamplingRateHz) == 0U) {
            // Log once per second during Stage 1 verification.
            log_sample(sample);
        }

        // Keep ring buffer drained in Stage 1 until Stage 10 adds on-device DSP/ML.
        pulse_care::SensorSample drained{};
        while (pipeline.pop_sample(drained)) {
        }

        vTaskDelayUntil(&last_wake_tick, period_ticks);
    }
}
#endif

}  // namespace

#ifdef ESP_PLATFORM
extern "C" void app_main(void) {
    xTaskCreate(acquisition_task, "acq_task", 4096U, nullptr, 5, nullptr);
}
#else
int main() {
    pulse_care::SimulatedEcgSensor ecg_sensor{};
    pulse_care::SimulatedMpu6050Sensor accel_sensor{};
    pulse_care::AcquisitionConfig acq_config{};
    acq_config.sampling_rate_hz = kSamplingRateHz;

    pulse_care::DataAcquisitionPipeline pipeline(ecg_sensor, accel_sensor, acq_config);
    const pulse_care::SensorStatus init_status = pipeline.init();
    if (init_status != pulse_care::SensorStatus::OK) {
        std::fprintf(stderr,
                     "Pipeline init failed: %s\n",
                     pulse_care::sensor_status_to_string(init_status));
        return 1;
    }

    const uint64_t interval_us = pipeline.sample_interval_us();
    constexpr uint32_t kDemoSamples = 250U;  // 1 second of simulated data
    for (uint32_t i = 0U; i < kDemoSamples; ++i) {
        const uint64_t timestamp_us = static_cast<uint64_t>(i) * interval_us;
        pulse_care::SensorSample sample{};
        const pulse_care::SensorStatus status =
            pipeline.acquire_sample(timestamp_us, sample);
        if (status != pulse_care::SensorStatus::OK) {
            std::fprintf(stderr,
                         "Acquire failed at sample %lu: %s\n",
                         static_cast<unsigned long>(i),
                         pulse_care::sensor_status_to_string(status));
            return 1;
        }
        if ((i % 50U) == 0U) {
            log_sample(sample);
        }
    }

    const pulse_care::AcquisitionStats s = pipeline.stats();
    std::printf("[%s] Host demo complete: total=%lu valid=%lu invalid=%lu dropped=%lu\n",
                kTag,
                static_cast<unsigned long>(s.total_samples),
                static_cast<unsigned long>(s.valid_samples),
                static_cast<unsigned long>(s.invalid_samples),
                static_cast<unsigned long>(s.dropped_samples));
    return 0;
}
#endif
