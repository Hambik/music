# RD-2000++ for iPhone

The installed app is **RD-2000++**. The repository and Xcode project keep their existing names.

## Build and run

1. Open `../RD2000ProgramFinder.xcodeproj` in Xcode.
2. Select the `RD2000ProgramFinder` scheme and an iPhone simulator, then Run.
3. For a physical iPhone, choose your team under Signing & Capabilities. The default bundle identifier is `com.hambik.rd2000plusplus`; change it if your team needs a different identifier.
4. Pair the iPhone with Xcode, enable Developer Mode if requested, select it, and Run.
5. In the app, choose **Settings → Bluetooth MIDI → Connect MIDI** and select the powered Yamaha MD-BT01 or another standard BLE MIDI adapter. Match the RD-2000 Program Control Channel (default 16).

In Xcode 27.3, simulator windows are in **Device Hub** (`Xcode.app/Contents/Applications/DeviceHub.app`).

Minimum deployment target: iOS 17. Full Xcode is required. Set `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` when the Mac's selected developer directory still points to CommandLineTools.

The build bundles the controller, sync page, JavaScript modules, category data and uses Apple PDFKit for local PDF imports. There is no hosted website dependency for the controller UI. The complete factory Tone catalog still requires the official Roland PDF to be downloaded/indexed or imported once. The initial bundled catalog is the browser's starter set. Subsequent catalog browsing uses the local cache.

## Included workflows

- Sounds: Programs and native Tones, search, category browsing, favorites, notes/tags, JSON backup, Roland PDF indexing, Program name sync and rename with physical WRITE/readback.
- Rhythms: the browser's 201-pattern catalog, favorites/filtering, live state reads, pattern selection, tempo/hold/tap and volume controls.
- Compose: offline starter pieces and revisions, connected OpenAI composition, per-part native Tone selection, playback/stop/loop and MIDI export. Only the RD-2000 produces musical audio.
- Native integrations: CoreBluetooth transport and adapter picker, speech recognition, Keychain credentials, native share sheet and system file selection.

These workflows are bundled, not all hardware-validated. See the completion checklist in IMPLEMENTATION.md.

## Connect your ChatGPT subscription

Open **Settings → AI settings**. **ChatGPT subscription** is the default. Review and enable the prompt-sharing permission, then choose **Continue with ChatGPT**. Sign in on OpenAI's system-browser page and allow eligible ChatGPT plan usage. The app never asks for your ChatGPT password.

The native implementation follows OpenAI's open-source dynamic registration flow: a temporary listener accepts the authorization callback only on `127.0.0.1`, and the app verifies the returned identity before saving the connection. Each account registration has separate Keychain credentials. Returning sign-ins reuse the issued registration; token refresh runs serially. The embedded controller receives neither OAuth tokens nor API keys.

**Prototype status:** local callback tests, identity-validation tests, and simulator regressions pass. A real system-browser sign-in, account eligibility, and an actual subscription-backed composition have not yet been verified. Do not advertise production subscription support until those acceptance checks pass.

After connection, **Check connection** lists models available to that account without generating music. Compose uses a listed model and the user's eligible ChatGPT allowance; limits and access can be managed in ChatGPT Settings. **Sign out of ChatGPT** attempts remote session revocation and clears local tokens while keeping the account registration for reconnection. If remote revocation cannot be confirmed, the app directs the user to ChatGPT Settings.

The **API key (advanced)** and **Private AI service** options preserve the development/Worker paths. API-key usage has separate billing from ChatGPT subscriptions. Enter keys only into the app's secure field, never chat or source files. Credentials are stored in iOS Keychain, available only while unlocked and not migrated to another device. Native credential-bearing HTTP requests refuse redirects.

ChatGPT discovers account-specific models. The advanced API-key default remains `gpt-5.5`, matching the existing Worker. Both use the composition contract generated from the Worker. Run `node scripts/update-compose-contract.cjs` after changing that contract. Subscription requests use streaming and omit unsupported API parameters; incomplete streams never replace the previous arrangement.

References: [Open-source sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in), [accounts and sessions](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions), [current limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations).

## Voice input

Tap **Speak**, allow microphone and speech recognition, speak a prompt, then Stop. Review the transcript before tapping Send. Speech recognition may use Apple's servers; AI receives the transcript only when submitted. Permission denial, cancellation and no-speech results leave the typed/composed content intact. Real microphone testing is still required on an iPhone.

## Storage and backups

The controller uses persistent app-local WebKit storage. Program metadata and compositions survive ordinary app restarts. Browser storage from Bluefy is separate: use Settings → Backup & restore → Full Backup there and Restore Backup in the app. See the [migration guide](review/Support.md). Deleting the app removes its library; keep exported backups. Use **Sign out of ChatGPT** for subscription credentials, or **Disconnect & remove credentials** for advanced API/service keys.

Exports open the iOS share sheet. Import controls use Files. Data parsing and MIDI confirmation/WRITE safeguards remain shared with the browser code.

## Verification

From `rd2000-program-finder`:

```sh
node --test tests/ios/native-bridge.test.cjs
node scripts/update-compose-contract.cjs --check
sh scripts/check-native.sh
sh scripts/check-ios.sh <booted-simulator-UUID>
```

`check-ios.sh` builds, installs and launches a Debug-only interaction check. It writes `/private/tmp/rd2000-smoke-result.json` and `/private/tmp/rd2000-smoke.png`. It temporarily creates catalog/composition fixtures, checks the sync page, terminates/relaunches the app, and restores the original local library after a successful run. It refuses to run with live AI credentials configured. Export a backup first if testing with an important library; a failed run retains its backup under `rd2000_ios_test_backup_v1` for recovery. The final stage verifies the loopback callback using synthetic requests, without contacting OpenAI or reading credentials. Release builds do not contain test scripts or launchers.

Verified during implementation: builds and launch; native request bridge; invalid MIDI rejection; Sounds search; Rhythms and Compose tabs; offline composition and revisions; no horizontal overflow at 390/402 points; local PDF reader loading/parsing; JSON import and native JSON/MIDI export preparation; sync-page catalog sharing; persisted metadata and compositions across process termination; AI request/response contract unit checks; note tracking unit checks. These do not establish real AI or MIDI hardware success.

## Before release

- Complete real ChatGPT sign-in, verify an eligible plan-backed composition, follow-up edits, token renewal/relaunch, sign-out, declined consent, limit errors, and voice prompts.
- Test MD-BT01 selection, notifications, disconnect/reconnect, actual audible sounds, name read/WRITE verification, rhythms and composition timing on the RD-2000.
- Test phone lock/interruption while notes play. The native note ledger attempts note-offs and blocks further notes until a fresh Play action; transport loss can still prevent delivery.
- Exercise Files imports, share exports, relaunch persistence, accessibility/VoiceOver, larger text, and long sessions.
- Choose signing/distribution and review privacy disclosures, third-party notices, release assets, and App Store/TestFlight requirements. An unsigned build is not an installable IPA or an App Store submission.

The app includes an app-local UserDefaults and elapsed-time required-reason declarations. There are no analytics or advertising SDKs. Final data-collection disclosures must reflect the chosen AI and speech services before distribution.

## App Store package

[Submission materials](review/Submission.md) include draft listing copy, review steps, screenshots and a privacy worksheet. The app bundles the same [user guide](review/Support.md), [privacy policy](review/Privacy.md) and [notices](review/Notices.md) available here, plus full license texts. Tap the gear and select **Help, privacy and licenses**. For an advanced service, explicitly allow sharing before saving. Changing the service address clears the draft token and requires fresh permission.

Run from the project directory with a new archive path. The second command uses Xcode automatic provisioning with an enrolled team ID supplied in the environment.

```sh
sh scripts/archive-ios.sh /private/tmp/RD2000-inspection.xcarchive --unsigned
sh scripts/archive-ios.sh /private/tmp/RD2000-release.xcarchive "$DEVELOPMENT_TEAM"
```

An unsigned archive is only for inspection. The script checks bundle contents and never uploads the build.

## On-device testing

Follow the [iPhone installation and AI test guide](iPhone-Testing.md) to install a separate development build and test typed and spoken revisions.

See the [launch plan and TestFlight pilot](pilot/README.md) for the proposed free and Pro split, feedback process and release criteria.
