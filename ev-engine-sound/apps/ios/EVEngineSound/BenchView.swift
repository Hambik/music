import SwiftUI
import AVFoundation
import AudioToolbox
import Combine
import Darwin

private final class AudioCore {
    let pointer: OpaquePointer
    init?(rate: Double) {
        guard let pointer = ev_audio_create(rate) else { return nil }
        self.pointer = pointer
    }
    deinit { ev_audio_destroy(pointer) }
}

@MainActor
private final class BenchAudio {
    private var engine: AVAudioEngine?
    private var node: AVAudioSourceNode?
    private var core: AudioCore?

    func start() throws {
        if engine != nil { return }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        try session.setActive(true)
        let rate = 48_000.0
        guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1),
              let core = AudioCore(rate: rate) else { throw AudioError.unavailable }
        let engine = AVAudioEngine()
        let source = AVAudioSourceNode(format: format) { _, _, count, list in
            // Standard mono float format. The C renderer uses no allocation,
            // network I/O or locks; parameter updates are atomic.
            let buffers = UnsafeMutableAudioBufferListPointer(list)
            guard buffers.count == 1, let data = buffers[0].mData,
                  Int(buffers[0].mDataByteSize) >= Int(count) * MemoryLayout<Float>.size else {
                for buffer in buffers {
                    if let memory = buffer.mData {
                        memset(memory, 0, Int(buffer.mDataByteSize))
                    }
                }
                return noErr
            }
            ev_audio_render(core.pointer, data.assumingMemoryBound(to: Float.self), Int(count))
            return noErr
        }
        engine.attach(source)
        engine.connect(source, to: engine.mainMixerNode, format: format)
        engine.prepare()
        do { try engine.start() }
        catch {
            engine.stop()
            engine.detach(source)
            try? session.setActive(false, options: [.notifyOthersOnDeactivation])
            throw error
        }
        self.core = core
        self.node = source
        self.engine = engine
    }

    func publish(_ model: ev_bench, volume: Double) {
        guard let core else { return }
        var copy = model
        ev_audio_publish(core.pointer, &copy, volume)
    }

    func shutdown() {
        engine?.stop()
        if let node { engine?.detach(node) }
        node = nil
        engine = nil
        core = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }
    private enum AudioError: Error { case unavailable }
}

@MainActor
private final class BenchController: ObservableObject {
    @Published var model = ev_bench_make(0)
    @Published var volume = 0.35
    @Published var error: String?
    private let audio = BenchAudio()
    private var previous: TimeInterval?

    func profile(_ index: Int32) {
        guard model.running == 0 else { return }
        model = ev_bench_make(index)
    }

    func toggle() {
        if model.running != 0 {
            ev_bench_stop(&model)
            audio.publish(model, volume: volume)
            previous = nil
        } else {
            do {
                try audio.start()
                ev_bench_start(&model)
                previous = ProcessInfo.processInfo.systemUptime
                error = nil
            } catch {
                self.error = "Audio preview could not start: \(error.localizedDescription)"
                audio.shutdown()
            }
        }
    }

    func advance() {
        guard model.running != 0 else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let dt = now - (previous ?? now)
        previous = now
        if dt > 0.25 { shutdown(); return }
        ev_bench_step(&model, dt)
        audio.publish(model, volume: volume)
    }

    func shift(_ direction: Int32) {
        if model.automatic == 0 { _ = ev_bench_shift(&model, direction) }
    }

    func shutdown() {
        ev_bench_stop(&model)
        audio.publish(model, volume: 0)
        audio.shutdown()
        previous = nil
    }
}

@MainActor
struct BenchView: View {
    @StateObject private var controller = BenchController()
    @Environment(\.scenePhase) private var phase
    private let timer = Timer.publish(every: 0.02, on: .main, in: .common).autoconnect()

    var body: some View {
        Form {
            Section {
                Picker("Engine profile", selection: Binding(
                    get: { controller.model.profile },
                    set: { controller.profile($0) }
                )) {
                    Text("GT R · 7-speed").tag(Int32(0))
                    Text("SL 63 · 9-speed").tag(Int32(1))
                }
                .disabled(controller.model.running != 0)
                Button(controller.model.running == 0 ? "Start preview" : "Stop preview") {
                    controller.toggle()
                }
                if let error = controller.error { Text(error).foregroundStyle(.red) }
                Text("Original synthetic engine preview. Simulation only; not connected to the vehicle.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Section("Virtual powertrain") {
                VStack(alignment: .leading, spacing: 8) {
                    Text("\(Int(controller.model.rpm)) RPM")
                        .font(.system(.largeTitle, design: .monospaced).weight(.semibold))
                    ProgressView(value: min(controller.model.rpm, 7000), total: 7000)
                        .tint(controller.model.rpm > 6300 ? .red : .orange)
                    HStack {
                        Text(String(format: "%.0f mph", controller.model.speed_mps * 2.2369363))
                        Spacer()
                        Text(controller.model.neutral != 0 ? "N" : String(controller.model.gear))
                            .font(.title2.monospacedDigit().bold())
                    }
                }
                Toggle("Free rev (neutral)", isOn: Binding(
                    get: { controller.model.neutral != 0 },
                    set: { controller.model.neutral = $0 ? 1 : 0 }
                ))
                Toggle("Automatic shifts", isOn: Binding(
                    get: { controller.model.automatic != 0 },
                    set: { controller.model.automatic = $0 ? 1 : 0 }
                ))
                HStack {
                    Button { controller.shift(-1) } label: { Label("Downshift", systemImage: "minus") }
                        .buttonStyle(.borderless)
                    Spacer()
                    Button { controller.shift(1) } label: { Label("Upshift", systemImage: "plus") }
                        .buttonStyle(.borderless)
                }
                .disabled(controller.model.automatic != 0 || controller.model.neutral != 0)
            }
            .disabled(controller.model.running == 0)

            Section("Inputs") {
                if controller.model.neutral != 0 {
                    control("Rev", value: $controller.model.rev)
                } else {
                    control("Throttle", value: $controller.model.throttle)
                }
                control("Brake", value: $controller.model.brake)
                Button("Release inputs") {
                    controller.model.throttle = 0
                    controller.model.rev = 0
                    controller.model.brake = 0
                }
            }
            .disabled(controller.model.running == 0)

            Section("Sound") {
                control("Preview level", value: $controller.volume)
                Text("For bench testing only. Start at low device volume. Stop before operating a vehicle.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Engine lab")
        .navigationBarTitleDisplayMode(.inline)
        .onReceive(timer) { _ in controller.advance() }
        .onDisappear { controller.shutdown() }
        .onChange(of: phase) { value in
            if value != .active { controller.shutdown() }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in
            controller.shutdown()
        }
    }

    private func control(_ label: String, value: Binding<Double>) -> some View {
        VStack(alignment: .leading) {
            LabeledContent(label, value: String(format: "%.0f%%", value.wrappedValue * 100))
            Slider(value: value, in: 0...1)
        }
    }
}
