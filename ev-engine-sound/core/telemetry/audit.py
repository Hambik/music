"""Offline, payload-free summary of locally captured Tesla candidate CAN frames."""
from __future__ import annotations

import argparse
from collections import Counter
import json
import math
import statistics
from .tesla import CAPTURE_IDS, STATUS, SPEED, REAR_AXLE, FRONT_AXLE, TAXI, GEARS, load_jsonl

NAMES = {STATUS: "drive status", SPEED: "vehicle speed", FRONT_AXLE: "front axle",
         REAR_AXLE: "rear axle", TAXI: "third-party taxi status"}
# DBC counter position for candidate drivetrain frames. Taxi frame is different.
COUNTER_IDS = {STATUS, SPEED, FRONT_AXLE, REAR_AXLE}


def describe(frame):
    """Candidate values only; no assertion about Highland mapping."""
    if len(frame.data) != 8:
        return {}
    raw = int.from_bytes(frame.data, "little")
    if frame.can_id == STATUS:
        pedal, brake, gear = (raw >> 32) & 255, (raw >> 19) & 3, (raw >> 21) & 7
        return {"accelerator": pedal / 250 if pedal <= 250 else None,
                "brake": brake if brake in (0,1) else None,
                "selector": GEARS.get(gear)}
    if frame.can_id in (SPEED, TAXI):
        value = (raw >> (12 if frame.can_id == SPEED else 3)) & 4095
        kph = value * .08 - 40
        return {"speed_kph": kph if value != 4095 and -40 <= kph <= 285 else None}
    if frame.can_id in (FRONT_AXLE, REAR_AXLE):
        rpm, torque = (raw >> 40) & 65535, (raw >> 27) & 8191
        rpm = rpm - 65536 if rpm >= 32768 else rpm
        torque = torque - 8192 if torque >= 4096 else torque
        return {"axle_rpm_candidate": rpm * .1 if -27500 <= rpm <= 27500 else None,
                "axle_torque_nm_candidate": torque * 2 if -3750 <= torque <= 3750 else None,
                "axle_speed_quality_bit_raw": (raw >> 25) & 1}
    return {}


def audit(frames):
    groups = {i: [] for i in CAPTURE_IDS}
    last = -math.inf
    ignored = 0
    for frame in frames:
        t = frame.timestamp_s
        if not math.isfinite(t) or t < last:
            raise ValueError("timestamps must be finite and nondecreasing")
        last = t
        if frame.can_id in groups:
            groups[frame.can_id].append(frame)
        else:
            ignored += 1
    report = {"validation": "unverified_candidate_mapping", "ignored_frames": ignored, "messages": {}}
    for i, records in sorted(groups.items()):
        intervals = [b.timestamp_s - a.timestamp_s for a,b in zip(records, records[1:])]
        values = [describe(f) for f in records]
        fields = {}
        for name in sorted({k for v in values for k in v}):
            all_values = [v.get(name) for v in values]
            valid = [v for v in all_values if v is not None]
            fields[name] = {"invalid_count": len(all_values)-len(valid)}
            if valid and isinstance(valid[0], str):
                fields[name]["observed"] = dict(Counter(valid))
            elif valid:
                fields[name].update(min=min(valid),max=max(valid))
        counters = [(f.data[1]&15) for f in records if len(f.data)==8] if i in COUNTER_IDS else []
        # A jump may mean lost frames, reset, wrong bus or an incorrect DBC.
        report["messages"][f"0x{i:03X}"] = {
            "name": NAMES[i], "count": len(records),
            "bad_length": sum(len(f.data)!=8 for f in records),
            "mean_hz": 1/statistics.mean(intervals) if intervals and sum(intervals)>0 else None,
            "median_interval_ms": 1000*statistics.median(intervals) if intervals else None,
            "max_gap_ms": 1000*max(intervals) if intervals else None,
            "counter_repeats": sum(b==a for a,b in zip(counters,counters[1:])),
            "counter_jumps": sum((b-a)%16 not in (0,1) for a,b in zip(counters,counters[1:])),
            "fields": fields,
        }
    return report


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("capture")
    args = p.parse_args()
    print(json.dumps(audit(load_jsonl(args.capture)), indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
