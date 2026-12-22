<#
.SYNOPSIS
  PaintKing Attendance Kiosk — Full Windows 11 Pro Automation & Lockdown Setup
.DESCRIPTION
  1. Verifies Admin account ('avina') password protection reminder
  2. Creates Standard Non-Admin local user 'AttendanceKiosk'
  3. Configures Windows Boot Autologon strictly into 'AttendanceKiosk' (NOT Admin)
  4. Hardens 'AttendanceKiosk' session (custom kiosk shell launcher, no Explorer/TaskMgr/Win+R/Run)
     while keeping 'Ctrl+Alt+Del -> Switch User -> avina' working for Admin access
  5. Pre-grants Webcam access in Microsoft Edge Enterprise Policy (zero popup)
  6. Disables Windows Fast Startup (so Gigabyte BIOS 08:30 AM RTC Wake works reliably)
  7. Schedules automatic daily 10:00 PM (22:00) Windows Shutdown task
#>

param(
  [string]$KioskUrl = "https://paintking.in/?page=portal&tab=hr_leave&kiosk=1&autostart=1&locked=1",
  [string]$KioskUser = "AttendanceKiosk",
  [string]$KioskPass = "PkKiosk@2026!",
  [string]$ShutdownTime = "22:00"
)

$ErrorActionPreference = "Stop"

# Self-elevate as Administrator if needed
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host "Requesting Administrator privileges..." -ForegroundColor Yellow
  Start-Process powershell.exe -Verb RunAs -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$PSCommandPath`"",
    "-KioskUrl", "`"$KioskUrl`"",
    "-KioskUser", "`"$KioskUser`"",
    "-KioskPass", "`"$KioskPass`"",
    "-ShutdownTime", "`"$ShutdownTime`""
  )
  exit 0
}

Write-Host "=== PaintKing Attendance Kiosk Setup (Windows 11 Pro) ===" -ForegroundColor Cyan

# Confirm / customize Kiosk URL
Write-Host "Default Kiosk URL: $KioskUrl"
$customUrl = Read-Host "Press Enter to keep default URL, or paste your exact live URL"
if (-not [string]::IsNullOrWhiteSpace($customUrl)) {
  $KioskUrl = $customUrl.Trim()
}
$uriObj = [Uri]$KioskUrl
$originUrl = "$($uriObj.Scheme)://$($uriObj.Authority)"

# 1. Disable Fast Startup (Hibernate off) so Gigabyte H610M K DDR4 BIOS RTC Wake is reliable from Shutdown
Write-Host "`n[1/6] Disabling Windows Fast Startup & USB Sleep..." -ForegroundColor Yellow
powercfg /h off | Out-Null
$powerReg = "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power"
if (Test-Path $powerReg) {
  Set-ItemProperty -Path $powerReg -Name "HiberbootEnabled" -Type DWord -Value 0
}
# Disable USB Selective Suspend on AC power (2a737441-1930-4402-8d77-b2bebba308a3 / 48e6b7a6-50f5-4782-a5d4-53bb8f07e226)
powercfg /SETACVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0 | Out-Null
powercfg /SETACTIVE SCHEME_CURRENT | Out-Null

# 2. Create Standard Non-Admin Kiosk User
Write-Host "[2/6] Configuring Standard User '$KioskUser'..." -ForegroundColor Yellow
$secPass = ConvertTo-SecureString $KioskPass -AsPlainText -Force
$existingUser = Get-LocalUser -Name $KioskUser -ErrorAction SilentlyContinue
if ($null -eq $existingUser) {
  New-LocalUser -Name $KioskUser -Password $secPass -FullName "PaintKing Face Kiosk" -Description "Locked terminal account for PaintKing Face Attendance" -PasswordNeverExpires | Out-Null
  Add-LocalGroupMember -Group "Users" -Member $KioskUser -ErrorAction SilentlyContinue
} else {
  Set-LocalUser -Name $KioskUser -Password $secPass -PasswordNeverExpires $true -UserMayChangePassword $false
}
# Strictly verify Kiosk user is NOT in Administrators
Remove-LocalGroupMember -Group "Administrators" -Member $KioskUser -ErrorAction SilentlyContinue

# 3. Create Kiosk ProgramData Watchdog & Lockdown Script
Write-Host "[3/6] Installing Kiosk Launcher & Watchdog in C:\ProgramData\PaintKingKiosk..." -ForegroundColor Yellow
$kioskDir = "C:\ProgramData\PaintKingKiosk"
New-Item -ItemType Directory -Path $kioskDir -Force | Out-Null
New-Item -ItemType Directory -Path "$kioskDir\EdgeProfile" -Force | Out-Null
icacls $kioskDir /grant "${KioskUser}:(OI)(CI)M" /T /Q | Out-Null

$launchPs1 = @"
`$ErrorActionPreference = 'SilentlyContinue'
`$kioskUrl = '$KioskUrl'
`$profileDir = 'C:\ProgramData\PaintKingKiosk\EdgeProfile'

# Single-instance mutex so Edge Kiosk never launches twice on logon
`$createdNew = `$false
`$mutex = New-Object System.Threading.Mutex(`$true, 'Local\PaintKingFaceKioskWatchdog', [ref]`$createdNew)
if (-not `$createdNew) { exit 0 }

# Apply per-user lockdown policies strictly to AttendanceKiosk user ONLY (avina Admin stays untouched)
if (`$env:USERNAME -eq '$KioskUser') {
  try {
    New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System' -Name 'DisableTaskMgr' -Type DWord -Value 1
    New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Name 'NoRun' -Type DWord -Value 1
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Name 'NoWinKeys' -Type DWord -Value 1
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Name 'NoDesktop' -Type DWord -Value 1
  } catch {}
}

# Wait briefly after 8:30 AM boot for Wi-Fi / Ethernet DNS resolution
for (`$i = 0; `$i -lt 15; `$i++) {
  try {
    [void][System.Net.Dns]::GetHostEntry(([Uri]`$kioskUrl).Host)
    break
  } catch {
    Start-Sleep -Seconds 2
  }
}

`$edgeExe = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path `$edgeExe)) {
  `$edgeExe = "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
}

while (`$true) {
  `$proc = Start-Process -FilePath `$edgeExe -ArgumentList @(
    "--kiosk", "`"`$kioskUrl`"",
    "--edge-kiosk-type=fullscreen",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-pinch",
    "--overscroll-history-navigation=0",
    "--autoplay-policy=no-user-gesture-required",
    "--user-data-dir=`"`$profileDir`""
  ) -PassThru
  `$proc.WaitForExit()
  Start-Sleep -Seconds 2
}
"@
Set-Content -Path "$kioskDir\launch_kiosk.ps1" -Value $launchPs1 -Encoding UTF8

$launchVbs = @"
Set shell = CreateObject("WScript.Shell")
shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""C:\ProgramData\PaintKingKiosk\launch_kiosk.ps1""", 0, False
"@
Set-Content -Path "$kioskDir\launch_kiosk.vbs" -Value $launchVbs -Encoding ASCII

# 4. Pre-approve Camera/Mic & disable Edge DevTools/Sign-In prompts via HKLM Policy
Write-Host "[4/6] Pre-granting Webcam Permissions for $originUrl in Edge Policy..." -ForegroundColor Yellow
$edgePol = "HKLM:\SOFTWARE\Policies\Microsoft\Edge"
New-Item -Path $edgePol -Force | Out-Null
New-Item -Path "$edgePol\VideoCaptureAllowedUrls" -Force | Out-Null
New-Item -Path "$edgePol\AudioCaptureAllowedUrls" -Force | Out-Null
Set-ItemProperty -Path "$edgePol\VideoCaptureAllowedUrls" -Name "1" -Type String -Value $originUrl
Set-ItemProperty -Path "$edgePol\VideoCaptureAllowedUrls" -Name "2" -Type String -Value "$originUrl/*"
Set-ItemProperty -Path "$edgePol\AudioCaptureAllowedUrls" -Name "1" -Type String -Value $originUrl
Set-ItemProperty -Path $edgePol -Name "DeveloperToolsAvailability" -Type DWord -Value 2
Set-ItemProperty -Path $edgePol -Name "BrowserAddProfileEnabled" -Type DWord -Value 0

# 5. Register Scheduled Tasks: (a) Logon Launcher for AttendanceKiosk, (b) Nightly 10:00 PM Shutdown
Write-Host "[5/6] Registering Windows Scheduled Tasks (Kiosk Logon + $ShutdownTime Night Shutdown)..." -ForegroundColor Yellow
$kioskAction = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$kioskDir\launch_kiosk.vbs`""
$kioskTrigger = New-ScheduledTaskTrigger -AtLogOn -User $KioskUser
$kioskPrincipal = New-ScheduledTaskPrincipal -UserId $KioskUser -LogonType Interactive -RunLevel Limited
$kioskSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 0)
Register-ScheduledTask -TaskName "PaintKing_FaceKiosk_Watchdog" -Action $kioskAction -Trigger $kioskTrigger -Principal $kioskPrincipal -Settings $kioskSettings -Force | Out-Null

$shutAction = New-ScheduledTaskAction -Execute "shutdown.exe" -Argument "/s /f /t 60 /c `"PaintKing Attendance Kiosk daily 10:00 PM shutdown. Run 'shutdown /a' within 60s to abort.`""
$shutTrigger = New-ScheduledTaskTrigger -Daily -At $ShutdownTime
$shutPrincipal = New-ScheduledTaskPrincipal -UserId "NT AUTHORITY\SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$shutSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName "PaintKing_Kiosk_Night_Shutdown" -Action $shutAction -Trigger $shutTrigger -Principal $shutPrincipal -Settings $shutSettings -Force | Out-Null

# 6. Enable Windows Boot Autologon strictly into Standard User 'AttendanceKiosk'
Write-Host "[6/6] Enabling Boot Autologon ONLY for '$KioskUser'..." -ForegroundColor Yellow
$winlogon = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon"
Set-ItemProperty -Path $winlogon -Name "AutoAdminLogon" -Type String -Value "1"
Set-ItemProperty -Path $winlogon -Name "DefaultUserName" -Type String -Value $KioskUser
Set-ItemProperty -Path $winlogon -Name "DefaultPassword" -Type String -Value $KioskPass
Set-ItemProperty -Path $winlogon -Name "DefaultDomainName" -Type String -Value $env:COMPUTERNAME

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host " SETUP COMPLETE! Next 3 quick steps:" -ForegroundColor Green
Write-Host " 1. Make sure your own 'avina' account has a strong Windows Password/PIN"
Write-Host "    (Settings -> Accounts -> Sign-in options)."
Write-Host " 2. Switch user once to '$KioskUser' (Password: $KioskPass) and sign into"
Write-Host "    your dedicated Kiosk-only portal login (kiosk-ho@paintking.in)."
Write-Host " 3. Reboot and set Gigabyte BIOS -> Settings -> Platform Power:"
Write-Host "    ErP = Disabled, Resume by Alarm = Enabled, Wake up day = 0, 08:30:00."
Write-Host "==========================================================" -ForegroundColor Green
