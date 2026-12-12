# Architecture

## Primary live signal path

```text
iPhone app (SwiftUI)
  -> ProgramLibrary (300-slot catalog, JSON)
  -> MIDIService (CoreMIDI; CC0, CC32, PC)
  -> Bluetooth MIDI destination (CoreMIDI / BLEMIDIManager)
  -> CME WIDI Master (BLE -> DIN MIDI)
  -> RD-2000 MIDI IN (Program Control Channel, typically Ch 16)
```

No Wi-Fi server is required for the native iOS live path after installation. MIDI transport has no built-in application-level confirmation that the desired Program is active.

## Bank & Program encoding

For Program index `i = 20 × (letter - A) + (slot_number - 1)`:
- CC0 MSB = `84`.
- CC32 LSB = `64 + floor(i / 128)`.
- Program Change data byte = `i % 128` (zero-based MIDI protocol).
- MIDI status uses the selected 1-based channel: `0xB0 | (channel - 1)` for CC, `0xC0 | (channel - 1)` for Program Change.

| Display slot | Index | CC0 | CC32 | PC data byte |
|---|---:|---:|---:|---:|
| A-01 | 0 | 84 | 64 | 0 |
| A-12 | 11 | 84 | 64 | 11 |
| G-08 | 127 | 84 | 64 | 127 |
| G-09 | 128 | 84 | 65 | 0 |
| O-20 | 299 | 84 | 66 | 43 |

The app currently does **not** read names or memos from the RD-2000. Edits live only in the phone's catalog; JSON import/export can transfer them between the browser and native versions.

## Browser fallback

`program-catalog.html` provides a no-build catalog editor, with two experimental transports:
1. Web MIDI over USB in supported desktop browsers.
2. Web Bluetooth GATT write of MIDI packets in compatible browsers (e.g. Bluefy iOS) over HTTPS. **Standard iPhone Safari does not support this API**.

HTTPS hosting on GitHub Pages serves the app UI, but the catalog remains in local browser storage. No backend is required and no imported labels are published to GitHub automatically. User should export backups.

## Historical prototype

`prototypes/scene-finder/` contains the original Python web + MIDI bridge, with the PC left running on the same local Wi-Fi. It operated via saved Programs, even though it used a Scene-oriented search catalog. It is retained for provenance and as an alternative for debugging.

## Security / privacy

- Never put private song notes or user-created backups in the public Git repository by accident.
- The browser editor stores the catalog in local browser storage only; exporting creates a local JSON file.
- The Python bridge prototype has no authentication and must remain on a trusted private LAN; do not expose its port to the internet.
- No access tokens, Apple credentials, private keys, or MIDI device secrets should be committed.
