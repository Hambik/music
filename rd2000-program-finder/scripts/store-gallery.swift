// Run from rd2000-program-finder on macOS. Each card embeds a complete simulator capture.
import AppKit
let root = URL(fileURLWithPath: "ios/review", isDirectory: true)
let out = root.appendingPathComponent("gallery")
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
let cards = [
    ("01-sounds", "Find your sound", "Search Programs and Tones. Star your favorites."),
    ("02-rhythms", "Pick a rhythm", "Browse 201 patterns by style or drum kit."),
    ("03-compose", "Sketch a song", "Type or dictate an idea. Export it as MIDI.")
]
func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16)/255, green: CGFloat(hex >> 8 & 255)/255, blue: CGFloat(hex & 255)/255, alpha: 1)
}
for (name, title, subtitle) in cards {
    let capture = NSImage(contentsOf: root.appendingPathComponent("screenshots/\(name).jpg"))!
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:1320,pixelsHigh:2868,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep:bitmap)!
    NSGraphicsContext.current = ctx
    ctx.imageInterpolation = .high
    let page = NSRect(x:0,y:0,width:1320,height:2868)
    NSGradient(colors:[color(0x060c38),color(0x142dbf),color(0x060d49)])!.draw(in:page, angle:90)
    func label(_ string:String,_ top:CGFloat,_ size:CGFloat,_ weight:NSFont.Weight,_ ink:Int,_ kern:CGFloat) {
        let run = NSAttributedString(string:string,attributes:[.font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:color(ink),.kern:kern])
        precondition(run.size().width < 1230)
        run.draw(at:NSPoint(x:(1320-run.size().width)/2,y:2868-top-run.size().height))
    }
    label("RD-2000++",95,49,.bold,0x47ffe2,3)
    label(title,188,134,.bold,0xffffff,-5)
    label(subtitle,385,49,.medium,0xe3edff,-1)
    let w:CGFloat = 1030, box = NSRect(x:(1320-w)/2,y:76,width:w,height:w*2868/1320)
    let edge=NSBezierPath(roundedRect:box.insetBy(dx:-9,dy:-9),xRadius:94,yRadius:94)
    color(0x8499ec).setFill(); edge.fill()
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(roundedRect:box,xRadius:86,yRadius:86).addClip()
    capture.draw(in:box)
    NSGraphicsContext.restoreGraphicsState()
    NSGraphicsContext.restoreGraphicsState()
    try bitmap.representation(using:.jpeg,properties:[.compressionFactor:0.97])!.write(to:out.appendingPathComponent(name+".jpg"))
}

// A contact sheet for review only. Publish the portrait files individually.
let proof = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:1368,pixelsHigh:1004,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:proof)!
NSGraphicsContext.current?.imageInterpolation = .high
color(0x080b24).setFill()
NSRect(x:0,y:0,width:1368,height:1004).fill()
for (index, card) in cards.enumerated() {
    NSImage(contentsOf:out.appendingPathComponent(card.0+".jpg"))!.draw(in:NSRect(x:12+index*452,y:24,width:440,height:956))
}
NSGraphicsContext.restoreGraphicsState()
try proof.representation(using:.jpeg,properties:[.compressionFactor:0.95])!.write(to:root.appendingPathComponent("Gallery-preview.jpg"))
