"""Convert a private timestamped candump log to the shortlisted replay JSONL.

Classic CAN Linux candump -L/-t a formats only. Require one explicitly
selected interface to prevent merging same arbitration IDs from different buses.
No vehicle I/O or CAN transmission.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
from .tesla import CAPTURE_IDS, Frame

COMPACT = re.compile(r"^\s*\((\d+(?:\.\d+)?)\)\s+(\S+)\s+([0-9A-Fa-f]{3})#([0-9A-Fa-f]{0,16})\s*$")
HUMAN = re.compile(r"^\s*\((\d+(?:\.\d+)?)\)\s+(\S+)\s+([0-9A-Fa-f]{3})\s+\[([0-8])\]\s*(.*?)\s*$")


def parse(lines, interface):
    origin = previous = None
    for line in lines:
        compact = COMPACT.fullmatch(line)
        human = HUMAN.fullmatch(line) if compact is None else None
        if compact:
            timestamp, bus, can_id, payload = compact.groups()
        elif human:
            timestamp,bus,can_id,length,payload = human.groups()
            parts = payload.split()
            if len(parts) != int(length) or any(not re.fullmatch("[0-9A-Fa-f]{2}", p) for p in parts):
                continue
            payload = "".join(parts)
        else:
            continue
        if interface != bus or int(can_id,16) not in CAPTURE_IDS or len(payload)%2:
            continue
        t = float(timestamp)
        if not math.isfinite(t) or previous is not None and t < previous:
            raise ValueError("capture must be timestamp ordered")
        if origin is None:
            origin = t
        previous = t
        yield Frame(t-origin,int(can_id,16),bytes.fromhex(payload))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--interface",required=True)
    args = p.parse_args()
    # Exclusive creation, owner-only permissions. Remove incomplete conversions.
    count = 0
    with open(args.input, encoding="utf-8") as input_data:
        with open(args.output, "x", encoding="utf-8",
                  opener=lambda path, flags: os.open(path, flags, 0o600)) as output:
            try:
                for frame in parse(input_data,args.interface):
                    output.write(json.dumps({"t":frame.timestamp_s,"id":frame.can_id,
                                             "data":frame.data.hex()})+"\n")
                    count += 1
                if count == 0:
                    raise ValueError("No shortlisted classic CAN frames from selected interface")
            except Exception:
                output.close()
                os.unlink(args.output)
                raise
    print(f"Converted {count} shortlisted private frames")


if __name__ == "__main__":
    main()
