# Design decisions and history

## D1 — Searching by memo, not only numeric slot
**Problem:** RD-2000 performance presets have short on-device naming and navigation. Original request: type `xyz` on a phone, autocomplete matching scene/program options and activate one with a tap.
**Decision:** Keep a searchable independent catalog (Program name, stage memo, tags) on the phone.
**Trade-off:** Names do not automatically sync back to or from the keyboard.

## D2 — Program selection before Scene selection
**Reason:** Roland documents remote Program recall with Bank Select and Program Change. An equivalent supported direct remote Scene recall command was not established.
**Decision:** Select Programs for v1. Users can convert their Scene setups via RD-2000 `Scene To Program` utility when needed.
**Risk:** Scene-to-Program conversion can alter the displayed name; the phone catalog retains a longer searchable description.

## D3 — Preserve existing pedal functions
**Context:** FC1 is already used for sostenuto, FC2 for modulation, and DAMPER for sustain. Avoid reassigning them for previous/next selection.
**Decision:** Use a phone for arbitrary Program selection; leave pedals alone.

## D4 — Bluetooth MIDI instead of a laptop bridge
**Reason:** Desired live experience is portable and independent of the computer. A BLE-MIDI adapter connects iPhone CoreMIDI to the keyboard's DIN MIDI ports.
**Hardware:** CME WIDI Master candidate; fallback WIDI Jack if the power available on MIDI OUT is insufficient.
**Status:** Not verified against this particular physical RD-2000 and iPhone.

## D5 — Native iPhone app + browser catalog
**Decision:** Native SwiftUI/CoreMIDI for live reliability and iOS BLE MIDI scanning, plus a zero-install browser catalog editor.
**Alternative:** A Bluefy + Web Bluetooth experiment may avoid Xcode but should not be considered production-ready without testing.

## D6 — Explicit transmission status
**Reason:** A successful send does not mean the keyboard received/acted on the message.
**Decision:** Report 'sent' rather than 'Program activated' until there is independent MIDI state confirmation.

## Control size and placement
Give frequently used actions the most space. For occasional tasks, use one compact button or small text link inside the relevant tools panel. Keep the tap area comfortable even when the label is small. For example, keep **Sync Program names** under **Program tools** and avoid duplicating it beside the search results.

## Milestone timeline
1. Asked for an easy way to find a stored setup by its memo and activate it from the phone.
2. Identified documented Program recall as the supported MIDI path and described Scene-to-Program conversion.
3. Built an initial Wi-Fi/Python scene-search-to-program prototype (preserved under `prototypes/`).
4. Narrowed scope to Program selection and investigated iPhone -> BLE MIDI -> WIDI -> RD-2000.
5. Implemented a SwiftUI/CoreMIDI app with a 300-slot catalog, search, favorites, editing, JSON backup, BLE discovery, selectable outputs, and channel configuration.
6. Implemented a browser-based catalog with experimental BLE and USB MIDI sends.
7. Established the repository as a music-related subproject for source control, requirements, design and tests.
