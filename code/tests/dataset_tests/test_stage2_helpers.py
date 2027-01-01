"""Unit tests for Stage 1A.1 & 1A.2 dataset exploration helper scripts.

Uses synthetic temporary fixtures only — does NOT claim any real dataset results.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

import matplotlib
import numpy as np
import pandas as pd

matplotlib.use("Agg")  # Headless backend for CI / CLI testing
import matplotlib.pyplot as plt  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[3]
STAGE2_DIR = REPO_ROOT / "code" / "ml" / "stage2_dataset_exploration"
SCRIPTS_DIR = STAGE2_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from dataset_loaders import (  # noqa: E402
    discover_directory_tree,
    discover_scientisst_files,
    discover_wfdb_records,
    inspect_nstdb_pairs,
    load_tabular_recording,
)
from dataset_statistics import (  # noqa: E402
    check_record_integrity,
    compute_pair_metrics,
    compute_prd_percent,
    compute_rmse,
    compute_signal_stats,
    compute_snr_db,
    summarize_mitbih_annotations,
)
from signal_visualization import (  # noqa: E402
    plot_annotation_distribution,
    plot_clean_vs_noisy,
    plot_ecg_and_accel,
    plot_ecg_with_annotations,
    plot_noise_channels,
)


class TestStage2Loaders(unittest.TestCase):
    def test_directory_audit_and_wfdb_discovery(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "sub").mkdir()
            (root / "sub" / "100.hea").write_text("dummy", encoding="utf-8")
            (root / "sub" / "100.dat").write_bytes(b"\x00\x01")
            (root / "sub" / "100.atr").write_bytes(b"\x02")
            (root / "readme.txt").write_text("hello", encoding="utf-8")

            audit = discover_directory_tree(root)
            self.assertTrue(audit.exists)
            self.assertEqual(audit.total_files, 4)
            self.assertEqual(audit.extension_counts[".hea"], 1)

            recs = discover_wfdb_records(root)
            self.assertEqual(len(recs), 1)
            self.assertEqual(recs[0].name, "100")

    def test_tabular_loader_with_header_and_timestamps(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "synthetic_move.csv"
            t_ms = np.arange(0, 100, 10, dtype=np.float64)  # 100 Hz synthetic
            df = pd.DataFrame(
                {
                    "time_ms": t_ms,
                    "ecg_mv": np.sin(t_ms * 0.1),
                    "acc_x": np.zeros_like(t_ms),
                    "acc_y": np.zeros_like(t_ms),
                    "acc_z": np.ones_like(t_ms),
                    "activity": ["rest"] * len(t_ms),
                }
            )
            df.to_csv(csv_path, index=False)

            files_df = discover_scientisst_files(tmp)
            self.assertEqual(len(files_df), 1)

            loaded = load_tabular_recording(csv_path)
            self.assertEqual(loaded["n_rows"], 10)
            self.assertAlmostEqual(loaded["timestamp_estimated_fs_hz"], 100.0, places=3)
            self.assertIn("ecg_mv", loaded["channel_candidates"]["ecg_cols"])
            self.assertEqual(len(loaded["channel_candidates"]["accel_cols"]), 3)
            self.assertIn("activity", loaded["channel_candidates"]["label_cols"])

    def test_nstdb_pair_matching(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            nstdb = Path(tmp) / "nstdb"
            mitdb = Path(tmp) / "mitdb"
            nstdb.mkdir()
            mitdb.mkdir()
            for name in ("bw", "em", "ma", "118e00", "119e_6"):
                (nstdb / f"{name}.hea").write_text("dummy", encoding="utf-8")
            (mitdb / "118.hea").write_text("dummy", encoding="utf-8")

            info = inspect_nstdb_pairs(nstdb, mitdb_dir=mitdb)
            self.assertEqual(len(info["noise_records"]), 3)
            self.assertEqual(len(info["noisy_pairs"]), 2)
            by_name = {p["noisy_record"]: p for p in info["noisy_pairs"]}
            self.assertIsNotNone(by_name["118e00"]["clean_path"])
            self.assertIsNone(by_name["119e_6"]["clean_path"])


class TestStage2Statistics(unittest.TestCase):
    def test_signal_stats_and_integrity(self) -> None:
        sig = np.array([0.0, 1.0, -1.0, np.nan, 0.5], dtype=np.float64)
        st = compute_signal_stats(sig, fs=100.0, channel_name="ECG")
        self.assertEqual(st["n_samples"], 5)
        self.assertEqual(st["nan_count"], 1)
        self.assertAlmostEqual(st["duration_s"], 0.05, places=6)
        warns = check_record_integrity(st)
        self.assertIn("nan_values=1", warns)

    def test_snr_rmse_prd(self) -> None:
        clean = np.array([1.0, -1.0, 1.0, -1.0], dtype=np.float64)
        noise = np.array([0.1, -0.1, 0.1, -0.1], dtype=np.float64)
        noisy = clean + noise
        self.assertAlmostEqual(compute_rmse(clean, noisy), 0.1, places=6)
        self.assertAlmostEqual(compute_snr_db(clean, noisy), 20.0, places=5)
        self.assertAlmostEqual(compute_prd_percent(clean, noisy), 10.0, places=5)

        m = compute_pair_metrics(clean, noisy)
        self.assertEqual(m["dropped_invalid_pairs"], 0)
        self.assertAlmostEqual(m["snr_db"], 20.0, places=5)

        with self.assertRaises(ValueError):
            compute_rmse(clean, noisy[:2])

    def test_mitbih_annotation_summary(self) -> None:
        df = summarize_mitbih_annotations(["N", "N", "V", "N", "+", "Z"])
        self.assertEqual(int(df["count"].sum()), 6)
        self.assertEqual(df.iloc[0]["symbol"], "N")
        self.assertEqual(df.iloc[0]["category"], "beat")
        self.assertEqual(df.loc[df["symbol"] == "+", "category"].iloc[0], "non-beat")
        self.assertEqual(df.loc[df["symbol"] == "Z", "category"].iloc[0], "unknown")


class TestStage2PlotsAndNotebook(unittest.TestCase):
    def test_plots_save_cleanly(self) -> None:
        t = np.linspace(0.0, 1.0, 100)
        ecg = np.sin(2 * math.pi * 2 * t)
        accel = {"ax": 0.1 * np.cos(t), "ay": 0.05 * np.sin(t), "az": np.ones_like(t)}
        with tempfile.TemporaryDirectory() as tmp:
            tp = Path(tmp)
            fig1 = plot_ecg_and_accel(t, ecg, accel, save_path=tp / "p1.png")
            fig2 = plot_ecg_with_annotations(t, ecg, [10, 50], ["N", "V"], save_path=tp / "p2.png")
            fig3 = plot_annotation_distribution({"N": 100, "V": 12}, save_path=tp / "p3.png")
            fig4 = plot_clean_vs_noisy(t, ecg, ecg + 0.1, snr_db=20.0, rmse=0.1, save_path=tp / "p4.png")
            fig5 = plot_noise_channels(t, {"bw": 0.2 * t, "ma": -0.1 * t}, save_path=tp / "p5.png")
            for fig in (fig1, fig2, fig3, fig4, fig5):
                plt.close(fig)
            for name in ("p1.png", "p2.png", "p3.png", "p4.png", "p5.png"):
                self.assertTrue((tp / name).exists() and (tp / name).stat().st_size > 0)

    def test_notebook_json_and_python_syntax(self) -> None:
        nb_path = STAGE2_DIR / "notebooks" / "Pulse_Care_Stage2_Dataset_Exploration.ipynb"
        self.assertTrue(nb_path.exists())
        nb = json.loads(nb_path.read_text(encoding="utf-8"))
        self.assertEqual(nb["nbformat"], 4)
        self.assertGreaterEqual(len(nb["cells"]), 8)
        for cell in nb["cells"]:
            if cell["cell_type"] == "code":
                src = "".join(cell["source"])
                compile(src, f"<cell:{cell['id']}>", "exec")


if __name__ == "__main__":
    unittest.main()
