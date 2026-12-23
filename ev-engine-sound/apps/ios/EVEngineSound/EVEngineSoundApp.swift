import SwiftUI
import Foundation

@main
struct EVEngineSoundApp: App {
    var body: some Scene {
        WindowGroup { ContentView() }
    }
}

@MainActor
struct ContentView: View {
    @StateObject private var receiver = DiagnosticReceiver()
    @Environment(\.scenePhase) private var scenePhase
    @State private var pairingKey = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    NavigationLink("Engine lab (bench preview)") {
                        BenchView().onAppear { receiver.stop() }
                    }
                }
                Section {
                    NavigationLink("Phone sensors (diagnostic)") {
                        MotionDiagnosticView().onAppear { receiver.stop() }
                    }
                }
                Section("Tesla telemetry") {
                    Text(receiver.status)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    SecureField("Bridge pairing key", text: $pairingKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .disabled(receiver.running)
                    Button(receiver.running ? "Disconnect" : "Listen") {
                        if receiver.running { receiver.stop() }
                        else { receiver.start(keyText: pairingKey) }
                    }
                    Text("Connect to the same private Wi-Fi as the bridge. Use this phone’s Wi-Fi IPv4 address as the bridge destination. Port 45863.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section {
                    LabeledContent("Source", value: receiver.sample?.source ?? "—")
                    LabeledContent("Speed", value: speedText)
                    LabeledContent("Drive selector", value: receiver.sample?.selector ?? "—")
                    LabeledContent("Brake", value: brakeText)
                    VStack(alignment: .leading, spacing: 8) {
                        LabeledContent("Accelerator", value: pedalText)
                        ProgressView(value: receiver.sample?.accelerator ?? 0, total: 1)
                    }
                    LabeledContent("Accepted packets", value: String(receiver.packetCount))
                } header: { Text("Live readings") }

                Section {
                    Label("Audio disabled", systemImage: "speaker.slash.fill")
                    Text("Candidate signals only. No vehicle commands. Audio remains disabled until vehicle validation.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("EV Engine Sound")
        }
        .onChange(of: scenePhase) { phase in
            if phase == .background { receiver.stop() }
        }
    }

    private var speedText: String {
        guard let speed = receiver.sample?.speed_mps else { return "—" }
        return String(format: "%.1f mph", speed * 2.2369363)
    }
    private var pedalText: String {
        guard let pedal = receiver.sample?.accelerator else { return "—" }
        return String(format: "%.0f%%", pedal * 100)
    }
    private var brakeText: String {
        guard let brake = receiver.sample?.brake else { return "—" }
        return brake ? "Pressed" : "Released"
    }
}
