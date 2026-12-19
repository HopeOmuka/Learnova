@echo off
rem Double-click launcher for the Learnova manager GUI.
cd /d "%~dp0"
where pwsh >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0manage.ps1" -Gui
) else (
  pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0manage.ps1" -Gui
)
if errorlevel 1 pause
