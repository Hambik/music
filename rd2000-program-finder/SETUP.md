> **Current iOS app:** See [RD-2000++ build, account connection, and testing instructions](ios/README.md). The app now bundles the full browser controller with native integrations. The notes below describe the earlier basic SwiftUI prototype and are retained for historical MIDI/hardware reference.

# RD-2000 Program Finder (iPhone)

A native SwiftUI iPhone/iPad app for finding and selecting **Roland RD-2000 Programs**, including custom names, searchable stage memos, favorites, JSON import/export and direct **Bluetooth MIDI** control with no computer needed **after installation**.

**Status:** Xcode source project built, Swift syntax checks run, MIDI address calculation checked, not yet compiled in Xcode or tested with a physical RD-2000/WIDI adapter. You need a Mac with Xcode to build/install it onto your own iPhone, or an Apple signing/distribution workflow. This archive is not a ready-to-install iOS App Store app or IPA.

## Hardware

Recommended: **CME WIDI Master** (5-pin DIN Bluetooth MIDI), usually ~$59 US.
- Insert the **larger** WIDI Master into RD-2000 **MIDI OUT 1** for power.
- Insert the **smaller** companion plug into RD-2000 **MIDI IN** (required so the RD can receive the iPhone's Program selection messages).
- Turn on the keyboard. The blue LED should blink slowly. If WIDI does not power from RD-2000's MIDI OUT, use an externally powered **CME WIDI Jack + DIN-5 cables** instead.
- Connect only one app/device to WIDI at a time. Optionally use the official CME WIDI app to update firmware / configure peripheral mode.

RD-2000 specs: https://www.roland.com/global/products/rd-2000/
CME start guide: https://www.cme-pro.com/widi-master-start-guide-bluetooth-midi/
CME adapter: https://www.cme-pro.com/widi-master/

## Keyboard configuration

1. On RD-2000: `MENU → SYSTEM → Program Control Channel` = **16** (or choose another channel in the iPhone app and match the keyboard).
2. Press `WRITE`, confirm, and save System settings.
3. Ensure you are working with **Programs**, not *Scenes*. The app transmits Program Change, not Scene recall.

Roland instructions: https://support.roland.com/hc/en-us/articles/30119985214875-RD-2000-How-to-Recall-Programs-via-MIDI

## Build and install on your iPhone

1. On a Mac, install Xcode 15 or newer.
2. Open `RD2000ProgramFinder.xcodeproj`.
3. Select the `RD2000ProgramFinder` target → **Signing & Capabilities**. Choose your Apple Team (a personal team may work for development), and change the Bundle Identifier to a unique value.
4. Connect your iPhone via cable or Xcode's paired-device workflow and select the physical iPhone as the run destination.
5. Press **Run**. Approve Bluetooth permissions on first launch; trust the developer/developer mode if iOS requests.
6. For long-term distribution or multiple phones, configure Apple Developer signing/TestFlight. A free personal development provisioning profile may expire and require reinstalling.

## First connection in the app

1. Power the WIDI Master and enable iPhone Bluetooth.
2. Launch RD-2000 Finder; tap **Connect**.
3. Tap **Scan for BLE MIDI devices** and select the adapter. On iOS 16+, a previously paired adapter may reconnect automatically and appear in the outputs list without scanning.
4. Select the actual **WIDI** destination under **Choose MIDI output destination**. Do not select an unrelated MIDI app/device.
5. Confirm the Program Control Channel in the app is **16** to match the RD.
6. Test Program **A-01** and **A-02** at low volume. Tap a row to transmit the command. The status line confirms *MIDI was sent*, not that the keyboard acknowledged it.
7. Long-press or swipe left on a row to edit name/memo/keywords or favorite it.

## Search and backup

- Search matches **Program slot**, **name**, **memo**, **tags**, with case/diacritic-insensitive matching.
- The catalog always includes all **300** slots, A-01 through O-20. Current custom names are **not read automatically** from the piano. You assign them once in the app and can export/import a catalog JSON file.
- Use `program-catalog.html` on iPhone/computer to organize names in a browser before building the native app. It also contains **experimental** direct Bluetooth MIDI support in Bluefy (iOS) and desktop Web MIDI over USB. Its exported `RD2000-Programs.json` is compatible with the native app's **Import**.
- The browser version CAN attempt to transmit MIDI: **experimental** direct GATT BLE-MIDI in the [Bluefy iOS browser](https://apps.apple.com/us/app/bluefy-web-ble-browser/id1492822055) or Web MIDI in Chrome desktop with USB MIDI. It has **not been hardware tested**, and iPhone Safari does **not** support Web Bluetooth. The HTML file must be hosted at an **HTTPS URL** for Web Bluetooth; a local `file://` URL or ChatGPT preview is not a reliable connection environment. A simple hosting path is GitHub Pages: upload `program-catalog.html` as `index.html` in a Pages-enabled repo, then open the https://username.github.io/... address inside Bluefy. Prefer the native app for stage reliability.
- Export regularly to keep a backup. The browser stores data in local browser storage until export, which may be cleared by the browser.

## Exact MIDI mapping

For slot index `i = (bank letter A...O index) * 20 + (slot 1...20 - 1)`:
- Bank Select MSB CC0 = **84**
- Bank Select LSB CC32 = `64 + floor(i / 128)`
- Program Change byte = `i % 128` (**0-based** MIDI byte, NOT Roland's 1-based printed PC number)
- All three events use **MIDI channel 16** by default (status `0xBF`, then `0xCF`).

Examples:

| Slot | index | MSB | LSB | Wire PC |
|---|---:|---:|---:|---:|
| A-01 | 0 | 84 | 64 | 0 |
| A-12 | 11 | 84 | 64 | 11 |
| G-08 | 127 | 84 | 64 | 127 |
| G-09 | 128 | 84 | 65 | 0 |
| O-20 | 299 | 84 | 66 | 43 |

Official sound list: https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf
Apple BLE/CoreMIDI docs: https://developer.apple.com/documentation/coremidi/midi-bluetooth

## Troubleshooting

- If the adapter isn't found: ensure WIDI blue LED is blinking, Bluetooth permission granted, not held by another app/device; update WIDI firmware.
- If adapter appears but no MIDI output: tap Refresh MIDI outputs; disconnect/reconnect the BLE adapter and retry; verify it is in BLE peripheral mode.
- If MIDI is sent but keyboard doesn't change: verify **both adapter plugs**, RD MIDI IN, Program Control Channel on keyboard and app, and that your RD program setup has been saved.
- If wireless connection drops in a live venue: leave a fallback method (RD front panel) ready, test in rehearsal, and avoid relying solely on BLE.

## Scope and limitations

- Controls **Programs only**, not Scenes or tones independently.
- Names/memos edited here do **not** rename names on RD-2000.
- Not a readback librarian: the app does not verify whether an RD Program actually changed, because standard Program Change has no acknowledgment.
- Bluetooth compatibility with the physical instrument and actual Xcode compilation still need user-side testing; compiled iOS binaries cannot be built in this environment.
- Does not require a server or Wi-Fi once the native app is installed.

## Browser Bluetooth MIDI implementation (experimental)

The browser uses the standard BLE MIDI service UUID `03B80E5A-EDE8-4B33-A751-6CE34EC4C700` and characteristic UUID `7772E5DB-3868-4112-A1A9-F2669D106BF3`, and writes a timestamped BLE MIDI packet containing the CC0, CC32 and PC messages. One packet keeps the bank selection and Program Change in order, under the normal 20-byte GATT MTU. Web Bluetooth is NOT available in iPhone Safari. On the iPhone, Bluefy is one third-party Web Bluetooth browser option, but connection with this specific adapter has **not** been verified yet.

Bluefy: https://bluefy.app/guide.html
BLE MIDI documentation: https://docs.silabs.com/bluetooth/2.13/bluetooth-code-examples-applications/midi-over-ble
