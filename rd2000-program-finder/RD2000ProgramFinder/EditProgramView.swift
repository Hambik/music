import SwiftUI

struct EditProgramView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var entry: ProgramEntry
    let onSave: (ProgramEntry) -> Void

    init(entry: ProgramEntry, onSave: @escaping (ProgramEntry) -> Void) {
        _entry = State(initialValue: entry)
        self.onSave = onSave
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Program \(entry.slot)") {
                    TextField("Name or song title", text: $entry.name)
                        .textInputAutocapitalization(.words)
                    TextField("Memo / stage cue", text: $entry.memo, axis: .vertical)
                        .lineLimit(3...6)
                    TextField("Search keywords (space-separated)", text: $entry.tags, axis: .vertical)
                        .lineLimit(2...4)
                    Toggle("Favorite", isOn: $entry.favorite)
                }
                Section("MIDI mapping (read-only)") {
                    LabeledContent("Bank", value: "MSB \(entry.midiMSB) / LSB \(entry.midiLSB)")
                    LabeledContent("Program Change", value: "\(entry.midiProgram) (transmitted, 0–127)")
                }
                Section {
                    Text("These labels are stored only on your phone. Changing them does not rename a Program on the RD-2000.")
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Edit \(entry.slot)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { onSave(entry); dismiss() }
                        .fontWeight(.semibold)
                }
            }
        }
    }
}
