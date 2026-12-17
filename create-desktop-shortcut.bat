@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-desktop-shortcut.ps1"
if errorlevel 1 (
    echo.
    echo Could not create the desktop shortcut. See the message above.
    pause
    exit /b 1
)
echo.
pause
