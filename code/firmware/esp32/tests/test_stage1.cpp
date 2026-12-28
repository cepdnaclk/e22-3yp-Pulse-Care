/**
 * @file test_stage1.cpp
 * @brief Host-side unit tests for Stage 1 ESP32 software foundation.
 *
 * Compile and run with any C++17 compiler (no ESP-IDF required):
 *   g++ -std=c++17 -Wall -Wextra -Werror \
 *     -I code/firmware/esp32/components/data_acquisition/include \
 *     -I code/firmware/esp32/components/ad8232/include \
 *     -I code/firmware/esp32/components/mpu6050/include \
 *     code/firmware/esp32/components/data_acquisition/src/data_acquisition.cpp \
 *     code/firmware/esp32/components/ad8232/src/ad8232_driver.cpp \
 *     code/firmware/esp32/components/ad8232/src/ad8232_sim.cpp \
 *     code/firmware/esp32/components/mpu6050/src/mpu6050_driver.cpp \
 *     code/firmware/esp32/components/mpu6050/src/mpu6050_sim.cpp \
 *     code/firmware/esp32/tests/test_stage1.cpp \
 *     -o build_host/test_stage1
 */

#include <cmath>
#include <cstdint>
#include <cstdio>

#include "ad8232_driver.hpp"
#include "ad8232_sim.hpp"
#include "data_acquisition.hpp"
#include "mpu6050_driver.hpp"
#include "mpu6050_sim.hpp"
#include "sample_buffer.hpp"

namespace {

int g_failures = 0;

void check(bool condition, const char* message) {
    if (!condition) {
        std::fprintf(stderr, "FAIL: %s\n", message);
        ++g_failures;
    }
}

void test_hardware_driver_stubs() {
    pulse_care::Ad8232Driver ecg_hw{};
    pulse_care::Mpu6050Driver accel_hw{};
    pulse_care::EcgReading ecg_out{};
    pulse_care::AccelReading accel_out{};

    check(!ecg_hw.is_simulated(), "Ad8232Driver reports not simulated");
    check(!accel_hw.is_simulated(), "Mpu6050Driver reports not simulated");
    check(ecg_hw.init() == pulse_care::SensorStatus::ERR_NOT_IMPLEMENTED,
          "Ad8232Driver init returns ERR_NOT_IMPLEMENTED in Stage 1");
    check(accel_hw.init() == pulse_care::SensorStatus::ERR_NOT_IMPLEMENTED,
          "Mpu6050Driver init returns ERR_NOT_IMPLEMENTED in Stage 1");
    check(ecg_hw.read(0U, ecg_out) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "Ad8232Driver read before init returns ERR_NOT_INITIALIZED");
    check(accel_hw.read(0U, accel_out) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "Mpu6050Driver read before init returns ERR_NOT_INITIALIZED");
}

void test_simulated_ecg() {
    pulse_care::EcgSimConfig cfg{};
    cfg.heart_rate_bpm = 60.0f;  // 1 beat per second
    cfg.noise_std_mv = 0.0f;
    cfg.baseline_drift_mv = 0.0f;
    pulse_care::SimulatedEcgSensor ecg(cfg);

    pulse_care::EcgReading reading{};
    check(ecg.read(0U, reading) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "SimulatedEcgSensor read before init fails");
    check(ecg.init() == pulse_care::SensorStatus::OK,
          "SimulatedEcgSensor init succeeds");

    // R-peak template center is at phase = 0.275 -> 275000 us at 60 bpm.
    check(ecg.read(275000U, reading) == pulse_care::SensorStatus::OK,
          "SimulatedEcgSensor reads R-peak");
    check(reading.valid && !reading.lead_off, "ECG R-peak reading is valid");
    check(reading.ecg_mv > 0.90f && reading.ecg_mv < 1.10f,
          "ECG R-peak amplitude near 1.0 mV");
    check(reading.raw_adc <= cfg.adc_max_value, "ECG ADC value in range");

    // Lead-off marks reading invalid while keeping driver OK.
    ecg.set_lead_off(true);
    check(ecg.read(280000U, reading) == pulse_care::SensorStatus::OK,
          "SimulatedEcgSensor lead-off returns OK status");
    check(reading.lead_off && !reading.valid,
          "SimulatedEcgSensor lead-off sets flags properly");
    ecg.set_lead_off(false);

    // Motion artifact coupling shifts sample deterministically.
    pulse_care::EcgReading clean{};
    pulse_care::EcgReading artifact{};
    ecg.set_motion_artifact_g(0.0f);
    ecg.read(100000U, clean);
    ecg.set_motion_artifact_g(1.0f);
    ecg.read(100000U, artifact);
    check(std::fabs((artifact.ecg_mv - clean.ecg_mv) - cfg.motion_artifact_gain) < 1e-4f,
          "ECG motion artifact delta matches configured gain");

    // Invalid config rejected.
    pulse_care::EcgSimConfig bad{};
    bad.heart_rate_bpm = -10.0f;
    pulse_care::SimulatedEcgSensor bad_ecg(bad);
    check(bad_ecg.init() == pulse_care::SensorStatus::ERR_INVALID_ARG,
          "SimulatedEcgSensor rejects negative heart rate");
}

void test_simulated_mpu6050() {
    pulse_care::AccelSimConfig cfg{};
    cfg.activity_mode = pulse_care::ActivityMode::REST;
    cfg.noise_std_g = 0.0f;
    pulse_care::SimulatedMpu6050Sensor accel(cfg);

    pulse_care::AccelReading r{};
    check(accel.read(0U, r) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "SimulatedMpu6050Sensor read before init fails");
    check(accel.init() == pulse_care::SensorStatus::OK,
          "SimulatedMpu6050Sensor init succeeds");

    check(accel.read(0U, r) == pulse_care::SensorStatus::OK,
          "SimulatedMpu6050Sensor read succeeds");
    check(r.valid, "REST accel reading is valid");
    check(std::fabs(r.az_g - 1.0f) < 0.05f, "REST Z-axis near 1g gravity");

    // RUNNING should produce noticeably higher dynamic acceleration than REST.
    accel.set_activity_mode(pulse_care::ActivityMode::RUNNING);
    float max_dyn_run = 0.0f;
    for (uint32_t i = 0U; i < 100U; ++i) {
        accel.read(static_cast<uint64_t>(i) * 4000U, r);
        const float mag = std::sqrt((r.ax_g * r.ax_g) + (r.ay_g * r.ay_g) + (r.az_g * r.az_g));
        const float dyn = std::fabs(mag - 1.0f);
        if (dyn > max_dyn_run) {
            max_dyn_run = dyn;
        }
        check(std::fabs(r.ax_g) <= cfg.accel_range_g &&
                  std::fabs(r.ay_g) <= cfg.accel_range_g &&
                  std::fabs(r.az_g) <= cfg.accel_range_g,
              "RUNNING accel values clamped within full-scale range");
    }
    check(max_dyn_run > 0.5f, "RUNNING produces dynamic accel > 0.5g");
}

void test_ring_buffer_overwrite() {
    pulse_care::SampleRingBuffer<3U> buf{};
    pulse_care::SensorSample s{};
    for (uint32_t i = 0U; i < 5U; ++i) {
        s.sequence_id = i;
        s.timestamp_us = static_cast<uint64_t>(i) * 4000U;
        const bool ok = buf.push(s);
        if (i < 3U) {
            check(ok, "Ring buffer push fits before full");
        } else {
            check(!ok, "Ring buffer push signals overwrite when full");
        }
    }
    check(buf.size() == 3U, "Ring buffer size stays at capacity");
    check(buf.dropped_count() == 2U, "Ring buffer tracks dropped count");

    pulse_care::SensorSample popped{};
    check(buf.pop(popped) && popped.sequence_id == 2U,
          "Ring buffer preserves newest 3 samples in FIFO order");
    check(buf.pop(popped) && popped.sequence_id == 3U, "Ring buffer FIFO item 2");
    check(buf.pop(popped) && popped.sequence_id == 4U, "Ring buffer FIFO item 3");
    check(!buf.pop(popped), "Ring buffer pop on empty returns false");
}

void test_acquisition_pipeline() {
    pulse_care::SimulatedEcgSensor ecg{};
    pulse_care::SimulatedMpu6050Sensor accel{};
    pulse_care::AcquisitionConfig cfg{};
    cfg.sampling_rate_hz = 250U;
    pulse_care::DataAcquisitionPipeline pipeline(ecg, accel, cfg);

    pulse_care::SensorSample sample{};
    check(pipeline.acquire_sample(0U, sample) == pulse_care::SensorStatus::ERR_NOT_INITIALIZED,
          "Pipeline acquire before init fails");
    check(pipeline.init() == pulse_care::SensorStatus::OK, "Pipeline init succeeds");
    check(pipeline.sample_interval_us() == 4000U, "250 Hz interval is 4000 us");

    // Acquire 10 synchronized samples.
    for (uint32_t i = 0U; i < 10U; ++i) {
        const uint64_t ts = static_cast<uint64_t>(i) * 4000U;
        check(pipeline.acquire_sample(ts, sample) == pulse_care::SensorStatus::OK,
              "Pipeline acquire succeeds");
        check(sample.sequence_id == i, "Sequence ID increments monotonically");
        check(sample.timestamp_us == ts, "Sample timestamp matches request");
        check(sample.valid, "Sample marked valid");
    }

    // Trigger non-monotonic timestamp and lead-off tracking.
    ecg.set_lead_off(true);
    pipeline.acquire_sample(1000U, sample);
    check(!sample.valid && sample.lead_off, "Pipeline marks lead-off sample invalid");

    const pulse_care::AcquisitionStats stats = pipeline.stats();
    check(stats.total_samples == 11U, "Pipeline total_samples == 11");
    check(stats.valid_samples == 10U, "Pipeline valid_samples == 10");
    check(stats.invalid_samples == 1U, "Pipeline invalid_samples == 1");
    check(stats.lead_off_samples == 1U, "Pipeline lead_off_samples == 1");
    check(stats.non_monotonic_timestamps == 1U,
          "Pipeline detects non-monotonic timestamp");
    check(pipeline.buffered_count() == 11U, "Pipeline buffered_count == 11");

    // Trigger ring-buffer wrap (> 512 samples).
    ecg.set_lead_off(false);
    for (uint32_t i = 0U; i < 520U; ++i) {
        pipeline.acquire_sample(100000U + (static_cast<uint64_t>(i) * 4000U), sample);
    }
    check(pipeline.stats().dropped_samples > 0U,
          "Pipeline tracks dropped samples when buffer overflows");
    check(pipeline.buffered_count() == pipeline.buffer_capacity(),
          "Pipeline buffer count capped at capacity");

    pipeline.reset();
    check(pipeline.buffered_count() == 0U, "Pipeline reset clears buffer");
    check(pipeline.stats().total_samples == 0U, "Pipeline reset clears stats");
}

void test_deterministic_cross_language_reference() {
    pulse_care::EcgSimConfig ecg_cfg{};
    ecg_cfg.heart_rate_bpm = 60.0f;
    ecg_cfg.baseline_drift_mv = 0.0f;
    ecg_cfg.noise_std_mv = 0.0f;
    pulse_care::SimulatedEcgSensor ecg(ecg_cfg);
    ecg.init();

    pulse_care::EcgReading r{};
    ecg.read(275000U, r);
    std::printf("REF_CPP_ECG_R_PEAK=%.6f\n", static_cast<double>(r.ecg_mv));
}

}  // namespace

int main() {
    test_hardware_driver_stubs();
    test_simulated_ecg();
    test_simulated_mpu6050();
    test_ring_buffer_overwrite();
    test_acquisition_pipeline();
    test_deterministic_cross_language_reference();

    if (g_failures == 0) {
        std::printf("PASS: All Stage 1 C++ host tests passed.\n");
        return 0;
    }
    std::fprintf(stderr, "FAIL: %d check(s) failed.\n", g_failures);
    return 1;
}
