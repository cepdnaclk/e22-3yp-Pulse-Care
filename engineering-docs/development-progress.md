# Pulse Care – Development Progress Log

**Branch:** `feature/esp32-lms-cnn`  
**Repository:** `https://github.com/cepdnaclk/e22-3yp-Pulse-Care.git`  
**Working Clone:** `e22-3yp-Pulse-Care/` (ignore duplicate non-Git folder `e22-3yp-Pulse-Care-main/`)

> This is a research prototype for academic engineering development, not a clinically validated diagnostic device.

---

## Stage Overview

| Stage | Title | Status |
|---|---|---|
| Stage 0 | Repository Inspection and Project Setup | **Completed** |
| Stage 1 | ESP32 Software Foundation | **Implemented & Host-Tested (ESP-IDF build pending installation)** |
| Stage 2 | Dataset Exploration and ML Environment | Pending |
| Stage 3 | Preprocessing and Data Preparation | Pending |
| Stage 4 | LMS Adaptive Filtering | Pending |
| Stage 5 | Signal Quality Assessment | Pending |
| Stage 6 | R-Peak Detection and Beat Segmentation | Pending |
| Stage 7 | Lightweight 1D CNN | Pending |
| Stage 8 | Decision Logic and Pipeline Integration | Pending |
| Stage 9 | Local Python Application and MQTT | Pending |
| Stage 10 | INT8 Quantization and ESP32 Deployment | Pending |
| Stage 11 | Final Hardware Integration | Pending |

---

## Stage 0 – Repository Inspection and Project Setup (Completed)

- Inspected full repository structure, `README.md`, `docs/README.md`, `docs/data/index.json`, `docs/_config.yml`, `.gitignore`, Git history, and branches.
- Confirmed active Git repo is `e22-3yp-Pulse-Care/` on branch `feature/esp32-lms-cnn` (clean working tree, commit `a3a9e12`, already merged into `main` via PR #1 at `9a5f2ac`).
- Confirmed all scaffold files under `code/` were 0-byte placeholders aligned with the roadmap.
- Confirmed `docs/README.md` targets **ESP32 DevKit V1** (`esp32`) with **AD8232** and **MPU6050** marked as proposed (unconfirmed) sensors.
- Confirmed Python 3.13, Git, CMake, and MSVC (`cl.exe`) are available; `idf.py` (ESP-IDF), `ninja`, and `pytest` are not yet installed.
- Approved plan: work inside `e22-3yp-Pulse-Care/`, track progress in `engineering-docs/development-progress.md`, implement ESP-IDF-compliant project with host-side C++ and Python tests first, and install ESP-IDF afterward.

---

## Stage 1 – ESP32 Software Foundation (Implemented & Host-Tested)

### Files Created / Modified

**Configuration**
- `code/configs/hardware_config.yaml` (populated) – provisional ESP32 DevKit V1 target, 250 Hz default sampling rate, ring buffer capacity, proposed AD8232/MPU6050 pin assignments, alert placeholders, and simulation parameters.

**ESP-IDF Firmware Project (`code/firmware/esp32/`)**
- `CMakeLists.txt` (populated) – top-level ESP-IDF CMake project targeting `pulse_care_esp32`.
- `sdkconfig.defaults` (populated) – `CONFIG_IDF_TARGET="esp32"`, 1 kHz FreeRTOS tick, 4096 B main stack, C++ exceptions/RTTI disabled, INFO logging.
- `main/CMakeLists.txt` (populated) – registers `main.cpp` with component dependencies.
- `main/main.cpp` (populated) – dual-mode entry point: `app_main()` FreeRTOS task loop when `ESP_PLATFORM` is defined, and host-side `main()` demo runner when compiling on desktop.
- `components/data_acquisition/CMakeLists.txt` (new)
- `components/data_acquisition/include/sensor_types.hpp` (new) – `SensorStatus`, `ActivityMode`, `EcgReading`, `AccelReading`, synchronized `SensorSample`, and abstract `IEcgSensor` / `IAccelSensor` interfaces.
- `components/data_acquisition/include/sample_buffer.hpp` (new) – fixed-capacity statically allocated ring buffer with overwrite/drop tracking.
- `components/data_acquisition/include/data_acquisition.hpp` (new) – `AcquisitionConfig`, `AcquisitionStats`, `DataAcquisitionPipeline`.
- `components/data_acquisition/src/data_acquisition.cpp` (new)
- `components/ad8232/CMakeLists.txt` (new)
- `components/ad8232/include/ad8232_config.hpp` (new)
- `components/ad8232/include/ad8232_driver.hpp` (new) – hardware driver placeholder implementing `IEcgSensor` (returns `ERR_NOT_IMPLEMENTED` until Stage 11).
- `components/ad8232/include/ad8232_sim.hpp` (new) – deterministic synthetic P-QRS-T ECG sensor implementing `IEcgSensor`.
- `components/ad8232/src/ad8232_driver.cpp` (new)
- `components/ad8232/src/ad8232_sim.cpp` (new)
- `components/mpu6050/CMakeLists.txt` (new)
- `components/mpu6050/include/mpu6050_config.hpp` (new)
- `components/mpu6050/include/mpu6050_driver.hpp` (new) – hardware driver placeholder implementing `IAccelSensor` (returns `ERR_NOT_IMPLEMENTED` until Stage 11).
- `components/mpu6050/include/mpu6050_sim.hpp` (new) – deterministic 3-axis accelerometer simulator (`REST`, `WALKING`, `RUNNING`) implementing `IAccelSensor`.
- `components/mpu6050/src/mpu6050_driver.cpp` (new)
- `components/mpu6050/src/mpu6050_sim.cpp` (new)
- `tests/test_stage1.cpp` (new) – host-side C++17 unit tests for stubs, simulators, ring buffer, acquisition pipeline, and cross-language reference value.

**Python Simulators & Test Runner**
- `code/simulator/mock_ecg_sensor.py` (populated) – Python counterpart to `SimulatedEcgSensor`.
- `code/simulator/mock_mpu6050.py` (populated) – Python counterpart to `SimulatedMpu6050Sensor`.
- `code/simulator/sensor_data_generator.py` (populated) – synchronized sample generator + CSV/JSON export helpers.
- `code/simulator/acquisition_simulator.py` (populated) – Python acquisition pipeline + ring buffer + CLI demo.
- `code/tests/firmware_tests/test_simulator.py` (new) – stdlib `unittest` suite for Python simulators and acquisition pipeline.
- `code/tools/run_tests.py` (populated) – unified Stage 1 test runner (Python `unittest` + C++17 host tests via `g++` with MSVC fallback).

**Documentation**
- `engineering-docs/development-progress.md` (new) – this file.

### Commands Executed & Verified Results

1. `python e22-3yp-Pulse-Care\code\tools\run_tests.py`
   - **Exit code:** `0`
   - **Python tests:** `Ran 8 tests in 0.018s — OK`
   - **C++17 host tests (MSVC `/std:c++17 /W4 /WX`):** compiled with zero warnings, output `REF_CPP_ECG_R_PEAK=0.972404` and `PASS: All Stage 1 C++ host tests passed.`
   - Note: `C:\MinGW\bin\g++.exe` (2017 build) failed with Windows `WinError 623` (Illegal System DLL Relocation); `run_tests.py` cleanly fell back to MSVC `cl.exe`.
2. Host-side `main/main.cpp` compilation & demo run (MSVC `/std:c++17 /W4 /WX`)
   - Compiled cleanly with zero warnings and produced 250 valid synchronized samples in `REST` mode (`total=250 valid=250 invalid=0 dropped=0`).
3. Cross-language parity check:
   - `python e22-3yp-Pulse-Care\code\simulator\acquisition_simulator.py --duration 1 --fs 250 --activity REST`
   - R-peak reference: Python `0.972404` vs C++ `0.972404` (exact match to 6 decimal places).
   - Sampled `seq=0, 50, 100, 150, 200` ECG mV, raw ADC, and 3-axis accelerometer readings match identically between Python and C++.

### Known Issues & Pending Items

- **ESP-IDF target build pending:** `idf.py` and `ninja` are not yet installed on this machine, so `idf.py set-target esp32 && idf.py build` has **not** been executed yet. Install ESP-IDF v5.x and run it before considering firmware cross-compilation verified.
- **Legacy MinGW warning:** `C:\MinGW\bin\g++.exe` (2017 32-bit binary) throws `WinError 623` on this Windows environment. MSVC (`cl.exe` via VS 18 Community) works cleanly with `/W4 /WX`.
- **Provisional parameters:** Sampling rate (`250 Hz`), AD8232/MPU6050 pin assignments, and alert GPIO pins are provisional pending Stage 2 dataset inspection and final hardware confirmation.
- **Existing docs discrepancy:** Root `README.md` still references an older conceptual folder tree and `ESP32 / ESP32-S3 (to be finalized)`, and `docs/README.md` mentions `Arduino IDE / ESP32 toolchain`. Left untouched to avoid merge conflicts with other contributors.

### Next Recommended Task

1. *(Optional now or before Stage 10)* Install **ESP-IDF v5.x** and verify:
   ```powershell
   cd e22-3yp-Pulse-Care\code\firmware\esp32
   idf.py set-target esp32
   idf.py build
   ```
2. Proceed to **Stage 2 – Dataset Exploration and ML Environment** (Google Colab notebook `code/ml/notebooks/01_dataset_exploration.ipynb`, `code/ml/requirements.txt`, `data/README.md`, and dataset audit checklist for ScientISST MOVE, MIT-BIH Arrhythmia, and NSTDB).
