# Pulse Care – Stage 2 Dataset Exploration Report

> **Status: PENDING EXECUTION ON REAL DATASETS (Google Colab / Google Drive)**  
> No dataset statistics, sampling rates, channel counts, or class distributions
> are pre-filled here because the three datasets are stored outside this
> repository workspace (in Google Drive). Running
> `notebooks/Pulse_Care_Stage2_Dataset_Exploration.ipynb` overwrites this report
> with measured values directly from your actual files.

---

## 1. Cross-Dataset Overview

| Dataset | Found | Total Files | Native Sampling Rate(s) | Channels / Units | Primary Role |
|---|---|---|---|---|---|
| ScientISST MOVE | TBD | TBD | TBD | TBD | Real movement ECG + accel; LMS reference & SQA exploration (no assumed clean GT) |
| MIT-BIH Arrhythmia (`mitdb`) | TBD | TBD | TBD | TBD | Annotated ECG beats for R-peak detection & 1D CNN (record-independent splits) |
| MIT-BIH Noise Stress Test (`nstdb`) | TBD | TBD | TBD | TBD | Noise recordings & noisy/clean ECG stress-test pairs |

---

## 2. ScientISST MOVE Audit

- File format & directory layout: TBD (run notebook)
- ECG channel(s) & units: TBD
- Accelerometer X/Y/Z channel(s) & units: TBD
- Timestamp column / native sampling rate: TBD
- Activity / movement labels: TBD
- Recording durations & missing/invalid counts: TBD
- Clean ECG ground truth available? **Do NOT assume yes** — verify from actual files/docs.
- Suitability for movement-reference LMS development: TBD

---

## 3. MIT-BIH Arrhythmia (`mitdb`) Audit

- Number of records discovered: TBD
- Sampling rate(s), channels, and units: TBD
- Total duration: TBD
- Missing `.atr` / `.dat` files or corrupted samples: TBD
- Annotation symbol distribution table & plot: TBD (`plots/mitdb_annotation_distribution.png`)
- Record-independent split reminder: Never randomly mix beats from the same record across train/validation/test.
- CNN class mapping: **Deferred to Stage 7** after inspecting exact annotation counts.

---

## 4. MIT-BIH Noise Stress Test (`nstdb`) Audit

- Pure noise records discovered: TBD
- Noisy records & matched clean MIT-BIH references: TBD
- Preliminary SNR / RMSE / PRD on matched pairs: TBD
- Plots: TBD (`plots/nstdb_noise_channels.png`, `plots/nstdb_clean_vs_noisy_sample.png`)

---

## 5. Stage 3 Readiness Checklist

- [ ] Confirm Google Drive paths and run full notebook in Colab without errors.
- [ ] Save exported plots in `plots/` and measured report in `reports/dataset_exploration_report.md`.
- [ ] Verify native sampling rates across all three datasets before defining resampling parameters.
- [ ] Confirm zero LMS / CNN code was implemented in Stage 2.
