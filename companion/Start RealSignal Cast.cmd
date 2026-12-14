@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start RealSignal Cast.ps1"
if errorlevel 1 pause
