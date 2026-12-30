"""Generic simulated SpO2 sensor (model TBD - strictly for software testing).

Mathematically aligned with:
code/firmware/esp32/components/spo2/src/spo2_sim.cpp

NOTE: The physical SpO2 sensor model is not yet confirmed. Every generated
reading explicitly sets ``is_simulated=True`` and must never be treated as a
real physiological measurement.
"""

from __future__ import annotations

from dataclasses import dataclass
import math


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


def _clamp(value: float, low: float, high: float) -> float:
    return min(max(value, low), high)


@dataclass
class Spo2SimConfig:
    """Configuration for the generic simulated SpO2 source (no hardware details)."""

    nominal_spo2_percent: float = 98.0
    nominal_pulse_rate_bpm: float = 72.0
    spo2_variation_percent: float = 0.6
    spo2_noise_std: float = 0.2
    pulse_noise_std: float = 1.0
    include_pulse_rate: bool = True
    seed: int = 202


@dataclass
class Spo2Reading:
    """Generic SpO2 and optional pulse-rate reading mirroring C++ Spo2Reading."""

    timestamp_us: int
    spo2_percent: float
    pulse_rate_bpm: float
    pulse_rate_valid: bool
    valid: bool
    is_simulated: bool = True


class MockSpo2Sensor:
    """Deterministic simulated SpO2 sensor for hardware-free testing."""

    def __init__(self, config: Spo2SimConfig | None = None) -> None:
        self.config = config if config is not None else Spo2SimConfig()
        self._rng = _DeterministicLcg(self.config.seed)
        self._sensor_valid = True
        self._initialized = False

    def init(self) -> None:
        """Validate configuration and initialize simulator state."""
        if (
            self.config.nominal_spo2_percent < 0.0
            or self.config.nominal_spo2_percent > 100.0
            or self.config.nominal_pulse_rate_bpm <= 0.0
            or self.config.spo2_noise_std < 0.0
            or self.config.pulse_noise_std < 0.0
        ):
            raise ValueError("Invalid Spo2SimConfig parameters.")
        self._rng.reset(self.config.seed)
        self._sensor_valid = True
        self._initialized = True

    def reset(self) -> None:
        """Reset PRNG state and validity flag."""
        self._rng.reset(self.config.seed)
        self._sensor_valid = True

    def set_nominal_spo2(self, spo2_percent: float) -> None:
        """Update nominal simulated SpO2 percentage [0, 100]."""
        if not (0.0 <= spo2_percent <= 100.0):
            raise ValueError("nominal_spo2_percent must be between 0 and 100.")
        self.config.nominal_spo2_percent = spo2_percent

    def set_nominal_pulse_rate(self, pulse_rate_bpm: float) -> None:
        """Update nominal simulated pulse rate in bpm."""
        if pulse_rate_bpm <= 0.0:
            raise ValueError("nominal_pulse_rate_bpm must be positive.")
        self.config.nominal_pulse_rate_bpm = pulse_rate_bpm

    def set_sensor_valid(self, valid: bool) -> None:
        """Toggle simulated SpO2 validity flag."""
        self._sensor_valid = bool(valid)

    def set_include_pulse_rate(self, include_pulse_rate: bool) -> None:
        """Toggle whether pulse rate is provided alongside SpO2."""
        self.config.include_pulse_rate = bool(include_pulse_rate)

    def read(self, timestamp_us: int) -> Spo2Reading:
        """Sample simulated SpO2 at the given microsecond timestamp."""
        if not self._initialized:
            raise RuntimeError("MockSpo2Sensor must be initialized before reading.")
        if timestamp_us < 0:
            raise ValueError("timestamp_us must be non-negative.")

        if not self._sensor_valid:
            return Spo2Reading(
                timestamp_us=timestamp_us,
                spo2_percent=0.0,
                pulse_rate_bpm=0.0,
                pulse_rate_valid=False,
                valid=False,
                is_simulated=True,
            )

        t_sec = timestamp_us * 1e-6
        slow_wave = math.sin(2.0 * math.pi * 0.05 * t_sec)
        spo2 = _clamp(
            self.config.nominal_spo2_percent
            + (self.config.spo2_variation_percent * slow_wave)
            + (self.config.spo2_noise_std * self._rng.next_unit_normal()),
            50.0,
            100.0,
        )

        if self.config.include_pulse_rate:
            pulse = _clamp(
                self.config.nominal_pulse_rate_bpm
                + (2.0 * math.cos(2.0 * math.pi * 0.05 * t_sec))
                + (self.config.pulse_noise_std * self._rng.next_unit_normal()),
                30.0,
                240.0,
            )
            pulse_valid = True
        else:
            pulse = 0.0
            pulse_valid = False

        return Spo2Reading(
            timestamp_us=timestamp_us,
            spo2_percent=spo2,
            pulse_rate_bpm=pulse,
            pulse_rate_valid=pulse_valid,
            valid=True,
            is_simulated=True,
        )
