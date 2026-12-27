import SwiftUI

struct SettingsSheetView: View {
    @ObservedObject var config: AppConfig
    @ObservedObject var webController: WebViewController
    let onOpenScanner: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var urlDraft: String = ""
    @State private var validationError: String?
    @State private var cacheCleared = false

    private var appVersionText: String {
        let shortVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.0.0"
        let buildNumber = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "\(shortVersion) (\(buildNumber))"
    }

    private var bundleIdentifierText: String {
        Bundle.main.bundleIdentifier ?? "app.tuptakip.ios"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Sunucu Bağlantısı") {
                    TextField("https://app.tuptakip.app", text: $urlDraft)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(.system(.footnote, design: .monospaced))

                    if let validationError {
                        Text(validationError)
                            .font(.caption)
                            .foregroundStyle(.red)
                    }

                    Button("Sunucu Adresini Kaydet ve Yükle") {
                        if config.updateServerURL(urlDraft) {
                            validationError = nil
                            webController.load(url: config.serverURL)
                            dismiss()
                        } else {
                            validationError = "Geçerli bir http:// veya https:// adresi girin."
                        }
                    }

                    if !config.isProduction {
                        Button("Cloudflare Üretim Sunucusuna Dön") {
                            config.resetToProduction()
                            urlDraft = config.serverURLString
                            validationError = nil
                            webController.load(url: config.serverURL)
                            dismiss()
                        }
                    }
                }

                Section("Hızlı İşlemler") {
                    Button {
                        dismiss()
                        onOpenScanner()
                    } label: {
                        Label("Native QR / Barkod Tarayıcıyı Aç", systemImage: "qrcode.viewfinder")
                    }

                    Button {
                        webController.reload()
                        dismiss()
                    } label: {
                        Label("Sayfayı Yenile", systemImage: "arrow.clockwise")
                    }

                    Button(role: .destructive) {
                        webController.clearWebsiteData {
                            cacheCleared = true
                            webController.load(url: config.serverURL)
                        }
                    } label: {
                        Label(
                            cacheCleared ? "Önbellek Temizlendi" : "Web Önbelleğini Temizle",
                            systemImage: "trash"
                        )
                    }
                }

                Section("Uygulama Bilgisi") {
                    LabeledContent("Uygulama", value: "TüpTakip iOS")
                    LabeledContent("Sürüm", value: appVersionText)
                    LabeledContent("Paket Kimliği", value: bundleIdentifierText)
                    LabeledContent("Aktif Sunucu", value: config.serverURL.host ?? config.serverURLString)
                    Link("Gizlilik Politikası", destination: URL(string: "https://tuptakip.app/privacy")!)
                    Link("Teknik Destek", destination: URL(string: "https://tuptakip.app/support")!)
                }
            }
            .navigationTitle("iOS Ayarları")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Bitti") {
                        dismiss()
                    }
                    .fontWeight(.semibold)
                }
            }
            .onAppear {
                urlDraft = config.serverURLString
            }
        }
    }
}
