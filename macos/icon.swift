import AppKit

// Match the orbit mark in the viewer header.
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for pt in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let n = pt * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        let context = NSGraphicsContext(bitmapImageRep: bitmap)!
        NSGraphicsContext.current = context
        let cg = context.cgContext
        cg.scaleBy(x: CGFloat(n)/1024, y: CGFloat(n)/1024)
        let inset = NSBezierPath(roundedRect: NSRect(x: 84,y: 84,width: 856,height: 856),
                                 xRadius: 194,yRadius: 194)
        NSGradient(starting: NSColor(srgbRed: 0.11,green: 0.26,blue: 0.37,alpha: 1),
                   ending: NSColor(srgbRed: 0.02,green: 0.05,blue: 0.13,alpha: 1))!.draw(in: inset, angle: -70)
        cg.translateBy(x: 512,y: 512)
        for sign in [-1.0, 1.0] {
            cg.saveGState()
            cg.rotate(by: sign * 0.61)
            let orbit = NSBezierPath(ovalIn: NSRect(x: -348,y: -182,width: 696,height: 364))
            orbit.lineWidth = pt <= 32 ? 52 : 37
            NSColor(srgbRed: 0.25,green: sign < 0 ? 0.68 : 0.95,blue: 0.94,alpha: 1).setStroke()
            orbit.stroke()
            cg.restoreGState()
        }
        NSColor(srgbRed: 0.32,green: 0.95,blue: 0.83,alpha: 1).setFill()
        NSBezierPath(ovalIn: NSRect(x: -69,y: -69,width: 138,height: 138)).fill()
        NSColor.white.setFill()
        NSBezierPath(ovalIn: NSRect(x: 214,y: 174,width: 96,height: 96)).fill()
        NSGraphicsContext.restoreGraphicsState()
        let name = "icon_\(pt)x\(pt)" + (scale == 1 ? "" : "@2x") + ".png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
    }
}
