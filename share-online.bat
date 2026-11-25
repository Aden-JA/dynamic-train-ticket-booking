@echo off
title Share Train Project Online to Friends
echo ========================================================
echo   Generating Public Online Link for Friends Anywhere...
echo ========================================================

:: Explicitly change directory to the project folder
cd /d "C:\Users\Admin\OneDrive\Desktop\E-Books\microcontrollers project"

set "PATH=C:\Users\Admin\AppData\Local\Programs\nodejs;%PATH%"

echo.
echo Connecting to tunnel... Your public URL will appear below:
echo (Copy and share that URL with your friends!)
echo.
npx --yes localtunnel --port 3000

pause
