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
  [string]$KioskUrl = "https://paintking.vercel.app/?page=portal&tab=hr_leave&kiosk=1&autostart=1&locked=1",
  [string]$KioskUser = "AttendanceKiosk",
  [string]$KioskPass = "4545",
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
    "-NoExit",
    "-File", ('"' + $PSCommandPath + '"'),
    "-KioskUrl", ('"' + $KioskUrl + '"'),
    "-KioskUser", ('"' + $KioskUser + '"'),
    "-KioskPass", ('"' + $KioskPass + '"'),
    "-ShutdownTime", ('"' + $ShutdownTime + '"')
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

# 2. Create Standard Non-Admin Kiosk User (delete & recreate cleanly when passwordless)
Write-Host "[2/6] Configuring Standard User '$KioskUser'..." -ForegroundColor Yellow
$existingUser = Get-LocalUser -Name $KioskUser -ErrorAction SilentlyContinue
if ([string]::IsNullOrEmpty($KioskPass)) {
  if ($null -ne $existingUser) {
    $quserOut = & quser $KioskUser 2>$null
    if ($LASTEXITCODE -eq 0 -and $quserOut) {
      foreach ($line in ($quserOut | Select-Object -Skip 1)) {
        if ($line -match '\s+(\d+)\s+(Active|Disc)') {
          & logoff $Matches[1] 2>$null
        }
      }
      Start-Sleep -Seconds 2
    }
    Remove-LocalUser -Name $KioskUser -ErrorAction Stop
    Start-Sleep -Seconds 1
  }
  New-LocalUser -Name $KioskUser -NoPassword -FullName "PaintKing Face Kiosk" -Description "PaintKing Face Attendance Kiosk" -UserMayNotChangePassword | Out-Null
  Add-LocalGroupMember -Group "Users" -Member $KioskUser -ErrorAction SilentlyContinue
} else {
  $secPass = ConvertTo-SecureString $KioskPass -AsPlainText -Force
  if ($null -eq $existingUser) {
    New-LocalUser -Name $KioskUser -Password $secPass -FullName "PaintKing Face Kiosk" -Description "PaintKing Face Attendance Kiosk" -PasswordNeverExpires | Out-Null
    Add-LocalGroupMember -Group "Users" -Member $KioskUser -ErrorAction SilentlyContinue
  } else {
    Set-LocalUser -Name $KioskUser -Password $secPass -PasswordNeverExpires $true -UserMayChangePassword $false
  }
}
# Strictly verify Kiosk user is NOT in Administrators
Remove-LocalGroupMember -Group "Administrators" -Member $KioskUser -ErrorAction SilentlyContinue

# Log off running AttendanceKiosk session cleanly before updating binaries & EdgeProfile Preferences
$quserPre = & quser $KioskUser 2>$null
if ($LASTEXITCODE -eq 0 -and $quserPre) {
  foreach ($line in ($quserPre | Select-Object -Skip 1)) {
    if ($line -match '\s+(\d+)\s+(Active|Disc)') {
      & logoff $Matches[1] 2>$null
    }
  }
  Start-Sleep -Seconds 2
}
Stop-Process -Name "KioskKeyGuard" -Force -ErrorAction SilentlyContinue

# 3. Create Kiosk ProgramData Watchdog, Keyboard Guard & Lockdown Script
Write-Host "[3/6] Installing Kiosk Launcher, KeyGuard (Alt+Tab/Win Lock) & Watchdog..." -ForegroundColor Yellow
$kioskDir = "C:\ProgramData\PaintKingKiosk"
New-Item -ItemType Directory -Path $kioskDir -Force | Out-Null
New-Item -ItemType Directory -Path "$kioskDir\EdgeProfile" -Force | Out-Null
icacls $kioskDir /grant "${KioskUser}:(OI)(CI)M" /T /Q | Out-Null

$keyGuardExe = "$kioskDir\KioskKeyGuard.exe"
$keyGuardCode = @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public static class KioskKeyGuard {
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int LLKHF_ALTDOWN = 0x20;
    private const int SW_HIDE = 0;

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    private static LowLevelKeyboardProc _proc = HookCallback;
    private static IntPtr _hookID = IntPtr.Zero;

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    private static bool IsKeyDown(int vk) {
        return (GetAsyncKeyState(vk) & 0x8000) != 0;
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
        if (nCode >= 0 && (wParam == (IntPtr)WM_KEYDOWN || wParam == (IntPtr)WM_SYSKEYDOWN)) {
            KBDLLHOOKSTRUCT k = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
            uint vk = k.vkCode;
            bool alt = ((k.flags & LLKHF_ALTDOWN) != 0) || IsKeyDown(0x12) || IsKeyDown(0xA4) || IsKeyDown(0xA5);
            bool ctrl = IsKeyDown(0x11) || IsKeyDown(0xA2) || IsKeyDown(0xA3);
            bool shift = IsKeyDown(0x10);

            // Block Left Win (0x5B), Right Win (0x5C), Apps/Context Menu (0x5D)
            if (vk == 0x5B || vk == 0x5C || vk == 0x5D) return (IntPtr)1;
            // Block Alt+Tab, Alt+Esc, Alt+F4, Alt+Left, Alt+Right
            if (alt && (vk == 0x09 || vk == 0x1B || vk == 0x73 || vk == 0x25 || vk == 0x27)) return (IntPtr)1;
            // Block Ctrl+Esc (Start Menu) & Ctrl+Shift+Esc (Task Manager)
            if (ctrl && vk == 0x1B) return (IntPtr)1;
            // Block Browser new window/tab/address/history/devtools shortcuts + F11/F12
            if (ctrl && (vk == 0x4E || vk == 0x54 || vk == 0x57 || vk == 0x4C || vk == 0x48 || vk == 0x4A || vk == 0x55)) return (IntPtr)1;
            if (ctrl && shift && (vk == 0x49 || vk == 0x4A || vk == 0x4E)) return (IntPtr)1;
            if (vk == 0x7A || vk == 0x7B) return (IntPtr)1;
        }
        return CallNextHookEx(_hookID, nCode, wParam, lParam);
    }

    [STAThread]
    public static void Main() {
        bool createdNew;
        using (var mutex = new Mutex(true, "Local\\PaintKingKioskKeyGuard", out createdNew)) {
            if (!createdNew) return;
            using (Process curProcess = Process.GetCurrentProcess())
            using (ProcessModule curModule = curProcess.MainModule) {
                _hookID = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, GetModuleHandle(curModule.ModuleName), 0);
            }
            var timer = new System.Windows.Forms.Timer();
            timer.Interval = 1500;
            timer.Tick += (s, e) => {
                IntPtr tray = FindWindow("Shell_TrayWnd", null);
                if (tray != IntPtr.Zero) ShowWindow(tray, SW_HIDE);
                IntPtr tray2 = FindWindow("Shell_SecondaryTrayWnd", null);
                if (tray2 != IntPtr.Zero) ShowWindow(tray2, SW_HIDE);
            };
            timer.Start();
            Application.Run();
            if (_hookID != IntPtr.Zero) UnhookWindowsHookEx(_hookID);
        }
    }
}
'@
Add-Type -TypeDefinition $keyGuardCode -ReferencedAssemblies "System.Windows.Forms" -OutputType WindowsApplication -OutputAssembly $keyGuardExe -ErrorAction Stop

$launchPs1Template = @'
$ErrorActionPreference = 'SilentlyContinue'
$kioskUrl = '__KIOSK_URL__'
$kioskUser = '__KIOSK_USER__'
$profileDir = 'C:\ProgramData\PaintKingKiosk\EdgeProfile'
$keyGuardExe = 'C:\ProgramData\PaintKingKiosk\KioskKeyGuard.exe'
$logFile = 'C:\ProgramData\PaintKingKiosk\watchdog.log'

"[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Watchdog started for user=$env:USERNAME" | Out-File -FilePath $logFile -Append -Encoding UTF8

# Single-instance mutex so Edge Kiosk never launches twice on logon
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\PaintKingFaceKioskWatchdog', [ref]$createdNew)
if (-not $createdNew) {
  "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Another Watchdog instance already active, exiting." | Out-File -FilePath $logFile -Append -Encoding UTF8
  exit 0
}

# Apply per-user lockdown policies & Alt+Tab/Win keyboard guard strictly to AttendanceKiosk user ONLY (avina Admin stays untouched)
if ($env:USERNAME -ieq $kioskUser) {
  try {
    New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System' -Name 'DisableTaskMgr' -Type DWord -Value 1
    New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Name 'NoRun' -Type DWord -Value 1
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Name 'NoWinKeys' -Type DWord -Value 1
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -Name 'NoDesktop' -Type DWord -Value 1
    # Always Allow Webcam for Desktop Apps & Edge Origin inside AttendanceKiosk user session
    New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam' -Name 'Value' -Type String -Value 'Allow'
    New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam\NonPackaged' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam\NonPackaged' -Name 'Value' -Type String -Value 'Allow'
    $originUri = ([Uri]$kioskUrl).GetLeftPart([System.UriPartial]::Authority)
    New-Item -Path 'HKCU:\Software\Policies\Microsoft\Edge\VideoCaptureAllowedUrls' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\Software\Policies\Microsoft\Edge\VideoCaptureAllowedUrls' -Name '1' -Type String -Value $originUri
    Set-ItemProperty -Path 'HKCU:\Software\Policies\Microsoft\Edge\VideoCaptureAllowedUrls' -Name '2' -Type String -Value "$originUri/*"
  } catch {}
  if (Test-Path $keyGuardExe) {
    Start-Process -FilePath $keyGuardExe -WindowStyle Hidden
  }
}

# Wait briefly after 8:30 AM boot for Wi-Fi / Ethernet DNS resolution
for ($i = 0; $i -lt 15; $i++) {
  try {
    [void][System.Net.Dns]::GetHostEntry(([Uri]$kioskUrl).Host)
    break
  } catch {
    Start-Sleep -Seconds 2
  }
}

$edgeExe = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edgeExe)) {
  $edgeExe = "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
}

if (-not (Test-Path $edgeExe)) {
  "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] ERROR: msedge.exe not found!" | Out-File -FilePath $logFile -Append -Encoding UTF8
  exit 1
}

while ($true) {
  "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Launching Persistent Edge App Kiosk..." | Out-File -FilePath $logFile -Append -Encoding UTF8
  # NOTE: Use --app=... --start-fullscreen instead of --edge-kiosk-type=fullscreen so Edge persists localStorage/Supabase login across reboots (never InPrivate)
  $proc = Start-Process -FilePath $edgeExe -ArgumentList @(
    "--app=$kioskUrl",
    "--start-fullscreen",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-pinch",
    "--disable-features=msVisualSearchHoverButton,msEdgeVideoSuperResolution,PictureInPictureV2,GlobalMediaControls",
    "--overscroll-history-navigation=0",
    "--autoplay-policy=no-user-gesture-required",
    "--use-fake-ui-for-media-stream",
    "--user-data-dir=$profileDir"
  ) -PassThru
  if ($proc) {
    $proc.WaitForExit()
  }
  Start-Sleep -Seconds 2
}
'@
$launchPs1 = $launchPs1Template.Replace('__KIOSK_URL__', $KioskUrl).Replace('__KIOSK_USER__', $KioskUser)
Set-Content -Path "$kioskDir\launch_kiosk.ps1" -Value $launchPs1 -Encoding UTF8

$launchVbs = @"
Set shell = CreateObject("WScript.Shell")
shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""C:\ProgramData\PaintKingKiosk\launch_kiosk.ps1""", 0, False
"@
Set-Content -Path "$kioskDir\launch_kiosk.vbs" -Value $launchVbs -Encoding ASCII

# Install Startup folder launcher inside AttendanceKiosk user profile (reliable on Switch User & boot)
$kioskStartupDir = "C:\Users\$KioskUser\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup"
if (Test-Path "C:\Users\$KioskUser") {
  New-Item -ItemType Directory -Path $kioskStartupDir -Force | Out-Null
  Set-Content -Path "$kioskStartupDir\PaintKingFaceKiosk.vbs" -Value $launchVbs -Encoding ASCII
}

# 4. Pre-approve Camera/Mic in isolated Edge Kiosk Profile (including :443 Chromium origin key)
Write-Host "[4/6] Pre-granting Webcam Permissions for $originUrl in Edge Profile..." -ForegroundColor Yellow
$edgeDefaultDir = "$kioskDir\EdgeProfile\Default"
New-Item -ItemType Directory -Path $edgeDefaultDir -Force | Out-Null
$prefPath = "$edgeDefaultDir\Preferences"
$originPatterns = @("$originUrl,*")
if ($uriObj.Scheme -eq "https" -and $originUrl -notmatch ':\d+$') {
  $originPatterns += "${originUrl}:443,*"
}
$cameraExceptions = @{}
$micExceptions = @{}
foreach ($pat in $originPatterns) {
  $cameraExceptions[$pat] = @{ last_modified = "13380000000000000"; setting = 1 }
  $micExceptions[$pat] = @{ last_modified = "13380000000000000"; setting = 1 }
}

$prefHashtable = @{
  profile = @{
    content_settings = @{
      exceptions = @{
        media_stream_camera = $cameraExceptions
        media_stream_mic = $micExceptions
      }
    }
  }
}
if (-not (Test-Path $prefPath)) {
  $prefHashtable | ConvertTo-Json -Depth 10 -Compress | Set-Content -Path $prefPath -Encoding ASCII
} else {
  try {
    $rawPref = Get-Content -Path $prefPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $rawPref.profile) { $rawPref | Add-Member -NotePropertyName "profile" -NotePropertyValue ([pscustomobject]@{}) -Force }
    if (-not $rawPref.profile.content_settings) { $rawPref.profile | Add-Member -NotePropertyName "content_settings" -NotePropertyValue ([pscustomobject]@{}) -Force }
    if (-not $rawPref.profile.content_settings.exceptions) { $rawPref.profile.content_settings | Add-Member -NotePropertyName "exceptions" -NotePropertyValue ([pscustomobject]@{}) -Force }
    $camObj = $rawPref.profile.content_settings.exceptions.media_stream_camera
    if (-not $camObj) { $camObj = [pscustomobject]@{} }
    $micObj = $rawPref.profile.content_settings.exceptions.media_stream_mic
    if (-not $micObj) { $micObj = [pscustomobject]@{} }
    foreach ($pat in $originPatterns) {
      $camObj | Add-Member -NotePropertyName $pat -NotePropertyValue ([pscustomobject]@{ last_modified = "13380000000000000"; setting = 1 }) -Force
      $micObj | Add-Member -NotePropertyName $pat -NotePropertyValue ([pscustomobject]@{ last_modified = "13380000000000000"; setting = 1 }) -Force
    }
    $rawPref.profile.content_settings.exceptions | Add-Member -NotePropertyName "media_stream_camera" -NotePropertyValue $camObj -Force
    $rawPref.profile.content_settings.exceptions | Add-Member -NotePropertyName "media_stream_mic" -NotePropertyValue $micObj -Force
    $rawPref | ConvertTo-Json -Depth 10 -Compress | Set-Content -Path $prefPath -Encoding ASCII
  } catch {
    $prefHashtable | ConvertTo-Json -Depth 10 -Compress | Set-Content -Path $prefPath -Encoding ASCII
  }
}
icacls $kioskDir /grant "${KioskUser}:(OI)(CI)M" /T /Q | Out-Null

# Best-effort Edge policy (skip cleanly if Windows 11 Defender restricts HKLM\Policies\Microsoft)
try {
  $edgePol = "HKLM:\SOFTWARE\Policies\Microsoft\Edge"
  if (-not (Test-Path $edgePol)) { New-Item -Path $edgePol -Force -ErrorAction Stop | Out-Null }
  New-Item -Path "$edgePol\VideoCaptureAllowedUrls" -Force -ErrorAction Stop | Out-Null
  New-Item -Path "$edgePol\AudioCaptureAllowedUrls" -Force -ErrorAction Stop | Out-Null
  Set-ItemProperty -Path "$edgePol\VideoCaptureAllowedUrls" -Name "1" -Type String -Value $originUrl
  Set-ItemProperty -Path "$edgePol\VideoCaptureAllowedUrls" -Name "2" -Type String -Value "$originUrl/*"
  Set-ItemProperty -Path "$edgePol\AudioCaptureAllowedUrls" -Name "1" -Type String -Value $originUrl
  Set-ItemProperty -Path $edgePol -Name "DeveloperToolsAvailability" -Type DWord -Value 2
  Set-ItemProperty -Path $edgePol -Name "BrowserAddProfileEnabled" -Type DWord -Value 0
} catch {
  Write-Host "  (Note: HKLM Edge Policy skipped by Windows security; pre-seeded Edge Profile camera allow is active.)" -ForegroundColor DarkGray
}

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

$passHint = if ([string]::IsNullOrEmpty($KioskPass)) { "No Password (blank)" } else { "Password: $KioskPass" }
Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host " SETUP COMPLETE! Next 3 quick steps:" -ForegroundColor Green
Write-Host " 1. Make sure your own 'avina' account has a strong Windows Password/PIN"
Write-Host "    (Settings -> Accounts -> Sign-in options)."
Write-Host " 2. Switch user once to '$KioskUser' ($passHint) and sign into"
Write-Host "    your dedicated Kiosk-only portal login (kiosk-ho@paintking.in)."
Write-Host " 3. Reboot and set Gigabyte BIOS -> Settings -> Platform Power:"
Write-Host "    ErP = Disabled, Resume by Alarm = Enabled, Wake up day = 0, 08:30:00."
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "`nPress Enter to close this window..." -ForegroundColor Cyan
Read-Host | Out-Null
