import SwiftUI
import Security
import Speech
import AVFoundation

@MainActor enum NativeSecrets {
    private static let service = "RD2000PlusPlus"
    static func read(_ key: String) -> String {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key, kSecReturnData as String: true]
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return "" }
        return String(data: data, encoding: .utf8) ?? ""
    }
    static func save(_ value: String, key: String) throws {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
        if value.isEmpty {
            let status = SecItemDelete(q as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw NativeBluetooth.failure("Could not remove the saved connection.") }
            return
        }
        let attributes: [String: Any] = [kSecValueData as String: Data(value.utf8), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let update = SecItemUpdate(q as CFDictionary, attributes as CFDictionary)
        if update == errSecSuccess { return }
        guard update == errSecItemNotFound else { throw NativeBluetooth.failure("Could not securely update the connection.") }
        var insert = q; attributes.forEach { insert[$0.key] = $0.value }
        guard SecItemAdd(insert as CFDictionary, nil) == errSecSuccess else { throw NativeBluetooth.failure("Could not securely save the connection.") }
    }
}

private final class NoCredentialRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor final class NativeAI: ObservableObject {
    let chatGPT = NativeChatGPT()
    @Published var endpoint = UserDefaults.standard.string(forKey: "nativeAIEndpoint") ?? ""
    @Published var token = NativeSecrets.read("composerToken")
    @Published var apiKey = NativeSecrets.read("openAIKey")
    @Published var mode = UserDefaults.standard.string(forKey: "nativeAIMode") ?? "chatgpt"
    @Published var model = UserDefaults.standard.string(forKey: "nativeAIModel") ?? "gpt-5.5"
    private let session = URLSession(configuration: .ephemeral, delegate: NoCredentialRedirects(), delegateQueue: nil)
    var configured: Bool {
        let prefs = UserDefaults.standard
        switch mode {
        case "chatgpt": return chatGPT.configured
        case "openai": return !apiKey.isEmpty && prefs.bool(forKey: "apiSharing")
        case "service": return !endpoint.isEmpty && !token.isEmpty && prefs.string(forKey: "serviceSharing") == endpoint
        default: return false
        }
    }
    var label: String { mode == "chatgpt" ? "ChatGPT plan" : (mode == "openai" ? "OpenAI API" : "Private AI service") }
    func save(mode: String, key: String, model: String, endpoint: String, token: String) throws {
        let text = endpoint.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if mode == "service", !text.isEmpty {
            guard let url = URL(string: text), url.scheme == "https", url.host != nil, url.user == nil, url.password == nil, url.query == nil, url.fragment == nil else {
                throw NativeBluetooth.failure("Enter the HTTPS address of your composer service.")
            }
        }
        let selectedModel = model.trimmingCharacters(in: .whitespacesAndNewlines)
        guard selectedModel.range(of: "^[a-zA-Z0-9._:-]+$", options: .regularExpression) != nil else { throw NativeBluetooth.failure("Enter an OpenAI model ID.") }
        try NativeSecrets.save(key.trimmingCharacters(in: .whitespacesAndNewlines), key: "openAIKey")
        try NativeSecrets.save(token.trimmingCharacters(in: .whitespacesAndNewlines), key: "composerToken")
        self.endpoint = text; self.token = NativeSecrets.read("composerToken"); self.apiKey = NativeSecrets.read("openAIKey")
        self.mode = mode; self.model = selectedModel
        UserDefaults.standard.set(text, forKey: "nativeAIEndpoint")
        UserDefaults.standard.set(mode, forKey: "nativeAIMode")
        UserDefaults.standard.set(selectedModel, forKey: "nativeAIModel")
    }
    func disconnect() throws {
        try NativeSecrets.save("", key: "openAIKey"); try NativeSecrets.save("", key: "composerToken")
        apiKey = ""; token = ""; endpoint = ""
        for key in ["nativeAIEndpoint", "apiSharing", "serviceSharing"] { UserDefaults.standard.removeObject(forKey: key) }
    }
    func verify() async throws -> String {
        guard mode == "openai", !apiKey.isEmpty else { throw NativeBluetooth.failure("Save your OpenAI API key first.") }
        var request = URLRequest(url: URL(string: "https://api.openai.com/v1/models/" + model)!)
        request.timeoutInterval = 20; request.setValue("Bearer " + apiKey, forHTTPHeaderField: "Authorization")
        let (_, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw NativeBluetooth.failure("No response from OpenAI.") }
        guard http.statusCode == 200 else {
            throw NativeBluetooth.failure(http.statusCode == 401 ? "The API key was not accepted." : "Model access could not be verified (\(http.statusCode)). Check your model and account permissions.")
        }
        return "API key accepted. Model access verified. Composing uses your API credits."
    }
    func compose(_ body: [String: Any]) async throws -> Any {
        guard configured else { throw NativeBluetooth.failure("Connect OpenAI in AI settings first.") }
        if mode == "chatgpt" {
            guard let file = Bundle.main.url(forResource: "compose-contract", withExtension: "json", subdirectory: "Web"),
                  let contract = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any] else { throw NativeBluetooth.failure("The composition contract is missing from this build.") }
            return try await chatGPT.compose(body, contract: contract)
        }
        var request: URLRequest
        if mode == "openai" {
            guard let file = Bundle.main.url(forResource: "compose-contract", withExtension: "json", subdirectory: "Web"),
                  let contract = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any] else { throw NativeBluetooth.failure("The composition contract is missing from this build.") }
            request = URLRequest(url: URL(string: "https://api.openai.com/v1/responses")!)
            request.setValue("Bearer " + apiKey, forHTTPHeaderField: "Authorization")
            request.httpBody = try NativeComposerProtocol.request(body, model: model, contract: contract)
        } else {
            guard let url = URL(string: endpoint + "/compose") else { throw NativeBluetooth.failure("The AI service address is invalid.") }
            request = URLRequest(url: url); request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        request.httpMethod = "POST"; request.timeoutInterval = 90
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let usingOpenAI = mode == "openai"
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw NativeBluetooth.failure("No response from the AI service.") }
        if usingOpenAI { return try NativeComposerProtocol.response(data, status: http.statusCode) }
        guard data.count < 2_000_000 else { throw NativeBluetooth.failure("AI response was too large.") }
        let result = try JSONSerialization.jsonObject(with: data)
        guard (200..<300).contains(http.statusCode) else {
            throw NativeBluetooth.failure((result as? [String: Any])?["error"] as? String ?? "The AI service could not complete this request.")
        }
        return result
    }
}

struct AISettingsView: View {
    @ObservedObject var ai: NativeAI
    let close: () -> Void
    @State private var mode = "chatgpt"
    @State private var key = ""
    @State private var model = "gpt-5.5"
    @State private var endpoint = ""
    @State private var token = ""
    @State private var notice = ""
    @State private var failed = false
    @State private var checking = false
    @AppStorage("apiSharing") private var apiSharing = false
    @AppStorage("serviceSharing") private var serviceSharing = ""
    @State private var allowService = false
    private func save() throws {
        try ai.save(mode: mode, key: key, model: model, endpoint: endpoint, token: token)
        if mode == "service" { serviceSharing = allowService ? ai.endpoint : "" }
    }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Label("Your music. Your AI connection.", systemImage: "sparkles")
                    Text("Connect your ChatGPT plan for text and spoken prompts. Your connection stays in iOS Keychain.").font(.subheadline).foregroundStyle(.secondary)
                    Picker("Connect using", selection: $mode) {
                        Text("ChatGPT subscription").tag("chatgpt")
                        Text("API key (advanced)").tag("openai")
                        Text("Private AI service").tag("service")
                    }
                }
                if mode == "chatgpt" {
                    ChatGPTConnectionView(connection: ai.chatGPT)
                } else if mode == "openai" {
                    Section("OpenAI account") {
                        SecureField("Paste your personal API key", text: $key).textInputAutocapitalization(.never).autocorrectionDisabled()
                        Toggle("Allow prompts, recent conversation and arrangements to be sent to OpenAI", isOn: $apiSharing)
                        Text("API usage has separate billing from your ChatGPT subscription. This connects your OpenAI API account; it is not ChatGPT sign-in.").font(.footnote).foregroundStyle(.secondary)
                        TextField("Model", text: $model).textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button(checking ? "Checking…" : "Save & verify connection") {
                            checking = true; notice = ""; failed = false
                            Task { @MainActor in
                                do { try save(); notice = try await ai.verify() }
                                catch { failed = true; notice = error.localizedDescription }
                                checking = false
                            }
                        }.disabled(checking || key.isEmpty)
                    }
                } else {
                    Section("Personal AI service") {
                        TextField("https://your-composer.workers.dev", text: $endpoint).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                        Toggle("Allow prompts, recent conversation and arrangements to be sent to this service and its AI provider", isOn: $allowService)
                            .disabled(endpoint.isEmpty)
                            .onChange(of: allowService) { _, allowed in if !allowed { serviceSharing = "" } }
                        SecureField("Composer access token", text: $token).textInputAutocapitalization(.never).autocorrectionDisabled()
                        Text("For the included Cloudflare Worker. Its OpenAI key stays on the server; your service access token is stored in Keychain.").font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Section("Voice prompts") {
                    Label("Speak, review, then send", systemImage: "mic")
                    Text("Voice input uses Apple speech recognition. iOS may send speech to Apple for transcription. Your text is sent to the selected AI connection only when you tap Send.").font(.footnote).foregroundStyle(.secondary)
                }
                if !notice.isEmpty { Text(notice).foregroundStyle(failed ? .red : .green) }
                if mode != "chatgpt" {
                    Button("Save connection") {
                        do { try save(); close() } catch { failed = true; notice = error.localizedDescription }
                    }.disabled(checking)
                }
                if mode != "chatgpt", !ai.apiKey.isEmpty || !ai.token.isEmpty { Button("Disconnect & remove credentials", role: .destructive) {
                    do { try ai.disconnect(); close() } catch { failed = true; notice = error.localizedDescription }
                } }
            }.navigationTitle("AI connection")
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { ai.chatGPT.cancelSignIn(); close() } } }
                .onAppear { mode = ai.mode; key = ai.apiKey; model = ai.model; endpoint = ai.endpoint; token = ai.token
                    allowService = !endpoint.isEmpty && endpoint == serviceSharing
                }
                .onChange(of: endpoint) { _, value in
                    if value != ai.endpoint { allowService = false; token = "" }
                }
                .onChange(of: mode) { _, value in
                    ai.mode = value; UserDefaults.standard.set(value, forKey: "nativeAIMode")
                }
        }.preferredColorScheme(.dark)
    }
}

@MainActor final class NativeSpeech {
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var finish: ((Result<String, Error>) -> Void)?
    private var timeout: Timer?
    private var transcript = ""
    private var generation = UUID()
    var isRecording: Bool { engine?.isRunning == true }
    func start(update: @escaping (String) -> Void, reply: @escaping (Result<String, Error>) -> Void) async {
        guard finish == nil else { reply(.failure(NativeBluetooth.failure("Voice input is already active."))); return }
        finish = reply; generation = UUID(); let attempt = generation; transcript = ""
        let authorization = await withCheckedContinuation { continuation in SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) } }
        guard generation == attempt, finish != nil else { return }
        guard authorization == .authorized else { complete(.failure(NativeBluetooth.failure("Allow Speech Recognition in iPhone Settings, or type your prompt."))); return }
        let mic = await AVAudioApplication.requestRecordPermission()
        guard generation == attempt, finish != nil else { return }
        guard mic else { complete(.failure(NativeBluetooth.failure("Allow Microphone access in iPhone Settings, or type your prompt."))); return }
        guard let recognizer = SFSpeechRecognizer(locale: .current), recognizer.isAvailable else { complete(.failure(NativeBluetooth.failure("Speech recognition is unavailable. You can type your prompt."))); return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: [.duckOthers]); try session.setActive(true)
            let engine = AVAudioEngine(); let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            request.taskHint = .dictation
            request.contextualStrings = ["BPM", "RD-2000", "bossa nova", "swing", "shuffle", "syncopation",
                                         "snare", "hi-hat", "kick drum", "walking bass", "Rhodes", "arpeggio",
                                         "four four", "six eight", "twelve bars", "crescendo", "MIDI"]
            let input = engine.inputNode; let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { throw NativeBluetooth.failure("No microphone is available.") }
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
            self.engine = engine; self.request = request
            task = recognizer.recognitionTask(with: request) { [weak self] result, error in
                Task { @MainActor in
                    guard let self, self.finish != nil, self.generation == attempt else { return }
                    if let text = result?.bestTranscription.formattedString, !text.isEmpty, text != self.transcript {
                        self.transcript = text
                        update(text)
                    }
                    if result?.isFinal == true { self.finishTranscript() }
                    else if let error { self.complete(self.transcript.isEmpty ? .failure(error) : .success(self.transcript)) }
                }
            }
            engine.prepare(); try engine.start(); update("")
            timeout = Timer.scheduledTimer(withTimeInterval: 45, repeats: false) { [weak self] _ in Task { @MainActor in self?.stop() } }
        } catch { complete(.failure(error)) }
    }
    func stop() {
        guard finish != nil else { return }
        guard let engine, engine.isRunning else { cancel(); return }
        engine.stop(); request?.endAudio(); timeout?.invalidate()
        // Allow the recognition service to return the final words after Stop.
        timeout = Timer.scheduledTimer(withTimeInterval: transcript.isEmpty ? 3 : 1.5, repeats: false) { [weak self] _ in Task { @MainActor in self?.finishTranscript() } }
    }
    func cancel() { complete(.failure(NativeBluetooth.failure("Voice input cancelled."))) }
    private func finishTranscript() { complete(transcript.isEmpty ? .failure(NativeBluetooth.failure("No speech was recognized. Please try again.")) : .success(transcript)) }
    private func complete(_ result: Result<String, Error>) {
        let callback = finish; finish = nil; generation = UUID(); timeout?.invalidate()
        engine?.stop(); engine?.inputNode.removeTap(onBus: 0); request?.endAudio(); task?.cancel()
        engine = nil; request = nil; task = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        callback?(result)
    }
}
