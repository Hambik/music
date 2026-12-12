# Validation and release checklist

## Automated/static checks
- [x] Program address mapping checked for 300 unique slots and 5 Roland reference examples (`python tests/test_mapping.py`).
- [ ] Xcode compilation on macOS (not available in the build environment used for initial implementation).
- [ ] iOS simulator UI checks (not equivalent to physical BLE MIDI).
- [ ] JSON import/export round-trip across browser and native app using a real device.

## Physical smoke test
1. Connect WIDI Master large half to RD-2000 MIDI OUT and smaller half to RD-2000 MIDI IN, respecting MIDI jack labels. Confirm adapter powers up. If not, use externally powered WIDI Jack.
2. Backup the RD-2000 settings and assign distinct recognizable sounds to A-01, A-02, G-08, G-09 and O-20.
3. Set Program Control Channel to 16 in RD-2000 System settings, save via WRITE, select 16 in the app.
4. Establish BLE connection in iOS app and choose the WIDI MIDI output destination.
5. At low instrument/audio volume, recall A-01 then A-02; physically verify on the RD-2000 screen.
6. Test G-08 -> G-09 boundary and O-20 to catch bank errors.
7. Change to an unmatched channel intentionally: ensure the user-facing status is 'MIDI sent', not 'activated'; restore the channel.
8. Search by memo and tags, favorite, restart app, verify persistence.
9. Export JSON, reset catalog, import JSON and verify restoration.
10. Unplug or power-cycle BLE adapter while app is open; verify disconnect and recovery.
11. Test a 30-minute rehearsal under performance conditions; test front-panel fallback.

## Web Bluetooth experiment
- [ ] Deploy browser file on a HTTPS page in Bluefy on iPhone.
- [ ] Confirm WIDI GATT service/characteristic is discoverable and writable.
- [ ] Confirm correct BLE MIDI packet framing and successful Program recall.
- [ ] Test reconnect and browser local storage behavior.

## Important
The project is a **device-test candidate**, not a certified stable live-performance controller. The code has not been compiled through Xcode here and the Bluetooth link has not been exercised with the user's RD-2000.
