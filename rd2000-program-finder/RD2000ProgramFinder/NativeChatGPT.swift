import SwiftUI
import AuthenticationServices
import Network

/// Bound to IPv4 loopback only. The listener exists only during the browser authorization attempt.
@MainActor final class ChatGPTCallbackListener {
    private var listener: NWListener?
    private var connections = [NWConnection]()
    private var ready: CheckedContinuation<URL, Error>?
    private var waiter: CheckedContinuation<String, Error>?
    private var outcome: Result<String, Error>?
    private var expectedState = ""
    private var timer: Task<Void, Never>?
    private var port: UInt16 = 0
    func start(state: String) async throws -> URL {
        expectedState = state
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        let server = try NWListener(using: parameters)
        listener = server
        server.newConnectionHandler = { [weak self] connection in
            Task { @MainActor in self?.receive(connection) }
        }
        server.stateUpdateHandler = { [weak self] status in
            Task { @MainActor in
                guard let self else { return }
                switch status {
                case .ready:
                    guard let port = server.port?.rawValue else { self.stop(ChatGPTProtocol.failure("No local callback port is available.")); return }
                    self.port = port
                    let callback = URL(string: "http://127.0.0.1:\(port)/auth/callback")!
                    self.ready?.resume(returning: callback); self.ready = nil
                case .failed: self.stop(ChatGPTProtocol.failure("Could not start the iPhone sign-in callback."))
                default: break
                }
            }
        }
        timer = Task { [weak self] in
            try? await Task.sleep(for: .seconds(600))
            guard !Task.isCancelled else { return }
            self?.stop(ChatGPTProtocol.failure("Sign-in timed out. Please try again."))
        }
        return try await withCheckedThrowingContinuation { continuation in
            ready = continuation; server.start(queue: .main)
        }
    }
    func result() async throws -> String {
        if let outcome { return try outcome.get() }
        return try await withCheckedThrowingContinuation { waiter = $0 }
    }
    func stop(_ error: Error = ChatGPTProtocol.failure("Sign-in cancelled.")) {
        ready?.resume(throwing: error); ready = nil
        if outcome == nil { outcome = .failure(error) }
        if let outcome { waiter?.resume(with: outcome); waiter = nil }
        timer?.cancel(); timer = nil
        listener?.cancel(); listener = nil
        connections.forEach { $0.cancel() }; connections.removeAll()
    }
    private func receive(_ connection: NWConnection) {
        guard connections.count < 8 else { connection.cancel(); return }
        connections.append(connection); connection.start(queue: .main)
        read(connection, buffer: Data())
        Task { [weak self, weak connection] in
            try? await Task.sleep(for: .seconds(10))
            guard let connection else { return }
            connection.cancel(); self?.connections.removeAll { $0 === connection }
        }
    }
    private func read(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 16_384) { [weak self] data, _, done, error in
            Task { @MainActor in
                guard let self else { connection.cancel(); return }
                let bytes = buffer + (data ?? Data())
                guard bytes.count <= 16_384, error == nil else { connection.cancel(); return }
                guard let text = String(data: bytes, encoding: .utf8), text.contains("\r\n\r\n") else {
                    if done { connection.cancel() } else { self.read(connection, buffer: bytes) }
                    return
                }
                let requestLines = text.components(separatedBy: "\r\n")
                let first = requestLines[0].split(separator: " ")
                let host = requestLines.dropFirst().first { $0.lowercased().hasPrefix("host:") }?.dropFirst(5).trimmingCharacters(in: .whitespaces)
                var target: String?
                if first.count == 3, first[0] == "GET", host == "127.0.0.1:\(self.port)", self.outcome == nil {
                    let candidate = String(first[1])
                    if candidate.hasPrefix("/auth/callback?"), let query = URLComponents(string: "http://127.0.0.1" + candidate), query.path == "/auth/callback" {
                        let states = (query.queryItems ?? []).filter { $0.name == "state" }
                        if states.count == 1, states[0].value == self.expectedState { target = candidate }
                    }
                }
                let body = target == nil ? "This sign-in callback was not accepted." : "Return to RD-2000++. Finishing sign-in…"
                let response = "HTTP/1.1 \(target == nil ? "400 Bad Request" : "200 OK")\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: \(body.utf8.count)\r\n\r\n\(body)"
                if let target { self.outcome = .success(target) }
                connection.send(content: Data(response.utf8), completion: .contentProcessed { _ in
                    Task { @MainActor in
                        connection.cancel(); self.connections.removeAll { $0 === connection }
                        if let outcome = self.outcome { self.waiter?.resume(with: outcome); self.waiter = nil }
                    }
                })
            }
        }
    }
}

private final class ChatGPTNetworkDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
}

@MainActor final class NativeChatGPT: NSObject, ObservableObject, ASWebAuthenticationPresentationContextProviding {
    struct Profile: Codable, Identifiable {
        var id: String // Issued client ID, including pending registrations whose token exchange failed.
        var subject: String = ""
        var email: String = ""
        var accessToken: String = ""
        var refreshToken: String = ""
        var idToken: String = ""
        var scopes: [String] = []
        var expiresAt: Date = .distantPast
        var label: String { (email.isEmpty ? "ChatGPT account" : email) + " · " + String(id.suffix(6)) }
        var enabled: Bool { !accessToken.isEmpty && scopes.contains(ChatGPTProtocol.planScope) }
    }
    struct Vault: Codable { var profiles: [Profile] = []; var selected: String? }
    struct Model: Identifiable { let id: String; let name: String }
    @Published private(set) var vault = Vault()
    @Published private(set) var busy = false
    @Published private(set) var models: [Model] = []
    @Published var selectedModel = ""
    @Published var notice = ""
    @Published var failed = false
    private let session = URLSession(configuration: .ephemeral, delegate: ChatGPTNetworkDelegate(), delegateQueue: nil)
    private var browser: ASWebAuthenticationSession?
    private var callback: ChatGPTCallbackListener?
    private var epoch = UUID()
    private weak var anchor: UIWindow?
    var active: Profile? { vault.profiles.first { $0.id == vault.selected } }
    var configured: Bool { active?.enabled == true && UserDefaults.standard.bool(forKey: "chatGPTDataConsent") }
    override init() {
        super.init()
        if let data = NativeSecrets.read("chatGPTProfiles").data(using: .utf8), let stored = try? JSONDecoder().decode(Vault.self, from: data) { vault = stored }
    }
    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { anchor ?? ASPresentationAnchor() }
    private func persist(_ value: Vault) throws {
        let data = try JSONEncoder().encode(value)
        try NativeSecrets.save(String(decoding: data, as: UTF8.self), key: "chatGPTProfiles")
        vault = value
    }
    private func put(_ profile: Profile, select: Bool = false) throws {
        var next = vault
        if let i = next.profiles.firstIndex(where: { $0.id == profile.id }) { next.profiles[i] = profile } else { next.profiles.append(profile) }
        if select { next.selected = profile.id }
        try persist(next)
    }
    func select(_ id: String) throws {
        guard !busy, vault.profiles.contains(where: { $0.id == id }) else { return }
        epoch = UUID(); var next = vault; next.selected = id; try persist(next); models = []; selectedModel = ""; notice = ""
    }
    private func request(_ url: String, form: [String: String]? = nil, bearer: String? = nil) -> URLRequest {
        var request = URLRequest(url: URL(string: url)!); request.timeoutInterval = 25
        if let form { request.httpMethod = "POST"; request.httpBody = ChatGPTProtocol.form(form); request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type") }
        if let bearer { request.setValue("Bearer " + bearer, forHTTPHeaderField: "Authorization") }
        return request
    }
    private func json(_ request: URLRequest) async throws -> [String: Any] {
        let (data, response) = try await session.data(for: request)
        guard data.count < 1_000_000, let http = response as? HTTPURLResponse else { throw ChatGPTProtocol.failure("ChatGPT returned an unreadable response.") }
        guard (200..<300).contains(http.statusCode) else {
            // Never display raw OAuth responses: they can include credentials or callback parameters.
            throw ChatGPTProtocol.failure("ChatGPT request failed (\(http.statusCode)). Reconnect your account, or check your plan access and limits.")
        }
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw ChatGPTProtocol.failure("ChatGPT returned an unreadable response.") }
        return root
    }
    private func metadata() async throws -> [String: Any] {
        let result = try await json(request(ChatGPTProtocol.issuer + "/.well-known/openid-configuration"))
        guard result["issuer"] as? String == ChatGPTProtocol.issuer,
              result["authorization_endpoint"] as? String == ChatGPTProtocol.issuer + "/api/accounts/authorize",
              result["token_endpoint"] as? String == ChatGPTProtocol.issuer + "/api/accounts/oauth/token",
              result["jwks_uri"] as? String == ChatGPTProtocol.issuer + "/.well-known/jwks.json" else { throw ChatGPTProtocol.failure("OpenAI sign-in configuration changed. This app needs an update.") }
        return result
    }
    func cancelSignIn() {
        epoch = UUID(); browser?.cancel(); browser = nil; callback?.stop()
    }
    func signIn(profileID: String? = nil) async {
        guard !busy else { return }
        busy = true; failed = false; notice = "Opening ChatGPT…"; let generation = epoch
        defer { browser?.cancel(); browser = nil; callback?.stop(); callback = nil; busy = false }
        do {
            let old = profileID.flatMap { id in vault.profiles.first { $0.id == id } }
            guard let window = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).flatMap(\.windows).first(where: \.isKeyWindow) else { throw ChatGPTProtocol.failure("Open AI settings again to sign in.") }
            anchor = window
            _ = try await metadata()
            guard epoch == generation else { throw CancellationError() }
            var host = UserDefaults.standard.string(forKey: "chatGPTHostID") ?? ""
            if host.isEmpty { host = "urn:uuid:" + UUID().uuidString.lowercased(); UserDefaults.standard.set(host, forKey: "chatGPTHostID") }
            let state = try ChatGPTProtocol.random(), nonce = try ChatGPTProtocol.random(), verifier = try ChatGPTProtocol.random()
            let listener = ChatGPTCallbackListener(); callback = listener
            let redirect = try await listener.start(state: state)
            guard epoch == generation else { throw CancellationError() }
            var fields = ["client_id": old?.id ?? "dynamic_agent_client", "ext_agent_host_id": host,
                          "response_type": "code", "redirect_uri": redirect.absoluteString,
                          "scope": "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct",
                          "resource": ChatGPTProtocol.resource, "state": state, "nonce": nonce,
                          "code_challenge_method": "S256", "code_challenge": ChatGPTProtocol.challenge(verifier)]
            if old == nil { fields["agent_name_hint"] = "RD-2000++" }
            if let old, !old.idToken.isEmpty { fields["id_token_hint"] = old.idToken }
            var url = URLComponents(string: ChatGPTProtocol.issuer + "/api/accounts/authorize")!
            url.percentEncodedQuery = String(decoding: ChatGPTProtocol.form(fields), as: UTF8.self)
            // A nil callback scheme leaves the loopback HTTP response with our listener.
            // Keeping the system authentication sheet open keeps this app's listener active.
            let auth = ASWebAuthenticationSession(url: url.url!, callbackURLScheme: nil) { _, error in
                Task { @MainActor in if error != nil { listener.stop() } }
            }
            browser = auth; auth.presentationContextProvider = self
            guard auth.start() else { throw ChatGPTProtocol.failure("iOS could not open the ChatGPT sign-in screen.") }
            notice = "Finish signing in and allow ChatGPT plan usage."
            let target = try await listener.result()
            browser?.cancel(); browser = nil
            let returned = try ChatGPTProtocol.callback(target, state: state, client: old?.id)
            guard epoch == generation else { throw CancellationError() }
            // Preserve issued registration even when code exchange fails. Retrying reuses it.
            let pending = old ?? Profile(id: returned.client)
            try put(pending)
            let tokens = try await json(request(ChatGPTProtocol.issuer + "/api/accounts/oauth/token", form: [
                "grant_type": "authorization_code", "client_id": returned.client, "code": returned.code,
                "code_verifier": verifier, "redirect_uri": redirect.absoluteString, "resource": ChatGPTProtocol.resource]))
            let profile = try await validated(tokens, old: pending, nonce: nonce, refreshing: false)
            guard epoch == generation else { throw CancellationError() }
            try put(profile, select: true); models = []; selectedModel = ""
            notice = profile.enabled ? "You’re using your ChatGPT plan. Eligible requests use your plan allowance; manage limits in ChatGPT Settings." : "Signed in, but ChatGPT plan usage was not granted. Reconnect and allow plan usage."
        } catch { failed = true; notice = error is CancellationError ? "Sign-in cancelled." : error.localizedDescription }
    }
    private func validated(_ tokens: [String: Any], old: Profile, nonce: String?, refreshing: Bool) async throws -> Profile {
        guard let access = tokens["access_token"] as? String, !access.isEmpty,
              (tokens["token_type"] as? String)?.lowercased() == "bearer",
              let expiry = tokens["expires_in"] as? Double, expiry > 0, expiry < 31_536_000 else { throw ChatGPTProtocol.failure("ChatGPT did not return a usable session.") }
        var profile = old
        if let identity = tokens["id_token"] as? String {
            let keys = try await json(request(ChatGPTProtocol.issuer + "/.well-known/jwks.json"))
            let claims = try ChatGPTProtocol.identity(identity, jwks: keys, client: old.id, nonce: nonce, subject: old.subject.isEmpty ? nil : old.subject)
            profile.subject = claims["sub"] as! String; profile.email = claims["email"] as? String ?? ""; profile.idToken = identity
        } else if !refreshing { throw ChatGPTProtocol.failure("ChatGPT did not return a verifiable identity.") }
        profile.accessToken = access
        profile.refreshToken = tokens["refresh_token"] as? String ?? (refreshing ? old.refreshToken : "")
        profile.scopes = (tokens["scope"] as? String)?.split(separator: " ").map(String.init) ?? (refreshing ? old.scopes : [])
        profile.expiresAt = Date().addingTimeInterval(expiry)
        return profile
    }
    private func credentials() async throws -> Profile {
        guard var profile = active, profile.enabled else { throw ChatGPTProtocol.failure("Connect ChatGPT and allow plan usage in AI settings first.") }
        if profile.expiresAt.timeIntervalSinceNow <= 90 {
            guard !profile.refreshToken.isEmpty else { throw ChatGPTProtocol.failure("Please reconnect your ChatGPT account.") }
            let generation = epoch
            let tokens = try await json(request(ChatGPTProtocol.issuer + "/api/accounts/oauth/token", form: ["grant_type": "refresh_token", "client_id": profile.id, "refresh_token": profile.refreshToken, "resource": ChatGPTProtocol.resource]))
            profile = try await validated(tokens, old: profile, nonce: nil, refreshing: true)
            guard epoch == generation else { throw CancellationError() }
            try put(profile)
        }
        guard profile.enabled else { throw ChatGPTProtocol.failure("ChatGPT plan usage is not enabled. Reconnect your account.") }
        return profile
    }
    private func loadModels(_ profile: Profile) async throws {
        let root = try await json(request(ChatGPTProtocol.resource + "/models", bearer: profile.accessToken))
        let available = (root["models"] as? [[String: Any]] ?? []).compactMap { row -> Model? in
            guard row["visibility"] as? String == "list", let slug = row["slug"] as? String, !slug.isEmpty else { return nil }
            return Model(id: slug, name: row["display_name"] as? String ?? slug)
        }
        guard !available.isEmpty else { throw ChatGPTProtocol.failure("No models are available for this ChatGPT connection.") }
        models = available
        if !models.contains(where: { $0.id == selectedModel }) { selectedModel = models[0].id }
    }
    func verify() async {
        guard !busy else { return }; busy = true; failed = false; defer { busy = false }
        do { let profile = try await credentials(); try await loadModels(profile); notice = "Connection verified. \(models.count) models available. No composition was generated." }
        catch { failed = true; notice = error.localizedDescription }
    }
    func compose(_ body: [String: Any], contract: [String: Any]) async throws -> [String: Any] {
        guard UserDefaults.standard.bool(forKey: "chatGPTDataConsent") else { throw ChatGPTProtocol.failure("Allow sharing prompts with OpenAI in AI settings first.") }
        guard !busy else { throw ChatGPTProtocol.failure("Please wait for the current ChatGPT request.") }
        busy = true; let generation = epoch; defer { busy = false }
        let profile = try await credentials()
        if models.isEmpty { try await loadModels(profile) }
        var req = request(ChatGPTProtocol.resource + "/responses", bearer: profile.accessToken)
        req.httpMethod = "POST"; req.timeoutInterval = 120
        req.setValue("application/json", forHTTPHeaderField: "Content-Type"); req.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        req.httpBody = try ChatGPTProtocol.composeRequest(body, model: selectedModel, contract: contract)
        let (bytes, response) = try await session.bytes(for: req)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { throw ChatGPTProtocol.failure("ChatGPT could not start this composition. Check your connection and plan limits in AI settings.") }
        var parser = ChatGPTEventStream()
        var line = Data(); var total = 0
        for try await byte in bytes {
            guard epoch == generation else { throw CancellationError() }
            total += 1
            guard total <= 4_000_000 else { throw ChatGPTProtocol.failure("The composition response was too large.") }
            if byte == 10 {
                if line.last == 13 { line.removeLast() }
                guard let text = String(data: line, encoding: .utf8) else { throw ChatGPTProtocol.failure("Unreadable ChatGPT stream.") }
                try parser.accept(text); line.removeAll(keepingCapacity: true)
            } else { line.append(byte) }
        }
        if !line.isEmpty {
            guard let text = String(data: line, encoding: .utf8) else { throw ChatGPTProtocol.failure("Unreadable ChatGPT stream.") }
            try parser.accept(text)
        }
        guard epoch == generation else { throw CancellationError() }
        return try parser.finish()
    }
    func forgetSignedOutProfile() {
        guard !busy, let profile = active, profile.accessToken.isEmpty, profile.refreshToken.isEmpty else { return }
        var next = vault
        next.profiles.removeAll { $0.id == profile.id }
        next.selected = next.profiles.first?.id
        do {
            try persist(next)
            epoch = UUID(); models = []; selectedModel = ""; failed = false; notice = "Saved account removed from this iPhone."
        } catch { failed = true; notice = "Could not remove the saved account." }
    }
    func signOut() async {
        guard !busy, var profile = active else { return }
        busy = true; epoch = UUID(); failed = false; defer { busy = false }
        var revoked = profile.refreshToken.isEmpty
        if !profile.refreshToken.isEmpty {
            do {
                let (_, response) = try await session.data(for: request(ChatGPTProtocol.issuer + "/api/accounts/oauth/revoke", form: ["token": profile.refreshToken, "token_type_hint": "refresh_token", "client_id": profile.id]))
                revoked = (response as? HTTPURLResponse)?.statusCode == 200
            } catch { revoked = false }
        }
        profile.accessToken = ""; profile.refreshToken = ""; profile.idToken = ""; profile.scopes = []; profile.expiresAt = .distantPast
        do { try put(profile); models = []; selectedModel = ""; notice = revoked ? "Signed out. Your saved account can be reconnected." : "Signed out on this iPhone. Remote disconnection could not be confirmed; remove RD-2000++ in ChatGPT Settings." }
        catch { failed = true; notice = "Could not remove the saved session. Please try signing out again." }
    }
}

struct ChatGPTConnectionView: View {
    @ObservedObject var connection: NativeChatGPT
    @AppStorage("chatGPTDataConsent") private var dataConsent = false
    var body: some View {
        Section("Your ChatGPT subscription") {
            Text("RD-2000++ is free. Connect an eligible ChatGPT plan to compose with your own allowance.").font(.subheadline)
            Toggle("Allow prompts, recent conversation, and arrangements to be sent to OpenAI", isOn: $dataConsent).font(.subheadline).disabled(connection.busy)
            if !connection.vault.profiles.isEmpty {
                Picker("Saved account", selection: Binding(get: { connection.vault.selected ?? "" }, set: { id in
                    do { try connection.select(id) } catch { connection.failed = true; connection.notice = "Could not select the account." }
                })) {
                    Text("Choose an account").tag("")
                    ForEach(connection.vault.profiles) { Text($0.label).tag($0.id) }
                }.disabled(connection.busy)
            }
            if let active = connection.active {
                Label(active.enabled ? "ChatGPT plan connected" : "Reconnect to use your plan", systemImage: active.enabled ? "checkmark.circle" : "person.crop.circle")
                Button("Reconnect saved account") { Task { await connection.signIn(profileID: active.id) } }.disabled(connection.busy || !dataConsent)
                if active.enabled {
                    Button("Check connection") { Task { await connection.verify() } }.disabled(connection.busy)
                    if !connection.models.isEmpty {
                        Picker("Model", selection: $connection.selectedModel) { ForEach(connection.models) { Text($0.name).tag($0.id) } }.disabled(connection.busy)
                    }
                }
                if active.accessToken.isEmpty && active.refreshToken.isEmpty {
                    Button("Forget saved account", role: .destructive) { connection.forgetSignedOutProfile() }.disabled(connection.busy)
                } else {
                    Button("Sign out of ChatGPT", role: .destructive) { Task { await connection.signOut() } }.disabled(connection.busy)
                }
            }
            Button(connection.vault.profiles.isEmpty ? "Continue with ChatGPT" : "Add another ChatGPT account") { Task { await connection.signIn() } }.disabled(connection.busy || !dataConsent)
            Text("Continuing opens OpenAI’s secure sign-in screen. When you send a prompt, its text, recent conversation, and current arrangement go to OpenAI. Your password is never entered into RD-2000++.").font(.footnote).foregroundStyle(.secondary)
            Link("Manage ChatGPT usage and access", destination: URL(string: "https://chatgpt.com/settings/usage")!)
            if connection.busy { ProgressView("Connecting to ChatGPT…") }
            if !connection.notice.isEmpty { Text(connection.notice).font(.footnote).foregroundStyle(connection.failed ? .red : .secondary) }
        }
    }
}

#if DEBUG
extension ChatGPTCallbackListener {
    /// Synthetic local HTTP only; never reads Keychain or contacts OpenAI.
    static func runLocalChecks() async -> [String: Any] {
        var checks = [[String: Any]]()
        let listener = ChatGPTCallbackListener()
        defer { listener.stop() }
        do {
            let state = try ChatGPTProtocol.random()
            let url = try await listener.start(state: state)
            checks.append(["name": "callback binds to loopback with assigned port", "passed": url.host == "127.0.0.1" && url.port != nil])
            let configuration = URLSessionConfiguration.ephemeral; configuration.timeoutIntervalForRequest = 5
            let session = URLSession(configuration: configuration); defer { session.invalidateAndCancel() }
            var invalid = URLComponents(url: url, resolvingAgainstBaseURL: false)!
            invalid.queryItems = [URLQueryItem(name: "state", value: "incorrect"), URLQueryItem(name: "code", value: "fixture")]
            let (_, rejected) = try await session.data(from: invalid.url!)
            checks.append(["name": "unrelated callback rejected without consuming login", "passed": (rejected as? HTTPURLResponse)?.statusCode == 400])
            var valid = URLComponents(url: url, resolvingAgainstBaseURL: false)!
            valid.queryItems = [URLQueryItem(name: "state", value: state), URLQueryItem(name: "code", value: "fixture"), URLQueryItem(name: "client_id", value: "oaiapp_fixture")]
            let (_, accepted) = try await session.data(from: valid.url!)
            let target = try await listener.result()
            let result = try ChatGPTProtocol.callback(target, state: state, client: nil)
            checks.append(["name": "valid HTTP callback delivered and parsed", "passed": (accepted as? HTTPURLResponse)?.statusCode == 200 && result.client == "oaiapp_fixture"])
            let (_, replay) = try await session.data(from: valid.url!)
            checks.append(["name": "callback is consumed only once", "passed": (replay as? HTTPURLResponse)?.statusCode == 400])
            listener.stop()
            let cancelled = ChatGPTCallbackListener()
            _ = try await cancelled.start(state: state); cancelled.stop()
            do { _ = try await cancelled.result(); checks.append(["name": "cancellation resolves pending callback", "passed": false]) }
            catch { checks.append(["name": "cancellation resolves pending callback", "passed": true]) }
            return ["checks": checks]
        } catch { return ["checks": checks, "error": error.localizedDescription] }
    }
}
#endif
