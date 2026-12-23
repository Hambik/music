import Foundation
import CryptoKit
import Security

/// Protocol validation uses Apple's Security/CryptoKit implementations. No credentials reach WebKit.
enum ChatGPTProtocol {
    static let issuer = "https://auth.openai.com"
    static let resource = "https://api.openai.com/v1"
    static let planScope = "chatgpt.tokens.use.direct"
    static func failure(_ message: String) -> NSError { NativeComposerProtocol.failure(message) }
    static func base64(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    static func decode(_ value: String) throws -> Data {
        let text = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        guard let data = Data(base64Encoded: text + String(repeating: "=", count: (4 - text.count % 4) % 4)) else { throw failure("Invalid sign-in response.") }
        return data
    }
    static func random() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { throw failure("Could not start a secure sign-in.") }
        return base64(Data(bytes))
    }
    static func challenge(_ verifier: String) -> String { base64(Data(SHA256.hash(data: Data(verifier.utf8)))) }
    static func form(_ fields: [String: String]) -> Data {
        var parts = URLComponents(); parts.queryItems = fields.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        return Data((parts.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8)
    }
    static func callback(_ target: String, state: String, client: String?) throws -> (code: String, client: String) {
        guard target.hasPrefix("/auth/callback?"), let url = URLComponents(string: "http://127.0.0.1" + target), url.path == "/auth/callback" else { throw failure("Unexpected sign-in callback.") }
        let items = url.queryItems ?? []
        guard Set(items.map(\.name)).count == items.count else { throw failure("Duplicate sign-in parameters.") }
        let fields = Dictionary(uniqueKeysWithValues: items.map { ($0.name, $0.value ?? "") })
        guard fields["state"] == state else { throw failure("Sign-in state did not match. Please try again.") }
        if let issuer = fields["iss"], issuer != self.issuer { throw failure("Unexpected sign-in issuer.") }
        if fields["error"] != nil { throw failure("ChatGPT authorization was not granted. You can try again.") }
        guard let code = fields["code"], !code.isEmpty,
              let issued = fields["client_id"] ?? client, issued.hasPrefix("oaiapp_"), issued.count < 512,
              client == nil || issued == client else { throw failure("ChatGPT did not return the expected app registration.") }
        return (code, issued)
    }
    private static func der(_ tag: UInt8, _ bytes: Data) -> Data {
        var length = bytes.count; var encoded = [UInt8]()
        repeat { encoded.insert(UInt8(length & 255), at: 0); length >>= 8 } while length > 0
        return Data([tag] + (bytes.count < 128 ? [UInt8(bytes.count)] : [0x80 | UInt8(encoded.count)] + encoded)) + bytes
    }
    private static func integer(_ data: Data) -> Data {
        var bytes = Array(data)
        while bytes.count > 1 && bytes.first == 0 { bytes.removeFirst() }
        if (bytes.first ?? 0) >= 128 { bytes.insert(0, at: 0) }
        return der(0x02, Data(bytes))
    }
    static func identity(_ token: String, jwks: [String: Any], client: String, nonce: String?, subject: String? = nil, now: Date = Date()) throws -> [String: Any] {
        let pieces = token.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard token.count < 100_000, pieces.count == 3,
              let header = try JSONSerialization.jsonObject(with: decode(pieces[0])) as? [String: Any],
              header["alg"] as? String == "RS256", header["crit"] == nil,
              let kid = header["kid"] as? String, !kid.isEmpty,
              let keys = jwks["keys"] as? [[String: Any]] else { throw failure("ChatGPT identity could not be verified.") }
        let matches = keys.filter { $0["kid"] as? String == kid && $0["kty"] as? String == "RSA" && ($0["use"] == nil || $0["use"] as? String == "sig") && ($0["alg"] == nil || $0["alg"] as? String == "RS256") }
        guard matches.count == 1, let n = matches[0]["n"] as? String, let e = matches[0]["e"] as? String else { throw failure("ChatGPT signing key is unavailable.") }
        let publicData = try der(0x30, integer(decode(n)) + integer(decode(e)))
        let attributes: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeRSA, kSecAttrKeyClass as String: kSecAttrKeyClassPublic]
        guard let key = SecKeyCreateWithData(publicData as CFData, attributes as CFDictionary, nil),
              SecKeyVerifySignature(key, .rsaSignatureMessagePKCS1v15SHA256, Data((pieces[0] + "." + pieces[1]).utf8) as CFData, try decode(pieces[2]) as CFData, nil),
              let claims = try JSONSerialization.jsonObject(with: decode(pieces[1])) as? [String: Any] else { throw failure("ChatGPT identity signature was not valid.") }
        let audiences = (claims["aud"] as? [String]) ?? (claims["aud"] as? String).map { [$0] } ?? []
        let time = now.timeIntervalSince1970
        guard claims["iss"] as? String == issuer, audiences.contains(client),
              audiences.count <= 1 || claims["azp"] as? String == client,
              claims["azp"] == nil || claims["azp"] as? String == client,
              let expiry = claims["exp"] as? Double, expiry > time,
              let issued = claims["iat"] as? Double, issued <= time + 5,
              (claims["nbf"] as? Double ?? 0) <= time + 5,
              let sub = claims["sub"] as? String, !sub.isEmpty,
              subject == nil || sub == subject,
              nonce == nil || claims["nonce"] as? String == nonce else { throw failure("ChatGPT identity did not match this sign-in. Please reconnect.") }
        return claims
    }
    static func composeRequest(_ input: [String: Any], model: String, contract: [String: Any]) throws -> Data {
        let standard = try NativeComposerProtocol.request(input, model: model, contract: contract)
        var body = try JSONSerialization.jsonObject(with: standard) as! [String: Any]
        body["input"] = [["role": "user", "content": body["input"] as! String]]
        body.removeValue(forKey: "max_output_tokens"); body["stream"] = true
        return try JSONSerialization.data(withJSONObject: body)
    }
}

/// Handles complete SSE events only, with a bounded response and an explicit terminal event.
struct ChatGPTEventStream {
    private var lines = [String]()
    private var count = 0
    private(set) var completed: Data?
    mutating func accept(_ line: String) throws {
        count += line.utf8.count
        guard count <= 4_000_000 else { throw ChatGPTProtocol.failure("The composition response was too large.") }
        if !line.isEmpty {
            if line.hasPrefix("data:") { lines.append(String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces)) }
            return
        }
        guard !lines.isEmpty else { return }
        let text = lines.joined(separator: "\n"); lines.removeAll()
        if text == "[DONE]" { return }
        guard let event = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { throw ChatGPTProtocol.failure("Unreadable ChatGPT event.") }
        switch event["type"] as? String {
        case "response.completed":
            guard completed == nil, let response = event["response"] as? [String: Any] else { throw ChatGPTProtocol.failure("Unexpected ChatGPT completion.") }
            completed = try JSONSerialization.data(withJSONObject: response)
        case "response.failed", "response.incomplete", "error":
            throw ChatGPTProtocol.failure("ChatGPT could not finish this composition. Check your plan limits or try a shorter request. Your previous piece is unchanged.")
        default: break
        }
    }
    mutating func finish() throws -> [String: Any] {
        try accept("")
        guard let data = completed else { throw ChatGPTProtocol.failure("ChatGPT disconnected before completing the composition. Please try again.") }
        return try NativeComposerProtocol.response(data, status: 200)
    }
}
