# Creates YOUR Play Store upload key (once) and android\keystore.properties, which the release build reads.
#   powershell -ExecutionPolicy Bypass -File android\make-upload-key.ps1
# Keep the .jks file and the password safe and private (e.g. a password manager + a backup drive).
# With Play App Signing, Google holds the app signing key; if this upload key is ever lost, Play support can reset it.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$jks = Join-Path $PSScriptRoot "merahisaab-upload.jks"
if (Test-Path $jks) { throw "merahisaab-upload.jks already exists. Delete it only if you are sure it was never used for an upload." }

$keytool = "C:\Program Files\Java\jdk-21\bin\keytool.exe"
if (-not (Test-Path $keytool)) { $keytool = "keytool" }

$secure = Read-Host "Choose a password for the upload key (at least 8 characters)" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if ($plain.Length -lt 8) { throw "The password must be at least 8 characters." }
$name = Read-Host "Your name or team name (shown inside the certificate, e.g. Team Inkless)"

& $keytool -genkeypair -v -keystore $jks -alias upload -keyalg RSA -keysize 2048 -validity 10000 `
  -storepass $plain -keypass $plain -dname "CN=$name, O=$name, C=IN"
if ($LASTEXITCODE -ne 0) { throw "keytool failed" }

@"
storeFile=../merahisaab-upload.jks
storePassword=$plain
keyAlias=upload
keyPassword=$plain
"@ | Set-Content -Encoding ascii (Join-Path $PSScriptRoot "keystore.properties")

Write-Host ""
Write-Host "Done. Created android\merahisaab-upload.jks and android\keystore.properties (both ignored by git)." -ForegroundColor Green
Write-Host "Back them up somewhere safe. Next: powershell -ExecutionPolicy Bypass -File android\build-release.ps1"
