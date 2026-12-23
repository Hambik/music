# Tesla Model Y — confirmed integration target

Owner confirmed US 2024 Fremont-built Model Y, dual motor standard, June 2024 manufacture. Planned firmware 2026.44.25.2 (not yet confirmed installed). No full VIN or label image is retained in the repository.

## Vehicle-specific facts
- [Tesla Model Y electrical reference](https://service.tesla.com/docs/ModelY/ElectricalReference/index.html) places Fremont June 2024 in SOP5, non-structural battery pack, build range 2023-05-23 through 2025-02-23. This is a better documentation target than Model 3 Highland.
- [Tesla Toolbox service manual](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_Y/HTML/en-us/GUID-1255FAF4-AB26-4104-91E0-132F0AAFF872.html) indicates post-April 2024 Model Y supports DoIP via the driver footwell OBD-II interface. DoIP availability does not establish availability of passive drivetrain CAN broadcasts on that same connector.
- [Third-party CAN bulletin R5](https://service.tesla.com/docs/ServiceBulletins/External/CD/CD-20-17-001_Model_3Y_Third-Party_CAN_Bus_Interface_R5.pdf) documents the third-party interface for specific European and Asia-Pacific markets, not a US-market guarantee.
- [SOP5 schematic](https://service.tesla.com/docs/ModelY/ElectricalReference/prog-201/diagram/2023.4_ModelY-SOP5.pdf) diagnostics section identifies a separate CAN breakout path (X179) carrying multiple network categories including vehicle CAN. This is a candidate for specialist verification, not a confirmed connector population or permission to install. No pinout or wiring directions are supplied.
- [Scan My Tesla](https://www.scanmytesla.com/adapters) categorizes legacy Model 3/Y separately from Highland and Juniper, but its listing has an ambiguous 2024 date boundary; request vendor confirmation for this exact Model Y production month before buying any harness.

## First validation
1. Complete firmware update; record installed version. Run phone Bluetooth audio preview in Park.
2. Ask a qualified independent EV automotive network specialist to identify the actual vehicle CAN access, classic/FD protocol, bitrate, and connector/harness compatibility for this build. Check whether access requires any modification; do not disturb safety-related wiring or systems.
3. Request a short timestamped passive capture with a physically hardware-silent receiver, no transmit, no ACK, no diagnostic commands, with reference observations taken while parked or in a professionally controlled motion test. No driver computer operation.
4. Audit candidate accelerator, brake status, speed, gear and axle torque frames; validate counters, timing, units and stale behavior. Seek separately validated analog brake pressure (not assumed linear pedal travel). Until confirmed, pressure unavailable; do not fabricate it.
5. Use our existing bridge and iPhone diagnostic listener for replay before any live audio. No live CAN sound authorization until hardware, mapping, watchdog and latency validated.

The earlier Highland notes are historical research; reusable community candidates/transport code remain diagnostic only and are not asserted to match this Model Y. Do not purchase a Highland harness or plug in a Mercedes diagnostic scanner.
