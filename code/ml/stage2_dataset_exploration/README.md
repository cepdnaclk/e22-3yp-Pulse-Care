# Pulse Care – Stage 1A.1 & 1A.2: ML Environment Setup and Dataset Exploration

This directory isolates **Stage 1A.1 & 1A.2 (ML Environment Setup and Dataset
Exploration)** from the completed **two-ESP32 firmware/simulator foundation**
(which remains untouched).

> **Stage numbering note:**
> - **Stage 1A.1 & 1A.2** – ML Environment Setup and Dataset Exploration *(this work)*.
> - **Stage 1A.3** – Preprocessing and Data Preparation *(next stage)*.
> - **Stage 2** – Reserved for **standalone ESP32 deployment** (Board 1 + Board 2).
>
> The existing folder name `code/ml/stage2_dataset_exploration/` and notebook
> filename are retained intentionally to avoid breaking paths, links, or imports.
> The 0-byte scaffold `code/ml/notebooks/01_dataset_exploration.ipynb` is left untouched.

## Architecture Context (Two-ESP32)

- **ESP32 Board 1 (Acquisition):** AD8232 (ECG), MPU6050 (movement/accelerometer), SpO₂ (model TBD).
- **ESP32 Board 2 (Processing):** Receives data from Board 1 and will eventually run LMS adaptive filtering (accelerometer references), signal quality assessment, R-peak detection, 1D CNN heartbeat classification (labelled ECG), and alert generation.

## Folder Structure

```text
code/ml/stage2_dataset_exploration/
├── notebooks/
│   └── Pulse_Care_Stage2_Dataset_Exploration.ipynb   # Google Colab + local notebook
├── scripts/
│   ├── dataset_loaders.py                            # Dynamic discovery & loaders
│   ├── dataset_statistics.py                         # Stats, SNR, RMSE, PRD, annotations
│   └── signal_visualization.py                       # Reusable Matplotlib/Seaborn plots
├── reports/
│   └── dataset_exploration_report.md                 # Template (overwritten by notebook run)
├── plots/                                            # Exported PNG plots (from Colab run)
└── README.md
```

## How to Run in Google Colab

1. Store your existing three datasets in Google Drive (do **not** upload raw datasets to GitHub):
   ```text
   MyDrive/PulseCare/datasets/
   ├── scientisst_move/
   ├── mitdb/
   └── nstdb/
   ```
2. Upload or sync this repository folder (at minimum `code/ml/stage2_dataset_exploration/`) into Drive (e.g., `MyDrive/PulseCare/e22-3yp-Pulse-Care/`).
3. Open `notebooks/Pulse_Care_Stage2_Dataset_Exploration.ipynb` in Google Colab.
4. Edit `DATA_ROOT` / `REPO_STAGE2_DIR` (or the 3 individual dataset paths) in the **configure paths** cell to match your actual Drive layout.
5. Run all cells (`Runtime -> Run all`).
6. Review generated plots under `plots/` and the measured report at `reports/dataset_exploration_report.md`.

## Local Helper Verification

You can test the reusable helper scripts locally (using synthetic temporary fixtures only, no real datasets required):

```powershell
python -m unittest discover -s e22-3yp-Pulse-Care\code\tests\dataset_tests -v
```

## Stage 1A.1 & 1A.2 Scope Boundaries

- No raw datasets committed to GitHub.
- No fabricated dataset statistics or assumed sampling rates.
- Algorithm responsibilities remain strictly separate:
  - **LMS** is an adaptive filtering algorithm using accelerometer references (future Stage 1A.4).
  - **1D CNN** is a heartbeat classifier trained on appropriate labelled ECG data (future Stage 1A.7).
- Neither LMS nor 1D CNN is implemented or trained here.
- No Stage 1 firmware, communication protocol, simulator, or test files modified.
