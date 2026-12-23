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
