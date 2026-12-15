# RD-2000 Rhythms on iPhone — BLE MIDI prototype

## Current phone controller (December 11, 2026)

The **Sounds** and **Rhythms** tabs remain in the same `phone.html` page and share one MD-BT01 Bluetooth connection. The active Rhythms tab contains a selected-pattern display, **Tempo ± / typed BPM**, **TAP TEMPO beside the BPM controls**, a **Rhythm volume** slider, and the searchable rhythm catalog. The old **Output MAIN/SUB** and **Song / Rhythm mode** panels are no longer shown or controlled directly.

Opening Rhythms now automatically reads only **mode (internal), pattern, tempo, and volume**; no manual rhythm-read button is needed. If the instrument reports SONG mode when the user selects a pattern, the controller asks for confirmation to switch to RHYTHM mode before changing the pattern. This avoids a hidden-mode dead end; the app never changes modes without that confirmation.

The header now has a small clickable **Connected / Check connection** status and a separate **↻ Reload** button. On page load and on Bluefy foreground return, the app first uses Web Bluetooth `getDevices()` to attempt silent GATT reconnection to the previously authorized MD-BT01. It keeps the previous exponential retry behavior for interrupted known connections. If the browser has no accessible authorized device, the page shows **Pair MD-BT01** and **Find adapter** as explicit fallbacks; it never opens a pairing prompt on its own. An intentional Disconnect still suspends automatic reconnect until Check connection or Pair is tapped.

Reload appends a cache-busting URL parameter to fetch the current HTML; it will interrupt the current GATT session, then attempt to reestablish it on the fresh page. It is blocked during active MIDI operations. Bluefy or iOS may still require an explicit pairing choice; background reconnection cannot be guaranteed.

The sections below document both historical implementation stages and earlier test work; where they conflict, this current section describes the live integrated phone page.


**Primary page:** [Programs + Rhythms tabs](../phone.html). The [standalone Rhythms page](../rhythms.html) remains available as a fallback.

**Live GitHub Pages URL (when deployed from main/root):**
https://hambik.github.io/music/rd2000-program-finder/phone.html

## Status

- The complete **201-entry factory Rhythm Pattern List** (000–200), including pattern names and drum-kit assignments, is in [rhythm-catalog.js](../rhythm-catalog.js). Its count and reference IDs have been checked against Roland's Sound List.
- The rhythm controller is now embedded as a **Rhythms tab** alongside **Programs**, using the single Bluetooth MIDI connection owned by the parent page. The standalone view remains supported.
- It can **read**, **write**, and **reread/verify** current temporary Program rhythm parameters: selected rhythm pattern, tempo, rhythm volume, output (MAIN/SUB), and Song/Rhythm mode.
- **Hardware status:** the user reported that the original rhythm page worked on their physical RD-2000. The new shared-session tab integration passed simulations but has not yet been tested in Bluefy.
- In the combined app, the **Programs** tab owns the BLE GATT device, and the **Rhythms** tab uses a same-origin embedded view with a bridge to that owner. The parent stays alive; switching tabs does not navigate, disconnect, or request a second pairing. The standalone Rhythms page may still require its own Bluetooth connection when opened separately.

## First hardware test — safe sequence

1. Before testing, stop playing and save any unsaved RD-2000 edits. Keep the keyboard's manual rhythm controls available.
2. Open **phone.html** in Bluefy, establish one MD-BT01 connection, and tap the **Rhythms** tab. No second pairing occurs. The app automatically reads five current rhythm parameters (read-only), without changing settings or starting a bulk sync.
3. Select a recognizable rhythm manually on the piano, for example 107 Swing 1, and note its displayed tempo and volume.
4. The current pattern, BPM, volume, mode, and output appear after the automatic read completes. Compare them with the RD-2000. Tap the visible **↻ Refresh** button to reread manually.
5. If the RD-2000 reports SONG mode, optionally tap **Switch to RHYTHM mode** and accept the confirmation.
6. Tap a pattern, such as **000 Metronome** or **197 Metro (6/8)**. The page sends the current temporary Program's Rhythm Pattern parameter and reads it back. It does **not** start playback.
7. The compact **Tempo** control shows the current verified BPM. Tap **−** or **+** to send a 1-BPM change immediately; alternatively, type a BPM and press Done/finish editing to send it. Every change is checked by MIDI readback.
8. The compact **Rhythm volume** slider displays its current value. Drag to preview a value; release to send **one** MIDI update and verify it. It does not stream every intermediate slider position.
9. The compact **Output** dropdown changes MAIN/SUB directly. Switching to SUB requires confirmation because it may redirect audio away from your main speakers. The mode indicator displays SONG or RHYTHM with a confirmed switch button when relevant.
10. Changes are made in **temporary Program memory**. To preserve them in the RD-2000's saved Program, use the physical **WRITE** workflow. We do not claim a remote Program WRITE command.

On the RD-2000, the System **Rhythm Mode = PROGRAM/REMAIN** setting affects whether rhythm changes survive a Program recall. The app does not alter this System setting without a separate feature and confirmation.

## Design

### Catalog

The catalog is fixed factory data. No MIDI scan is needed to discover 201 rhythm names, and there is **no rhythm-name editor**. With search empty, tap a style to expand its patterns. The counts follow the style, kit and favorites filters. Search matches name, rhythm number, genre and drum kit. Clearing search restores the open styles. Favorites are separate phone-only metadata under \`rd2000_rhythm_favorites_v1\`.

### Bluetooth and synchronization policy

- Reuse the MD-BT01 BLE-MIDI GATT service UUID \`03b80e5a-ede8-4b33-a751-6ce34ec4c700\`, characteristic UUID \`7772e5db-3868-4112-a1a9-f2669d106bf3\`.
- Device identity and opt-out reconnect settings use the Program Finder's existing \`rd2000_bt_device_v1\` and \`rd2000_bt_auto_v1\` keys.
- **Entering or returning to the Rhythms tab** reads five current rhythm fields via RQ1, and a visible Refresh button can request the same read manually. These reads do not select any Program or alter sound parameters. Writes always require an explicit gesture. The app never bulk-scans Programs automatically.
- **Read current settings** performs five single-parameter RQ1 requests in sequence, each awaiting a matching DT1 response.
- Each write sends a short DT1 SysEx message, then a new RQ1 to read the changed parameter and verify equality.
- Failed writes leave the current values **unverified** and require another read.
- Writes are serialized to avoid overlapping GATT operations.
- iOS/Bluefy may suspend BLE when backgrounded or locked; reconnect is **best effort**, without a background service or continuous guarantee.

### Roland parameter map

| Field | Address (hex) | Value | Encoded SysEx data |
|---|---|---|---|
| Song/Rhythm switch | \`10 00 02 00\` | 0 SONG, 1 RHYTHM | one 7-bit byte |
| Rhythm volume | \`10 00 02 01\` | 0–127 | one 7-bit byte |
| Rhythm pattern | \`10 00 02 02\` | 0–200 | two nibbles: high 4, low 4 |
| Rhythm output | \`10 00 02 04\` | 0 MAIN, 1 SUB | one byte |
| Program tempo | \`10 00 00 20\` | 5–300 BPM | three nibbles (12-bit BPM) |

Commands:
- Roland model ID \`00 00 75\`, device ID \`10\` (hex).
- RQ1 = \`11\`, DT1 = \`12\`.
- Roland checksum = (128 − sum(address + data) mod 128) mod 128.
- BLE SysEx uses the BLE-MIDI timestamp header and an additional timestamp before SysEx EOX (\`F7\`).
- All send packets are at most 20 bytes; incoming DT1 replies can span BLE notifications, and the parser reassembles them before validating checksums and addresses.
- Example: Set 120 BPM: \`F0 41 10 00 00 75 12 10 00 00 20 00 07 08 41 F7\`, wrapped in BLE MIDI timestamps.

### Explicitly not supported

- Remote **Play/Stop** of the RD-2000's internal rhythm engine has not been verified by Roland's incoming MIDI specifications. No untested start/stop action is exposed.
- No per-step drum-note editing; factory rhythms are fixed patterns.
- No editing of factory rhythm names or kits.
- No automatic permanent saving of Program changes over MIDI.
- No background/automatic 300-Program sync.

## Simulated validation

The test used a simulated MD-BT01 GATT MIDI characteristic that responded to Roland RQ1 messages with valid DT1 checksums:
- 201 catalog entries, including known anchor numbers, matched.
- On page open, reconnect succeeded to the previously authorized adapter; **zero MIDI packets** were transmitted.
- Read current: mode RHYTHM, pattern 107 Swing 1, tempo 120, volume 75, MAIN output.
- Writes and readback: pattern 197 Metro (6/8), tempo 156, volume 60, SUB output.
- Exactly four DT1 parameter writes were made for the four explicit changes; each was followed by RQ1 verification. The largest BLE packet was 20 bytes.
- No remote Play/Stop command is present.

These are protocol/interface tests, not confirmation of real hardware behavior.

## Primary sources

- [Roland RD-2000 MIDI Implementation PDF](https://static.roland.com/assets/media/pdf/RD-2000_MIDI_Imple_eng01_W.pdf), Program Address Map and Program Song/Rhythm subsections, printed pages 9–11.
- [Roland RD-2000 Sound List PDF](https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf), Rhythm Pattern List, printed pages 18–19.
- [Roland RD-2000 support: drum-kit/rhythm parameter limitations](https://support.roland.com/hc/en-us/articles/18705585933595-RD-2000-Can-I-change-drum-kit-sounds-for-rhythm-patterns).

## Compact live rhythm controls

The former separate **Current Rhythm** and **Rhythm Controls** panels are now one compact **Rhythm & Controls** panel. The pattern appears once at the top. Tempo is a numeric display/input with immediate ±1 buttons, volume is a single preview-on-drag/apply-on-release slider, output is a direct selector with a confirmation for SUB, and SONG/RHYTHM mode is displayed beside its action. There are no separate Apply buttons. Changes are read back from the RD-2000; the verified response replaces preview values. Controls stay disabled until the first successful **Read current settings** response, and failed changes require a fresh read before another write. Built-in playback Start/Stop is still not exposed.

A simulated MD-BT01 test verified +1 BPM, typed tempo, no MIDI during volume dragging, one write + readback on slider release, canceled SUB output, and confirmed SUB output. The original rhythm parameter protocol is unchanged; hardware control has previously worked for the user, but this revised interface has not yet been tested on the iPhone.

## Shared Programs/Rhythms tab architecture

The parent `phone.html` owns the Web Bluetooth GATT session and displays a common Bluetooth connection control above two accessible tabs. On first selecting **Rhythms**, it loads `rhythms.html?embedded=1` into a same-origin iframe, with a private in-page bridge (`window.RD2000Bridge`). The embedded view delegates BLE writes and connection status to the parent; the parent forwards all MIDI notifications to the Rhythms parser. The shared bridge serializes rhythm read/write operations with Program edits and blocks rhythm edits while a Program rename is awaiting WRITE verification. The embedded page does not call `requestDevice` or establish a second GATT session. Returning to Programs hides (but does not destroy) the Rhythms view, preserving its UI state. The iframe auto-sizes to avoid a nested phone scroll surface. The standalone page continues to work independently.

**Integration validation:** simulated Bluefy GATT session remained connected across Programs → Rhythms → Programs → Rhythms, with exactly one connection, zero disconnect calls, and zero new Bluetooth permission pickers. Rhythm SysEx reads/writes and Program Change both used the same characteristic. Switching tabs was verified to leave the current BLE session alive. On-device validation of the tabbed implementation remains outstanding.

## Current rhythm auto-refresh fix

The previous shared-tab layout hid its original **Read current settings** button along with the redundant Bluetooth panel, leaving the selected rhythm blank. The corrected Rhythms panel now has a visible **↻ Refresh** button. It automatically performs the same five read-only RQ1 requests when the tab first opens, whenever the user returns from Programs, and on Bluetooth reconnection while Rhythms is visible. The readings display the actual selected pattern and the current tempo/volume/output/mode. This is not a disruptive 300-Program sync and sends no DT1 parameter writes. On read failure, the app displays an unverified status and requires another read before editing.

A simulated shared-GATT test verified that initial activation retrieved pattern 107 at 120 BPM; after changing simulated instrument state, returning to Rhythms refreshed to pattern 197 at 146 BPM. Ten RQ1 reads, zero parameter writes, one Bluetooth connection and zero disconnects were recorded.

## Current same-document tab architecture

The active Programs and Rhythms UI now shares one HTML document, not an iframe. The new [rhythm-tab.js](../rhythm-tab.js) module operates directly through `RD2000Bridge` and the existing Bluefy BLE-MIDI session. Every Rhythms tab activation (or reconnection while the tab is selected) automatically issues five read-only RQ1 requests to get current pattern, tempo, volume, mode, and output. There is **no Read/Refresh button**; failed reads show errors and retry automatically once. The old iframe architecture above is historical and no longer reflects the current page. No rhythm-setting write or full 300-Program sync is triggered by a tab switch. The simulated shared MIDI workflow has been verified; the latest same-document integration still awaits a real Bluefy test.

## Accelerating touch-and-hold tempo buttons

The combined Programs + Rhythms app now supports iPhone-friendly tempo adjustment using the two ± controls. A tap immediately targets ±1 BPM; a sustained press repeats after a ~380 ms initial delay and then roughly every 260 ms. The increment depends on continuous hold duration: **±1 per tick before 3 seconds**, **±5 from 3 to 6 seconds**, and **±10 after 6 seconds**, continuing at that rate if held longer. Values are clamped to the RD-2000's supported 5–300 BPM range. Releasing the finger stops the repeat immediately.

The button's `touch-action: none`, disabled text selection/touch callout, pointer capture, and cancelable `touchmove.preventDefault()` are intended to prevent mobile scrolling, touch zoom and accidental selection while holding or dragging. Entering a BPM manually is still supported.

The controller holds the **single shared MIDI lease** during a continuous press, performs one Roland DT1 write followed by RQ1 readback at a time, and coalesces successive desired values while Bluetooth commands are in flight. After release, it flushes and verifies the last desired BPM before releasing the lease. This keeps writes bounded and avoids concurrent BLE packets even during accelerated input. If a response fails, it marks rhythm state unverified and requests a fresh read on reopening Rhythms.

A simulated Bluefy MIDI device test validated one-step tapping, accelerated 1/5/10 phases, touchmove cancellation, final target verification, packet length limits, and zero disconnections. The touch behavior should still be checked on the actual iPhone because physical iOS gesture handling cannot be fully simulated.

## Full-width Tap Tempo (current)

The Rhythms panel now contains a **TAP TEMPO** button beside the BPM controls and above Rhythm volume. Tap at least three consecutive beats; after the second tap a provisional BPM appears, and after the third the button keeps updating the BPM while tapping continues. The estimator uses the last five intertap intervals, dropping the shortest and longest if there are four or more, to reduce the effect of uneven taps. Double events under 190 ms are ignored; pauses over 2.5 seconds start a new tap sequence. The result is clamped to the RD-2000 tempo range of 5–300 BPM.

**No MIDI is sent during tapping.** After the last valid tap, the app waits approximately 1.2–3.8 seconds, proportional to the inferred beat interval, to avoid prematurely sending before the next beat. It then sends exactly one DT1 tempo write and performs an RQ1 readback on the shared BLE MIDI connection. The displayed numeric tempo becomes authoritative only after a matching reply. A failed or blocked write never claims verified success.

Touch interactions use Pointer Events with touch fallback. Touch scrolling, text selection, browser gestures and long-press callouts are suppressed on the button. The sequence is canceled without writing when leaving Rhythms, losing Bluetooth, using the ± buttons, or starting another operation. Fewer than three taps expire without sending a tempo. The controller retains its existing hold-to-accelerate tempo buttons and typed BPM input.

Simulated tests covered a steady 120-BPM sequence, no MIDI writes while tapping, duplicate event rejection without losing the send timer, a single final DT1 + RQ1 verification, tab-exit cancellation, and unchanged shared Bluetooth connectivity. Real iPhone/Bluefy touch testing is still required.
