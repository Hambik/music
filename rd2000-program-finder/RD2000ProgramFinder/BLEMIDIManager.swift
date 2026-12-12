import Foundation
import CoreBluetooth
import CoreMIDI
import Combine

struct BLEMIDIDevice: Identifiable {
    let id: UUID
    let name: String
    let connected: Bool
}

final class BLEMIDIManager: NSObject, ObservableObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    // Standard Bluetooth LE MIDI service and characteristic UUIDs.
    private let serviceUUID = CBUUID(string: "03B80E5A-EDE8-4B33-A751-6CE34EC4C700")
    private let characteristicUUID = CBUUID(string: "7772E5DB-3868-4112-A1A9-F2669D106BF3")
    @Published private(set) var devices: [BLEMIDIDevice] = []
    @Published private(set) var status = "Bluetooth starting…"
    @Published private(set) var isScanning = false

    var onMIDIReady: (() -> Void)?
    private var central: CBCentralManager!
    private var peripherals: [UUID: CBPeripheral] = [:]

    override init() {
        super.init()
        central = CBCentralManager(delegate: self, queue: .main)
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        switch central.state {
        case .poweredOn: status = "Bluetooth ready"; scan()
        case .poweredOff: status = "Enable Bluetooth in iPhone Settings"; isScanning = false
        case .unauthorized: status = "Allow Bluetooth permission in Settings"; isScanning = false
        case .unsupported: status = "Bluetooth LE unsupported on this device"; isScanning = false
        default: status = "Bluetooth unavailable"; isScanning = false
        }
    }

    func scan() {
        guard central.state == .poweredOn else {
            status = "Bluetooth is not available"; return
        }
        central.scanForPeripherals(withServices: [serviceUUID],
                                   options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
        isScanning = true
        status = "Searching for Bluetooth MIDI adapters…"
    }

    func stopScan() {
        central.stopScan()
        isScanning = false
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                        advertisementData: [String: Any], rssi RSSI: NSNumber) {
        peripherals[peripheral.identifier] = peripheral
        updateDevices()
    }

    func connect(to id: UUID) {
        guard let peripheral = peripherals[id] else { return }
        status = "Connecting to \(peripheral.name ?? "MIDI device")…"
        central.connect(peripheral, options: nil)
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.delegate = self
        status = "Checking BLE MIDI service…"
        peripheral.discoverServices([serviceUUID])
        updateDevices()
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        if let error { status = "Service discovery error: \(error.localizedDescription)"; return }
        guard let service = peripheral.services?.first(where: { $0.uuid == serviceUUID }) else {
            status = "Device has no standard BLE MIDI service"; return
        }
        peripheral.discoverCharacteristics([characteristicUUID], for: service)
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService,
                    error: Error?) {
        if let error { status = "Characteristic discovery error: \(error.localizedDescription)"; return }
        guard service.characteristics?.contains(where: { $0.uuid == characteristicUUID }) == true else {
            status = "Device doesn't advertise BLE MIDI characteristic"; return
        }
        // Tell the system Core MIDI driver to expose newly connected BLE peripherals
        // as standard MIDI input/output endpoints.
        let result = MIDIBluetoothDriverActivateAllConnections()
        if result == noErr {
            status = "Bluetooth connected. Choose its MIDI output below."
            stopScan()
            onMIDIReady?()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { [weak self] in self?.onMIDIReady?() }
        } else {
            status = "Connected over BLE; MIDI activation error \(result)"
        }
        updateDevices()
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        status = "Connection failed: \(error?.localizedDescription ?? "unknown error")"
        updateDevices()
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral,
                        error: Error?) {
        status = "Bluetooth device disconnected"
        updateDevices()
        onMIDIReady?()
    }

    private func updateDevices() {
        devices = peripherals.values.map {
            BLEMIDIDevice(id: $0.identifier, name: $0.name ?? "BLE MIDI device", connected: $0.state == .connected)
        }.sorted { $0.name < $1.name }
    }
}
