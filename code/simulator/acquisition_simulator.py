"""Python synchronized acquisition pipeline simulator.

Mirrors code/firmware/esp32/components/data_acquisition/ so host-side Python
and embedded C++ behavior stay consistent.
"""

from __future__ import annotations

import argparse
from collections import deque
from dataclasses import dataclass

from mock_ecg_sensor import EcgSimConfig, MockEcgSensor
from mock_mpu6050 import AccelSimConfig, ActivityMode, MockMpu6050Sensor
from sensor_data_generator import SensorSample


@dataclass
class AcquisitionStats:
    """Counters tracking acquisition health and timing integrity."""

    total_samples: int = 0
    valid_samples: int = 0
    invalid_samples: int = 0
    lead_off_samples: int = 0
    dropped_samples: int = 0
    non_monotonic_timestamps: int = 0
    last_timestamp_us: int = 0


class AcquisitionSimulator:
    """Simulates synchronized ECG + accelerometer sampling with ring buffer."""

    def __init__(
        self,
        ecg_sensor: MockEcgSensor,
        accel_sensor: MockMpu6050Sensor,
        sampling_rate_hz: int = 250,
        buffer_capacity: int = 512,
    ) -> None:
        if sampling_rate_hz <= 0:
            raise ValueError("sampling_rate_hz must be positive.")
        if buffer_capacity <= 0:
            raise ValueError("buffer_capacity must be positive.")

        self.ecg_sensor = ecg_sensor
        self.accel_sensor = accel_sensor
        self.sampling_rate_hz = sampling_rate_hz
        self.buffer_capacity = buffer_capacity
        self._buffer: deque[SensorSample] = deque()
        self._stats = AcquisitionStats()
        self._next_sequence_id = 0
        self._initialized = False
        self._has_last_timestamp = False

    @property
    def sample_interval_us(self) -> int:
        """Nominal sampling period in microseconds."""
        return 1_000_000 // self.sampling_rate_hz

    @property
    def buffered_count(self) -> int:
        """Current number of unread samples in the buffer."""
        return len(self._buffer)

    @property
    def stats(self) -> AcquisitionStats:
        """Return a snapshot of current acquisition counters."""
        return AcquisitionStats(**self._stats.__dict__)

    def init(self) -> None:
        """Initialize both sensors and reset buffer/statistics."""
        self.ecg_sensor.init()
        self.accel_sensor.init()
        self._buffer.clear()
        self._stats = AcquisitionStats()
        self._next_sequence_id = 0
        self._has_last_timestamp = False
        self._initialized = True

    def reset(self) -> None:
        """Reset sensors, buffer, and statistics without changing configuration."""
        self.ecg_sensor.reset()
        self.accel_sensor.reset()
        self._buffer.clear()
        self._stats = AcquisitionStats()
        self._next_sequence_id = 0
        self._has_last_timestamp = False

    def acquire_sample(self, timestamp_us: int) -> SensorSample:
        """Read one synchronized ECG + accelerometer sample and enqueue it."""
        if not self._initialized:
            raise RuntimeError("AcquisitionSimulator must be initialized first.")

        if self._has_last_timestamp and timestamp_us <= self._stats.last_timestamp_us:
            self._stats.non_monotonic_timestamps += 1

        ecg = self.ecg_sensor.read(timestamp_us)
        accel = self.accel_sensor.read(timestamp_us)

        sample = SensorSample(
            sequence_id=self._next_sequence_id,
            timestamp_us=timestamp_us,
            ecg_mv=ecg.ecg_mv,
            ecg_raw_adc=ecg.raw_adc,
            lead_off=ecg.lead_off,
            accel_x_g=accel.ax_g,
            accel_y_g=accel.ay_g,
            accel_z_g=accel.az_g,
            valid=ecg.valid and accel.valid and not ecg.lead_off,
        )
        self._next_sequence_id += 1

        self._stats.total_samples += 1
        if sample.lead_off:
            self._stats.lead_off_samples += 1
        if sample.valid:
            self._stats.valid_samples += 1
        else:
            self._stats.invalid_samples += 1
        self._stats.last_timestamp_us = timestamp_us
        self._has_last_timestamp = True

        if len(self._buffer) >= self.buffer_capacity:
            self._buffer.popleft()
            self._stats.dropped_samples += 1
        self._buffer.append(sample)
        return sample

    def pop_sample(self) -> SensorSample | None:
        """Pop the oldest buffered sample, or None if buffer is empty."""
        if not self._buffer:
            return None
        return self._buffer.popleft()


def main() -> int:
    """Run a short CLI demonstration of the simulated acquisition pipeline."""
    parser = argparse.ArgumentParser(
        description="Pulse Care Stage 1 synchronized sensor acquisition simulator."
    )
    parser.add_argument("--duration", type=float, default=1.0, help="Duration in seconds")
    parser.add_argument("--fs", type=int, default=250, help="Sampling rate in Hz")
    parser.add_argument(
        "--activity",
        choices=[m.value for m in ActivityMode],
        default=ActivityMode.REST.value,
        help="Simulated accelerometer activity mode",
    )
    args = parser.parse_args()

    ecg = MockEcgSensor(EcgSimConfig())
    accel = MockMpu6050Sensor(AccelSimConfig(activity_mode=ActivityMode(args.activity)))
    sim = AcquisitionSimulator(ecg, accel, sampling_rate_hz=args.fs)
    sim.init()

    total = int(round(args.duration * args.fs))
    interval_us = sim.sample_interval_us
    for i in range(total):
        sample = sim.acquire_sample(i * interval_us)
        if i % max(1, args.fs // 5) == 0:
            print(
                f"seq={sample.sequence_id:4d} t={sample.timestamp_us:7d} us "
                f"ecg={sample.ecg_mv:+.3f} mV adc={sample.ecg_raw_adc:4d} "
                f"accel=({sample.accel_x_g:+.3f}, {sample.accel_y_g:+.3f}, {sample.accel_z_g:+.3f}) g "
                f"valid={int(sample.valid)}"
            )

    s = sim.stats
    print(
        f"Done: total={s.total_samples} valid={s.valid_samples} "
        f"invalid={s.invalid_samples} dropped={s.dropped_samples}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
