@echo off
title Dynamic Train Booking - Teammate Setup & Run
echo ===================================================================
echo   Dynamic Train Ticket Booking System - Automatic Setup
echo ===================================================================
cd /d "%~dp0"

echo [1/2] Installing required packages (express, ws, qrcode, cors)...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] npm install failed. Please make sure Node.js is installed on your computer:
    echo https://nodejs.org/
    pause
    exit /b
)

echo.
echo [2/2] Launching server...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
call npm start

pause
