# Pulse Care – Hardware Design (Two-ESP32 Architecture)

> Research prototype — do not connect to a human subject without proper electrical safety isolation and supervision.

## 1. Confirmed Microcontrollers

| Board | Model | IDF Target | Primary Role | Status |
|---|---|---|---|---|
| **Board 1** | ESP32 DevKit V1 | `esp32` | Sensor acquisition, timestamping, packet creation, transmit | **Not yet received** (developing with simulators) |
| **Board 2** | ESP32 DevKit V1 | `esp32` | Packet validation, buffering, future LMS/SQA/R-peak/CNN/SpO2 processing | Target confirmed |

## 2. Sensors & Ownership (Board 1)

| Component | Owner | Selection Status | Interface / Pins | Provisional Rate |
|---|---|---|---|---|
| AD8232 (ECG front-end) | Board 1 | **Confirmed sensor** | ADC — **GPIO TBD** | 250 Hz (revisit in Stage 1A.2 / 1A.3) |
| MPU6050 (3-axis accelerometer) | Board 1 | **Confirmed sensor** | I2C — **GPIO TBD** | 100 Hz (revisit in Stage 1A.2 / 1A.3) |
| SpO2 sensor | Board 1 | **Model NOT confirmed** | **TBD** | 1 Hz (placeholder) |

## 3. Inter-Board Communication Link

| Property | Status |
|---|---|
| Physical transport | **Not finalized** — `ITransport` supports future UART or ESP-NOW |
| Wiring / GPIO pins | **TBD** (intentionally unassigned in software foundation) |
| Packet framing | 70-byte little-endian binary frame with sync header + CRC-16/CCITT-FALSE |

## 4. Board 2 Outputs (Planned)

- Warning LED and buzzer: **Proposed**, GPIO assignments **TBD**, deferred to Stage 2 (standalone ESP32 deployment / hardware integration).

## 5. Unconfirmed Hardware Details

1. Exact SpO2 sensor model, supply voltage, bus protocol, library/driver requirements, and native sampling rate.
2. Final AD8232 and MPU6050 GPIO pin assignments on Board 1 (confirming safe ADC1 channels if wireless/ESP-NOW is enabled).
3. Final inter-board link choice (UART vs. ESP-NOW) and power/ground sharing between both DevKit V1 boards.
4. Final sampling rates after auditing ScientISST MOVE, MIT-BIH Arrhythmia, and NSTDB in Stage 1A.2.
5. Electrical safety, enclosure, battery regulation, and ECG lead/electrode selection.
