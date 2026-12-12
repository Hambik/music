# RD-2000 Program Finder

> Search **Roland RD-2000 Programs** by song title, memo, tags or Program slot, then select one over MIDI from your iPhone.

**Status:** Source prototype (not yet compiled with Xcode or verified on a physical RD-2000/Bluetooth adapter).

## Start here

- [Requirements](docs/REQUIREMENTS.md) — original problem, supported scope and acceptance criteria.
- [Architecture](docs/ARCHITECTURE.md) — CoreMIDI/BLE wiring, Program addressing, browser alternative.
- [Decisions & history](docs/DECISIONS.md) — from Scene-memo search request to Program-first implementation.
- [Setup guide](SETUP.md) — WIDI adapter, RD-2000 System settings, Xcode installation and common issues.
- [Test plan](docs/TEST_PLAN.md) and [Roadmap](docs/ROADMAP.md).
- [Official references](docs/REFERENCES.md).

## Implementations

| Path | Purpose | Status |
|---|---|---|
| [`RD2000ProgramFinder/`](RD2000ProgramFinder/) | SwiftUI iPhone app; CoreMIDI BLE selection, catalog editing, search, favorites, JSON import/export | Source complete, hardware validation pending |
| [`RD2000ProgramFinder.xcodeproj/`](RD2000ProgramFinder.xcodeproj/) | Native Xcode project | Must be compiled on a Mac |
| [`index.html`](index.html) / [`program-catalog.html`](program-catalog.html) | Browser catalog; optional Web MIDI or experimental BLE in Bluefy | Search/editor functional, MIDI hardware testing pending |
| [`prototypes/scene-finder/`](prototypes/scene-finder/) | Original local Wi-Fi Python MIDI bridge prototype | Historical fallback, not recommended for public hosting |
| [`tests/test_mapping.py`](tests/test_mapping.py) | MIDI mapping regression check | Passing |

## Quick hardware sketch

```text
iPhone (SwiftUI + CoreMIDI)
  | Bluetooth LE MIDI
  v
CME WIDI Master (or powered WIDI Jack)
  | MIDI DIN 5-pin -> keyboard MIDI IN
  v
Roland RD-2000 (Program Control Channel = 16 by default)
```

The app sends CC0 Bank Select MSB 84, CC32 Bank Select LSB 64–66, and a zero-based Program Change. It addresses all 300 slots A-01…O-20.

For immediate browsing without a Bluetooth adapter, open [program-catalog.html](program-catalog.html) and edit the catalog; export JSON for backup and later native import.

**Public repo privacy:** Custom catalog data stays on your device unless you deliberately commit or share JSON exports. Do not commit private stage notes or credentials.

No software license is granted implicitly; if distributing, choose an appropriate license separately.
