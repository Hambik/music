import Foundation
import Security

@main struct ChatGPTProtocolTests {
    static func reject(_ label: String, _ operation: () throws -> Void) {
        do { try operation(); fatalError("Expected rejection: \(label)") } catch { print("PASS \(label)") }
    }
    static func main() throws {
        let state = try ChatGPTProtocol.random()
        let callback = try ChatGPTProtocol.callback("/auth/callback?code=test&state=\(state)&client_id=oaiapp_fixture", state: state, client: nil)
        precondition(callback.client == "oaiapp_fixture")
        reject("callback state") { _ = try ChatGPTProtocol.callback("/auth/callback?code=test&state=wrong&client_id=oaiapp_fixture", state: state, client: nil) }
        reject("duplicate callback parameters") { _ = try ChatGPTProtocol.callback("/auth/callback?state=\(state)&state=\(state)&code=test&client_id=oaiapp_fixture", state: state, client: nil) }
        reject("returning registration mismatch") { _ = try ChatGPTProtocol.callback("/auth/callback?state=\(state)&code=test&client_id=oaiapp_other", state: state, client: "oaiapp_fixture") }
        reject("declined authorization") { _ = try ChatGPTProtocol.callback("/auth/callback?state=\(state)&error=access_denied", state: state, client: nil) }
        precondition(ChatGPTProtocol.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
        print("PASS PKCE standard example")
        let form = String(decoding: ChatGPTProtocol.form(["token": "a+b&c=d e"]), as: UTF8.self)
        precondition(form == "token=a%2Bb%26c%3Dd%20e")
        print("PASS token form encoding")

        // Ephemeral signing fixture exercises Apple's signature verification with independent keys.
        var keyError: Unmanaged<CFError>?
        guard let privateKey = SecKeyCreateRandomKey([kSecAttrKeyType as String: kSecAttrKeyTypeRSA, kSecAttrKeySizeInBits as String: 2048, kSecAttrIsPermanent as String: false] as CFDictionary, &keyError) else {
            throw keyError!.takeRetainedValue() as Error
        }
        let publicKey = SecKeyCopyPublicKey(privateKey)!
        let der = SecKeyCopyExternalRepresentation(publicKey, nil)! as Data
        var offset = 0
        func value(_ tag: UInt8) -> Data {
            precondition(der[offset] == tag); offset += 1
            var length = Int(der[offset]); offset += 1
            if length > 127 { let count = length & 127; length = 0; for _ in 0..<count { length = length * 256 + Int(der[offset]); offset += 1 } }
            let result = der.subdata(in: offset..<offset+length); offset += length; return result
        }
        _ = value(0x30); offset = der.count > 255 ? 4 : 3
        let modulus = value(0x02), exponent = value(0x02)
        let jwks: [String: Any] = ["keys": [["kid": "test", "kty": "RSA", "alg": "RS256", "use": "sig", "n": ChatGPTProtocol.base64(modulus), "e": ChatGPTProtocol.base64(exponent)]]]
        let now = Date()
        let claims: [String: Any] = ["iss": ChatGPTProtocol.issuer, "sub": "subject", "aud": "oaiapp_fixture", "nonce": state, "iat": now.timeIntervalSince1970, "exp": now.addingTimeInterval(120).timeIntervalSince1970]
        func signed(_ claims: [String: Any]) throws -> String {
            let header = ChatGPTProtocol.base64(try JSONSerialization.data(withJSONObject: ["alg": "RS256", "kid": "test"]))
            let body = ChatGPTProtocol.base64(try JSONSerialization.data(withJSONObject: claims))
            let content = header + "." + body
            let signature = SecKeyCreateSignature(privateKey, .rsaSignatureMessagePKCS1v15SHA256, Data(content.utf8) as CFData, nil)! as Data
            return content + "." + ChatGPTProtocol.base64(signature)
        }
        let token = try signed(claims)
        let verified = try ChatGPTProtocol.identity(token, jwks: jwks, client: "oaiapp_fixture", nonce: state, now: now)
        precondition(verified["sub"] as? String == "subject")
        print("PASS signed identity")
        reject("identity nonce") { _ = try ChatGPTProtocol.identity(token, jwks: jwks, client: "oaiapp_fixture", nonce: "wrong", now: now) }
        reject("identity audience") { _ = try ChatGPTProtocol.identity(token, jwks: jwks, client: "oaiapp_other", nonce: state, now: now) }
        reject("returning identity") { _ = try ChatGPTProtocol.identity(token, jwks: jwks, client: "oaiapp_fixture", nonce: state, subject: "other", now: now) }
        reject("identity expiration") { _ = try ChatGPTProtocol.identity(token, jwks: jwks, client: "oaiapp_fixture", nonce: state, now: now.addingTimeInterval(180)) }
        var wrongIssuer = claims; wrongIssuer["iss"] = "https://example.invalid"
        reject("identity issuer") { _ = try ChatGPTProtocol.identity(signed(wrongIssuer), jwks: jwks, client: "oaiapp_fixture", nonce: state, now: now) }
        let parts = token.split(separator: ".")
        let invalid = parts[0] + "." + parts[1] + "." + ChatGPTProtocol.base64(Data(repeating: 0, count: 256))
        reject("identity signature") { _ = try ChatGPTProtocol.identity(invalid, jwks: jwks, client: "oaiapp_fixture", nonce: state, now: now) }
        let contract = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: Any]
        let request = try JSONSerialization.jsonObject(with: ChatGPTProtocol.composeRequest(["message": "A short piano piece"], model: "fixture-model", contract: contract)) as! [String: Any]
        precondition(request["input"] is [[String: Any]] && request["stream"] as? Bool == true && request["store"] as? Bool == false && request["max_output_tokens"] == nil)
        print("PASS subscription request contract")
        let response: [String: Any] = ["status": "completed", "output": [["content": [["type": "output_text", "text": "{\"reply\":\"Ready\",\"composition\":null}"]]]]]
        let event = String(decoding: try JSONSerialization.data(withJSONObject: ["type": "response.completed", "response": response]), as: UTF8.self)
        var parser = ChatGPTEventStream(); try parser.accept("event: response.completed"); try parser.accept("data: " + event); try parser.accept("")
        let result = try parser.finish(); precondition(result["reply"] as? String == "Ready")
        print("PASS completed SSE response")
        reject("interrupted stream") { var p = ChatGPTEventStream(); _ = try p.finish() }
        reject("late usage failure") { var p = ChatGPTEventStream(); try p.accept("data: {\"type\":\"response.failed\"}"); try p.accept("") }
        print("ChatGPT protocol checks passed")
    }
}
