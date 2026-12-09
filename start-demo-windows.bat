@echo off
rem Starts the demo on this laptop and, if cloudflared.exe is in this folder,
rem a free public https link (Cloudflare quick tunnel) that others can open.
rem Before you double-click this: start MySQL in the XAMPP Control Panel.
rem Close the two black windows to stop everything.

cd /d "%~dp0web"
if not exist artisan (
  echo This file must stay in the zoonotic-backend folder, next to the web folder.
  pause
  exit /b 1
)

start "Zoonotic server - keep open" cmd /k php artisan serve --host=127.0.0.1 --port=8000
timeout /t 4 /nobreak >nul
start "" http://127.0.0.1:8000

if exist "%~dp0cloudflared.exe" (
  start "Public link - keep open" cmd /k ""%~dp0cloudflared.exe" tunnel --url http://127.0.0.1:8000"
  echo.
  echo In the "Public link" window, look for a line like
  echo     https://some-random-words.trycloudflare.com
  echo That is the link to share. It changes every time you start this.
) else (
  echo.
  echo No public link: cloudflared.exe is not in %~dp0
  echo Download it from https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
  echo then rename it to cloudflared.exe and put it in that folder.
)
echo.
pause
