// Koveh Desk meeting recorder: Mac audio + microphone via ScreenCaptureKit (macOS 15+).
//
//   recorder <system.m4a> <mic.m4a> [--mic-only]
//
// Without Screen Recording (or with --mic-only) it records the microphone alone through
// AVFoundation and prints "mic-only <reason>" first, so dictation and notes still work.
//
// Prints "started" once capture runs. "pause" / "resume" on stdin drop the sound in between and
// shift later timestamps back, so the files continue with no gap. Stops on "stop" from stdin,
// stdin closing, or SIGTERM,
// then prints one JSON line: {"system": path|null, "systemStart": sec, "mic": path|null, "micStart": sec}.
// The two tracks start at different host times; Desk aligns them with ffmpeg using the starts.
//
// For live transcription each track is also written, as it arrives, to <track>.pcm next to it:
// 16 kHz mono s16le, gaps filled with silence so sample i is at start + i/16000. When a track
// opens it prints "lane <system|mic> <start seconds>".
import AVFoundation
import Foundation
import ScreenCaptureKit

final class Lane {
    static let liveRate = 16_000.0
    let name: String
    let url: URL
    var writer: AVAssetWriter?
    var input: AVAssetWriterInput?
    var start: CMTime?
    var pcm: FileHandle?
    var converter: AVAudioConverter?
    var written: Int64 = 0
    // Pause: buffers are dropped; on resume the gap is added to `shift` and every later buffer is
    // retimed by it, so the writer and the live copy see one continuous recording.
    var paused = false
    var resumed = false
    var shift = CMTime.zero
    var lastEnd: CMTime?
    let liveFormat = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: Lane.liveRate, channels: 1, interleaved: true)!

    init(name: String, path: String) {
        self.name = name
        url = URL(fileURLWithPath: path)
    }

    func append(_ original: CMSampleBuffer) {
        if paused { return }
        let pts = CMSampleBufferGetPresentationTimeStamp(original)
        if resumed, let lastEnd {
            shift = CMTimeAdd(shift, CMTimeSubtract(pts, lastEnd))
            resumed = false
        }
        lastEnd = CMTimeAdd(pts, CMSampleBufferGetDuration(original))
        guard let buffer = retimed(original, by: shift) else { return }
        if writer == nil { open(buffer) }
        guard let input else { return }
        if input.isReadyForMoreMediaData { input.append(buffer) }
        appendLive(buffer)
    }

    private func retimed(_ buffer: CMSampleBuffer, by offset: CMTime) -> CMSampleBuffer? {
        if CMTimeCompare(offset, .zero) == 0 { return buffer }
        var timing = CMSampleTimingInfo(
            duration: CMSampleBufferGetDuration(buffer),
            presentationTimeStamp: CMTimeSubtract(CMSampleBufferGetPresentationTimeStamp(buffer), offset),
            decodeTimeStamp: .invalid)
        var out: CMSampleBuffer?
        CMSampleBufferCreateCopyWithNewTiming(allocator: nil, sampleBuffer: buffer, sampleTimingEntryCount: 1,
                                              sampleTimingArray: &timing, sampleBufferOut: &out)
        return out
    }

    // Live copy: downmix + resample to 16 kHz mono and append; pad silence where buffers were missing.
    private func appendLive(_ buffer: CMSampleBuffer) {
        guard let pcm, let start, let format = CMSampleBufferGetFormatDescription(buffer) else { return }
        let inFormat = AVAudioFormat(cmAudioFormatDescription: format)
        let frames = AVAudioFrameCount(CMSampleBufferGetNumSamples(buffer))
        guard frames > 0, let inBuf = AVAudioPCMBuffer(pcmFormat: inFormat, frameCapacity: frames) else { return }
        inBuf.frameLength = frames
        guard CMSampleBufferCopyPCMDataIntoAudioBufferList(buffer, at: 0, frameCount: Int32(frames), into: inBuf.mutableAudioBufferList) == noErr else { return }
        if converter == nil || converter!.inputFormat != inFormat {
            converter = AVAudioConverter(from: inFormat, to: liveFormat)
            converter?.downmix = true
        }
        guard let converter else { return }
        let capacity = AVAudioFrameCount(Double(frames) * Lane.liveRate / inFormat.sampleRate) + 64
        guard let outBuf = AVAudioPCMBuffer(pcmFormat: liveFormat, frameCapacity: capacity) else { return }
        var fed = false
        var error: NSError?
        converter.convert(to: outBuf, error: &error) { _, status in
            if fed {
                status.pointee = .noDataNow
                return nil
            }
            fed = true
            status.pointee = .haveData
            return inBuf
        }
        guard error == nil, outBuf.frameLength > 0, let samples = outBuf.int16ChannelData else { return }
        let pts = CMSampleBufferGetPresentationTimeStamp(buffer)
        let expected = Int64((CMTimeGetSeconds(pts) - CMTimeGetSeconds(start)) * Lane.liveRate)
        if expected - written > 800 {  // > 50 ms missing: the device sent nothing (silence)
            let gap = expected - written
            pcm.write(Data(count: Int(gap) * 2))
            written += gap
        }
        pcm.write(Data(bytes: samples[0], count: Int(outBuf.frameLength) * 2))
        written += Int64(outBuf.frameLength)
    }

    // The writer is created from the first buffer so its format matches what the device sends.
    private func open(_ buffer: CMSampleBuffer) {
        guard let format = CMSampleBufferGetFormatDescription(buffer),
              let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee else { return }
        try? FileManager.default.removeItem(at: url)
        guard let writer = try? AVAssetWriter(outputURL: url, fileType: .m4a) else { return }
        let channels = max(1, min(2, Int(asbd.mChannelsPerFrame)))
        let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: asbd.mSampleRate,
            AVNumberOfChannelsKey: channels,
            AVEncoderBitRateKey: channels == 1 ? 96_000 : 160_000,
        ], sourceFormatHint: format)
        input.expectsMediaDataInRealTime = true
        guard writer.canAdd(input) else { return }
        writer.add(input)
        writer.startWriting()
        let pts = CMSampleBufferGetPresentationTimeStamp(buffer)
        writer.startSession(atSourceTime: pts)
        self.writer = writer
        self.input = input
        start = pts
        let pcmURL = url.deletingPathExtension().appendingPathExtension("pcm")
        FileManager.default.createFile(atPath: pcmURL.path, contents: nil)
        pcm = try? FileHandle(forWritingTo: pcmURL)
        print("lane \(name) \(CMTimeGetSeconds(pts))")
    }

    func finish() async -> String? {
        try? pcm?.close()
        guard let writer, let input else { return nil }
        input.markAsFinished()
        await writer.finishWriting()
        return writer.status == .completed ? url.path : nil
    }
}

// The microphone without ScreenCaptureKit: needs only the Microphone permission.
final class MicOnly: NSObject, AVCaptureAudioDataOutputSampleBufferDelegate {
    let session = AVCaptureSession()
    let lane: Lane

    init(lane: Lane) { self.lane = lane }

    func start(queue: DispatchQueue) throws {
        guard let device = AVCaptureDevice.default(for: .audio) else {
            throw NSError(domain: "recorder", code: 4, userInfo: [NSLocalizedDescriptionKey: "No microphone found"])
        }
        let input = try AVCaptureDeviceInput(device: device)
        let output = AVCaptureAudioDataOutput()
        output.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddInput(input), session.canAddOutput(output) else {
            throw NSError(domain: "recorder", code: 5, userInfo: [NSLocalizedDescriptionKey: "The microphone is busy"])
        }
        session.addInput(input)
        session.addOutput(output)
        session.startRunning()
        guard session.isRunning else {
            throw NSError(domain: "recorder", code: 6, userInfo: [NSLocalizedDescriptionKey: "The microphone did not start"])
        }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput buffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        if buffer.isValid { lane.append(buffer) }
    }
}

final class Recorder: NSObject, SCStreamOutput, SCStreamDelegate {
    let system: Lane
    let mic: Lane
    let queue = DispatchQueue(label: "koveh.recorder")
    var stream: SCStream?
    var micOnly: MicOnly?

    init(systemPath: String, micPath: String) {
        system = Lane(name: "system", path: systemPath)
        mic = Lane(name: "mic", path: micPath)
    }

    func start(micOnly forced: Bool) async throws {
        if forced || !CGPreflightScreenCaptureAccess() {
            try startMicOnly(reason: forced ? "asked" : "no-screen-access")
            return
        }
        do {
            try await startStream()
        } catch {
            try startMicOnly(reason: "screen: \(error.localizedDescription)")
        }
    }

    private func startMicOnly(reason: String) throws {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .denied, .restricted:
            throw NSError(domain: "recorder", code: 7, userInfo: [NSLocalizedDescriptionKey: "no-microphone-access"])
        default: break
        }
        let m = MicOnly(lane: mic)
        try m.start(queue: queue)
        micOnly = m
        print("mic-only \(reason)")
    }

    private func startStream() async throws {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = content.displays.first else { throw NSError(domain: "recorder", code: 1) }
        let config = SCStreamConfiguration()
        config.capturesAudio = true
        config.captureMicrophone = true
        config.excludesCurrentProcessAudio = true
        config.sampleRate = 48_000
        config.channelCount = 2
        // Audio only: keep the mandatory video stream as small and slow as possible.
        config.width = 2
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1)
        let stream = SCStream(filter: SCContentFilter(display: display, excludingWindows: []), configuration: config, delegate: self)
        try stream.addStreamOutput(self, type: .screen, sampleHandlerQueue: queue)
        try stream.addStreamOutput(self, type: .audio, sampleHandlerQueue: queue)
        try stream.addStreamOutput(self, type: .microphone, sampleHandlerQueue: queue)
        try await stream.startCapture()
        self.stream = stream
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer buffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard buffer.isValid else { return }
        switch type {
        case .audio: system.append(buffer)
        case .microphone: mic.append(buffer)
        default: break
        }
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        FileHandle.standardError.write("stream stopped: \(error.localizedDescription)\n".data(using: .utf8)!)
        Task { await self.stop() }
    }

    func setPaused(_ on: Bool) {
        queue.async {
            for lane in [self.system, self.mic] {
                if !on && lane.paused { lane.resumed = true }
                lane.paused = on
            }
        }
    }

    private var stopping = false

    func stop() async {
        if stopping { return }
        stopping = true
        try? await stream?.stopCapture()
        micOnly?.session.stopRunning()
        queue.sync {}  // let buffers already in flight land before closing the files
        let sys = await system.finish()
        let mc = await mic.finish()
        let out: [String: Any] = [
            "system": sys ?? NSNull(),
            "systemStart": system.start.map { CMTimeGetSeconds($0) } ?? NSNull(),
            "mic": mc ?? NSNull(),
            "micStart": mic.start.map { CMTimeGetSeconds($0) } ?? NSNull(),
        ]
        let data = try! JSONSerialization.data(withJSONObject: out)
        print(String(data: data, encoding: .utf8)!)
        fflush(stdout)
        exit(sys == nil && mc == nil ? 2 : 0)
    }
}

let args = CommandLine.arguments
guard args.count == 3 || (args.count == 4 && args[3] == "--mic-only") else {
    FileHandle.standardError.write("usage: recorder <system.m4a> <mic.m4a> [--mic-only]\n".data(using: .utf8)!)
    exit(64)
}
setvbuf(stdout, nil, _IOLBF, 0)
let recorder = Recorder(systemPath: args[1], micPath: args[2])

signal(SIGTERM, SIG_IGN)
signal(SIGINT, SIG_IGN)
var signalSources: [DispatchSourceSignal] = []
for sig in [SIGTERM, SIGINT] {
    let source = DispatchSource.makeSignalSource(signal: sig, queue: .main)
    source.setEventHandler { Task { await recorder.stop() } }
    source.resume()
    signalSources.append(source)
}

Task {
    do {
        try await recorder.start(micOnly: args.count == 4)
        print("started")
    } catch {
        FileHandle.standardError.write("cannot start: \(error.localizedDescription)\n".data(using: .utf8)!)
        exit(3)
    }
    Thread.detachNewThread {
        while let line = readLine() {
            let cmd = line.trimmingCharacters(in: .whitespaces)
            if cmd == "stop" { break }
            if cmd == "pause" || cmd == "resume" {
                recorder.setPaused(cmd == "pause")
                print(cmd == "pause" ? "paused" : "resumed")
            }
        }
        Task { await recorder.stop() }
    }
}

dispatchMain()
