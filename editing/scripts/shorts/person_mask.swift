// Person matte for the "behind" cutaway style: one grayscale PNG per video frame (white = person), f%05d.png.
// Uses Apple Vision's person segmentation (macOS 12+, on-device, no model download). Masks come out at Vision's
// own resolution; solo.py scales them to the frame.
// Usage: swift person_mask.swift <video> <outdir> [accurate|balanced|fast]
import AVFoundation
import CoreImage
import Vision

let args = CommandLine.arguments
guard args.count >= 3 else { FileHandle.standardError.write("usage: person_mask.swift <video> <outdir> [quality]\n".data(using: .utf8)!); exit(2) }
let url = URL(fileURLWithPath: args[1]), out = URL(fileURLWithPath: args[2], isDirectory: true)
let quality: VNGeneratePersonSegmentationRequest.QualityLevel = args.count > 3 ? (args[3] == "fast" ? .fast : args[3] == "balanced" ? .balanced : .accurate) : .accurate
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

let asset = AVURLAsset(url: url)
let sem = DispatchSemaphore(value: 0)
var track: AVAssetTrack?
Task { track = try? await asset.loadTracks(withMediaType: .video).first; sem.signal() }
sem.wait()
guard let vt = track else { FileHandle.standardError.write("no video track\n".data(using: .utf8)!); exit(1) }
let reader = try AVAssetReader(asset: asset)
let output = AVAssetReaderTrackOutput(track: vt, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
reader.add(output)
reader.startReading()

let req = VNGeneratePersonSegmentationRequest()
req.qualityLevel = quality
req.outputPixelFormat = kCVPixelFormatType_OneComponent8
let seq = VNSequenceRequestHandler()
let ctx = CIContext()
let gray = CGColorSpaceCreateDeviceGray()
var n = 0
while let sb = output.copyNextSampleBuffer() {
    guard let pb = CMSampleBufferGetImageBuffer(sb) else { continue }
    try seq.perform([req], on: pb)
    guard let mask = req.results?.first?.pixelBuffer else { FileHandle.standardError.write("no mask at frame \(n)\n".data(using: .utf8)!); exit(1) }
    let file = out.appendingPathComponent(String(format: "f%05d.png", n))
    try ctx.writePNGRepresentation(of: CIImage(cvPixelBuffer: mask), to: file, format: .L8, colorSpace: gray)
    n += 1
}
if reader.status == .failed { FileHandle.standardError.write("read failed: \(String(describing: reader.error))\n".data(using: .utf8)!); exit(1) }
print("masks \(n) -> \(out.path)")
