@echo off
title TriCrypt
cd /d %~dp0
echo ====================================
echo       TriCrypt - Offline Mode
echo ====================================
echo.
echo [*] Starting frontend (no server needed)
cd tricrypt_animated
start "TriCrypt Frontend" cmd /k "npm run dev"
timeout /t 3 /nobreak >nul
echo.
echo   Open in Browser: http://localhost:5173
echo.
start http://localhost:5173
timeout /t 5 /nobreak >nul
exit
