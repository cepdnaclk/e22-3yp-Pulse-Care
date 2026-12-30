/**
 * @file main.cpp
 * @brief ESP32 Board 1 (Acquisition) entry point.
 *
 * Acquires AD8232 ECG, MPU6050 accelerometer, and generic SpO2 (currently
 * simulated) at independent rates, builds TelemetryPackets, and transmits
 * them through the abstract ITransport interface.
 *
 * Physical sensors, GPIO pins, and final UART/ESP-NOW transport are NOT
 * configured yet. LMS and CNN MUST NOT run on Board 1.
 */

#include <cstdint>

#include "acquisition_board.hpp"
#include "ad8232_sim.hpp"
#include "mpu6050_sim.hpp"
#include "spo2_sim.hpp"
#include "transport.hpp"

#ifdef ESP_PLATFORM
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace {

constexpr char kTag[] = "pulse_care_board1";
constexpr uint32_t kPollTickMs = 1U;

void board1_task(void* arg) {
    (void)arg;
    pulse_care::SimulatedEcgSensor ecg_sensor{};
    pulse_care::SimulatedMpu6050Sensor accel_sensor{};
    pulse_care::SimulatedSpo2Sensor spo2_sensor{};
    pulse_care::SimulatedTransport transport{};  // Replace with UART/ESP-NOW later

    pulse_care::AcquisitionBoardConfig cfg{};
    cfg.ecg_rate_hz = 250U;
    cfg.accel_rate_hz = 100U;
    cfg.spo2_rate_hz = 1U;
    cfg.is_simulated = true;

    pulse_care::AcquisitionBoard board1(
        ecg_sensor, accel_sensor, spo2_sensor, transport, cfg);
    if (board1.init() != pulse_care::SensorStatus::OK) {
        ESP_LOGE(kTag, "Board 1 initialization failed.");
        vTaskDelete(nullptr);
        return;
    }

    ESP_LOGI(kTag, "Board 1 started (SIMULATED sensors + SIMULATED transport)");
    TickType_t last_wake = xTaskGetTickCount();
    while (true) {
        const uint64_t now_us = static_cast<uint64_t>(esp_timer_get_time());
        pulse_care::TelemetryPacket pkt{};
        bool sent = false;
        (void)board1.step(now_us, pkt, sent);
        if (sent && (pkt.sequence_id % 250U) == 0U) {
            const pulse_care::AcquisitionBoardStats s = board1.stats();
            ESP_LOGI(kTag,
                     "tx seq=%lu ecg=%lu accel=%lu spo2=%lu err=%lu (SIMULATED)",
                     static_cast<unsigned long>(pkt.sequence_id),
                     static_cast<unsigned long>(s.ecg_samples),
                     static_cast<unsigned long>(s.accel_samples),
                     static_cast<unsigned long>(s.spo2_samples),
                     static_cast<unsigned long>(s.send_errors));
        }
        vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(kPollTickMs));
    }
}

}  // namespace

extern "C" void app_main(void) {
    xTaskCreate(board1_task, "board1_acq", 4096U, nullptr, 5, nullptr);
}
#endif
