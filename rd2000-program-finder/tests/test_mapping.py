#!/usr/bin/env python3
"""Static MIDI address contract tests from Roland RD-2000 Program List."""

def midi_map(i, channel=16):
    assert 0 <= i < 300
    assert 1 <= channel <= 16
    return (0xB0 | (channel-1), 84, 64+i//128, 0xC0 | (channel-1), i%128)

expected = {0:(0xBF,84,64,0xCF,0), 11:(0xBF,84,64,0xCF,11),
            127:(0xBF,84,64,0xCF,127), 128:(0xBF,84,65,0xCF,0),
            299:(0xBF,84,66,0xCF,43)}
for idx, target in expected.items():
    got=midi_map(idx)
    assert got == target, (idx, got, target)
assert len({(midi_map(i)[2],midi_map(i)[4]) for i in range(300)}) == 300
print('PASS: All 300 program addresses unique, 5 Roland reference mappings match.')
