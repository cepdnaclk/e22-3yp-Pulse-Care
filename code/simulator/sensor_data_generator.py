"""Synchronized synthetic ECG + accelerometer dataset generator."""

from __future__ import annotations

from dataclasses import asdict, dataclass
import csv
import json
import math
from pathlib import Path
from typing import Iterable

from mock_ecg_sensor import EcgSimConfig, MockEcgSensor
from mock_mpu6050 import AccelSimConfig, ActivityMode, MockMpu6050Sensor


@dataclass
class SensorSample:
    """Synchronized ECG + 3-axis accelerometer sample mirroring C++ struct."""

    sequence_id: int
    timestamp_us: int
    ecg_mv: float
    ecg_raw_adc: int
    lead_off: bool
    accel_x_g: float
    accel_y_g: float
    accel_z_g: float
    valid: bool


def generate_synchronized_samples(
    duration_sec: float,
    sampling_rate_hz: int = 250,
    activity_mode: ActivityMode = ActivityMode.REST,
    couple_motion_artifact: bool = True,
    ecg_config: EcgSimConfig | None = None,
    accel_config: AccelSimConfig | None = None,
) -> list[SensorSample]:
    """Generate a deterministic stream of synchronized sensor samples.

    Args:
        duration_sec: Length of synthetic recording in seconds.
        sampling_rate_hz: Sampling frequency in Hz (default 250 Hz, provisional).
        activity_mode: Activity state for the simulated accelerometer.
        couple_motion_artifact: If True, feed dynamic accel deviation into ECG.
        ecg_config: Optional custom ECG simulation configuration.
        accel_config: Optional custom accelerometer simulation configuration.

    Returns:
        List of synchronized SensorSample objects.
    """
    if duration_sec <= 0.0:
        raise ValueError("duration_sec must be positive.")
    if sampling_rate_hz <= 0:
        raise ValueError("sampling_rate_hz must be positive.")

    ecg_sensor = MockEcgSensor(ecg_config)
    accel_cfg = accel_config if accel_config is not None else AccelSimConfig(activity_mode=activity_mode)
    accel_cfg.activity_mode = ActivityMode(activity_mode)
    accel_sensor = MockMpu6050Sensor(accel_cfg)

    ecg_sensor.init()
    accel_sensor.init()

    sample_count = int(round(duration_sec * sampling_rate_hz))
    interval_us = int(1_000_000 // sampling_rate_hz)

    samples: list[SensorSample] = []
    for seq_id in range(sample_count):
        timestamp_us = seq_id * interval_us
        accel = accel_sensor.read(timestamp_us)
        if couple_motion_artifact:
            mag = math.sqrt((accel.ax_g ** 2) + (accel.ay_g ** 2) + (accel.az_g ** 2))
            ecg_sensor.set_motion_artifact_g(mag - 1.0)
        ecg = ecg_sensor.read(timestamp_us)

        samples.append(
            SensorSample(
                sequence_id=seq_id,
                timestamp_us=timestamp_us,
                ecg_mv=ecg.ecg_mv,
                ecg_raw_adc=ecg.raw_adc,
                lead_off=ecg.lead_off,
                accel_x_g=accel.ax_g,
                accel_y_g=accel.ay_g,
                accel_z_g=accel.az_g,
                valid=ecg.valid and accel.valid and not ecg.lead_off,
            )
        )

    return samples


def save_samples_csv(samples: Iterable[SensorSample], output_path: Path) -> None:
    """Save synchronized samples to a CSV file."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "sequence_id",
        "timestamp_us",
        "ecg_mv",
        "ecg_raw_adc",
        "lead_off",
        "accel_x_g",
        "accel_y_g",
        "accel_z_g",
        "valid",
    ]
    with output_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for sample in samples:
            writer.writerow(asdict(sample))


def save_samples_json(samples: Iterable[SensorSample], output_path: Path) -> None:
    """Save synchronized samples to a JSON file."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = [asdict(sample) for sample in samples]
    with output_path.open("w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2)
