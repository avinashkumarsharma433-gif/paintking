<#
.SYNOPSIS
  Cleanly removes PaintKing Attendance Kiosk Windows automation & restores normal Windows logon.
#>

param(
  [string]$KioskUser = "AttendanceKiosk"
)

$ErrorActionPreference = "SilentlyContinue"
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -KioskUser `"$KioskUser`""
  exit 0
}

Write-Host "Removing PaintKing Kiosk Scheduled Tasks, Autologon & Policies..." -ForegroundColor Yellow

Unregister-ScheduledTask -TaskName "PaintKing_FaceKiosk_Watchdog" -Confirm:$false
Unregister-ScheduledTask -TaskName "PaintKing_Kiosk_Night_Shutdown" -Confirm:$false
Stop-Process -Name "KioskKeyGuard" -Force -ErrorAction SilentlyContinue

$winlogon = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon"
Set-ItemProperty -Path $winlogon -Name "AutoAdminLogon" -Type String -Value "0"
Remove-ItemProperty -Path $winlogon -Name "DefaultPassword" -ErrorAction SilentlyContinue

Remove-Item -Path "HKLM:\SOFTWARE\Policies\Microsoft\Edge\VideoCaptureAllowedUrls" -Recurse -Force
Remove-Item -Path "HKLM:\SOFTWARE\Policies\Microsoft\Edge\AudioCaptureAllowedUrls" -Recurse -Force
Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Edge" -Name "DeveloperToolsAvailability"
Remove-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Microsoft\Edge" -Name "BrowserAddProfileEnabled"

Remove-LocalUser -Name $KioskUser -ErrorAction SilentlyContinue
Remove-Item -Path "C:\ProgramData\PaintKingKiosk" -Recurse -Force

Write-Host "Done! Kiosk configuration has been cleanly removed." -ForegroundColor Green
