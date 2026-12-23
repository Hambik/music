import Foundation
@main struct MIDINoteLedgerTests {
 static func main() {
  var ledger = NativeMIDINoteLedger()
  ledger.record(Data([0x80,0x80,0x90,60,100]))
  ledger.record(Data([0x80,0x80,0x91,60,90]))
  ledger.record(Data([0x80,0x80,0xf0,65,0]))
  assert(ledger.active.count == 2)
  ledger.record(Data([0x80,0x80,0x90,60,0]))
  assert(ledger.active.count == 1)
  assert(ledger.releases(timestamp: 129) == [[0x81,0x81,0x81,60,0]])
  ledger.record(Data([0x80,0x80,0x81,60,0]))
  assert(ledger.active.isEmpty)
  assert(!NativeMIDINoteLedger.isNoteOn(Data([0x80,0x80,0xbf,0,84])))
  assert(!NativeMIDINoteLedger.isNoteOn(Data([0x80,0x80,0x90,60,0])))
  print("PASS: MIDI note ledger distinguishes channels, note-off/zero velocity, and ignores SysEx/control changes.")
 }
}
