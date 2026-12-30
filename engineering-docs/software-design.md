# Pulse Care – Software Design (Two-ESP32 Foundation)

## 1. Firmware Module Structure (`code/firmware/esp32/`)

```text
code/firmware/esp32/
├── board1_acquisition/           # Future standalone ESP-IDF build for Board 1
│   ├── CMakeLists.txt
│   ├── sdkconfig.defaults
│   └── main/main.cpp
├── board2_processing/            # Future standalone ESP-IDF build for Board 2
│   ├── CMakeLists.txt
│   ├── sdkconfig.defaults
│   └── main/main.cpp
├── components/
│   ├── data_acquisition/         # Shared sensor types, RingBuffer<T,N>, Stage 1 pipeline
│   ├── ad8232/                   # AD8232 driver stub + deterministic P-QRS-T simulator
│   ├── mpu6050/                  # MPU6050 driver stub + deterministic 3-axis accel sim
│   ├── spo2/                     # Generic ISpo2Sensor stub + deterministic simulator
│   ├── board_comm/               # TelemetryPacket v1 codec (CRC-16) + ITransport + SimulatedTransport
│   ├── acquisition_board/        # Board 1 multi-rate acquisition & packet transmit logic
│   ├── processing_board/         # Board 2 validation, seq/ts tracking, per-sensor buffers, stats
│   └── (lms_filter, signal_quality, r_peak_detection, beat_segmentation,
│        cnn_inference, decision_engine, alerts)  # Empty placeholders for later stages
├── main/                         # Combined host/ESP-IDF two-board simulation runner
└── tests/
    ├── test_stage1.cpp           # Preserved Stage 1 unit tests
    └── test_two_board.cpp        # Two-ESP32 protocol, fault, and integration tests
```

All embedded components are written in portable **C++17** with:
- Zero dynamic heap allocation in hot paths (`std::array`-backed static ring buffers and frame buffers).
- No ESP-IDF-only dependencies inside sensor interfaces, packet protocol, Board 1, or Board 2 logic so they compile identically on desktop (`g++` / MSVC) and future ESP-IDF (`esp32`) builds.
- Exceptions and RTTI disabled in `sdkconfig.defaults`.

## 2. Python Simulator Structure (`code/simulator/`)

| Module | Role |
|---|---|
| `mock_ecg_sensor.py` | Preserved deterministic AD8232 simulator |
| `mock_mpu6050.py` | Preserved deterministic MPU6050 simulator |
| `sensor_data_generator.py` | Preserved Stage 1 combined CSV/JSON generator |
| `acquisition_simulator.py` | Preserved Stage 1 single-rate pipeline CLI |
| `mock_spo2_sensor.py` | Generic simulated SpO2 + optional pulse rate (`is_simulated=True`) |
| `packet_protocol.py` | Wire-exact 70-byte little-endian codec + CRC-16/CCITT-FALSE |
| `transport.py` | Abstract `Transport` + fault-injecting `SimulatedTransport` |
| `virtual_boards.py` | `VirtualAcquisitionBoard`, `VirtualProcessingBoard`, and CLI simulation |

## 3. Fault Handling & Data Integrity

Board 2 (`ProcessingBoard` / `VirtualProcessingBoard`) handles:
- **Corrupted packets:** Rejected via sync header, length, version, reserved byte, CRC-16, and finite-float checks.
- **Missing packets:** Sequence gap accounting (`seq > highest_seq + 1`).
- **Duplicate packets:** 64-entry sliding bitmask prevents double-buffering duplicate samples.
- **Out-of-order packets:** Accepted when valid & unseen; reconciles previously counted gap within the 64-packet window.
- **Invalid sensor data:** Lead-off ECG samples and out-of-range SpO2/pulse-rate readings are flagged invalid and counted.
- **Buffer overflow:** Fixed-capacity per-sensor ring buffers overwrite oldest samples and track `ecg_dropped`, `accel_dropped`, `spo2_dropped`.
- **Communication interruption:** Local monotonic timestamp gap > `comm_timeout_us` sets `comm_link_ok = false` and increments `comm_interruptions`.
