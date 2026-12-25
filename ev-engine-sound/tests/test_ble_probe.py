import asyncio
import json
import unittest
from types import SimpleNamespace
from core.telemetry.ble_probe import normalize, measure

class State:
    def __init__(self, **fields):
        self.fields = fields
        for k,v in fields.items():
            setattr(self,k,v)
    def HasField(self, name):
        return name in self.fields

def shift(value):
    return SimpleNamespace(WhichOneof=lambda name: value)

class BLEProbeTests(unittest.TestCase):
    def test_zero_is_not_missing(self):
        s = normalize(State(speed_float=0., power=0, shift_state=shift("P")), 1, .3)
        self.assertEqual(s.speed_mps, 0)
        self.assertEqual(s.drive_power_kw_candidate, 0)
        self.assertEqual(s.selector, "P")
        self.assertIsNone(s.accelerator)
        self.assertIsNone(s.brake)
        self.assertIsNone(s.motor_rpm)
        self.assertFalse(s.audio_allowed)
    def test_missing_and_invalid(self):
        s = normalize(State(speed_float=float("nan"), speed=10, shift_state=shift("SNA")), 1, .5)
        self.assertIsNone(s.speed_mps)
        self.assertIsNone(s.selector)
        self.assertIsNone(s.drive_power_kw_candidate)
    def test_mph_and_negative_power(self):
        s = normalize(State(speed=60, power=-20, shift_state=shift("D")), 1, .1)
        self.assertAlmostEqual(s.speed_mps, 26.8224)
        self.assertEqual(s.drive_power_kw_candidate, -20)
    def test_sequential_samples_no_route_or_vin(self):
        async def read():
            return State(speed_float=10., power=20, shift_state=shift("D"), active_route_destination="private")
        out = []
        result = asyncio.run(measure(read, 3, 0, out.append))
        self.assertEqual(result["complete_motion_samples"], 3)
        self.assertEqual(len(out), 3)
        self.assertTrue(all("private" not in x and not json.loads(x)["audio_allowed"] for x in out))
    def test_failure_stops(self):
        async def read():
            raise TimeoutError
        with self.assertRaises(TimeoutError):
            asyncio.run(measure(read, 3, .1))

class OptionalDependencyTests(unittest.TestCase):
    def test_real_drive_state(self):
        try:
            from tesla_protocol.command.vehicle_pb2 import DriveState
        except ImportError:
            self.skipTest("install BLE extras")
        state = DriveState(speed_float=60, power=-12)
        state.shift_state.D.SetInParent()
        s = normalize(state, 1, .3)
        self.assertEqual(s.selector, "D")
        self.assertAlmostEqual(s.speed_mps, 26.8224)
        self.assertEqual(s.drive_power_kw_candidate, -12)

    def test_clip(self):
        import io,struct
        try:
            from core.telemetry.clip_probe import Motion,summarize
        except ModuleNotFoundError:
            self.skipTest("install BLE extras")
        frames = b""
        for i in (1,2,4):
            msg = Motion(version=1,gear=1,seq=i,speed=10,pedal=20,brake=i==4)
            raw = msg.SerializeToString() + b'\x59' + struct.pack('<d',-122.12345)
            nal = b'\x06\x05'+bytes([len(raw)+2])+b'Bi'+raw+b'\x80'
            frames += struct.pack('>I',len(nal))+nal
        result = summarize(io.BytesIO(struct.pack('>I4s',len(frames)+8,b'mdat')+frames))
        self.assertEqual(result['frames'],3)
        self.assertEqual(result['sequence_discontinuities'],1)
        self.assertEqual(result['brake_applied_frames'],1)
        self.assertEqual(result['peak_accelerator_raw'],20)
        self.assertNotIn('122.123',str(result))
        with self.assertRaises(ValueError):
            summarize(io.BytesIO(b"no metadata"))
