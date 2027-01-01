# Pulse Care – Development Progress Log

**Branch:** `feature/esp32-lms-cnn`  
**Repository:** `https://github.com/cepdnaclk/e22-3yp-Pulse-Care.git`  
**Working Clone:** `e22-3yp-Pulse-Care/`

> This is a research prototype for academic engineering development, not a clinically validated diagnostic device.

---

## Stage Overview

| Stage | Title | Status |
|---|---|---|
| Stage 0 | Repository Inspection and Project Setup | **Completed** |
| Stage 1 (Foundation) | ESP32 Software Foundation (Single-Board Baseline) | **Completed & Host-Tested (committed as `44d5d7c`)** |
| Stage 1 (Two-ESP32 Update) | Hardware-Free Two-ESP32 Architecture Update (Board 1 → Transport → Board 2 + SpO₂) | **Implemented & Host-Tested (committed as `8eda794`; ESP-IDF builds pending)** |
| Stage 1A.1 & 1A.2 | ML Environment Setup and Dataset Exploration | **Colab Notebook & Helpers Ready (Real dataset execution pending)** |
| Stage 1A.3 | Preprocessing and Data Preparation | Pending |
| Stage 1A.4 | LMS Adaptive Filtering (accelerometer references) | Pending (runs on Board 2) |
| Stage 1A.5 | Signal Quality Assessment | Pending (runs on Board 2) |
| Stage 1A.6 | R-Peak Detection and Beat Segmentation | Pending (runs on Board 2) |
| Stage 1A.7 | Lightweight 1D CNN (labelled ECG) | Pending (runs on Board 2) |
| Stage 1A.8 | Multi-Beat Decision Logic and Pipeline Integration | Pending (runs on Board 2) |
| Stage 1B | Local Python Application and Optional MQTT | Pending |
| Stage 2 | Standalone ESP32 Deployment (INT8 quantization, TFLite Micro, Board 1 + Board 2 ESP-IDF deployment & hardware integration) | Pending |

---

## Stage 0 – Repository Inspection and Project Setup (Completed)

- Inspected full repository structure, `README.md`, `docs/README.md`, `docs/data/index.json`, `docs/_config.yml`, `.gitignore`, Git history, and branches.
- Confirmed active Git repo is `e22-3yp-Pulse-Care/` on branch `feature/esp32-lms-cnn` (clean working tree, commit `a3a9e12`, merged into `main` via PR #1 at `9a5f2ac`).
- Confirmed Python 3.13, Git, CMake, and MSVC (`cl.exe`) are available; `idf.py` (ESP-IDF), `ninja`, and `pytest` are not yet installed.
- Approved plan: work inside `e22-3yp-Pulse-Care/`, track progress in `engineering-docs/development-progress.md`, implement ESP-IDF-compliant projects with host-side C++ and Python tests first, and install ESP-IDF afterward.

---

## Stage 1 – ESP32 Software Foundation (Single-Board Baseline, Committed `44d5d7c`)

- Implemented hardware-agnostic `IEcgSensor` / `IAccelSensor` interfaces, `SampleRingBuffer<Capacity>`, `DataAcquisitionPipeline`, AD8232/MPU6050 driver stubs and deterministic simulators, matching Python simulators (`code/simulator/`), `test_stage1.cpp`, `test_simulator.py`, and unified runner `code/tools/run_tests.py`.
- Preserved intact during the two-ESP32 architecture update below.

---

## Stage 1 (Two-ESP32 Update) – Hardware-Free Two-ESP32 Architecture Update (Implemented & Host-Tested)

*(Note: Historical commit `8eda794` refers to this completed hardware-free two-ESP32 update; it was temporarily labeled "Stage 1B" before stage numbers were realigned to reserve **Stage 1B** for local Python/MQTT and **Stage 2** for standalone ESP32 deployment.)*

### Confirmed Hardware & Constraints
- Both boards: **ESP32 DevKit V1** (`idf_target: "esp32"`).
- **Board 1 (Acquisition — not yet received):** AD8232 (ECG), MPU6050 (3-axis accelerometer), and SpO2 sensor (**model NOT confirmed**). No GPIO pins assigned yet.
- **Board 2 (Processing):** Receives data from Board 1; future home for LMS adaptive filtering, SQA, R-peak detection, beat segmentation, 1D CNN, multi-beat decision logic, and SpO2 monitoring. **LMS and CNN are NOT implemented yet.**
- Inter-board physical link (UART vs. ESP-NOW) is **not finalized**; abstracted behind `ITransport` / `Transport`.

### Files Modified
- `code/configs/hardware_config.yaml` – updated to two-ESP32 configuration, independent provisional rates (ECG 250 Hz, accel 100 Hz, SpO2 1 Hz), unconfirmed SpO2/GPIO/transport placeholders, and Board 2 buffer capacities.
- `code/firmware/esp32/components/data_acquisition/include/sensor_types.hpp` – added `Spo2Reading`, `ISpo2Sensor`, and packet/transport status codes while keeping all Stage 1 types intact.
- `code/firmware/esp32/components/data_acquisition/include/sample_buffer.hpp` – generalized to `RingBuffer<T, Capacity>` with `at()` and `peek_latest()`, preserving `SampleRingBuffer<Capacity>` alias.
- `code/firmware/esp32/main/CMakeLists.txt` – added `spo2`, `board_comm`, `acquisition_board`, `processing_board` dependencies.
- `code/firmware/esp32/main/main.cpp` – runs combined two-ESP32 hardware-free demo (`Board 1 -> SimulatedTransport -> Board 2`) under both `ESP_PLATFORM` and host C++17.
- `code/tools/run_tests.py` – updated to run preserved Stage 1 tests plus `test_two_board.py` and `test_two_board.cpp`.
- `engineering-docs/system-architecture.md` – documented two-ESP32 diagram, sensor ownership, synchronization strategy, and 70-byte packet protocol.
- `engineering-docs/hardware-design.md` – documented confirmed MCUs, sensor ownership, and unconfirmed hardware details.
- `engineering-docs/software-design.md` – documented C++17/Python module layout and fault handling rules.
- `engineering-docs/development-roadmap.md` – updated roadmap to reflect two-ESP32 ownership and deferred items.
- `engineering-docs/testing-strategy.md` – documented current automated verification and unverified items.
- `engineering-docs/development-progress.md` – this log.

### Files Created
**C++ ESP-IDF Components (`code/firmware/esp32/components/`)**
- `spo2/CMakeLists.txt`
- `spo2/include/spo2_config.hpp`
- `spo2/include/spo2_driver.hpp` – generic `GenericSpo2Driver` stub (no sensor model, bus, or GPIO assumptions).
- `spo2/include/spo2_sim.hpp` – deterministic `SimulatedSpo2Sensor` (`is_simulated = true`).
- `spo2/src/spo2_driver.cpp`
- `spo2/src/spo2_sim.cpp`
- `board_comm/CMakeLists.txt`
- `board_comm/include/packet_protocol.hpp` – 70-byte little-endian `TelemetryPacket` v1 codec + CRC-16/CCITT-FALSE.
- `board_comm/include/transport.hpp` – abstract `ITransport` + in-memory fault-injecting `SimulatedTransport`.
- `board_comm/src/packet_protocol.cpp`
- `board_comm/src/transport.cpp`
- `acquisition_board/CMakeLists.txt`
- `acquisition_board/include/acquisition_board.hpp` – Board 1 multi-rate acquisition & packet transmission.
- `acquisition_board/src/acquisition_board.cpp`
- `processing_board/CMakeLists.txt`
- `processing_board/include/processing_board.hpp` – Board 2 packet validation, 64-entry dedup/reorder window, timeout detection, independent per-sensor ring buffers, and nearest-accel timestamp lookup.
- `processing_board/src/processing_board.cpp`

**Separate Future ESP-IDF Build Roots (`code/firmware/esp32/`)**
- `board1_acquisition/CMakeLists.txt`, `board1_acquisition/sdkconfig.defaults`, `board1_acquisition/main/CMakeLists.txt`, `board1_acquisition/main/main.cpp`
- `board2_processing/CMakeLists.txt`, `board2_processing/sdkconfig.defaults`, `board2_processing/main/CMakeLists.txt`, `board2_processing/main/main.cpp`

**Python Two-Board Simulators (`code/simulator/`)**
- `mock_spo2_sensor.py` – deterministic simulated SpO2 + optional pulse rate (`is_simulated=True`).
- `packet_protocol.py` – wire-exact 70-byte little-endian codec + CRC-16/CCITT-FALSE.
- `transport.py` – abstract `Transport` + fault-injecting `SimulatedTransport`.
- `virtual_boards.py` – `VirtualAcquisitionBoard`, `VirtualProcessingBoard`, `run_two_board_simulation()`, and CLI runner.

**Tests**
- `code/firmware/esp32/tests/test_two_board.cpp`
- `code/tests/firmware_tests/test_two_board.py`

### Commands Executed & Verified Results

1. `python e22-3yp-Pulse-Care\code\tools\run_tests.py`
   - **Exit code:** `0`
   - **Python tests:** `Ran 16 tests in 0.196s — OK` (`test_simulator.py` 8 tests + `test_two_board.py` 8 tests)
   - **C++17 host test `test_stage1` (MSVC `/std:c++17 /W4 /WX`):** zero warnings, `REF_CPP_ECG_R_PEAK=0.972404`, `PASS: All Stage 1 C++ host tests passed.`
   - **C++17 host test `test_two_board` (MSVC `/std:c++17 /W4 /WX`):** zero warnings, `REF_CPP_SPO2_T0=97.500000`, `REF_CPP_PACKET_CRC16=0x70D6`, `PASS: All two-ESP32 C++ host tests passed.`
   - Note: `C:\MinGW\bin\g++.exe` (2017 build) fails with `WinError 623`; `run_tests.py` cleanly fell back to MSVC `cl.exe`.
2. `python e22-3yp-Pulse-Care\code\simulator\virtual_boards.py --duration-ms 1000 --activity WALKING`
   - **Exit code:** `0`
   - Output: `Board 1: packets_sent=301 ecg=251 accel=101 spo2=2`, `Board 2: valid=301 corrupt=0 missing=0 dup=0 ooo=0 interruptions=0 link_ok=1`, `Buffers: ecg=251 accel=101 spo2=2`, `Latest SpO2 (SIMULATED): 98.03% PR=72.9 bpm t=1000000 us is_simulated=1`.
3. Cross-language parity check (Python vs C++17):
   - ECG R-peak: Python `0.972404` == C++ `0.972404`.
   - SpO2 at `t=0`: Python `97.500000` == C++ `97.500000`.
   - Packet CRC-16: Python `0x70D6` == C++ `0x70D6`.
4. Preserved Stage 1 Python CLI: `python e22-3yp-Pulse-Care\code\simulator\acquisition_simulator.py --duration 1 --fs 250 --activity REST`
   - **Exit code:** `0`, `total=250 valid=250 invalid=0 dropped=0`.
5. Host-side C++17 two-board `main/main.cpp` demo (MSVC `/std:c++17 /W4 /WX`):
   - **Exit code:** `0`, zero warnings.
   - Output: `Board 1: packets_sent=301 ecg=251 accel=101 spo2=2 errors=0`, `Board 2: valid=301 corrupt=0 missing=0 dup=0 ooo=0 link_ok=1`, `Buffers: ecg=251 accel=101 spo2=2`, `Latest Snapshot: ecg=0.142 mV (t=1000000 us) | accel=(0.034, 0.001, 0.993) g (t=1000000 us) | spo2=98.03% pr=72.9 bpm (t=1000000 us, sim=1)`.

### Unverified / Remaining Limitations
- **Physical ESP-IDF builds not verified:** `idf.py` and `ninja` are not installed on this machine, so `board1_acquisition/` and `board2_processing/` (including their `ESP_PLATFORM` `app_main()` paths) have **not** been compiled with ESP-IDF yet.
- **Physical hardware not verified:** No physical ESP32 Board 1, AD8232, MPU6050, or SpO2 sensor readings have been tested.
- **Physical inter-board link not implemented:** UART and ESP-NOW transports are deferred until hardware arrives and the link choice is confirmed.
- **Unconfirmed SpO2 sensor:** Model, interface, supply voltage, and GPIO pins remain TBD; all current SpO2 values are strictly synthetic (`is_simulated=true`).
- **Legacy MinGW:** `C:\MinGW\bin\g++.exe` fails with `WinError 623`; MSVC `cl.exe` compiles cleanly with `/W4 /WX`.
- **Stage 1A.1+ not started at that commit:** Dataset exploration, preprocessing, LMS adaptive filtering, SQA, R-peak detection, beat segmentation, and 1D CNN remained pending.

### Next Recommended Task
1. Upload/sync `code/ml/stage2_dataset_exploration/` and confirm your three datasets in Google Drive (`scientisst_move/`, `mitdb/`, `nstdb/`).
2. Run `Pulse_Care_Stage2_Dataset_Exploration.ipynb` in Google Colab, save outputs to `plots/` and `reports/dataset_exploration_report.md`, and share the generated report before proceeding to **Stage 1A.3 – Preprocessing and Data Preparation**.

---

## Stage 1A.1 & 1A.2 – ML Environment Setup and Dataset Exploration (Colab Notebook & Helpers Ready; Dataset Run Pending)

> Stage numbering realigned to match the original project architecture: **Stage 1A.1 & 1A.2** covers ML environment setup and dataset exploration; **Stage 1A.3** is preprocessing and data preparation; **Stage 2** is reserved for **standalone ESP32 deployment**. The folder path `code/ml/stage2_dataset_exploration/` is retained intentionally to avoid breaking paths/imports.

### Scope & Safety Verification
- **Stage 1 untouched:** Zero modifications under `code/firmware/`, `code/simulator/`, `code/configs/`, `code/tests/firmware_tests/`, or `code/tools/`.
- **Two-ESP32 architecture preserved:** Board 1 acquires ECG, movement/accelerometer, and SpO₂; Board 2 receives data and eventually runs LMS filtering, SQA, R-peak detection, 1D CNN inference, and alert generation.
- **Algorithm responsibilities separated:** LMS is an adaptive filter using accelerometer references (Stage 1A.4); the 1D CNN classifies heartbeats using labelled ECG data (Stage 1A.7). Neither is implemented or trained here.
- **No fabricated statistics:** `data/raw/`, `data/processed/`, and `data/sample_data/` inside this repo contain only `.gitkeep`. Real dataset files are stored externally (Google Drive / user-local) and have **not** been inspected yet.

### Files Created / Modified
- `code/ml/requirements.txt` (populated) – Stage 1A.1 & 1A.2 Python dependencies (`numpy`, `pandas`, `matplotlib`, `scipy`, `wfdb`, `scikit-learn`, `seaborn`, `PyYAML`).
- `data/README.md` (populated) – Google Drive storage layout, git-ignore policy, and dataset notes (including artificial NSTDB noise vs. real wearable movement artifacts).
- `code/ml/stage2_dataset_exploration/README.md` (new) – Colab setup, stage numbering alignment, two-ESP32 context, and local helper test instructions.
- `code/ml/stage2_dataset_exploration/scripts/dataset_loaders.py` (new) – dynamic directory tree auditing, WFDB record/header/annotation loaders, tabular CSV/TSV/TXT loader with OpenSignals `# {...}` metadata parsing and timestamp-based `fs` estimation, NSTDB clean/noisy pair matching (no hardcoded paths or assumed sampling rates).
- `code/ml/stage2_dataset_exploration/scripts/dataset_statistics.py` (new) – descriptive signal stats, missing/NaN/Inf integrity checks, SNR (dB), RMSE, PRD (%), and MIT-BIH symbol summary (reference descriptions only, not finalized CNN classes).
- `code/ml/stage2_dataset_exploration/scripts/signal_visualization.py` (new) – reusable plotting helpers for ECG+accel, annotated ECG, annotation distribution, clean vs. noisy + residual, and NSTDB noise channels.
- `code/ml/stage2_dataset_exploration/notebooks/Pulse_Care_Stage2_Dataset_Exploration.ipynb` (new) – 15-cell Google Colab / local notebook covering Stage 1A.1 environment setup/Drive mount and Stage 1A.2 dataset audit (ScientISST MOVE, MIT-BIH Arrhythmia, NSTDB) plus auto-generated comparison report.
- `code/ml/stage2_dataset_exploration/reports/dataset_exploration_report.md` (new) – report template clearly marked `PENDING EXECUTION ON REAL DATASETS` with zero fabricated numbers.
- `code/ml/stage2_dataset_exploration/plots/.gitkeep` (new) – placeholder for exported Colab plots.
- `code/tests/dataset_tests/test_stage2_helpers.py` (new) – synthetic unit tests verifying loaders, stats/metrics, plot export, and notebook JSON/Python syntax.

### Local Environment & Test Results
- Installed locally (Python 3.13): `numpy` 2.2.6, `pandas` 2.3.2, `matplotlib` 3.10.5, `scipy` 1.16.1, `scikit-learn` 1.7.1, `seaborn` 0.13.2, `pyyaml` 6.0.3.
- Missing locally (installed automatically in Colab notebook cell): `wfdb`, `nbformat`/`jupyter`.
- Command executed: `python -m unittest discover -s e22-3yp-Pulse-Care\code\tests\dataset_tests -v`
  - **Exit code:** `0`
  - **Result:** `Ran 8 tests in 6.613s — OK` (re-run after stage-numbering alignment; synthetic fixtures only — validates helper logic, plot rendering, and `.ipynb` JSON + cell syntax).

### Pending / Limitations
- **Real datasets not yet inspected:** Provide actual Google Drive paths or run `Pulse_Care_Stage2_Dataset_Exploration.ipynb` in Google Colab to execute Stage 1A.2 on ScientISST MOVE, MIT-BIH Arrhythmia, and NSTDB.
- **WFDB record loading not tested against real `.hea/.dat/.atr` files yet** because `wfdb` and the raw datasets are not installed locally in this workspace.
- **Stage 1A.3 not started:** Awaiting actual Stage 1A.1 & 1A.2 dataset exploration report and user approval.
