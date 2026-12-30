# Pulse Care – Testing Strategy

## 1. Current Hardware-Free Verification (Stage 1 + Two-ESP32)

Run all available tests with one command:

```powershell
python e22-3yp-Pulse-Care\code\tools\run_tests.py
```

Suites executed:
1. **Python unit & integration tests** (`code/tests/firmware_tests/`):
   - `test_simulator.py` — preserved Stage 1 ECG/accel simulators and single-rate pipeline.
   - `test_two_board.py` — SpO2 simulator, binary packet codec & CRC-16, fault injection (delay, loss, dup, corrupt, reorder, lead-off, invalid SpO2, overflow, timeout), multi-rate reconstruction, nearest-accel sync.
2. **Host-side C++17 unit & integration tests** (`code/firmware/esp32/tests/`):
   - `test_stage1.cpp` — preserved Stage 1 C++ tests.
   - `test_two_board.cpp` — SpO2 stub/sim, packet codec & CRC-16, NaN/sync/version rejection, Board 2 fault handling, end-to-end Board 1 → `SimulatedTransport` → Board 2 with buffer overflow & timestamp lookup.
   - Compiled with strict warnings-as-errors (`-Wall -Wextra -Werror` on GCC or `/W4 /WX` on MSVC).
3. **Cross-language parity checks:**
   - ECG R-peak reference (`REF_CPP_ECG_R_PEAK` vs Python).
   - SpO2 reference (`REF_CPP_SPO2_T0` vs Python).
   - Packet CRC-16 reference (`REF_CPP_PACKET_CRC16` vs Python).

## 2. Not Yet Verified (Requires Tools / Hardware)

- ESP-IDF cross-compilation (`idf.py set-target esp32 && idf.py build`) for `board1_acquisition/` and `board2_processing/` (ESP-IDF not yet installed locally).
- Real AD8232, MPU6050, and confirmed SpO2 sensor acquisition.
- Physical ESP32-to-ESP32 UART or ESP-NOW transport latency, packet loss, and power stability.
- Real-time memory/CPU budgets for LMS + 1D CNN on Board 2 (Stages 10–11).
