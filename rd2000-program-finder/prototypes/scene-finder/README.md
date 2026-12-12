# RD-2000 Scene Finder — working starter

A searchable phone interface that changes **RD-2000 Programs** by sending the
three documented MIDI messages: Bank Select MSB (CC0), Bank Select LSB (CC32),
and Program Change. The application intentionally does **not** pretend that
Roland Scenes can be selected directly by MIDI.

## Requirements

- Roland RD-2000, with Scenes you wish to use converted to saved Programs.
- A Windows, Mac, or Linux computer on the same Wi-Fi network as your phone.
- USB connection from that computer to the RD-2000's **USB COMPUTER** socket,
  with a working MIDI driver, or a MIDI interface connected to MIDI IN.
- Python 3.9 or later.

## Starting it

```shell
cd rd2000-scene-finder
python -m pip install -r requirements.txt
python server.py --channel 16
```

The program prints a URL such as `http://192.168.1.23:8765`. Open **that address
in Safari on your iPhone**, while both devices are on the same Wi-Fi network.
The computer must remain on during use. The app is hosted entirely on your
local network; no public server or internet connection is required.

If your RD-2000 MIDI output port is not named `RD-2000`, launch with:

```shell
python server.py --midi-port "EXACT_OR_PARTIAL_OUTPUT_PORT_NAME" --channel 16
```

Run `python -c "import mido; print(mido.get_output_names())"` to list outputs.
On the computer itself, visit `http://127.0.0.1:8765` to test the interface.
Check the computer firewall if the phone cannot reach the URL.

## Set up RD-2000

1. Back up your RD-2000 setup before moving/saving anything.
2. Recall each Scene you want remotely accessible.
3. Use **MENU → Scene Utility → Scene To Program** to save that Scene into a
   chosen Program slot, such as `A-12`.
4. Set **MENU → SYSTEM → Program Control Channel** to **16** (or choose another
   channel and pass `--channel N` when launching this server). Press **WRITE**
   and confirm to save system settings.
5. In the phone interface choose **Edit list**, find your entry, and assign the
   saved Program slot. Use the memo / keywords to make searching easy.
6. Return to **All sounds**, type part of a name or memo, then press **PLAY**.

**Warning:** When you convert a Scene, the **first 16 characters of its memo**
become the Program name. The original Scene's full memo isn't displayed in
Program mode, which is why this app has a separate searchable description.

The example entries are intentionally **unmapped**, so they cannot accidentally
activate the RD-2000's factory Programs. Save actual Programs and assign their
slots before pressing PLAY.

## What is sent?

The RD-2000 Sound List specifies 300 Program locations (`A-01` to `O-20`)
with MSB `84`, LSB `64..66`, and a listed Program Change number `1..128`.
Raw MIDI Program Change bytes are **zero-based**, so the app converts
Roland's 1-based table into 0-based MIDI bytes.

Example for `A-12`, on MIDI channel 16:

- `BF 00 54` = CC0 / MSB = 84
- `BF 20 40` = CC32 / LSB = 64
- `CF 0B` = Program Change = 11 (Roland lists PC 12)

A successful response means the messages were sent to a MIDI output, not that
the keyboard confirmed the scene. Verify on the RD-2000 screen during testing.

## iPhone and MIDI

Ordinary iPhone Safari does not offer Web MIDI. Therefore, the page cannot
control an attached MIDI cable by itself. The included Python bridge is a
short-term practical solution. A later **native iOS CoreMIDI app** plus a
Bluetooth MIDI interface (e.g. CME WIDI) can do the same thing without a
computer. The UI and song catalog can be reused.

## Safety / deployment

The app is deliberately restricted to a **trusted private Wi-Fi network**. It
has no login, TLS encryption, or internet authentication; do **not** port
forward port 8765 or put it on a public Wi-Fi network. Run it in rehearsal
before using it live. MIDI preset changes can abruptly change volumes,
splits, and pedal behavior; test carefully.

## Sources

- Roland official recall procedure:
  https://support.roland.com/hc/en-us/articles/30119985214875-RD-2000-How-to-Recall-Programs-via-MIDI
- Roland RD-2000 Parameter Guide, pp. 30–31 (Scene memo, Scene To Program):
  https://static.roland.com/assets/media/pdf/RD-2000_Parameter_Guide_eng01_W.pdf
- Roland RD-2000 Sound List, Program List:
  https://static.roland.com/assets/media/pdf/RD-2000_Sound_List_eng02_W.pdf
- MIDI Specification:
  https://static.roland.com/assets/media/pdf/RD-2000_MIDI_Imple_eng01_W.pdf
