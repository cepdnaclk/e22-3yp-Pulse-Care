# Pulse Care – Development Roadmap

> Updated to reflect the **two-ESP32 DevKit V1 architecture** (Board 1: acquisition, Board 2: processing).

| Stage | Title | Primary Board / Environment | Status |
|---|---|---|---|
| Stage 0 | Repository Inspection & Setup | Repo / Git | Completed |
| Stage 1 | ESP32 Software Foundation + Two-ESP32 Architecture (Hardware-Free) | Shared C++17 + Python simulators | Implemented & Host-Tested (ESP-IDF build pending) |
| Stage 2 | Dataset Exploration & ML Environment | Google Colab / Python | Pending |
| Stage 3 | Preprocessing & Record-Independent Splits | Python | Pending |
| Stage 4 | LMS Adaptive Filtering | Python (target: Board 2) | Pending |
| Stage 5 | Signal Quality Assessment | Python (target: Board 2) | Pending |
| Stage 6 | R-Peak Detection & Beat Segmentation | Python (target: Board 2) | Pending |
| Stage 7 | Lightweight 1D CNN Training & Evaluation | Google Colab / Python (target: Board 2) | Pending |
| Stage 8 | Decision Logic & Pipeline Integration | Python (target: Board 2) | Pending |
| Stage 9 | Local Python Application & Optional MQTT | Python / MQTT | Pending |
| Stage 10 | INT8 Quantization & Two-Board ESP32 Firmware Deployment | Board 1 + Board 2 ESP-IDF builds | Pending |
| Stage 11 | Final Hardware Integration (AD8232, MPU6050, confirmed SpO2, link, alerts) | Physical Board 1 + Board 2 | Pending |

## Deferred Items (Do Not Start Early)

- Physical SpO2 sensor model, driver, and GPIO pinout (awaiting hardware confirmation).
- Physical inter-board UART or ESP-NOW driver implementation (abstracted behind `ITransport`).
- ESP-IDF cross-compilation (`idf.py set-target esp32 && idf.py build`) for both `board1_acquisition/` and `board2_processing/` once ESP-IDF v5.x is installed locally.
- LMS filtering and 1D CNN inference (deferred until Stages 2–7 validate algorithms on real datasets).
