@preconcurrency import AVFoundation
import CoreImage
import SwiftUI
import UIKit
@preconcurrency import Vision
@preconcurrency import ZXingCpp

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
    @State private var cameraBadgeText: String = "ZXing 4K"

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
                    onStatusHint: { message, isError in
                        statusBanner = message
                        statusBannerIsError = isError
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
                            : AnyShapeStyle(cobalt.opacity(0.94)),
                        in: Capsule()
                    )
                    .padding(.top, 10)
                    .padding(.horizontal, 20)
                    .transition(.opacity)
            }

            Spacer()

            // Non-blocking viewfinder reticle (passes taps & pinches straight to camera)
            ZStack {
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(accentCyan, lineWidth: 3)
                    .frame(
                        width: framePreset == .barcode ? 316 : 264,
                        height: framePreset == .barcode ? 142 : 264
                    )
                    .shadow(color: cobalt.opacity(0.65), radius: 14)

                VStack {
                    Spacer()
                    Text(String(format: "%.1f×", currentDisplayZoom))
                        .font(.caption2.monospacedDigit().weight(.bold))
                        .foregroundStyle(.white.opacity(0.92))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Color.black.opacity(0.55), in: Capsule())
                        .padding(.bottom, 8)
                }
                .frame(
                    width: framePreset == .barcode ? 316 : 264,
                    height: framePreset == .barcode ? 142 : 264
                )
            }
            .allowsHitTesting(false)
            .animation(.spring(response: 0.28, dampingFraction: 0.8), value: framePreset)

            Spacer()

            // Bottom Zoom + Manual OCR + Hint deck
            VStack(spacing: 10) {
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
                        Text(isRunningOCR ? "Etiket Yazısı Okunuyor..." : "Anında Yazıdan Oku (OCR)")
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
                    Text("Netlemek için etikete dokunun • Otomatik Data Matrix + Etiket Okuma Aktif")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white)
                        .multilineTextAlignment(.center)
                    Text("ZXing C++20 • 4K Makro • Vision • Oto-OCR")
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
    let onStatusHint: (String?, Bool) -> Void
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
        controller.onStatusHint = onStatusHint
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

// MARK: - 3-Engine Frame Pipeline: ZXingCpp (C++20) + Vision Barcodes + Automatic Label-Lock OCR

private final class BarcodeFramePipeline: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    let queue = DispatchQueue(label: "com.tuptakip.scanner.pipeline", qos: .userInitiated)

    private let zxingLocalReader: ZXIBarcodeReader
    private let zxingFixedReader: ZXIBarcodeReader

    private let startedAt: CFAbsoluteTime = CFAbsoluteTimeGetCurrent()
    private var lastFrameCheckTime: CFAbsoluteTime = 0
    private var lastAutoOCRTime: CFAbsoluteTime = 0
    private var frameCounter: Int = 0
    private var isStopped: Bool = false
    private var pendingManualOCR: Bool = false

    // Two-frame consensus state for hands-free automatic label OCR
    private var lastAutoOCRCode: String?
    private var lastAutoOCRMatchCount: Int = 0

    private let onBarcodeDetected: @Sendable (OpticalScanResult) -> Void
    private let onStatusHint: @Sendable (String?, Bool) -> Void
    private let onManualOCRFinished: @Sendable (OpticalScanResult?, String?) -> Void

    init(
        onBarcodeDetected: @escaping @Sendable (OpticalScanResult) -> Void,
        onStatusHint: @escaping @Sendable (String?, Bool) -> Void,
        onManualOCRFinished: @escaping @Sendable (OpticalScanResult?, String?) -> Void
    ) {
        let supportedFormats: [NSNumber] = [
            NSNumber(value: ZXIFormat.DATA_MATRIX.rawValue),
            NSNumber(value: ZXIFormat.QR_CODE.rawValue),
            NSNumber(value: ZXIFormat.CODE_128.rawValue),
            NSNumber(value: ZXIFormat.CODE_39.rawValue),
            NSNumber(value: ZXIFormat.EAN_13.rawValue),
            NSNumber(value: ZXIFormat.AZTEC.rawValue),
            NSNumber(value: ZXIFormat.PDF_417.rawValue)
        ]

        let localOpts = ZXIReaderOptions()
        localOpts.formats = supportedFormats
        localOpts.tryHarder = true
        localOpts.tryRotate = true
        localOpts.tryInvert = true
        localOpts.tryDownscale = true
        localOpts.tryDenoise = true
        localOpts.isPure = false
        localOpts.downscaleFactor = 2
        localOpts.downscaleThreshold = 1000
        localOpts.binarizer = .localAverage
        localOpts.textMode = .plain
        localOpts.maxNumberOfSymbols = 4
        self.zxingLocalReader = ZXIBarcodeReader(options: localOpts)

        let fixedOpts = ZXIReaderOptions()
        fixedOpts.formats = supportedFormats
        fixedOpts.tryHarder = true
        fixedOpts.tryRotate = true
        fixedOpts.tryInvert = true
        fixedOpts.tryDownscale = true
        fixedOpts.tryDenoise = true
        fixedOpts.isPure = false
        fixedOpts.downscaleFactor = 2
        fixedOpts.downscaleThreshold = 900
        fixedOpts.binarizer = .fixedThreshold
        fixedOpts.textMode = .plain
        fixedOpts.maxNumberOfSymbols = 4
        self.zxingFixedReader = ZXIBarcodeReader(options: fixedOpts)

        self.onBarcodeDetected = onBarcodeDetected
        self.onStatusHint = onStatusHint
        self.onManualOCRFinished = onManualOCRFinished
    }

    func stop() {
        queue.async {
            self.isStopped = true
            self.pendingManualOCR = false
        }
    }

    func requestManualOCR() {
        queue.async {
            self.pendingManualOCR = true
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

        if pendingManualOCR {
            pendingManualOCR = false
            runManualOCR(on: pixelBuffer)
            return
        }

        let now = CFAbsoluteTimeGetCurrent()
        if now - lastFrameCheckTime < 0.09 {
            return
        }
        lastFrameCheckTime = now
        frameCounter += 1

        // 1. Primary industrial engine: ZXingCpp (C++20) on live 4K/HD camera frame
        if let zxingHit = runZXingPass(on: pixelBuffer, passIndex: frameCounter) {
            isStopped = true
            onBarcodeDetected(zxingHit)
            return
        }

        // 2. Secondary engine: Apple Vision VNDetectBarcodesRequest on every 3rd frame
        if frameCounter % 3 == 0 {
            if let visionHit = runVisionBarcodePass(on: pixelBuffer) {
                isStopped = true
                onBarcodeDetected(visionHit)
                return
            }
        }

        // 3. Automatic hands-free Label-Lock OCR fallback for curved/scratched cylinder labels
        // Waits 0.55s after opening so intact Data Matrix codes always decode as Data Matrix first.
        if now - startedAt >= 0.55 && now - lastAutoOCRTime >= 0.34 {
            lastAutoOCRTime = now
            runAutomaticLabelOCRPass(on: pixelBuffer)
        }
    }

    // MARK: - Engine 1: ZXingCpp C++20 (Zero-Copy Y-Plane + Center-Cropped High-Contrast)

    private func runZXingPass(on pixelBuffer: CVPixelBuffer, passIndex: Int) -> OpticalScanResult? {
        let mode = passIndex % 3

        if mode == 0 {
            // Pass 0: Zero-copy direct luminance Y-plane full-frame scan (fastest, handles rotation/downscale)
            if let results = try? zxingLocalReader.read(pixelBuffer),
               let hit = Self.pickBestZXingResult(from: results) {
                return hit
            }
            return nil
        }

        // Center crop right over the viewfinder (full native optical sharpness, small pixel area)
        let oriented = CIImage(cvPixelBuffer: pixelBuffer).oriented(.right)
        let extent = oriented.extent
        let cropRect = CGRect(
            x: extent.minX + extent.width * 0.10,
            y: extent.minY + extent.height * 0.18,
            width: extent.width * 0.80,
            height: extent.height * 0.64
        ).integral
        let cropped = oriented.cropped(to: cropRect)

        if mode == 1 {
            // Pass 1: FixedThreshold binarizer + contrast/sharpen — specifically excels on curved thermal Data Matrix
            let enhanced = cropped
                .applyingFilter("CIColorControls", parameters: [
                    kCIInputSaturationKey: 0.0,
                    kCIInputContrastKey: 1.42,
                    kCIInputBrightnessKey: 0.02
                ])
                .applyingFilter("CISharpenLuminance", parameters: [
                    kCIInputSharpnessKey: 0.80
                ])

            if let results = try? zxingFixedReader.read(enhanced),
               let hit = Self.pickBestZXingResult(from: results) {
                return hit
            }
            if let results = try? zxingLocalReader.read(enhanced),
               let hit = Self.pickBestZXingResult(from: results) {
                return hit
            }
        } else {
            // Pass 2: Tight center viewfinder crop with 1.5x Lanczos upscale (helps distant/screen Data Matrix)
            let side = min(extent.width, extent.height) * 0.46
            let tightRect = CGRect(
                x: extent.midX - side / 2.0,
                y: extent.midY - side / 2.0,
                width: side,
                height: side
            ).integral
            let upscaled = oriented
                .cropped(to: tightRect)
                .applyingFilter("CILanczosScaleTransform", parameters: [
                    kCIInputScaleKey: 1.5,
                    kCIInputAspectRatioKey: 1.0
                ])

            if let results = try? zxingFixedReader.read(upscaled),
               let hit = Self.pickBestZXingResult(from: results) {
                return hit
            }
            if let results = try? zxingLocalReader.read(upscaled),
               let hit = Self.pickBestZXingResult(from: results) {
                return hit
            }
        }

        return nil
    }

    private static func pickBestZXingResult(from results: [ZXIResult]) -> OpticalScanResult? {
        guard !results.isEmpty else { return nil }
        let sorted = results.sorted { lhs, rhs in
            zxiPriority(lhs.format) > zxiPriority(rhs.format)
        }
        for res in sorted {
            if let payload = extractCleanedPayload(from: res), !payload.isEmpty {
                return OpticalScanResult(
                    rawValue: payload,
                    formatLabel: mapZXIFormat(res.format)
                )
            }
        }
        return nil
    }

    private static func extractCleanedPayload(from result: ZXIResult) -> String? {
        // Prefer raw bytes so trailing \0 NUL bytes (like Oğulgaz ECC200 binary Data Matrix) never truncate UTF-8/CP1254
        let rawBytes = result.bytes
        if !rawBytes.isEmpty {
            let stripped = Data(rawBytes.filter { $0 != 0 })
            if let utf8 = String(data: stripped, encoding: .utf8) {
                let cleaned = sanitizePayload(utf8)
                if !cleaned.isEmpty { return cleaned }
            }
            if let cp1254 = String(data: stripped, encoding: .windowsCP1254) {
                let cleaned = sanitizePayload(cp1254)
                if !cleaned.isEmpty { return cleaned }
            }
            if let latin1 = String(data: stripped, encoding: .isoLatin1) {
                let cleaned = sanitizePayload(latin1)
                if !cleaned.isEmpty { return cleaned }
            }
        }
        let cleanedText = sanitizePayload(result.text)
        return cleanedText.isEmpty ? nil : cleanedText
    }

    private static func zxiPriority(_ format: ZXIFormat) -> Int {
        switch format {
        case .DATA_MATRIX: return 100
        case .QR_CODE: return 90
        case .CODE_128: return 70
        case .CODE_39: return 60
        case .EAN_13: return 50
        default: return 30
        }
    }

    private static func mapZXIFormat(_ format: ZXIFormat) -> String {
        switch format {
        case .DATA_MATRIX: return "Data Matrix"
        case .CODE_128: return "Code 128"
        case .CODE_39: return "Code 39"
        case .EAN_13: return "EAN-13"
        default: return "QR"
        }
    }

    // MARK: - Engine 2: Apple Vision VNDetectBarcodesRequest

    private func runVisionBarcodePass(on pixelBuffer: CVPixelBuffer) -> OpticalScanResult? {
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
        request.regionOfInterest = CGRect(x: 0.10, y: 0.18, width: 0.80, height: 0.64)

        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right, options: [:])
        try? handler.perform([request])

        guard let observations = request.results, !observations.isEmpty else {
            return nil
        }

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

    // MARK: - Engine 3: Automatic Label-Lock OCR + Manual Instant OCR

    private func recognizeLines(on pixelBuffer: CVPixelBuffer) -> [String] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        request.recognitionLanguages = ["tr-TR", "en-US"]
        request.regionOfInterest = CGRect(x: 0.04, y: 0.14, width: 0.92, height: 0.72)

        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return []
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
        return lines
    }

    private func runAutomaticLabelOCRPass(on pixelBuffer: CVPixelBuffer) {
        let lines = recognizeLines(on: pixelBuffer)
        guard let candidate = Self.extractCylinderLabel(from: lines, requireSupportingContext: true) else {
            if lastAutoOCRMatchCount > 0 {
                lastAutoOCRCode = nil
                lastAutoOCRMatchCount = 0
                onStatusHint(nil, false)
            }
            return
        }

        if candidate.code == lastAutoOCRCode {
            lastAutoOCRMatchCount += 1
        } else {
            lastAutoOCRCode = candidate.code
            lastAutoOCRMatchCount = 1
            onStatusHint("Etiket algılandı: \(candidate.code) — doğrulanıyor...", false)
            return
        }

        // Two consecutive identical high-confidence label reads -> auto-complete hands-free!
        if lastAutoOCRMatchCount >= 2 {
            isStopped = true
            onStatusHint(nil, false)
            onBarcodeDetected(OpticalScanResult(rawValue: candidate.payload, formatLabel: "OCR"))
        }
    }

    private func runManualOCR(on pixelBuffer: CVPixelBuffer) {
        let lines = recognizeLines(on: pixelBuffer)
        guard let candidate = Self.extractCylinderLabel(from: lines, requireSupportingContext: false) else {
            onManualOCRFinished(nil, "Tüp kodu seçilemedi — etiketi çerçevenin içine yaklaştırın.")
            return
        }
        isStopped = true
        onManualOCRFinished(OpticalScanResult(rawValue: candidate.payload, formatLabel: "OCR"), nil)
    }

    private static func extractCylinderLabel(
        from lines: [String],
        requireSupportingContext: Bool
    ) -> (code: String, payload: String)? {
        guard !lines.isEmpty else { return nil }

        let joinedUpper = lines.joined(separator: "\n")
            .replacingOccurrences(of: "İ", with: "I")
            .replacingOccurrences(of: "ı", with: "I")
            .replacingOccurrences(of: "Ş", with: "S")
            .replacingOccurrences(of: "ş", with: "S")
            .replacingOccurrences(of: "Ö", with: "O")
            .replacingOccurrences(of: "ö", with: "O")
            .replacingOccurrences(of: "Ü", with: "U")
            .replacingOccurrences(of: "ü", with: "U")
            .replacingOccurrences(of: "Ğ", with: "G")
            .replacingOccurrences(of: "ğ", with: "G")
            .replacingOccurrences(of: "Ç", with: "C")
            .replacingOccurrences(of: "ç", with: "C")
            .uppercased()

        let contextMarkers = [
            "CN ", "CN:", "STT", "GTT", "OKSIJEN", "MEDIKAL", "ARGON",
            "AZOT", "KARBONDIOKSIT", "ASETILEN", "CO2", "N2O", "UN 1072",
            "1M3", "5/150", "10/150", "40/200", "50/200", "GAZI", "OGULGAZ"
        ]
        let hasSupportingContext = contextMarkers.contains { joinedUpper.contains($0) }
        if requireSupportingContext && !hasSupportingContext {
            return nil
        }

        let skipPrefixes = ["STT", "GTT", "CN", "UN", "ISO", "TS", "EN", "TEL", "FAX", "WWW", "HTTP"]
        let strongPatterns = [
            #"\bOGT[A-Z0-9]{3,16}\b"#,
            #"\bTR-[A-Z0-9]{1,6}-[A-Z0-9]{2,12}\b"#,
            #"\b[A-Z]{2,6}[-_]?\d{4,10}\b"#
        ]

        var detectedCode: String?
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
        return (code, ordered.joined(separator: "\n"))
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
    var onStatusHint: ((String?, Bool) -> Void)?
    var onOCRStateChanged: ((Bool, String?, Bool) -> Void)?

    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "com.tuptakip.scanner.session")
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var videoDevice: AVCaptureDevice?
    private var framePipeline: BarcodeFramePipeline?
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
        framePipeline?.stop()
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
                try device.setTorchModeOn(level: 0.65)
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
        guard !hasHandledResult, let pipeline = framePipeline else { return }
        onOCRStateChanged?(true, nil, false)
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        pipeline.requestManualOCR()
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

        let isUltraWideVirtual =
            device.deviceType == .builtInTripleCamera || device.deviceType == .builtInDualWideCamera
        if isUltraWideVirtual, let firstSwitch = device.virtualDeviceSwitchOverVideoZoomFactors.first {
            wideBaseFactor = max(1.0, CGFloat(firstSwitch.doubleValue))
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

            // Engine A: Native AVFoundation metadata output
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

            // Engine B + C: ZXingCpp (C++20) + Vision Barcodes + Automatic Label-Lock OCR
            let pipeline = BarcodeFramePipeline(
                onBarcodeDetected: { [weak self] result in
                    Task { @MainActor [weak self] in
                        self?.deliverScanResult(result)
                    }
                },
                onStatusHint: { [weak self] message, isError in
                    Task { @MainActor [weak self] in
                        self?.onStatusHint?(message, isError)
                    }
                },
                onManualOCRFinished: { [weak self] result, errorMsg in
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
            framePipeline = pipeline

            let videoOutput = AVCaptureVideoDataOutput()
            videoOutput.alwaysDiscardsLateVideoFrames = true
            // Native hardware YUV 4:2:0 full-range -> zero-copy direct luminance input to ZXingCpp & Vision
            videoOutput.videoSettings = [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange
            ]
            if session.canAddOutput(videoOutput) {
                session.addOutput(videoOutput)
                videoOutput.setSampleBufferDelegate(pipeline, queue: pipeline.queue)
            }

            let resolutionBadge: String
            if session.canSetSessionPreset(.hd4K3840x2160) {
                session.sessionPreset = .hd4K3840x2160
                resolutionBadge = supportsMacro ? "4K • ZXing + Makro" : "4K • ZXing"
            } else if session.canSetSessionPreset(.hd1920x1080) {
                session.sessionPreset = .hd1920x1080
                resolutionBadge = supportsMacro ? "HD • ZXing + Makro" : "HD • ZXing"
            } else if session.canSetSessionPreset(.high) {
                session.sessionPreset = .high
                resolutionBadge = supportsMacro ? "ZXing + Makro" : "ZXing"
            } else {
                resolutionBadge = "ZXing"
            }

            session.commitConfiguration()

            maxAllowedZoomFactor = min(device.activeFormat.videoMaxZoomFactor, wideBaseFactor * 5.0)

            do {
                try device.lockForConfiguration()
                if device.isFocusModeSupported(.continuousAutoFocus) {
                    device.focusMode = .continuousAutoFocus
                }
                if device.isSmoothAutoFocusSupported {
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
        framePipeline?.stop()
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

        let cleaned = BarcodeFramePipeline.sanitizePayload(raw)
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
