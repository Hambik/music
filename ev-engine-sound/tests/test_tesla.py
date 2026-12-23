import unittest

from core.telemetry.tesla import Frame, TeslaTelemetry, demo_frames, replay, STATUS, SPEED


def frame(t, can_id, raw, size=8):
    return Frame(t, can_id, raw.to_bytes(size, "little"))


def feed(state, t=0, pedal=125, brake=0, gear=4, speed=950):
    state.ingest(frame(t, STATUS, pedal << 32 | brake << 19 | gear << 21))
    state.ingest(frame(t, SPEED, speed << 12))


class TeslaTests(unittest.TestCase):
    def setUp(self):
        self.state = TeslaTelemetry()

    def test_startup_is_muted(self):
        s = self.state.snapshot(0)
        self.assertFalse(s.fresh)
        self.assertFalse(s.audio_allowed)
        self.assertIsNone(s.accelerator)

    def test_units(self):
        feed(self.state)
        s = self.state.snapshot(.01)
        self.assertEqual(s.accelerator, .5)
        self.assertEqual(s.selector, "D")
        self.assertFalse(s.brake)
        self.assertAlmostEqual(s.speed_mps, 10)
        self.assertTrue(s.fresh)
        self.assertFalse(s.audio_allowed)

    def test_selector_and_brake(self):
        for code, selector in [(1,"P"), (2,"R"), (3,"N"), (4,"D")]:
            feed(self.state, gear=code, brake=1)
            s = self.state.snapshot(0)
            self.assertEqual(s.selector, selector)
            self.assertTrue(s.brake)

    def test_status_invalid(self):
        for pedal, brake, gear in [(255,0,4),(251,0,4),(100,2,4),(100,3,4),(100,0,7),(100,0,0)]:
            feed(self.state, pedal=pedal, brake=brake, gear=gear)
            self.assertFalse(self.state.snapshot(0).fresh)
            self.assertIsNone(self.state.snapshot(0).accelerator)

    def test_speed_invalid(self):
        feed(self.state, speed=4095)
        self.assertIsNone(self.state.snapshot(0).speed_mps)
        self.assertFalse(self.state.snapshot(0).fresh)

    def test_reverse_speed(self):
        feed(self.state, gear=2, speed=375)
        self.assertAlmostEqual(self.state.snapshot(0).speed_mps, -10/3.6)

    def test_per_frame_staleness(self):
        feed(self.state)
        self.state.ingest(frame(.14, STATUS, 4 << 21))
        s = self.state.snapshot(.16)
        self.assertIsNone(s.speed_mps)
        self.assertEqual(s.accelerator, 0)
        self.assertFalse(s.fresh)

    def test_short_frame_invalidates(self):
        feed(self.state)
        self.state.ingest(frame(.01, STATUS, 0, 2))
        self.assertFalse(self.state.snapshot(.01).fresh)

    def test_unrelated_frame_does_not_refresh(self):
        feed(self.state)
        self.state.ingest(frame(.2, 0x123, 0))
        self.assertFalse(self.state.snapshot(.2).fresh)

    def test_disconnect(self):
        feed(self.state)
        self.state.disconnect()
        self.assertFalse(self.state.snapshot(0).fresh)

    def test_time_reversal(self):
        feed(self.state, t=1)
        self.state.ingest(frame(.5, STATUS, 4 << 21))
        self.assertFalse(self.state.snapshot(1).fresh)

    def test_replay(self):
        samples = list(replay(demo_frames()))
        self.assertTrue(samples[0].fresh)
        self.assertTrue(any(s.brake for s in samples))
        self.assertFalse(samples[-1].fresh)
        self.assertTrue(all(not s.audio_allowed for s in samples))
        self.assertEqual(len(samples), 111)

    def test_replay_order(self):
        with self.assertRaises(ValueError):
            list(replay([frame(1, SPEED, 0), frame(0, SPEED, 0)]))


if __name__ == "__main__":
    unittest.main()
