# Pulse Care – System Architecture (Two-ESP32 Design)

> Research prototype for academic engineering development — not a clinically validated diagnostic device.

## 1. Two-ESP32 Overview

Pulse Care separates **sensor acquisition** and **signal processing / ML inference** across two **ESP32 DevKit V1** microcontrollers (`idf_target: esp32`):

```text
┌─────────────────────────────────────────────┐
│        ESP32 Board 1 – Acquisition          │
│                                             │
│  AD8232 (ECG)         [provisional 250 Hz]  │
│  MPU6050 (Accel XYZ)  [provisional 100 Hz]  │
│  SpO2 (model TBD)     [provisional   1 Hz]  │
│               │                             │
│               ▼                             │
│   AcquisitionBoard (per-sensor timestamps,  │
│   sequence numbers, validity flags,sim tag) │
│               │                             │
│               ▼                             │
│   TelemetryPacket v1 (70 B LE + CRC-16)     │
└───────────────┬─────────────────────────────┘
                │
                ▼
     ITransport Abstraction
     ├── SimulatedTransport  (current hardware-free testing)
     ├── UART                (future candidate — TBD)
     └── ESP-NOW             (future candidate — TBD)
                │
                ▼
┌─────────────────────────────────────────────┐
│        ESP32 Board 2 – Processing           │
│                                             │
│   ProcessingBoard:                          │
│   - Frame decode & CRC-16 validation        │
│   - Sequence gap / dup / reorder tracking   │
│   - Timestamp & comm-timeout monitoring     │
│   - Independent static ring buffers:        │
│       ECG   (512 samples)                   │
│       Accel (256 samples)                   │
│       SpO2  ( 64 samples)                   │
│   - Nearest-accel timestamp lookup helper   │
│               │                             │
│               ▼ (future stages — NOT built) │
│   LMS Adaptive Filtering (accel reference)  │
│   → Signal Quality Assessment (SQA)         │
│   → R-Peak Detection & Beat Segmentation    │
│   → Lightweight 1D CNN Inference            │
│   → Multi-Beat Decision Logic               │
│   → SpO2 Monitoring Integration             │
│   → Local LED / Buzzer Alerts               │
└─────────────────────────────────────────────┘
```

**Responsibility rule:** LMS adaptive filtering and 1D CNN inference run **only on Board 2**, never on Board 1.

## 2. Sensor Ownership

| Sensor | Owner | Status | Notes |
|---|---|---|---|
| AD8232 (single-lead ECG) | Board 1 | Confirmed sensor; wiring/GPIO TBD | Hardware stub implemented; simulator active |
| MPU6050 (3-axis accelerometer) | Board 1 | Confirmed sensor; wiring/GPIO TBD | Hardware stub implemented; simulator active |
| SpO2 sensor | Board 1 | **Model NOT confirmed** | Generic `ISpo2Sensor` interface + deterministic simulator (`is_simulated=true`) |
| Warning LED / Buzzer *(planned)* | Board 2 | Proposed; GPIO TBD | Deferred to Stage 10/11 |

## 3. Synchronization Strategy

- ECG, accelerometer, and SpO2 do **not** share identical sampling rates.
- Board 1 polls each sensor against its own independent microsecond interval (`ecg_interval_us`, `accel_interval_us`, `spo2_interval_us`).
- Every packet carries:
  - `packet_timestamp_us` (packet creation time on Board 1)
  - `ecg_timestamp_us`, `accel_timestamp_us`, and `spo2_timestamp_us` independently
  - Presence bits (`ECG_PRESENT`, `ACCEL_PRESENT`, `SPO2_PRESENT`) so Board 2 buffers only sensors actually sampled in that packet.
- Board 2 stores each stream in its own statically allocated ring buffer and exposes `find_nearest_accel(target_timestamp_us)` so future LMS filtering can align asynchronous motion samples to ECG samples.

## 4. Inter-Board Packet Protocol (v1)

Fixed 70-byte little-endian binary frame (fits both UART framing and ESP-NOW's 250-byte payload limit):

| Offset | Size | Field | Type | Description |
|---|---|---|---|---|
| 0 | 2 | `sync` | `uint16` | Magic `0x5AA5` (`0xA5, 0x5A` LE) |
| 2 | 1 | `version` | `uint8` | Protocol version (`1`) |
| 3 | 1 | `flags` | `uint8` | Bit0 `ECG_PRESENT`, Bit1 `ECG_VALID`, Bit2 `ECG_LEAD_OFF`, Bit3 `ACCEL_PRESENT`, Bit4 `ACCEL_VALID`, Bit5 `SPO2_PRESENT`, Bit6 `SPO2_VALID`, Bit7 `IS_SIMULATED` |
| 4 | 1 | `ext_flags` | `uint8` | Bit0 `PULSE_RATE_PRESENT`, Bit1 `PULSE_RATE_VALID` |
| 5 | 1 | `reserved` | `uint8` | Always `0` |
| 6 | 4 | `sequence_id` | `uint32` | Monotonic Board 1 packet counter |
| 10 | 8 | `packet_timestamp_us` | `uint64` | Packet creation timestamp (µs) |
| 18 | 8 | `ecg_timestamp_us` | `uint64` | Independent ECG timestamp (µs) |
| 26 | 4 | `ecg_mv` | `float32` | ECG amplitude (mV) |
| 30 | 2 | `ecg_raw_adc` | `uint16` | Raw ADC reading |
| 32 | 8 | `accel_timestamp_us` | `uint64` | Independent accel timestamp (µs) |
| 40 | 4 | `accel_x_g` | `float32` | X-axis acceleration (g) |
| 44 | 4 | `accel_y_g` | `float32` | Y-axis acceleration (g) |
| 48 | 4 | `accel_z_g` | `float32` | Z-axis acceleration (g) |
| 52 | 8 | `spo2_timestamp_us` | `uint64` | Independent SpO2 timestamp (µs) |
| 60 | 4 | `spo2_percent` | `float32` | SpO2 percentage (simulated when `IS_SIMULATED=1`) |
| 64 | 4 | `pulse_rate_bpm` | `float32` | Optional pulse rate (bpm) |
| 68 | 2 | `crc16` | `uint16` | CRC-16/CCITT-FALSE over bytes `[0..67]` |
