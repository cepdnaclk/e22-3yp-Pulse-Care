"""Reusable exploratory plotting helpers for Pulse Care Stage 1A.1 & 1A.2.

Produces clean figures for Jupyter/Colab display and optional PNG export.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Mapping, Sequence

import matplotlib.pyplot as plt
import numpy as np
import seaborn as sns

sns.set_theme(style="whitegrid", context="notebook")


def save_figure(fig: plt.Figure, save_path: str | Path, dpi: int = 150) -> Path:
    """Save a Matplotlib figure to disk, creating parent directories if needed."""
    out = Path(save_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=dpi, bbox_inches="tight")
    return out


def plot_ecg_and_accel(
    time_s: np.ndarray,
    ecg: np.ndarray,
    accel_axes: Mapping[str, np.ndarray] | None = None,
    ecg_unit: str = "unknown unit",
    accel_unit: str = "unknown unit",
    title: str = "ECG and Accelerometer Recording",
    save_path: str | Path | None = None,
) -> plt.Figure:
    """Plot ECG waveform alongside optional 3-axis accelerometer channels."""
    n_rows = 2 if accel_axes else 1
    fig, axes = plt.subplots(n_rows, 1, figsize=(12, 3.5 * n_rows), sharex=True)
    if n_rows == 1:
        axes = [axes]

    axes[0].plot(time_s, ecg, linewidth=0.9, color="#1f77b4", label="ECG")
    axes[0].set_ylabel(f"ECG ({ecg_unit})")
    axes[0].set_title(title)
    axes[0].legend(loc="upper right")

    if accel_axes:
        palette = ["#d62728", "#2ca02c", "#ff7f0e", "#9467bd"]
        for idx, (label, values) in enumerate(accel_axes.items()):
            color = palette[idx % len(palette)]
            axes[1].plot(time_s, values, linewidth=0.9, color=color, label=label)
        axes[1].set_ylabel(f"Accelerometer ({accel_unit})")
        axes[1].legend(loc="upper right")

    axes[-1].set_xlabel("Time (s)")
    fig.tight_layout()
    if save_path is not None:
        save_figure(fig, save_path)
    return fig


def plot_ecg_with_annotations(
    time_s: np.ndarray,
    ecg: np.ndarray,
    ann_samples: Sequence[int] | np.ndarray,
    ann_symbols: Sequence[str],
    start_s: float = 0.0,
    duration_s: float = 10.0,
    sample_offset: int = 0,
    ecg_unit: str = "unknown unit",
    title: str = "Annotated ECG Segment",
    save_path: str | Path | None = None,
) -> plt.Figure:
    """Plot an ECG time window with WFDB beat/rhythm annotations overlaid."""
    end_s = start_s + duration_s
    mask = (time_s >= start_s) & (time_s <= end_s)

    fig, ax = plt.subplots(figsize=(13, 4))
    ax.plot(time_s[mask], ecg[mask], linewidth=1.0, color="#1f77b4", label="ECG")

    idx_arr = np.asarray(ann_samples, dtype=np.int64) - int(sample_offset)
    plotted_marker = False
    for idx, sym in zip(idx_arr, ann_symbols):
        if 0 <= idx < len(time_s):
            t_val = float(time_s[idx])
            if start_s <= t_val <= end_s:
                y_val = float(ecg[idx])
                color = "#2ca02c" if sym == "N" else "#d62728"
                ax.scatter(
                    t_val,
                    y_val,
                    color=color,
                    s=36,
                    zorder=5,
                    label="Annotation" if not plotted_marker else None,
                )
                plotted_marker = True
                ax.annotate(
                    str(sym),
                    (t_val, y_val),
                    textcoords="offset points",
                    xytext=(0, 8),
                    ha="center",
                    fontsize=8,
                    color=color,
                )

    ax.set_xlabel("Time (s)")
    ax.set_ylabel(f"ECG ({ecg_unit})")
    ax.set_title(title)
    ax.legend(loc="upper right")
    fig.tight_layout()
    if save_path is not None:
        save_figure(fig, save_path)
    return fig


def plot_annotation_distribution(
    symbol_counts: Mapping[str, int],
    title: str = "MIT-BIH Annotation Symbol Distribution",
    top_n: int | None = None,
    log_scale: bool = True,
    save_path: str | Path | None = None,
) -> plt.Figure:
    """Plot counts of annotation symbols sorted by descending frequency."""
    items = sorted(symbol_counts.items(), key=lambda kv: kv[1], reverse=True)
    if top_n is not None:
        items = items[:top_n]
    labels = [str(k) for k, _ in items]
    values = [int(v) for _, v in items]

    fig, ax = plt.subplots(figsize=(11, 4.5))
    bars = ax.bar(labels, values, color=sns.color_palette("muted", max(len(labels), 1)))
    if log_scale and any(v > 0 for v in values):
        ax.set_yscale("log")
        ax.set_ylabel("Count (log scale)")
    else:
        ax.set_ylabel("Count")
    ax.set_xlabel("Annotation Symbol")
    ax.set_title(title)

    for bar, val in zip(bars, values):
        ax.text(
            bar.get_x() + bar.get_width() / 2.0,
            bar.get_height(),
            f"{val:,}",
            ha="center",
            va="bottom",
            fontsize=8,
            rotation=45 if len(labels) > 12 else 0,
        )

    fig.tight_layout()
    if save_path is not None:
        save_figure(fig, save_path)
    return fig


def plot_clean_vs_noisy(
    time_s: np.ndarray,
    clean: np.ndarray,
    noisy: np.ndarray,
    ecg_unit: str = "unknown unit",
    title: str = "Clean vs. Noisy ECG Comparison",
    snr_db: float | None = None,
    rmse: float | None = None,
    save_path: str | Path | None = None,
) -> plt.Figure:
    """Plot aligned clean vs. noisy ECG signals and their difference residual."""
    metric_parts: list[str] = []
    if snr_db is not None and np.isfinite(snr_db):
        metric_parts.append(f"SNR = {snr_db:.2f} dB")
    if rmse is not None and np.isfinite(rmse):
        metric_parts.append(f"RMSE = {rmse:.4f}")
    full_title = f"{title} ({', '.join(metric_parts)})" if metric_parts else title

    fig, axes = plt.subplots(2, 1, figsize=(12, 6), sharex=True)
    axes[0].plot(time_s, noisy, linewidth=0.8, alpha=0.8, color="#d62728", label="Noisy ECG")
    axes[0].plot(time_s, clean, linewidth=1.0, alpha=0.9, color="#1f77b4", label="Clean Reference")
    axes[0].set_ylabel(f"ECG ({ecg_unit})")
    axes[0].set_title(full_title)
    axes[0].legend(loc="upper right")

    residual = np.asarray(noisy, dtype=np.float64) - np.asarray(clean, dtype=np.float64)
    axes[1].plot(time_s, residual, linewidth=0.8, color="#9467bd", label="Noisy - Clean")
    axes[1].set_ylabel(f"Difference ({ecg_unit})")
    axes[1].set_xlabel("Time (s)")
    axes[1].legend(loc="upper right")

    fig.tight_layout()
    if save_path is not None:
        save_figure(fig, save_path)
    return fig


def plot_noise_channels(
    time_s: np.ndarray,
    signals_dict: Mapping[str, np.ndarray],
    unit: str = "unknown unit",
    title: str = "NSTDB Noise Channels",
    save_path: str | Path | None = None,
) -> plt.Figure:
    """Plot one subplot per noise recording/channel."""
    n_ch = max(len(signals_dict), 1)
    fig, axes = plt.subplots(n_ch, 1, figsize=(12, 2.5 * n_ch), sharex=True)
    if n_ch == 1:
        axes = [axes]

    for ax, (name, values) in zip(axes, signals_dict.items()):
        ax.plot(time_s, values, linewidth=0.8, color="#ff7f0e")
        ax.set_ylabel(f"{name}\n({unit})")
    axes[0].set_title(title)
    axes[-1].set_xlabel("Time (s)")
    fig.tight_layout()
    if save_path is not None:
        save_figure(fig, save_path)
    return fig
