import AppKit
import Foundation
import Vision

struct OcrResult: Codable {
  let file: String
  let text: String
}

struct OcrOutput: Codable {
  let results: [OcrResult]
}

func recognizeText(in filePath: String) throws -> String {
  guard let image = NSImage(contentsOfFile: filePath),
        let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    return ""
  }

  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = true
  if #available(macOS 11.0, *) {
    request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
  }

  let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
  try handler.perform([request])

  let lines = (request.results ?? [])
    .compactMap { $0.topCandidates(1).first?.string }
    .filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  return lines.joined(separator: "\n")
}

let files = Array(CommandLine.arguments.dropFirst())
let results = files.map { file in
  OcrResult(file: URL(fileURLWithPath: file).lastPathComponent, text: (try? recognizeText(in: file)) ?? "")
}

let output = OcrOutput(results: results)
let data = try JSONEncoder().encode(output)
FileHandle.standardOutput.write(data)
