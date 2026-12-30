"""Inter-board binary telemetry packet protocol (v1, 70 bytes LE).

Exact wire-compatible Python counterpart to:
code/firmware/esp32/components/board_comm/include/packet_protocol.hpp
code/firmware/esp32/components/board_comm/src/packet_protocol.cpp
"""

from __future__ import annotations

from dataclasses import dataclass
import math
import struct

from mock_ecg_sensor import EcgReading
from mock_mpu6050 import AccelReading
from mock_spo2_sensor import Spo2Reading

PACKET_SYNC_WORD = 0x5AA5
PROTOCOL_VERSION = 1
_HEADER_BODY_STRUCT = struct.Struct("<HBBBBIQQfHQfffQff")
_FULL_FRAME_STRUCT = struct.Struct("<HBBBBIQQfHQfffQffH")
PACKET_FRAME_SIZE = _FULL_FRAME_STRUCT.size  # 70 bytes

FLAG_ECG_PRESENT = 1 << 0
FLAG_ECG_VALID = 1 << 1
FLAG_ECG_LEAD_OFF = 1 << 2
FLAG_ACCEL_PRESENT = 1 << 3
FLAG_ACCEL_VALID = 1 << 4
FLAG_SPO2_PRESENT = 1 << 5
FLAG_SPO2_VALID = 1 << 6
FLAG_IS_SIMULATED = 1 << 7

EXT_FLAG_PULSE_RATE_PRESENT = 1 << 0
EXT_FLAG_PULSE_RATE_VALID = 1 << 1


class PacketDecodeError(ValueError):
    """Raised when a serialized inter-board frame fails integrity checks."""


@dataclass
class TelemetryPacket:
    """Decoded inter-board packet supporting independent sensor timestamps."""

    sequence_id: int
    packet_timestamp_us: int
    version: int = PROTOCOL_VERSION
    is_simulated: bool = True
    ecg: EcgReading | None = None
    accel: AccelReading | None = None
    spo2: Spo2Reading | None = None


def compute_crc16_ccitt(data: bytes) -> int:
    """Compute CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)."""
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc


def encode_telemetry_packet(packet: TelemetryPacket) -> bytes:
    """Serialize a TelemetryPacket into a 70-byte little-endian frame."""
    if packet.version != PROTOCOL_VERSION:
        raise ValueError(f"Unsupported protocol version: {packet.version}")

    flags = 0
    ext_flags = 0

    ecg_ts = 0
    ecg_mv = 0.0
    ecg_adc = 0
    if packet.ecg is not None:
        flags |= FLAG_ECG_PRESENT
        if packet.ecg.valid:
            flags |= FLAG_ECG_VALID
        if packet.ecg.lead_off:
            flags |= FLAG_ECG_LEAD_OFF
        ecg_ts = int(packet.ecg.timestamp_us)
        ecg_mv = float(packet.ecg.ecg_mv)
        ecg_adc = int(packet.ecg.raw_adc) & 0xFFFF

    accel_ts = 0
    ax = ay = az = 0.0
    if packet.accel is not None:
        flags |= FLAG_ACCEL_PRESENT
        if packet.accel.valid:
            flags |= FLAG_ACCEL_VALID
        accel_ts = int(packet.accel.timestamp_us)
        ax = float(packet.accel.ax_g)
        ay = float(packet.accel.ay_g)
        az = float(packet.accel.az_g)

    spo2_ts = 0
    spo2_pct = 0.0
    pulse_bpm = 0.0
    if packet.spo2 is not None:
        flags |= FLAG_SPO2_PRESENT
        if packet.spo2.valid:
            flags |= FLAG_SPO2_VALID
        if packet.spo2.pulse_rate_valid or packet.spo2.pulse_rate_bpm > 0.0:
            ext_flags |= EXT_FLAG_PULSE_RATE_PRESENT
            if packet.spo2.pulse_rate_valid:
                ext_flags |= EXT_FLAG_PULSE_RATE_VALID
        spo2_ts = int(packet.spo2.timestamp_us)
        spo2_pct = float(packet.spo2.spo2_percent)
        pulse_bpm = float(packet.spo2.pulse_rate_bpm)

    if packet.is_simulated or (packet.spo2 is not None and packet.spo2.is_simulated):
        flags |= FLAG_IS_SIMULATED

    body = _HEADER_BODY_STRUCT.pack(
        PACKET_SYNC_WORD,
        packet.version,
        flags,
        ext_flags,
        0,
        int(packet.sequence_id) & 0xFFFFFFFF,
        int(packet.packet_timestamp_us),
        ecg_ts,
        ecg_mv,
        ecg_adc,
        accel_ts,
        ax,
        ay,
        az,
        spo2_ts,
        spo2_pct,
        pulse_bpm,
    )
    crc = compute_crc16_ccitt(body)
    return body + struct.pack("<H", crc)


def decode_telemetry_packet(frame: bytes) -> TelemetryPacket:
    """Deserialize and validate a 70-byte little-endian telemetry frame."""
    if len(frame) != PACKET_FRAME_SIZE:
        raise PacketDecodeError(f"Invalid frame length: {len(frame)} != {PACKET_FRAME_SIZE}")

    (
        sync,
        version,
        flags,
        ext_flags,
        reserved,
        seq_id,
        packet_ts,
        ecg_ts,
        ecg_mv,
        ecg_adc,
        accel_ts,
        ax,
        ay,
        az,
        spo2_ts,
        spo2_pct,
        pulse_bpm,
        received_crc,
    ) = _FULL_FRAME_STRUCT.unpack(frame)

    if sync != PACKET_SYNC_WORD:
        raise PacketDecodeError(f"Invalid sync header: 0x{sync:04X}")
    if version != PROTOCOL_VERSION:
        raise PacketDecodeError(f"Unsupported protocol version: {version}")
    if reserved != 0:
        raise PacketDecodeError(f"Non-zero reserved byte: {reserved}")

    expected_crc = compute_crc16_ccitt(frame[:-2])
    if expected_crc != received_crc:
        raise PacketDecodeError(
            f"CRC mismatch: expected 0x{expected_crc:04X}, got 0x{received_crc:04X}"
        )

    is_simulated = bool(flags & FLAG_IS_SIMULATED)

    ecg: EcgReading | None = None
    if flags & FLAG_ECG_PRESENT:
        if not math.isfinite(ecg_mv):
            raise PacketDecodeError("Non-finite ECG value in packet.")
        ecg = EcgReading(
            timestamp_us=ecg_ts,
            ecg_mv=ecg_mv,
            raw_adc=ecg_adc,
            lead_off=bool(flags & FLAG_ECG_LEAD_OFF),
            valid=bool(flags & FLAG_ECG_VALID),
        )

    accel: AccelReading | None = None
    if flags & FLAG_ACCEL_PRESENT:
        if not (math.isfinite(ax) and math.isfinite(ay) and math.isfinite(az)):
            raise PacketDecodeError("Non-finite accelerometer value in packet.")
        accel = AccelReading(
            timestamp_us=accel_ts,
            ax_g=ax,
            ay_g=ay,
            az_g=az,
            valid=bool(flags & FLAG_ACCEL_VALID),
        )

    spo2: Spo2Reading | None = None
    if flags & FLAG_SPO2_PRESENT:
        if not (math.isfinite(spo2_pct) and math.isfinite(pulse_bpm)):
            raise PacketDecodeError("Non-finite SpO2 value in packet.")
        pulse_valid = bool(
            (ext_flags & EXT_FLAG_PULSE_RATE_PRESENT)
            and (ext_flags & EXT_FLAG_PULSE_RATE_VALID)
        )
        spo2 = Spo2Reading(
            timestamp_us=spo2_ts,
            spo2_percent=spo2_pct,
            pulse_rate_bpm=pulse_bpm,
            pulse_rate_valid=pulse_valid,
            valid=bool(flags & FLAG_SPO2_VALID),
            is_simulated=is_simulated,
        )

    return TelemetryPacket(
        version=version,
        sequence_id=seq_id,
        packet_timestamp_us=packet_ts,
        is_simulated=is_simulated,
        ecg=ecg,
        accel=accel,
        spo2=spo2,
    )
