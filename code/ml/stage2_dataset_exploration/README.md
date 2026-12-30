# Pulse Care – Stage 2: Dataset Exploration & ML Environment

This directory isolates Stage 2 dataset exploration from the completed **Stage 1
two-ESP32 firmware/simulator foundation** (which remains untouched).

> Note: Existing 0-byte scaffold `code/ml/notebooks/01_dataset_exploration.ipynb`
> is left untouched; the active Stage 2 notebook lives here as requested.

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

## Stage 2 Scope Boundaries

- No raw datasets committed to GitHub.
- No fabricated dataset statistics or assumed sampling rates.
- No LMS adaptive filtering or 1D CNN training implemented here.
- No Stage 1 files modified.
