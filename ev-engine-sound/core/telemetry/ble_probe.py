"""Local Tesla BLE DriveState probe. Never sends actuation or CAN commands.

Explicit --pair enrolls ONLY a Vehicle Monitor with physical owner approval.
Normal runs request drive_state only, with automatic wake/keepalive disabled.
Output is diagnostic, not compatible with the pedal-required CAN v1 schema.
"""
from __future__ import annotations
import argparse
import asyncio
from dataclasses import asdict, dataclass
import getpass
import json
import logging
import math
from pathlib import Path
import re
import statistics
import sys
import time

SCHEMA = "ev-engine-sound.ble-diagnostic.v1"


@dataclass(frozen=True)
class Reading:
    schema: str
    source: str
    receipt_monotonic_s: float
    roundtrip_ms: float
    speed_mps: float | None
    selector: str | None
    drive_power_kw_candidate: float | None
    accelerator: None = None
    brake: None = None
    motor_rpm: None = None
    audio_allowed: bool = False


def optional_number(state, field, lo, hi):
    # Proto oneofs distinguish absent values from genuine zero.
    if not state.HasField(field):
        return None
    value = getattr(state, field)
    if type(value) not in (int, float) or not math.isfinite(value) or not lo <= value <= hi:
        return None
    return float(value)


def normalize(state, receipt, elapsed):
    if not math.isfinite(receipt) or not math.isfinite(elapsed) or elapsed < 0:
        raise ValueError("invalid timestamps")
    speed = optional_number(state, "speed_float", 0, 180)
    # If the more precise field is present but invalid, do not silently fallback.
    if not state.HasField("speed_float"):
        speed = optional_number(state, "speed", 0, 180)
    selector = state.shift_state.WhichOneof("type") if state.HasField("shift_state") else None
    if selector not in ("P", "R", "N", "D"):
        selector = None
    power = optional_number(state, "power", -1000, 1000)
    return Reading(SCHEMA, "tesla_ble_candidate", receipt, elapsed * 1000,
                   None if speed is None else speed * 0.44704, selector, power)


async def measure(read, count, interval, emit=print):
    rtts = []
    arrivals = []
    fields = dict(speed_mps=0, selector=0, drive_power_kw_candidate=0)
    valid = 0
    start = time.monotonic()
    for i in range(count):
        t = time.monotonic()
        # Sequential requests, bounded; no overlapping polls or indefinite retry.
        state = await asyncio.wait_for(read(), timeout=5)
        received = time.monotonic()
        sample = normalize(state, received, received - t)
        emit(json.dumps(asdict(sample), allow_nan=False))
        arrivals.append(received)
        for field in fields:
            fields[field] += getattr(sample, field) is not None
        rtts.append(sample.roundtrip_ms)
        valid += sample.speed_mps is not None and sample.selector is not None and sample.drive_power_kw_candidate is not None
        if i + 1 < count:
            await asyncio.sleep(max(0, interval - (time.monotonic() - t)))
    ordered = sorted(rtts)
    gaps = [1000*(b-a) for a,b in zip(arrivals, arrivals[1:])]
    return {"field_counts": fields,
            "median_response_gap_ms": round(statistics.median(gaps), 2) if gaps else None,
            "max_response_gap_ms": round(max(gaps), 2) if gaps else None,
            "samples": count, "complete_motion_samples": valid,
            "elapsed_s": round(time.monotonic() - start, 3),
            "rtt_p50_ms": round(statistics.median(rtts), 2),
            "rtt_p95_ms": round(ordered[max(0, math.ceil(len(ordered)*.95)-1)], 2)}


def private_path(path, pair):
    # Avoid credentials in the public checkout or accidentally world-readable files.
    path = path.expanduser().resolve()
    repo = Path(__file__).resolve().parents[2]
    if path.is_relative_to(repo):
        raise ValueError("key must be outside the project checkout")
    if path.exists() and (not path.is_file() or path.stat().st_mode & 0o077):
        raise ValueError("key must be a regular private file (chmod 600)")
    if not pair and not path.is_file():
        raise ValueError("no monitor key; first use --pair while parked")
    if pair:
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        if path.exists():
            raise ValueError("pair requires a new key path; never reuse a driver/owner key")
    return path


async def live(args, vin, path):
    from tesla_fleet_api import TeslaBluetooth
    from tesla_fleet_api.tesla.vehicle.bluetooth import VehicleBluetooth
    from tesla_protocol.command.keys_pb2 import Role
    parent = TeslaBluetooth()
    await parent.get_private_key(str(path))
    vehicle = VehicleBluetooth(parent, vin, keepalive_interval=None, wake_if_asleep=False)
    try:
        await asyncio.wait_for(vehicle.find_vehicle(), timeout=20)
        await asyncio.wait_for(vehicle.connect(max_attempts=1), timeout=25)
        if args.pair:
            await vehicle.pair(role=Role.ROLE_VEHICLE_MONITOR, timeout=120)
            print("Monitor enrollment acknowledged. No drive-state reads in pairing mode.", file=sys.stderr)
        else:
            result = await measure(vehicle.drive_state, args.count, args.interval)
            print(json.dumps(result), file=sys.stderr)
    finally:
        await vehicle.disconnect()


def main():
    # Third-party loggers can include VIN or raw response fields.
    logging.disable(logging.CRITICAL)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--pair", action="store_true", help="owner approves a NEW monitor key while parked")
    p.add_argument("--key-file", type=Path, default=Path("~/.ev-engine-sound/monitor.pem"))
    p.add_argument("--count", type=int, default=30)
    p.add_argument("--interval", type=float, default=.5, help="minimum poll period, seconds")
    p.add_argument("--parked", action="store_true", help="attest vehicle is parked, awake, owner present")
    args = p.parse_args()
    if not args.parked or not 1 <= args.count <= 120 or not math.isfinite(args.interval) or not .25 <= args.interval <= 5:
        p.error("parked owner required; count 1–120; interval .25–5 seconds")
    try:
        path = private_path(args.key_file, args.pair)
        vin = getpass.getpass("Vehicle VIN (local only, not logged): ").strip().upper()
        if not re.fullmatch(r"[A-HJ-NPR-Z0-9]{17}", vin):
            raise ValueError("invalid VIN format")
        asyncio.run(live(args, vin, path))
    except (Exception, KeyboardInterrupt) as e:
        # Avoid leaking VIN, raw protobuf or route contents in error messages.
        print(f"Probe stopped: {type(e).__name__}. Check local setup/permissions and awake vehicle.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
