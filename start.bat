@echo off
title TriCrypt - Backend Server
cd /d "%~dp0"
echo ====================================
echo          Starting TriCrypt
echo ====================================
echo.
echo Starting Backend Server on port 5000...
start "TriCrypt Backend" cmd /k "python app.py"
timeout /t 2 >nul
echo Starting Frontend Server...
start "TriCrypt Frontend" cmd /k "cd frontend && npm run dev"
echo.
echo ====================================
echo    Both servers are starting!
echo    Backend: http://localhost:5000
echo    Frontend: Check the frontend window
echo ====================================
pause
