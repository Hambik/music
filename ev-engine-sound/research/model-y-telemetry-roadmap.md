# EV Engine Sound — Model Y telemetry research and decision (2026-12-24)

**Current target:** US-market pre-Juniper Tesla Model Y, Dual Motor AWD, Fremont,
June 2024; owner plans 2026.44.25.2. No CAN hardware owned (iCarsoft MB4 is a
Mercedes diagnostic scanner, not our passive receiver). Older Highland notes
are historical research, not vehicle-specific installation instructions.
No live data or firmware-specific behavior has been verified.

## Decision: free first

1. Direct local BLE using Tesla's authenticated vehicle protocol; enroll ONLY
   the Vehicle Monitor key role with the owner present and NFC approval.
2. Measure drive-state round-trip times and actual field presence on the Mac.
   No cloud API or CAN hardware is required for this trial.
3. Add native iPhone motion and location diagnostics, then fuse fast
   longitudinal acceleration with slower vehicle speed/drive power.
4. Evaluate latency, signal quality and sound realism in a controlled test
   with an observer. Do not enable vehicle-driven audio before validation.
5. Only if insufficient, confirm classic CAN access on this exact build and
   consider inexpensive contactless hardware. No purchase authorized.

## Evidence: competitors

- [TeslaSound.io About](https://teslasound.io/about.html): uses browser GPS
  speed and a live synthesis engine; no CAN interface. Their [FAQ](https://teslasound.io/)
  reports roughly 0.5 s speed response and ~1 s aggressive acceleration/lift
  response in the Tesla browser; phone GPS response ~1.5–2 s. Vendor claims,
  not independent measurements.
- [TesRev Model Y](https://tesrev.com/model-y/): GPS plus phone accelerometer,
  no vehicle integration. [Engine Sounds & Car Dashboard](https://enginesounds.app/tesla-model-y-engine-sound)
  has a similar phone-only mode. This is estimation, not actual pedal data.
- [TDash](https://www.tshareapp.com/en/tdash.html) and
  [DriveCluster](https://apps.apple.com/us/app/drivecluster-for-tesla/id6762794279)
  claim native direct BLE dashboard readings without an OBD dongle.
- [Open-source BLE dashboard](https://github.com/leonzdev/tsla-ble-dash-expo)
  uses native BLE on iOS/Android for speed and shift state.

## Tesla local BLE

- [Official SDK](https://github.com/teslamotors/vehicle-command):
  [protocol roles](https://github.com/teslamotors/vehicle-command/blob/main/pkg/protocol/protocol.md)
  explicitly include Vehicle Monitor (read data only; cannot authorize
  vehicle-state changes). No owner/driver key for our app.
- [Official CLI source](https://github.com/teslamotors/vehicle-command/blob/main/cmd/tesla-control/commands.go)
  implements `state drive` and `add-key-request PUBLIC_KEY vehicle_monitor ...`.
- [DriveState protobuf](https://github.com/teslamotors/vehicle-command/blob/main/pkg/protocol/protobuf/vehicle.proto)
  includes optional speed (integer/float), power, shiftState, timestamp,
  odometer and route fields. Not pedal position, brake pressure or motor RPM.
  Use protobuf presence, not default zeros. Speed/power units and sign must be
  verified against the car UI (convention: mph, kW; negative power implies
  net regeneration, not brake pedal pressure).
- [Python library docs](https://github.com/Teslemetry/python-tesla-fleet-api/blob/main/docs/bluetooth_vehicles.md)
  and [release v1.26.2](https://github.com/Teslemetry/python-tesla-fleet-api/tree/v1.26.2)
  support persistent local BLE and typed drive_state(). Pair defaults to OWNER;
  explicitly request monitor only. Disable wake_if_asleep and keepalive;
  only request data from manually awake vehicle. Do not use cloud routing.
- [Issue 414](https://github.com/teslamotors/vehicle-command/issues/414):
  reported BLE drive state round trip ~270–500 ms (about 2–4 Hz sequential
  polls). Not a measured rate for this car.
- [Issue 472](https://github.com/teslamotors/vehicle-command/issues/472):
  active navigation route can exceed response size, causing long gaps.
  Do not log route contents. Drop invalid/missing samples; abort probe on
  transport failure. Do not infer freshness solely from receipt.

## Motor RPM — owner observation

An EV motor has mechanical RPM (rotor speed); some Tesla CAN monitoring
tools, e.g. [Scan My Tesla](https://www.scanmytesla.com/), advertise drive-unit
RPM, but availability on this vehicle/network is not proven. BLE DriveState
does NOT expose rotor RPM. We do not require it and never substitute it for
virtual combustion-engine RPM. Synthetic rpm is derived from virtual gear
ratios, wheel speed, throttle/load estimate and virtual clutch/shift behavior.
An EV can hold zero rotor RPM while the simulated engine idles. A stationary
pedal press cannot be inferred from motion sensors.

## iPhone sensor fusion

[Apple Core Motion](https://developer.apple.com/documentation/coremotion/getting-processed-device-motion-data)
supports hardware-dependent rates usually >=100 Hz, userAcceleration with
gravity removed and attitude. Request 100 Hz, check timestamps, use a rigid
mount with screen facing rear, project screen-normal forward axis into the
horizontal plane. Use Core Location speed only when valid and recent.
Filter vibration and correct drift with GPS and eventually BLE; no true pedal
percent inferred from motion alone. Vehicle power, grade, drag, mass, cruise
control, regenerative braking and traction interventions complicate inference.
At low speed or stale data, show unavailable rather than fabricate a pedal.
Separate confidence, age, source and estimates from measured values. Do not
reuse the existing CAN v1 schema, which requires actual (!) pedal and brake.
Initial sensor diagnostics have no audio or vehicle Bluetooth.

## Hardware fallback (prices checked 2026-12-22/23)

- [CSS A032](https://www.csselectronics.com/products/contactless-can-bus-reader-adapter)
  EUR75 (~USD80), contactless, classic CAN only, 10–30 V input. No CAN FD.
- [CSS CANsub.2 D025](https://www.csselectronics.com/products/can-fd-usb-interface-ethernet-cansub-2)
  EUR350 (~USD374), Mac USB network interface, Python/WebSocket support.
  Compatible with A032, but the latter still limits capture to classical CAN.
- [Adafruit 12V supply](https://www.adafruit.com/product/798) $8.95 for
  independent stationary bench power. Original total ~$463 before shipping.
- [Copperforge VulCAN](https://shop.copperforge.cc/products/ac41) $40:
  Mac SLCAN receiver alternative, only DOWNSTREAM of physically one-way probe.
  [DB9 terminal adapter](https://www.adafruit.com/product/3123) $2.95.
  A032 + VulCAN + breakout + supply ~$132; bench-test interoperability,
  wiring, termination, throughput, isolation and no vehicle-side transmission.
- [Technoton CANCrocodile](https://copperhilltech.com/cancrocodile-contactless-can-bus-reader/)
  $69.95 alternative, connector/power compatibility not checked.
  [Teltonika ECAN02](https://wiki.teltonika-gps.com/view/ECAN02) around $28,
  vendor only supports own devices; not recommended without bench validation.
- [Geotab HRN-CT26T1](https://support.geotab.com/harnesses/installation/doc/harness-cheat)
  charts list 2019–2024 Model Y; retailer lists 2019–2023 for $32.95.
  Confirm connector and network before use; not needed for a contactless
  installation unless specialist recommends. No active OBD scanner.
- [Tesla diagnostic connector change](https://service.tesla.com/docs/ModelY/ServiceManual/en-us/GUID-1255FAF4-AB26-4104-91E0-132F0AAFF872.html)
  April 2024 onwards DoIP; [official third-party CAN note](https://service.tesla.com/docs/ServiceBulletins/External/CD/CD-20-17-001_Model_3Y_Third-Party_CAN_Bus_Interface_R5.pdf)
  documents non-US regional availability, not guaranteed North America.
- CSS publicly lists generic [Model Y DBC](https://www.csselectronics.com/pages/vehicle-dbc-file-lookup?car=tesla-model-y)
  and [vehicle guide list](https://docs.google.com/spreadsheets/d/1M7dBj_oumeEuTVz-3Iogz7hWaB2OkoI3694XHRszBOM/edit),
  but exact build, classical CAN network and needed fields are not confirmed.
  The vendor has not tested the exact US build. Treat classic 500 kbit/s
  as a hypothesis. Community definitions suggest accelerator level, brake
  switch, torque, axle speed and regen. Brake pressure and cadence remain
  unverified. The hardware cost buys isolation and USB capture. No purchase
  is needed to start. A downstream receiver must acknowledge the isolated
  output when it is the only reader. Keep the vehicle side passive.
- [Fleet Telemetry fields](https://developer.tesla.com/docs/fleet-api/fleet-telemetry/available-data)
  include PedalPosition, BrakePedal and BrakePedalPos (master cylinder
  pressure, not necessarily pedal travel). Cloud/configuration/interval
  limitations make it a poor first choice for real-time audio.

## Offline calibration and cost

[Tesla Dashcam](https://github.com/teslamotors/dashcam) documents embedded
motion data on HW3+ with 2025.44.25 or later. Test an original driving clip
locally. Compare actual accelerator and brake events with acceleration before
tuning estimates. A hill, regen or cruise can break simple acceleration
mapping. Never label estimates as measured pedal travel. See ble-mac-test.md.

[Fleet Telemetry](https://developer.tesla.com/docs/fleet-api/fleet-telemetry)
batches data in 500 ms windows with additional filtering and transport time.
Even with billing credits this is a poor pedal-to-audio loop. BLE request
timings are a separate measurement. Successful responses can repeat stale
values. The pinned DriveState schema has no direct pedals or motor RPM.
Use virtual gears and road speed for V8 RPM independently of EV rotor speed.

## Exit criteria

Parked manual pairing and 30+ valid drive-state reads; field availability,
latency p50/p95, observed update interval and dropouts; no state changes.
Motion-only tests while parked, then controlled driving with passenger logs,
calibration, GPS quality and latency measurement. Validate safe stale-data
behavior, audio route and volume separately. Never expose key, VIN, route,
GPS locations or captures in public repository. No live audio yet.
