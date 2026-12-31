import SwiftUI

struct ContentView: View {
    @ObservedObject var config: AppConfig
    @Binding var pendingDeepLinkPath: String?

    @StateObject private var webController = WebViewController()
    @State private var showScanner = false
    @State private var scannerPreset: ScannerFramePreset = .square
    @State private var showSettings = false

    private let appBackground = Color(red: 0.051, green: 0.055, blue: 0.071)
    private let brandCobalt = Color(red: 0.102, green: 0.231, blue: 0.961)
    private let brandDeepCobalt = Color(red: 0.078, green: 0.184, blue: 0.820)

    var body: some View {
        ZStack {
            appBackground.ignoresSafeArea()

            TupTakipWebView(
                url: config.serverURL,
                allowedHost: config.serverURL.host,
                controller: webController,
                onBridgeAction: handleBridgeAction
            )
            .ignoresSafeArea(.container, edges: .bottom)

            if !webController.hasCompletedInitialLoad && webController.loadErrorMessage == nil {
                splashOverlay
            }

            if let errorMessage = webController.loadErrorMessage {
                offlineOverlay(message: errorMessage)
            }
        }
        .fullScreenCover(isPresented: $showScanner) {
            NativeScannerView(
                framePreset: scannerPreset,
                onScan: { result in
                    showScanner = false
                    webController.deliverScanResult(result)
                },
                onCancel: {
                    showScanner = false
                }
            )
        }
        .sheet(isPresented: $showSettings) {
            SettingsSheetView(
                config: config,
                webController: webController,
                onOpenScanner: {
                    scannerPreset = .square
                    showScanner = true
                }
            )
        }
        .onChange(of: pendingDeepLinkPath) { nextPath in
            guard let nextPath, !nextPath.isEmpty else { return }
            webController.navigateToPath(nextPath, config: config)
            pendingDeepLinkPath = nil
        }
        .onAppear {
            if let initialPath = pendingDeepLinkPath, !initialPath.isEmpty {
                webController.navigateToPath(initialPath, config: config)
                pendingDeepLinkPath = nil
            }
        }
    }

    private var splashOverlay: some View {
        ZStack {
            appBackground.ignoresSafeArea()
            VStack(spacing: 16) {
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(
                        LinearGradient(
                            colors: [brandCobalt, brandDeepCobalt],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        )
                    )
                    .frame(width: 78, height: 78)
                    .overlay {
                        Image(systemName: "gauge.with.dots.needle.67percent")
                            .font(.system(size: 36, weight: .bold))
                            .foregroundStyle(.white)
                    }
                    .shadow(color: brandCobalt.opacity(0.38), radius: 16, y: 6)

                VStack(spacing: 4) {
                    Text("TüpTakip Mobil")
                        .font(.title2.weight(.heavy))
                        .foregroundStyle(.white)
                    Text("Saha Gaz Tüpü & İrsaliye Takibi")
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.white.opacity(0.65))
                }

                ProgressView()
                    .tint(brandCobalt)
                    .padding(.top, 4)
            }
        }
    }

    private func offlineOverlay(message: String) -> some View {
        ZStack {
            appBackground.ignoresSafeArea()
            VStack(spacing: 16) {
                Image(systemName: "wifi.slash")
                    .font(.system(size: 42, weight: .semibold))
                    .foregroundStyle(.orange)

                Text("Sunucuya Bağlanılamadı")
                    .font(.title3.weight(.bold))
                    .foregroundStyle(.white)

                Text(message)
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.7))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 28)

                HStack(spacing: 12) {
                    Button("Tekrar Dene") {
                        webController.load(url: config.serverURL)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(brandCobalt)

                    Button("Sunucu Ayarları") {
                        showSettings = true
                    }
                    .buttonStyle(.bordered)
                    .tint(.white)
                }
            }
            .padding(24)
        }
    }

    private func handleBridgeAction(_ action: BridgeAction) {
        switch action {
        case .openScanner(let preset):
            scannerPreset = preset
            showScanner = true
        case .haptic(let style):
            webController.triggerHaptic(style: style)
        case .printPage:
            webController.printCurrentPage()
        case .shareCsv(let filename, let content):
            webController.shareCsv(filename: filename, content: content)
        case .openSettings:
            showSettings = true
        case .ready:
            webController.hasCompletedInitialLoad = true
        }
    }
}
