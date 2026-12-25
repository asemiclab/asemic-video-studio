@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24.2+ first. See README.md
  pause
  exit /b 1
)
if not "%~1"=="" goto cli
node "%~dp0install.mjs" --setup
set "AVS_STATUS=%errorlevel%"
pause
exit /b %AVS_STATUS%
:cli
node "%~dp0install.mjs" %*
exit /b %errorlevel%
