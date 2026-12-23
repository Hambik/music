import XCTest
@testable import EVEngineSound

final class MotionFusionTests: XCTestCase {
    func testProjection() throws {
        let a = try XCTUnwrap(MotionProjection.longitudinal(ax: 0, ay: 0, az: -0.1, gx: 0, gy: -1, gz: 0))
        XCTAssertEqual(a, 0.980665, accuracy: 0.001)
        XCTAssertNil(MotionProjection.longitudinal(ax: 0, ay: 0, az: 1, gx: 0, gy: 0, gz: -1))
    }
    func testFusionExpires() {
        var f = MotionFusion()
        f.anchor(speed: 10, now: 1)
        f.ingest(accel: 2, now: 1.01)
        f.ingest(accel: 2, now: 1.11)
        XCTAssertEqual(f.current(now: 1.12).1 ?? -1, 10.2, accuracy: 0.001)
        XCTAssertNil(f.current(now: 1.5).0)
        XCTAssertNil(f.current(now: 1.5).1)
    }
    func testNoGPSNoSpeed() {
        var f = MotionFusion()
        f.ingest(accel: 1, now: 0.01)
        f.ingest(accel: 1, now: 0.02)
        XCTAssertNil(f.current(now: 0.03).1)
    }
}
