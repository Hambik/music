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

Tesla candidate telemetry decoder, synthetic replay and Linux receive-only diagnostic monitor implemented. Target: 2024 Model 3 Performance (Highland, US). Vehicle mapping and hardware remain unverified; no audio engine or iPhone client yet.

See [Highland validation plan](research/tesla-highland.md) for setup constraints, candidate signal evidence and test commands.
