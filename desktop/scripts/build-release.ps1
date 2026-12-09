# Build signed Windows release + generate latest.json for GitHub Releases auto-update
# Usage: .\scripts\build-release.ps1 -Notes "ปรับปรุงความเร็วและเพิ่มฟีเจอร์ใหม่"
param(
  [string]$Notes = "อัปเดตเวอร์ชันใหม่และปรับปรุงประสิทธิภาพ",
  [string]$Repo = "tys0n-tech/Sun-City-Developer-Feedback"
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktopDir = Split-Path -Parent $scriptDir
Set-Location $desktopDir

$keyPath = Join-Path $env:USERPROFILE ".tauri\suncity.key"
if (-not (Test-Path $keyPath)) {
  throw "Signing private key not found at $keyPath"
}

$mingwBin = (Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter "dlltool.exe" -ErrorAction SilentlyContinue | Select-Object -First 1).DirectoryName
$env:PATH = "$env:USERPROFILE\.cargo\bin;$mingwBin;$env:LOCALAPPDATA\Microsoft\WinGet\Links;$env:PATH"
$env:TAURI_SIGNING_PRIVATE_KEY = $keyPath

Write-Host "Building signed Tauri v2 release..." -ForegroundColor Cyan
pnpm tauri build --bundles nsis

$conf = Get-Content "src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json
$version = $conf.version
$nsisDir = Join-Path $desktopDir "src-tauri\target\release\bundle\nsis"
$setupExe = Get-ChildItem $nsisDir -Filter "*-setup.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$sigFile = "$($setupExe.FullName).sig"

if (-not (Test-Path $sigFile)) {
  throw "Signature file not found: $sigFile"
}

$signature = (Get-Content $sigFile -Raw).Trim()
$releaseDir = Join-Path $desktopDir "release-upload"
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null

# Use clean URL-safe filename for GitHub Release download
$safeExeName = "SunCity-Developer-Feedback_${version}_x64-setup.exe"
Copy-Item $setupExe.FullName (Join-Path $releaseDir $safeExeName) -Force
Copy-Item $sigFile (Join-Path $releaseDir "$safeExeName.sig") -Force
Copy-Item "src-tauri\target\release\suncity-developer-feedback.exe" (Join-Path $desktopDir "SunCity-Developer-Feedback.exe") -Force

$downloadUrl = "https://github.com/$Repo/releases/download/v$version/$safeExeName"
$latestJson = @{
  version   = $version
  notes     = $Notes
  pub_date  = [DateTimeOffset]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", [System.Globalization.CultureInfo]::InvariantCulture)
  platforms = @{
    "windows-x86_64" = @{
      signature = $signature
      url       = $downloadUrl
    }
  }
} | ConvertTo-Json -Depth 5

$latestJsonPath = Join-Path $releaseDir "latest.json"
[System.IO.File]::WriteAllText($latestJsonPath, $latestJson, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ""
Write-Host "Release v$version ready in: $releaseDir" -ForegroundColor Green
Write-Host "Upload these 2 files to GitHub Release tag 'v$version':" -ForegroundColor Yellow
Write-Host "  1. $safeExeName"
Write-Host "  2. latest.json"
