# Phone-only setup: iPhone + Yamaha MD-BT01

This experimental route requires **no Xcode and no computer**. It uses **Bluefy Web BLE Browser**, the Yamaha MD-BT01, and an HTTPS-hosted page.

## Open the app on iPhone

If this repository uses GitHub Pages deployed from main branch / repository root, the URL is:

https://hambik.github.io/music/rd2000-program-finder/phone.html

Open that URL **inside Bluefy**, not Safari. If it shows 404, check GitHub repository Settings → Pages for the publishing source; do not disrupt the music site's existing Pages configuration.

Install Bluefy: https://apps.apple.com/us/app/bluefy-web-ble-browser/id1492822055

## Preparation

1. Insert the Yamaha MD-BT01 into the RD-2000 MIDI IN and MIDI OUT terminals according to the arrows in Yamaha's manual. MIDI OUT supplies power; MIDI IN receives program selection commands.
2. Power up the RD-2000 and check the MD-BT01 indicator.
3. On the keyboard, MENU → SYSTEM → Program Control Channel = 16, then press WRITE and confirm. OFF disables external MIDI Program recall.
4. Enable iPhone Bluetooth and open the web page in Bluefy.

## First connection and test

1. Tap **Connect Bluetooth MIDI** and select MD-BT01 from the picker.
2. If the adapter does not appear, try **Scan all devices** and choose it manually.
3. Confirm the on-screen **Connected** indicator.
4. Tap Program A-01, then A-02. Look at the physical RD-2000 display and verify it actually switched.
5. The webpage's "Sent" confirmation means only that its Bluetooth write completed; there is no acknowledgment from the RD-2000.

## Using the app

- Tap a large Program row to **send** its Program Change to the RD-2000.
- Tap the **pencil** button to edit its searchable name, memo and tags.
- Tap **star** to make a favorite. Search works on slot, title, memo and tags.
- **Export JSON** regularly; **Import JSON** restores it.
- Labels are stored locally in Bluefy browser storage. They are not imported from the RD-2000 and not synced to GitHub.
- For a show, keep Bluefy open in the foreground. Do not rely on this experimental setup as your only patch-switching method until tested.

## Troubleshooting

- Missing Bluetooth API: Bluefy + HTTPS required; standard iPhone Safari cannot use Web Bluetooth.
- Adapter absent: ensure the keyboard is powered on, both plugs are secure, no other app/device is connected to MD-BT01, and Bluefy has Bluetooth permission.
- Connected but keyboard unchanged: Program Control Channel must match the app (default 16), both MIDI ports connected correctly, test A-01 and A-02 with distinct saved sounds.
- GATT write failure: Note the error shown in the connection status. If reconnection fails, tap **Connect** manually. Program selection and name reading have been tested on the actual MD-BT01/RD-2000; the newer Program-name write workflow still needs hardware validation.
- Page 404: verify GitHub Pages deploys the branch and directory containing phone.html.

## Technical notes

BLE MIDI service: 03b80e5a-ede8-4b33-a751-6ce34ec4c700
BLE MIDI characteristic: 7772e5db-3868-4112-a1a9-f2669d106bf3

Program selection sends in order: CC0 MSB 84; CC32 LSB (64 + floor(index/128)); Program Change (index mod 128), where index is 0–299. Channel defaults to 16. Messages are packed with BLE MIDI timestamps.

The page has no external scripts, remote credentials or server-side component.

## References

- Roland: https://support.roland.com/hc/en-us/articles/30119985214875-RD-2000-How-to-Recall-Programs-via-MIDI
- Yamaha: https://usa.yamaha.com/musical-instruments/keyboards/products/accessories/md-bt01/specs.html
- Bluefy: https://bluefy.app/guide.html
- BLE MIDI: https://microsoft.github.io/MIDI/kb/ble-midi-transport-architecture/

**Status:** Code deployed to GitHub repository. Real Yamaha MD-BT01 Bluetooth connection and RD-2000 response need on-device validation.
