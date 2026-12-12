# RD-2000 Program Finder

> Search **Roland RD-2000 Programs** by song title, memo, tags or Program slot, then select one over MIDI from your iPhone.

**Status:** Source prototype (not yet compiled with Xcode or verified on a physical RD-2000/Bluetooth adapter).


## iPhone-only: no Xcode required (experimental)

**[Open phone-first program selector](phone.html)** — searchable list, favorites, large one-tap Program selection, and direct Yamaha MD-BT01 BLE-MIDI support in the **Bluefy** browser. When GitHub Pages publishes from main/root, the expected HTTPS URL is:

https://hambik.github.io/music/rd2000-program-finder/phone.html

See **[phone-only setup and testing](PHONE_ONLY_SETUP.md)** for pairing, RD-2000 Program Control Channel, and troubleshooting. The browser path is **not yet verified against a physical MD-BT01 and RD-2000**, and GitHub Pages publication must be enabled/configured separately.

## Read real RD-2000 Program names (NEW)

**[Sync Names on iPhone](sync.html)** — read the current Program's stored 16-character name through a read-only Roland RQ1 SysEx command, or scan all 300 saved Programs over your existing Bluefy + Yamaha MD-BT01 BLE-MIDI connection. There is also an experimental **.RDS backup import** with preview, using the 5090-byte Program records documented by RD-2000 community research.

Live page (when GitHub Pages deploys from main/root): https://hambik.github.io/music/rd2000-program-finder/sync.html

**Safety:** Test *Read current name* before the scan. Full scan necessarily recalls Programs one by one, so first save unsaved keyboard edits and do not run during a performance. The scan populates names in local browser storage while preserving memos, keywords, and favorites. Export JSON as a backup. SysEx read and RDS parsing were built from published documentation but still need confirmation on the physical RD-2000 and MD-BT01; only the existing Program Change sender has been verified by the user.

References: [Roland MIDI Implementation, pp. 9–10 and 16](https://static.roland.com/assets/media/pdf/RD-2000_MIDI_Imple_eng01_W.pdf), [Roland Sound List factory names](https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf), [RD-2000 RDS file format community reverse engineering](https://rolandclan.com/forum/t/59409-rd-2000-sysex-vs-rds-file), [RD-2000 Editor name-fetch demonstration](https://stuartpryer.co.uk/rd2000.pdf).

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
