@echo off
setlocal
cd /d "%~dp0"

set "NODE_DIR=%LOCALAPPDATA%\Programs\nodejs"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"
if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  pause
  exit /b 1
)

if not exist "node_modules" call npm.cmd install
if not exist "data\learnova.db" call npm.cmd run seed

echo.
echo Starting Learnova development servers...
echo Frontend: http://localhost:5173
echo API:      http://localhost:4000
echo.
call npm.cmd run dev
pause
