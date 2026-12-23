# Interactive browser engine lab
Original browser port of the C bench simulation and DSP, not connected to a vehicle.
Serve over localhost (secure context for AudioWorklet):
```sh
cd ev-engine-sound/apps/web
python3 -m http.server 8080
```
Open http://localhost:8080 in your browser. Click Start engine. Sliders latch
at the chosen 0–100% position; press-and-hold pedals ramp up and release to zero.
W / up arrow = throttle; S / down arrow = brake; Q / E = downshift / upshift in manual.
Neutral uses the throttle slider for stationary revving.
Audio stops when the page is hidden. Begin with low system volume.
GT R and SL 63 models are provisional approximations and the sound is synthetic.
Run `node test.mjs` for portable simulation and worklet sample tests (Node 18+).
