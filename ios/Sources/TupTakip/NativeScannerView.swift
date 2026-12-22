@preconcurrency import AVFoundation
import SwiftUI
import UIKit

struct NativeScannerView: View {
    @State var framePreset: ScannerFramePreset
    let onScan: (OpticalScanResult) -> Void
    let onCancel: () -> Void

    @State private var torchOn = false
    @State private var torchAvailable = false
    @State private var permissionDenied = false
    @State private var errorMessage: String?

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
            HStack {
                Button(action: onCancel) {
                    Label("Kapat", systemImage: "xmark")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .background(.ultraThinMaterial, in: Capsule())
                }

                Spacer()

                if torchAvailable {
                    Button {
                        torchOn.toggle()
                    } label: {
                        Label(
                            torchOn ? "Flaş Açık" : "El Feneri",
                            systemImage: torchOn ? "flashlight.on.fill" : "flashlight.off.fill"
                        )
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(torchOn ? Color.black : Color.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .background(
                            torchOn ? AnyShapeStyle(Color.yellow) : AnyShapeStyle(.ultraThinMaterial),
                            in: Capsule()
                        )
                    }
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
            .padding(.top, 14)

            Spacer()

            ZStack {
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .strokeBorder(Color(red: 0.22, green: 0.74, blue: 0.97), lineWidth: 3.5)
                    .frame(
                        width: framePreset == .barcode ? 310 : 240,
                        height: framePreset == .barcode ? 140 : 240
                    )
                    .shadow(color: Color(red: 0.01, green: 0.52, blue: 0.78).opacity(0.6), radius: 12)
            }
            .animation(.spring(response: 0.28, dampingFraction: 0.8), value: framePreset)

            Spacer()

            VStack(spacing: 6) {
                Text("Tüp etiketini çerçevenin içine tutun")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.white)
                Text("QR • Data Matrix • Code 128 • Code 39 • EAN-13")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.white.opacity(0.75))
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 12)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .padding(.bottom, 28)
        }
    }

    private var cameraDeniedView: some View {
        VStack(spacing: 16) {
            Image(systemName: "camera.fill")
                .font(.system(size: 42))
                .foregroundStyle(Color(red: 0.22, green: 0.74, blue: 0.97))

            Text("Kamera İzni Gerekli")
                .font(.title3.weight(.bold))
                .foregroundStyle(.white)

            Text("Tüp üzerindeki QR veya barkod etiketlerini tarayabilmek için Ayarlar'dan TüpTakip kamera iznini açın.")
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
                .tint(Color(red: 0.01, green: 0.52, blue: 0.78))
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
                .tint(Color(red: 0.01, green: 0.52, blue: 0.78))
        }
    }
}

private struct CameraPreviewRepresentable: UIViewControllerRepresentable {
    @Binding var torchOn: Bool
    @Binding var torchAvailable: Bool
    @Binding var permissionDenied: Bool
    @Binding var errorMessage: String?
    let onScan: (OpticalScanResult) -> Void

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
        return controller
    }

    func updateUIViewController(_ uiViewController: ScannerViewController, context: Context) {
        uiViewController.setTorch(enabled: torchOn)
    }
}

@MainActor
private final class ScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var onScan: ((OpticalScanResult) -> Void)?
    var onTorchAvailability: ((Bool) -> Void)?
    var onPermissionDenied: (() -> Void)?
    var onError: ((String) -> Void)?

    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "com.tuptakip.scanner.session")
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var videoDevice: AVCaptureDevice?
    private var hasHandledResult = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        checkPermissionAndConfigure()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        setTorch(enabled: false)
        let captureSession = session
        sessionQueue.async {
            if captureSession.isRunning {
                captureSession.stopRunning()
            }
        }
    }

    func setTorch(enabled: Bool) {
        guard let device = videoDevice, device.hasTorch else { return }
        do {
            try device.lockForConfiguration()
            device.torchMode = enabled ? .on : .off
            device.unlockForConfiguration()
        } catch {
            // Ignore hardware torch lock errors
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

    private func configureSession() {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
                ?? AVCaptureDevice.default(for: .video) else {
            onError?("Bu cihazda arka kamera bulunamadı.")
            return
        }

        videoDevice = device
        onTorchAvailability?(device.hasTorch)

        do {
            try device.lockForConfiguration()
            if device.isFocusModeSupported(.continuousAutoFocus) {
                device.focusMode = .continuousAutoFocus
            }
            if device.isAutoFocusRangeRestrictionSupported {
                device.autoFocusRangeRestriction = .near
            }
            if device.isExposureModeSupported(.continuousAutoExposure) {
                device.exposureMode = .continuousAutoExposure
            }
            device.unlockForConfiguration()
        } catch {
            // Non-fatal autofocus setup error
        }

        do {
            let input = try AVCaptureDeviceInput(device: device)
            session.beginConfiguration()
            if session.canSetSessionPreset(.high) {
                session.sessionPreset = .high
            }
            guard session.canAddInput(input) else {
                session.commitConfiguration()
                onError?("Kamera girişi eklenemedi.")
                return
            }
            session.addInput(input)

            let metadataOutput = AVCaptureMetadataOutput()
            guard session.canAddOutput(metadataOutput) else {
                session.commitConfiguration()
                onError?("Optik okuyucu çıkışı eklenemedi.")
                return
            }
            session.addOutput(metadataOutput)
            metadataOutput.setMetadataObjectsDelegate(self, queue: .main)

            let desiredTypes: [AVMetadataObject.ObjectType] = [
                .qr,
                .dataMatrix,
                .code128,
                .code39,
                .ean13
            ]
            metadataOutput.metadataObjectTypes = desiredTypes.filter {
                metadataOutput.availableMetadataObjectTypes.contains($0)
            }
            session.commitConfiguration()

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

    nonisolated func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection
    ) {
        guard let readable = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let value = readable.stringValue,
              !value.isEmpty else {
            return
        }

        let formatLabel = Self.mapFormatLabel(readable.type)
        let result = OpticalScanResult(rawValue: value, formatLabel: formatLabel)

        Task { @MainActor [weak self] in
            guard let self, !self.hasHandledResult else { return }
            self.hasHandledResult = true
            self.setTorch(enabled: false)

            let feedback = UINotificationFeedbackGenerator()
            feedback.notificationOccurred(.success)

            let captureSession = self.session
            self.sessionQueue.async {
                if captureSession.isRunning {
                    captureSession.stopRunning()
                }
            }

            self.onScan?(result)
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
