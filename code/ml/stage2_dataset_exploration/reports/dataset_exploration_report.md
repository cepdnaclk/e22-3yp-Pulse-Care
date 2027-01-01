# Pulse Care – Stage 1A.1 & 1A.2 Dataset Exploration Report

> **Status: PENDING EXECUTION ON REAL DATASETS (Google Colab / Google Drive)**  
> No dataset statistics, sampling rates, channel counts, or class distributions
> are pre-filled here because the three datasets are stored outside this
> repository workspace (in Google Drive). Running
> `notebooks/Pulse_Care_Stage2_Dataset_Exploration.ipynb` overwrites this report
> with measured values directly from your actual files.
>
> **Architecture:** ESP32 Board 1 acquires ECG, movement/accelerometer, and SpO₂;
> ESP32 Board 2 receives the data and will eventually perform LMS adaptive
> filtering, signal quality assessment, R-peak detection, 1D CNN classification,
> and alert generation. **Stage 2** is reserved for standalone ESP32 deployment.

---

## 1. Cross-Dataset Overview

| Dataset | Found | Total Files | Native Sampling Rate(s) | Channels / Units | Primary Role |
|---|---|---|---|---|---|
| ScientISST MOVE | TBD | TBD | TBD | TBD | Real wearable movement ECG + accel; preserve movement references for future LMS (Stage 1A.4) & SQA (no assumed clean GT) |
| MIT-BIH Arrhythmia (`mitdb`) | TBD | TBD | TBD | TBD | Labelled ECG beats for R-peak detection & 1D CNN (Stage 1A.7; record/patient-independent splits) |
| MIT-BIH Noise Stress Test (`nstdb`) | TBD | TBD | TBD | TBD | Controlled artificial/added noise stress testing (distinct from real wearable movement artifacts) |

---

## 2. ScientISST MOVE Audit

- File format & directory layout: TBD (run notebook)
- ECG channel(s) & units: TBD
- Accelerometer X/Y/Z axes & units: TBD
- Timestamps & native sampling rate(s): TBD
- Synchronization & sampling-rate differences (header vs. timestamp-derived / cross-channel): TBD
- Activity / movement labels: TBD
- Recording durations & missing/invalid counts: TBD
- Clean ECG ground truth available? **Do NOT assume yes** — verify from actual files/docs.
- Movement references preserved for future LMS adaptive filtering (Stage 1A.4): TBD

---

## 3. MIT-BIH Arrhythmia (`mitdb`) Audit

- Number of records discovered: TBD
- Sampling rate(s), channels, and units: TBD
- Total duration: TBD
- Missing `.atr` / `.dat` files or corrupted samples: TBD
- Annotation symbol counts & meanings: TBD (`plots/mitdb_annotation_distribution.png`)
- Record/patient-independent split requirement: Never randomly mix beats from the same patient/record across train/validation/test.
- CNN class mapping: **NOT finalized** — deferred to Stage 1A.7 after reviewing actual annotation counts.

---

## 4. MIT-BIH Noise Stress Test (`nstdb`) Audit

- Pure noise records discovered: TBD
- Clean/noisy record pair matching verified: TBD
- Sampling-rate compatibility verified before SNR/RMSE/PRD: TBD
- Preliminary SNR / RMSE / PRD on compatible matched pairs: TBD
- Noise type distinction: **Artificial/added noise stress testing (NSTDB) is distinct from real wearable movement artifacts (ScientISST MOVE).**
- Plots: TBD (`plots/nstdb_noise_channels.png`, `plots/nstdb_clean_vs_noisy_sample.png`)

---

## 5. Stage 1A.3 Readiness Checklist (Preprocessing and Data Preparation)

- [ ] Confirm Google Drive paths and run full notebook in Colab without errors.
- [ ] Save exported plots in `plots/` and measured report in `reports/dataset_exploration_report.md`.
- [ ] Verify native sampling rates and synchronization differences across all three datasets before locking Stage 1A.3 resampling parameters.
- [ ] Confirm LMS (accelerometer-referenced adaptive filtering) and 1D CNN (labelled ECG beat classification) remain separate and neither was implemented or trained during Stage 1A.1 & 1A.2.
