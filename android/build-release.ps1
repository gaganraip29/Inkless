# Builds everything for the Play Store in one go:
#   powershell -ExecutionPolicy Bypass -File android\build-release.ps1
# Output:
#   android\app\build\outputs\bundle\release\app-release.aab   <- upload this to Play Console
#   android\app\build\outputs\apk\release\app-release.apk      <- install directly on a phone to try it
# Needs: Node 20+, JDK 21, Android SDK (all already on the build PC). Signed only if keystore.properties exists.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$nvm20 = "$env:APPDATA\nvm\v20.17.0"
if (Test-Path $nvm20) { $env:PATH = "$nvm20;$env:PATH" }
$major = [int]((node -v).TrimStart("v").Split(".")[0])
if ($major -lt 20) { throw "Node 20 or newer is required (found $(node -v))." }
if (-not $env:JAVA_HOME -and (Test-Path "C:\Program Files\Java\jdk-21")) { $env:JAVA_HOME = "C:\Program Files\Java\jdk-21" }
if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }

function Run($cmd) { [Environment]::CurrentDirectory = (Get-Location).Path; cmd /c $cmd; if ($LASTEXITCODE -ne 0) { throw "FAILED: $cmd" } }

if (-not (Test-Path (Join-Path $root "node_modules"))) { Write-Host "> Install packages" -ForegroundColor Cyan; Run "npm ci --no-audit --no-fund" }
Write-Host "> Tests" -ForegroundColor Cyan;            Run "npx vitest run"
Write-Host "> Web build" -ForegroundColor Cyan;        Run "npm run build"
Write-Host "> Copy into Android" -ForegroundColor Cyan; Run "npx cap sync android"
Set-Location (Join-Path $root "android")
Write-Host "> Android bundle + APK" -ForegroundColor Cyan; Run ".\gradlew.bat :app:bundleRelease :app:assembleRelease"

$signed = Test-Path (Join-Path $root "android\keystore.properties")
Write-Host ""
Write-Host "AAB: android\app\build\outputs\bundle\release\app-release.aab" -ForegroundColor Green
Write-Host "APK: android\app\build\outputs\apk\release\app-release$(if (-not $signed) { '-unsigned' }).apk" -ForegroundColor Green
if (-not $signed) { Write-Host "Not signed yet: run android\make-upload-key.ps1 once, then build again." -ForegroundColor Yellow }
