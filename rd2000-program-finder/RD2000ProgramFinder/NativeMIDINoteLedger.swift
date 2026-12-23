import Foundation

/// Tracks only the single-message BLE packets emitted by the composer.
/// Program selection and SysEx packets cannot be mistaken for note events.
struct NativeMIDINoteLedger {
    private(set) var active = Set<Int>()
    static func isNoteOn(_ data: Data) -> Bool {
        let b = Array(data)
        return b.count == 5 && b[0] & 0x80 != 0 && b[1] & 0x80 != 0 && b[2] & 0xf0 == 0x90 && b[3] < 128 && b[4] > 0 && b[4] < 128
    }
    mutating func record(_ data: Data) {
        let b = Array(data)
        guard b.count == 5, b[0] & 0x80 != 0, b[1] & 0x80 != 0, b[3] < 128, b[4] < 128 else { return }
        let key = Int(b[2] & 15) * 128 + Int(b[3])
        if Self.isNoteOn(data) { active.insert(key) }
        else if b[2] & 0xf0 == 0x80 || b[2] & 0xf0 == 0x90 { active.remove(key) }
    }
    func releases(timestamp: UInt16) -> [[UInt8]] {
        active.sorted().map { key in
            [0x80 | UInt8((timestamp >> 7) & 0x3f), 0x80 | UInt8(timestamp & 0x7f), 0x80 | UInt8(key / 128), UInt8(key % 128), 0]
        }
    }
}
