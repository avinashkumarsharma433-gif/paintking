@echo off
title PaintKing Attendance Kiosk Setup
set "PS1_PATH=%~dp0Setup-Attendance-Kiosk.ps1"
net session >nul 2>&1
if %errorLevel% == 0 (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -NoExit -File "%PS1_PATH%"
) else (
    echo Launching PaintKing Attendance Kiosk Setup as Administrator...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$q=[char]34; $p=$env:PS1_PATH; Start-Process powershell.exe -Verb RunAs -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-NoExit','-File',($q+$p+$q))"
)
if errorlevel 1 (
    echo.
    echo [ERROR] Could not launch setup. Right-click this file and click "Run as administrator".
    pause
)
