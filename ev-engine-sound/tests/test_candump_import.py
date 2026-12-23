import unittest
from core.telemetry.import_candump import parse

class ImportTests(unittest.TestCase):
    def test_compact_and_human_formats(self):
        lines = [
            "(10.000000) can0 118#0011223344556677",
            "(10.001000) can1 118#1122334455667788",
            "(10.020000) can0 257 [8] 00 11 22 33 44 55 66 77",
            "(10.100000) can0 118##10011223344556677",
            "(10.200000) can0 712#010203",
        ]
        frames = list(parse(lines,"can0"))
        self.assertEqual([f.can_id for f in frames],[0x118,0x257])
        self.assertAlmostEqual(frames[1].timestamp_s,.02)
        self.assertEqual(frames[0].data,frames[1].data)

    def test_time_reversal(self):
        with self.assertRaises(ValueError):
            list(parse(["(10.0) can0 118#00","(9.0) can0 118#00"],"can0"))

    def test_bad_length_and_other_bus(self):
        self.assertEqual(list(parse(["(10.0) can0 118 [8] 00","(10.0) can1 118#00"],"can0")),[])

if __name__ == "__main__":
    unittest.main()
