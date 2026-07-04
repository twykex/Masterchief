# install_task.ps1 — run ONCE from an elevated PowerShell on the display PC:
#   powershell -ExecutionPolicy Bypass -File scripts\install_task.ps1
#
# Registers a scheduled task that starts the monitor at logon as the
# INTERACTIVE user with highest privileges. That combination matters:
#   - LibreHardwareMonitor needs admin for CPU temperature
#   - Windows media info (SMTC) fails under SYSTEM or non-interactive sessions
# Never change this to run as SYSTEM or "whether user is logged on or not".

#Requires -RunAsAdministrator

$TaskName = "UNSC System Monitor"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ScriptPath = Join-Path $PSScriptRoot "start_kiosk.ps1"
$failed = $false

Write-Host ""
Write-Host "== Preflight checks ==============================================" -ForegroundColor Cyan

# 1. python on PATH (or project venv)
$python = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd) { $python = $cmd.Source }
    else {
        Write-Host "  [FAIL] Python not found. Install from python.org and check 'Add to PATH'." -ForegroundColor Red
        $failed = $true
    }
}
if (-not $failed) { Write-Host "  [OK]   Python: $python" }

# 2. dependencies importable
if (-not $failed) {
    & $python -c "import fastapi, uvicorn, psutil, httpx" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  [FAIL] Core packages missing. Run:  pip install -r requirements.txt" -ForegroundColor Red
        $failed = $true
    } else {
        Write-Host "  [OK]   Core Python packages installed"
    }
    & $python -c "from HardwareMonitor.Util import OpenComputer" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  [WARN] HardwareMonitor package missing - no real CPU temp (pip install -r requirements.txt)" -ForegroundColor Yellow
    } else {
        Write-Host "  [OK]   HardwareMonitor package installed"
    }
}

# 3. PawnIO driver (LibreHardwareMonitor needs it for most motherboard/CPU sensors)
$pawnio = Get-CimInstance Win32_SystemDriver -Filter "Name = 'PawnIO'" -ErrorAction SilentlyContinue
if ($pawnio) {
    Write-Host "  [OK]   PawnIO driver present"
} else {
    Write-Host "  [WARN] PawnIO driver not installed - CPU temperature may read as '--'" -ForegroundColor Yellow
    $answer = Read-Host "         Install it now via winget? (y/n)"
    if ($answer -eq "y") {
        winget install PawnIO --accept-source-agreements --accept-package-agreements
    } else {
        Write-Host "         You can install later:  winget install PawnIO"
    }
}

# 4. config sanity
try {
    $config = Get-Content (Join-Path $ProjectRoot "config.json") -Raw | ConvertFrom-Json
    Write-Host "  [OK]   config.json parses (port $($config.server.port))"
} catch {
    Write-Host "  [FAIL] config.json is invalid: $_" -ForegroundColor Red
    $failed = $true
}

if ($failed) {
    Write-Host ""
    Write-Host "Fix the failures above, then re-run this script." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "== Registering scheduled task ====================================" -ForegroundColor Cyan

$action = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-WindowStyle Hidden -ExecutionPolicy Bypass -File `"$ScriptPath`""

$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = "PT15S"

$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME `
    -RunLevel Highest -LogonType Interactive

$settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger `
    -Principal $principal -Settings $settings | Out-Null

Write-Host "  Scheduled task '$TaskName' installed - starts at next logon."
Write-Host "  Start it right now with:"
Write-Host "    Start-ScheduledTask -TaskName '$TaskName'"

Write-Host ""
Write-Host "== Monitor layout ================================================" -ForegroundColor Cyan
Write-Host "  Copy the Y70's position into config.json -> kiosk.window_x / window_y:"
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Screen]::AllScreens | ForEach-Object {
    "    {0}  {1}x{2} at ({3},{4})" -f $_.DeviceName, $_.Bounds.Width, $_.Bounds.Height, $_.Bounds.X, $_.Bounds.Y
}
Write-Host "  The Y70 Touch is the 1100x3840 one."
Write-Host ""
