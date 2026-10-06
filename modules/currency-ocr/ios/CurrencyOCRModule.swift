import ExpoModulesCore
import Vision

public class CurrencyOCRModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CurrencyOCR")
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
