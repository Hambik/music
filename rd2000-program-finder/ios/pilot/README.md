# RD-2000++ launch plan

**Decision** — Run an unlocked TestFlight pilot with 15–30 RD-2000 owners before implementing paid features. Keep the download free. Offer one non-consumable Pro purchase at US$4.99 introductory pricing, then US$9.99 after validation. No subscription. Earlier buyers keep access when the price changes. External AI provider eligibility, usage and charges remain separate.

## What to learn first

Can a player connect without assistance, find a sound fast enough between songs and repeat the workflow a week later? Which features would they miss if the app disappeared? Test on an actual instrument. A successful simulator run alone cannot answer these questions.

## Pilot sequence

1. Resolve the TestFlight encryption declaration for the exact build. Review the bundled PDF.js cryptography as well as Apple frameworks. Do not assume the build only uses operating system encryption.
2. Test internally with the publisher’s own iPhone before inviting others. Follow the [device guide](../iPhone-Testing.md). Check Bluetooth reconnection, note cutoff and the actual ChatGPT response to typed and spoken requests. Keep the pilot free of purchase requirements.
3. Supply a monitored feedback email, beta description, review contact and hardware demonstration. Set up the external group and obtain [TestFlight approval](https://developer.apple.com/testflight/) before distributing invitations. Keep China mainland outside the rollout.
4. Start with five owners. Pause expansion for stuck notes, unexpected instrument changes, data loss or disclosure of credentials. Fix and retest before increasing to 15–30. Include different iPhones, iOS versions, adapters and both stage and home players.
5. Ask for feedback after the first session and again after a week. Use [the worksheet](results.csv) with anonymous participant codes. Do not collect passwords, recordings, account IDs or song files. Use TestFlight feedback and voluntary reports. No new tracking SDK is required.

## Proposed decision criteria

These are planning targets, not measured results. Count participants, not sessions. Record failures and nonresponses separately. Report the numerator and denominator alongside each percentage.

- At least 15 owners try the pilot. At least 80% of starters connect and select the intended sound unaided. No unresolved critical playback, privacy or data-loss failures.
- At least half of starters report returning for another practice or performance within a week.
- Compare repeated use with the features owners spontaneously identify as worth paying for. Ask an open price question before revealing the two prices. Treat stated willingness as directional evidence only.
- If connection success falls short, improve onboarding and transport first. If usage is strong but paid interest is weak, revise the feature boundary before building the paywall.

## Initial feature boundary to test

Keep pairing, sound search and browsing, basic favorites, rhythm browsing, stopping playback, privacy controls and access to existing data free. Evaluate advanced organization, Program management, MIDI tools and future setlists for Pro. Treat AI composition and voice as candidates pending provider terms and real-device verification. Never sell access to a third-party account or imply AI credits are included.

Before the paid release, complete Apple's Paid Apps Agreement, banking and tax setup. Implement StoreKit purchase, entitlement checks and Restore Purchases. Test cancellation, pending purchases, refunds, reinstall and offline access at rehearsals. Update the in-app free wording, listing, screenshots, notices and reviewer access to match the actual feature split. Keep the public release manual.
