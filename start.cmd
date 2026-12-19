@echo off
setlocal
cd /d "%~dp0"

set "NODE_DIR=%LOCALAPPDATA%\Programs\nodejs"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"
if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Please install Node.js or check %NODE_DIR%.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm.cmd install
  if errorlevel 1 goto :error
)

if not exist "dist\client\index.html" (
  echo Building Learnova...
  call npm.cmd run build
  if errorlevel 1 goto :error
)

if not exist "data\learnova.db" (
  echo Creating demo database...
  call npm.cmd run seed
  if errorlevel 1 goto :error
)

echo.
echo Starting Learnova...
echo Open http://localhost:4000 in your browser.
echo Demo accounts:
echo   Teacher: teacher@learnova.local / password123
echo   Student: hope@learnova.local / password123
echo   Student: emmanuel@learnova.local / password123
echo.
start "" http://localhost:4000
call npm.cmd start
goto :eof

:error
echo.
echo Learnova failed to start. See the message above.
pause
exit /b 1
