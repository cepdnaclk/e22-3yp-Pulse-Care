/**
 * @file main.cpp
 * @brief ESP32 Board 2 (Processing) entry point.
 *
 * Receives TelemetryPackets via the abstract ITransport interface, validates
 * CRC/version/sequence/timestamps, maintains independent ECG/accel/SpO2 ring
 * buffers, and reports communication statistics.
 *
 * Future stages will attach LMS adaptive filtering, SQA, R-peak detection,
 * heartbeat segmentation, lightweight 1D CNN, decision logic, and SpO2
 * monitoring to ProcessingBoard's buffers.
 */

#include <cstdint>

#include "processing_board.hpp"
#include "transport.hpp"

#ifdef ESP_PLATFORM
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace {

constexpr char kTag[] = "pulse_care_board2";
constexpr uint32_t kPollTickMs = 5U;

void board2_task(void* arg) {
    (void)arg;
    pulse_care::SimulatedTransport transport{};  // Replace with UART/ESP-NOW later
    if (transport.init() != pulse_care::SensorStatus::OK) {
        ESP_LOGE(kTag, "Transport initialization failed.");
        vTaskDelete(nullptr);
        return;
    }

    pulse_care::ProcessingBoardConfig cfg{};
    cfg.comm_timeout_us = 200000ULL;
    pulse_care::ProcessingBoard board2(transport, cfg);
    if (board2.init() != pulse_care::SensorStatus::OK) {
        ESP_LOGE(kTag, "Board 2 initialization failed.");
        vTaskDelete(nullptr);
        return;
    }

    ESP_LOGI(kTag, "Board 2 started (waiting for packets on abstract ITransport)");
    TickType_t last_wake = xTaskGetTickCount();
    uint32_t loop_counter = 0U;

    while (true) {
        const uint64_t now_us = static_cast<uint64_t>(esp_timer_get_time());
        std::size_t processed = 0U;
        (void)board2.poll(now_us, processed);

        if ((++loop_counter % 200U) == 0U) {
            const pulse_care::ProcessingBoardStats s = board2.stats();
            ESP_LOGI(kTag,
                     "rx valid=%lu corrupt=%lu missing=%lu dup=%lu ooo=%lu link=%d",
                     static_cast<unsigned long>(s.packets_valid),
                     static_cast<unsigned long>(s.packets_corrupted),
                     static_cast<unsigned long>(s.packets_missing),
                     static_cast<unsigned long>(s.packets_duplicate),
                     static_cast<unsigned long>(s.packets_out_of_order),
                     s.comm_link_ok ? 1 : 0);
        }
        vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(kPollTickMs));
    }
}

}  // namespace

extern "C" void app_main(void) {
    xTaskCreate(board2_task, "board2_proc", 4096U, nullptr, 5, nullptr);
}
#endif
