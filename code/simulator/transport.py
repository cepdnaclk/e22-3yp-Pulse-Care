"""Abstract inter-board transport interface and fault-injecting simulator.

Mirrors code/firmware/esp32/components/board_comm/include/transport.hpp so
future UART or ESP-NOW implementations plug in cleanly.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections import deque
from dataclasses import dataclass


class Transport(ABC):
    """Abstract frame-based transport between Board 1 and Board 2."""

    @abstractmethod
    def init(self) -> None:
        """Initialize transport state."""

    @abstractmethod
    def send(self, frame: bytes) -> None:
        """Transmit one serialized frame."""

    @abstractmethod
    def receive(self) -> bytes | None:
        """Receive next ready frame, or None if no frame is available."""

    @abstractmethod
    def reset(self) -> None:
        """Clear queued frames and reset counters."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable transport name."""

    @property
    @abstractmethod
    def is_simulated(self) -> bool:
        """True if this transport is an in-memory simulation."""


@dataclass
class SimulatedTransportConfig:
    """Configurable delay and fault-injection parameters for link simulation."""

    packet_loss_rate: float = 0.0
    duplicate_rate: float = 0.0
    corruption_rate: float = 0.0
    delay_ticks: int = 0
    queue_capacity: int = 64
    seed: int = 303


@dataclass
class SimulatedTransportStats:
    """Link-level counters observed on the simulated transport."""

    tx_frames: int = 0
    rx_frames: int = 0
    dropped_frames: int = 0
    duplicated_frames: int = 0
    corrupted_frames: int = 0
    queue_overflows: int = 0


class SimulatedTransport(Transport):
    """In-memory frame transport with deterministic fault injection."""

    def __init__(self, config: SimulatedTransportConfig | None = None) -> None:
        self.config = config if config is not None else SimulatedTransportConfig()
        self._queue: deque[tuple[int, bytes]] = deque()
        self._stats = SimulatedTransportStats()
        self._current_tick = 0
        self._rng_state = (self.config.seed & 0xFFFFFFFF) or 1
        self._drop_next = False
        self._duplicate_next = False
        self._corrupt_next_idx: int | None = None
        self._hold_next = False
        self._held_frame: tuple[int, bytes] | None = None
        self._initialized = False

    @property
    def name(self) -> str:
        return "SimulatedTransport (in-memory)"

    @property
    def is_simulated(self) -> bool:
        return True

    @property
    def pending_count(self) -> int:
        return len(self._queue)

    @property
    def stats(self) -> SimulatedTransportStats:
        return SimulatedTransportStats(**self._stats.__dict__)

    def init(self) -> None:
        for field_name in ("packet_loss_rate", "duplicate_rate", "corruption_rate"):
            val = getattr(self.config, field_name)
            if not (0.0 <= val <= 1.0):
                raise ValueError(f"{field_name} must be in [0.0, 1.0].")
        if self.config.queue_capacity <= 0:
            raise ValueError("queue_capacity must be positive.")
        if self.config.delay_ticks < 0:
            raise ValueError("delay_ticks must be non-negative.")
        self.reset()
        self._initialized = True

    def reset(self) -> None:
        self._queue.clear()
        self._stats = SimulatedTransportStats()
        self._current_tick = 0
        self._rng_state = (self.config.seed & 0xFFFFFFFF) or 1
        self._drop_next = False
        self._duplicate_next = False
        self._corrupt_next_idx = None
        self._hold_next = False
        self._held_frame = None

    def tick(self) -> None:
        """Advance simulated transport clock by one tick."""
        self._current_tick += 1

    def drop_next(self) -> None:
        """Deterministically drop the next transmitted frame."""
        self._drop_next = True

    def duplicate_next(self) -> None:
        """Deterministically duplicate the next transmitted frame."""
        self._duplicate_next = True

    def corrupt_next(self, byte_index: int = 26) -> None:
        """Deterministically flip one byte in the next transmitted frame."""
        self._corrupt_next_idx = byte_index

    def hold_next_for_reorder(self) -> None:
        """Delay the next frame behind the following one to force out-of-order."""
        self._hold_next = True

    def flush_held(self) -> None:
        """Release any held frame immediately."""
        if self._held_frame is not None:
            _, frame = self._held_frame
            self._held_frame = None
            self._enqueue(self._current_tick, frame)

    def _next_unit_float(self) -> float:
        self._rng_state = ((1664525 * self._rng_state) + 1013904223) & 0xFFFFFFFF
        return (self._rng_state >> 8) / 16777216.0

    def _enqueue(self, ready_tick: int, frame: bytes) -> bool:
        if len(self._queue) >= self.config.queue_capacity:
            self._stats.queue_overflows += 1
            return False
        self._queue.append((ready_tick, frame))
        return True

    def send(self, frame: bytes) -> None:
        if not self._initialized:
            raise RuntimeError("SimulatedTransport must be initialized before send().")
        if not frame:
            raise ValueError("Frame must not be empty.")

        self._stats.tx_frames += 1

        if self._drop_next:
            self._drop_next = False
            self._stats.dropped_frames += 1
            return
        if self.config.packet_loss_rate > 0.0 and (
            self._next_unit_float() < self.config.packet_loss_rate
        ):
            self._stats.dropped_frames += 1
            return

        payload = bytearray(frame)
        corrupt_idx = self._corrupt_next_idx
        self._corrupt_next_idx = None
        if corrupt_idx is None and self.config.corruption_rate > 0.0 and (
            self._next_unit_float() < self.config.corruption_rate
        ):
            corrupt_idx = len(payload) // 2

        if corrupt_idx is not None and 0 <= corrupt_idx < len(payload):
            payload[corrupt_idx] ^= 0xFF
            self._stats.corrupted_frames += 1

        out_bytes = bytes(payload)
        ready_tick = self._current_tick + self.config.delay_ticks

        if self._hold_next and self._held_frame is None:
            self._hold_next = False
            self._held_frame = (ready_tick, out_bytes)
            return

        self._enqueue(ready_tick, out_bytes)

        if self._held_frame is not None:
            _, held = self._held_frame
            self._held_frame = None
            self._enqueue(ready_tick, held)

        should_dup = self._duplicate_next
        self._duplicate_next = False
        if not should_dup and self.config.duplicate_rate > 0.0 and (
            self._next_unit_float() < self.config.duplicate_rate
        ):
            should_dup = True
        if should_dup and self._enqueue(ready_tick, out_bytes):
            self._stats.duplicated_frames += 1

    def receive(self) -> bytes | None:
        if not self._initialized:
            raise RuntimeError("SimulatedTransport must be initialized before receive().")
        if not self._queue:
            return None
        ready_tick, frame = self._queue[0]
        if ready_tick > self._current_tick:
            return None
        self._queue.popleft()
        self._stats.rx_frames += 1
        return frame
