# AMG sound sources and reproducible normalization

Research and deterministic local processing: **2026-12-22 (Pacific time)**. No downloaded licensed recordings or transformed audio belong in the public source repository. This document is not a licence grant.

## Source decisions

| Source | Match to target | Recording quality and suitability | Decision |
|---|---|---|---|
| [Sonniss GDC 2019](https://sonniss.com/gameaudiogdc/) / Pole Position 2018 Mercedes AMG GT R | Exact GT R C190/M178 platform; actual model and original takes supplied by professional vendor | Two matched dynamic cabin/exterior channels (see details below). Real sound but no labelled steady RPM/load grid | **Acquired and normalized locally**; use for private audio editing only; license confirmation required before in-car playback deployment |
| [Pole Position Mercedes AMG GT R 2018](https://pole.se/product/mercedes-amg-gt-r-2018/) | Exact GT R | Listed $99 spotting / $249 complete, 96 kHz/24-bit, 16 onboard perspectives and synchronized takes including steady RPM, ramps, shifts, engine, exhaust and cabin; complete package also contains DAW sessions | Best candidate for a proper sample bank **after written licensing clarification**; no purchase made |
| [Sonniss GT R listing](https://sonniss.com/sound-effects/mercedes-amg-gt-2018/) | Same Pole Position product | $249, 96kHz/24-bit, advertises 1191 files / 51.09 GB; direct vendor lists 496 / 66 GB, likely different deliverable revisions or counting methods; verify before purchasing | Compare package contents, not a second independent recording |
| Owner-recorded 2023 Mercedes-AMG SL 63 R232/M177 | Exact intended car | User has access to the actual vehicle; professionally recorded dry mic stems and logged RPM/load would be definitive | **Recommended SL 63 acquisition**; input recording needed |
| [Autowizja 2023 SL 63 stock exhaust video](https://www.youtube.com/watch?v=1EjCOEtYdvA) | Exact model/year claimed by uploader | Cold start, stock exhaust, revs, acceleration; streaming reference, edited and not known to be RPM-calibrated | Listen/reference only, request original PCM stems and written rights; do not rip |
| [Mercedes AMG GT X290 2018](https://sonniss.com/sound-effects/mercedes-amg-gt-x290-2018-sports-car/) | Related AMG twin-turbo V8 four-door, not SL63 or GT R | Vendor describes synchronized engine/exhaust/cabin captures, 192 kHz/32-bit float; model and calibration/exhaust mismatch | Optional distinct surrogate only if properly licensed; never label as SL63 |
| [Wikimedia AMG GT with Fi Exhaust](https://commons.wikimedia.org/wiki/File:Mercedes-Benz_AMG_GT_with_Fi_Exhaust_-_engine_and_exhaust_sound_(YouTube_7gjJqa_xtV0).opus) | Unspecified first-gen AMG GT with aftermarket exhaust; not verified GT R or R232 | Lossy 85 kbps audio, altered exhaust, transients | Reject as exact-model source, even if its source license is reusable |
| [Freesound Mercedes long drive](https://freesound.org/people/addiofbaddi/sounds/241719/) | Unknown Mercedes from 2014, before target cars | CC0 48kHz/24-bit multi-mic mix; wrong/unknown model | Reject as reference for exact target audio |

The [Mercedes-Benz USA 2018 GT model guide](https://media.mbusa.com/news/2018-mercedes-amg-gt-family-quick-reference-guide) identifies the GT R's 4.0L biturbo M178. A [2024 filter catalogue](https://content21.blob.core.windows.net/web-hosting/clients/mann-hummel/estore/catalogs/2024/2024%20Mann%20Filter%20Catalog.pdf) identifies the R232 SL63's 177.880 family; model-specific exhaust, intake, valving, gearboxes and cabin filtering prevent interchangeability of M177 and M178 sound samples. No exact R232 SL63 model-specific, clearly reusable commercial/open WAV library was verified in this search. Previously synthesized AMG clips remain synthetic; do not describe them as actual vehicle recordings.

## Free exact GT R acquisition

Sonniss's official GDC archive offers the 2019 audio bundle free for ordinary media project/sound editing. It links Your.org as the official mirror. Instead of fetching the entire 26+ GB bundle, use its [individual GT R folder](https://ftpmirror.your.org/pub/misc/sonniss2019/individual/Pole%20Position%20-%20Mercedes%20AMG%20GT%20R%202018/). Two meaningful recordings from professional take T13 are available; the third file is a window-close Foley sample, not an engine source.

| Original WAV filename (as distributed) | Bytes | Original SHA-256 |
|---|---:|---|
| `mercedes_amg_gtr_t13_onbrd_start_fast_drive_stop_off_interior_DPA4021.wav` | 46,553,958 | `3b837d9b394d6db98272925541942acfbebe016f801a4fc5637a7a58e6219c74` |
| `mercedes_amg_gtr_t13_ext_start_fast_away_by_up_stop_off_wide_AB_MKH8060.wav` | 46,554,402 | `f14bc6f7af838b77671fca4a369d358d907d7e6451fe5aa6b98c0ba1085d79ad` |

### Verification / normalization performed

Both downloaded WAVs probed as signed PCM 24-bit, stereo, 96,000 Hz and 79.757021 s. Filename annotations describe onboard cabin start → fast drive → stop → engine off, and the synchronized external wide-microphone take. They are not per-RPM or calibrated load recordings. No claim of measured RPM from the audio. No MP3 extraction or generation. Dynamic exterior pass contains distance and Doppler, so it is not appropriate as a continuous listener-fixed engine loop.

Processed both clips in the same gain group (one -5.65393 dB scalar on all channels), resampling to 48,000 Hz 24-bit stereo PCM. Originals were retained untouched in private working storage. No limiting, compression, denoising, EQ, pitch shift, downmix or temporal edits; phase relations and relative loudness are preserved. Outputs were reopened and re-measured, confirming 3,828,337 sample frames per file, no near-full-scale output samples, and these levels (4x oversampled estimate, not a certified true-peak meter):

| Output | Original estimated peak (dBFS) | Normalized estimated peak (dBFS) | Normalized RMS (dBFS) |
|---|---:|---:|---:|
| `gtr_t13_exterior.wav` | -0.35 | -6.00 | -34.09 |
| `gtr_t13_cabin.wav` | -12.58 | -18.24 | -37.72 |

The cabin remains quieter on purpose; normalizing both independently would destroy relative perspective level. If only using cabin for a bench sample bank, isolate it in a separate gain group rather than misrepresent sync levels. For audio-only demonstration the T13 clips are useful; for a realistic variable-RPM engine use steady-load/ramp stems plus independent logged RPM and throttle.

### Rights gate (not legal advice)

Current [Sonniss GDC license](https://sonniss.com/gdc-bundle-license/), v2.0 effective August 27, 2026, governs new downloads including old GDC bundles. It permits modification for media projects, does not permit redistribution of raw or re-designed sound effects, prohibits AI development/training use, and excludes supplying sound effects themselves as device/service output rather than a finished project. A runtime EV engine audio generator is closer to that boundary than an ordinary game; **get written confirmation** for private in-car use, later app/device distribution, deterministic RPM-loop preparation and any sample playback. We performed only local deterministic file editing and QC, not sound-profile model training or inference from the licensed files. Do not use these recordings to train or develop AI. The terms permit internal project-team sharing but do not explicitly affirm third-party cloud/AI-platform storage, so no audio upload to Library, cloud repo or other server is part of the workflow. Private temporary outputs are not a durable delivery; use the local reproduction below.

The direct [Pole Position EULA](https://pole.se/shop/eula/) is separate and more restrictive: it prohibits network/server uploads of source assets and using licensed assets to develop algorithms. Buying the complete package does not remove those conditions. Confirm **sample-based DSP, non-AI runtime audio output, RPM order analysis, deployment and team/storage rights** with `sales@pole.se` and/or the appropriate Sonniss rights contact first. Purchase or accept terms only after reviewing them yourself.

## Reproduce on a local Mac/Linux PC

Install Python 3.10+, ffmpeg with libsoxr (Homebrew `brew install ffmpeg` on macOS), NumPy and SciPy in a virtual environment. From the EV Engine Sound source directory, after reviewing the license and confirming the desired use, run:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install numpy scipy
# Keep licensed content PRIVATE and outside any Git working tree.
python tools/fetch_amg_gtr_gdc2019.py "$HOME/EVSoundPrivate/gtr2019-originals" --accept-gdc-license
python tools/amg_normalize.py "$HOME/EVSoundPrivate/gtr2019-originals/manifest.json" "$HOME/EVSoundPrivate/gtr2019-normalized"
python -m unittest discover -s tools -p 'test_*amg*py' -v
```

The acquisition helper verifies exact byte lengths and SHA-256 hashes before saving, refuses if terms are not confirmed and never uploads files. Normalization refuses to overwrite originals/prior outputs, takes a rights declaration and verifies output headers, peaks and SHA-256. It accepts short segments (max 120 seconds per asset) from WAV/other FFmpeg-readable audio, retains channels, applies one static gain per group, and writes `normalization_report.json`. It does not establish licensing or validate make/model from audio.

## Record the owner's SL 63 (recommended)

Plan a session with the user's actual 2023 R232 SL 63 in factory exhaust configurations, and document vehicle generation, any exhaust modification, drive and exhaust-valve mode, outside/cabin positions, roof/windows position, microphone and recorder, sample format, and RPM synchrony. To capture load-at-RPM safely, engage a qualified automotive dyno operator at a compatible AWD dyno or professional closed course with permission. Do not attempt high-RPM holds or performance maneuvers on a public road or have a driver operate recording equipment. Use professionally secured microphones away from heat, moving parts, airbags, and controls; no modification to the vehicle warnings/safety systems.

- **Capture:** 96 kHz / 24-bit or 32-bit float lossless, fixed manual recording gain, no phone AGC. A recorder with isolated high-SPL external microphone stages and separate cabin/engine-bay/exhaust channels lets you keep clean signals. A 48 kHz lossless capture is a practical fallback. Retain original files.
- **Synchronization:** record RPM + throttle/load plus audio, preferably sample-aligned or timestamped from a supported logging system. Start with a visible/audible slate and repeat at end. Record separate time offsets and drift if needed.
- **Coverage:** idle, start/stop, manufacturer-approved RPM plateaus 500 RPM apart within the operator's safe range, multiple light/medium/heavy load passes and closed-throttle overrun, rising/falling sweeps, upshift/downshift events, and background/road/tire noise alone. Hold each settled plateau several seconds when the operator confirms safe; log actual RPM/torque instead of assumed setpoints.
- **Layering:** prioritize fixed-relative exhaust/onboard stems; external drive-by takes are references/transients only. Match mic gains between related takes; normalize as groups, not individual RPM/load slices. Record the SL with stock exhaust first, open/closed factory flap variants separately.
- **Bank design after owner recordings arrive:** map each recording by measured RPM, load, perspective; extract steady segments and preserve relative gain. For a four-stroke eight-cylinder engine, aggregate combustion firing rate is `4 × RPM / 60` Hz, with bank/exhaust effects producing additional orders. Use owner-cleared recordings for deterministic order analysis, loop seam checking, pitch/phase-preserving crossfades and separate transient samples. Never try to infer a full calibrated runtime bank from a single edited acceleration sweep.

Example local owner-source manifest template: `owner_manifest.example.json` in this directory.
