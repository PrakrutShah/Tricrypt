@echo off
title TriCrypt
cd /d %~dp0
echo ====================================
echo       Starting TriCrypt
echo ====================================
echo.
if "%1"=="prod" (
    echo [*] Production mode: using Waitress
    start "TriCrypt Backend" cmd /k "waitress-serve --port=%PORT% app:app"
) else (
    start "TriCrypt Backend" cmd /k "python app.py"
)
timeout /t 3 /nobreak >nul
start "TriCrypt Frontend" cmd /k "cd tricrypt_animated && npm run dev"
timeout /t 3 /nobreak >nul
echo.
echo   Open in Browser: http://localhost:5173
echo.
start http://localhost:5173
timeout /t 5 /nobreak >nul
exit
