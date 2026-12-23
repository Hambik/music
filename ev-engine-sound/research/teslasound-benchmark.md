# TeslaSound reference and original engine lab

Reviewed public product descriptions and terms, December 22, 2026. No audio
was recorded/extracted or source code copied. TeslaSound is an independently
owned proprietary service: [About](https://teslasound.io/about.html),
[Explore](https://teslasound.io/explore.html), [FAQ](https://teslasound.io/),
[Terms](https://teslasound.io/terms.html), [Content](https://teslasound.io/content.html).
The publisher says its audio is synthesized rather than recorded, and reserves
rights to copying/reproduction. Written permission would be required to use
its actual audio in this project; it would not be a verified real AMG sample.

| Capability | TeslaSound public description | Our original engine lab |
|---|---|---|
| Engine start/stop and idle | Yes | Yes; simulated run/stop and fade |
| Standstill rev, variable throttle | Hold Rev and test-drive pedal depth | Continuous sliders, free-rev neutral |
| Brake | Simulated graduated pedal | Continuous brake input |
| RPM/speed | GPS speed on road | Bench speed/RPM from independent model |
| Automatic up/down shifts | Ratios and load-aware shift points | Bench shift thresholds and hysteresis |
| Manual up/down shifts | Pro controls and steering scroll/media shortcut | On-screen buttons; guarded downshift; no car control |
| Sound tuning | Character/intensity/crackle etc. | Conservative preview level; additional sound shaping planned |
| Real telemetry | GPS, inferred load; vendor reports about 0.5–1 s car response | Direct CAN is a future gate; diagnostic receiver remains muted |
| Real audio | Procedural live synthesis | Original portable C DSP, no borrowed recordings or coefficients |

## Engine lab status

GT R profile uses published [2020 MBUSA GT R gear ratios, final drive and
redline](https://media.mbusa.com/news/2020-mercedes-amg-gt-r-and-gt-r-pro-coupe).
SL 63 uses dealer-published [2023 nine-speed MCT
ratios](https://www.fjmercedes.com/mercedes-amg/sl/2023-roadster/); its final
drive 3.1, both idle setpoints, rolling radii, shift policy and acceleration
model are explicitly provisional tuning parameters. Both profiles use an
abstract crossplane-like V8 pulse texture, no claimed exact AMG firing order,
measured acoustics or verified redline for the SL 63. No claim of realistic
performance, audio fidelity or vehicle speed accuracy.

The C model couples speed, engine RPM and gear, prevents over-rev downshifts,
reduces drive force and engine load during simulated shifts, supports neutral
rev and brake, and publishes smoothed low-level oscillator output. Audio
rendering never consumes CAN or network messages. The native preview stops
on leaving the bench, background/inactive state and audio interruptions.
Real Tesla audio remains disabled until mapping, latency and safety validation.
