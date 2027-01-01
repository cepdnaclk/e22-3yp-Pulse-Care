"""Reusable signal statistics and quality metric helpers for Stage 1A.1 & 1A.2.

Pure NumPy/Pandas utilities independent of future LMS and CNN modules.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

import numpy as np
import pandas as pd

# Reference description of common PhysioNet/MIT-BIH annotation symbols.
# Used ONLY for exploratory reporting — NOT a final CNN class mapping.
MITBIH_SYMBOL_DESCRIPTIONS: dict[str, tuple[str, str]] = {
    "N": ("beat", "Normal beat"),
    "L": ("beat", "Left bundle branch block beat"),
    "R": ("beat", "Right bundle branch block beat"),
    "B": ("beat", "Bundle branch block beat (unspecified)"),
    "A": ("beat", "Atrial premature beat"),
    "a": ("beat", "Aberrated atrial premature beat"),
    "J": ("beat", "Nodal (junctional) premature beat"),
    "S": ("beat", "Supraventricular premature or ectopic beat"),
    "V": ("beat", "Premature ventricular contraction"),
    "r": ("beat", "R-on-T premature ventricular contraction"),
    "F": ("beat", "Fusion of ventricular and normal beat"),
    "e": ("beat", "Atrial escape beat"),
    "j": ("beat", "Nodal (junctional) escape beat"),
    "n": ("beat", "Supraventricular escape beat"),
    "E": ("beat", "Ventricular escape beat"),
    "/": ("beat", "Paced beat"),
    "f": ("beat", "Fusion of paced and normal beat"),
    "Q": ("beat", "Unclassifiable beat"),
    "?": ("beat", "Beat not classified during learning"),
    "+": ("non-beat", "Rhythm change"),
    "~": ("non-beat", "Change in signal quality"),
    "|": ("non-beat", "Isolated QRS-like artifact"),
    "x": ("non-beat", "Non-conducted P-wave"),
    "[": ("non-beat", "Start of ventricular flutter/fibrillation"),
    "!": ("non-beat", "Ventricular flutter wave"),
    "]": ("non-beat", "End of ventricular flutter/fibrillation"),
    '"': ("non-beat", "Comment annotation"),
}


def compute_signal_stats(
    signal: np.ndarray,
    fs: float | None = None,
    channel_name: str = "signal",
) -> dict[str, Any]:
    """Compute descriptive statistics and missing/invalid counts for a 1D signal."""
    arr = np.asarray(signal, dtype=np.float64).ravel()
    total = int(arr.size)
    nan_count = int(np.isnan(arr).sum())
    inf_count = int(np.isinf(arr).sum())
    finite = arr[np.isfinite(arr)]

    duration_s = (
        float(total / fs) if (fs is not None and np.isfinite(fs) and fs > 0) else None
    )

    if finite.size == 0:
        return {
            "channel": channel_name,
            "n_samples": total,
            "finite_samples": 0,
            "nan_count": nan_count,
            "inf_count": inf_count,
            "missing_ratio": 1.0 if total > 0 else 0.0,
            "duration_s": duration_s,
            "min": float("nan"),
            "max": float("nan"),
            "mean": float("nan"),
            "std": float("nan"),
            "median": float("nan"),
            "iqr": float("nan"),
            "ptp": float("nan"),
            "rms": float("nan"),
            "flatline_diff_ratio": float("nan"),
        }

    q25, q75 = np.percentile(finite, [25.0, 75.0])
    diffs = np.diff(finite) if finite.size > 1 else np.array([], dtype=np.float64)
    flatline_ratio = float(np.mean(diffs == 0.0)) if diffs.size > 0 else 0.0

    return {
        "channel": channel_name,
        "n_samples": total,
        "finite_samples": int(finite.size),
        "nan_count": nan_count,
        "inf_count": inf_count,
        "missing_ratio": float((nan_count + inf_count) / total) if total > 0 else 0.0,
        "duration_s": duration_s,
        "min": float(np.min(finite)),
        "max": float(np.max(finite)),
        "mean": float(np.mean(finite)),
        "std": float(np.std(finite)),
        "median": float(np.median(finite)),
        "iqr": float(q75 - q25),
        "ptp": float(np.max(finite) - np.min(finite)),
        "rms": float(np.sqrt(np.mean(finite ** 2))),
        "flatline_diff_ratio": flatline_ratio,
    }


def _align_finite_pair(reference: np.ndarray, test: np.ndarray) -> tuple[np.ndarray, np.ndarray, int]:
    ref = np.asarray(reference, dtype=np.float64).ravel()
    tst = np.asarray(test, dtype=np.float64).ravel()
    if ref.shape != tst.shape:
        raise ValueError(
            f"Signal length mismatch: reference has {ref.size} samples, test has {tst.size}."
        )
    valid_mask = np.isfinite(ref) & np.isfinite(tst)
    dropped = int(ref.size - np.sum(valid_mask))
    return ref[valid_mask], tst[valid_mask], dropped


def compute_rmse(reference: np.ndarray, test: np.ndarray) -> float:
    """Compute Root Mean Squared Error between two aligned signals."""
    ref, tst, _ = _align_finite_pair(reference, test)
    if ref.size == 0:
        return float("nan")
    return float(np.sqrt(np.mean((ref - tst) ** 2)))


def compute_snr_db(reference: np.ndarray, test: np.ndarray) -> float:
    """Compute Signal-to-Noise Ratio (dB) given a valid clean reference signal.

    SNR_dB = 10 * log10( sum(ref^2) / sum((test - ref)^2) )
    """
    ref, tst, _ = _align_finite_pair(reference, test)
    if ref.size == 0:
        return float("nan")
    signal_power = float(np.sum(ref ** 2))
    noise_power = float(np.sum((tst - ref) ** 2))
    if signal_power == 0.0:
        return float("nan")
    if noise_power == 0.0:
        return float("inf")
    return float(10.0 * np.log10(signal_power / noise_power))


def compute_prd_percent(reference: np.ndarray, test: np.ndarray) -> float:
    """Compute Percent Root-mean-square Difference (PRD %) for ECG comparisons."""
    ref, tst, _ = _align_finite_pair(reference, test)
    if ref.size == 0:
        return float("nan")
    denom = float(np.sum(ref ** 2))
    if denom == 0.0:
        return float("nan")
    return float(100.0 * np.sqrt(np.sum((ref - tst) ** 2) / denom))


def compute_pair_metrics(reference: np.ndarray, test: np.ndarray) -> dict[str, Any]:
    """Compute aligned pair quality metrics (SNR, RMSE, PRD) and dropped count."""
    ref, tst, dropped = _align_finite_pair(reference, test)
    if ref.size == 0:
        return {
            "valid_samples": 0,
            "dropped_invalid_pairs": dropped,
            "snr_db": float("nan"),
            "rmse": float("nan"),
            "prd_percent": float("nan"),
        }
    return {
        "valid_samples": int(ref.size),
        "dropped_invalid_pairs": dropped,
        "snr_db": compute_snr_db(ref, tst),
        "rmse": compute_rmse(ref, tst),
        "prd_percent": compute_prd_percent(ref, tst),
    }


def summarize_mitbih_annotations(
    symbols: list[str] | Counter[str] | dict[str, int],
) -> pd.DataFrame:
    """Summarize MIT-BIH annotation symbols with reference descriptions and shares."""
    if isinstance(symbols, dict):
        counts = Counter(symbols)
    else:
        counts = Counter(symbols)

    total = sum(counts.values())
    rows: list[dict[str, Any]] = []
    for sym, cnt in counts.most_common():
        category, description = MITBIH_SYMBOL_DESCRIPTIONS.get(
            sym, ("unknown", "See PhysioNet WFDB annotation documentation")
        )
        rows.append(
            {
                "symbol": sym,
                "category": category,
                "description": description,
                "count": int(cnt),
                "percentage": (100.0 * cnt / total) if total > 0 else 0.0,
            }
        )
    return pd.DataFrame(rows)


def check_record_integrity(stats: dict[str, Any]) -> list[str]:
    """Flag basic data-quality warnings for an inspected channel summary."""
    warnings: list[str] = []
    if stats.get("n_samples", 0) == 0:
        warnings.append("empty_signal")
    if stats.get("nan_count", 0) > 0:
        warnings.append(f"nan_values={stats['nan_count']}")
    if stats.get("inf_count", 0) > 0:
        warnings.append(f"inf_values={stats['inf_count']}")
    std = stats.get("std", float("nan"))
    if np.isfinite(std) and std == 0.0:
        warnings.append("zero_variance_flatline")
    flatline = stats.get("flatline_diff_ratio", float("nan"))
    if np.isfinite(flatline) and flatline > 0.25:
        warnings.append(f"high_flatline_ratio={flatline:.2f}")
    return warnings
