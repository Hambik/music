> **iPhone app in development:** [RD-2000++ iOS setup and verification](ios/README.md). The repository name is unchanged.

# RD-2000 Controller: Sounds · Rhythms · Compose with AI

The **Sounds** tab now unifies Roland RD-2000 **saved Programs** and **native factory Tones** in one searchable, phone-persisted index. It replaces the previous separate Program and Tone tabs. Bluetooth MIDI, Program name reading/WRITE verification, the Rhythms tab and Compose with AI are preserved.

**Status:** iPhone Bluefy + Yamaha MD-BT01 Program selection and SysEx Program-name reading were confirmed on actual RD-2000 hardware previously. The combined Sounds interface, native Tone selection and phone-side Tone metadata have passed simulated JavaScript/MIDI tests but still need verification on a physical keyboard.

## Move your library between Bluefy and iOS

On the device with your data, tap the gear in the top right and open Settings → Backup & restore → Full Backup. In Bluefy, use the same site where you indexed your sounds. Check that the counts look right. Choose Save to Files and keep the dated .backup.json file private. Leave the original library intact until you check the restored data.

On the destination, open Settings → Backup & restore → Restore Backup. Choose the file and compare both summaries. Merge fills empty fields, combines favorites and keeps this device’s existing values, including any saved Compose session. For an exact copy, back up the destination first, choose Replace, then tap Restore library and confirm. For Merge, tap Restore library to apply. The controller reloads and rebuilds search. Check a familiar tag, a Tone and a favorite rhythm. Program names are cached until verified with the instrument.

Full Backup includes saved Program names, tags, memos, category overrides, indexed Tones and their labels, Program, Tone and rhythm favorites, MIDI channel preferences, the current arrangement, saved pieces and up to 24 saved messages per piece. The factory rhythm list and default categories come with the app. Sign-ins, endpoints, Bluetooth pairings, pending keyboard writes and unsaved edits stay out of the file. Use the piano’s backup function for instrument settings. Older Program-only JSON files still work under Program tools → Import Program JSON.


## Unified Sounds index (December 2026)

Open [phone.html](phone.html) in Bluefy and choose **Sounds**. The default filter is **Both**. The toolbar above search contains the **Both / Programs / Tones** dropdown, category selector, favorites star and index refresh. With an empty search, tap a category row to expand or collapse it. Each count reflects the current filters. Typing shows matches directly below search. Clearing the field restores the open categories. In Both mode, matching Programs appear in a group above matching Tones, with progressive **Show more** paging to avoid loading a thousand rows at once. Each item has a distinguishable Program or Tone symbol, a favorite star and a pencil to edit metadata.

- **Programs:** The original 300 Program slots, cached names, favorites, memo and tags are read from `rd2000_catalog_v1`. Tapping a Program sends its Program Change over the existing MD-BT01 connection. The existing editor still permits editing names on the RD-2000 through temporary SysEx changes, physical **WRITE**, and saved-memory readback; its tags, memo, favorites and new **Sound category** remain phone-only. Unsynchronized Programs can still receive phone-side tags without inventing a name. Tap **Sync** on a Program in search or an expanded category to read just its saved name. Save any keyboard edits first. The RD-2000 briefly switches to the next slot, then stays on the requested Program. Only its name and verification details are updated on the phone. For the full scan, open **Sounds → Program tools → Sync Program names**. Program tools also includes JSON import and export.
- **Tones:** The factory names cannot be renamed, but the Tone metadata pencil lets you save **category, personal search tags, memo and favorite** locally. Tapping a Tone sends Roland native **MSB / LSB / Program Change** to the selected receive channel after safety confirmation; there is no hardware Tone WRITE. **Use in Compose** passes that native Tone to the composition workflow.
- **Program category data:** Edit [data/program-categories.json](data/program-categories.json) to assign a default category by slot. Phone overrides take precedence, followed by this file, then automatic name and tag matching. Bluefy caches the last valid map for offline use. The file contains only explicit assignments.
- **Categories:** Both types share the same family taxonomy (acoustic/electric piano, organ, bass, guitar, strings, brass, saxophone, woodwinds, synth, pads/choir, mallets, drums/percussion and other). Categories are inferred from sound names and factory families by default and can be overridden in the respective editors. Tags and personal notes are included in the common search index.
- **On-device persistence:** The combined index is rebuilt and stored as `rd2000_sounds_index_v1` with normalized entries for both sound types. Category overrides and Tone tags/memos use `rd2000_sounds_metadata_v1`. Existing `rd2000_catalog_v1`, `rd2000_native_tone_index_v1` and `rd2000_tone_favorites_v1` are **not deleted or migrated destructively**. Indexing and normal browsing work offline once the data is present. The composer can also search the user-added tags when resolving Roland sounds.

The initial factory Tone index currently contains **56 starter entries**. Upon entering Sounds the app attempts to download and index the complete [Roland RD-2000 Sound List PDF](https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf). If Bluefy or Roland's server blocks cross-origin PDF download, use **Import Roland PDF** after saving the official PDF to iPhone Files. It is not correct to claim that the full list is indexed until this succeeds. Tone banks and categories are taken from the official Sound List. Optional expansions/EX sounds require corresponding installed libraries and documentation.

**Note:** Sounds are selected on the RD-2000's appropriate MIDI receive channel; make sure relevant PART SW and internal zones are enabled. MIDI transmission success alone doesn't verify that a sound was audible. Program names and WRITE verification retain their original safeguards. Musical audio comes only from the Roland, never a phone soundfont.

### Continuing a composition

The **Compose with AI** tab supports follow-up text edits without erasing the previously generated notes: “move snare to beat four”, “make the snare louder”, “make it more swingy”, “change tempo to 110 BPM”, “add organ” and “remove bass” are implemented in offline mode. **New piece** saves the current work after confirmation and clears the chat. **My pieces** reopens or deletes previous sessions. Full Backup includes them. An unsupported offline request is reported as unsupported; the app no longer pretends it modified the MIDI.

For real *free-form* voice-driven revisions, a secure OpenAI backend must be deployed (see [ai-backend/](ai-backend/)); without it the controller is only a rule-based editor. Bluefy may deny browser `SpeechRecognition`, in which case its **Dictate** fallback uses the iPhone keyboard microphone; **tap Send after dictating each instruction**. This is not a full-duplex voice conversation. The app uses MIDI for all music and never plays a synthesized sound through the phone.

## Compose with AI — MIDI-only music creator (December 2026)

The **Compose with AI** tab in [phone.html](phone.html) offers a chat-style composer, **🎙 Speak** input, and **Play on RD-2000 / Stop / Loop / Export .mid** controls. It uses the **same Bluefy → Yamaha MD-BT01** Bluetooth connection as Sounds and Rhythms. It **does not produce music through the iPhone**: generated notes travel as MIDI to the RD-2000's actual tone generator. The chosen MIDI channels must have their PART SW receive settings enabled on the keyboard.

**Immediately usable without credentials:** a clearly labeled *Offline composer* handles starter grooves, styles, tempo/time signatures, a 12-bar blues arrangement, and simple edits. This is deterministic local composition, not an AI model. It is usable with the existing RD-2000 connection.

**OpenAI mode:** a secure Cloudflare Worker is included at [ai-backend/](ai-backend/). Once deployed with your own OpenAI Platform API secret and a separate personal access token, it can respond to flexible musical instructions with a structured MIDI score; `gpt-transcribe` processes microphone recordings. The GitHub Pages frontend has **no OpenAI API key**. Without a deployed backend it cannot make genuine AI model requests. This uses API billing separate from ChatGPT; do not put your API key in the website. [Deployment and instrument setup instructions](ai-backend/README.md).

Voice input is push-to-talk, with browser SpeechRecognition fallback (availability depends on Bluefy/WebKit) or the iPhone keyboard microphone. It is **not yet a full-duplex ChatGPT Voice session**. There is no assistant speech/audio output; only the keyboard sounds. No autoplay: the user presses Play (or explicitly asks to play). MIDI timing can vary with iOS/Bluefy scheduling, so treat live performance as experimental.

**Sound defaults** — Matching starred Programs and Tones come first, then matching Programs, native Tones and GM fallback. Whole-keyboard Programs are limited to a single melodic part without a selected factory rhythm. Confirm any changes before playback.

### Roland-native sound selection and full Tone indexing

**Rhythm source** — Style matching uses the factory pattern names, the requested tempo and meter, and your favorites. Select a variant and confirm Set pattern & tempo. The controller checks both values on the piano. Use its transport to start and stop the rhythm. The app skips composed drums during factory playback. Normal Play uses an independent clock. Choose Composed MIDI drums for automatic timing or custom drum edits.

**Follow piano (beta)** requires MIDI Start, Clock and Stop from the keyboard. First enable Clock Out on the RD-2000 and connect the adapter. Open Settings → Bluetooth MIDI → Rhythm sync test, reset the counts, play two bars of rhythm and stop. Look for one Start, rising Clocks and one Stop. A running clock alone cannot identify beat one.

After setting the factory pattern and tempo, tap Follow piano, confirm any sound changes and wait for Ready. Start the rhythm from the beginning on the piano within 30 seconds. Each quarter note follows 24 incoming pulses. Bluetooth can add delay. The app stops on MIDI Stop or clock loss. Tap Follow piano again to re-arm. App Stop and the end of the piece only stop the composition. Stop the factory rhythm on the piano.

The composer includes a small verified starter set of factory Roland Tones (pianos, organs, basses, guitars, strings, woodwinds, synths and several drum kits). To search **all** factory sounds, download Roland's [official RD-2000 Sound List PDF](https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf), then open **Settings → AI connection & MIDI channels → Index the complete factory Tone List** and select the PDF once. The browser extracts Tone names and Roland MSB/LSB/PC identifiers and stores them locally. PDF processing uses PDF.js from a public CDN; a `.txt` or `.json` of the same table is supported if Bluefy blocks the CDN. Optional expansions/EX-specific sounds need their corresponding list and a matching installed expansion.

Open **Sound choices** to override automatic choices by part. Open **Settings** for MIDI receive channels, AI configuration and Bluetooth pairing.

**Hardware caution:** on the original RD-2000, zones 1–4 default to internal, while zones 5–8 default to external; additional internal parts or channels 9–15 may need setup. Check **PART SW** MIDI reception and which zones route to the internal sound engine, especially for brass, sax, flute and other added tracks. See [Roland's zone setup guidance](https://support.roland.com/hc/en-us/articles/4404892872347-RD-2000-RD-2000-EX-How-to-set-zones-5-8-to-play-an-internal-sound). A MIDI send succeeding does **not** establish that the intended Tone actually sounded; real RD-2000 bank-selection behavior must be validated with the instrument. We don't auto-enable or overwrite internal zones.

## iPhone-only: no Xcode required (experimental)

**[Open phone-first program selector](phone.html)** — searchable list, favorites, large one-tap Program selection, and direct Yamaha MD-BT01 BLE-MIDI support in the **Bluefy** browser. When GitHub Pages publishes from main/root, the expected HTTPS URL is:

https://hambik.github.io/music/rd2000-program-finder/phone.html

See **[phone-only setup and testing](PHONE_ONLY_SETUP.md)** for pairing, RD-2000 Program Control Channel, and troubleshooting. The browser Program selector works on the user's actual MD-BT01 + RD-2000; the live page is published through GitHub Pages.

## Stable live-mode Bluetooth behavior (December 2026)

- The MD-BT01 connection stays open while Bluefy permits foreground BLE access. Unexpected disconnections trigger a bounded-backoff reconnect using the existing authorized device; on page resume/reopen, the app attempts to recover the previous adapter without triggering a new Bluetooth permission picker.
- Automatic restoration after page reload requires the browser to expose previously authorized devices (Web Bluetooth `getDevices()`). If Bluefy does not expose it, tap **Connect Bluetooth MIDI** again; iOS may also suspend or terminate Bluetooth connections when the browser is backgrounded or the phone locks.
- Tap the header status or the gear to open Bluetooth MIDI settings. Disconnect pauses automatic retries until you connect again.
- Selecting a Program sends only its Bank Select/Program Change messages: **no automatic name reading or background sync**. The phone displays the last verified cached name and memo.
- Opening the Sync page only reestablishes Bluetooth when possible. **Full 300-Program synchronization starts only when the user presses Sync all 300 names and confirms the disruptive operation.** A running scan stops on interruption and is never automatically resumed.
- Diagnostic log panels were removed from both phone pages. Errors appear inline; advanced details remain in the browser console for troubleshooting.
- MIDI Program-change and name-read features have been verified against the actual RD-2000 and MD-BT01; automatic reconnection and name-writing remain subject to on-device testing in Bluefy.

## Built-in rhythm browser (new experimental feature)

**[Open the combined Programs + Rhythms + Compose app](phone.html)** in Bluefy: https://hambik.github.io/music/rd2000-program-finder/phone.html — use the **Sounds** and **Rhythms** tabs. The stand-alone [rhythms.html](rhythms.html) remains as a fallback.

- Browse **201 factory rhythms** by expanding style rows. Filter by style, drum kit and favorites. Search by pattern number, name, style or kit to see matches directly below the search field. Clear the search to restore open styles. Factory rhythm names stay read-only; phone-only favorites are supported.
- **Rhythms reads automatically every time you open its tab:** the current pattern (000–200), tempo, volume and mode are fetched using four read-only MIDI requests. There is **no Read or Refresh button**. Failed reads receive one bounded retry and display an error.
- **Touch-safe tempo control:** tap ± for 1 BPM or hold for repeated changes every ~260 ms (after a short initial delay). Steps accelerate by time held: ±1 BPM for the first 3 seconds, ±5 for the next 3, then ±10 from 6 seconds onward. The controls prevent touch scrolling, zoom, text selection and long-press callouts. MIDI writes are serialized, intermediate values are coalesced and the final tempo is verified by readback. Typing BPM still works. Volume sends once on slider release.
- With **Tap Tempo** beside the BPM controls, tap a steady beat **at least three times**. The button shows the estimated BPM as you tap (using a trimmed average of recent intervals). When tapping stops, the app waits approximately 1.2–3.8 seconds based on the measured beat interval, then sends **one** tempo command and verifies it with RD-2000 MIDI readback. Taps alone never send MIDI, and switching tabs cancels an unfinished sequence. No separate Apply action is required.
- **Writes are explicit only:** changing pattern, tempo or volume requires an intentional tap/gesture. Tab activation and reconnect perform only lightweight, read-only RQ1 requests when the Rhythms tab is visible. There is **no automatic 300-Program scan**, and each write is verified by a fresh readback.
- Both tabs now run in **one HTML document with one BLE MIDI connection**. The embedded iframe was removed to fix Bluefy's blank current-rhythm view. A same-document module handles Rhythms without a second Bluetooth connection, page navigation, or pairing request. iOS can still suspend Bluetooth when Bluefy is backgrounded.
- **No undocumented Play/Stop control** and **no automatic WRITE**. All parameter changes affect temporary Program settings; permanently save via RD-2000 WRITE as needed.
- **Validation:** the user confirmed the original rhythm-control page worked on their RD-2000. The new shared-transport tab implementation passed simulated switching and MIDI read/write tests; the tabbed layout has not yet been tested on the physical iPhone.

Full protocol, safety and first-use guidance: **[docs/RHYTHMS.md](docs/RHYTHMS.md)**.

## Read real RD-2000 Program names (NEW)

**[Sync Names on iPhone](sync.html)** — read the current Program's stored 16-character name through a read-only Roland RQ1 SysEx command, or scan all 300 saved Programs over your existing Bluefy + Yamaha MD-BT01 BLE-MIDI connection. There is also an experimental **.RDS backup import** with preview, using the 5090-byte Program records documented by RD-2000 community research.

Live page (when GitHub Pages deploys from main/root): https://hambik.github.io/music/rd2000-program-finder/sync.html

**Safety:** All 300-name scans require a deliberate button tap and an **Are you sure?** confirmation. No reads start merely from opening the page or connecting the adapter. Full scan necessarily recalls Programs one by one, so first save unsaved keyboard edits and do not run during a performance. The scan populates names in local browser storage while preserving memos, keywords, and favorites. Export JSON as a backup. Bluetooth SysEx name-reading and Program Change are confirmed working on the actual MD-BT01/RD-2000. RDS import remains experimental.

References: [Roland MIDI Implementation, pp. 9–10 and 16](https://static.roland.com/assets/media/pdf/RD-2000_MIDI_Imple_eng01_W.pdf), [Roland Sound List factory names](https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf), [RD-2000 RDS file format community reverse engineering](https://rolandclan.com/forum/t/59409-rd-2000-sysex-vs-rds-file), [RD-2000 Editor name-fetch demonstration](https://stuartpryer.co.uk/rd2000.pdf).

## One name per Program: keyboard-backed mirror (current implementation)

The RD-2000 is the **source of truth** for Program names. The phone is a searchable, last-verified copy. The pencil editor has exactly **one** Program name field (1–16 printable ASCII characters), plus phone-only stage memo, tags, and favorite controls.

**Rename and save:**

1. Connect the Yamaha MD-BT01 in Bluefy and tap the pencil for the Program. Enter the new name, then tap **Save changes**.
2. The app recalls that Program and reads its existing name *before* writing. If the keyboard's name differs from the local cache, it refreshes the phone and stops so you can review the difference.
3. Otherwise it sends the new name through Roland DT1 SysEx, then reads back the **temporary** name. This does **not** make it permanent.
4. The phone shows a recoverable **Pending WRITE verification** notice and retains the *old saved name* in the search index.
5. Press **WRITE** and confirm saving into **the same Program slot** on the RD-2000.
6. Tap **I pressed WRITE · verify saved name**. The app **briefly loads another Program, returns to the requested slot** to force fresh temporary memory from the stored Program, and rereads its name. Only a match commits the name to the phone index.
7. A mismatch keeps the pending rename visible, updates the phone to what the saved keyboard slot actually contains, and requires **Resend name** before another WRITE attempt; a previously attempted temporary rename has been discarded by the reload.

For an out-of-band keyboard change, tapping a Program row **only selects it**; automatic name reads have been disabled to keep live performance responsive. The pencil includes an explicitly requested **Reload this Program's saved name**, which forces a different-slot reload and restores the target Program from stored memory. For a full refresh, use [Sync Names](sync.html) to read every Program. **Do not perform a forced reload while playing or while unsaved keyboard edits matter.**

**Limitations:** No documented remote MIDI command performs the RD-2000's persistent Program WRITE; the piano's physical WRITE confirmation is necessary. The web app cannot detect a keyboard edit while disconnected or in the background. It therefore shows the **last-read timestamp**, and a previously read name must be treated as cached until refreshed. Importing JSON/RDS is a snapshot, not verified live instrument data. Stage memos, tags, and favorites remain phone-only and do not claim to be RD-2000 parameters.

**Safety:** Save keyboard edits before any phone-triggered Program recall: recall discards unsaved temporary edits. Do not run the 300-Program scan while playing. Export your existing catalog before changes. The new write/verify flow has passed simulated device tests, but **has not yet been confirmed on a real keyboard**.

Technical design and acceptance tests: [Mirror model](docs/MIRROR_MODEL.md).

References: [Roland MIDI Implementation](https://static.roland.com/assets/media/pdf/RD-2000_MIDI_Imple_eng01_W.pdf) and [Roland Program WRITE](https://static.roland.com/assets/media/pdf/RD-2000_eng04_W.pdf).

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
| [`phone.html`](phone.html) | Supported iPhone/Bluefy interface with one keyboard-owned name field, BLE MIDI rename and saved-memory verification | Program change and name-read hardware tested; name-write still pending actual hardware test |
| [`rhythms.html`](rhythms.html) + [`rhythm-catalog.js`](rhythm-catalog.js) | iPhone rhythm browser and direct SysEx rhythm control | 201-entry catalog verified; simulated read/write passed; real hardware testing pending |
| [`index.html`](index.html) / [`program-catalog.html`](program-catalog.html) | Redirects to the mirror-aware phone app. Former editable catalog preserved at [`prototypes/legacy-program-catalog.html`](prototypes/legacy-program-catalog.html). | Deprecated to prevent divergent names |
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

### Current architecture: one page, no iframe

The supported [Programs + Rhythms controller](phone.html) includes both tabs directly in its HTML. The [rhythm-tab.js](rhythm-tab.js) module shares `RD2000Bridge` MIDI notifications and writes with Program Finder. Switching to Rhythms automatically reads the current rhythm's four parameters; no manual read is needed and no 300-Program sync starts. The earlier iframe was removed after repeated failed Bluefy tests. The old standalone [rhythms.html](rhythms.html) remains available for fallback use.
