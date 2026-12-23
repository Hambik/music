"""One-way authenticated diagnostic UDP bridge from Linux/desktop to iPhone.

No vehicle commands, no audio authorization, no remote configuration. Send only
to an explicitly supplied local IPv4 address on a private trusted network.
"""
from __future__ import annotations

import argparse
import base64
from dataclasses import asdict, replace
import hashlib
import hmac
import ipaddress
import json
import math
import os
import secrets
import socket
import time
import uuid
from contextlib import ExitStack
from .tesla import SCHEMA, MAX_AGE_S, demo_frames, live, load_jsonl, replay

PROTOCOL = "ev-engine-sound.bridge.v1"
PORT = 45863
MAX_PACKET = 2048


def key_from_hex(text):
    if len(text.strip()) != 64:
        raise ValueError("key must contain 64 hexadecimal characters")
    key = bytes.fromhex(text.strip())
    if len(key) != 32:
        raise ValueError("key must be 32 bytes")
    return key


def local_address(value):
    ip = ipaddress.IPv4Address(value)
    allowed = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8", "169.254.0.0/16")
    if not any(ip in ipaddress.IPv4Network(net) for net in allowed):
        raise ValueError("use a local private unicast IPv4 address")
    if ip.is_unspecified or ip.is_multicast or ip == ipaddress.IPv4Address("255.255.255.255"):
        raise ValueError("use a unicast IPv4 address")
    return str(ip)


def encode(sample, key, stream, seq):
    if len(key) != 32 or type(seq) is not int or not 0 <= seq < 2**63:
        raise ValueError("invalid key or sequence")
    # Authorization is never forwarded from upstream.
    sample = replace(sample, audio_allowed=False)
    payload = json.dumps({"protocol": PROTOCOL, "stream": stream, "seq": seq,
                          "sample": asdict(sample)}, separators=(",",":"), allow_nan=False).encode()
    packet = json.dumps({"payload":base64.b64encode(payload).decode("ascii"),
                         "mac":hmac.new(key, payload, hashlib.sha256).hexdigest()},
                        separators=(",",":")).encode()
    if len(packet) > MAX_PACKET:
        raise ValueError("packet too large")
    return packet


def decode(packet, key):
    """Reference receiver for cross-language verification and bench testing."""
    if not 0 < len(packet) <= MAX_PACKET or len(key) != 32:
        raise ValueError("invalid packet size or key")
    env = json.loads(packet)
    raw = base64.b64decode(env["payload"], validate=True)
    mac = bytes.fromhex(env["mac"])
    if not hmac.compare_digest(hmac.new(key, raw, hashlib.sha256).digest(), mac):
        raise ValueError("invalid MAC")
    obj = json.loads(raw)
    if obj["protocol"] != PROTOCOL or obj["sample"]["schema"] != SCHEMA:
        raise ValueError("unknown schema")
    if obj["sample"]["audio_allowed"] is not False:
        raise ValueError("diagnostic-only bridge")
    sample = obj["sample"]
    if sample["source"] not in ("demo", "replay", "tesla_candidate"):
        raise ValueError("unknown source")
    def number(value, lo, hi):
        return type(value) in (int, float) and math.isfinite(value) and lo <= value <= hi
    if not number(sample["timestamp_s"], -math.inf, math.inf):
        raise ValueError("invalid timestamp")
    if sample["accelerator"] is not None and not number(sample["accelerator"], 0, 1):
        raise ValueError("invalid accelerator")
    if sample["speed_mps"] is not None and not number(sample["speed_mps"], -40/3.6, 285/3.6):
        raise ValueError("invalid speed")
    if sample["selector"] not in (None, "P", "R", "N", "D") or sample["brake"] is not None and type(sample["brake"]) is not bool:
        raise ValueError("invalid selector or brake")
    if type(sample["fresh"]) is not bool or sample["fresh"] and any(sample[k] is None for k in ("accelerator","speed_mps","selector","brake")):
        raise ValueError("invalid freshness")
    if type(obj["stream"]) is not str or len(obj["stream"]) != 32 or len(bytes.fromhex(obj["stream"])) != 16:
        raise ValueError("invalid stream ID")
    if type(obj["seq"]) is not int or not 0 <= obj["seq"] < 2**63:
        raise ValueError("invalid sequence")
    return obj


class ReceiveGuard:
    """Each receiver uses its own monotonic clock and one stream per session."""
    def __init__(self):
        self.stream = None
        self.seq = -1
        self.last = None
        self.sample = None

    def ingest(self, packet, key, now):
        obj = decode(packet, key)
        if not math.isfinite(now):
            return False
        if type(obj["stream"]) is not str or len(obj["stream"]) != 32:
            return False
        seq = obj["seq"]
        if type(seq) is not int or not 0 <= seq < 2**63:
            return False
        if self.stream is not None and obj["stream"] != self.stream or seq <= self.seq:
            return False
        self.stream, self.seq, self.last = obj["stream"], seq, now
        self.sample = obj["sample"]
        return True

    def current(self, now):
        return self.sample if self.last is not None and 0 <= now - self.last <= MAX_AGE_S else None


def pace(samples, source=None):
    origin = time.monotonic()
    baseline = None
    for s in samples:
        if baseline is None:
            baseline = s.timestamp_s
        due = origin + s.timestamp_s - baseline
        remaining = due - time.monotonic()
        if remaining > 0:
            time.sleep(remaining)
        if time.monotonic() - due <= 0.05:
            yield replace(s, source=source) if source else s


def main():
    p = argparse.ArgumentParser(description=__doc__)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--generate-key", metavar="NEW_PRIVATE_FILE")
    mode.add_argument("--demo", action="store_true")
    mode.add_argument("--replay", metavar="CAPTURE")
    mode.add_argument("--interface", metavar="CAN_INTERFACE")
    p.add_argument("--dest", metavar="PHONE_IPV4")
    p.add_argument("--port", type=int, default=PORT)
    p.add_argument("--key-file")
    p.add_argument("--hardware-listen-only-confirmed", action="store_true")
    p.add_argument("--capture-jsonl", metavar="NEW_PRIVATE_FILE")
    p.add_argument("--inventory-json", metavar="NEW_PRIVATE_FILE")
    args = p.parse_args()
    if (args.capture_jsonl or args.inventory_json) and not args.interface:
        p.error("capture/inventory require a live interface")
    if args.generate_key:
        with open(args.generate_key, "x", encoding="ascii",
                  opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
            f.write(secrets.token_hex(32) + "\n")
        return
    if not args.dest or not args.key_file:
        p.error("--dest and --key-file are required")
    if not 1 <= args.port <= 65535:
        p.error("invalid port")
    if args.interface and not args.hardware_listen_only_confirmed:
        p.error("verified hardware-enforced listen-only interface required")
    dest = (local_address(args.dest), args.port)
    with open(args.key_file, encoding="ascii") as f:
        key = key_from_hex(f.read(128))
    stream_id = uuid.uuid4().hex
    seq = 0
    def samples(capture, inventory):
        if args.interface:
            yield from live(args.interface, capture, inventory)
        elif args.replay:
            yield from pace(replay(load_jsonl(args.replay)), "replay")
        else:
            while True:
                yield from pace(replay(demo_frames()), "demo")
    with ExitStack() as stack:
        def private_open(path):
            return stack.enter_context(open(path, "x", encoding="utf-8",
                                       opener=lambda file, flags: os.open(file, flags, 0o600))) if path else None
        capture = private_open(args.capture_jsonl)
        inventory_file = private_open(args.inventory_json)
        inventory = {} if inventory_file else None
        udp = stack.enter_context(socket.socket(socket.AF_INET, socket.SOCK_DGRAM))
        udp.setblocking(False)
        udp.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 0)
        data = samples(capture, inventory)
        try:
            for sample in data:
                packet = encode(sample, key, stream_id, seq)
                seq += 1
                try:
                    udp.sendto(packet, dest)
                except BlockingIOError:
                    pass  # Never queue/retransmit old samples.
        except KeyboardInterrupt:
            pass
        finally:
            data.close()
            if inventory_file is not None:
                json.dump({f"0x{k:03X}": v for k, v in sorted(inventory.items())}, inventory_file, indent=2)


if __name__ == "__main__":
    main()
