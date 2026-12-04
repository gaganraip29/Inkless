# One-command verification for Mera Hisaab on Windows PowerShell.
#   powershell -ExecutionPolicy Bypass -File scripts/verify.ps1
# Needs no API keys. Docker checks run only if `docker` is on PATH.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
function Step($m) { Write-Host "`n> $m" -ForegroundColor Cyan }
function Ok($m) { Write-Host "  OK  $m" -ForegroundColor Green }
function Run($cmd) { [Environment]::CurrentDirectory = (Get-Location).Path; cmd /c $cmd; if ($LASTEXITCODE -ne 0) { throw "FAILED: $cmd" } }

$major = [int]((node -v).TrimStart("v").Split(".")[0])
if ($major -lt 20) { throw "Node 20 or newer is required (found $(node -v)). Use Docker, or install Node 20 (see .nvmrc)." }

Step "1/5 Install"
if (Test-Path node_modules) { Ok "node_modules present (delete it to force a clean install)" } else { Run "npm ci --no-audit --no-fund --loglevel=error"; Ok "dependencies installed" }
Step "2/5 Type-check";     Run "npx tsc --noEmit"; Ok "TypeScript clean"
Step "3/5 Unit tests";     Run "npx vitest run"; Ok "all tests pass"
Step "4/5 Build";          Run "npm run build"; if (!(Test-Path dist/index.html)) { throw "dist missing" }; Ok "dist/ built"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Step "5/5 Docker: skipped (docker not on PATH)"; exit 0 }
Step "5/5 Docker"
Run "docker build -q -t mera-hisaab ."
cmd /c "docker rm -f mh-verify >NUL 2>&1"
Run "docker run -d --name mh-verify -p 18089:8080 mera-hisaab"
try {
  $ready = $false
  for ($i = 0; $i -lt 50 -and -not $ready; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing http://localhost:18089/healthz; $ready = $r.StatusCode -eq 200 } catch { Start-Sleep -Milliseconds 100 } }
  if (-not $ready) { throw "container not ready" }; Ok "/healthz ok"
  $page = Invoke-WebRequest -UseBasicParsing http://localhost:18089/
  if ($page.Content -notmatch 'id="root"') { throw "app not served" }; Ok "/ serves the app"
  (Invoke-WebRequest -UseBasicParsing http://localhost:18089/house/h-sharma) | Out-Null; Ok "deep links work"
  # Content types matter: a module script served as application/octet-stream leaves the page blank.
  function Need($path, $want) {
    $r = Invoke-WebRequest -UseBasicParsing "http://localhost:18089/$path"
    if ($r.Headers["Content-Type"] -notmatch $want) { throw "$path -> $($r.Headers['Content-Type']) (want $want)" }
    Ok "/$path -> $want"
  }
  Need "" "text/html"
  Need "manifest.webmanifest" "application/manifest\+json"
  Need "sw.js" "javascript"
  $js = [regex]::Match($page.Content, 'assets/index-[^"]*\.js').Value
  $css = [regex]::Match($page.Content, 'assets/index-[^"]*\.css').Value
  Need $js "javascript"
  Need $css "text/css"
  if ((Invoke-WebRequest -UseBasicParsing http://localhost:18089/sw.js).Content -notmatch [regex]::Escape($js)) { throw "sw.js does not precache $js" }; Ok "service worker precaches $js"
} finally { cmd /c "docker rm -f mh-verify >NUL 2>&1" }
Write-Host "`nALL CHECKS PASSED" -ForegroundColor Green
