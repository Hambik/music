import PDFKit

enum TonePDF {
    static func extract(_ data: Data) throws -> String {
        func failure(_ message: String) -> NSError { NSError(domain: "TonePDF", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
        guard let doc = PDFDocument(data: data), !doc.isLocked, doc.pageCount >= 3 else {
            throw failure("Choose an unlocked RD-2000 Sound List PDF with at least three pages.")
        }
        var lines: [String] = []
        for index in 2..<min(13, doc.pageCount) {
            guard let page = doc.page(at: index) else { continue }
            guard page.numberOfCharacters < 50000 else { throw failure("This PDF page is too large to index.") }
            let bounds = page.bounds(for: .mediaBox)
            // PDFKit can interleave the two columns in page.string. Sample narrow
            // bands at glyph centers in each half of the Roland table instead.
            let ys = (0..<page.numberOfCharacters).map { page.characterBounds(at: $0).midY }.filter { $0.isFinite }.sorted(by: >)
            var rows: [CGFloat] = []
            for y in ys where rows.isEmpty || rows.last! - y > 3 { rows.append(y) }
            guard rows.count <= 400 else { throw failure("Too many rows on this PDF page.") }
            for x in [bounds.minX, bounds.midX] {
                for y in rows {
                    let rect = CGRect(x: x, y: y - 4, width: bounds.width / 2, height: 8)
                    if let line = page.selection(for: rect)?.string {
                        guard line.utf8.count <= 512 else { continue }
                        lines.append(line.replacingOccurrences(of: "\u{8}", with: "").components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " "))
                    }
                }
            }
        }
        return lines.joined(separator: "\n")
    }
}
