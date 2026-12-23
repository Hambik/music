import Foundation

/// Pure request/response contract, separately testable without UI or credentials.
enum NativeComposerProtocol {
    static func failure(_ message: String) -> NSError { NSError(domain: "RD2000Composer", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
    static func request(_ input: [String: Any], model: String, contract: [String: Any]) throws -> Data {
        guard let message = input["message"] as? String, !message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, message.count <= 3000 else {
            throw failure("Use a prompt of 1–3,000 characters.")
        }
        guard model.range(of: "^[a-zA-Z0-9._:-]+$", options: .regularExpression) != nil,
              let instructions = contract["instructions"] as? String, let schema = contract["schema"] as? [String: Any] else { throw failure("The composer configuration is invalid.") }
        let history = (input["history"] as? [[String: Any]] ?? []).suffix(12).compactMap { item -> [String: String]? in
            guard let role = item["role"] as? String, ["user", "assistant"].contains(role), let text = item["text"] as? String else { return nil }
            return ["role": role, "text": String(text.prefix(700))]
        }
        let context: [String: Any] = ["request": message, "conversation": history, "previousComposition": input["composition"] as? [String: Any] ?? NSNull()]
        let data = try JSONSerialization.data(withJSONObject: context)
        guard data.count <= 70_000, let text = String(data: data, encoding: .utf8) else { throw failure("This arrangement is too large. Start a new piece.") }
        return try JSONSerialization.data(withJSONObject: [
            "model": model, "instructions": instructions, "input": text, "store": false, "max_output_tokens": 11000,
            "text": ["format": ["type": "json_schema", "name": "roland_midi_composition", "strict": true, "schema": schema]]
        ])
    }
    static func response(_ data: Data, status: Int) throws -> [String: Any] {
        guard data.count <= 2_000_000, let root = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw failure("The AI service returned an unreadable response.") }
        guard (200..<300).contains(status) else {
            if status == 401 { throw failure("Your OpenAI API key was not accepted. Update it in AI settings.") }
            if status == 429 { throw failure("OpenAI usage or rate limit reached. Check API credits or try again later.") }
            throw failure((root["error"] as? [String: Any])?["message"] as? String ?? "OpenAI could not complete this request (\(status)).")
        }
        guard root["status"] as? String == "completed" else { throw failure("The AI response was incomplete. Try a shorter arrangement; your previous piece is unchanged.") }
        let content = (root["output"] as? [[String: Any]] ?? []).flatMap { $0["content"] as? [[String: Any]] ?? [] }
        if let refusal = content.first(where: { $0["type"] as? String == "refusal" })?["refusal"] as? String { throw failure(refusal) }
        let text = content.filter { $0["type"] as? String == "output_text" }.compactMap { $0["text"] as? String }.joined()
        guard let bytes = text.data(using: .utf8), let result = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              result["reply"] is String, result["composition"] is [String: Any] || result["composition"] is NSNull else {
            throw failure("The AI response did not contain a valid musical reply.")
        }
        return result
    }
}
