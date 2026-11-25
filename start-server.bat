@echo off
title Dynamic Train Ticket Booking System
echo =======================================================
echo    Starting Dynamic Train Ticket Booking Server...
echo =======================================================

:: Try explicitly changing to the project folder
cd /d "C:\Users\Admin\OneDrive\Desktop\E-Books\microcontrollers project"

:: Fallback to script directory if needed
if not exist "server.js" (
    cd /d "%~dp0"
)

:: Ensure portable Node path is in environment
set "PATH=C:\Users\Admin\AppData\Local\Programs\nodejs;%PATH%"

:: Verify server.js exists
if not exist "server.js" (
    echo [ERROR] server.js was not found in: %CD%
    echo Please make sure the batch file is in the project folder.
    pause
    exit /b
)

echo.
echo [OK] Directory: %CD%
echo [OK] Laptop URL: http://localhost:3000
echo [OK] Mobile Hotspot URL: http://10.209.161.209:3000
echo.

:: Automatically open browser after 2 seconds
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"

:: Start Node.js server
node server.js

pause