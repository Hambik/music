# Mac-only first test — no CAN hardware

The Python probe is a first diagnostic implementation. Its normal mode does
not enroll keys, actuate, wake, use cloud or authorize audio. Pairing mode
does write a single owner-approved **Vehicle Monitor** key; do not substitute
an Owner/Driver phone key. Do not share private key, VIN or capture. Only
while parked, awake, owner in car with NFC key card. No automated driving tests.

From the repository's `ev-engine-sound` directory on the Mac, with Python 3.13+:

    python3.13 -m venv .venv
    source .venv/bin/activate
    python -m pip install -r core/telemetry/requirements-ble.txt

Allow Bluetooth access to Terminal/Python in macOS Privacy & Security if asked.

    python -m core.telemetry.ble_probe --pair --parked

Enter the VIN privately at the local masked prompt; approve only the new
monitor key with physical Tesla NFC card when prompted on the screen.
The key is stored outside the repository in ~/.ev-engine-sound/monitor.pem.
If pairing fails, inspect the car's key list before trying again; do not
delete unrelated phone keys. A new attempt requires a new private key path.
Remove the experimental monitor key in the Tesla's key list if no longer needed.

    python -m core.telemetry.ble_probe --parked --count 30

The output contains only normalized motion candidates and round-trip times, no
route, VIN or raw response. Any failed request stops the session. The report
prints p50/p95 round-trip latency and complete motion sample count to stderr.
No pedal or motor RPM is synthesized. Power is a candidate in kW and speed
interprets Tesla mph; validate against vehicle display. Do not post raw logs.
Only after parked tests pass, agree on controlled movement validation.

To test iPhone sensors independently, generate/build the existing Xcode
project using apps/ios/check-mac.sh. On an actual iPhone, open Phone sensors
(diagnostic) and start while parked. Mount with screen facing rear; no
horizontal mount. Allow motion/location permissions. Phone motion and GPS
fusion are diagnostics only, not actual pedal input or BLE integration.
Xcode build, device sensor rates, BLE pairing and performance still need Mac
and real-device validation. Do not start the engine sound lab while using
diagnostics on a moving car.

## Reading the result

Share only the final summary or error class. Field counts distinguish missing
data from zero. Response gaps include deliberate polling delays and do not
prove that the car refreshed the underlying values.

## Optional offline test with no pairing

With the same virtual environment active, use an original, unedited Tesla
Dashcam driving MP4 from the USB drive. No need to record a new trip.

    python -m core.telemetry.clip_probe "/path/to/original.mp4"

[Official format](https://github.com/teslamotors/dashcam) requires compatible
hardware and software. The reader summarizes motion locally and omits GPS.
Keep the video private. Zero may be a protobuf default. Accelerator units
need checking, brake is a switch, and this cannot provide live data.
