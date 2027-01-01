"""Reusable dataset discovery and loading helpers for Pulse Care Stage 1A.1 & 1A.2.

Independent of future LMS adaptive filtering and 1D CNN modules.
Does not hardcode dataset paths, file structures, or sampling frequencies.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import re
from typing import Any

import numpy as np
import pandas as pd


@dataclass
class DirectoryAudit:
    """Summary of an inspected dataset directory."""

    root_path: str
    exists: bool
    total_files: int = 0
    total_bytes: int = 0
    extension_counts: dict[str, int] = field(default_factory=dict)
    tree_lines: list[str] = field(default_factory=list)
    sample_files: list[str] = field(default_factory=list)


def get_dataset_paths_from_env() -> dict[str, Path | None]:
    """Read optional dataset directories from environment variables."""
    root_env = os.environ.get("PULSE_CARE_DATA_ROOT")
    base = Path(root_env) if root_env else None

    def _resolve(var_name: str, default_sub: str) -> Path | None:
        val = os.environ.get(var_name)
        if val:
            return Path(val)
        if base is not None:
            return base / default_sub
        return None

    return {
        "scientisst_move": _resolve("SCIENTISST_MOVE_DIR", "scientisst_move"),
        "mitdb": _resolve("MITDB_DIR", "mitdb"),
        "nstdb": _resolve("NSTDB_DIR", "nstdb"),
    }


def discover_directory_tree(
    root: str | Path,
    max_depth: int = 3,
    max_entries: int = 120,
    max_sample_files: int = 30,
) -> DirectoryAudit:
    """Inspect the actual directory layout, file counts, sizes, and extensions."""
    root_path = Path(root)
    if not root_path.exists():
        return DirectoryAudit(root_path=str(root_path), exists=False)

    ext_counter: Counter[str] = Counter()
    total_files = 0
    total_bytes = 0
    sample_files: list[str] = []
    tree_lines: list[str] = []

    for dirpath, dirnames, filenames in os.walk(root_path):
        dirnames.sort()
        filenames.sort()
        cur = Path(dirpath)
        rel = cur.relative_to(root_path)
        depth = 0 if str(rel) == "." else len(rel.parts)

        if depth <= max_depth and len(tree_lines) < max_entries:
            indent = "  " * depth
            label = f"{root_path.name}/" if depth == 0 else f"{cur.name}/"
            tree_lines.append(f"{indent}{label} ({len(filenames)} files)")
            for fname in filenames[:10]:
                if len(tree_lines) >= max_entries:
                    break
                tree_lines.append(f"{indent}  {fname}")
            if len(filenames) > 10 and len(tree_lines) < max_entries:
                tree_lines.append(f"{indent}  ... (+{len(filenames) - 10} more files)")

        for fname in filenames:
            fpath = cur / fname
            total_files += 1
            try:
                total_bytes += fpath.stat().st_size
            except OSError:
                pass
            ext = fpath.suffix.lower() or "<no_ext>"
            ext_counter[ext] += 1
            if len(sample_files) < max_sample_files:
                sample_files.append(str(fpath.relative_to(root_path)))

    return DirectoryAudit(
        root_path=str(root_path),
        exists=True,
        total_files=total_files,
        total_bytes=total_bytes,
        extension_counts=dict(ext_counter.most_common()),
        tree_lines=tree_lines,
        sample_files=sample_files,
    )


def discover_wfdb_records(root: str | Path) -> list[Path]:
    """Recursively locate WFDB record base paths (without .hea suffix)."""
    root_path = Path(root)
    if not root_path.exists():
        return []
    records = sorted(p.with_suffix("") for p in root_path.rglob("*.hea"))
    return records


def _require_wfdb() -> Any:
    try:
        import wfdb  # type: ignore import-not-found
    except ImportError as exc:
        raise ImportError(
            "The 'wfdb' package is required to load WFDB records. "
            "Install it with: pip install wfdb"
        ) from exc
    return wfdb


def load_wfdb_header_info(record_path: str | Path) -> dict[str, Any]:
    """Read WFDB header metadata without loading the full waveform array."""
    wfdb = _require_wfdb()
    rec_base = str(Path(record_path))
    hdr = wfdb.rdheader(rec_base)
    fs = float(hdr.fs) if hdr.fs is not None else float("nan")
    sig_len = int(hdr.sig_len) if hdr.sig_len is not None else 0
    duration_s = (sig_len / fs) if (np.isfinite(fs) and fs > 0) else float("nan")
    return {
        "record_name": hdr.record_name,
        "record_path": rec_base,
        "fs": fs,
        "n_sig": int(hdr.n_sig),
        "sig_len": sig_len,
        "duration_s": duration_s,
        "sig_name": list(hdr.sig_name) if hdr.sig_name else [],
        "units": list(hdr.units) if hdr.units else [],
        "comments": list(hdr.comments) if hdr.comments else [],
        "has_atr": Path(f"{rec_base}.atr").exists(),
        "has_dat": Path(f"{rec_base}.dat").exists(),
    }


def load_wfdb_record(
    record_path: str | Path,
    sampfrom: int = 0,
    sampto: int | None = None,
) -> dict[str, Any]:
    """Load a WFDB ECG/physiological signal record and return signals + metadata."""
    wfdb = _require_wfdb()
    rec_base = str(Path(record_path))
    record = wfdb.rdrecord(rec_base, sampfrom=sampfrom, sampto=sampto)
    signals = np.asarray(record.p_signal, dtype=np.float64)
    if signals.ndim == 1:
        signals = signals[:, np.newaxis]

    fs = float(record.fs) if record.fs is not None else float("nan")
    n_samples = int(signals.shape[0])
    duration_s = (n_samples / fs) if (np.isfinite(fs) and fs > 0) else float("nan")
    time_s = (
        (np.arange(n_samples, dtype=np.float64) + sampfrom) / fs
        if (np.isfinite(fs) and fs > 0)
        else np.arange(n_samples, dtype=np.float64)
    )

    sig_names = (
        list(record.sig_name)
        if record.sig_name
        else [f"ch_{i}" for i in range(signals.shape[1])]
    )
    units = (
        list(record.units)
        if record.units
        else ["unknown"] * signals.shape[1]
    )

    return {
        "record_name": record.record_name,
        "record_path": rec_base,
        "fs": fs,
        "signals": signals,
        "time_s": time_s,
        "sig_name": sig_names,
        "units": units,
        "n_samples": n_samples,
        "duration_s": duration_s,
        "comments": list(record.comments) if record.comments else [],
        "nan_count": int(np.isnan(signals).sum()),
        "inf_count": int(np.isinf(signals).sum()),
    }


def load_wfdb_annotations(
    record_path: str | Path,
    extension: str = "atr",
    sampfrom: int = 0,
    sampto: int | None = None,
) -> dict[str, Any]:
    """Load WFDB annotations for a record and return sample indices and symbols."""
    wfdb = _require_wfdb()
    rec_base = str(Path(record_path))
    ann = wfdb.rdann(
        rec_base,
        extension=extension,
        sampfrom=sampfrom,
        sampto=sampto,
    )
    samples = np.asarray(ann.sample, dtype=np.int64)
    symbols = list(ann.symbol)
    aux_notes = list(ann.aux_note) if ann.aux_note is not None else []
    counts = dict(Counter(symbols).most_common())
    return {
        "record_path": rec_base,
        "extension": extension,
        "fs": float(ann.fs) if ann.fs is not None else None,
        "samples": samples,
        "symbols": symbols,
        "aux_notes": aux_notes,
        "total_annotations": len(symbols),
        "symbol_counts": counts,
    }


def discover_scientisst_files(root: str | Path) -> pd.DataFrame:
    """Discover candidate recording files in a ScientISST MOVE folder."""
    root_path = Path(root)
    if not root_path.exists():
        return pd.DataFrame(columns=["relative_path", "extension", "size_bytes", "full_path"])

    supported = {".csv", ".tsv", ".txt", ".hea", ".edf", ".npy", ".npz", ".mat", ".h5"}
    rows: list[dict[str, Any]] = []
    for fpath in sorted(root_path.rglob("*")):
        if not fpath.is_file():
            continue
        ext = fpath.suffix.lower()
        if ext in supported:
            rows.append(
                {
                    "relative_path": str(fpath.relative_to(root_path)),
                    "extension": ext,
                    "size_bytes": fpath.stat().st_size,
                    "full_path": str(fpath),
                }
            )
    return pd.DataFrame(rows)


def _parse_opensignals_header(lines: list[str]) -> dict[str, Any] | None:
    """Extract JSON metadata if a file uses OpenSignals/ScientISST '# {...}' header."""
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("#") and "{" in stripped and "}" in stripped:
            json_part = stripped.lstrip("#").strip()
            try:
                parsed = json.loads(json_part)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                continue
    return None


def _detect_delimiter(sample_line: str, suffix: str) -> str:
    if suffix == ".tsv" or "\t" in sample_line:
        return "\t"
    if "," in sample_line:
        return ","
    if ";" in sample_line:
        return ";"
    return r"\s+"


def load_tabular_recording(file_path: str | Path, nrows: int | None = None) -> dict[str, Any]:
    """Load a CSV/TSV/TXT biosignal recording without assuming fixed schema or fs.

    Supports comment headers (including OpenSignals-style JSON metadata lines)
    and inspects candidate ECG, accelerometer, timestamp, and label columns.
    """
    fpath = Path(file_path)
    header_lines: list[str] = []
    first_data_line = ""
    with fpath.open("r", encoding="utf-8", errors="replace") as handle:
        for _ in range(40):
            line = handle.readline()
            if not line:
                break
            if line.lstrip().startswith("#"):
                header_lines.append(line.rstrip("\r\n"))
            elif line.strip():
                first_data_line = line.strip()
                break

    metadata = _parse_opensignals_header(header_lines)
    sep = _detect_delimiter(first_data_line, fpath.suffix.lower())
    read_kwargs: dict[str, Any] = {
        "sep": sep,
        "comment": "#",
        "nrows": nrows,
        "engine": "python" if sep == r"\s+" else "c",
    }

    # Check whether the first non-comment line is numeric data (no column header).
    first_tokens = re.split(sep if sep == r"\s+" else re.escape(sep), first_data_line)
    has_header = False
    if first_tokens:
        try:
            float(first_tokens[0])
            has_header = False
        except ValueError:
            has_header = True

    if not has_header:
        read_kwargs["header"] = None

    df = pd.read_csv(fpath, **read_kwargs)

    # Apply column names from OpenSignals metadata if present and length matches.
    inferred_fs: float | None = None
    if metadata:
        for device_meta in metadata.values():
            if not isinstance(device_meta, dict):
                continue
            if "sampling rate" in device_meta:
                try:
                    inferred_fs = float(device_meta["sampling rate"])
                except (TypeError, ValueError):
                    pass
            cols = device_meta.get("column") or device_meta.get("label")
            if isinstance(cols, list) and not has_header and len(cols) == df.shape[1]:
                df.columns = [str(c) for c in cols]

    # Identify candidate columns heuristically for human review (never silently assume).
    candidates = identify_channel_candidates(list(df.columns))
    ts_fs = estimate_sampling_rate_from_timestamps(df, candidates["timestamp_cols"])

    return {
        "file_path": str(fpath),
        "dataframe": df,
        "n_rows": int(df.shape[0]),
        "n_cols": int(df.shape[1]),
        "columns": [str(c) for c in df.columns],
        "metadata": metadata,
        "header_fs_hz": inferred_fs,
        "timestamp_estimated_fs_hz": ts_fs,
        "missing_values": int(df.isna().sum().sum()),
        "channel_candidates": candidates,
    }


def identify_channel_candidates(columns: list[Any]) -> dict[str, list[str]]:
    """Heuristically group column names into ECG, accelerometer, time, and label."""
    ecg_cols: list[str] = []
    accel_cols: list[str] = []
    timestamp_cols: list[str] = []
    label_cols: list[str] = []

    for raw in columns:
        col = str(raw)
        low = col.lower()
        if any(tok in low for tok in ("ecg", "ekg", "lead", "mlii", "v1", "v2", "v5")):
            ecg_cols.append(col)
        if any(tok in low for tok in ("acc", "accel", "ax", "ay", "az", "xyz")):
            accel_cols.append(col)
        if any(tok in low for tok in ("time", "timestamp", "t_s", "t_ms", "t_us")):
            timestamp_cols.append(col)
        if any(tok in low for tok in ("label", "activity", "act", "class", "annotation")):
            label_cols.append(col)

    return {
        "ecg_cols": ecg_cols,
        "accel_cols": accel_cols,
        "timestamp_cols": timestamp_cols,
        "label_cols": label_cols,
    }


def estimate_sampling_rate_from_timestamps(
    df: pd.DataFrame,
    timestamp_cols: list[str],
) -> float | None:
    """Estimate sampling frequency (Hz) from a timestamp column if clearly named."""
    for col in timestamp_cols:
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(series) < 3:
            continue
        diffs = np.diff(series.to_numpy(dtype=np.float64))
        diffs = diffs[np.isfinite(diffs) & (diffs > 0)]
        if len(diffs) == 0:
            continue
        median_dt = float(np.median(diffs))
        low = col.lower()
        if "us" in low:
            return 1_000_000.0 / median_dt
        if "ms" in low:
            return 1_000.0 / median_dt
        if "sec" in low or low.endswith("_s") or low == "t" or low == "time":
            return 1.0 / median_dt
    return None


def inspect_nstdb_pairs(
    nstdb_dir: str | Path,
    mitdb_dir: str | Path | None = None,
) -> dict[str, Any]:
    """Categorize NSTDB records into pure noise sources and noisy MIT-BIH pairs."""
    nstdb_records = discover_wfdb_records(nstdb_dir)
    mitdb_map: dict[str, Path] = {}
    if mitdb_dir is not None and Path(mitdb_dir).exists():
        mitdb_map = {p.name: p for p in discover_wfdb_records(mitdb_dir)}

    noise_records: list[Path] = []
    noisy_pairs: list[dict[str, Any]] = []
    other_records: list[Path] = []

    pair_pattern = re.compile(r"^(\d+)e(_?\d+)$", re.IGNORECASE)
    known_noise_names = {"bw", "em", "ma"}

    for rec in nstdb_records:
        name = rec.name
        if name.lower() in known_noise_names:
            noise_records.append(rec)
            continue
        match = pair_pattern.match(name)
        if match:
            base_id = match.group(1)
            snr_tag = match.group(2)
            noisy_pairs.append(
                {
                    "noisy_record": name,
                    "noisy_path": str(rec),
                    "base_mitdb_id": base_id,
                    "snr_tag": snr_tag,
                    "clean_path": str(mitdb_map[base_id]) if base_id in mitdb_map else None,
                }
            )
        else:
            other_records.append(rec)

    return {
        "noise_records": [str(p) for p in noise_records],
        "noisy_pairs": noisy_pairs,
        "other_records": [str(p) for p in other_records],
        "total_records": len(nstdb_records),
    }
