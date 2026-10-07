import ExpoModulesCore
import Vision
import PDFKit
import UIKit

public class CurrencyOCRModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CurrencyOCR")
    AsyncFunction("renderPdf") { (uri: String) -> [String: Any] in
      guard let url = URL(string: uri), url.isFileURL,
            [FileManager.default.temporaryDirectory, FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first].compactMap({ $0 }).contains(where: { url.standardizedFileURL.path.hasPrefix($0.standardizedFileURL.path + "/") }),
            let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
            size > 0 && size <= 12 * 1024 * 1024 else { throw NSError(domain: "CurrencyAI", code: 2, userInfo: [NSLocalizedDescriptionKey: "Choose a local PDF smaller than 12 MB."]) }
      let header = try FileHandle(forReadingFrom: url)
      defer { try? header.close() }
      guard String(data: try header.read(upToCount: 5) ?? Data(), encoding: .ascii) == "%PDF-",
            let pdf = PDFDocument(url: url), !pdf.isLocked else { throw NSError(domain: "CurrencyAI", code: 3, userInfo: [NSLocalizedDescriptionKey: "Choose a valid unlocked PDF."]) }
      guard pdf.pageCount == 1, let page = pdf.page(at: 0) else { throw NSError(domain: "CurrencyAI", code: 4, userInfo: [NSLocalizedDescriptionKey: "Please upload one currency note at a time. Choose a single-page PDF."]) }
      let bounds = page.bounds(for: .mediaBox)
      guard bounds.width > 0 && bounds.height > 0 else { throw NSError(domain: "CurrencyAI", code: 5) }
      let scale = min(2, 2048 / max(bounds.width, bounds.height))
      let dimensions = CGSize(width: ceil(bounds.width * scale), height: ceil(bounds.height * scale))
      let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
      let image = UIGraphicsImageRenderer(size: dimensions, format: format).image { renderer in
        UIColor.white.setFill(); renderer.fill(CGRect(origin: .zero, size: dimensions))
        renderer.cgContext.translateBy(x: 0, y: dimensions.height)
        renderer.cgContext.scaleBy(x: scale, y: -scale)
        renderer.cgContext.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
        page.draw(with: .mediaBox, to: renderer.cgContext)
      }
      guard let bytes = image.jpegData(compressionQuality: 0.95) else { throw NSError(domain: "CurrencyAI", code: 6) }
      let output = FileManager.default.temporaryDirectory.appendingPathComponent("currencyai-pdf-\(UUID().uuidString).jpg")
      try bytes.write(to: output)
      return ["uri": output.absoluteString, "width": Int(dimensions.width), "height": Int(dimensions.height)]
    }
    AsyncFunction("recognize") { (uri: String) -> [String: Any] in
      guard let url = URL(string: uri), url.isFileURL else { throw NSError(domain: "CurrencyOCR", code: 1) }
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = false
      try VNImageRequestHandler(url: url).perform([request])
      let candidates = (request.results ?? []).compactMap { $0.topCandidates(1).first }
      return ["text": candidates.map { $0.string }.joined(separator: "\n"),
              "elements": candidates.map { ["text": $0.string, "confidence": Double($0.confidence)] as [String: Any] }]
    }
  }
}
