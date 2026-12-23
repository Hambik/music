# Highland hardware and transport decision

> Update 2026-12-23: see the [current Model Y BLE-first roadmap](model-y-telemetry-roadmap.md).
> This earlier CAN research is retained as a fallback; do not purchase hardware yet.

> Historical Highland research: the owner has confirmed the actual target is a June 2024 Fremont Model Y. See [current Model Y validation plan](tesla-model-y-2024.md). Candidate telemetry and hardware findings remain unverified.

Target: US-market 2024 Model 3 Performance. No hardware has been purchased,
installed, or tested. This document records research and the decision gates,
not vehicle installation instructions.

## Findings

1. Tesla's [R5 bulletin](https://service.tesla.com/docs/ServiceBulletins/External/CD/CD-20-17-001_Model_3Y_Third-Party_CAN_Bus_Interface_R5.pdf)
   (17 April 2025) documents third-party CAN on the driver-footwell diagnostic
   port for Europe and most Asia-Pacific markets. Its documented CAN data
   includes taxi speed/power-state frame 0x105, not our full drivetrain signals.
   The [SOP8 electrical reference](https://service.tesla.com/docs/Model3/ElectricalReference/index.html)
   covers Fremont 2024–2025 production, but a shared diagram does not establish
   whether the US vehicle's port actually provides our frames.
2. [Scan My Tesla](https://www.scanmytesla.com/adapters) lists a dedicated
   Highland harness and [Enhance Auto](https://www.enhauto.com/blogs/all/front-vs-console-installation-of-the-commander)
   identifies a Highland-specific front connection. This is credible evidence
   of a commercially used access route. Its exact bus, connector, region and
   accessible messages must still be established for this car. A matching plug
   is not proof of compatibility.
3. [Model3CAN.dbc](https://github.com/joshwardell/model3dbc) (inspected file blob
   2e030e798dc32b076794e2f57e36d620e3d4775a) has candidate 0x118/0x257 status and
   speed as well as 0x108/0x186 rear/front axle torque and axle speed. These
   are not engine RPM and are not a Highland validation; check quality,
   counters, checksums, sign, units, actual periods and reference measurements.
   The new audit tool reports candidate axle ranges and raw quality bit without
   assuming its meaning.
4. [Tesla's owner manual](https://www.tesla.com/ownersmanual/model3/en_us/GUID-7A85FB6B-9DF6-4C55-A2F9-793207E48E9D.html)
   describes USB playback from flash storage, and Bluetooth for other devices.
   It does not document a low-latency wired phone audio input. For realistic
   responsive sound, benchmark Tesla Bluetooth first; independent wired cabin
   speaker/audio interface is the alternative. No vehicle speaker modification.

## Hardware paths — no orders or installations yet

| Path | Evidence | Decision |
|---|---|---|
| Contactless classic-CAN probe + USB-CAN + Linux host | [CSS A032](https://www.csselectronics.com/products/contactless-can-bus-reader-adapter) uses inductive pickup with no electrical CAN connection; 5 kbps–1 Mbps, 10–30 V separate power, does not support CAN FD; listed €75 excluding tax/duty. | Preferred conditional on confirming classic CAN and a safe access method. Use independent protected power, and a professionally assembled/bench-tested setup. |
| Contactless reader in US | [Technoton CANCrocodile](https://jv-technoton.com/products/contactless-readers/cancrocodile/) is listen-only by design; [Copperhill](https://copperhilltech.com/cancrocodile-contactless-can-bus-reader/) lists a $69.95 generic unit with separate power and CAN output. | Alternative; check exact connector, output and power specification with vendor. No claim of Highland plug-and-play. |
| Professional permanently silent USB receiver | [Kvaser 4xCAN Silent](https://kvaser.com/product/kvaser-usbcan-pro-4xcan-silent/) is hardwired to never transmit, supports CAN FD, but is EOL and listed $1,487. [Kvaser explanation](https://kvaser.com/knowledge-base/how-is-the-kvaser-usbcan-pro-4xcan-silent-hacker-proof/). | Ask vendor for supported replacement if CAN FD or direct tap is required. Confirm electrical isolation, termination and vehicle compatibility before any connection. |
| Downstream USB-CAN (behind contactless probe) | [CFUC-ISO](https://www.lectronz.com/products/isolated-usb-can-fd-adapter-cfuc-iso) exposes native Linux gs_usb SocketCAN; supports isolation, classic CAN and FD. [CANsub.2](https://www.csselectronics.com/pages/can-bus-hardware-products) provides isolated CAN FD ports, €350; [SocketCAN daemon](https://canlogger.csselectronics.com/cansub-intro/software-tools/socketcan/) requires vendor installation files. | Either downstream-only, never directly on vehicle wiring unless permanent hardware silence separately proven. Verify probe output electrical match and termination; CANsub offers a supported vendor path. |
| Scan My Tesla adapters, OBDLink MX+, CANserver, Commander | [tesLAX](https://teslax.app/supported-hardware/) supports Panda Wi-Fi streaming; [S3XY-candump](https://github.com/tumik/S3XY-candump) tested its forwarding on a 2022 Model 3. | Useful evidence, but none demonstrated to meet our physical no-transmit requirement for the Highland. Do not install or enable them under this project's safety policy. |

Contactless classic-CAN probe cannot read CAN FD. If the relevant Highland
bus is FD, stop and use the professional receive-only FD path, not a guess.
Even a passive probe installation must not disturb harness routing, restraint
systems, connectors or vehicle electrical behavior. No disassembly or wiring
instructions are supplied. Ask a qualified automotive/EV specialist to verify
the right access method, install if appropriate, and bench-confirm silence.

## Architecture

Vehicle broadcast CAN → physically one-way pickup or hardware-silent interface
→ local Linux SocketCAN gateway → normalized authenticated unicast UDP
→ iPhone diagnostic listener. No cloud, CAN transmit calls, Tesla account,
vehicle commands, client-to-gateway control API or factory speaker control.
Car and phone receive path stay independent from virtual powertrain.

The source clock is kernel receive timestamp (not vehicle ECU timestamp);
old kernel-queued frames are discarded. Source samples go stale at 150 ms;
iPhone uses its separate monotonic 150 ms watchdog. This is not a measured
end-to-end latency or a guarantee against all network delays/replays. UDP has
no automatic retransmission; packet sequence rejects reordering/duplicates.
HMAC verifies local session key possession, not a certified safety identity;
telemetry is not encrypted. Use trusted private Wi-Fi only. No sound can be
authorized by these diagnostic packets.

## Validation stages

1. Run all Python tests and loopback/demo. Develop iPhone build in Xcode;
   use fake data only. Device must lose readings after bridge disconnect.
2. Specialist identifies correct vehicle bus, classic/FD, electrical
   requirements and safe access (no probe selected until confirmed).
3. With a verified **already configured** hardware-silent SocketCAN receiver,
   collect short parked and professional controlled-motion captures locally.
   See tesla-highland.md; no computer interaction by driver.
4. Compare to measured reference values. Confirm both required messages and
   update periods/counters; identify differences rather than assuming data.
   Audit uses candidate decode and does not certify correctness.
5. Measure time from known physical input to local gateway reception, phone
   receipt/DSP output and cabin sound via an independent synchronized
   measurement setup. Target 50 ms overall, report p50/p95/p99 and dropouts.
   Bluetooth buffering may exceed that budget; USB Tesla media is not live
   audio input. Independent wired audio is the performance fallback.
6. Review vehicle-specific map and audio watchdog before enabling live audio.
   No raw vehicle captures, pairing credentials or VINs in source control.

## User input required before hardware validation

Confirm whether an existing Tesla-specific telemetry device is already
available. Otherwise arrange a qualified Highland installer/technician to
identify safe bus access and verify whether it carries classic CAN or CAN FD.
A budget/approval for the selected hardware is needed after that check.

## Alternative telemetry routes

[Tesla Fleet Telemetry documentation](https://developer.tesla.com/docs/fleet-api/fleet-telemetry)
specifies 500 ms collection buckets before delivery to a remote server, with
per-field emission intervals/change filtering. That alone exceeds our 50 ms
audio target before network/audio buffering. Fleet is not our live source.
Ordinary phone IMU/GPS cannot reliably reconstruct the accelerator/brake or
gear selector, so it is not an equivalent replacement. Neither alternative
is implemented as an audio-authorizing path.
