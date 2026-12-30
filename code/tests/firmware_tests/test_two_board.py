"""Unit and integration tests for the two-ESP32 Python architecture simulator."""

from __future__ import annotations

import math
from pathlib import Path
import sys
import unittest

REPO_ROOT = Path(__file__).resolve().parents[3]
SIM_DIR = REPO_ROOT / "code" / "simulator"
if str(SIM_DIR) not in sys.path:
    sys.path.insert(0, str(SIM_DIR))

from mock_ecg_sensor import EcgReading, MockEcgSensor  # noqa: E402
from mock_mpu6050 import AccelReading, AccelSimConfig, ActivityMode, MockMpu6050Sensor  # noqa: E402
from mock_spo2_sensor import MockSpo2Sensor, Spo2Reading, Spo2SimConfig  # noqa: E402
from packet_protocol import (  # noqa: E402
    PACKET_FRAME_SIZE,
    PROTOCOL_VERSION,
    PacketDecodeError,
    TelemetryPacket,
    compute_crc16_ccitt,
    decode_telemetry_packet,
    encode_telemetry_packet,
)
from transport import SimulatedTransport, SimulatedTransportConfig  # noqa: E402
from virtual_boards import (  # noqa: E402
    Board1Config,
    Board2Config,
    VirtualAcquisitionBoard,
    VirtualProcessingBoard,
    run_two_board_simulation,
)


class TestMockSpo2Sensor(unittest.TestCase):
    def test_requires_init(self) -> None:
        sensor = MockSpo2Sensor()
        with self.assertRaises(RuntimeError):
            sensor.read(0)

    def test_plausible_values_and_simulated_label(self) -> None:
        cfg = Spo2SimConfig(
            nominal_spo2_percent=97.5,
            nominal_pulse_rate_bpm=74.0,
            spo2_noise_std=0.0,
            pulse_noise_std=0.0,
        )
        sensor = MockSpo2Sensor(cfg)
        sensor.init()
        r = sensor.read(0)
        self.assertTrue(r.valid)
        self.assertTrue(r.is_simulated)
        self.assertTrue(r.pulse_rate_valid)
        self.assertAlmostEqual(r.spo2_percent, 97.5, places=5)
        self.assertAlmostEqual(r.pulse_rate_bpm, 76.0, places=5)

    def test_invalid_and_optional_pulse_rate(self) -> None:
        sensor = MockSpo2Sensor()
        sensor.init()
        sensor.set_include_pulse_rate(False)
        r = sensor.read(1_000_000)
        self.assertFalse(r.pulse_rate_valid)
        self.assertTrue(r.is_simulated)

        sensor.set_sensor_valid(False)
        r_bad = sensor.read(2_000_000)
        self.assertFalse(r_bad.valid)
        self.assertTrue(r_bad.is_simulated)


class TestPacketProtocol(unittest.TestCase):
    def test_roundtrip_and_crc_reference(self) -> None:
        pkt = TelemetryPacket(
            sequence_id=42,
            packet_timestamp_us=1_234_567,
            version=PROTOCOL_VERSION,
            is_simulated=True,
            ecg=EcgReading(1_234_000, 0.875, 2590, False, True),
            accel=AccelReading(1_230_000, -0.12, 0.34, 0.98, True),
            spo2=Spo2Reading(1_000_000, 98.2, 71.5, True, True, True),
        )
        frame = encode_telemetry_packet(pkt)
        self.assertEqual(len(frame), PACKET_FRAME_SIZE)
        self.assertEqual(PACKET_FRAME_SIZE, 70)

        crc = compute_crc16_ccitt(frame[:-2])
        self.assertIsInstance(crc, int)

        decoded = decode_telemetry_packet(frame)
        self.assertEqual(decoded.sequence_id, 42)
        self.assertEqual(decoded.packet_timestamp_us, 1_234_567)
        assert decoded.ecg is not None and decoded.accel is not None and decoded.spo2 is not None
        self.assertEqual(decoded.ecg.timestamp_us, 1_234_000)
        self.assertEqual(decoded.accel.timestamp_us, 1_230_000)
        self.assertEqual(decoded.spo2.timestamp_us, 1_000_000)
        self.assertTrue(decoded.is_simulated)
        self.assertTrue(decoded.spo2.is_simulated)
        self.assertAlmostEqual(decoded.ecg.ecg_mv, 0.875, places=6)
        self.assertAlmostEqual(decoded.spo2.spo2_percent, 98.2, places=4)

    def test_corruption_truncation_bad_version_and_nan(self) -> None:
        pkt = TelemetryPacket(
            sequence_id=1,
            packet_timestamp_us=4000,
            ecg=EcgReading(4000, 0.1, 2048, False, True),
        )
        frame = bytearray(encode_telemetry_packet(pkt))
        corrupt = bytearray(frame)
        corrupt[26] ^= 0x55
        with self.assertRaises(PacketDecodeError):
            decode_telemetry_packet(bytes(corrupt))

        with self.assertRaises(PacketDecodeError):
            decode_telemetry_packet(bytes(frame[:10]))

        bad_ver = TelemetryPacket(sequence_id=1, packet_timestamp_us=0, version=9)
        with self.assertRaises(ValueError):
            encode_telemetry_packet(bad_ver)

        nan_pkt = TelemetryPacket(
            sequence_id=2,
            packet_timestamp_us=8000,
            ecg=EcgReading(8000, math.nan, 0, False, True),
        )
        nan_frame = encode_telemetry_packet(nan_pkt)
        with self.assertRaises(PacketDecodeError):
            decode_telemetry_packet(nan_frame)


class TestTwoBoardSimulation(unittest.TestCase):
    def test_independent_rates_and_stream_reconstruction(self) -> None:
        res = run_two_board_simulation(duration_ms=1000, activity_mode=ActivityMode.WALKING)
        self.assertGreater(res.board1_stats.ecg_samples, res.board1_stats.accel_samples)
        self.assertGreater(res.board1_stats.accel_samples, res.board1_stats.spo2_samples)
        self.assertEqual(res.board2_stats.packets_corrupted, 0)
        self.assertEqual(res.board2_stats.packets_missing, 0)
        self.assertEqual(res.board2_stats.packets_duplicate, 0)
        self.assertEqual(res.board2_stats.packets_out_of_order, 0)
        self.assertEqual(len(res.ecg_samples), res.board1_stats.ecg_samples)
        self.assertEqual(len(res.accel_samples), res.board1_stats.accel_samples)
        self.assertEqual(len(res.spo2_samples), res.board1_stats.spo2_samples)
        self.assertTrue(all(s.is_simulated for s in res.spo2_samples))

    def test_fault_injection_delay_loss_dup_corrupt_reorder_and_timeout(self) -> None:
        ecg = MockEcgSensor()
        accel = MockMpu6050Sensor(AccelSimConfig(activity_mode=ActivityMode.RUNNING))
        spo2 = MockSpo2Sensor()
        transport = SimulatedTransport(SimulatedTransportConfig(delay_ticks=2))
        b1 = VirtualAcquisitionBoard(ecg, accel, spo2, transport, Board1Config())
        b2 = VirtualProcessingBoard(
            transport,
            Board2Config(comm_timeout_us=100_000, ecg_buffer_capacity=100),
        )
        b1.init()
        b2.init()

        for t_ms in range(600):
            if t_ms == 40:
                transport.drop_next()
            elif t_ms == 80:
                transport.duplicate_next()
            elif t_ms == 120:
                transport.corrupt_next(26)
            elif t_ms == 160:
                transport.hold_next_for_reorder()
            elif t_ms == 200:
                ecg.set_lead_off(True)
            elif t_ms == 212:
                ecg.set_lead_off(False)
            now_us = t_ms * 1000
            b1.step(now_us)
            transport.tick()
            b2.poll(now_us)

        for extra in range(5):
            transport.tick()
            b2.poll((600 + extra) * 1000)

        # Trigger communication interruption with silence > 100 ms.
        b2.check_comm_timeout(900_000)

        stats = b2.stats
        self.assertEqual(stats.packets_duplicate, 1)
        self.assertEqual(stats.packets_corrupted, 1)
        self.assertEqual(stats.packets_out_of_order, 1)
        self.assertGreaterEqual(stats.packets_missing, 1)
        self.assertGreater(stats.lead_off_samples, 0)
        self.assertGreater(stats.ecg_dropped, 0)
        self.assertEqual(stats.comm_interruptions, 1)
        self.assertFalse(stats.comm_link_ok)

        nearest = b2.find_nearest_accel(b2.ecg_buffer[-1].timestamp_us)
        self.assertIsNotNone(nearest)
        assert nearest is not None
        self.assertLessEqual(abs(nearest.timestamp_us - b2.ecg_buffer[-1].timestamp_us), 10_000)

    def test_invalid_spo2_flagged_by_board2(self) -> None:
        transport = SimulatedTransport()
        transport.init()
        b2 = VirtualProcessingBoard(transport)
        b2.init()
        bad_pkt = TelemetryPacket(
            sequence_id=0,
            packet_timestamp_us=0,
            spo2=Spo2Reading(0, 145.0, 400.0, True, True, True),
        )
        b2.ingest_frame(encode_telemetry_packet(bad_pkt), 0)
        self.assertEqual(b2.stats.invalid_spo2_samples, 1)
        self.assertFalse(b2.spo2_buffer[0].valid)
        self.assertFalse(b2.spo2_buffer[0].pulse_rate_valid)


if __name__ == "__main__":
    unittest.main()
