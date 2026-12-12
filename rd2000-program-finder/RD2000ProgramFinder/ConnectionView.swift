import SwiftUI

struct ConnectionView: View {
    @ObservedObject var bluetooth: BLEMIDIManager
    @ObservedObject var midi: MIDIService
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(bluetooth.status).foregroundStyle(.secondary)
                    Button("Scan for BLE MIDI devices") { bluetooth.scan() }
                } header: {
                    Text("Bluetooth MIDI")
                } footer: {
                    Text("Connect a WIDI Master / other standard BLE MIDI device. If it's already connected by iOS, it may appear directly in the MIDI outputs below.")
                }
                Section("Discovered adapters") {
                    if bluetooth.devices.isEmpty {
                        Text("No adapters found yet. Power on your keyboard and check the adapter LED.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(bluetooth.devices) { device in
                        Button {
                            bluetooth.connect(to: device.id)
                        } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(device.name)
                                    Text(device.connected ? "Bluetooth connected" : "Tap to connect")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                if device.connected { Image(systemName: "checkmark.circle.fill").foregroundStyle(.green) }
                            }
                        }
                    }
                }
                Section {
                    Button("Refresh MIDI outputs") { midi.refreshDestinations() }
                    if midi.outputs.isEmpty {
                        Text("No MIDI outputs available. Connect the adapter above first.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(midi.outputs) { device in
                        Button {
                            midi.selectedOutputName = device.name
                        } label: {
                            HStack {
                                Text(device.name).foregroundStyle(.primary)
                                Spacer()
                                if midi.selectedOutputName == device.name {
                                    Image(systemName: "checkmark.circle.fill").foregroundStyle(.green)
                                }
                            }
                        }
                    }
                } header: {
                    Text("Choose MIDI output destination")
                } footer: {
                    Text("Select the WIDI / RD-2000 endpoint, not an unrelated synth or another app. Program changes are sent only to the chosen output.")
                }
                Section("RD-2000 Program Control Channel") {
                    Picker("Channel", selection: $midi.channel) {
                        ForEach(1...16, id: \.self) { channel in Text("\(channel)").tag(channel) }
                    }
                    Text("The app defaults to MIDI channel 16. Set the keyboard's MENU → SYSTEM → Program Control Channel to the same value and save with WRITE.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("MIDI connection")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
