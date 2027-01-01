# Pulse Care – Development Roadmap

> Aligned with the original **Movement-Aware Intelligent ECG Monitoring System**
> architecture and the **two-ESP32 DevKit V1** design (Board 1: acquisition,
> Board 2: processing).

## Architecture Summary

- **ESP32 Board 1 (Acquisition):** Acquires AD8232 (ECG), MPU6050 (movement/accelerometer), and SpO₂ (model TBD) data and transmits packets to Board 2.
- **ESP32 Board 2 (Processing):** Receives data and eventually performs LMS adaptive filtering (accelerometer references), signal quality assessment, R-peak detection, beat segmentation, lightweight 1D CNN heartbeat classification (labelled ECG), multi-beat decision logic, SpO₂ integration, and alert generation.

## Stage Roadmap

| Stage | Title | Primary Board / Environment | Status |
|---|---|---|---|
| Stage 0 | Repository Inspection & Setup | Repo / Git | Completed |
| Stage 1 (Foundation) | Two-ESP32 Software Foundation (Hardware-Free: Board 1 → Transport → Board 2 + SpO₂) | Shared C++17 + Python simulators | Implemented & Host-Tested (ESP-IDF build pending) |
| **Stage 1A.1 & 1A.2** | **ML Environment Setup and Dataset Exploration** | Google Colab / Python | **Notebook & Helpers Ready (Real dataset run pending)** |
| **Stage 1A.3** | **Preprocessing and Data Preparation** | Python | Pending |
| Stage 1A.4 | LMS Adaptive Filtering (accelerometer references) | Python (target: Board 2) | Pending |
| Stage 1A.5 | Signal Quality Assessment | Python (target: Board 2) | Pending |
| Stage 1A.6 | R-Peak Detection & Beat Segmentation | Python (target: Board 2) | Pending |
| Stage 1A.7 | Lightweight 1D CNN Training & Evaluation (labelled ECG) | Google Colab / Python (target: Board 2) | Pending |
| Stage 1A.8 | Multi-Beat Decision Logic & Pipeline Integration | Python (target: Board 2) | Pending |
| Stage 1B | Local Python Application & Optional MQTT Streaming | Python / MQTT | Pending |
| **Stage 2** | **Standalone ESP32 Deployment** (INT8 quantization, TFLite Micro, Board 1 + Board 2 ESP-IDF deployment, final hardware integration) | Physical Board 1 + Board 2 | Pending |

## Deferred Items (Do Not Start Early)

- Physical SpO₂ sensor model, driver, and GPIO pinout (awaiting hardware confirmation).
- Physical inter-board UART or ESP-NOW driver implementation (abstracted behind `ITransport`).
- ESP-IDF cross-compilation (`idf.py set-target esp32 && idf.py build`) for both `board1_acquisition/` and `board2_processing/` once ESP-IDF v5.x is installed locally.
- LMS adaptive filtering (Stage 1A.4) and 1D CNN training/inference (Stage 1A.7) remain strictly separate and deferred until Stage 1A.1–1A.3 are completed and verified on real datasets.
