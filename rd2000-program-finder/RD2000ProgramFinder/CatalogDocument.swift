import SwiftUI
import UniformTypeIdentifiers

struct CatalogDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    static var writableContentTypes: [UTType] { [.json] }
    var backup: CatalogBackup

    init(backup: CatalogBackup = CatalogBackup(version: 1, programs: [])) {
        self.backup = backup
    }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let result = try JSONDecoder().decode(CatalogBackup.self, from: data)
        guard result.version == 1 else { throw CocoaError(.fileReadUnknown) }
        backup = result
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return FileWrapper(regularFileWithContents: try encoder.encode(backup))
    }
}
