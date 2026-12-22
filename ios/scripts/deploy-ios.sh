#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IOS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$IOS_DIR"

echo "============================================================"
echo "  TüpTakip iOS — xtool Derleme ve Cihaza Yükleme"
echo "============================================================"

if ! command -v xtool >/dev/null 2>&1; then
  echo "HATA: xtool bulunamadı. Önce ./scripts/setup-wsl.sh çalıştırın." >&2
  exit 1
fi

if ! command -v swift >/dev/null 2>&1; then
  echo "HATA: swift bulunamadı. Swift 6+ toolchain kurulu olmalıdır." >&2
  exit 1
fi

if ! swift sdk list 2>/dev/null | grep -qiE "darwin|ios"; then
  echo "Uyarı: Darwin / iOS Swift SDK bulunamadı."
  echo "Önce 'xtool setup' çalıştırıp Xcode.xip arşivinden Darwin SDK'yı kurun."
  exit 1
fi

# Linux / WSL ortamında usbmuxd servisini ve bağlı iPhone'u kontrol et
if [[ "$(uname -s)" == "Linux" ]]; then
  if ! pgrep -x usbmuxd >/dev/null 2>&1; then
    echo "usbmuxd başlatılıyor..."
    sudo usbmuxd -u -U usbmux >/dev/null 2>&1 || sudo usbmuxd >/dev/null 2>&1 || true
    sleep 1
  fi

  if command -v idevice_id >/dev/null 2>&1; then
    DEVICES="$(idevice_id -l || true)"
    if [[ -z "$DEVICES" ]]; then
      echo "HATA: WSL2 / Linux içinde bağlı iPhone görünmüyor." >&2
      echo "Windows PowerShell'de şu komutu çalıştırıp tekrar deneyin:" >&2
      echo "  .\\ios\\scripts\\attach-iphone-wsl.ps1" >&2
      exit 1
    fi
    echo "Algılanan iOS cihaz(lar):"
    echo "$DEVICES"
  fi
fi

echo ""
echo "xtool dev başlatılıyor..."
xtool dev "$@"

cat <<'EOF'

============================================================
İlk kurulumda iPhone üzerinde gereken 2 ayar:
  1. Geliştirici Profiline Güven:
     Ayarlar > Genel > VPN ve Aygıt Yönetimi > Geliştirici Profili > Güven
  2. Geliştirici Modunu Aç (iOS 16+):
     Ayarlar > Gizlilik ve Güvenlik > Geliştirici Modu > Aç (yeniden başlat)
============================================================
EOF
