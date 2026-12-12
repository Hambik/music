import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @StateObject private var library = ProgramLibrary()
    @StateObject private var midi = MIDIService()
    @StateObject private var bluetooth = BLEMIDIManager()

    @State private var searchText = ""
    @State private var favoritesOnly = false
    @State private var editing: ProgramEntry?
    @State private var showConnection = false
    @State private var showImport = false
    @State private var showExport = false
    @State private var exportDocument = CatalogDocument()
    @State private var notice: String?
    @State private var selectedIndex: Int?

    private var filtered: [ProgramEntry] {
        let needle = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        let items = library.programs.filter { entry in
            (!favoritesOnly || entry.favorite) &&
            (needle.isEmpty || [entry.displayName, entry.memo, entry.tags, entry.slot]
                .contains(where: { $0.localizedStandardContains(needle) }))
        }
        return items.sorted {
            if $0.favorite != $1.favorite { return $0.favorite }
            if !needle.isEmpty {
                let aExact = $0.slot.localizedStandardContains(needle) || $0.displayName.lowercased().hasPrefix(needle.lowercased())
                let bExact = $1.slot.localizedStandardContains(needle) || $1.displayName.lowercased().hasPrefix(needle.lowercased())
                if aExact != bExact { return aExact }
            }
            return $0.index < $1.index
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                connectionHeader
                HStack(spacing: 12) {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("Search song, memo, or A-12…", text: $searchText)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    if !searchText.isEmpty {
                        Button { searchText = "" } label: {
                            Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                        }
                        .accessibilityLabel("Clear search")
                    }
                }
                .padding(13)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 13))
                .padding(.horizontal)
                .padding(.top, 12)
                .padding(.bottom, 8)

                HStack {
                    Button { favoritesOnly.toggle() } label: {
                        Label("Favorites", systemImage: favoritesOnly ? "star.fill" : "star")
                            .font(.subheadline)
                    }
                    .buttonStyle(.bordered)
                    .tint(favoritesOnly ? .orange : .secondary)
                    Spacer()
                    Text("\(filtered.count) programs")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                .padding(.horizontal)
                .padding(.bottom, 5)

                List {
                    if filtered.isEmpty {
                        ContentUnavailableView("No matching programs", systemImage: "magnifyingglass",
                                               description: Text("Try a different song title, memo, or slot number."))
                    }
                    ForEach(filtered) { entry in
                        programRow(entry)
                    }
                }
                .listStyle(.plain)
                Text(midi.lastMessage)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .background(.regularMaterial)
            }
            .navigationTitle("RD-2000 Finder")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Export program catalog", systemImage: "square.and.arrow.up") {
                            exportDocument = CatalogDocument(backup: library.exportBackup())
                            showExport = true
                        }
                        Button("Import program catalog", systemImage: "square.and.arrow.down") { showImport = true }
                        Divider()
                        Button("Refresh MIDI devices", systemImage: "arrow.clockwise") { midi.refreshDestinations() }
                    } label: { Image(systemName: "ellipsis.circle") }
                }
            }
            .sheet(isPresented: $showConnection) {
                ConnectionView(bluetooth: bluetooth, midi: midi)
            }
            .sheet(item: $editing) { entry in
                EditProgramView(entry: entry) { library.update($0) }
            }
            .fileImporter(isPresented: $showImport, allowedContentTypes: [.json]) { result in
                do {
                    let url = try result.get()
                    let allowed = url.startAccessingSecurityScopedResource()
                    defer { if allowed { url.stopAccessingSecurityScopedResource() } }
                    let backup = try JSONDecoder().decode(CatalogBackup.self, from: Data(contentsOf: url))
                    guard backup.version == 1 else { notice = "Unsupported catalog version"; return }
                    library.apply(backup)
                    notice = "Program catalog imported"
                } catch {
                    notice = "Import failed: \(error.localizedDescription)"
                }
            }
            .fileExporter(isPresented: $showExport, document: exportDocument,
                          contentType: .json, defaultFilename: "RD2000-Programs") { result in
                if case .failure(let error) = result { notice = "Export failed: \(error.localizedDescription)" }
            }
            .alert("RD-2000 Finder", isPresented: Binding(
                get: { notice != nil },
                set: { if !$0 { notice = nil } }
            )) { Button("OK") { notice = nil } } message: { Text(notice ?? "") }
            .onAppear {
                bluetooth.onMIDIReady = { midi.refreshDestinations() }
                midi.refreshDestinations()
            }
        }
    }

    private var connectionHeader: some View {
        HStack(spacing: 10) {
            Circle().fill(midi.isReady ? Color.green : Color.orange).frame(width: 9, height: 9)
            VStack(alignment: .leading, spacing: 2) {
                Text(midi.isReady ? "MIDI output ready" : "Not connected")
                    .font(.subheadline.weight(.semibold))
                Text(midi.selectedDestination?.name ?? "Tap Connect to choose Bluetooth MIDI")
                    .font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer()
            Button("Connect") { showConnection = true }
                .buttonStyle(.borderedProminent)
                .controlSize(.small)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 11)
        .background(.regularMaterial)
    }

    private func programRow(_ entry: ProgramEntry) -> some View {
        Button { activate(entry) } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(entry.slot).font(.caption.monospacedDigit().weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(entry.displayName).font(.body.weight(.semibold)).foregroundStyle(.primary)
                    if !entry.memo.isEmpty { Text(entry.memo).font(.subheadline).foregroundStyle(.secondary).lineLimit(2) }
                }
                Spacer(minLength: 6)
                if entry.favorite { Image(systemName: "star.fill").foregroundStyle(.orange) }
                if selectedIndex == entry.index { Image(systemName: "checkmark.circle.fill").foregroundStyle(.green) }
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(.tertiary)
            }
            .padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
            Button("Edit", systemImage: "pencil") { editing = entry }.tint(.blue)
            Button(entry.favorite ? "Unfavorite" : "Favorite", systemImage: "star") {
                library.toggleFavorite(entry)
            }.tint(.orange)
        }
        .contextMenu {
            Button("Edit name and memo", systemImage: "pencil") { editing = entry }
            Button(entry.favorite ? "Remove favorite" : "Add favorite", systemImage: "star") {
                library.toggleFavorite(entry)
            }
        }
        .accessibilityHint("Tap to send MIDI Program Change; long-press or swipe to edit")
    }

    private func activate(_ entry: ProgramEntry) {
        if midi.send(entry) { selectedIndex = entry.index }
        else { notice = midi.lastMessage }
    }
}
