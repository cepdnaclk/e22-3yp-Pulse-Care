/**
 * @file main.cpp
 * @brief Pulse Care two-ESP32 hardware-free simulation entry point.
 *
 * Runs both Virtual ESP32 Board 1 (acquisition + transmit) and Virtual ESP32
 * Board 2 (receive + validate + independent multi-rate buffers) over an
 * in-memory SimulatedTransport. Compiles under ESP-IDF (app_main) and desktop
 * C++17 compilers (main) without external dependencies.
 */

#include <cstdint>
#include <cstdio>

#include "acquisition_board.hpp"
#include "ad8232_sim.hpp"
#include "mpu6050_sim.hpp"
#include "processing_board.hpp"
#include "spo2_sim.hpp"
#include "transport.hpp"

#ifdef ESP_PLATFORM
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#endif

namespace {

constexpr char kTag[] = "pulse_care_sim";

void run_two_board_demo(uint32_t duration_ms) {
    pulse_care::SimulatedEcgSensor ecg_sensor{};
    pulse_care::SimulatedMpu6050Sensor accel_sensor{};
    pulse_care::SimulatedSpo2Sensor spo2_sensor{};
    pulse_care::SimulatedTransport transport{};

    pulse_care::AcquisitionBoardConfig b1_cfg{};
    b1_cfg.ecg_rate_hz = 250U;     // 4 ms interval (provisional)
    b1_cfg.accel_rate_hz = 100U;   // 10 ms interval (provisional)
    b1_cfg.spo2_rate_hz = 1U;      // 1000 ms interval (provisional)
    b1_cfg.is_simulated = true;

    pulse_care::ProcessingBoardConfig b2_cfg{};
    b2_cfg.comm_timeout_us = 200000ULL;

    pulse_care::AcquisitionBoard board1(
        ecg_sensor, accel_sensor, spo2_sensor, transport, b1_cfg);
    pulse_care::ProcessingBoard board2(transport, b2_cfg);

    if (board1.init() != pulse_care::SensorStatus::OK ||
        board2.init() != pulse_care::SensorStatus::OK) {
#ifdef ESP_PLATFORM
        ESP_LOGE(kTag, "Two-board simulation failed to initialize.");
#else
        std::fprintf(stderr, "[%s] Two-board simulation failed to initialize.\n", kTag);
#endif
        return;
    }

    for (uint32_t t_ms = 0U; t_ms <= duration_ms; ++t_ms) {
        const uint64_t now_us = static_cast<uint64_t>(t_ms) * 1000ULL;
        pulse_care::TelemetryPacket pkt{};
        bool sent = false;
        (void)board1.step(now_us, pkt, sent);
        transport.tick();

        std::size_t processed = 0U;
        (void)board2.poll(now_us, processed);
    }

    const pulse_care::AcquisitionBoardStats b1 = board1.stats();
    const pulse_care::ProcessingBoardStats b2 = board2.stats();
    const pulse_care::ProcessingSnapshot snap = board2.latest_snapshot();

#ifdef ESP_PLATFORM
    ESP_LOGI(kTag,
             "Board1 tx=%lu (ecg=%lu accel=%lu spo2=%lu) | "
             "Board2 valid=%lu corrupt=%lu missing=%lu dup=%lu ooo=%lu | "
             "Buffers ecg=%lu accel=%lu spo2=%lu | "
             "Latest SpO2=%.1f%% PR=%.1f bpm (SIMULATED)",
             static_cast<unsigned long>(b1.packets_sent),
             static_cast<unsigned long>(b1.ecg_samples),
             static_cast<unsigned long>(b1.accel_samples),
             static_cast<unsigned long>(b1.spo2_samples),
             static_cast<unsigned long>(b2.packets_valid),
             static_cast<unsigned long>(b2.packets_corrupted),
             static_cast<unsigned long>(b2.packets_missing),
             static_cast<unsigned long>(b2.packets_duplicate),
             static_cast<unsigned long>(b2.packets_out_of_order),
             static_cast<unsigned long>(board2.ecg_buffered_count()),
             static_cast<unsigned long>(board2.accel_buffered_count()),
             static_cast<unsigned long>(board2.spo2_buffered_count()),
             static_cast<double>(snap.spo2.spo2_percent),
             static_cast<double>(snap.spo2.pulse_rate_bpm));
#else
    std::printf(
        "[%s] Two-board demo complete (%lu ms, ALL DATA SIMULATED)\n"
        "  Board 1 (Acquisition): packets_sent=%lu ecg=%lu accel=%lu spo2=%lu errors=%lu\n"
        "  Board 2 (Processing):  valid=%lu corrupt=%lu missing=%lu dup=%lu ooo=%lu link_ok=%d\n"
        "  Board 2 Buffers:       ecg=%lu accel=%lu spo2=%lu\n"
        "  Latest Snapshot:       ecg=%.3f mV (t=%llu us) | "
        "accel=(%.3f, %.3f, %.3f) g (t=%llu us) | "
        "spo2=%.2f%% pr=%.1f bpm (t=%llu us, sim=%d)\n",
        kTag,
        static_cast<unsigned long>(duration_ms),
        static_cast<unsigned long>(b1.packets_sent),
        static_cast<unsigned long>(b1.ecg_samples),
        static_cast<unsigned long>(b1.accel_samples),
        static_cast<unsigned long>(b1.spo2_samples),
        static_cast<unsigned long>(b1.send_errors),
        static_cast<unsigned long>(b2.packets_valid),
        static_cast<unsigned long>(b2.packets_corrupted),
        static_cast<unsigned long>(b2.packets_missing),
        static_cast<unsigned long>(b2.packets_duplicate),
        static_cast<unsigned long>(b2.packets_out_of_order),
        b2.comm_link_ok ? 1 : 0,
        static_cast<unsigned long>(board2.ecg_buffered_count()),
        static_cast<unsigned long>(board2.accel_buffered_count()),
        static_cast<unsigned long>(board2.spo2_buffered_count()),
        static_cast<double>(snap.ecg.ecg_mv),
        static_cast<unsigned long long>(snap.ecg.timestamp_us),
        static_cast<double>(snap.accel.ax_g),
        static_cast<double>(snap.accel.ay_g),
        static_cast<double>(snap.accel.az_g),
        static_cast<unsigned long long>(snap.accel.timestamp_us),
        static_cast<double>(snap.spo2.spo2_percent),
        static_cast<double>(snap.spo2.pulse_rate_bpm),
        static_cast<unsigned long long>(snap.spo2.timestamp_us),
        snap.spo2.is_simulated ? 1 : 0);
#endif
}

}  // namespace

#ifdef ESP_PLATFORM
extern "C" void app_main(void) {
    run_two_board_demo(1000U);
    while (true) {
        vTaskDelay(pdMS_TO_TICKS(1000U));
    }
}
#else
int main() {
    run_two_board_demo(1000U);
    return 0;
}
#endif
