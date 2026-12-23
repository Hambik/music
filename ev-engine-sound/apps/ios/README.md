# EV Engine Sound – iPhone diagnostic app

SwiftUI / Network.framework / CryptoKit. No CAN commands, no audio playback and
no Tesla authentication. Receives only signed UDP diagnostic snapshots. Key is
held in memory; the receiver locks to the first authenticated stream and drops
duplicate/out-of-order packets. A local 150 ms watchdog blanks the readings
after silence. App entering the background stops the receiver.

## Mac / iPhone bench test (no vehicle)
1. Install Xcode and XcodeGen on the Mac (e.g. `brew install xcodegen`).
2. Run `xcodegen generate` here and open `EVEngineSound.xcodeproj`.
3. Select a simulator or connected iPhone and your signing team. Run the test
   scheme (contains a deterministic Python-generated packet).
4. On the iPhone, open Settings → Wi-Fi → connected network → IPv4 Address;
   use the same trusted private network as the Mac/Linux bridge.
5. From the repository's `ev-engine-sound` directory on the bridge machine:

       python3 -m core.telemetry.bridge --generate-key session.key
       python3 -m core.telemetry.bridge --demo --dest PHONE_IPV4 --key-file session.key

   Read the key locally and paste it into the app. Tap Listen and allow local
   network access. Never reuse the public unit-test key; do not publish keys.
6. Confirm speed, brake, pedal and selector; stop the bridge and verify blank
   readings after timeout. To reconnect after restarting the gateway, tap
   Disconnect and Listen again. Change the key for a new field session.

The signed stream is not encrypted: only use on a trusted private Wi-Fi
network. UDP arrival timestamps do not prove end-to-end latency, and a
watchdog cannot identify every delayed packet. The diagnostic-only build
cannot authorize audio. Do not use as a driving display; test with a
passenger or while parked. No external audio output or engine model yet.

Status: Python network loopback and protocol tests run on Linux; this iOS
source requires Xcode on a Mac for build/signing, simulator and device tests.

## Original engine lab (bench only)

Open the Engine lab from the main screen to test synthetic AMG-style profiles
with start/stop, throttle, neutral rev, brake, automatic or manual gear
shifts, live RPM and preview volume. No network input can activate it. C core:
`../../core/powertrain/bench.c`. Audio fidelity is provisional, not real AMG recordings.

On the actual Mac run `bash check-mac.sh` to generate the project and build
against the installed iOS Simulator SDK. Pass an available simulator
destination to run XCTest, e.g. `bash check-mac.sh 'platform=iOS Simulator,name=iPhone 17'`
only if that simulator is installed. For physical iPhone deployment select
a signing team in Xcode. Build/signing and audio route must be tested on Mac/iPhone.

## Free telemetry path (2026-12-23)

See [Model Y roadmap](../../research/model-y-telemetry-roadmap.md) and
[Mac BLE probe instructions](../../research/ble-mac-test.md). The Mac probe
uses the Vehicle Monitor role; no real pedal inputs or motor RPM are available
in its DriveState schema. The Phone sensors diagnostic screen estimates speed
using Core Motion and GPS; actual pedal positions remain unavailable. This
screen is independent of CAN and audio, and does not yet consume BLE data.
