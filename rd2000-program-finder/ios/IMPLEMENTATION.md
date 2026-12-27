# RD-2000++ iOS delivery

Repository name remains `music/rd2000-program-finder`. Installed app name: RD-2000++.

## Architecture

Bundle the existing controller as local WebKit resources to preserve its complete Sounds, Rhythms, Compose, and synchronization behavior. Swift owns Bluetooth transport, file sharing, permissions, speech input, and credentials. No remote website is loaded into the privileged controller. Browser deployment must continue to work without the native bridge.

## Public app account model (2026-12-20)

User decision: distribute a free app and let users bring their own eligible ChatGPT subscription. Do not introduce app subscriptions, credit packs, or developer-funded AI as the default. The existing API-key implementation is a development/advanced fallback and does not fulfill subscription-based sign-in.

Target connection: official Continue with ChatGPT authorization in the system browser, with protected native credential storage and explicit authorization for plan usage. Never collect ChatGPT passwords in the app. Keyboard features remain usable without an AI account.

The repository contains a GPLv3 LICENSE. Open-source eligibility is relevant, but production iOS support still needs confirmation: the documented dynamic open-source registration requires an HTTP loopback callback, while the native-mobile guide uses a registered public client and HTTPS associated-domain callback. Do not assume these registration flows are interchangeable or present an unconfigured sign-in button as functional. Registered-client availability and plan-use grants remain external prerequisites; no end-to-end ChatGPT subscription request has been verified.

References: https://developers.openai.com/siwc/token-sharing-open-source/sign-in , https://developers.openai.com/siwc/native-mobile , https://developers.openai.com/siwc/request-client-id .

## Completion requirements

- [ ] Simulator launch and visual/interaction review on compact and large iPhones.
- [ ] Native BLE MIDI discovery, user selection, notifications, ordered writes, disconnect/reconnect; real MD-BT01 test required.
- [ ] All Sounds features: Program/Tone search, metadata, favorites, categories, PDF indexing, selection, name read/rename + physical WRITE verification.
- [ ] Rhythms: all 201 patterns, filtering, favorites, current-state reads, tempo/hold/tap/volume with readback.
- [ ] Compose: persisted conversation, revisions, native tone resolution, playback/stop/loop, MIDI export, channel selection.
- [ ] Secure connected AI text prompts; supported account connection and logout; real authorized request verified.
- [ ] Voice prompt recording/transcription, review before sending, permissions and failure handling.
- [ ] JSON/RDS/PDF imports, native share exports, persistence across app restarts.
- [ ] Offline bundled resources, lifecycle interruption handling, accessible tap targets and VoiceOver labels.
- [ ] App icon, display name, privacy declarations, release build and install guide.
- [ ] Signing/device installation and hardware acceptance; never equate a simulator build with hardware verification.

## OpenAI authentication research (2026-12-19)

Official docs: https://developers.openai.com/siwc/native-mobile and https://developers.openai.com/siwc/token-sharing-open-source/sign-in . Native registered clients use system-browser OAuth and an associated HTTPS callback. Open-source dynamic registration documents an HTTP loopback callback. Do not fabricate a registered client, grant, or completed login. Existing Worker supports server-held API keys and a personal access token; preserve that path while implementing and verifying an appropriate account flow. Keep credentials out of JavaScript storage and source control.

## Initial evidence

Existing SwiftUI project compiled after explicitly typing MIDIPacketListAdd's result as optional. Xcode 27.3, iOS 27.3 simulator runtime available. Existing native app has only basic Program selection; it does not establish browser feature parity.

## Current evidence (2026-12-19)

- Debug simulator build and unsigned Release/iphoneos build succeeded.
- Simulator interaction checks passed at 402-point and 390-point widths. Build 2 replaces the bundled parser with PDFKit. The simulator test covers a two-column, three-page fixture.
- `tests/ios/native-bridge.test.cjs`: three tests passed for byte boundaries, notifications/disconnect, and interruption callbacks.
- `ComposerProtocolTests.swift`: request context and response/error checks passed without live credentials.
- `MIDINoteLedgerTests.swift`: channel-specific note releases, velocity-zero note-off, and non-note rejection passed.
- App icon and local UserDefaults privacy reason added. Release signing is not configured.
- Personal OpenAI API-key path added alongside the existing Worker path. Credentials are Keychain-only and are never returned to JavaScript. Real credentials have not been entered or exercised.
- Native speech input implemented with permission/cancellation handling and transcript review. Physical voice tests remain pending.
- Native note ledger attempts releases on interruption. Bluetooth transport/hardware verification remains pending; do not infer it from unit tests.

All unchecked completion items remain open. Browser feature inclusion is established by shared source bundling, but full behavioral parity and production stability still require broader testing.

## Expanded verification (2026-12-20)

- Full three-stage simulator suite passed: 25 controller checks, 7 sync checks, 5 persistence/cleanup checks.
- Found and fixed native Blob export failure; files now go directly from in-memory Blob to native file preparation. Verified JSON contains all 300 slots and imported metadata, and MIDI begins with a Standard MIDI File header. Share-sheet destination selection itself still needs user/device testing.
- Found and fixed sync-page horizontal overflow from non-wrapping labels on the 390-point device.
- Program metadata and a composition survived actual app termination and relaunch; test fixtures restored afterward.
- App icon regenerated as opaque RGB; alpha channel absent.
- Xcode device discovery found only simulated devices, no physical iPhone.
- Current plugin directory search returned no Xcode integration. Existing command-line and embedded test infrastructure remain usable.

## ChatGPT subscription prototype (2026-12-20)

- Free-app direction implemented as the default native connection option. Personal API keys and private Worker remain advanced alternatives.
- Native system-browser authorization uses the documented open-source dynamic registration and an ephemeral loopback-only listener; issued registrations persist for retry. Passwords are never collected by the app.
- Signature/issuer/audience/expiry/nonce/returning-subject validation uses Apple Security, with PKCE via CryptoKit. Keychain holds account registrations and tokens atomically; each registration stays separate. Native refresh, model discovery, streaming composition, and sign-out/revocation are implemented.
- Explicit prompt-sharing permission precedes connection. Voice uses Apple transcription and sends reviewed text through the chosen connection.
- Native protocol tests pass for callback validation, PKCE/form encoding, signed identities and mismatch rejection, subscription request shape, completed SSE, interrupted streams, and terminal failure.
- Five local callback integration checks pass inside iPhone 17e/iOS 27.3. All 37 existing simulator checks pass after adding the integration.
- Test evidence does NOT establish a live ChatGPT sign-in or plan-backed composition. OpenAI account consent, return from the real system browser, renewable session across relaunch, and actual inference remain pending.
- Xcode 27.3 presents simulator windows through `/Applications/Xcode.app/Contents/Applications/DeviceHub.app` (bundle ID `com.apple.dt.Devices`), not the historical Simulator.app path. Native UI automation is now available through Device Hub.
- User explicitly requested merging relevant PRs after verification. GitHub search found no existing open PRs on 2026-12-20; create/review/merge this branch when its work is ready. Do not merge unrelated changes or describe unverified account/hardware behavior as complete.

- Latest expanded four-stage suite also passes on iPhone 18 Pro (402-point width): 37 controller/sync/persistence checks and 5 callback checks. Unsigned Release/iphoneos build passes with the subscription prototype.

## Merge checkpoint (2026-12-22)

The user explicitly requested merging all current changes before the remaining live acceptance tests. This is a development checkpoint, not a release-readiness claim.

- Sign-in now allows ten minutes for account verification and cancels its system-browser session on every exit, including timeout.
- Bluetooth discovery/write callbacks from a previous adapter are ignored. Playback is blocked after transport failure; reconnect attempts to release remembered notes, and changing adapters clears the previous adapter's note ledger. Delivery still requires physical hardware validation.
- The four-stage simulator suite passes after these fixes (42 checks).
- The actual OpenAI browser handoff reached Google verification, but no successful saved ChatGPT connection or plan-backed composition has been observed. User-approved prompt-sharing permission is enabled only in the test simulator. No account passwords, tokens, or private login screenshots are committed.
- Physical iPhone/MD-BT01 testing, voice, signing, accessibility, and release privacy/distribution gates remain open.

### Physical iPhone launch check

Run the Debug scheme with the launch argument `--launch-check` on a paired iPhone.
Inspect `Documents/launch-check.txt` in the development app container. Expect
`insideRoot=true`, `readable=true`, a nonzero viewport and values of 1 for
title, sounds, compose and bridge. The check reads layout and module availability
without connecting MIDI, sending prompts or changing the library. Remove the
argument for ordinary use. On-device testing matters because iOS may use
different aliases for the bundle path than the simulator.
