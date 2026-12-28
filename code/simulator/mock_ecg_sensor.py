"""Simulated single-lead ECG sensor (AD8232 software counterpart).

Mathematically aligned with:
code/firmware/esp32/components/ad8232/src/ad8232_sim.cpp
"""

from __future__ import annotations

from dataclasses import dataclass
import math


def _gaussian(x: float, mu: float, sigma: float) -> float:
    """Evaluate a unit-peak Gaussian lobe."""
    z = (x - mu) / sigma
    return math.exp(-0.5 * z * z)


def pqrst_template(phase: float) -> float:
    """Evaluate normalized single-lead P-QRS-T template for phase in [0, 1)."""
    p_wave = 0.12 * _gaussian(phase, 0.16, 0.025)
    q_wave = -0.15 * _gaussian(phase, 0.255, 0.008)
    r_wave = 1.00 * _gaussian(phase, 0.275, 0.009)
    s_wave = -0.25 * _gaussian(phase, 0.295, 0.009)
    t_wave = 0.30 * _gaussian(phase, 0.45, 0.045)
    return p_wave + q_wave + r_wave + s_wave + t_wave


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
class EcgSimConfig:
    """Configuration parameters for the simulated AD8232 ECG sensor."""

    heart_rate_bpm: float = 72.0
    amplitude_mv: float = 1.0
    baseline_drift_mv: float = 0.08
    noise_std_mv: float = 0.02
    motion_artifact_gain: float = 0.25
    adc_ref_voltage_v: float = 3.3
    baseline_voltage_v: float = 1.65
    analog_gain_v_per_mv: float = 0.5
    adc_max_value: int = 4095
    seed: int = 42


@dataclass
class EcgReading:
    """Single-channel ECG reading mirroring C++ EcgReading."""

    timestamp_us: int
    ecg_mv: float
    raw_adc: int
    lead_off: bool
    valid: bool


class MockEcgSensor:
    """Deterministic simulated ECG sensor for hardware-free development."""

    def __init__(self, config: EcgSimConfig | None = None) -> None:
        self.config = config if config is not None else EcgSimConfig()
        self._rng = _DeterministicLcg(self.config.seed)
        self._motion_artifact_g = 0.0
        self._lead_off = False
        self._initialized = False

    def init(self) -> None:
        """Validate configuration and initialize simulator state."""
        if (
            self.config.heart_rate_bpm <= 0.0
            or self.config.amplitude_mv <= 0.0
            or self.config.adc_ref_voltage_v <= 0.0
            or self.config.adc_max_value <= 0
        ):
            raise ValueError("Invalid EcgSimConfig parameters.")
        self._rng.reset(self.config.seed)
        self._motion_artifact_g = 0.0
        self._lead_off = False
        self._initialized = True

    def reset(self) -> None:
        """Reset PRNG state and injected faults."""
        self._rng.reset(self.config.seed)
        self._motion_artifact_g = 0.0
        self._lead_off = False

    def set_heart_rate_bpm(self, bpm: float) -> None:
        """Update simulated heart rate in beats per minute."""
        if bpm <= 0.0:
            raise ValueError("Heart rate must be positive.")
        self.config.heart_rate_bpm = bpm

    def set_lead_off(self, lead_off: bool) -> None:
        """Toggle simulated electrode lead-off state."""
        self._lead_off = bool(lead_off)

    def set_motion_artifact_g(self, accel_delta_g: float) -> None:
        """Inject dynamic acceleration delta (g) to couple motion artifact."""
        self._motion_artifact_g = float(accel_delta_g)

    def read(self, timestamp_us: int) -> EcgReading:
        """Sample simulated ECG at the specified microsecond timestamp."""
        if not self._initialized:
            raise RuntimeError("MockEcgSensor must be initialized before reading.")
        if timestamp_us < 0:
            raise ValueError("timestamp_us must be non-negative.")

        if self._lead_off:
            return EcgReading(
                timestamp_us=timestamp_us,
                ecg_mv=0.0,
                raw_adc=self.config.adc_max_value // 2,
                lead_off=True,
                valid=False,
            )

        t_sec = timestamp_us * 1e-6
        beats_per_sec = self.config.heart_rate_bpm / 60.0
        phase = (t_sec * beats_per_sec) % 1.0

        ecg_clean = self.config.amplitude_mv * pqrst_template(phase)
        drift = self.config.baseline_drift_mv * math.sin(2.0 * math.pi * 0.25 * t_sec)
        artifact = self.config.motion_artifact_gain * self._motion_artifact_g
        noise = self.config.noise_std_mv * self._rng.next_unit_normal()

        ecg_mv = ecg_clean + drift + artifact + noise
        voltage_v = min(
            max(
                self.config.baseline_voltage_v
                + (ecg_mv * self.config.analog_gain_v_per_mv),
                0.0,
            ),
            self.config.adc_ref_voltage_v,
        )
        adc_norm = voltage_v / self.config.adc_ref_voltage_v
        raw_adc = int(round(adc_norm * self.config.adc_max_value))

        return EcgReading(
            timestamp_us=timestamp_us,
            ecg_mv=ecg_mv,
            raw_adc=raw_adc,
            lead_off=False,
            valid=True,
        )
