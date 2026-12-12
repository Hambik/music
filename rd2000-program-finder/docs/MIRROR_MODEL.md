# RD-2000 Program name mirror — synchronization contract

## Goal

**Exactly one editable Program name** (up to 16 printable ASCII characters). The RD-2000's saved Program slot is authoritative; the phone is its searchable, last-verified mirror. A phone name change is never considered committed merely because Bluetooth reported "sent" or a temporary SysEx read succeeded.

## Authoritative and non-authoritative fields

| Field | Authority | Persistence |
|---|---|---|
| Program slot ID A-01...O-20 | Roland Bank Select/Program Change mapping | On instrument |
| Program name (16 ASCII bytes) | RD-2000 **saved Program** | Instrument WRITE |
| Stage memo | Phone-only metadata | Bluefy localStorage/JSON export |
| Search tags | Phone-only metadata | Bluefy localStorage/JSON export |
| Favorite flag | Phone-only metadata | Bluefy localStorage/JSON export |
| nameVerifiedAt, nameSource | Evidence of last hardware observation | Bluefy localStorage |

No separate local "song title" competes with the keyboard name. If longer per-song names are wanted in the future, they belong in a separate song/setlist entity, **not** on the Program itself.

## Core invariants

1. Editing a Program name while disconnected **cannot update** the phone's name index.
2. Save with a changed name first selects the correct Program and reads its current saved name. If that differs from the cached name, the phone updates from the RD-2000 and aborts the edit pending review (optimistic concurrency check).
3. Only after that precheck does the phone issue DT1 SysEx data to the **temporary** Program name (four four-byte writes).
4. Temporary read-back must match the requested name before the app creates a persistent **pending rename** record. The canonical cached name stays unchanged.
5. The user presses WRITE and confirms the target Program on the instrument. An iPhone confirmation by itself is **not** authoritative.
6. Verification explicitly recalls an **alternate Program slot** and then the requested Program slot using MIDI Bank Select and Program Change, before RQ1. This forces fresh saved-memory data even if the target slot was already selected, so don't use it while playing.
7. On match, commit the freshly read name and its verification timestamp, and clear pending. On mismatch, update the cache from the saved keyboard name and mark the pending rename **needs-resend**. The previous temporary rename was discarded on reload, so the user must resend before the next WRITE.
8. On timeout, Bluetooth error, or partial SysEx write, do not promote the requested name to the phone index.
9. A pending rename survives refresh/disconnection in separate localStorage. New Program selections are blocked while the pending rename is unresolved, to avoid discarding a temporary rename accidentally.
10. Ordinary Program selection does **not** automatically reread the name, avoiding unrequested SysEx requests and performance latency. The pencil's explicit **Reload** action rereads a saved Program after a forced recall. A full MIDI Sync scans all 300 slots **only after confirmation**.
11. MIDI scans always override cached names, preserving phone-only metadata. RDS and JSON imports are only snapshots marked *unverified* until compared to live hardware.
12. Names are labeled with the last-read date. A browser app cannot observe manual keyboard edits while closed/offline, and the ordinary performance selector intentionally performs no background reads. This is a **last-verified mirror**, not a continuous real-time synchronization guarantee.

## State machine

    Idle
      |
      | Enter proposed name in one field; Save
      v
    Read current saved slot from RD-2000
      |                 |
      | cache differs   | cache matches
      v                 v
    Refresh cache       DT1 temporary name write
    Abort for review    |
                        v
                  RQ1 temporary read-back
                        |               |
                        | mismatch      | matches
                        v               v
                      Error           Pending WRITE (durable on phone)
                                      |
                           physical keyboard WRITE
                                      |
                            "I pressed WRITE · verify"
                                      |
                         Load alternate slot, then saved target
                                      |
                            RQ1 saved-slot readback
                                |          |
                                | mismatch | matches
                                v          v
                        Refresh cache    Update canonical cache
                        Resend required  Clear pending

**Important:** MIDI RQ1 reads Program **temporary** memory. The key step that tests nonvolatile persistence is *reselecting the saved Program before the final RQ1*. Reading immediately after DT1 cannot prove WRITE.

## Protocol

- Default Program Control Channel: 16 (configurable; match RD-2000 System).
- MIDI Program slot index i = 0..299: CC0=84, CC32=64+floor(i/128), PC=i%128.
- Roland model ID 00 00 75; default device ID 10 hex.
- Program temporary name base address 10 00 00 00, 16 ASCII characters.
- Roland DT1 command 12 hex, four chunks of four name bytes; checksums computed over address and data; BLE packets carry 13-bit timestamp.
- Roland RQ1 command 11 hex, 16-byte data request.
- BLE service UUID 03b80e5a-ede8-4b33-a751-6ce34ec4c700; characteristic 7772e5db-3868-4112-a1a9-f2669d106bf3.
- Standard MIDI sends have no Program-save acknowledgment.
- DT1 name data and readback use **temporary** memory. Nonvolatile WRITE remains a physical RD-2000 operation.

## Tests completed

- Verified JavaScript parses.
- Simulated Bluetooth device: temporary name changes while cached name remains unchanged.
- Simulated keyboard WRITE: alternate-slot reload, target recall and RQ1 match finally commit cached name.
- Simulated no WRITE: forced reload returns old name; pending is marked needs-resend; phone follows actual stored name.
- Simulated out-of-band keyboard edit: prewrite comparison detects conflict, updates phone, and refuses to overwrite without review.
- Keyboard names changed manually must be refreshed with the pencil's explicit Reload or a confirmed full scan; an ordinary Program selection no longer performs automatic RQ1.
- Simulated offline rename: phone refuses to rename its authoritative name field.
- Shared sync page now stamps live names as instrument-verified and marks backup imports unverified.

**Hardware still to validate:** Sending DT1 name updates to the actual RD-2000 from Bluefy/MD-BT01, and the instrument's physical WRITE plus recall/readback sequence. Hardware Program selection and SysEx name reads already succeeded in user tests.

## Practical caveats

- *Cached* does not mean current if the keyboard was modified while the browser was closed. Re-sync before performance or after manual keyboard changes.
- Browser storage is per browser/device. Keep exports when moving phones or clearing Bluefy data.
- The MD-BT01 is Bluetooth MIDI, not Bluetooth audio.
- Do not rename while actively playing or with unsaved sound edits. Program recalls can drop unsaved changes.
- Partial BLE transmission may change temporary bytes but fail readback; reselect the Program to discard incomplete edits.
- Multi-device simultaneous editing is not supported and cannot guarantee 1:1 mirroring without a central synchronization service.

## Follow-up ideas

- Show verification age and a warning when stale.
- One-tap explicit sync of a selected Program (without selecting/sending a separate note).
- Optional bulk scan with resumable progress/status.
- A setlist/song model distinct from instrument Program names.
- Native iOS implementation using the same state machine if Bluetooth-web limitations emerge.

## Legacy-editor migration

The old editable local-only browser catalog (`index.html` and `program-catalog.html`) redirects to the mirror-aware `phone.html` interface. Its previous implementation is archived under `prototypes/legacy-program-catalog.html` for reference. Existing localStorage names from the legacy interface remain unverified until keyboard readback; the Program name cannot now be modified only on the phone.
