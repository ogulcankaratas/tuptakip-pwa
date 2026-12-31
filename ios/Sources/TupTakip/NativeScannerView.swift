@preconcurrency import AVFoundation
import CoreImage
import SwiftUI
import UIKit
@preconcurrency import Vision

struct NativeScannerView: View {
    @State var framePreset: ScannerFramePreset
    let onScan: (OpticalScanResult) -> Void
    let onCancel: () -> Void

    @State private var torchOn = false
    @State private var torchAvailable = false
    @State private var permissionDenied = false
    @State private var errorMessage: String?

    @State private var selectedDisplayZoom: Double = 1.5
    @State private var currentDisplayZoom: Double = 1.5
    @State private var zoomRequestID: Int = 0
    @State private var supportsMacro: Bool = false
    @State private var cameraBadgeText: String = "Oto-Odak"

    @State private var ocrRequestID: Int = 0
    @State private var isRunningOCR: Bool = false
    @State private var statusBanner: String?
    @State private var statusBannerIsError: Bool = false

    private let cobalt = Color(red: 0.102, green: 0.231, blue: 0.961)
    private let accentCyan = Color(red: 0.376, green: 0.647, blue: 0.980)

    private var zoomPresets: [(label: String, value: Double)] {
        if supportsMacro {
            return [
                ("Makro", 0.5),
                ("1×", 1.0),
                ("1.5×", 1.5),
                ("2×", 2.0),
                ("3×", 3.0)
            ]
        } else {
            return [
                ("1×", 1.0),
                ("1.5×", 1.5),
                ("2×", 2.0),
                ("3×", 3.0)
            ]
        }
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if permissionDenied {
                cameraDeniedView
            } else if let errorMessage {
                cameraErrorView(message: errorMessage)
            } else {
                CameraPreviewRepresentable(
                    torchOn: $torchOn,
                    torchAvailable: $torchAvailable,
                    permissionDenied: $permissionDenied,
                    errorMessage: $errorMessage,
                    requestedDisplayZoom: selectedDisplayZoom,
                    zoomRequestID: zoomRequestID,
                    ocrRequestID: ocrRequestID,
                    onZoomChanged: { liveZoom in
                        currentDisplayZoom = liveZoom
                    },
                    onCameraCapabilities: { macroAvailable, badge in
                        supportsMacro = macroAvailable
                        cameraBadgeText = badge
                    },
                    onOCRStateChanged: { running, message, isError in
                        isRunningOCR = running
                        if let message {
                            statusBanner = message
                            statusBannerIsError = isError
                        }
                    },
                    onScan: onScan
                )
                .ignoresSafeArea()

                scannerOverlay
            }
        }
        .statusBarHidden(false)
    }

    private var scannerOverlay: some View {
        VStack(spacing: 0) {
            // Top controls
            HStack(spacing: 8) {
                Button(action: onCancel) {
                    Label("Kapat", systemImage: "xmark")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .background(.ultraThinMaterial, in: Capsule())
                }

                Spacer()

                HStack(spacing: 5) {
                    Circle()
                        .fill(Color.green)
                        .frame(width: 7, height: 7)
                    Text(cameraBadgeText)
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .background(.ultraThinMaterial, in: Capsule())

                if torchAvailable {
                    Button {
                        torchOn.toggle()
                    } label: {
                        Image(systemName: torchOn ? "flashlight.on.fill" : "flashlight.off.fill")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(torchOn ? Color.black : Color.white)
                            .frame(width: 38, height: 38)
                            .background(
                                torchOn ? AnyShapeStyle(Color.yellow) : AnyShapeStyle(.ultraThinMaterial),
                                in: Circle()
                            )
                    }
                    .accessibilityLabel(torchOn ? "El fenerini kapat" : "El fenerini aç")
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)

            Picker("Kadraj", selection: $framePreset) {
                Text("QR / Data Matrix").tag(ScannerFramePreset.square)
                Text("Çizgili Barkod").tag(ScannerFramePreset.barcode)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 24)
            .padding(.top, 10)

            if let statusBanner {
                Text(statusBanner)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(statusBannerIsError ? Color.black : Color.white)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .background(
                        statusBannerIsError
                            ? AnyShapeStyle(Color.yellow.opacity(0.95))
                            : AnyShapeStyle(cobalt.opacity(0.92)),
                        in: Capsule()
                    )
                    .padding(.top, 10)
                    .padding(.horizontal, 20)
                    .transition(.opacity)
            }

            Spacer()

            // Non-blocking viewfinder reticle (allows tap-to-focus & pinch-to-zoom through it)
            ZStack {
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(accentCyan, lineWidth: 3)
                    .frame(
                        width: framePreset == .barcode ? 316 : 252,
                        height: framePreset == .barcode ? 142 : 252
                    )
                    .shadow(color: cobalt.opacity(0.65), radius: 14)

                VStack {
                    Spacer()
                    Text(String(format: "%.1f×", currentDisplayZoom))
                        .font(.caption2.monospacedDigit().weight(.bold))
                        .foregroundStyle(.white.opacity(0.9))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Color.black.opacity(0.55), in: Capsule())
                        .padding(.bottom, 8)
                }
                .frame(
                    width: framePreset == .barcode ? 316 : 252,
                    height: framePreset == .barcode ? 142 : 252
                )
            }
            .allowsHitTesting(false)
            .animation(.spring(response: 0.28, dampingFraction: 0.8), value: framePreset)

            Spacer()

            // Bottom Zoom + OCR fallback + Hint deck
            VStack(spacing: 10) {
                // Zoom presets (Makro / 1x / 1.5x / 2x / 3x)
                HStack(spacing: 6) {
                    ForEach(zoomPresets, id: \.label) { preset in
                        let isSelected = abs(currentDisplayZoom - preset.value) < 0.22
                        Button {
                            selectedDisplayZoom = preset.value
                            zoomRequestID += 1
                        } label: {
                            Text(preset.label)
                                .font(.caption.monospacedDigit().weight(.heavy))
                                .foregroundStyle(isSelected ? Color.black : Color.white)
                                .padding(.horizontal, 11)
                                .padding(.vertical, 7)
                                .background(
                                    isSelected
                                        ? AnyShapeStyle(Color.white)
                                        : AnyShapeStyle(Color.white.opacity(0.16)),
                                    in: Capsule()
                                )
                        }
                    }
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                .background(.ultraThinMaterial, in: Capsule())

                // 1-tap Vision OCR fallback for worn/scratched curved cylinder labels
                Button {
                    statusBanner = nil
                    ocrRequestID += 1
                } label: {
                    HStack(spacing: 8) {
                        if isRunningOCR {
                            ProgressView()
                                .tint(.white)
                                .scaleEffect(0.85)
                        } else {
                            Image(systemName: "text.viewfinder")
                                .font(.subheadline.weight(.bold))
                        }
                        Text(isRunningOCR ? "Etiket Yazısı Okunuyor..." : "Karekod Çizikse: Yazıdan Oku (OCR)")
                            .font(.caption.weight(.heavy))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 11)
                    .background(cobalt, in: Capsule())
                    .shadow(color: cobalt.opacity(0.45), radius: 10, y: 4)
                }
                .disabled(isRunningOCR)

                VStack(spacing: 3) {
                    Text("Netlemek için etikete dokunun • Yakınlaştırmak için sıkıştırın")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white)
                    Text("4K Vision Data Matrix • QR • Code 128 • Etiket OCR")
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.white.opacity(0.75))
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .padding(.bottom, 22)
        }
    }

    private var cameraDeniedView: some View {
        VStack(spacing: 16) {
            Image(systemName: "camera.fill")
                .font(.system(size: 42))
                .foregroundStyle(accentCyan)

            Text("Kamera İzni Gerekli")
                .font(.title3.weight(.bold))
                .foregroundStyle(.white)

            Text("Tüp üzerindeki QR, Data Matrix veya barkod etiketlerini tarayabilmek için Ayarlar'dan TüpTakip kamera iznini açın.")
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.8))
                .multilineTextAlignment(.center)
                .padding(.horizontal, 28)

            HStack(spacing: 12) {
                Button("Kapat", action: onCancel)
                    .buttonStyle(.bordered)
                    .tint(.white)

                Button("Ayarları Aç") {
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        UIApplication.shared.open(url)
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(cobalt)
            }
        }
    }

    private func cameraErrorView(message: String) -> some View {
        VStack(spacing: 14) {
            Image(systemName: "exclamationmark.triangle.fill")
                .font(.system(size: 40))
                .foregroundStyle(.yellow)

            Text("Kamera Başlatılamadı")
                .font(.title3.weight(.bold))
                .foregroundStyle(.white)

            Text(message)
                .font(.subheadline)
                .foregroundStyle(.white.opacity(0.8))
                .multilineTextAlignment(.center)
                .padding(.horizontal, 28)

            Button("Kapat", action: onCancel)
                .buttonStyle(.borderedProminent)
                .tint(cobalt)
        }
    }
}

private struct CameraPreviewRepresentable: UIViewControllerRepresentable {
    @Binding var torchOn: Bool
    @Binding var torchAvailable: Bool
    @Binding var permissionDenied: Bool
    @Binding var errorMessage: String?
    let requestedDisplayZoom: Double
    let zoomRequestID: Int
    let ocrRequestID: Int
    let onZoomChanged: (Double) -> Void
    let onCameraCapabilities: (Bool, String) -> Void
    let onOCRStateChanged: (Bool, String?, Bool) -> Void
    let onScan: (OpticalScanResult) -> Void

    final class Coordinator {
        var lastZoomRequestID: Int = 0
        var lastOCRRequestID: Int = 0
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIViewController(context: Context) -> ScannerViewController {
        let controller = ScannerViewController()
        controller.onScan = onScan
        controller.onTorchAvailability = { available in
            torchAvailable = available
        }
        controller.onPermissionDenied = {
            permissionDenied = true
        }
        controller.onError = { message in
            errorMessage = message
        }
        controller.onZoomChanged = onZoomChanged
        controller.onCameraCapabilities = onCameraCapabilities
        controller.onOCRStateChanged = onOCRStateChanged
        return controller
    }

    func updateUIViewController(_ uiViewController: ScannerViewController, context: Context) {
        uiViewController.setTorch(enabled: torchOn)

        if context.coordinator.lastZoomRequestID != zoomRequestID {
            context.coordinator.lastZoomRequestID = zoomRequestID
            uiViewController.applyDisplayZoom(requestedDisplayZoom, animated: true)
        }

        if context.coordinator.lastOCRRequestID != ocrRequestID {
            context.coordinator.lastOCRRequestID = ocrRequestID
            uiViewController.triggerManualOCR()
        }
    }
}

// MARK: - Background Vision Frame Pipeline (Data Matrix + Barcode + On-Demand OCR)

private final class VisionFramePipeline: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    let queue = DispatchQueue(label: "com.tuptakip.scanner.vision", qos: .userInitiated)

    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])
    private var lastBarcodeCheckTime: CFAbsoluteTime = 0
    private var frameCounter: Int = 0
    private var isStopped: Bool = false
    private var pendingOCR: Bool = false

    private let onBarcodeDetected: @Sendable (OpticalScanResult) -> Void
    private let onOCRFinished: @Sendable (OpticalScanResult?, String?) -> Void

    init(
        onBarcodeDetected: @escaping @Sendable (OpticalScanResult) -> Void,
        onOCRFinished: @escaping @Sendable (OpticalScanResult?, String?) -> Void
    ) {
        self.onBarcodeDetected = onBarcodeDetected
        self.onOCRFinished = onOCRFinished
    }

    func stop() {
        queue.async {
            self.isStopped = true
            self.pendingOCR = false
        }
    }

    func requestOCR() {
        queue.async {
            self.pendingOCR = true
        }
    }

    func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        guard !isStopped, let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else {
            return
        }

        if pendingOCR {
            pendingOCR = false
            runLabelOCR(on: pixelBuffer)
            return
        }

        let now = CFAbsoluteTimeGetCurrent()
        if now - lastBarcodeCheckTime < 0.14 {
            return
        }
        lastBarcodeCheckTime = now
        frameCounter += 1

        if let detected = runVisionBarcodePass(on: pixelBuffer, passIndex: frameCounter) {
            isStopped = true
            onBarcodeDetected(detected)
        }
    }

    private func runVisionBarcodePass(
        on pixelBuffer: CVPixelBuffer,
        passIndex: Int
    ) -> OpticalScanResult? {
        let request = VNDetectBarcodesRequest()
        let desired: [VNBarcodeSymbology] = [
            .dataMatrix,
            .qr,
            .code128,
            .code39,
            .ean13,
            .aztec,
            .pdf417
        ]
        if let supported = try? request.supportedSymbologies() {
            let filtered = desired.filter { supported.contains($0) }
            if !filtered.isEmpty {
                request.symbologies = filtered
            }
        } else {
            request.symbologies = desired
        }

        let mode = passIndex % 3
        if mode == 0 {
            // Pass 0: Focused center ROI at full 4K native detail
            request.regionOfInterest = CGRect(x: 0.12, y: 0.20, width: 0.76, height: 0.60)
            let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right, options: [:])
            try? handler.perform([request])
        } else if mode == 1 {
            // Pass 1: Contrast-boosted & sharpened center crop for curved/faded thermal Data Matrix labels
            let baseImage = CIImage(cvPixelBuffer: pixelBuffer).oriented(.right)
            let extent = baseImage.extent
            let cropRect = CGRect(
                x: extent.minX + extent.width * 0.14,
                y: extent.minY + extent.height * 0.22,
                width: extent.width * 0.72,
                height: extent.height * 0.56
            ).integral
            let cropped = baseImage.cropped(to: cropRect)
            let enhanced = cropped
                .applyingFilter("CIColorControls", parameters: [
                    kCIInputSaturationKey: 0.0,
                    kCIInputContrastKey: 1.45,
                    kCIInputBrightnessKey: 0.02
                ])
                .applyingFilter("CISharpenLuminance", parameters: [
                    kCIInputSharpnessKey: 0.75
                ])

            if let cgImage = ciContext.createCGImage(enhanced, from: enhanced.extent) {
                let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
                try? handler.perform([request])
            }
        } else {
            // Pass 2: Full-frame sweep (catches off-center labels)
            let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right, options: [:])
            try? handler.perform([request])
        }

        guard let observations = request.results, !observations.isEmpty else {
            return nil
        }

        // Prioritize Data Matrix / QR if multiple codes appear in frame
        let prioritized = observations.sorted { lhs, rhs in
            Self.symbologyPriority(lhs.symbology) > Self.symbologyPriority(rhs.symbology)
        }

        for obs in prioritized {
            if let cleaned = Self.extractCleanedPayload(from: obs), !cleaned.isEmpty {
                return OpticalScanResult(
                    rawValue: cleaned,
                    formatLabel: Self.mapSymbology(obs.symbology)
                )
            }
        }

        return nil
    }

    private func runLabelOCR(on pixelBuffer: CVPixelBuffer) {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        request.recognitionLanguages = ["tr-TR", "en-US"]
        request.regionOfInterest = CGRect(x: 0.05, y: 0.16, width: 0.90, height: 0.68)

        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right, options: [:])
        do {
            try handler.perform([request])
        } catch {
            onOCRFinished(nil, "Yazı okunamadı, etiketi netleştirip tekrar deneyin.")
            return
        }

        let observations = (request.results ?? []).sorted { lhs, rhs in
            lhs.boundingBox.midY > rhs.boundingBox.midY
        }

        var lines: [String] = []
        for obs in observations {
            guard let text = obs.topCandidates(1).first?.string else { continue }
            let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.count >= 2 {
                lines.append(trimmed)
            }
        }

        guard let structured = Self.buildOCRCylinderPayload(from: lines) else {
            onOCRFinished(nil, "Tüp kodu seçilemedi — yazıyı çerçevenin içine yaklaştırın.")
            return
        }

        isStopped = true
        onOCRFinished(OpticalScanResult(rawValue: structured, formatLabel: "OCR"), nil)
    }

    private static func buildOCRCylinderPayload(from lines: [String]) -> String? {
        guard !lines.isEmpty else { return nil }

        let skipPrefixes = ["STT", "GTT", "CN", "UN", "ISO", "TS", "EN", "TEL", "FAX", "WWW"]
        var detectedCode: String?

        // Pass 1: Look for known cylinder ID patterns (OGTN37114, TR-O2-1042, etc.)
        let strongPatterns = [
            #"\bOGT[A-Z0-9]{3,16}\b"#,
            #"\bTR-[A-Z0-9]{1,6}-[A-Z0-9]{2,12}\b"#,
            #"\b[A-Z]{2,6}[-_]?\d{4,10}\b"#
        ]

        for line in lines {
            let upper = line.uppercased()
            let firstWord = upper.split(whereSeparator: { $0.isWhitespace || $0 == ":" }).first.map(String.init) ?? ""
            if skipPrefixes.contains(firstWord) {
                continue
            }
            for pattern in strongPatterns {
                if let range = upper.range(of: pattern, options: .regularExpression) {
                    let candidate = String(upper[range])
                    if !candidate.hasPrefix("JD"),
                       !candidate.hasPrefix("UN"),
                       !candidate.hasPrefix("ISO"),
                       !candidate.hasPrefix("EN") {
                        detectedCode = candidate
                        break
                    }
                }
            }
            if detectedCode != nil { break }
        }

        guard let code = detectedCode else { return nil }

        var ordered: [String] = [code]
        for line in lines {
            let cleaned = line.trimmingCharacters(in: .whitespacesAndNewlines)
            if cleaned.uppercased() == code { continue }
            if ordered.count < 8 {
                ordered.append(cleaned)
            }
        }
        return ordered.joined(separator: "\n")
    }

    private static func extractCleanedPayload(from observation: VNBarcodeObservation) -> String? {
        if let raw = observation.payloadStringValue {
            let cleaned = sanitizePayload(raw)
            if !cleaned.isEmpty {
                return cleaned
            }
        }
        if #available(iOS 17.0, *), let data = observation.payloadData, !data.isEmpty {
            let strippedData = Data(data.filter { $0 != 0 })
            if let utf8 = String(data: strippedData, encoding: .utf8) {
                let cleaned = sanitizePayload(utf8)
                if !cleaned.isEmpty { return cleaned }
            }
            if let cp1254 = String(data: strippedData, encoding: .windowsCP1254) {
                let cleaned = sanitizePayload(cp1254)
                if !cleaned.isEmpty { return cleaned }
            }
            if let latin1 = String(data: strippedData, encoding: .isoLatin1) {
                let cleaned = sanitizePayload(latin1)
                if !cleaned.isEmpty { return cleaned }
            }
        }
        return nil
    }

    static func sanitizePayload(_ raw: String) -> String {
        let noNul = raw.replacingOccurrences(of: "\0", with: "")
        return noNul.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func symbologyPriority(_ symbology: VNBarcodeSymbology) -> Int {
        switch symbology {
        case .dataMatrix: return 100
        case .qr: return 90
        case .code128: return 70
        case .code39: return 60
        case .ean13: return 50
        default: return 30
        }
    }

    private static func mapSymbology(_ symbology: VNBarcodeSymbology) -> String {
        switch symbology {
        case .dataMatrix: return "Data Matrix"
        case .code128: return "Code 128"
        case .code39: return "Code 39"
        case .ean13: return "EAN-13"
        default: return "QR"
        }
    }
}

// MARK: - Camera ViewController (Auto-Macro TripleCamera + 4K + Tap-to-Focus + Pinch Zoom)

@MainActor
private final class ScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var onScan: ((OpticalScanResult) -> Void)?
    var onTorchAvailability: ((Bool) -> Void)?
    var onPermissionDenied: (() -> Void)?
    var onError: ((String) -> Void)?
    var onZoomChanged: ((Double) -> Void)?
    var onCameraCapabilities: ((Bool, String) -> Void)?
    var onOCRStateChanged: ((Bool, String?, Bool) -> Void)?

    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "com.tuptakip.scanner.session")
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var videoDevice: AVCaptureDevice?
    private var visionPipeline: VisionFramePipeline?
    private var hasHandledResult = false

    private var wideBaseFactor: CGFloat = 1.0
    private var maxAllowedZoomFactor: CGFloat = 5.0
    private var pinchStartZoomFactor: CGFloat = 1.0
    private var focusReticleView: UIView?
    private var subjectAreaObserver: NSObjectProtocol?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        setupGestures()
        checkPermissionAndConfigure()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        teardownScanner()
    }

    private func teardownScanner() {
        if let observer = subjectAreaObserver {
            NotificationCenter.default.removeObserver(observer)
            subjectAreaObserver = nil
        }
        visionPipeline?.stop()
        setTorch(enabled: false)
        let captureSession = session
        sessionQueue.async {
            if captureSession.isRunning {
                captureSession.stopRunning()
            }
        }
    }

    private func setupGestures() {
        let tap = UITapGestureRecognizer(target: self, action: #selector(handleTapToFocus(_:)))
        tap.cancelsTouchesInView = false
        view.addGestureRecognizer(tap)

        let pinch = UIPinchGestureRecognizer(target: self, action: #selector(handlePinchZoom(_:)))
        pinch.cancelsTouchesInView = false
        view.addGestureRecognizer(pinch)
    }

    func setTorch(enabled: Bool) {
        guard let device = videoDevice, device.hasTorch else { return }
        do {
            try device.lockForConfiguration()
            if enabled {
                try device.setTorchModeOn(level: 0.7)
            } else {
                device.torchMode = .off
            }
            device.unlockForConfiguration()
        } catch {
            // Ignore hardware torch lock errors
        }
    }

    func applyDisplayZoom(_ displayZoom: Double, animated: Bool) {
        guard let device = videoDevice else { return }
        let targetFactor: CGFloat
        if wideBaseFactor > 1.1 && displayZoom <= 0.6 {
            targetFactor = 1.0 // Ultra-Wide Macro
        } else {
            targetFactor = wideBaseFactor * CGFloat(displayZoom)
        }
        setHardwareZoomFactor(targetFactor, animated: animated)
    }

    private func setHardwareZoomFactor(_ requested: CGFloat, animated: Bool) {
        guard let device = videoDevice else { return }
        let clamped = max(device.minAvailableVideoZoomFactor, min(requested, maxAllowedZoomFactor))
        do {
            try device.lockForConfiguration()
            if animated {
                device.ramp(toVideoZoomFactor: clamped, withRate: 14.0)
            } else {
                device.cancelVideoZoomRamp()
                device.videoZoomFactor = clamped
            }
            device.unlockForConfiguration()

            let displayZoom = Double(clamped / wideBaseFactor)
            onZoomChanged?(displayZoom)
        } catch {
            // Ignore zoom lock error
        }
    }

    func triggerManualOCR() {
        guard !hasHandledResult, let pipeline = visionPipeline else { return }
        onOCRStateChanged?(true, nil, false)
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        pipeline.requestOCR()
    }

    @objc private func handleTapToFocus(_ gesture: UITapGestureRecognizer) {
        guard let device = videoDevice, let previewLayer else { return }
        let tapPoint = gesture.location(in: view)
        let devicePoint = previewLayer.captureDevicePointConverted(fromLayerPoint: tapPoint)

        do {
            try device.lockForConfiguration()
            if device.isFocusPointOfInterestSupported {
                device.focusPointOfInterest = devicePoint
                if device.isFocusModeSupported(.continuousAutoFocus) {
                    device.focusMode = .continuousAutoFocus
                } else if device.isFocusModeSupported(.autoFocus) {
                    device.focusMode = .autoFocus
                }
            }
            if device.isExposurePointOfInterestSupported {
                device.exposurePointOfInterest = devicePoint
                if device.isExposureModeSupported(.continuousAutoExposure) {
                    device.exposureMode = .continuousAutoExposure
                } else if device.isExposureModeSupported(.autoExpose) {
                    device.exposureMode = .autoExpose
                }
            }
            device.isSubjectAreaChangeMonitoringEnabled = true
            device.unlockForConfiguration()

            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            showFocusReticle(at: tapPoint)
        } catch {
            // Ignore tap focus lock error
        }
    }

    @objc private func handlePinchZoom(_ gesture: UIPinchGestureRecognizer) {
        guard let device = videoDevice else { return }
        switch gesture.state {
        case .began:
            pinchStartZoomFactor = device.videoZoomFactor
        case .changed:
            let next = pinchStartZoomFactor * gesture.scale
            setHardwareZoomFactor(next, animated: false)
        default:
            break
        }
    }

    private func showFocusReticle(at point: CGPoint) {
        focusReticleView?.removeFromSuperview()
        let size: CGFloat = 76
        let reticle = UIView(frame: CGRect(x: 0, y: 0, width: size, height: size))
        reticle.center = point
        reticle.backgroundColor = .clear
        reticle.layer.borderColor = UIColor.systemYellow.cgColor
        reticle.layer.borderWidth = 2.5
        reticle.layer.cornerRadius = 14
        reticle.transform = CGAffineTransform(scaleX: 1.35, y: 1.35)
        reticle.alpha = 0.0
        view.addSubview(reticle)
        focusReticleView = reticle

        UIView.animate(withDuration: 0.18, delay: 0, options: [.curveEaseOut]) {
            reticle.transform = .identity
            reticle.alpha = 1.0
        } completion: { _ in
            UIView.animate(withDuration: 0.35, delay: 0.85, options: [.curveEaseIn]) {
                reticle.alpha = 0.0
            } completion: { _ in
                reticle.removeFromSuperview()
            }
        }
    }

    private func resetCenterFocus() {
        guard let device = videoDevice else { return }
        do {
            try device.lockForConfiguration()
            if device.isFocusPointOfInterestSupported {
                device.focusPointOfInterest = CGPoint(x: 0.5, y: 0.5)
            }
            if device.isFocusModeSupported(.continuousAutoFocus) {
                device.focusMode = .continuousAutoFocus
            }
            if device.isExposurePointOfInterestSupported {
                device.exposurePointOfInterest = CGPoint(x: 0.5, y: 0.5)
            }
            if device.isExposureModeSupported(.continuousAutoExposure) {
                device.exposureMode = .continuousAutoExposure
            }
            device.unlockForConfiguration()
        } catch {
            // Non-fatal
        }
    }

    private func checkPermissionAndConfigure() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            configureSession()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    if granted {
                        self.configureSession()
                    } else {
                        self.onPermissionDenied?()
                    }
                }
            }
        default:
            onPermissionDenied?()
        }
    }

    private static func selectBestBackCamera() -> AVCaptureDevice? {
        let preferredTypes: [AVCaptureDevice.DeviceType] = [
            .builtInTripleCamera,
            .builtInDualWideCamera,
            .builtInDualCamera,
            .builtInWideAngleCamera
        ]
        for type in preferredTypes {
            if let device = AVCaptureDevice.default(type, for: .video, position: .back) {
                return device
            }
        }
        return AVCaptureDevice.default(for: .video)
    }

    private func configureSession() {
        guard let device = Self.selectBestBackCamera() else {
            onError?("Bu cihazda arka kamera bulunamadı.")
            return
        }

        videoDevice = device
        onTorchAvailability?(device.hasTorch)

        // Virtual multi-lens cameras (Triple / DualWide) start at 0.5x Ultra-Wide (zoom = 1.0)
        // and switch to 1x Main Wide at virtualDeviceSwitchOverVideoZoomFactors.first (typically 2.0).
        let isUltraWideVirtual =
            device.deviceType == .builtInTripleCamera || device.deviceType == .builtInDualWideCamera
        if isUltraWideVirtual, let firstSwitch = device.virtualDeviceSwitchOverVideoZoomFactors.first {
            wideBaseFactor = CGFloat(firstSwitch.doubleValue)
        } else {
            wideBaseFactor = 1.0
        }
        maxAllowedZoomFactor = min(device.activeFormat.videoMaxZoomFactor, wideBaseFactor * 5.0)

        let supportsMacro = isUltraWideVirtual && wideBaseFactor > 1.1

        do {
            let input = try AVCaptureDeviceInput(device: device)
            session.beginConfiguration()

            guard session.canAddInput(input) else {
                session.commitConfiguration()
                onError?("Kamera girişi eklenemedi.")
                return
            }
            session.addInput(input)

            // Engine 1: Hardware AVCaptureMetadataOutput
            let metadataOutput = AVCaptureMetadataOutput()
            if session.canAddOutput(metadataOutput) {
                session.addOutput(metadataOutput)
                metadataOutput.setMetadataObjectsDelegate(self, queue: .main)
                let desiredTypes: [AVMetadataObject.ObjectType] = [
                    .dataMatrix,
                    .qr,
                    .code128,
                    .code39,
                    .ean13,
                    .aztec,
                    .pdf417
                ]
                metadataOutput.metadataObjectTypes = desiredTypes.filter {
                    metadataOutput.availableMetadataObjectTypes.contains($0)
                }
            }

            // Engine 2: 4K Vision VNDetectBarcodesRequest + On-Demand OCR
            let pipeline = VisionFramePipeline(
                onBarcodeDetected: { [weak self] result in
                    Task { @MainActor [weak self] in
                        self?.deliverScanResult(result)
                    }
                },
                onOCRFinished: { [weak self] result, errorMsg in
                    Task { @MainActor [weak self] in
                        guard let self else { return }
                        if let result {
                            self.onOCRStateChanged?(false, nil, false)
                            self.deliverScanResult(result)
                        } else {
                            UINotificationFeedbackGenerator().notificationOccurred(.warning)
                            self.onOCRStateChanged?(false, errorMsg ?? "Etiket okunamadı.", true)
                        }
                    }
                }
            )
            visionPipeline = pipeline

            let videoOutput = AVCaptureVideoDataOutput()
            videoOutput.alwaysDiscardsLateVideoFrames = true
            videoOutput.videoSettings = [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
            ]
            if session.canAddOutput(videoOutput) {
                session.addOutput(videoOutput)
                videoOutput.setSampleBufferDelegate(pipeline, queue: pipeline.queue)
            }

            // Pick highest crisp resolution compatible with both outputs
            let resolutionBadge: String
            if session.canSetSessionPreset(.hd4K3840x2160) {
                session.sessionPreset = .hd4K3840x2160
                resolutionBadge = supportsMacro ? "4K • Oto-Makro" : "4K • Vision"
            } else if session.canSetSessionPreset(.hd1920x1080) {
                session.sessionPreset = .hd1920x1080
                resolutionBadge = supportsMacro ? "HD • Oto-Makro" : "HD • Vision"
            } else if session.canSetSessionPreset(.high) {
                session.sessionPreset = .high
                resolutionBadge = supportsMacro ? "Oto-Makro" : "Oto-Odak"
            } else {
                resolutionBadge = "Oto-Odak"
            }

            session.commitConfiguration()

            // Recompute max zoom after sessionPreset settles
            maxAllowedZoomFactor = min(device.activeFormat.videoMaxZoomFactor, wideBaseFactor * 5.0)

            // Configure fast autofocus, exposure, and initial 1.5x framing
            do {
                try device.lockForConfiguration()
                if device.isFocusModeSupported(.continuousAutoFocus) {
                    device.focusMode = .continuousAutoFocus
                }
                if device.isSmoothAutoFocusSupported {
                    // Disable slow cinematic smooth focus so barcode autofocus snaps immediately
                    device.isSmoothAutoFocusEnabled = false
                }
                if !device.isVirtualDevice && device.isAutoFocusRangeRestrictionSupported {
                    device.autoFocusRangeRestriction = .near
                }
                if device.isExposureModeSupported(.continuousAutoExposure) {
                    device.exposureMode = .continuousAutoExposure
                }
                if device.isLowLightBoostSupported {
                    device.automaticallyEnablesLowLightBoostWhenAvailable = true
                }
                device.isSubjectAreaChangeMonitoringEnabled = true

                // Initial 1.5x zoom: comfortable distance for small curved Data Matrix labels
                // while preserving automatic Ultra-Wide Macro switching on iPhone Pro
                let initialFactor = max(
                    device.minAvailableVideoZoomFactor,
                    min(wideBaseFactor * 1.5, maxAllowedZoomFactor)
                )
                device.videoZoomFactor = initialFactor
                device.unlockForConfiguration()

                onZoomChanged?(Double(initialFactor / wideBaseFactor))
            } catch {
                // Non-fatal camera tuning error
            }

            onCameraCapabilities?(supportsMacro, resolutionBadge)

            subjectAreaObserver = NotificationCenter.default.addObserver(
                forName: AVCaptureDevice.subjectAreaDidChangeNotification,
                object: device,
                queue: .main
            ) { [weak self] _ in
                Task { @MainActor [weak self] in
                    self?.resetCenterFocus()
                }
            }

            let preview = AVCaptureVideoPreviewLayer(session: session)
            preview.videoGravity = .resizeAspectFill
            preview.frame = view.bounds
            view.layer.insertSublayer(preview, at: 0)
            previewLayer = preview

            let captureSession = session
            sessionQueue.async {
                captureSession.startRunning()
            }
        } catch {
            onError?(error.localizedDescription)
        }
    }

    private func deliverScanResult(_ result: OpticalScanResult) {
        guard !hasHandledResult else { return }
        hasHandledResult = true
        visionPipeline?.stop()
        setTorch(enabled: false)

        let feedback = UINotificationFeedbackGenerator()
        feedback.notificationOccurred(.success)

        let captureSession = session
        sessionQueue.async {
            if captureSession.isRunning {
                captureSession.stopRunning()
            }
        }

        onScan?(result)
    }

    nonisolated func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection
    ) {
        guard let readable = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let raw = readable.stringValue else {
            return
        }

        let cleaned = VisionFramePipeline.sanitizePayload(raw)
        guard !cleaned.isEmpty else { return }

        let formatLabel = Self.mapFormatLabel(readable.type)
        let result = OpticalScanResult(rawValue: cleaned, formatLabel: formatLabel)

        Task { @MainActor [weak self] in
            self?.deliverScanResult(result)
        }
    }

    nonisolated private static func mapFormatLabel(_ type: AVMetadataObject.ObjectType) -> String {
        switch type {
        case .dataMatrix:
            return "Data Matrix"
        case .code128:
            return "Code 128"
        case .code39:
            return "Code 39"
        case .ean13:
            return "EAN-13"
        default:
            return "QR"
        }
    }
}
