#!/usr/bin/env bash
set -euo pipefail

echo "============================================================"
echo "  TüpTakip iOS — xtool WSL2 / Linux Kurulum Yardımcısı"
echo "============================================================"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64)
    XTOOL_ASSET="xtool-x86_64.AppImage"
    ;;
  aarch64|arm64)
    XTOOL_ASSET="xtool-aarch64.AppImage"
    ;;
  *)
    echo "Desteklenmeyen mimari: $ARCH" >&2
    exit 1
    ;;
esac

echo "[1/4] Sistem bağımlılıkları kuruluyor (usbmuxd, libimobiledevice-utils, curl)..."
if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y usbmuxd libimobiledevice-utils curl ca-certificates unzip xz-utils
  # AppImage çalıştırmak için libfuse2t64 (Ubuntu 24.04+) veya libfuse2 (Ubuntu 22.04)
  sudo apt-get install -y libfuse2t64 2>/dev/null || sudo apt-get install -y libfuse2 2>/dev/null || true
else
  echo "Uyarı: apt-get bulunamadı. Lütfen usbmuxd ve libimobiledevice paketlerini dağıtımınıza göre kurun."
fi

echo "[2/4] Swift toolchain kontrol ediliyor..."
if command -v swift >/dev/null 2>&1; then
  swift --version
else
  echo "HATA: Swift kurulu değil."
  echo "Kurulum için https://www.swift.org/install/linux/ adresinden Swift 6+ (swiftly) kurun:"
  echo "  curl -L https://swiftlang.github.io/swiftly/swiftly-install.sh | bash"
  echo "  source ~/.local/share/swiftly/env.sh"
  echo "  swiftly install latest"
  exit 1
fi

echo "[3/4] xtool ($XTOOL_ASSET) indiriliyor ve kuruluyor..."
DOWNLOAD_URL="https://github.com/xtool-org/xtool/releases/latest/download/${XTOOL_ASSET}"
TMP_APPIMAGE="$(mktemp /tmp/xtool-XXXXXX.AppImage)"
curl -fL "$DOWNLOAD_URL" -o "$TMP_APPIMAGE"
chmod +x "$TMP_APPIMAGE"

if "$TMP_APPIMAGE" --version >/dev/null 2>&1; then
  sudo mv "$TMP_APPIMAGE" /usr/local/bin/xtool
  sudo chmod +x /usr/local/bin/xtool
else
  echo "FUSE mevcut değil (WSL2 ortamında yaygın) — AppImage çıkarılarak kuruluyor..."
  EXTRACT_DIR="/opt/xtool-appimage"
  sudo rm -rf "$EXTRACT_DIR"
  WORK_DIR="$(mktemp -d)"
  (
    cd "$WORK_DIR"
    "$TMP_APPIMAGE" --appimage-extract >/dev/null
    sudo mv squashfs-root "$EXTRACT_DIR"
  )
  rm -rf "$WORK_DIR" "$TMP_APPIMAGE"
  sudo ln -sf "$EXTRACT_DIR/AppRun" /usr/local/bin/xtool
fi

echo "Kurulu xtool sürümü:"
xtool --version || xtool --help | head -n 5

echo "[4/4] usbmuxd kontrol ediliyor..."
if ! pgrep -x usbmuxd >/dev/null 2>&1; then
  sudo usbmuxd -u -U usbmux >/dev/null 2>&1 || sudo usbmuxd >/dev/null 2>&1 || true
fi

cat <<'EOF'

============================================================
Kurulum tamamlandı! Şimdi tek seferlik SDK ve Apple oturum
kurulumunu başlatın:

  xtool setup

Kurulum sırasında sorulacak 2 adım:
  1. Apple Developer Oturumu:
     - Mode 0 (API Key — Ücretli Apple Developer önerilir):
       App Store Connect > Users and Access > Integrations > Keys
       bölümünden "App Manager" rolünde bir Team Key (.p8) oluşturun.
     - Mode 1 (Apple ID Şifresi — Ücretsiz hesaplar desteklenir)
  2. Xcode.xip Arşivi:
     Apple Developer Downloads sayfasından indirdiğiniz Xcode.xip
     dosyasının yolunu girin (örn. ~/Downloads/Xcode.xip).
     xtool, Darwin / iOS Swift SDK'yı otomatik çıkarıp kaydeder.

Doğrulama:
  swift sdk list

Ardından iPhone'u USB ile WSL2'ye bağlayıp şu komutla yükleyin:
  ./ios/scripts/deploy-ios.sh
============================================================
EOF
