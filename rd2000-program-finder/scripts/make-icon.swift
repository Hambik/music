import AppKit
let size = NSSize(width: 1024, height: 1024)
let image = NSImage(size: size)
image.lockFocus()
NSColor(calibratedRed: 0.05, green: 0.07, blue: 0.11, alpha: 1).setFill()
NSBezierPath(rect: NSRect(origin: .zero, size: size)).fill()
let gradient = NSGradient(starting: NSColor(calibratedRed: 0.14, green: 0.25, blue: 0.36, alpha: 1), ending: NSColor(calibratedRed: 0.07, green: 0.1, blue: 0.16, alpha: 1))!
gradient.draw(in: NSBezierPath(roundedRect: NSRect(x: 72, y: 90, width: 880, height: 844), xRadius: 72, yRadius: 72), angle: -80)
let attrs: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 220, weight: .bold), .foregroundColor: NSColor.white]
("RD" as NSString).draw(at: NSPoint(x: 130, y: 616), withAttributes: attrs)
let plus: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 166, weight: .medium), .foregroundColor: NSColor(calibratedRed: 0.51, green: 0.82, blue: 1, alpha: 1)]
("++" as NSString).draw(at: NSPoint(x: 540, y: 660), withAttributes: plus)
let x: CGFloat = 131, y: CGFloat = 180, width: CGFloat = 106, gap: CGFloat = 4
for key in 0..<7 {
 NSColor(calibratedRed: 0.91, green: 0.95, blue: 1, alpha: 1).setFill()
 NSBezierPath(roundedRect: NSRect(x: x+CGFloat(key)*(width+gap), y: y, width: width, height: 350), xRadius: 12, yRadius: 12).fill()
}
for key in [0,1,3,4,5] {
 NSColor(calibratedRed: 0.055, green: 0.08, blue: 0.13, alpha: 1).setFill()
 NSBezierPath(roundedRect: NSRect(x: x+CGFloat(key+1)*(width+gap)-36, y: y+151, width: 68, height: 200), xRadius: 9, yRadius: 9).fill()
}
image.unlockFocus()
let representation = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 3, hasAlpha: false, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: representation)
image.draw(in: NSRect(origin: .zero, size: size))
NSGraphicsContext.restoreGraphicsState()
try representation.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
