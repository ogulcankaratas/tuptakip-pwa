<#
.SYNOPSIS
  Fiziksel iPhone'u Windows üzerinden WSL2 ortamına USBIPD ile bağlar.
.EXAMPLE
  .\ios\scripts\attach-iphone-wsl.ps1
  .\ios\scripts\attach-iphone-wsl.ps1 -BusId 1-4
#>
param(
    [string]$BusId = "",
    [switch]$Detach
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command usbipd -ErrorAction SilentlyContinue)) {
    Write-Host "usbipd-win kurulu değil." -ForegroundColor Yellow
    Write-Host "Yönetici PowerShell'de şu komutla kurabilirsiniz:" -ForegroundColor Cyan
    Write-Host "  winget install --exact dorssel.usbipd-win"
    exit 1
}

if (-not (Get-Command wsl -ErrorAction SilentlyContinue)) {
    Write-Host "WSL kurulu değil. Yönetici PowerShell'de şu komutla kurabilirsiniz:" -ForegroundColor Yellow
    Write-Host "  wsl --install -d Ubuntu"
    exit 1
}

Write-Host "`nBağlı USB cihazları:" -ForegroundColor Cyan
$usbList = usbipd list
$usbList | ForEach-Object { Write-Host $_ }

if ([string]::IsNullOrWhiteSpace($BusId)) {
    $appleLine = $usbList | Where-Object { $_ -match "Apple|iPhone|iPad" } | Select-Object -First 1
    if ($appleLine -and ($appleLine -match '^\s*(\d+-\d+)\s+')) {
        $BusId = $Matches[1]
        Write-Host "`nOtomatik bulunan Apple cihazı BUSID: $BusId" -ForegroundColor Green
    } else {
        Write-Host "`nOtomatik olarak iPhone bulunamadı." -ForegroundColor Yellow
        Write-Host "1. iPhone'u USB kablosuyla bilgisayara takın ve kilidini açıp 'Bu Bilgisayara Güven' deyin."
        Write-Host "2. Yukarıdaki listeden iPhone BUSID değerini alıp şu şekilde çalıştırın:"
        Write-Host "   .\ios\scripts\attach-iphone-wsl.ps1 -BusId <BUSID>"
        exit 1
    }
}

if ($Detach) {
    Write-Host "BUSID $BusId WSL bağlantısı kesiliyor..." -ForegroundColor Yellow
    usbipd detach --busid $BusId
    exit 0
}

Write-Host "`n[1/3] BUSID $BusId paylaşılıyor (usbipd bind)..." -ForegroundColor Cyan
usbipd bind --busid $BusId 2>$null

Write-Host "[2/3] BUSID $BusId WSL2'ye bağlanıyor (usbipd attach --wsl)..." -ForegroundColor Cyan
usbipd attach --wsl --busid $BusId

Write-Host "[3/3] WSL2 içinde iPhone bağlantısı doğrulanıyor..." -ForegroundColor Cyan
wsl bash -lc "if ! pgrep -x usbmuxd >/dev/null 2>&1; then sudo usbmuxd -u -U usbmux >/dev/null 2>&1 || true; fi; sleep 1; idevice_id -l || true"

Write-Host "`nHazır! Şimdi WSL2 içinde uygulamayı derleyip iPhone'a yükleyebilirsiniz:" -ForegroundColor Green
Write-Host "  cd `"/mnt/c/Users/ASUS/Desktop/qr project/ios`" && ./scripts/deploy-ios.sh"
