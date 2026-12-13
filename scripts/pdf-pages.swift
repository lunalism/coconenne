// Renders selected whole pages of a PDF with Apple PDFKit (macOS), for scripts/diary-previews.mjs.
//   pdf-pages <pdf> <width-px> <jpeg-quality 0..1> <out-dir> <name-prefix> <page>...
// Prints one JSON line per page: {"page", "pages", "text", "out", "width", "height", "bytes"}. The source PDF is only
// read. Each page is drawn from its media box onto white, scaled to the given width, whole (no cropping).
import AppKit
import Foundation
import PDFKit

let args = CommandLine.arguments
guard args.count >= 7, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])),
      let width = Double(args[2]), let quality = Double(args[3]) else {
  FileHandle.standardError.write("usage: pdf-pages <pdf> <width> <quality> <out-dir> <prefix> <page>...\n".data(using: .utf8)!)
  exit(2)
}
let outDir = args[4], prefix = args[5]
for arg in args[6...] {
  guard let number = Int(arg), number >= 1, number <= doc.pageCount, let page = doc.page(at: number - 1) else {
    FileHandle.standardError.write("page \(arg) out of range (1...\(doc.pageCount))\n".data(using: .utf8)!)
    exit(3)
  }
  let box = page.bounds(for: .mediaBox)
  let scale = CGFloat(width) / box.width
  let w = Int(CGFloat(width).rounded()), h = Int((box.height * scale).rounded())
  guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { exit(4) }
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.interpolationQuality = .high
  ctx.scaleBy(x: scale, y: scale)
  page.draw(with: .mediaBox, to: ctx)
  guard let image = ctx.makeImage(),
        let data = NSBitmapImageRep(cgImage: image).representation(using: .jpeg, properties: [.compressionFactor: quality]) else { exit(5) }
  let out = "\(outDir)/\(prefix)-p\(String(format: "%03d", number)).jpg"
  try data.write(to: URL(fileURLWithPath: out))
  let line: [String: Any] = ["page": number, "pages": doc.pageCount, "text": page.string ?? "", "out": out, "width": w, "height": h, "bytes": data.count]
  print(String(data: try JSONSerialization.data(withJSONObject: line), encoding: .utf8)!)
}
