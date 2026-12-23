import Foundation
import Network
import Combine

@MainActor
final class DiagnosticReceiver: ObservableObject {
    @Published private(set) var status = "Disconnected"
    @Published private(set) var sample: TelemetrySample?
    @Published private(set) var running = false
    @Published private(set) var packetCount = 0

    private var listener: NWListener?
    private var connections: [ObjectIdentifier: NWConnection] = [:]
    private var guardState = ReceiveGuard()
    private var key = Data()
    private var timer: Timer?
    private var generation = UUID()

    func start(keyText: String) {
        stop()
        guard let parsed = hexBytes(keyText.trimmingCharacters(in: .whitespacesAndNewlines)),
              parsed.count == 32 else {
            status = "Enter a 64-character pairing key"
            return
        }
        key = parsed
        let token = generation
        do {
            let udp = try NWListener(using: .udp, on: 45863)
            listener = udp
            running = true
            status = "Starting local listener"
            udp.stateUpdateHandler = { [weak self] state in
                Task { @MainActor in
                    guard let self, self.generation == token else { return }
                    switch state {
                    case .ready: self.status = "Waiting for bridge"
                    case .waiting(let error): self.status = "Network waiting: \(error)"
                    case .failed(let error):
                        self.stop()
                        self.status = "Listener failed: \(error)"
                    default: break
                    }
                }
            }
            udp.newConnectionHandler = { [weak self] connection in
                Task { @MainActor in
                    guard let self, self.generation == token, self.connections.count < 4 else {
                        connection.cancel()
                        return
                    }
                    self.accept(connection, token: token)
                }
            }
            udp.start(queue: .main)
            timer = Timer.scheduledTimer(withTimeInterval: 0.025, repeats: true) { [weak self] _ in
                Task { @MainActor in self?.refresh(token: token) }
            }
        } catch {
            stop()
            status = "Listener error: \(error.localizedDescription)"
        }
    }

    func stop() {
        generation = UUID()
        timer?.invalidate()
        timer = nil
        listener?.cancel()
        listener = nil
        for connection in connections.values { connection.cancel() }
        connections.removeAll()
        guardState = ReceiveGuard()
        key.removeAll()
        sample = nil
        running = false
        packetCount = 0
        status = "Disconnected"
    }

    private func accept(_ connection: NWConnection, token: UUID) {
        let id = ObjectIdentifier(connection)
        connections[id] = connection
        connection.stateUpdateHandler = { [weak self, weak connection] state in
            Task { @MainActor in
                guard let self, self.generation == token else { return }
                switch state {
                case .failed, .cancelled:
                    connection?.cancel()
                    self.connections.removeValue(forKey: id)
                default: break
                }
            }
        }
        connection.start(queue: .main)
        receive(connection, token: token)
    }

    private func receive(_ connection: NWConnection, token: UUID) {
        connection.receiveMessage { [weak self, weak connection] data, _, _, error in
            Task { @MainActor in
                guard let self, let connection, self.generation == token else { return }
                if error != nil {
                    connection.cancel()
                    self.connections.removeValue(forKey: ObjectIdentifier(connection))
                    return
                }
                if let data {
                    do {
                        let packet = try decodePacket(data, key: self.key)
                        if self.guardState.accept(packet, now: ProcessInfo.processInfo.systemUptime) {
                            self.packetCount += 1
                            self.refresh(token: token)
                        }
                    } catch {
                        // Invalid or forged packets never refresh the watchdog.
                    }
                }
                self.receive(connection, token: token)
            }
        }
    }

    private func refresh(token: UUID) {
        guard generation == token, running else { return }
        let current = guardState.current(now: ProcessInfo.processInfo.systemUptime)
        sample = current
        if let current {
            status = current.fresh ? "Receiving • diagnostic only" : "Receiving • incomplete/stale CAN data"
        } else if packetCount > 0 {
            status = "Bridge timeout • muted"
        }
    }
}
