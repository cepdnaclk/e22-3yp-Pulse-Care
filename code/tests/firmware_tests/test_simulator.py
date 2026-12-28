"""Unit tests for the Stage 1 Python sensor simulators and acquisition pipeline."""

from __future__ import annotations

import math
from pathlib import Path
import sys
import tempfile
import unittest

REPO_ROOT = Path(__file__).resolve().parents[3]
SIM_DIR = REPO_ROOT / "code" / "simulator"
if str(SIM_DIR) not in sys.path:
    sys.path.insert(0, str(SIM_DIR))

from acquisition_simulator import AcquisitionSimulator  # noqa: E402
from mock_ecg_sensor import EcgSimConfig, MockEcgSensor  # noqa: E402
from mock_mpu6050 import AccelSimConfig, ActivityMode, MockMpu6050Sensor  # noqa: E402
from sensor_data_generator import (  # noqa: E402
    generate_synchronized_samples,
    save_samples_csv,
    save_samples_json,
)


class TestMockEcgSensor(unittest.TestCase):
    def test_requires_init(self) -> None:
        sensor = MockEcgSensor()
        with self.assertRaises(RuntimeError):
            sensor.read(0)

    def test_r_peak_and_adc_range(self) -> None:
        cfg = EcgSimConfig(heart_rate_bpm=60.0, baseline_drift_mv=0.0, noise_std_mv=0.0)
        sensor = MockEcgSensor(cfg)
        sensor.init()
        reading = sensor.read(275_000)
        self.assertTrue(reading.valid)
        self.assertFalse(reading.lead_off)
        self.assertGreater(reading.ecg_mv, 0.90)
        self.assertLess(reading.ecg_mv, 1.10)
        self.assertGreaterEqual(reading.raw_adc, 0)
        self.assertLessEqual(reading.raw_adc, cfg.adc_max_value)

    def test_lead_off_and_motion_artifact(self) -> None:
        cfg = EcgSimConfig(baseline_drift_mv=0.0, noise_std_mv=0.0, motion_artifact_gain=0.25)
        sensor = MockEcgSensor(cfg)
        sensor.init()

        clean = sensor.read(100_000)
        sensor.set_motion_artifact_g(1.0)
        noisy = sensor.read(100_000)
        self.assertAlmostEqual(noisy.ecg_mv - clean.ecg_mv, 0.25, places=6)

        sensor.set_lead_off(True)
        off = sensor.read(104_000)
        self.assertTrue(off.lead_off)
        self.assertFalse(off.valid)

    def test_determinism_on_reset(self) -> None:
        sensor = MockEcgSensor(EcgSimConfig(seed=123))
        sensor.init()
        first = [sensor.read(i * 4000).ecg_mv for i in range(10)]
        sensor.reset()
        second = [sensor.read(i * 4000).ecg_mv for i in range(10)]
        self.assertEqual(first, second)


class TestMockMpu6050Sensor(unittest.TestCase):
    def test_requires_init(self) -> None:
        sensor = MockMpu6050Sensor()
        with self.assertRaises(RuntimeError):
            sensor.read(0)

    def test_rest_vs_running_magnitude(self) -> None:
        rest = MockMpu6050Sensor(AccelSimConfig(activity_mode=ActivityMode.REST, noise_std_g=0.0))
        run = MockMpu6050Sensor(AccelSimConfig(activity_mode=ActivityMode.RUNNING, noise_std_g=0.0))
        rest.init()
        run.init()

        rest_dyn = max(
            abs(math.sqrt(r.ax_g ** 2 + r.ay_g ** 2 + r.az_g ** 2) - 1.0)
            for r in (rest.read(i * 4000) for i in range(100))
        )
        run_dyn = max(
            abs(math.sqrt(r.ax_g ** 2 + r.ay_g ** 2 + r.az_g ** 2) - 1.0)
            for r in (run.read(i * 4000) for i in range(100))
        )
        self.assertLess(rest_dyn, 0.1)
        self.assertGreater(run_dyn, 0.5)


class TestAcquisitionSimulator(unittest.TestCase):
    def test_pipeline_timestamps_buffer_and_stats(self) -> None:
        ecg = MockEcgSensor()
        accel = MockMpu6050Sensor()
        sim = AcquisitionSimulator(ecg, accel, sampling_rate_hz=250, buffer_capacity=5)
        sim.init()

        for i in range(8):
            sample = sim.acquire_sample(i * 4000)
            self.assertEqual(sample.sequence_id, i)
            self.assertTrue(sample.valid)

        self.assertEqual(sim.buffered_count, 5)
        self.assertEqual(sim.stats.dropped_samples, 3)

        # Non-monotonic timestamp + lead-off
        ecg.set_lead_off(True)
        bad = sim.acquire_sample(1000)
        self.assertFalse(bad.valid)
        self.assertEqual(sim.stats.non_monotonic_timestamps, 1)
        self.assertEqual(sim.stats.lead_off_samples, 1)
        self.assertEqual(sim.stats.invalid_samples, 1)

        oldest = sim.pop_sample()
        self.assertIsNotNone(oldest)
        assert oldest is not None
        self.assertEqual(oldest.sequence_id, 4)

    def test_generator_and_serialization(self) -> None:
        samples = generate_synchronized_samples(
            duration_sec=0.2, sampling_rate_hz=250, activity_mode=ActivityMode.WALKING
        )
        self.assertEqual(len(samples), 50)
        self.assertEqual(samples[1].timestamp_us - samples[0].timestamp_us, 4000)

        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "sample.csv"
            json_path = Path(tmp) / "sample.json"
            save_samples_csv(samples, csv_path)
            save_samples_json(samples, json_path)
            self.assertTrue(csv_path.exists() and csv_path.stat().st_size > 0)
            self.assertTrue(json_path.exists() and json_path.stat().st_size > 0)


if __name__ == "__main__":
    unittest.main()
