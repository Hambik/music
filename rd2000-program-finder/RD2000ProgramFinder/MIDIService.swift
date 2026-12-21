import Foundation
import CoreMIDI
import Combine

struct MIDIOutputDevice: Identifiable, Hashable {
    let id: MIDIEndpointRef
    let name: String
}

final class MIDIService: ObservableObject {
    @Published private(set) var outputs: [MIDIOutputDevice] = []
    @Published var selectedOutputName: String? {
        didSet { UserDefaults.standard.set(selectedOutputName, forKey: "selectedMIDIOutput") }
    }
    @Published var channel: Int {
        didSet { UserDefaults.standard.set(channel, forKey: "midiChannel") }
    }
    @Published var lastMessage = "No Program Change sent yet"

    private var client: MIDIClientRef = 0
    private var outputPort: MIDIPortRef = 0

    init() {
        let storedChannel = UserDefaults.standard.integer(forKey: "midiChannel")
        channel = (1...16).contains(storedChannel) ? storedChannel : 16
        selectedOutputName = UserDefaults.standard.string(forKey: "selectedMIDIOutput")
        let clientResult = MIDIClientCreateWithBlock("RD-2000 Program Finder" as CFString, &client) { [weak self] _ in
            DispatchQueue.main.async { self?.refreshDestinations() }
        }
        if clientResult == noErr {
            let portResult = MIDIOutputPortCreate(client, "Program Selector" as CFString, &outputPort)
            if portResult != noErr { lastMessage = "Couldn't create MIDI output port (\(portResult))" }
        } else {
            lastMessage = "Couldn't create MIDI client (\(clientResult))"
        }
        refreshDestinations()
    }

    deinit {
        if outputPort != 0 { MIDIPortDispose(outputPort) }
        if client != 0 { MIDIClientDispose(client) }
    }

    var selectedDestination: MIDIOutputDevice? {
        outputs.first(where: { $0.name == selectedOutputName })
    }

    var isReady: Bool { outputPort != 0 && selectedDestination != nil }

    func refreshDestinations() {
        let count = MIDIGetNumberOfDestinations()
        var result: [MIDIOutputDevice] = []
        for i in 0..<count {
            let endpoint = MIDIGetDestination(i)
            guard endpoint != 0 else { continue }
            var cfName: Unmanaged<CFString>?
            let status = MIDIObjectGetStringProperty(endpoint, kMIDIPropertyDisplayName, &cfName)
            let name = status == noErr ? (cfName?.takeRetainedValue() as String? ?? "MIDI destination \(i + 1)") : "MIDI destination \(i + 1)"
            result.append(MIDIOutputDevice(id: endpoint, name: name))
        }
        outputs = result
    }

    @discardableResult
    func send(_ entry: ProgramEntry) -> Bool {
        guard let device = selectedDestination, outputPort != 0 else {
            lastMessage = "Not sent: select a connected MIDI output first"
            return false
        }
        let statusByte: UInt8 = 0xB0 | UInt8(channel - 1)
        let pcByte: UInt8 = 0xC0 | UInt8(channel - 1)
        let messages: [[UInt8]] = [
            [statusByte, 0, entry.midiMSB],      // CC 0: Bank Select MSB
            [statusByte, 32, entry.midiLSB],     // CC 32: Bank Select LSB
            [pcByte, entry.midiProgram]          // PC: zero-based program
        ]

        // Assemble the three events into one packet list, in the specified order.
        // Keep the packet memory alive until MIDISend returns.
        let capacity = 256
        let storage = UnsafeMutableRawPointer.allocate(byteCount: capacity,
                                                        alignment: MemoryLayout<MIDIPacketList>.alignment)
        defer { storage.deallocate() }
        let list = storage.bindMemory(to: MIDIPacketList.self, capacity: 1)
        var packet = MIDIPacketListInit(list)
        for message in messages {
            let next: UnsafeMutablePointer<MIDIPacket>? = message.withUnsafeBufferPointer { bytes in
                MIDIPacketListAdd(list, capacity, packet, 0, message.count, bytes.baseAddress!)
            }
            guard let appended = next else {
                lastMessage = "Not sent: couldn't create MIDI packet"
                return false
            }
            packet = appended
        }
        let result = MIDISend(outputPort, device.id, list)
        if result == noErr {
            lastMessage = "MIDI sent: \(entry.slot) → \(device.name). RD-2000 acknowledgment not available."
            return true
        }
        lastMessage = "MIDI send failed (OSStatus \(result))"
        return false
    }
}
