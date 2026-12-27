# RD-2000++ user guide

An independent iPhone companion for the Roland RD-2000. You can browse sounds and export a MIDI sketch without connecting a piano. To hear music, connect the instrument. The app does not synthesize audio.

## Connect the piano

Start with low volume. Connect a compatible Bluetooth MIDI adapter such as the Yamaha MD-BT01 to MIDI IN and OUT, then power on the piano. Turn on Bluetooth, open Settings → Bluetooth MIDI and tap Connect MIDI, allow access and select the adapter. Match the Program Control Channel on both devices (usually 16).

If no adapter appears, disconnect other MIDI apps, check the adapter power and Bluetooth permission, then scan again. If notes continue after a disconnect, lower the instrument volume and use its all-notes-off function if available.

## Find and save sounds

In Sounds, select Programs or Tones, filter by category and search by name. Star favorites for quick recall. Use Sync Program names to read from the keyboard.

## Move your library between Bluefy and iOS

On the device with your data, tap the gear in the top right and open Settings → Backup & restore → Full Backup. In Bluefy, use the same site where you indexed your sounds. Check that the counts look right. Choose Save to Files and keep the dated .backup.json file private. Leave the original library intact until you check the restored data.

On the destination, open Settings → Backup & restore → Restore Backup. Choose the file and compare both summaries. Merge fills empty fields, combines favorites and keeps this device’s existing values, including any saved Compose session. For an exact copy, back up the destination first, choose Replace, then tap Restore library and confirm. For Merge, tap Restore library to apply. The controller reloads and rebuilds search. Check a familiar tag, a Tone and a favorite rhythm. Program names are cached until verified with the instrument.

Full Backup includes saved Program names, tags, memos, category overrides, indexed Tones and their labels, Program, Tone and rhythm favorites, MIDI channel preferences, the current arrangement, saved pieces and up to 24 saved messages per piece. The factory rhythm list and default categories come with the app. Sign-ins, endpoints, Bluetooth pairings, pending keyboard writes and unsaved edits stay out of the file. Use the piano’s backup function for instrument settings. Older Program-only JSON files still work under Program tools → Import Program JSON.

Program changes can replace unsaved edits across zones. Save important edits first. For instrument renaming, verify the destination on the keyboard before using WRITE. Phone tags and notes stay on the phone. Use Import Roland PDF with the official RD-2000 Sound List for the full Tone index.

## Practice with rhythms

Open Rhythms to search patterns and star favorites. With MIDI connected, select a pattern, adjust tempo or tap the beat and set volume. Start and stop the rhythm on the piano.

## Make a MIDI sketch

Open Compose with AI. Try “Create an original eight-bar piano waltz in D major.” Tap Send, then try “Change tempo to 96 BPM.” The offline composer understands basic styles and edits. New piece asks to save your current work and starts a clean chat. Open My pieces to switch to an earlier arrangement or delete a saved entry. Switching also saves the piece you leave. Full Backup includes your saved pieces. Unsent drafts are excluded.

Sound choices ranks matching favorites first, then a suitable Program, a native Tone and finally a GM fallback. A Program can change all zones, so the controller uses individual Tones for multiple melodic parts and when preparing factory rhythms.

Try “Fast bossa nova with drums and bass at 150 BPM.” Rhythm source suggests a factory pattern using the prompt, tempo, meter and starred patterns. Choose a variant, then tap Set pattern & tempo and confirm. Start and stop the rhythm on the piano. The phone skips its drum part in this mode. Normal Play uses an independent clock. For synchronized playback or custom drum edits, select Composed MIDI drums and stop the keyboard rhythm. MIDI export can include the composed drums, not the piano’s pattern data.

**Follow piano (beta)** requires MIDI Start, Clock and Stop from the keyboard. First enable Clock Out on the RD-2000 and connect the adapter. Open Settings → Bluetooth MIDI → Rhythm sync test, reset the counts, play two bars of rhythm and stop. Look for one Start, rising Clocks and one Stop. A running clock alone cannot identify beat one.

After setting the factory pattern and tempo, tap Follow piano, confirm any sound changes and wait for Ready. Start the rhythm from the beginning on the piano within 30 seconds. Each quarter note follows 24 incoming pulses. Bluetooth can add delay. The app stops on MIDI Stop or clock loss. Tap Follow piano again to re-arm. App Stop and the end of the piece only stop the composition. Stop the factory rhythm on the piano.

For playback, match part channels to enabled zones in MIDI channels & sound setup. Stop playback before switching apps.

## Optional online composition

In Settings → AI settings, choose a provider and review which data will be shared. Continue with ChatGPT opens OpenAI sign-in for eligible accounts. Check connection verifies model access. API keys use separate billing. Only use private servers you trust. If access fails, check connectivity and plan limits or turn off sharing to continue offline.

To dictate, tap Speak and grant microphone and speech access. Watch the live transcript. Tap Stop, review the words, then tap Send. If recognition is unavailable, type instead.

## Get help

Developer — Hambardzum Abajyan

[Open a support issue](https://github.com/Hambik/music/issues/new) with the app version, iPhone model, iOS version, adapter and steps to reproduce. Posts are public. Do not include personal information, keys, passwords, prompts or music files.
