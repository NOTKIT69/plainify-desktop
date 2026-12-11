@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing Plainify dependencies...
  call npm install
  if errorlevel 1 pause & exit /b 1
)
call npm run dist
if errorlevel 1 pause
echo.
echo Installer output is in the dist folder.
pause
