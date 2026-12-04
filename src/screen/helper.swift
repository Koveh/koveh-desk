// Koveh Desk screen translator helper. Everything here runs on the Mac.
//   helper ocr <image>            Vision text recognition. Prints
//                                 {"width":W,"height":H,"blocks":[{"text":..,"x":..,"y":..,"w":..,"h":..}]}
//                                 with x/y/w/h as fractions of the image, origin top left.
//   helper status <target>        "installed" | "supported" | "unsupported" for translating into <target>
//                                 (source detected from sample text on stdin).
//   helper translate <target>     stdin: JSON array of strings; stdout: JSON array of translations.
//                                 Apple's on-device Translation. Exit 4 when the language pair is not
//                                 downloaded (System Settings > General > Language & Region >
//                                 Translation Languages): Desk then says so instead of waiting on a
//                                 download prompt nobody can see.
import AppKit
import Foundation
import SwiftUI
import Translation
import Vision
import VisionKit

func out(_ object: Any) {
  let data = try! JSONSerialization.data(withJSONObject: object)
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write("\n".data(using: .utf8)!)
}

func fail(_ message: String, _ code: Int32) -> Never {
  FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
  exit(code)
}

// Accurate recognition, or nil if it does not answer in time. On a Mac that never used it, the
// first request waits for the text model to load and can sit there for minutes; Live Text below
// loads it.
func recognize(_ cg: CGImage, timeout: Double) -> [VNRecognizedTextObservation]? {
  var found: [VNRecognizedTextObservation]?
  let done = DispatchSemaphore(value: 0)
  DispatchQueue.global().async {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    // A fixed list, not automaticallyDetectsLanguage: on macOS 27 detection stalls the request
    // for a minute or more; with the languages named it answers in about a second.
    request.recognitionLanguages = ["en-US", "ru-RU", "uk-UA", "de-DE", "fr-FR", "es-ES", "it-IT", "pt-BR"]
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
    found = request.results ?? []
    done.signal()
  }
  let end = Date().addingTimeInterval(timeout)
  while done.wait(timeout: .now()) == .timedOut {
    if Date() > end { return nil }
    RunLoop.main.run(until: Date().addingTimeInterval(0.05))
  }
  return found
}

// Live Text: loads the model, and gives the text without positions as a last resort.
func liveText(_ image: NSImage) -> String {
  var text = ""
  var finished = false
  Task { @MainActor in
    text = (try? await ImageAnalyzer().analyze(image, orientation: .up, configuration: ImageAnalyzer.Configuration([.text])))?.transcript ?? ""
    finished = true
  }
  let end = Date().addingTimeInterval(40)
  while !finished && Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
  return text
}

func ocr(_ path: String) {
  guard let image = NSImage(contentsOfFile: path),
        let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fail("cannot read image", 2) }
  var results = recognize(cg, timeout: 20)
  if results == nil {
    let text = liveText(image)
    results = recognize(cg, timeout: 30)
    if results == nil {
      // Still loading: the text, in one block over the whole picture.
      out(["width": cg.width, "height": cg.height, "blocks": text.isEmpty ? [] : [["text": text, "x": 0, "y": 0, "w": 1, "h": 1]], "positions": false])
      return
    }
  }
  let blocks: [[String: Any]] = (results ?? []).compactMap { obs in
    guard let text = obs.topCandidates(1).first?.string, !text.trimmingCharacters(in: .whitespaces).isEmpty else { return nil }
    let b = obs.boundingBox // normalized, origin bottom left
    return ["text": text, "x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height]
  }
  out(["width": cg.width, "height": cg.height, "blocks": blocks, "positions": true])
}

func readStdin() -> String {
  String(data: FileHandle.standardInput.readDataToEndOfFile(), encoding: .utf8) ?? ""
}

func runAsync(_ body: @escaping () async -> Void) -> Never {
  Task { await body(); exit(0) }
  RunLoop.main.run(until: Date().addingTimeInterval(60))
  fail("timed out", 3)
}

func status(_ target: String, sample: String) async -> LanguageAvailability.Status? {
  try? await LanguageAvailability().status(for: sample, to: Locale.Language(identifier: target))
}

struct Host: View {
  let texts: [String]
  let target: String
  @State private var config: TranslationSession.Configuration?
  var body: some View {
    Color.clear.frame(width: 1, height: 1)
      .onAppear { config = .init(source: nil, target: Locale.Language(identifier: target)) }
      .translationTask(config) { session in
        do {
          let requests = texts.enumerated().map { TranslationSession.Request(sourceText: $0.element, clientIdentifier: String($0.offset)) }
          var result = texts
          for response in try await session.translations(from: requests) {
            if let id = response.clientIdentifier, let i = Int(id) { result[i] = response.targetText }
          }
          out(result)
          exit(0)
        } catch {
          fail("translate: \(error.localizedDescription)", 2)
        }
      }
  }
}

let args = CommandLine.arguments
guard args.count >= 3 else { fail("usage: helper ocr <image> | status <lang> | translate <lang>", 1) }
switch args[1] {
case "ocr":
  ocr(args[2])
case "status":
  let sample = readStdin()
  runAsync {
    let s = await status(args[2], sample: sample.isEmpty ? "Hello" : sample)
    print(s == .installed ? "installed" : s == .supported ? "supported" : "unsupported")
  }
case "translate":
  guard let data = readStdin().data(using: .utf8),
        let texts = try? JSONSerialization.jsonObject(with: data) as? [String] else { fail("stdin must be a JSON array of strings", 1) }
  if texts.isEmpty { out([String]()); exit(0) }
  let target = args[2]
  let sample = texts.sorted { $0.count > $1.count }.prefix(5).joined(separator: " ")
  let sem = DispatchSemaphore(value: 0)
  var ready: LanguageAvailability.Status?
  Task.detached { ready = await status(target, sample: sample); sem.signal() }
  while sem.wait(timeout: .now()) == .timedOut { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
  if ready != .installed { fail("not-installed", 4) }
  let app = NSApplication.shared
  app.setActivationPolicy(.prohibited)
  let window = NSWindow(contentRect: NSRect(x: -100, y: -100, width: 1, height: 1), styleMask: [.borderless], backing: .buffered, defer: false)
  window.contentView = NSHostingView(rootView: Host(texts: texts, target: target))
  window.orderFrontRegardless()
  DispatchQueue.main.asyncAfter(deadline: .now() + 60) { fail("timed out", 3) }
  app.run()
default:
  fail("unknown command", 1)
}
