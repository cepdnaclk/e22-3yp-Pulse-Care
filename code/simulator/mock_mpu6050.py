"""Simulated three-axis accelerometer (MPU6050 software counterpart).

Mathematically aligned with:
code/firmware/esp32/components/mpu6050/src/mpu6050_sim.cpp
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
import math


class ActivityMode(str, Enum):
    """Supported simulated motion states."""

    REST = "REST"
    WALKING = "WALKING"
    RUNNING = "RUNNING"


class _DeterministicLcg:
    """Portable 32-bit LCG matching the C++ simulator noise generator."""

    def __init__(self, seed: int) -> None:
        self._state = (seed & 0xFFFFFFFF) or 1

    def reset(self, seed: int) -> None:
        self._state = (seed & 0xFFFFFFFF) or 1

    def next_unit_normal(self) -> float:
        """Irwin-Hall approximation of standard normal (mean 0, std 1)."""
        total = 0.0
        for _ in range(12):
            self._state = ((1664525 * self._state) + 1013904223) & 0xFFFFFFFF
            total += (self._state >> 8) / 16777216.0
        return total - 6.0


@dataclass
class AccelSimConfig:
    """Configuration parameters for the simulated MPU6050 accelerometer."""

    activity_mode: ActivityMode = ActivityMode.REST
    noise_std_g: float = 0.02
    accel_range_g: float = 4.0
    seed: int = 101


@dataclass
class AccelReading:
    """Three-axis accelerometer reading mirroring C++ AccelReading."""

    timestamp_us: int
    ax_g: float
    ay_g: float
    az_g: float
    valid: bool


def _clamp(value: float, low: float, high: float) -> float:
    return min(max(value, low), high)


class MockMpu6050Sensor:
    """Deterministic simulated 3-axis accelerometer for hardware-free testing."""

    def __init__(self, config: AccelSimConfig | None = None) -> None:
        self.config = config if config is not None else AccelSimConfig()
        self._rng = _DeterministicLcg(self.config.seed)
        self._initialized = False

    def init(self) -> None:
        """Validate configuration and initialize simulator state."""
        if self.config.accel_range_g <= 0.0 or self.config.noise_std_g < 0.0:
            raise ValueError("Invalid AccelSimConfig parameters.")
        self._rng.reset(self.config.seed)
        self._initialized = True

    def reset(self) -> None:
        """Reset PRNG state."""
        self._rng.reset(self.config.seed)

    def set_activity_mode(self, mode: ActivityMode) -> None:
        """Switch simulated activity state."""
        self.config.activity_mode = ActivityMode(mode)

    def read(self, timestamp_us: int) -> AccelReading:
        """Sample simulated 3-axis acceleration at the given timestamp."""
        if not self._initialized:
            raise RuntimeError("MockMpu6050Sensor must be initialized before reading.")
        if timestamp_us < 0:
            raise ValueError("timestamp_us must be non-negative.")

        t_sec = timestamp_us * 1e-6
        mode = self.config.activity_mode

        if mode == ActivityMode.REST:
            w = 2.0 * math.pi * 0.2
            ax = 0.02 * math.sin(w * t_sec)
            ay = 0.015 * math.cos(w * t_sec)
            az = 1.0 + (0.01 * math.sin(w * t_sec))
        elif mode == ActivityMode.WALKING:
            w = 2.0 * math.pi * 1.8
            ax = 0.22 * math.sin(w * t_sec)
            ay = 0.14 * math.sin((2.0 * w * t_sec) + 0.4)
            az = 1.0 + (0.30 * math.sin(w * t_sec))
        elif mode == ActivityMode.RUNNING:
            w = 2.0 * math.pi * 3.0
            ax = 0.65 * math.sin(w * t_sec)
            ay = 0.45 * math.sin((2.0 * w * t_sec) + 0.7)
            az = 1.0 + (0.95 * math.sin(w * t_sec))
        else:
            raise ValueError(f"Unsupported activity mode: {mode}")

        ax += self.config.noise_std_g * self._rng.next_unit_normal()
        ay += self.config.noise_std_g * self._rng.next_unit_normal()
        az += self.config.noise_std_g * self._rng.next_unit_normal()

        limit = self.config.accel_range_g
        return AccelReading(
            timestamp_us=timestamp_us,
            ax_g=_clamp(ax, -limit, limit),
            ay_g=_clamp(ay, -limit, limit),
            az_g=_clamp(az, -limit, limit),
            valid=True,
        )
