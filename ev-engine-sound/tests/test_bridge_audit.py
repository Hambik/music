import base64
import json
import socket
import struct
import unittest
from dataclasses import replace

from core.telemetry import bridge, audit
from core.telemetry.tesla import (Frame, STATUS, SPEED, TAXI, FRONT_AXLE,
                                  demo_frames, replay, kernel_receipt_time)


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.key = bytes(range(32))
        self.sample = next(replay(demo_frames()))
        self.stream = "a" * 32

    def packet(self, seq=0, stream=None):
        return bridge.encode(self.sample, self.key, stream or self.stream, seq)

    def test_round_trip(self):
        obj = bridge.decode(self.packet(), self.key)
        self.assertEqual(obj["sample"]["selector"], "D")
        self.assertFalse(obj["sample"]["audio_allowed"])
        self.assertEqual(obj["seq"], 0)
        self.assertLess(len(self.packet()), bridge.MAX_PACKET)

    def test_forced_audio_denial(self):
        p = bridge.encode(replace(self.sample, audio_allowed=True), self.key, self.stream, 0)
        self.assertFalse(bridge.decode(p, self.key)["sample"]["audio_allowed"])

    def test_tampered(self):
        obj = json.loads(self.packet())
        raw = bytearray(base64.b64decode(obj["payload"]))
        raw[-1] ^= 1
        obj["payload"] = base64.b64encode(raw).decode()
        with self.assertRaises(ValueError):
            bridge.decode(json.dumps(obj).encode(), self.key)

    def test_wrong_key(self):
        with self.assertRaises(ValueError):
            bridge.decode(self.packet(), bytes(32))

    def test_guard(self):
        g = bridge.ReceiveGuard()
        self.assertIsNone(g.current(0))
        self.assertTrue(g.ingest(self.packet(), self.key, 0))
        self.assertFalse(g.ingest(self.packet(), self.key, .1))
        self.assertFalse(g.ingest(self.packet(1, "b"*32), self.key, .1))
        self.assertIsNone(g.current(.151))
        self.assertTrue(g.ingest(self.packet(2), self.key, .16))
        self.assertFalse(g.ingest(self.packet(1), self.key, .2))
        self.assertIsNotNone(g.current(.21))

    def test_local_udp_roundtrip(self):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as rx, socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as tx:
            rx.bind(("127.0.0.1", 0))
            rx.settimeout(1)
            tx.sendto(self.packet(),rx.getsockname())
            self.assertEqual(bridge.decode(rx.recv(2048),self.key)["stream"],self.stream)

    def test_destination(self):
        for address in ("127.0.0.1","192.168.1.12","10.0.0.3","172.31.1.1"):
            self.assertEqual(bridge.local_address(address),address)
        for address in ("8.8.8.8","224.0.0.1","255.255.255.255","0.0.0.0"):
            with self.assertRaises(ValueError):
                bridge.local_address(address)


class AuditTests(unittest.TestCase):
    def test_demo(self):
        result = audit.audit(demo_frames())["messages"]
        status = result["0x118"]
        self.assertEqual(status["count"],101)
        self.assertEqual(status["counter_jumps"],0)
        self.assertEqual(status["counter_repeats"],0)
        self.assertAlmostEqual(status["mean_hz"],50)
        self.assertEqual(status["fields"]["selector"]["observed"],{"D":101})
        self.assertEqual(result["0x186"]["count"],0)

    def test_taxi_and_axle_candidate(self):
        taxi = Frame(1,TAXI,(950 << 3).to_bytes(8,"little"))
        axle = Frame(1,FRONT_AXLE,((1000<<40)|(8191<<27)).to_bytes(8,"little"))
        self.assertAlmostEqual(audit.describe(taxi)["speed_kph"],36)
        self.assertEqual(audit.describe(axle)["axle_torque_nm_candidate"],-2)
        self.assertEqual(audit.describe(axle)["axle_rpm_candidate"],100)

    def test_invalid_timestamps(self):
        with self.assertRaises(ValueError):
            audit.audit([Frame(2,STATUS,b""),Frame(1,SPEED,b"")])

    def test_kernel_timestamp(self):
        msg = [(socket.SOL_SOCKET,35,struct.pack("@ll",100,0))]
        self.assertAlmostEqual(kernel_receipt_time(msg,35,100.05,5),4.95)
        self.assertIsNone(kernel_receipt_time(msg,35,100.2,5))
        self.assertIsNone(kernel_receipt_time([],35,100.05,5))
        self.assertIsNone(kernel_receipt_time(msg,35,99.9,5))


if __name__ == "__main__":
    unittest.main()
