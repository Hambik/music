import XCTest
@testable import EVEngineSound

final class TelemetryTests: XCTestCase {
    // Deterministic synthetic Python fixture; never use this public test key in a live session.
    private let key = Data((0..<32).map { UInt8($0) })
    private let fixture = Data(base64Encoded: "eyJwYXlsb2FkIjoiZXlKd2NtOTBiMk52YkNJNkltVjJMV1Z1WjJsdVpTMXpiM1Z1WkM1aWNtbGtaMlV1ZGpFaUxDSnpkSEpsWVcwaU9pSmhZV0ZoWVdGaFlXRmhZV0ZoWVdGaFlXRmhZV0ZoWVdGaFlXRmhZV0ZoWVNJc0luTmxjU0k2TlN3aWMyRnRjR3hsSWpwN0luTmphR1Z0WVNJNkltVjJMV1Z1WjJsdVpTMXpiM1Z1WkM1MFpXeGxiV1YwY25rdWRqRWlMQ0p6YjNWeVkyVWlPaUp5WlhCc1lYa2lMQ0owYVcxbGMzUmhiWEJmY3lJNk1DNHdMQ0poWTJObGJHVnlZWFJ2Y2lJNk1DNHdMQ0ppY21GclpTSTZabUZzYzJVc0luTmxiR1ZqZEc5eUlqb2lSQ0lzSW5Od1pXVmtYMjF3Y3lJNk1DNHdMQ0ptY21WemFDSTZkSEoxWlN3aVlYVmthVzlmWVd4c2IzZGxaQ0k2Wm1Gc2MyVXNJbkpsWVhOdmJpSTZJblZ1ZG1WeWFXWnBaV1JmYldGd2NHbHVaeUo5ZlE9PSIsIm1hYyI6ImZmNTQwNTMwZDdhZDhlNmYwNmI1YWJjMGYwMjczODU3NDg4MjViODBkNmE1NmFhMWY4MjcwNGJkMWFkNGU1ODYifQ==")!

    func testPythonCompatibility() throws {
        let packet = try decodePacket(fixture, key: key)
        XCTAssertEqual(packet.seq, 5)
        XCTAssertEqual(packet.sample.selector, "D")
        XCTAssertEqual(packet.sample.accelerator, 0)
        XCTAssertTrue(packet.sample.fresh)
        XCTAssertFalse(packet.sample.audio_allowed)
    }

    func testWrongKeyAndMalformedData() {
        XCTAssertThrowsError(try decodePacket(fixture, key: Data(repeating: 0, count: 32)))
        XCTAssertThrowsError(try decodePacket(Data("bad".utf8), key: key))
    }

    func testWatchdogAndDuplicates() throws {
        let packet = try decodePacket(fixture, key: key)
        var receiver = ReceiveGuard()
        XCTAssertNil(receiver.current(now: 0))
        XCTAssertTrue(receiver.accept(packet, now: 1))
        XCTAssertNotNil(receiver.current(now: 1.1))
        XCTAssertFalse(receiver.accept(packet, now: 1.12))
        XCTAssertNil(receiver.current(now: 1.16))
    }
}
