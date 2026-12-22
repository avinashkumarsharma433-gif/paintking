@echo off
title PaintKing Attendance Kiosk Setup
echo Launching PaintKing Attendance Kiosk Setup as Administrator...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell.exe -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File ""%~dp0Setup-Attendance-Kiosk.ps1""'"
