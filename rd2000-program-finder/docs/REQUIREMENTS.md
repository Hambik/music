# Product requirements — RD-2000 Program Finder

## Original problem
The Roland RD-2000 stores stage sounds as Scenes and Programs, but locating one quickly by a song title, a Scene memo, or a descriptive keyword is cumbersome on the instrument. The performer wants to enter a few letters on an iPhone, see autocomplete/search results, and tap one entry to activate the associated sound without using a laptop during a show.

## Current scope (v1)
- **Select Programs** remotely, rather than undocumented Scene recall. A Scene can first be converted to a Program in the keyboard UI.
- Run on an iPhone with a **Bluetooth Low Energy MIDI** connection to a DIN MIDI adapter, ideally **CME WIDI Master** (or externally powered WIDI Jack if MIDI OUT power is insufficient).
- Cover all **300** RD-2000 Program slots, A-01 through O-20.
- Search by slot, user-assigned Program name, memo/stage cue, and keywords. Names should be editable; include a favorites filter.
- Activate the selected Program with a single deliberate tap; provide a clear transmit/error status and avoid pretending to know whether the RD-2000 acknowledged the change.
- Support a local catalog with **JSON import/export**. The catalog is separate from names stored on the keyboard.
- Avoid changing pedal assignments. Existing DAMPER, FC1 (sostenuto), and FC2 (modulation) remain usable.
- Keep the live path independent of a computer and Wi-Fi once the native app has been installed.

## Optional platforms / fallback
- Native SwiftUI + Core MIDI on iPhone (preferred live experience).
- Browser catalog for search/edit/export on mobile or desktop; experimental direct Bluetooth control in Bluefy on iPhone over HTTPS; optional desktop Web MIDI over USB.
- Historical first iteration: a local computer + Python MIDI bridge over private Wi-Fi. Kept under `prototypes/`, **not** the preferred architecture.

## User stories / acceptance criteria
1. From the app, type part of a song or memo; relevant Programs appear without requiring exact matches.
2. Tap `SEND` / a program selection while connected; app emits CC 0 (MSB=84), CC 32 (calculated LSB), then 0-based Program Change on the configured Program Control Channel, default 16.
3. Tests show unique addresses for all 300 slots and correct known examples, including the boundary between G-08 and G-09.
4. Catalog survives app restart and can be backed up and restored from JSON.
5. App displays connection state and never labels a MIDI send as confirmed instrument recall.
6. The user can operate it without assigning FC1 or FC2 to Scene Up/Down.
7. Empty catalog entries are safe, descriptive, and do not claim to contain data read from the keyboard.

## Non-goals for v1
- Wireless reading/synchronization of all RD-2000 Program names or Scene memos.
- Undocumented proprietary Scene-select SysEx or remote Scene selection.
- A shipped signed IPA/App Store app; the sources require Xcode and device testing.
- Remote tone editing, synchronization, multi-device collaboration, or automatic setlist import.

## Constraints and risks
- RD-2000 MIDI IN must receive the adapter data. WIDI Master connects to both MIDI OUT (power) and MIDI IN (receive).
- The keyboard's Program Control Channel must match the channel selected in the app.
- Some changes can cause abrupt volume, effects or key-range changes during a performance. Test at low volume; have a panel fallback.
- BLE radio and adapters should be tested in rehearsal before live use; the adapter's power compatibility on this specific RD-2000 has not yet been confirmed.
- Source code is **uncompiled/unverified in Xcode** here; manual iOS build and instrument test are needed.
