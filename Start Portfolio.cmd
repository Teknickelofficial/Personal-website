@echo off
setlocal
title Portfolio Server
where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell was not found on this PC. Open index.html directly instead.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
if errorlevel 1 (
  echo.
  echo The portfolio server stopped with an error. Read the message above, then press a key to close.
  pause
)
endlocal
