# RD-2000++ · App Store Connect

Version 1.0 (1) · English (US) · iPhone · iOS 17 or later · Free · Music

**Status** — Submission draft. A distribution-signed IPA was verified locally. Real-device validation and publisher declarations remain outstanding. Keep release manual until final approval from the publisher.

## Listing

| Field | Value |
| --- | --- |
| App name | RD-2000++ |
| Public developer name | Hambardzum Abajyan |
| Subtitle | Stage piano MIDI controller |
| Bundle ID | com.hambik.rd2000plusplus |
| Suggested SKU | RD2000PLUSPLUS-IOS-001 |
| Keywords | keyboard,bluetooth,setlist,practice,tempo,arranger,synth,favorites,rhythm,metronome,compose,tones |
| Support URL | https://github.com/Hambik/music/blob/main/rd2000-program-finder/ios/review/Support.md |
| Privacy policy URL | https://github.com/Hambik/music/blob/main/rd2000-program-finder/ios/review/Privacy.md |
| Screenshots | Upload the three JPEG files in gallery in numeric order. The screenshots folder contains the uncaptioned originals. Each is 1320 × 2868. |

### Promotional text

Find your next sound between songs. Browse 201 rhythms, tap in a tempo and turn a spoken or typed idea into a MIDI file.

### Description

Control your Roland RD-2000 from your iPhone. Organize sounds for a gig, practice with rhythm patterns or start a new arrangement away from the keyboard.

Find the sound you need before the next song. Browse Programs and Tones by category, add notes and tags, and star your favorites. Bring in the official Roland Sound List PDF to expand the starter Tone library. Back up your Program catalog to Files as JSON.

Explore 201 rhythm patterns. Filter by style or kit, tap a tempo and adjust the rhythm volume on a connected instrument.

Turn an idea into a MIDI sketch. Type a prompt or dictate and review it before sending. Try simple arrangements and revisions offline, then export a MIDI file. Online AI composition is optional and requires a compatible account or personal service. Provider limits and charges may apply.

Browsing and offline sketches work without signing in. Live control and audible playback require a Roland RD-2000 and a compatible Bluetooth MIDI adapter. The iPhone does not generate instrument audio. RD-2000++ is an independent app and is not affiliated with Roland.

### Notes for App Review

No developer account or app login is needed for browsing, favorites, offline composition or MIDI export. Decline Bluetooth and microphone access to try those features using text only.

1. In Sounds choose Tones, search for piano and expand a category. In Rhythms choose a style and inspect the pattern list.
2. In Compose with AI, leave AI settings disconnected. Enter “Create an original eight-bar piano waltz in D major at 96 BPM” and tap Send. Send “Change tempo to 110 BPM” and choose Export .mid to open the share sheet.
3. Tap the gear, then Help, privacy and licenses to open the built-in guide and policies. Speak requests microphone and speech recognition access. Users review transcripts before sending.
4. For hardware control, connect a powered RD-2000 through a Bluetooth MIDI adapter, select Connect MIDI in Settings and match the Program Control Channel. Start at low volume. Selecting a Program may replace unsaved edits. There is no need to press WRITE to browse.
5. Optional online composition uses a user-authorized external service. The app has no purchase screen. AI settings explains data sharing and provides disconnection controls.

## Store assets

[Preview the gallery](Gallery-preview.jpg). Use Universal.png (5244 × 2950) for the header and search results. Upload the individual JPEGs, never the contact sheet. The 1024 × 1024 opaque icon is embedded in the Xcode asset catalog. Rebuild the gallery from the project directory with `xcrun swift scripts/store-gallery.swift`. The en-US directory contains plain text fields for App Store Connect. No preview video is included.

For China mainland, review the [AI and security assessment declarations](https://developer.apple.com/help/app-store-connect/manage-compliance-information/view-china-mainland-compliance-information) before enabling distribution there. Do not declare AI features absent. Apple may require supporting documents from the publisher.

## Publisher checklist — exclude from review notes

- Confirm seller, copyright holder and year, availability, SKU, age-rating answers including AI and voice, content rights, export compliance, and private review contact name, phone and email. Confirm public support details and a private privacy contact. Check both public URLs while signed out.
- Confirm rights for the product name, catalog and third-party service integration. Preserve corresponding source for the exact distributed version. Review GPLv3 distribution obligations and Apple terms with the rights holder before selecting Apple's default license or a custom agreement. Notices in Help do not replace this decision.
- Test on a physical iPhone with a MIDI adapter. Record a short video showing pairing, switching sounds, rhythm controls and playback. Give App Review access to the hardware-dependent workflow, arranging hardware if requested. Attach the demonstration and explain the requirements.
- Verify sign-in, eligible model access, text, dictation, edits, token refresh, sign-out and revocation. Confirm that OpenAI permits the selected registration path for this distribution. The current build uses a loopback callback. The documented native mobile route uses a registered HTTPS callback. Resolve this before advertising subscription access. Arrange review access for online features with the provider. Do not share a personal account, API key or passkey.
- Test Files import/export, interruptions, VoiceOver and text sizes. Review Speech and Bluetooth permission prompts on first use. Verify that all AI modes remain offline until consent.
- Complete App Privacy from actual retention and linkage by the app and partners. See the worksheet below. Review encryption in App Store Connect. The app uses iOS HTTPS, Security and CryptoKit for sign-in. Build 2 uses Apple PDFKit for tone lists and sets ITSAppUsesNonExemptEncryption to false. Build 1 bundled PDF.js and must be assessed separately.
- Create or confirm the matching app record, choose free pricing, then create a signed archive using the enrolled team. Validate in Xcode Organizer and distribute to App Store Connect. Select the processed build, complete required disclosures, attach the review material and choose Add for Review followed by Submit for Review. Check the submission status.

## App Privacy worksheet

| Path | Data and recipient | Decision to verify |
| --- | --- | --- |
| Local library and MIDI | Notes, favorites, adapter ID and arrangements on the phone, MIDI data exchanged with the piano | On-device processing alone does not constitute collection. Check any added sync or diagnostics. |
| OpenAI sign-in | Email if returned, user ID and account authorization | Check account linkage, retention and app functionality purposes. Tokens remain in Keychain and go only to their issuer. |
| AI composition | User content including prompts, recent messages, transcript and arrangement to OpenAI or the selected service | Determine provider retention beyond servicing the request and whether linked to identity. Include applicable user content and identifiers. |
| Voice | Microphone input processed by Apple speech recognition | Confirm treatment under Apple's system-service guidance. The app does not store recordings or send audio to the AI endpoint. |
| PDF, links and support | Network requests to Roland, browser destinations and any public GitHub support posts | Confirm applicable third-party practices, support data and contact handling. |

There are no advertising or analytics SDKs in this build. Do not infer a blanket “Data Not Collected” answer from the required-reason manifest or the use of ephemeral networking.

## Official references

[Review guidelines](https://developer.apple.com/app-store/review/guidelines/) · [App privacy](https://developer.apple.com/app-store/app-privacy-details/) · [Screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) · [License options](https://developer.apple.com/help/app-store-connect/manage-app-information/provide-a-custom-license-agreement/) · [OpenAI native mobile](https://developers.openai.com/siwc/native-mobile) · [Open-source sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)
