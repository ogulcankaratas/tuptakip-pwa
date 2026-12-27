# TüpTakip iOS Uygulaması (`xtool` — macOS Donanımı Olmadan iOS Derleme)

Bu klasör, TüpTakip platformunu Xcode / macOS donanımı olmadan **Windows (WSL2)**, **Linux** veya **macOS** üzerinden gerçek bir iOS uygulamasına dönüştürüp iPhone'a yüklemek için [`xtool-org/xtool`](https://github.com/xtool-org/xtool) ve Swift Package Manager (`Package.swift`) ile yapılandırılmıştır.

## Proje Yapısı

```text
ios/
├── Package.swift                      # SwiftPM manifesti (Swift 6, iOS 16+)
├── xtool.yml                          # xtool paketleme ve bundleID ayarları
├── .bsp/xtool.json                    # BSP 2.2.0 (`xtool dev build-server`) IDE desteği
├── metadata/
│   └── app-store-metadata.json        # App Store Connect & TestFlight metadata tek kaynağı
├── Resources/
│   ├── AppIcon.png                    # 1024×1024 uygulama ikonu (alpha'sız RGB)
│   └── Assets.xcassets/               # AppIcon + LaunchBackground renk seti
├── Support/
│   └── Info.plist                     # Kamera izni, Türkçe ad, Export Compliance, tuptakip:// URL şeması
├── scripts/
│   ├── sync-asc-metadata.py           # App Store Connect metadata senkronizasyon & TestFlight betiği
│   ├── setup-wsl.sh                   # WSL2 / Ubuntu için xtool + usbmuxd kurulum betiği
│   ├── attach-iphone-wsl.ps1          # Windows -> WSL2 usbipd iPhone USB aktarım betiği
│   └── deploy-ios.sh                  # SDK/USB ön kontrolü + `xtool dev` yükleme betiği
└── Sources/TupTakip/
    ├── PrivacyInfo.xcprivacy          # Apple Gizlilik Manifesti (UserDefaults CA92.1)
    ├── TupTakipApp.swift              # @main uygulama girişi ve deep link yönlendirmesi
    ├── ContentView.swift              # Ana SwiftUI görünümü, açılış ekranı, çevrimdışı kurtarma
    ├── AppConfig.swift                # Varsayılan Cloudflare üretim URL'si ve ayar saklama
    ├── TupTakipWebView.swift          # WKWebView, kamera izni, AirPrint, CSV paylaşımı, pull-to-refresh
    ├── WebBridge.swift                # Web ↔ iOS iki yönlü JavaScript köprüsü
    ├── NativeScannerView.swift        # AVFoundation yerel QR / Data Matrix / Barkod + Flaş tarayıcı
    └── SettingsSheetView.swift        # Sunucu adresi (Üretim / Yerel LAN) ve önbellek ayarları
```

---

## 1. Gereksinimler (Host Requirements)

- **Fiziksel iPhone** (USB kablosu ile)
- **Windows 10/11 + WSL2 (Ubuntu)** veya yerel **Linux** (macOS'ta doğrudan çalışır)
- **Swift 6+** toolchain ([swift.org/install/linux](https://www.swift.org/install/linux))
- **Official `Xcode.xip` arşivi** (Apple Developer Downloads'tan indirilir; Darwin / iOS SDK çıkarmak için)
- **Apple Developer Hesabı** (Ücretli Apple Developer Program veya ücretsiz Apple ID)

---

## 2. Kurulum (Windows WSL2 / Linux)

### A. Windows'ta WSL2 ve `usbipd` Kurulumu
Yönetici PowerShell'de:
```powershell
wsl --install -d Ubuntu
winget install --exact dorssel.usbipd-win
```

### B. WSL2 / Ubuntu İçinde `xtool` ve Bağımlılıkları Kurma
Önce Ubuntu (WSL2) içinde Swift 6+ kurun (`swift --version` ile doğrulayın), ardından kurulum betiğini çalıştırın:
```bash
cd "/mnt/c/Users/ASUS/Desktop/qr project"
chmod +x ios/scripts/setup-wsl.sh ios/scripts/deploy-ios.sh
./ios/scripts/setup-wsl.sh
```
Bu betik `usbmuxd`, `libimobiledevice-utils`, `libfuse2` paketlerini ve en güncel `xtool` Linux AppImage ikilisini `/usr/local/bin/xtool` yoluna kurar (WSL2'de FUSE yoksa otomatik `--appimage-extract` yöntemini kullanır).

---

## 3. Tek Seferlik `xtool setup` (Apple Auth + Darwin SDK)

WSL2 / Linux terminalinde:
```bash
xtool setup
```

Kurulumda 2 adım tamamlanır:

1. **App Store Connect / Apple Kimlik Doğrulaması (`xtool auth`):**
   - **Mode 0 — API Key (Ücretli Apple Developer Program için önerilen):**
     App Store Connect → **Users and Access → Integrations → Keys** bölümünden **App Manager** rolüne sahip bir **Team Key** (`.p8`) oluşturup Key ID, Issuer ID ve `.p8` yolunu girin.
   - **Mode 1 — Apple ID Şifresi (Ücretsiz hesaplar):**
     Standart Apple ID ile oturum açar (`xtool`, çakışmaları önlemek için bundle ID'ye otomatik ön ek ekler).
2. **`Xcode.xip` Çıkarma ve Darwin SDK Kaydı:**
   İndirdiğiniz `Xcode.xip` arşivinin yolunu (örn. `~/Downloads/Xcode.xip`) verin. `xtool` iOS SDK başlık ve kütüphanelerini çıkarıp Swift SDK olarak kaydeder. Kurulumu doğrulayın:
   ```bash
   swift sdk list
   ```

---

## 4. WSL2 USB Aktarımı ve Fiziksel iPhone'a Yükleme

1. iPhone'u USB kablosuyla bilgisayara bağlayın, ekran kilidini açın ve **"Bu Bilgisayara Güven"** seçeneğini onaylayın.
2. Windows PowerShell'de (Yönetici) iPhone'u WSL2'ye aktarın:
   ```powershell
   npm run ios:attach-usb
   # veya doğrudan:
   .\ios\scripts\attach-iphone-wsl.ps1
   ```
   *(İşiniz bitince USB'yi Windows'a geri almak için: `npm run ios:detach-usb`)*
3. WSL2 terminalinde derleyip iPhone'a yükleyin:
   ```bash
   cd "/mnt/c/Users/ASUS/Desktop/qr project/ios"
   ./scripts/deploy-ios.sh
   ```
   *(macOS üzerinde Simulator testi için: `cd ios && xtool dev --simulator`)*

---

## 5. İlk Kurulumda iPhone Üzerinde Gereken 2 Ayar

Uygulama iPhone'a ilk kez yüklendiğinde açılabilmesi için:

1. **Geliştirici Profiline Güven:**
   iPhone'da **Ayarlar → Genel → VPN ve Aygıt Yönetimi** bölümüne girin, geliştirici profilinize dokunun ve **Güven (Trust)** deyin.
2. **Geliştirici Modunu Aç (iOS 16+):**
   iPhone'da **Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu (Developer Mode)** seçeneğini açın, iPhone'u yeniden başlatıp onaylayın.

---

## 6. Editör / IDE Desteği (BSP — VS Code & Neovim)

[`ios/.bsp/xtool.json`](./.bsp/xtool.json) dosyası **Build Server Protocol (BSP 2.2.0)** üzerinden `xtool dev build-server` komutunu yapılandırır. Böylece Xcode olmadan tam Swift / SwiftUI / UIKit otomatik tamamlama ve hata denetimi alınır:

- **Visual Studio Code:** Depodaki [`.vscode/extensions.json`](../.vscode/extensions.json) ve [`.vscode/settings.json`](../.vscode/settings.json) dosyaları `swiftlang.swift-vscode` eklentisi ve `sourcekit-lsp` için önceden ayarlanmıştır. Windows'ta projeyi **WSL: Reopen Folder in WSL** ile açmanız yeterlidir.
- **Neovim (`nvim-lspconfig`):**
  ```lua
  require('lspconfig').sourcekit.setup({
    root_dir = require('lspconfig.util').root_pattern('xtool.yml', 'Package.swift'),
  })
  ```

---

## 7. CI/CD Pipeline (GitHub Actions)

[`.github/workflows/ios-xtool-ci.yml`](../.github/workflows/ios-xtool-ci.yml) iş akışı:
- Her `push` / `pull_request` üzerinde `ubuntu-latest` ile hem Web (`typecheck` + `build`) hem de `ios/` manifest (`xtool.yml`, `Info.plist`, `.bsp/xtool.json`, `1024×1024 AppIcon.png`) doğrulamasını çalıştırır.
- GitHub Repository Secrets içine `XCODE_XIP_URL` tanımlayıp **Actions → TüpTakip Web & xtool iOS CI → Run workflow (`build_ios_app: true`)** seçeneğini çalıştırdığınızda, macOS runner kullanmadan doğrudan Linux üzerinde `xtool sdk install --slim` + `xtool dev build` ile `.app` paketini derler ve artifact olarak yükler.

## Yerel iOS Özellikleri

- **Varsayılan Canlı Backend:** `https://app.tuptakip.app` (üst çubuktaki ayarlar simgesinden yerel geliştirme adresine değiştirilebilir).
- **Native `AVFoundation` Tarayıcı:** QR, Data Matrix, Code 128, Code 39, EAN-13 + el feneri + dokunsal titreşim (haptic).
- **AirPrint & CSV Paylaşım:** `window.print()` → AirPrint; CSV dışa aktarma → yerel iOS Paylaşım Ekranı.
- **Deep Link Desteği:** `tuptakip://t/TR-O2-1042`, `tuptakip://scan`, `tuptakip://admin`.
