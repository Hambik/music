# RD-2000++ on your iPhone

Use the local development build to try Compose with AI before TestFlight is ready. You need an iPhone running iOS 17 or later, a data cable, your Mac with Xcode and internet access for sign-in. The piano is optional for this test.

## First install on your Mac

1. Unlock your iPhone, plug it into the Mac and tap **Trust** if asked. Enter the iPhone passcode on the phone.
2. In Xcode open **Window → Device Hub** (Devices and Simulators on older versions). Select the physical iPhone and follow the pairing prompts. Wait for preparation to finish.
3. On the iPhone open **Settings → Privacy & Security → Developer Mode**. If missing, finish pairing first. Turn it on if you want to run local builds, restart, then confirm **Turn On** and enter your passcode. Apple explains the security implications in its [Developer Mode guide](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device/).
4. On this Mac open **Documents → ChatGPT → RD-2000++** in Finder. Double-click **Install RD-2000++ on iPhone.command**. Check the phone name, type **y** and press Return. Keep both devices unlocked. Xcode may register this device, create an Apple Development certificate and a provisioning profile, or request Keychain access. Only approve prompts you recognize.
5. Wait for **Installed**. Open RD-2000++ on the phone if it does not launch. Repeat step 4 for updates. After launch you can unplug the cable.

The launcher is local to this Mac. It builds the checked-out source using a separate app identifier ending in .dev, so its library and saved accounts are separate from TestFlight. Both icons have the same name. Put the development copy in a folder named Dev to tell them apart. Do not uninstall a copy containing music you want to keep without exporting first.

## Five-minute AI test

1. **Connect.** Open **Compose with AI → AI settings → ChatGPT subscription**. Review the sharing permission. If you agree, enable it and choose **Continue with ChatGPT**. Complete the browser sign-in and allow eligible plan access. Wait for the app to show **ChatGPT plan connected**. Do not paste an API key for this test.
2. **Verify.** Tap **Check connection**, confirm at least one model is available and tap **Done**. Look for **ChatGPT plan configured**. If you see **Offline composer**, stop here. Offline mode can create a piece too, so that alone does not prove AI worked.
3. **Type.** Start a **New piece** in the empty development library. Send “Create an original eight-bar piano and bass piece in D minor, 4/4, at 92 BPM. Leave space after each phrase.” Check that the arrangement and export controls appear. Sending uses your eligible plan allowance. Recent conversation and the current arrangement can be included.
4. **Speak.** Tap **Speak**, allow Microphone and Speech Recognition, then say “Keep the piano and bass, change the tempo to 108 BPM and add light drums only in the last four bars.” Tap **Stop**, check the transcript and tap **Send**. Look for 108 BPM and the requested parts. Apple may process speech. The composer receives the transcript when sent.
5. **Verify the file.** Tap **Export .mid → Save to Files**. Check that the file is present. To hear the arrangement, open it in a MIDI player or play it through a connected RD-2000. Silence from the phone during controller playback is expected. Check the drum entry at bar five.
6. **Relaunch.** Close and reopen the app. Verify the arrangement remains, then use Check connection again. To remove access later, sign out in AI settings and use **Forget saved account**.

If a step fails, note the step, iOS version, exact status or error and whether the browser returned to the app. Never share credentials, codes, callback URLs or screenshots of the sign-in page. If dictation fails, check both permissions in Privacy & Security and try typing the same revision to isolate the issue.

## If the installer stops

- **No paired iPhone** — use a data cable, unlock, trust and check Device Hub. Disconnect other phones. The installer ignores simulators.
- **No accounts or profile** — in **Xcode → Settings → Apple Accounts**, select the enrolled team, then **Manage Certificates**. If missing, create **Apple Development** with the plus button. An Apple Distribution certificate is for the store.
- **Manual install** — open RD2000ProgramFinder.xcodeproj. Select the RD2000ProgramFinder target, choose Signing & Capabilities, automatic signing and the enrolled team. For Debug only, set the bundle ID to com.hambik.rd2000plusplus.dev. Choose your physical iPhone at the top and press **⌘R**. Keep the Release identifier unchanged. Do not commit local signing changes.
- **Another Mac** — from rd2000-program-finder, run `DEVELOPMENT_TEAM=YOUR_TEAM_ID /bin/bash scripts/install-iphone.sh` with the enrolled team ID.

## TestFlight for later builds

Once the build clears export compliance, add it to an internal testing group in App Store Connect and invite your App Store Connect account. Install [TestFlight](https://apps.apple.com/app/testflight/id899247664) on the phone, open the invitation there, accept and tap **Install**. TestFlight does not require Developer Mode. It uses the store identifier, with a separate library from the local development copy. Repeat the AI test on that build before release.
