"""Passive Tesla telemetry prototype. No CAN transmit operations, no vehicle commands.

Community DBC candidate mapping; not yet verified on US Highland. Every output
is diagnostic-only (audio_allowed=False), even if the values are fresh.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
import json
import math
import os
import socket
import struct
import time
from typing import Iterable

GEARS = {1: "P", 2: "R", 3: "N", 4: "D"}
STATUS, SPEED = 0x118, 0x257
FRONT_AXLE, REAR_AXLE, TAXI = 0x186, 0x108, 0x105
CAPTURE_IDS = frozenset((STATUS, SPEED, FRONT_AXLE, REAR_AXLE, TAXI))
SCHEMA = "ev-engine-sound.telemetry.v1"
MAX_AGE_S = 0.15


@dataclass(frozen=True)
class Frame:
    timestamp_s: float  # monotonic receipt/replay clock
    can_id: int
    data: bytes


@dataclass(frozen=True)
class Snapshot:
    schema: str
    source: str
    timestamp_s: float
    accelerator: float | None
    brake: bool | None
    selector: str | None
    speed_mps: float | None
    fresh: bool
    audio_allowed: bool
    reason: str


class TeslaTelemetry:
    def __init__(self, source: str = "tesla_candidate", max_age_s: float = MAX_AGE_S):
        if not math.isfinite(max_age_s) or not 0 < max_age_s <= MAX_AGE_S:
            raise ValueError("max_age_s must be positive and at most 150 ms")
        self.source = source
        self.max_age_s = max_age_s
        self.status = None
        self.speed = None
        self.last_timestamp = -math.inf

    def disconnect(self):
        self.status = self.speed = None
        self.last_timestamp = -math.inf

    def ingest(self, frame: Frame):
        if frame.can_id not in (STATUS, SPEED):
            return
        t = frame.timestamp_s
        if not math.isfinite(t) or t < self.last_timestamp:
            self.disconnect()
            return
        self.last_timestamp = t
        if len(frame.data) != 8:
            if frame.can_id == STATUS:
                self.status = None
            else:
                self.speed = None
            return
        raw = int.from_bytes(frame.data, "little")
        if frame.can_id == STATUS:
            pedal = (raw >> 32) & 255
            brake = (raw >> 19) & 3
            gear = GEARS.get((raw >> 21) & 7)
            self.status = (t, pedal / 250, bool(brake), gear) if pedal <= 250 and brake in (0, 1) and gear else None
        else:
            speed = (raw >> 12) & 4095
            kph = speed * 0.08 - 40
            self.speed = (t, kph / 3.6) if speed != 4095 and -40 <= kph <= 285 else None

    def snapshot(self, now: float) -> Snapshot:
        def fresh(value):
            return value is not None and 0 <= now - value[0] <= self.max_age_s

        status = self.status if fresh(self.status) else None
        speed = self.speed if fresh(self.speed) else None
        both = status is not None and speed is not None
        return Snapshot(
            SCHEMA, self.source, now,
            status[1] if status else None,
            status[2] if status else None,
            status[3] if status else None,
            speed[1] if speed else None,
            both, False, "unverified_mapping" if both else "missing_invalid_or_stale"
        )


def replay(frames: Iterable[Frame], emit_every_s: float = 0.02, tail_s: float = 0.2):
    """Replay a time-ordered stream with a deterministic 50 Hz clock by default."""
    if not math.isfinite(emit_every_s) or emit_every_s <= 0:
        raise ValueError("invalid interval")
    if not math.isfinite(tail_s) or tail_s < 0:
        raise ValueError("invalid tail")
    state = TeslaTelemetry("replay")
    origin = None
    previous = None
    tick = 0
    for frame in frames:
        t = frame.timestamp_s
        if not math.isfinite(t) or (previous is not None and t < previous):
            raise ValueError("capture must have finite ordered timestamps")
        if origin is None:
            origin = t
        while origin + tick * emit_every_s < t - 1e-9:
            yield state.snapshot(origin + tick * emit_every_s)
            tick += 1
        state.ingest(frame)
        previous = t
    if origin is not None:
        while origin + tick * emit_every_s <= previous + tail_s + 1e-9:
            yield state.snapshot(origin + tick * emit_every_s)
            tick += 1


def load_jsonl(path: str):
    """Read local capture format: {"t": seconds, "id": integer, "data": hex}."""
    with open(path, encoding="utf-8") as f:
        for line in f:
            obj = json.loads(line)
            if type(obj["id"]) is not int or not 0 <= obj["id"] <= 0x7FF:
                raise ValueError("expected standard 11-bit CAN ID")
            yield Frame(float(obj["t"]), obj["id"], bytes.fromhex(obj["data"]))


def demo_frames():
    """Synthetic bench data, not a recording or validated Highland mapping."""
    for i in range(101):
        t = i * 0.02
        pedal = min(200, i * 4)
        braking = int(i >= 80)
        if braking:
            pedal = 0
        speed_kph = min(60, i * 0.8) - max(0, i - 80) * 1.5
        status = (pedal << 32) | (4 << 21) | (braking << 19) | ((i % 16) << 8)
        speed = (round((speed_kph + 40) / 0.08) << 12) | ((i % 16) << 8)
        yield Frame(t, STATUS, status.to_bytes(8, "little"))
        yield Frame(t, SPEED, speed.to_bytes(8, "little"))


def kernel_receipt_time(ancillary, timestamp_type, wall_now, mono_now):
    """Translate kernel wall-clock reception to monotonic time; reject ancient/future frames."""
    for level, kind, value in ancillary:
        if level == socket.SOL_SOCKET and kind == timestamp_type and len(value) == 16:
            sec, ns = struct.unpack("@ll", value)
            if not 0 <= ns < 1_000_000_000:
                return None
            age = wall_now - (sec + ns / 1e9)
            if not 0 <= age <= MAX_AGE_S:
                return None
            return mono_now - age
    return None


def live(interface: str, capture=None, inventory=None):
    """Linux SocketCAN receive-only diagnostic monitor.

    Caller must independently use a hardware-enforced silent receiver.
    This code does not configure or verify electrical listen-only mode.
    """
    state = TeslaTelemetry("tesla_candidate")
    packet = struct.Struct("=IB3x8s")
    with socket.socket(socket.AF_CAN, socket.SOCK_RAW, socket.CAN_RAW) as sock:
        # Kernel receive timestamps prevent queued frames being relabelled as
        # fresh when userspace is delayed. Linux 64-bit timespec only.
        if struct.calcsize("@ll") != 16:
            raise RuntimeError("64-bit Linux timestamp ABI required")
        timestamp_ns = getattr(socket, "SO_TIMESTAMPNS", 35)
        sock.setsockopt(socket.SOL_SOCKET, timestamp_ns, 1)
        origin = next_tick = time.monotonic()
        sock.bind((interface,))
        sock.setblocking(False)
        try:
            while True:
                # Bound each drain so heavy unrelated traffic cannot starve output.
                for _ in range(256):
                    try:
                        incoming, ancillary, flags, _ = sock.recvmsg(packet.size, socket.CMSG_SPACE(16))
                    except BlockingIOError:
                        break
                    if len(incoming) != packet.size or flags & (socket.MSG_TRUNC | socket.MSG_CTRUNC):
                        continue
                    can_id, length, data = packet.unpack(incoming)
                    if can_id & ~0x7FF:  # reject extended, RTR, error frames
                        continue
                    if inventory is not None:
                        inventory[can_id] = inventory.get(can_id, 0) + 1
                    if can_id not in CAPTURE_IDS:
                        continue
                    t = kernel_receipt_time(ancillary, timestamp_ns, time.time(), time.monotonic())
                    if t is None:
                        state.disconnect()
                        continue
                    payload = data[:length] if length <= 8 else b""
                    state.ingest(Frame(t, can_id, payload))
                    if capture is not None:
                        capture.write(json.dumps({"t": t - origin, "id": can_id,
                                                  "data": payload.hex()}) + "\n")
                now = time.monotonic()
                if now >= next_tick:
                    yield state.snapshot(now)
                    next_tick = now + 0.02
                time.sleep(0.002)
        finally:
            state.disconnect()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--demo", action="store_true")
    mode.add_argument("--replay", metavar="JSONL")
    mode.add_argument("--interface", metavar="CAN_INTERFACE")
    parser.add_argument("--hardware-listen-only-confirmed", action="store_true",
                        help="attest that the receiver is physically transmit-disabled")
    parser.add_argument("--capture-jsonl", metavar="NEW_LOCAL_FILE",
                        help="record only shortlisted diagnostic frames to a new private local file")
    parser.add_argument("--inventory-json", metavar="NEW_LOCAL_FILE",
                        help="record frame ID/count only, no payloads")
    args = parser.parse_args()
    if args.inventory_json and not args.interface:
        parser.error("inventory requires a live interface")
    if args.capture_jsonl and not args.interface:
        parser.error("capture requires a live interface")
    if args.interface and not args.hardware_listen_only_confirmed:
        parser.error("live monitoring requires a verified hardware-enforced listen-only interface")
    capture = open(args.capture_jsonl, "x", encoding="utf-8",
                   opener=lambda path, flags: os.open(path, flags, 0o600)) if args.capture_jsonl else None
    inventory = {} if args.inventory_json else None
    stream = live(args.interface, capture, inventory) if args.interface else replay(
        demo_frames() if args.demo else load_jsonl(args.replay))
    try:
        for sample in stream:
            print(json.dumps(asdict(sample), allow_nan=False), flush=True)
    except (KeyboardInterrupt, BrokenPipeError):
        pass
    finally:
        stream.close()
        if capture is not None:
            capture.close()
        if inventory is not None:
            with open(args.inventory_json, "x", encoding="utf-8",
                      opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
                json.dump({f"0x{k:03X}": v for k, v in sorted(inventory.items())}, f, indent=2)


if __name__ == "__main__":
    main()
