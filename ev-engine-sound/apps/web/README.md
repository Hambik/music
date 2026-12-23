# Interactive browser engine lab
Original browser port of the C bench simulation and DSP, not connected to a vehicle.
Serve over localhost (secure context for AudioWorklet):
```sh
cd ev-engine-sound/apps/web
python3 -m http.server 8080
```
Open http://localhost:8080 in your browser. Click Start engine. Press either
pedal at a specific depth (top 0%, bottom 100%) and drag to adjust; the input
does not increase with time. Release to zero, or enable Hold level after release
for hands-free tuning. Both pedals are independent and support simultaneous touch.
W/S are digital full-pressure shortcuts, Q/E shift in manual Drive mode. Focus
the pressure range to adjust in 1% steps using keyboard arrows.
Sound test is the default bench mode: stationary RPM settles at an equilibrium
based on throttle and brake. Drive remains speed/gear-coupled and uses continuous
braking with progressive throttle reduction. The sound-test brake/RPM mapping is
a tuning convenience, not a physical neutral or vehicle-control model.
Future CAN telemetry must feed independent normalized throttle and brake levels,
actual speed and validated data, never infer measured RPM from pedal level alone.
Audio stops when the page is hidden. Begin with low system volume.
GT R and SL 63 models are provisional approximations and the sound is synthetic.
Run `node test.mjs` for portable simulation and worklet sample tests (Node 18+).
