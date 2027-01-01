# Pulse Care – Data Directory Guidelines

> **Important:** Do **not** commit raw or large processed datasets to GitHub.
> `data/raw/*` and `data/processed/*` are ignored in `.gitignore` (only `.gitkeep` is tracked).

## Recommended Google Drive Storage Layout

Store the three datasets in Google Drive and mount Drive in Google Colab using
`code/ml/stage2_dataset_exploration/notebooks/Pulse_Care_Stage2_Dataset_Exploration.ipynb`:

```text
MyDrive/PulseCare/datasets/
├── scientisst_move/          # Real movement ECG + accelerometer recordings
├── mitdb/                    # MIT-BIH Arrhythmia Database (.hea, .dat, .atr)
└── nstdb/                    # MIT-BIH Noise Stress Test Database (.hea, .dat, .atr)
```

Exact internal folder structures vary depending on how each dataset was downloaded.
The Stage 1A.1 & 1A.2 notebook inspects the **actual** directory tree dynamically without
assuming filenames or sampling rates.

## Local Use

If you keep local copies, place them under `data/raw/` (git-ignored) or set the
environment variables `SCIENTISST_MOVE_DIR`, `MITDB_DIR`, and `NSTDB_DIR`.

## Dataset Notes

- **ScientISST MOVE:** Contains real wearable movement recordings (ECG + accelerometer). Do not assume clean ground-truth ECG exists; preserve movement references for future LMS adaptive filtering (Stage 1A.4).
- **MIT-BIH Arrhythmia (`mitdb`):** Annotated ECG records for beat detection/classification. Always split by **record/patient**, never randomly across beats; do not finalize CNN classes without inspecting actual annotations.
- **MIT-BIH Noise Stress Test (`nstdb`):** Artificial/added noise stress-test recordings and noise sources for controlled robustness evaluation (distinct from real wearable movement artifacts in ScientISST MOVE).
