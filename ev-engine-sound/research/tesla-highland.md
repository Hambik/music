# Tesla Model 3 Performance Highland — telemetry validation

> Update 2026-12-23: see the [current Model Y BLE-first roadmap](model-y-telemetry-roadmap.md).
> This earlier CAN research is retained as a fallback; do not purchase hardware yet.

> Historical Highland research: the owner has confirmed the actual target is a June 2024 Fremont Model Y. See [current Model Y validation plan](tesla-model-y-2024.md). Candidate telemetry and hardware findings remain unverified.

Target: US-market 2024 Model 3 Performance. This is a **diagnostic-only**
prototype, not validated on the actual car, and does not produce sound yet.

## Evidence and candidate signals

Tesla's April 2025 [Third-Party CAN Interface R5](https://service.tesla.com/docs/ServiceBulletins/External/CD/CD-20-17-001_Model_3Y_Third-Party_CAN_Bus_Interface_R5.pdf)
documents the third-party interface for specified European/Asia-Pacific vehicles,
not a blanket US Highland guarantee. Do not assume the US diagnostic socket
exposes this bus. [Scan My Tesla adapters](https://www.scanmytesla.com/adapters)
lists a Highland-specific harness. This is evidence for a candidate access
method, not verification of silent operation or a recommendation to install it.

The community [Model3CAN.dbc](https://github.com/joshwardell/model3dbc)
describes these candidate VehicleBus fields, not confirmed Highland-specific:

| Message | Field | Mapping | Published nominal cycle |
|---|---|---|---|
| 0x118 | DI_accelPedalPos | bit 32, 8 bits; raw / 250 normalized, 255 unavailable | 10 ms |
| 0x118 | DI_brakePedalState | bit 19, 2 bits; 0 off, 1 on, others invalid | 10 ms |
| 0x118 | DI_gear | bit 21, 3 bits; 1 P, 2 R, 3 N, 4 D | 10 ms |
| 0x257 | DI_vehicleSpeed | bit 12, 12 bits; raw * 0.08 - 40 km/h; 4095 unavailable | 20 ms |

Candidate torque frames 0x108 (rear) and 0x186 (front) report *axle*
speed/torque, not combustion engine RPM. Do not confuse them with synthetic
RPM. The offline audit decodes candidate torque and axle speed ranges only. They are not used in the audio/telemetry authorization path.
The source has rolling counters and checksum fields; their behavior and
verification rules have not been established for this car.

## Phase 1: bench

Run from the project directory with Python 3.10+:
    python -m unittest discover -s tests -v
    python -m core.telemetry.tesla --demo

The JSONL output is a normalized 50 Hz stream (deterministic, not real-time
in replay). It is diagnostic-only; audio_allowed is always false.
Pedal is 0–1, speed is signed m/s, brake is boolean, selector P/R/N/D.
Each signal expires after 150 ms; invalid inputs are null. Source timestamps
use a monotonic local clock and are not portable across processes.
A future receiver must use its own receipt clock to detect transport silence.

## Phase 2: professional vehicle validation

Use a compatible, electrically isolated receive-only CAN interface with
transmission physically disabled, independently verified on a bench. Generic
OBD adapters may transmit or acknowledge traffic; software receive-only is
not sufficient. Do not connect anything until the exact connector/bus and
electrical compatibility are confirmed by an automotive specialist.
No vehicle wiring changes, diagnostic requests, wakeups or control commands
are part of this project.

Once the specialist provides an already configured silent Linux SocketCAN
interface, run a read-only diagnostic capture (the flag is an attestation,
not a safety mechanism):
    python -m core.telemetry.tesla --interface <verified-interface> --hardware-listen-only-confirmed --capture-jsonl private-capture.jsonl --inventory-json private-inventory.json

Do not commit capture files. Capture contains time and shortlisted status/speed/taxi/axle frames; keep it local. Inventory contains only IDs and counts. Stop on abnormal vehicle behavior.
Do not operate the computer or phone while driving. Use a parked stationary
test for selector/brake and professional controlled testing for movement,
with an independent observer using appropriate reference measurements.

Replay: python -m core.telemetry.tesla --replay private-capture.jsonl

Offline audit: python -m core.telemetry.audit private-capture.jsonl

See [hardware and transport decision](highland-hardware-and-transport.md)
and [iPhone diagnostic app](../apps/ios/README.md).

Validate field ranges, sign, selector mapping, brake, pedal, update rates,
gaps, counters and checksums against reference data across vehicle states.
Measure source latency independently (receipt timing alone cannot establish
end-to-end latency); live software output is nominal 50 Hz, not a hard
real-time guarantee. Confirm disconnect, malformed input and stale data mute
in the eventual audio client. Do not enable audio from this candidate mapping
until validation succeeds and the safety gate is explicitly reviewed.

## Phase 3: iPhone

After confirming the interface, choose a BLE/Wi-Fi transport with measured
latency and no CAN transmit path. Carry the normalized schema into the
portable virtual powertrain; implement independent receiver watchdog, mute,
volume limit, then measure wired vs Bluetooth cabin audio latency. No
integration with the factory pedestrian warning speaker.

The authenticated bridge can combine streaming with local capture/inventory:
```sh
python -m core.telemetry.bridge --interface VERIFIED_INTERFACE --hardware-listen-only-confirmed --dest PHONE_IPV4 --key-file session.key --capture-jsonl private-capture.jsonl --inventory-json private-inventory.json
```

An existing private timestamped classic CAN candump log can be imported
without connecting a vehicle, preserving one explicitly chosen bus:
```sh
python -m core.telemetry.import_candump private-candump.log private-capture.jsonl --interface can0
python -m core.telemetry.audit private-capture.jsonl
```

## Owner checklist and analog brake follow-up (2026-12-22)

- From the parked car's Controls > Software screen, provide the firmware
  version and model/trim; give build month/year from the driver-door
  certification label. Redact the VIN, QR codes, address and account details.
- Pair the phone with Tesla Bluetooth media and try the cockpit while parked.
  This independently checks the cabin-audio route, not actual CAN latency.
- Ask a Highland-qualified EV technician to confirm the front vehicle network
  access point on this US-market build, bus type (classic CAN or CAN FD),
  bitrate(s), and whether accelerator, brake state, selector and speed are
  broadcast there. Request a hardware-enforced passive capture only, with
  no transmit, ACK, diagnostic requests or modification to vehicle safety
  systems. Do not buy or plug in an adapter before the technician confirms it.
- There is commercial evidence for a Highland front access harness from
  [Scan My Tesla](https://www.scanmytesla.com/adapters) and
  [Enhance Auto](https://www.enhauto.com/pages/commander), but neither
  establishes passive silence for their active products or confirms every
  needed message on this particular US build.
- Official [Fleet Telemetry fields](https://developer.tesla.com/docs/fleet-api/fleet-telemetry/available-data)
  include PedalPosition, BrakePedal, BrakePedalPos (measured master-cylinder
  pressure), VehicleSpeed and Gear. The 500 ms collection window and per-field
  filtering make Fleet unsuitable as the low-latency audio control source.
- The reviewed community DBC (blob 2e030e798dc32b076794e2f57e36d620e3d4775a)
  has the candidate brake state but no verified analog master-cylinder
  pressure mapping. A boolean is not pedal percentage. Leave analog pressure
  unavailable until verified; do not treat missing data as zero or invent
  a scaling factor. The current authenticated v1 schema remains diagnostic only.
  A later validated pressure field needs explicit units, measured range,
  calibration, validity/freshness and its own independent age; vehicle
  brake pressure is not necessarily proportional to pedal travel.
- A first short technician-provided private timestamped capture and annotated
  reference observations should establish signal availability, before deciding
  hardware or enabling any sound from CAN. Do not share full VIN or unfiltered
  records containing private identifiers in a public repo.

Once access and silence are confirmed, choose the receiver using
[the hardware decision](highland-hardware-and-transport.md). The contactless
A032 only supports classic CAN. A direct CAN FD interface must be permanently
hardware-silent, not merely software-configured silent. No CAN hardware
purchase or installation has been approved or tested.
