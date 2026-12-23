# EV Engine Sound

Real-time virtual combustion engine audio for electric vehicles, initially targeting Tesla. Audio-only simulation; never controls vehicle propulsion.

## Architecture

Telemetry source → normalized pedal/speed/brake/gear → virtual powertrain → phase-continuous engine DSP → audio output.

Keep the powertrain and DSP portable across desktop, iOS and embedded targets. Store engine profiles as versioned JSON with firing sequences, RPM limits, gear ratios, and eventually measured RPM/load-dependent harmonic amplitude and phase data.

## Roadmap

1. Desktop simulator with manual throttle, speed, virtual gear changes and live audio. Start with AMG GT R M178 and SL 63 M177 profiles; later add SLS M159, Ferrari flat-plane V8 and Lexus LFA V10.
2. Analyze licensed or owner-provided recordings with STFT and RPM-synchronous order tracking; distinguish measured profiles from synthetic estimates.
3. Add simulator telemetry and automated tests for RPM continuity, shift hysteresis, audio clipping and latency.
4. Validate Tesla model/year-specific telemetry with a hardware-enforced listen-only CAN interface. No CAN transmissions or vehicle control commands. Confirm actual signal IDs, update rates and units before integration.
5. Native iOS or embedded audio client; measure end-to-end latency. Target under 50 ms with wired audio, not a verified benchmark.
6. Optional independent exterior speaker, subject to applicable noise and safety requirements. Never replace, mute, bypass or interfere with the factory pedestrian warning system.

## Safety and privacy

Default to muted on startup, stale or invalid telemetry, and disconnect. Provide independent mute and volume limits. Do not modify vehicle control systems. Do not publish VINs, credentials, raw personal telemetry or copyrighted recordings. Vehicle installation requires appropriate professional validation.

## Status

Target: US 2024 Model Y Dual Motor Standard (Fremont, June 2024). Planned firmware 2026.44.25.2. Diagnostic candidate decoder,
synthetic replay, hardware-gated Linux receive-only monitor, capture audit and
candump import, authenticated local UDP bridge, and iPhone SwiftUI receiver
source implemented. Python telemetry tests and loopback have passed. Xcode
build/device tests require a Mac; vehicle mapping and hardware remain
unverified. Live audio remains disabled.

- [Confirmed Model Y target and validation plan](research/tesla-model-y-2024.md)
- [Historical Highland validation plan](research/tesla-highland.md)
- [Historical hardware and transport research](research/highland-hardware-and-transport.md)
- [iPhone app build and bench test](apps/ios/README.md)
- [AMG source research, rights and normalization](research/audio/amg-sources.md)

Real 2018 GT R source recordings located and normalized in private temporary
working storage. The acquisition and deterministic normalization scripts are
included; copyrighted/licensed sounds themselves are not distributed.
R232 SL63 exact source acquisition and both vehicles' rights-cleared runtime
sound bank remain open.

Run from this directory:

```sh
python -m unittest discover -s tests -v
python -m core.telemetry.tesla --demo
python -m unittest discover -s tools -p 'test_*amg*py' -v
```

The audio tests require FFmpeg with libsoxr, NumPy and SciPy; see the audio
research document. No vehicle data, private pairing keys or licensed audio
should be committed.

## Original engine lab (bench preview only)

Independent C11 powertrain and procedural DSP, with SwiftUI start/stop, throttle,
brake, neutral rev, automatic/manual gear changes, RPM and volume. No TeslaSound
recordings, code or visual assets copied. No real CAN audio authorization.
Model parameters and sound are provisional, not measured AMG audio.
See [benchmark](research/teslasound-benchmark.md) and [Mac build](apps/ios/README.md).

Portable C test:
```sh
cc -std=c11 -Wall -Wextra -Werror -O2 core/powertrain/bench.c tests/test_bench.c -lm -o /tmp/ev-bench-test && /tmp/ev-bench-test
```
