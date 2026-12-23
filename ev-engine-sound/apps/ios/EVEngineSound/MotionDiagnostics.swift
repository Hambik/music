import SwiftUI
import CoreMotion
import CoreLocation

// Independent of CAN and engine audio. Phone must be rigidly mounted with
// its screen facing the rear of the vehicle; horizontal/flat phones rejected.
struct MotionProjection {
    static func longitudinal(ax: Double, ay: Double, az: Double,
                             gx: Double, gy: Double, gz: Double) -> Double? {
        guard [ax, ay, az, gx, gy, gz].allSatisfy({ $0.isFinite }) else { return nil }
        let norm = sqrt(gx*gx + gy*gy + gz*gz)
        guard norm > 0.8, norm < 1.2 else { return nil }
        let x = gx/norm, y = gy/norm, z = gz/norm
        // Forward is negative screen normal; project onto plane normal to gravity.
        let fx = z*x, fy = z*y, fz = -1 + z*z
        let magnitude = sqrt(fx*fx + fy*fy + fz*fz)
        guard magnitude >= 0.5 else { return nil }
        return (ax*fx + ay*fy + az*fz) / magnitude * 9.80665
    }
}

struct MotionFusion {
    private(set) var speed: Double?
    private(set) var filteredAccel: Double?
    private(set) var lastMotion: Double?
    private(set) var lastAnchor: Double?

    mutating func anchor(speed value: Double, now: Double) {
        guard value.isFinite, (0...80).contains(value), now.isFinite else { return }
        if let lastAnchor, now <= lastAnchor { return }
        speed = speed.map { 0.3 * $0 + 0.7 * value } ?? value
        lastAnchor = now
    }

    mutating func ingest(accel value: Double?, now: Double) {
        guard now.isFinite, let value, value.isFinite, abs(value) <= 20 else {
            filteredAccel = nil; speed = nil; lastMotion = nil
            return
        }
        if let lastMotion, now <= lastMotion { return }
        let dt = lastMotion.map { now - $0 }
        lastMotion = now
        guard let dt, dt <= 0.15 else {
            filteredAccel = value
            // A sampling interruption makes integrated speed unreliable; reacquire GPS.
            if dt != nil { speed = nil }
            return
        }
        let alpha = 1 - exp(-dt / 0.10)
        let filtered = (filteredAccel ?? value) + alpha * (value - (filteredAccel ?? value))
        filteredAccel = filtered
        if let anchor = lastAnchor, now >= anchor, now - anchor <= 3, let old = speed {
            speed = min(80, max(0, old + filtered * dt))
        } else {
            speed = nil
        }
    }

    func current(now: Double) -> (Double?, Double?) {
        guard let lastMotion, now >= lastMotion, now - lastMotion <= 0.25 else { return (nil, nil) }
        let validAnchor = lastAnchor.map { now >= $0 && now - $0 <= 3 } ?? false
        return (filteredAccel, validAnchor ? speed : nil)
    }
}

@MainActor
final class MotionDiagnostics: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published private(set) var active = false
    @Published private(set) var status = "Stopped"
    @Published private(set) var accel: Double?
    @Published private(set) var gpsSpeed: Double?
    @Published private(set) var estimatedSpeed: Double?
    @Published private(set) var observedHz: Double?

    private let motion = CMMotionManager()
    private let location = CLLocationManager()
    private var fusion = MotionFusion()
    private var timer: Timer?
    private var lastGPS: Double?
    private var lastGPSDate: Date?
    private var previousSensorTime: Double?
    private var interval: Double?
    private var token = UUID()

    func start() {
        stop()
        guard motion.isDeviceMotionAvailable else { status = "Device motion unavailable"; return }
        active = true
        status = "Waiting for motion and GPS"
        location.delegate = self
        location.desiredAccuracy = kCLLocationAccuracyBest
        location.distanceFilter = kCLDistanceFilterNone
        if location.authorizationStatus == .notDetermined { location.requestWhenInUseAuthorization() }
        location.startUpdatingLocation()
        motion.deviceMotionUpdateInterval = 0.01
        let generation = token
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, self.active, self.token == generation, let data else { return }
            let now = ProcessInfo.processInfo.systemUptime
            let a = data.userAcceleration, g = data.gravity
            let forward = MotionProjection.longitudinal(ax: a.x, ay: a.y, az: a.z,
                                                        gx: g.x, gy: g.y, gz: g.z)
            if let last = self.previousSensorTime {
                let dt = data.timestamp - last
                if dt > 0, dt < 0.25 { self.interval = self.interval.map { 0.9*$0 + 0.1*dt } ?? dt }
            }
            self.previousSensorTime = data.timestamp
            self.fusion.ingest(accel: forward, now: now)
        }
        timer = Timer.scheduledTimer(withTimeInterval: 0.10, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.active, self.token == generation else { return }
                self.refresh()
            }
        }
    }

    func stop() {
        token = UUID()
        active = false
        motion.stopDeviceMotionUpdates()
        location.stopUpdatingLocation()
        location.delegate = nil
        timer?.invalidate(); timer = nil
        fusion = MotionFusion()
        lastGPS = nil; lastGPSDate = nil; previousSensorTime = nil; interval = nil
        accel = nil; gpsSpeed = nil; estimatedSpeed = nil; observedHz = nil
        status = "Stopped"
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard active, let sample = locations.last else { return }
        let age = Date().timeIntervalSince(sample.timestamp)
        guard age >= 0, age <= 2, sample.speed.isFinite, (0...80).contains(sample.speed),
              sample.speedAccuracy >= 0, sample.speedAccuracy <= 3,
              lastGPSDate.map({ sample.timestamp > $0 }) ?? true else { return }
        let now = ProcessInfo.processInfo.systemUptime
        lastGPSDate = sample.timestamp
        lastGPS = now
        gpsSpeed = sample.speed
        fusion.anchor(speed: sample.speed, now: now)
    }

    private func refresh() {
        let now = ProcessInfo.processInfo.systemUptime
        (accel, estimatedSpeed) = fusion.current(now: now)
        observedHz = accel == nil ? nil : interval.map { 1/$0 }
        if lastGPS.map({ now - $0 > 3 }) ?? true { gpsSpeed = nil }
        status = accel == nil ? "Motion unavailable / check mount" :
            (estimatedSpeed == nil ? "Motion only • waiting for GPS" : "Motion + GPS • diagnostic only")
    }
}

struct MotionDiagnosticView: View {
    @StateObject private var diagnostics = MotionDiagnostics()
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Form {
            Section {
                Text(diagnostics.status)
                Button(diagnostics.active ? "Stop sensors" : "Start sensors") {
                    if diagnostics.active { diagnostics.stop() } else { diagnostics.start() }
                }
                Text("Secure the phone with the screen facing the rear of the car. Start while parked. No location coordinates are saved, no audio is enabled.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Sensor readings") {
                LabeledContent("Forward acceleration", value: value(diagnostics.accel, factor: 1, unit: "m/s²"))
                LabeledContent("GPS speed", value: value(diagnostics.gpsSpeed, factor: 2.2369363, unit: "mph"))
                LabeledContent("Fused speed (estimate)", value: value(diagnostics.estimatedSpeed, factor: 2.2369363, unit: "mph"))
                LabeledContent("Motion update rate", value: value(diagnostics.observedHz, factor: 1, unit: "Hz"))
                LabeledContent("Actual accelerator / brake", value: "Unavailable")
                LabeledContent("Motor RPM", value: "Not required")
            }
            Section {
                Label("Audio disabled", systemImage: "speaker.slash.fill")
                Text("Negative acceleration may be regeneration, braking or coasting. Motion cannot measure pedal position.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Phone sensors")
        .onDisappear { diagnostics.stop() }
        .onChange(of: scenePhase) { if $0 != .active { diagnostics.stop() } }
    }

    private func value(_ x: Double?, factor: Double, unit: String) -> String {
        guard let x else { return "—" }
        return String(format: "%.1f %@", x*factor, unit)
    }
}
