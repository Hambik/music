import Foundation
import CryptoKit

struct TelemetrySample: Decodable {
    let schema: String
    let source: String
    let timestamp_s: Double
    let accelerator: Double?
    let brake: Bool?
    let selector: String?
    let speed_mps: Double?
    let fresh: Bool
    let audio_allowed: Bool
    let reason: String

    var valid: Bool {
        guard schema == "ev-engine-sound.telemetry.v1",
              ["demo", "replay", "tesla_candidate"].contains(source),
              timestamp_s.isFinite, !audio_allowed else { return false }
        if let pedal = accelerator, !pedal.isFinite || !(0...1).contains(pedal) { return false }
        if let speed = speed_mps, !speed.isFinite || !((-40.0 / 3.6)...(285.0 / 3.6)).contains(speed) { return false }
        if let selector = selector, !["P","R","N","D"].contains(selector) { return false }
        if fresh && (accelerator == nil || brake == nil || selector == nil || speed_mps == nil) { return false }
        return true
    }
}

struct BridgePacket: Decodable {
    let `protocol`: String
    let stream: String
    let seq: Int64
    let sample: TelemetrySample
}

enum PacketError: Error { case invalid }

private struct Envelope: Decodable {
    let payload: Data
    let mac: String
}

func hexBytes(_ input: String) -> Data? {
    let bytes = Array(input.utf8)
    guard bytes.count % 2 == 0 else { return nil }
    func nibble(_ c: UInt8) -> UInt8? {
        switch c {
        case 48...57: return c - 48
        case 65...70: return c - 55
        case 97...102: return c - 87
        default: return nil
        }
    }
    var result = Data()
    for i in stride(from: 0, to: bytes.count, by: 2) {
        guard let a = nibble(bytes[i]), let b = nibble(bytes[i+1]) else { return nil }
        result.append(a * 16 + b)
    }
    return result
}

func decodePacket(_ data: Data, key: Data) throws -> BridgePacket {
    guard data.count > 0, data.count <= 2048, key.count == 32 else { throw PacketError.invalid }
    let envelope = try JSONDecoder().decode(Envelope.self, from: data)
    guard let mac = hexBytes(envelope.mac), mac.count == 32,
          HMAC<SHA256>.isValidAuthenticationCode(mac, authenticating: envelope.payload,
                                                  using: SymmetricKey(data: key)) else {
        throw PacketError.invalid
    }
    let packet = try JSONDecoder().decode(BridgePacket.self, from: envelope.payload)
    guard packet.protocol == "ev-engine-sound.bridge.v1", packet.seq >= 0,
          packet.stream.utf8.count == 32, hexBytes(packet.stream)?.count == 16,
          packet.sample.valid else { throw PacketError.invalid }
    return packet
}

struct ReceiveGuard {
    private(set) var stream: String?
    private(set) var sequence: Int64 = -1
    private(set) var sample: TelemetrySample?
    private(set) var receivedAt: TimeInterval?

    mutating func accept(_ packet: BridgePacket, now: TimeInterval) -> Bool {
        guard packet.sample.valid, packet.seq > sequence,
              stream == nil || stream == packet.stream,
              now.isFinite else { return false }
        stream = packet.stream
        sequence = packet.seq
        sample = packet.sample
        receivedAt = now
        return true
    }

    func current(now: TimeInterval) -> TelemetrySample? {
        guard let receivedAt, now >= receivedAt, now - receivedAt <= 0.15 else { return nil }
        return sample
    }
}
