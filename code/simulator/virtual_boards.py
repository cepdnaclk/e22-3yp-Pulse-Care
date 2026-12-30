"""Virtual two-ESP32 architecture simulator (Board 1 -> Transport -> Board 2).

Mirrors:
  - code/firmware/esp32/components/acquisition_board/ (Board 1)
  - code/firmware/esp32/components/board_comm/        (protocol & transport)
  - code/firmware/esp32/components/processing_board/  (Board 2)

NOTE: All sensor data (AD8232, MPU6050, generic SpO2) and inter-board transport
are SIMULATED for hardware-free verification. LMS filtering and 1D CNN
inference are intentionally NOT implemented yet.
"""

from __future__ import annotations

import argparse
from collections import deque
from dataclasses import dataclass

from mock_ecg_sensor import EcgReading, EcgSimConfig, MockEcgSensor
from mock_mpu6050 import AccelReading, AccelSimConfig, ActivityMode, MockMpu6050Sensor
from mock_spo2_sensor import MockSpo2Sensor, Spo2Reading, Spo2SimConfig
from packet_protocol import (
    PACKET_FRAME_SIZE,
    PacketDecodeError,
    TelemetryPacket,
    decode_telemetry_packet,
    encode_telemetry_packet,
)
from transport import SimulatedTransport, SimulatedTransportConfig, Transport


@dataclass
class Board1Config:
    """Independent per-sensor sampling rates for Virtual ESP32 Board 1."""

    ecg_rate_hz: int = 250
    accel_rate_hz: int = 100
    spo2_rate_hz: int = 1
    is_simulated: bool = True


@dataclass
class Board1Stats:
    """Runtime statistics for Virtual ESP32 Board 1."""

    packets_created: int = 0
    packets_sent: int = 0
    ecg_samples: int = 0
    accel_samples: int = 0
    spo2_samples: int = 0


class VirtualAcquisitionBoard:
    """Virtual ESP32 Board 1: multi-rate acquisition + packetization + send."""

    def __init__(
        self,
        ecg_sensor: MockEcgSensor,
        accel_sensor: MockMpu6050Sensor,
        spo2_sensor: MockSpo2Sensor,
        transport: Transport,
        config: Board1Config | None = None,
    ) -> None:
        self.ecg_sensor = ecg_sensor
        self.accel_sensor = accel_sensor
        self.spo2_sensor = spo2_sensor
        self.transport = transport
        self.config = config if config is not None else Board1Config()
        self._stats = Board1Stats()
        self._ecg_interval_us = 4000
        self._accel_interval_us = 10000
        self._spo2_interval_us = 1_000_000
        self._next_ecg_ts_us = 0
        self._next_accel_ts_us = 0
        self._next_spo2_ts_us = 0
        self._next_seq_id = 0
        self._initialized = False

    @property
    def stats(self) -> Board1Stats:
        return Board1Stats(**self._stats.__dict__)

    def init(self) -> None:
        if (
            self.config.ecg_rate_hz <= 0
            or self.config.accel_rate_hz <= 0
            or self.config.spo2_rate_hz <= 0
        ):
            raise ValueError("All sensor sampling rates must be positive.")
        self.ecg_sensor.init()
        self.accel_sensor.init()
        self.spo2_sensor.init()
        self.transport.init()
        self._ecg_interval_us = 1_000_000 // self.config.ecg_rate_hz
        self._accel_interval_us = 1_000_000 // self.config.accel_rate_hz
        self._spo2_interval_us = 1_000_000 // self.config.spo2_rate_hz
        self.reset()
        self._initialized = True

    def reset(self) -> None:
        self.ecg_sensor.reset()
        self.accel_sensor.reset()
        self.spo2_sensor.reset()
        self.transport.reset()
        self._stats = Board1Stats()
        self._next_ecg_ts_us = 0
        self._next_accel_ts_us = 0
        self._next_spo2_ts_us = 0
        self._next_seq_id = 0

    def step(self, timestamp_us: int) -> TelemetryPacket | None:
        """Poll due sensors, build TelemetryPacket, encode, and transmit."""
        if not self._initialized:
            raise RuntimeError("VirtualAcquisitionBoard must be initialized first.")

        ecg_due = timestamp_us >= self._next_ecg_ts_us
        accel_due = timestamp_us >= self._next_accel_ts_us
        spo2_due = timestamp_us >= self._next_spo2_ts_us

        if not (ecg_due or accel_due or spo2_due):
            return None

        ecg: EcgReading | None = None
        accel: AccelReading | None = None
        spo2: Spo2Reading | None = None

        if ecg_due:
            ecg = self.ecg_sensor.read(timestamp_us)
            self._stats.ecg_samples += 1
            self._next_ecg_ts_us = timestamp_us + self._ecg_interval_us

        if accel_due:
            accel = self.accel_sensor.read(timestamp_us)
            self._stats.accel_samples += 1
            self._next_accel_ts_us = timestamp_us + self._accel_interval_us

        if spo2_due:
            spo2 = self.spo2_sensor.read(timestamp_us)
            self._stats.spo2_samples += 1
            self._next_spo2_ts_us = timestamp_us + self._spo2_interval_us

        packet = TelemetryPacket(
            sequence_id=self._next_seq_id,
            packet_timestamp_us=timestamp_us,
            is_simulated=self.config.is_simulated,
            ecg=ecg,
            accel=accel,
            spo2=spo2,
        )
        self._next_seq_id += 1
        self._stats.packets_created += 1

        frame = encode_telemetry_packet(packet)
        self.transport.send(frame)
        self._stats.packets_sent += 1
        return packet


@dataclass
class Board2Config:
    """Configuration for Virtual ESP32 Board 2 (reception & buffering)."""

    comm_timeout_us: int = 200_000
    ecg_buffer_capacity: int = 512
    accel_buffer_capacity: int = 256
    spo2_buffer_capacity: int = 64


@dataclass
class Board2Stats:
    """Communication & stream-integrity counters for Virtual ESP32 Board 2."""

    packets_received_total: int = 0
    packets_valid: int = 0
    packets_corrupted: int = 0
    packets_missing: int = 0
    packets_duplicate: int = 0
    packets_out_of_order: int = 0
    non_monotonic_packet_timestamps: int = 0
    invalid_ecg_samples: int = 0
    invalid_accel_samples: int = 0
    invalid_spo2_samples: int = 0
    lead_off_samples: int = 0
    ecg_stored: int = 0
    accel_stored: int = 0
    spo2_stored: int = 0
    ecg_dropped: int = 0
    accel_dropped: int = 0
    spo2_dropped: int = 0
    comm_interruptions: int = 0
    comm_link_ok: bool = True
    last_sequence_id: int | None = None
    last_packet_timestamp_us: int = 0


class VirtualProcessingBoard:
    """Virtual ESP32 Board 2: validate packets and reconstruct sensor streams."""

    def __init__(
        self,
        transport: Transport,
        config: Board2Config | None = None,
    ) -> None:
        self.transport = transport
        self.config = config if config is not None else Board2Config()
        self._stats = Board2Stats()
        self._ecg_buffer: deque[EcgReading] = deque()
        self._accel_buffer: deque[AccelReading] = deque()
        self._spo2_buffer: deque[Spo2Reading] = deque()
        self._seen_window_mask = 0
        self._highest_seq_id: int | None = None
        self._last_rx_local_time_us: int | None = None
        self._initialized = False

    @property
    def stats(self) -> Board2Stats:
        return Board2Stats(**self._stats.__dict__)

    @property
    def ecg_buffer(self) -> list[EcgReading]:
        return list(self._ecg_buffer)

    @property
    def accel_buffer(self) -> list[AccelReading]:
        return list(self._accel_buffer)

    @property
    def spo2_buffer(self) -> list[Spo2Reading]:
        return list(self._spo2_buffer)

    def init(self) -> None:
        if self.config.comm_timeout_us <= 0:
            raise ValueError("comm_timeout_us must be positive.")
        self.reset()
        self._initialized = True

    def reset(self) -> None:
        self._stats = Board2Stats()
        self._ecg_buffer.clear()
        self._accel_buffer.clear()
        self._spo2_buffer.clear()
        self._seen_window_mask = 0
        self._highest_seq_id = None
        self._last_rx_local_time_us = None

    def _evaluate_sequence(self, seq_id: int) -> str:
        if self._highest_seq_id is None:
            self._highest_seq_id = seq_id
            self._seen_window_mask = 1
            return "ACCEPT_NEW"

        if seq_id == self._highest_seq_id:
            self._stats.packets_duplicate += 1
            return "DROP_DUPLICATE"

        if seq_id > self._highest_seq_id:
            gap = seq_id - self._highest_seq_id
            if gap > 1:
                self._stats.packets_missing += gap - 1
            if gap >= 64:
                self._seen_window_mask = 1
            else:
                self._seen_window_mask = ((self._seen_window_mask << gap) & ((1 << 64) - 1)) | 1
            self._highest_seq_id = seq_id
            return "ACCEPT_NEW"

        diff = self._highest_seq_id - seq_id
        if diff < 64:
            bit = 1 << diff
            if self._seen_window_mask & bit:
                self._stats.packets_duplicate += 1
                return "DROP_DUPLICATE"
            self._seen_window_mask |= bit
            self._stats.packets_out_of_order += 1
            if self._stats.packets_missing > 0:
                self._stats.packets_missing -= 1
            return "ACCEPT_OUT_OF_ORDER"

        self._stats.packets_out_of_order += 1
        return "ACCEPT_OUT_OF_ORDER"

    def _push_bounded(self, buf: deque, item: object, capacity: int, counter_attr: str) -> None:
        if len(buf) >= capacity:
            buf.popleft()
            setattr(self._stats, counter_attr, getattr(self._stats, counter_attr) + 1)
        buf.append(item)

    def ingest_frame(self, frame: bytes, now_us: int) -> TelemetryPacket | None:
        """Validate and ingest a single raw frame."""
        if not self._initialized:
            raise RuntimeError("VirtualProcessingBoard must be initialized first.")

        self._stats.packets_received_total += 1
        try:
            packet = decode_telemetry_packet(frame)
        except PacketDecodeError:
            self._stats.packets_corrupted += 1
            return None

        if (
            self._last_rx_local_time_us is not None
            and (now_us - self._last_rx_local_time_us) > self.config.comm_timeout_us
            and self._stats.comm_link_ok
        ):
            self._stats.comm_interruptions += 1
        self._last_rx_local_time_us = now_us
        self._stats.comm_link_ok = True

        outcome = self._evaluate_sequence(packet.sequence_id)
        if outcome == "DROP_DUPLICATE":
            return None

        if (
            self._stats.last_sequence_id is not None
            and outcome == "ACCEPT_NEW"
            and packet.packet_timestamp_us <= self._stats.last_packet_timestamp_us
        ):
            self._stats.non_monotonic_packet_timestamps += 1

        self._stats.packets_valid += 1
        self._stats.last_sequence_id = packet.sequence_id
        if (
            outcome == "ACCEPT_NEW"
            or packet.packet_timestamp_us > self._stats.last_packet_timestamp_us
        ):
            self._stats.last_packet_timestamp_us = packet.packet_timestamp_us

        if packet.ecg is not None:
            ecg = packet.ecg
            if ecg.lead_off:
                self._stats.lead_off_samples += 1
                ecg = EcgReading(ecg.timestamp_us, ecg.ecg_mv, ecg.raw_adc, True, False)
            if not ecg.valid:
                self._stats.invalid_ecg_samples += 1
            self._push_bounded(
                self._ecg_buffer, ecg, self.config.ecg_buffer_capacity, "ecg_dropped"
            )
            self._stats.ecg_stored += 1

        if packet.accel is not None:
            accel = packet.accel
            if not accel.valid:
                self._stats.invalid_accel_samples += 1
            self._push_bounded(
                self._accel_buffer, accel, self.config.accel_buffer_capacity, "accel_dropped"
            )
            self._stats.accel_stored += 1

        if packet.spo2 is not None:
            spo2 = packet.spo2
            valid = spo2.valid and (0.0 <= spo2.spo2_percent <= 100.0)
            pr_valid = spo2.pulse_rate_valid and (20.0 <= spo2.pulse_rate_bpm <= 300.0)
            spo2 = Spo2Reading(
                timestamp_us=spo2.timestamp_us,
                spo2_percent=spo2.spo2_percent,
                pulse_rate_bpm=spo2.pulse_rate_bpm,
                pulse_rate_valid=pr_valid,
                valid=valid,
                is_simulated=spo2.is_simulated,
            )
            if not spo2.valid:
                self._stats.invalid_spo2_samples += 1
            self._push_bounded(
                self._spo2_buffer, spo2, self.config.spo2_buffer_capacity, "spo2_dropped"
            )
            self._stats.spo2_stored += 1

        return packet

    def check_comm_timeout(self, now_us: int) -> None:
        if self._last_rx_local_time_us is None:
            return
        if (now_us - self._last_rx_local_time_us) > self.config.comm_timeout_us:
            if self._stats.comm_link_ok:
                self._stats.comm_interruptions += 1
                self._stats.comm_link_ok = False

    def poll(self, now_us: int) -> int:
        """Receive and process all ready frames from the transport."""
        processed = 0
        while True:
            frame = self.transport.receive()
            if frame is None:
                break
            self.ingest_frame(frame, now_us)
            processed += 1
        self.check_comm_timeout(now_us)
        return processed

    def find_nearest_accel(self, target_timestamp_us: int) -> AccelReading | None:
        """Return valid buffered accelerometer sample nearest to target timestamp."""
        valid_samples = [a for a in self._accel_buffer if a.valid]
        if not valid_samples:
            return None
        return min(valid_samples, key=lambda a: abs(a.timestamp_us - target_timestamp_us))


@dataclass
class TwoBoardSimulationResult:
    """Summary returned by run_two_board_simulation()."""

    board1_stats: Board1Stats
    board2_stats: Board2Stats
    ecg_samples: list[EcgReading]
    accel_samples: list[AccelReading]
    spo2_samples: list[Spo2Reading]


def run_two_board_simulation(
    duration_ms: int = 1000,
    activity_mode: ActivityMode = ActivityMode.REST,
    loss_rate: float = 0.0,
    duplicate_rate: float = 0.0,
    corruption_rate: float = 0.0,
    delay_ticks: int = 0,
    board1_config: Board1Config | None = None,
    board2_config: Board2Config | None = None,
) -> TwoBoardSimulationResult:
    """Run an end-to-end hardware-free two-ESP32 simulation."""
    ecg = MockEcgSensor(EcgSimConfig())
    accel = MockMpu6050Sensor(AccelSimConfig(activity_mode=activity_mode))
    spo2 = MockSpo2Sensor(Spo2SimConfig())
    transport = SimulatedTransport(
        SimulatedTransportConfig(
            packet_loss_rate=loss_rate,
            duplicate_rate=duplicate_rate,
            corruption_rate=corruption_rate,
            delay_ticks=delay_ticks,
        )
    )
    b1 = VirtualAcquisitionBoard(ecg, accel, spo2, transport, board1_config)
    b2 = VirtualProcessingBoard(transport, board2_config)
    b1.init()
    b2.init()

    for t_ms in range(duration_ms + 1):
        now_us = t_ms * 1000
        b1.step(now_us)
        transport.tick()
        b2.poll(now_us)

    return TwoBoardSimulationResult(
        board1_stats=b1.stats,
        board2_stats=b2.stats,
        ecg_samples=b2.ecg_buffer,
        accel_samples=b2.accel_buffer,
        spo2_samples=b2.spo2_buffer,
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Pulse Care hardware-free two-ESP32 architecture simulator."
    )
    parser.add_argument("--duration-ms", type=int, default=1000, help="Simulation length in ms")
    parser.add_argument(
        "--activity",
        choices=[m.value for m in ActivityMode],
        default=ActivityMode.REST.value,
        help="Simulated accelerometer activity mode",
    )
    parser.add_argument("--loss-rate", type=float, default=0.0, help="Simulated packet loss [0..1]")
    parser.add_argument("--dup-rate", type=float, default=0.0, help="Simulated duplicate rate [0..1]")
    parser.add_argument("--corrupt-rate", type=float, default=0.0, help="Simulated corruption rate [0..1]")
    parser.add_argument("--delay-ticks", type=int, default=0, help="Simulated transport delay in ms ticks")
    args = parser.parse_args()

    res = run_two_board_simulation(
        duration_ms=args.duration_ms,
        activity_mode=ActivityMode(args.activity),
        loss_rate=args.loss_rate,
        duplicate_rate=args.dup_rate,
        corruption_rate=args.corrupt_rate,
        delay_ticks=args.delay_ticks,
    )
    b1 = res.board1_stats
    b2 = res.board2_stats
    print(
        f"Two-ESP32 Simulation Complete ({args.duration_ms} ms, frame={PACKET_FRAME_SIZE} B, ALL DATA SIMULATED)\n"
        f"  Board 1 (Acquisition): packets_sent={b1.packets_sent} "
        f"ecg={b1.ecg_samples} accel={b1.accel_samples} spo2={b1.spo2_samples}\n"
        f"  Board 2 (Processing):  valid={b2.packets_valid} corrupt={b2.packets_corrupted} "
        f"missing={b2.packets_missing} dup={b2.packets_duplicate} ooo={b2.packets_out_of_order} "
        f"interruptions={b2.comm_interruptions} link_ok={int(b2.comm_link_ok)}\n"
        f"  Board 2 Buffers:       ecg={len(res.ecg_samples)} accel={len(res.accel_samples)} "
        f"spo2={len(res.spo2_samples)}"
    )
    if res.spo2_samples:
        last_spo2 = res.spo2_samples[-1]
        print(
            f"  Latest SpO2 (SIMULATED): {last_spo2.spo2_percent:.2f}% "
            f"PR={last_spo2.pulse_rate_bpm:.1f} bpm t={last_spo2.timestamp_us} us "
            f"is_simulated={int(last_spo2.is_simulated)}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
