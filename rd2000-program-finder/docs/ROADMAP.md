# Roadmap

## Near term — finish v1
- Compile/fix native app using Xcode on a Mac.
- Verify BLE connection and adapter power on a real RD-2000.
- Test all three MIDI command messages in the correct order and confirm Program changes at bank boundaries.
- Add a clear 'Confirm / Don't accidentally change' option for large stage touch targets if desired.
- Establish a stable distribution path (personal Xcode build, TestFlight, or App Store).

## Later
- Setlist mode: group multiple named Programs per song and step between song sections.
- Search refinements: fuzzy matching, pinned recent Programs, and stage-night ordering.
- Optional external keyboard shortcuts/footswitch triggers that do not replace FC1/FC2.
- Readback/librarian exploration, only after finding a documented and tested way to query Program metadata safely.
- Direct Scene control only if Roland documents the command or it can be verified reliably; do not assume MIDI PC can select Scenes.
- Optional Pages web demo of the browser catalog.
