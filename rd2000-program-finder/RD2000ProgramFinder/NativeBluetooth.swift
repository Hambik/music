import Foundation
import CoreBluetooth
import SwiftUI

/// Native BLE transport. Browser code retains the tested Roland MIDI protocol.
@MainActor final class NativeBluetooth: NSObject, ObservableObject, @preconcurrency CBCentralManagerDelegate, @preconcurrency CBPeripheralDelegate {
    struct Adapter: Identifiable { let id: UUID; let name: String }
    @Published var adapters: [Adapter] = []
    @Published var status = "Bluetooth starting…"
    @Published var scanning = false
    var event: (([String: Any]) -> Void)?
    private lazy var central = CBCentralManager(delegate: self, queue: .main)
    private var scanRequested = false
    private var known: [UUID: CBPeripheral] = [:]
    private var current: CBPeripheral?
    private var characteristic: CBCharacteristic?
    private var connectReply: ((Result<[String: Any], Error>) -> Void)?
    private var connectionTimeout: Timer?
    private var scanTimeout: Timer?
    private struct Write { let bytes: Data; let reply: (Result<Void, Error>) -> Void }
    private var writes: [Write] = []
    private var writing = false
    private var notes = NativeMIDINoteLedger()
    private var playbackAllowed = false
    private var midiClock: (timestamp: Int, uptime: TimeInterval)?
    private var writeTimeout: Timer?
    private let serviceID = CBUUID(string: "03B80E5A-EDE8-4B33-A751-6CE34EC4C700")
    private let characteristicID = CBUUID(string: "7772E5DB-3868-4112-A1A9-F2669D106BF3")
    private let savedID = "nativeMIDIAdapterID"

    static func failure(_ text: String) -> NSError { NSError(domain: "RD2000", code: 1, userInfo: [NSLocalizedDescriptionKey: text]) }
    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        switch central.state {
        case .poweredOn:
            status = "Choose your Bluetooth MIDI adapter"
            if scanRequested { scan() }
        case .poweredOff: status = "Turn on Bluetooth in Settings."
        case .unauthorized: status = "Allow Bluetooth access in iPhone Settings."
        case .unsupported: status = "Bluetooth MIDI needs a physical iPhone; it is unavailable in Simulator."
        default: status = "Bluetooth is not available yet."
        }
        if central.state != .poweredOn { stopScan(); failPending(status) }
    }
    func scan() {
        scanRequested = true
        guard central.state == .poweredOn else { return }
        adapters = []; scanning = true
        central.scanForPeripherals(withServices: [serviceID])
        scanTimeout?.invalidate()
        scanTimeout = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.stopScan() }
        }
    }
    func stopScan() { scanRequested = false; if scanning { central.stopScan() }; scanning = false; scanTimeout?.invalidate() }
    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        known[peripheral.identifier] = peripheral
        if !adapters.contains(where: { $0.id == peripheral.identifier }) {
            adapters.append(Adapter(id: peripheral.identifier, name: peripheral.name ?? "Bluetooth MIDI"))
        }
    }
    func info(_ peripheral: CBPeripheral) -> [String: Any] {
        ["id": peripheral.identifier.uuidString, "name": peripheral.name ?? "Bluetooth MIDI", "connected": peripheral.state == .connected && characteristic != nil]
    }
    func remembered() -> [[String: Any]] {
        guard let raw = UserDefaults.standard.string(forKey: savedID), let id = UUID(uuidString: raw), central.state == .poweredOn else { return [] }
        let list = central.retrievePeripherals(withIdentifiers: [id])
        for p in list { known[p.identifier] = p }
        return list.map(info)
    }
    func connect(id: String, reply: @escaping (Result<[String: Any], Error>) -> Void) {
        guard central.state == .poweredOn else { reply(.failure(Self.failure(status))); return }
        guard connectReply == nil else { reply(.failure(Self.failure("A connection is already in progress."))); return }
        guard let uuid = UUID(uuidString: id), let p = known[uuid] else { reply(.failure(Self.failure("Find your adapter again."))); return }
        if current == p, p.state == .connected, let c = characteristic { reply(.success(connectionInfo(p, c))); return }
        if let previous = current, previous != p {
            silencePlayback()
            previous.delegate = nil
            central.cancelPeripheralConnection(previous)
            notes = NativeMIDINoteLedger(); midiClock = nil
        }
        playbackAllowed = false
        failWrites("Connection changed.")
        current = p; characteristic = nil; connectReply = reply; stopScan()
        p.delegate = self; status = "Connecting to \(p.name ?? "MIDI adapter")…"
        connectionTimeout = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
            Task { @MainActor in
                guard let self, let p = self.current else { return }
                self.failPending("Connection timed out. Check the adapter and try again.")
                self.central.cancelPeripheralConnection(p)
            }
        }
        if p.state == .connected { p.discoverServices([serviceID]) } else { central.connect(p) }
    }
    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        guard peripheral == current, connectReply != nil else { central.cancelPeripheralConnection(peripheral); return }
        peripheral.discoverServices([serviceID])
    }
    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard peripheral == current, connectReply != nil else { return }
        guard let service = peripheral.services?.first(where: { $0.uuid == serviceID }), error == nil else { failPending(error?.localizedDescription ?? "MIDI service unavailable."); return }
        peripheral.discoverCharacteristics([characteristicID], for: service)
    }
    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard peripheral == current, connectReply != nil, service.uuid == serviceID else { return }
        guard let c = service.characteristics?.first(where: { $0.uuid == characteristicID }), error == nil,
              c.properties.contains(.notify), c.properties.contains(.write) || c.properties.contains(.writeWithoutResponse) else {
            failPending(error?.localizedDescription ?? "Adapter needs MIDI write and notification support."); return
        }
        characteristic = c; peripheral.setNotifyValue(true, for: c)
    }
    func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral == current, characteristic == self.characteristic else { return }
        guard error == nil, characteristic.isNotifying else { failPending(error?.localizedDescription ?? "Could not enable MIDI input."); return }
        guard connectReply != nil else { return }
        UserDefaults.standard.set(peripheral.identifier.uuidString, forKey: savedID)
        status = "Connected to \(peripheral.name ?? "MIDI adapter")"
        connectionTimeout?.invalidate(); let reply = connectReply; connectReply = nil
        // A reconnect can follow transport loss while notes were sounding.
        // Release remembered notes before allowing a new playback session.
        silencePlayback()
        reply?(.success(connectionInfo(peripheral, characteristic)))
    }
    private func connectionInfo(_ p: CBPeripheral, _ c: CBCharacteristic) -> [String: Any] {
        var result = info(p)
        // Present one ordered write API; native code applies actual adapter flow control.
        result["properties"] = ["notify": true, "write": true, "writeWithoutResponse": false]
        return result
    }
    func write(_ bytes: [UInt8], reply: @escaping (Result<Void, Error>) -> Void) {
        guard let p = current, p.state == .connected, let c = characteristic else { reply(.failure(Self.failure("Connect your MIDI adapter first."))); return }
        let type: CBCharacteristicWriteType = c.properties.contains(.writeWithoutResponse) ? .withoutResponse : .withResponse
        guard !bytes.isEmpty, bytes.count <= p.maximumWriteValueLength(for: type), writes.count < 256 else {
            reply(.failure(Self.failure("MIDI packet is too large or output is busy."))); return
        }
        if !playbackAllowed && NativeMIDINoteLedger.isNoteOn(Data(bytes)) {
            reply(.failure(Self.failure("Playback paused. Tap Play to resume."))); return
        }
        writes.append(Write(bytes: Data(bytes), reply: reply)); drain()
    }
    private func drain() {
        guard !writing, let item = writes.first, let p = current, let c = characteristic else { return }
        if c.properties.contains(.writeWithoutResponse) {
            guard p.canSendWriteWithoutResponse else { armWriteTimeout(); return }
            writeTimeout?.invalidate()
            p.writeValue(item.bytes, for: c, type: .withoutResponse)
            recordSent(item.bytes); writes.removeFirst(); item.reply(.success(())); drain()
        } else {
            writing = true; armWriteTimeout(); p.writeValue(item.bytes, for: c, type: .withResponse)
        }
    }
    private func armWriteTimeout() {
        guard writeTimeout?.isValid != true else { return }
        writeTimeout = Timer.scheduledTimer(withTimeInterval: 5, repeats: false) { [weak self] _ in
            Task { @MainActor in self?.disconnect() }
        }
    }
    func peripheralIsReady(toSendWriteWithoutResponse peripheral: CBPeripheral) {
        guard peripheral == current else { return }; drain()
    }
    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral == current, characteristic == self.characteristic, writing, !writes.isEmpty else { return }
        writeTimeout?.invalidate(); writing = false
        let item = writes.removeFirst(); if error == nil { recordSent(item.bytes) }; item.reply(error.map { .failure($0) } ?? .success(())); drain()
    }
    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard peripheral == current, characteristic.uuid == characteristicID, error == nil, let data = characteristic.value else { return }
        event?(["type": "midi", "id": peripheral.identifier.uuidString, "bytes": Array(data)])
    }
    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        guard peripheral == current else { return }; failPending(error?.localizedDescription ?? "Connection failed.")
    }
    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        guard peripheral == current else { return }
        characteristic = nil; failPending("MIDI adapter disconnected.")
        event?(["type": "disconnect", "id": peripheral.identifier.uuidString])
    }
    private func recordSent(_ data: Data) {
        notes.record(data)
        let bytes = Array(data)
        if bytes.count >= 2, bytes[0] & 0x80 != 0, bytes[1] & 0x80 != 0 {
            midiClock = ((Int(bytes[0] & 0x3f) << 7) | Int(bytes[1] & 0x7f), ProcessInfo.processInfo.systemUptime)
        }
    }
    func beginPlayback() { playbackAllowed = true }
    func silencePlayback() {
        playbackAllowed = false
        // Preserve the in-flight acknowledged write; cancel queued note-ons.
        var retained: [Write] = []
        for (index, item) in writes.enumerated() {
            if NativeMIDINoteLedger.isNoteOn(item.bytes), !(writing && index == 0) {
                item.reply(.failure(Self.failure("Playback interrupted.")))
            } else { retained.append(item) }
        }
        writes = retained
        // Include an in-flight note-on, which may already have reached the instrument.
        var snapshot = notes
        if writing, let pending = writes.first { snapshot.record(pending.bytes) }
        let now = ProcessInfo.processInfo.systemUptime
        let elapsed = Int(max(0, now - (midiClock?.uptime ?? now)) * 1000)
        // Stay in the browser sender's MIDI clock domain; transmit only elapsed app time.
        let timestamp = UInt16(((midiClock?.timestamp ?? 0) + elapsed) % 8192)
        for bytes in snapshot.releases(timestamp: timestamp) { write(bytes) { _ in } }
    }
    func disconnect() {
        silencePlayback()
        if let p = current { central.cancelPeripheralConnection(p) }
        characteristic = nil; failPending("MIDI disconnected.")
    }
    private func failPending(_ message: String) {
        status = message; playbackAllowed = false; characteristic = nil
        connectionTimeout?.invalidate(); let reply = connectReply; connectReply = nil
        reply?(.failure(Self.failure(message))); failWrites(message)
    }
    private func failWrites(_ message: String) {
        writeTimeout?.invalidate(); writing = false; let pending = writes; writes = []
        pending.forEach { $0.reply(.failure(Self.failure(message))) }
    }
}

struct AdapterPicker: View {
    @ObservedObject var bluetooth: NativeBluetooth
    let select: (UUID?) -> Void
    var body: some View {
        NavigationStack {
            List {
                Section { Label(bluetooth.status, systemImage: "antenna.radiowaves.left.and.right") }
                Section("Available MIDI adapters") {
                    ForEach(bluetooth.adapters) { adapter in
                        Button { select(adapter.id) } label: { Label(adapter.name, systemImage: "pianokeys") }.padding(.vertical, 8)
                    }
                    if bluetooth.adapters.isEmpty { Text("Power on the RD-2000 and connect both MIDI plugs of your adapter.").foregroundStyle(.secondary) }
                }
                Button(bluetooth.scanning ? "Scanning…" : "Scan again") { bluetooth.scan() }.disabled(bluetooth.scanning)
            }.navigationTitle("Connect MIDI")
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { select(nil) } } }
                .onAppear { bluetooth.scan() }.onDisappear { bluetooth.stopScan() }
        }.preferredColorScheme(.dark)
    }
}
