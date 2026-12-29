# Generate sertifikat TLS lokal (mkcert) untuk dev & Docker.
# Dipanggil otomatis oleh `npm run dev`; bisa juga dijalankan manual:
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\gencert.ps1 [-Ip 10.x.x.x]
param(
    [string]$Ip = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$certDir = Join-Path $root "certs"
$keyFile = Join-Path $certDir "key.pem"
$certFile = Join-Path $certDir "cert.pem"

function Find-Mkcert {
    $cmd = Get-Command mkcert -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $winget = Get-ChildItem -Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter mkcert.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($winget) { return $winget.FullName }
    return $null
}

$mkcert = Find-Mkcert
if (-not $mkcert) {
    if (Test-Path $certFile) {
        Write-Warning "mkcert tidak ditemukan; memakai sertifikat yang sudah ada di certs\."
        exit 0
    }
    Write-Error "mkcert tidak ditemukan. Install dulu: winget install FiloSottile.mkcert"
    exit 1
}

if (-not $Ip) {
    # Utamakan interface dengan default route (jaringan LAN aktif),
    # agar adapter virtual (Hyper-V/VirtualBox) tidak ikut terpilih.
    $ifIndex = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
        Sort-Object RouteMetric |
        Select-Object -First 1 -ExpandProperty ifIndex
    if ($ifIndex) {
        $Ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $ifIndex -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } |
            Select-Object -First 1 -ExpandProperty IPAddress
    }
    if (-not $Ip) {
        $Ip = Get-NetAdapter -ErrorAction SilentlyContinue |
            Where-Object Status -eq "Up" |
            ForEach-Object {
                Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $_.InterfaceIndex -ErrorAction SilentlyContinue
            } |
            Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } |
            Select-Object -First 1 -ExpandProperty IPAddress
    }
}

$hosts = @("localhost", "127.0.0.1", "::1")
if ($Ip) {
    $hosts = @($Ip) + $hosts
    Write-Host "IP LAN terdeteksi: $Ip"
} else {
    Write-Warning "Tidak ada IP LAN aktif; sertifikat hanya mencakup localhost."
}

New-Item -ItemType Directory -Force -Path $certDir | Out-Null
& $mkcert -key-file $keyFile -cert-file $certFile @hosts | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Error "mkcert gagal generate sertifikat."; exit 1 }
Write-Host "Sertifikat diperbarui: $certFile"

if ($Ip) {
    $config = Get-Content (Join-Path $root "next.config.ts") -Raw
    if ($config -notmatch [regex]::Escape($Ip)) {
        Write-Warning "IP $Ip belum ada di allowedDevOrigins (next.config.ts). Tambahkan dulu, lalu restart dev server."
    }
}
