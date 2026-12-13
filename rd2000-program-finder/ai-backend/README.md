# RD-2000 Compose with AI — secure backend

This small Cloudflare Worker powers **text AI composition** and **microphone transcription** for the [Compose with AI tab](../phone.html). It never generates or returns sound; the web page plays MIDI notes through the Roland RD-2000 using its existing Bluefy/MD-BT01 BLE connection. Neither your OpenAI API key nor an OpenAI voice/audio stream goes into the public GitHub Pages source.

## What works without deploying this

The **Compose with AI** tab and chat UI are already in the static app. Offline MIDI templates for blues, shuffle, rock, funk, jazz and simple follow-up changes run without credentials or a server. You can Play, Stop, Loop and Export .mid; the RD-2000 must be connected for actual playback. On browsers supporting `SpeechRecognition`, voice dictation may work without the backend. Otherwise, the iPhone keyboard's microphone/dictation is an alternative.

This offline composer is intentionally labeled **Offline composer**. It is not an LLM. For unrestricted composition and contextual musical revisions, deploy this Worker and connect it below.

## Deploying on your Cloudflare account

1. Install Node.js, have a Cloudflare account, then in `rd2000-program-finder/ai-backend/` run `npx wrangler login`.
2. Run `npx wrangler secret put OPENAI_API_KEY` and paste your OpenAI Platform API key at the CLI prompt. **Never paste the API key into a web form, GitHub commit, chat, or source file.**
3. Run `npx wrangler secret put APP_ACCESS_TOKEN` and enter a long independently generated random passphrase (32+ characters). This is your personal access token protecting your Worker from unauthorized API use. Treat it like a password.
4. Run `npx wrangler deploy` and note the HTTPS `*.workers.dev` URL printed by Wrangler. If necessary, add the secrets again after the Worker is created; Cloudflare secret commands can create the Worker when the config is present.
5. Open [the live Controller](https://hambik.github.io/music/rd2000-program-finder/phone.html) in Bluefy, choose **Compose with AI**, expand **AI connection & MIDI channels**, enter your Worker URL and **your personal app access token** (NOT your OpenAI key), then tap **Save AI connection settings**.
6. Send a message such as “Create a 12-bar blues in 4/4 with swung drums, walking bass and light piano at 100 BPM.” Tap **Play on RD-2000** to hear it.

The Worker expects its `ALLOWED_ORIGIN` to match the controller's website. GitHub Pages origin is `https://hambik.github.io`. Do not set `ALLOWED_ORIGIN=*`. The Worker rejects requests without the personal token, and the controller keeps the token in browser `sessionStorage` only, not GitHub or persistent local storage. Rotate and revoke it if a device is compromised. This is a personal-use proof of concept, not a multiuser authentication service.

The secret `OPENAI_MODEL` config defaults to `gpt-5.5`; change it in `wrangler.toml` if your OpenAI Platform project has access to another structured-output-capable Responses model. API billing is **separate from your ChatGPT subscription**. Do not confuse the personal app token with your API key.

### ChatGPT-account integration

OpenAI now documents **Sign in with ChatGPT** for eligible open-source/local applications, with optional ChatGPT plan usage for Responses requests. The documented open-source flow uses a local runtime and loopback callback. A public static GitHub Pages site cannot simply import this chat session or reuse your browser login as a working API credential. This first implementation uses a secured backend; a local native companion or a dedicated approved authentication architecture is a possible future step toward ChatGPT-based sign-in. See https://developers.openai.com/siwc/quickstart and https://developers.openai.com/siwc/token-sharing-open-source/sign-in for requirements and eligibility.

### Voice input in Bluefy on iPhone

Bluefy is an embedded iOS WebKit browser. On some versions, `webkitSpeechRecognition` appears in JavaScript but actually fails with `service-not-allowed`. This is a known WebKit problem for WKWebView-based applications (see [WebKit issue 239816](https://bugs.webkit.org/show_bug.cgi?id=239816)). The website cannot grant the recognition service permission or invoke Apple’s system Dictation microphone directly.

The app now handles that error without looping: **Speak** changes to **Dictate** and focuses the message field. Tap the **microphone key on the iPhone keyboard**, speak the music request, then tap **Send**. That uses iOS keyboard dictation, not the unavailable Web Speech service. The same screen also offers **Retry browser speech recognition** in the expanded settings.

For *one-button, in-app voice commands* rather than keyboard dictation, configure this Worker. Its `/transcribe` endpoint uses microphone recordings captured through `MediaRecorder`, not `SpeechRecognition`. Bluefy must permit microphone capture, and the Worker must be deployed with your OpenAI API secret and personal access token. A deployed and configured backend is **not** included in the public GitHub Pages installation.

### Voice input

The microphone button uses browser `SpeechRecognition` when supported **and no backend is configured**. With a configured Worker, it captures a short recording using `getUserMedia` + `MediaRecorder`, sends it to `/transcribe` using **gpt-transcribe**, then submits the recognized text to `/compose`. It is **push-to-talk transcription**, not full-duplex Realtime audio, and there is intentionally **no assistant speech playback** on the phone. This ensures the only musical audio comes from the instrument. To add natural interruptions and streaming voice, use Realtime transcription over WebRTC and keep assistant audio output disabled.

## RD-2000 sound path and constraints

`OpenAI text -> structured note plan -> local sequencer -> BLE MIDI -> MD-BT01 -> RD-2000 tone generator -> RD-2000 line/headphone outputs`

- No `AudioContext`, oscillator, phone soundfont, `<audio>`, or speech synthesis is used for playback. The phone's microphone input is for commands only.
- Set the RD-2000's **PART SW** MIDI receive switches to accept channels selected under composer settings; initial MIDI mapping is **piano 1, bass 2, guitar 3, organ 4, strings 5, drums 10**. The RD-2000's **Program Control Channel 16** is not used for musical notes. If the RD makes no sound, check the keyboard's PART SW receive settings, the chosen Program's tones, and its output/headphones/speakers.
- Default tone mode **Prefer indexed Programs → Roland native Tones → GM fallback** searches the user's actual Program-name index first. A single matching Program can be recalled with confirmation; multitrack arrangements use independently selected Roland Tone banks per MIDI channel to avoid recalling multiple entire Programs. The Sound selection panel supports manual overrides. The factory Tone catalog is locally indexed by importing Roland's Sound List PDF; until the full list is available, unmatched requests use the currently configured Roland part rather than incorrectly assuming no native equivalent exists. Only after a full catalog search will GM/GM2 be selected automatically for a truly unmatched requested sound.
- Note timing is driven by a monotonic browser clock, NOT the language model, but Bluetooth and iOS scheduling are **not sample-accurate**. For tight live timing, use the exported MIDI file in a dedicated hardware or desktop sequencer instead.
- The app does not WRITE/overwrite RD Programs or start/stop RD's factory rhythm engine. Its generated drum and instrumental tracks are MIDI notes, not factory Rhythm Pattern edits.

## Native tone coverage and Roland sound-source priority

AI track output now includes a `tone` string describing a requested sound such as **Trumpet**, **Concert Grand** or **Nylon Guitar**. The client resolves it against saved user Programs and Roland's native Tone index before any GM fallback. The player uses Roland's documented MSB/LSB/PC values to select a native tone rather than relying on MIDI-GM voice definitions. The exact temporary sound selection is **not yet verified by an actual RD-2000**; MIDI Program and basic rhythm control have been tested before, but this native tone flow needs a hardware test.

The RD-2000's first four zones ordinarily use internal sounds; zones 5–8 default to external and may need setup. Use the keyboard's PART SW receive channel settings, and save your existing user Programs before testing. The controller will ask before requesting a bank change; it does not save over your Programs. Full factory Tone indexing on phone uses the official PDF selected locally by the user, keeping the copyrighted manual out of the repository.

## Multi-turn music editing and microphone limitation

The chat composer preserves the current MIDI arrangement and conversational history for each new request sent to the secure OpenAI backend. OpenAI may create or revise any native-tone track according to the user's musical instructions; the client validates the returned MIDI before allowing playback. The **New piece** button clears the local arrangement and history. When the backend is not deployed, the static app uses deterministic, limited revision commands—tempo, swing, instrument additions/removals, snare position/strength, kick variations, and key—and explicitly says when a revision could not be understood. This fallback is **not an LLM**.

Bluefy can reject the WebKit speech service with `service-not-allowed`. In that case **Dictate** focuses the chat field; the user must tap the **microphone on the iPhone keyboard** to dictate and then press **Send** for each turn. No website can initiate iPhone system keyboard dictation or hear it in the background. With a working secure AI endpoint, **Record voice** uses microphone recording, transcription and then compositional MIDI instructions. The audio playback still comes only from RD-2000.

### Fourth tab: Tones

The Tones tab browses the indexed native factory Tone entries by name, family, or factory number. It supports favorites and MIDI bank selection to a user-chosen receive channel, with safety confirmation. It automatically attempts to read Roland's official Sound List PDF when first opened. If Roland's CORS headers or Bluefy's PDF support block automatic indexing, the user can save the [official PDF](https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf) and tap **Import PDF** to index it locally. Starter catalog has 56 entries; the complete index must be fetched or imported. The app doesn't misrepresent partial Tone indexes as complete.

## API contract

`POST /compose` with JSON `{message, history, composition}` returns `{reply, composition}`. `composition` may be null for informational answers; otherwise it contains `{title,style,key,bpm,bars,meter:[numerator,denominator],loopBars,swing,tracks:[{id,tone,events:[{beat,note,duration,velocity}]}]}`. Client validates all values and maps track IDs to the configured receive channels. `POST /transcribe` accepts an `audio` multipart file and returns `{text}`. Both require `Authorization: Bearer APP_ACCESS_TOKEN` and the configured website Origin. The Worker holds the OpenAI API key and calls the Responses and audio transcription APIs. No text-to-speech or audio generation endpoint exists.

**Security:** the Worker checks Origin and a separate personal access token. Origin alone is not authentication; the token is essential. For use by others, add per-user authorization, rate limits, usage monitoring and budget caps before exposing API costs.

## References

- OpenAI structured outputs: https://developers.openai.com/api/docs/guides/structured-outputs
- OpenAI file transcription: https://developers.openai.com/api/docs/guides/speech-to-text
- Cloudflare Worker secrets: https://developers.cloudflare.com/workers/configuration/secrets/
- Roland RD-2000 MIDI receive settings: https://support.roland.com/hc/en-us/articles/16947002314395-RD-2000-How-to-activate-a-Zone-to-accept-MIDI
