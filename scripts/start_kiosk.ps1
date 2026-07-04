# start_kiosk.ps1 — launched by the "UNSC System Monitor" scheduled task at logon.
# Starts the Python server, waits for /healthz, launches Edge in kiosk mode on the
# Y70 Touch display, then babysits both forever (watchdog restarts on failure).

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $ProjectRoot "logs"
$ServerOut = Join-Path $LogDir "server.log"
$ServerErr = Join-Path $LogDir "server.err.log"
$WatchLog = Join-Path $LogDir "watchdog.log"
$MaxLogBytes = 5MB

if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir | Out-Null }

$config = Get-Content (Join-Path $ProjectRoot "config.json") -Raw | ConvertFrom-Json
$port = $config.server.port
$kiosk = $config.kiosk
$healthUrl = "http://127.0.0.1:$port/healthz"
$pageUrl = "http://127.0.0.1:$port/"

# prefer the project venv if present, else system python
$python = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) { $python = "python.exe" }

# browser: config path first, then common install locations
$browserCandidates = @(
    $kiosk.browser_path,
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
)
$browser = $browserCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$browserExe = if ($browser) { [System.IO.Path]::GetFileNameWithoutExtension($browser) } else { $null }

function Write-Log($msg) {
    if ((Test-Path $WatchLog) -and ((Get-Item $WatchLog).Length -gt $MaxLogBytes)) {
        Move-Item $WatchLog "$WatchLog.1" -Force
    }
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg" | Out-File $WatchLog -Append -Encoding utf8
}

function Start-Server {
    foreach ($f in @($ServerOut, $ServerErr)) {
        if ((Test-Path $f) -and ((Get-Item $f).Length -gt $MaxLogBytes)) { Move-Item $f "$f.1" -Force }
    }
    Write-Log "starting server: $python -u app.py"
    return Start-Process -FilePath $python -ArgumentList "-u", "app.py" `
        -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $ServerOut -RedirectStandardError $ServerErr
}

function Test-Health {
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Uri $healthUrl -TimeoutSec 3
        return $r.StatusCode -eq 200
    } catch { return $false }
}

function Start-Kiosk {
    if (-not $browser) {
        Write-Log "no browser found (checked config kiosk.browser_path + Edge/Chrome defaults)"
        return $null
    }
    $browserArgs = @(
        "--kiosk", $pageUrl,
        "--edge-kiosk-type=fullscreen",
        "--start-fullscreen",
        "--window-position=$($kiosk.window_x),$($kiosk.window_y)",
        "--window-size=$($kiosk.window_w),$($kiosk.window_h)",
        "--user-data-dir=$env:LOCALAPPDATA\ChiefKiosk",
        "--no-first-run",
        "--autoplay-policy=no-user-gesture-required"
    )
    Write-Log "launching kiosk: $browser"
    return Start-Process -FilePath $browser -ArgumentList $browserArgs -PassThru
}

# ---- main -------------------------------------------------------------------
$server = Start-Server
$deadline = (Get-Date).AddSeconds(60)
while (-not (Test-Health) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
if (-not (Test-Health)) { Write-Log "server failed to come up within 60s (see server.err.log)" }

Start-Kiosk | Out-Null
$healthFails = 0

while ($true) {
    Start-Sleep -Seconds 15

    if ($null -eq $server -or $server.HasExited) {
        Write-Log "server process gone; restarting"
        $server = Start-Server
        Start-Sleep -Seconds 5
    }

    if (Test-Health) {
        $healthFails = 0
    } else {
        $healthFails++
        Write-Log "health check failed ($healthFails/4)"
        if ($healthFails -ge 4) {
            Write-Log "health failed 4x; killing and restarting server"
            try { Stop-Process -Id $server.Id -Force -Confirm:$false } catch {}
            $server = Start-Server
            $healthFails = 0
        }
    }

    # the kiosk profile dir marks our instance among any other Edge windows
    $kioskAlive = $false
    if ($browserExe) {
        $kioskAlive = [bool](Get-CimInstance Win32_Process -Filter "Name = '$browserExe.exe'" |
            Where-Object { $_.CommandLine -like "*ChiefKiosk*" })
    }
    if (-not $kioskAlive) {
        Write-Log "kiosk browser gone; relaunching"
        Start-Kiosk | Out-Null
    }
}
