import Foundation
import Combine

struct ProgramEntry: Identifiable, Codable, Equatable {
    let index: Int // 0...299, strictly the RD-2000 Program slot, not a MIDI program byte
    var name: String
    var memo: String
    var tags: String
    var favorite: Bool

    var id: Int { index }
    var slot: String {
        let letter = String(UnicodeScalar(65 + index / 20)!)
        return String(format: "%@-%02d", letter, index % 20 + 1)
    }
    var midiMSB: UInt8 { 84 }
    var midiLSB: UInt8 { UInt8(64 + index / 128) }
    var midiProgram: UInt8 { UInt8(index % 128) } // zero-based wire value
    var displayName: String { name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Program \(slot)" : name }

    static func blank(_ index: Int) -> ProgramEntry {
        ProgramEntry(index: index, name: "", memo: "", tags: "", favorite: false)
    }
}

struct CatalogBackup: Codable {
    var version: Int
    var programs: [ProgramEntry]
}

final class ProgramLibrary: ObservableObject {
    @Published private(set) var programs: [ProgramEntry] = (0..<300).map(ProgramEntry.blank)
    private let filename = "rd2000-programs.json"

    init() { load() }

    private var url: URL {
        let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory.appendingPathComponent(filename)
    }

    func update(_ entry: ProgramEntry) {
        guard (0..<300).contains(entry.index) else { return }
        programs[entry.index] = entry
        save()
    }

    func toggleFavorite(_ entry: ProgramEntry) {
        var updated = entry
        updated.favorite.toggle()
        update(updated)
    }

    func resetLabels() {
        programs = (0..<300).map(ProgramEntry.blank)
        save()
    }

    func load() {
        guard let data = try? Data(contentsOf: url),
              let backup = try? JSONDecoder().decode(CatalogBackup.self, from: data) else { return }
        apply(backup)
    }

    func apply(_ backup: CatalogBackup) {
        guard backup.version == 1 else { return }
        var result = (0..<300).map(ProgramEntry.blank)
        for entry in backup.programs where (0..<300).contains(entry.index) {
            result[entry.index] = entry
        }
        programs = result
        save()
    }

    func exportBackup() -> CatalogBackup { CatalogBackup(version: 1, programs: programs) }

    private func save() {
        do {
            let data = try JSONEncoder().encode(exportBackup())
            try data.write(to: url, options: .atomic)
        } catch {
            NSLog("RD-2000 Finder couldn't save program catalog: %@", String(describing: error))
        }
    }
}
