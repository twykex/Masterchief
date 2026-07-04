# uninstall_task.ps1 — removes the scheduled task and stops any running pieces.

#Requires -RunAsAdministrator

$TaskName = "UNSC System Monitor"

Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Write-Host "Scheduled task '$TaskName' removed."
Write-Host "Close the kiosk browser window and any pythonw.exe serving port 5050 manually if still running."
