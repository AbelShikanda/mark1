@echo off
setlocal
cd /d "%~dp0"
set "LOG=%~dp0run.log"

rem Single source of truth for the port: backend\.env API_PORT (fallback 8299).
rem Keep this in sync with backend/config.py so the shortcut, the splash window
rem and the server always agree on where the app is listening.
set "APP_PORT=8299"
if exist "%~dp0backend\.env" (
    for /f "usebackq tokens=1,* delims==" %%A in ("%~dp0backend\.env") do (
        if /i "%%A"=="API_PORT" set "APP_PORT=%%B"
    )
)
set "APP_PORT=%APP_PORT: =%"
set "APP_URL=http://127.0.0.1:%APP_PORT%"

rem If the app is already serving, just open another tab. This is what makes
rem repeated shortcut clicks open repeated tabs without starting a second
rem server or rebuilding the UI.
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Uri '%APP_URL%/health' -TimeoutSec 2; if ($r.status -eq 'ok') { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
    echo [%date% %time%] Already running on %APP_URL%; opening a new tab.>>"%LOG%"
    start "" "%APP_URL%"
    exit /b 0
)

rem The server is not up: show a splash window that closes itself once
rem /health answers, so the boot is visible instead of a silent delay.
rem splash-hidden.vbs starts it with its console hidden from creation, so no
rem cmd/PowerShell window flashes behind the splash.
start "" wscript.exe "%~dp0splash-hidden.vbs"

rem A second click while the first launch is still building must not start a
rem second build/server. Wait for the server that is already starting.
if exist "%~dp0.launcher.lock" (
    echo [%date% %time%] Another launch is in progress; waiting for the server...>>"%LOG%"
    powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($i = 0; $i -lt 90; $i++) { try { $r = Invoke-RestMethod -Uri '%APP_URL%/health' -TimeoutSec 2; if ($r.status -eq 'ok') { exit 0 } } catch {}; Start-Sleep -Seconds 1 }; exit 1"
    if not errorlevel 1 (
        echo [%date% %time%] Server ready; opening a new tab.>>"%LOG%"
        start "" "%APP_URL%"
        exit /b 0
    )
    echo [%date% %time%] Previous launch did not start; taking over.>>"%LOG%"
    rmdir "%~dp0.launcher.lock" >nul 2>&1
)
mkdir "%~dp0.launcher.lock" >nul 2>&1
if errorlevel 1 (
    echo [%date% %time%] Launch lock busy; opening a new tab.>>"%LOG%"
    start "" "%APP_URL%"
    exit /b 0
)

rem We own the launch lock and /health is still not answering. A previous
rem backend can be alive without listening (for example after a database lock)
rem and will keep holding the database and backend.log. Clear it before the
rem fresh instance starts.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-server.ps1">>"%LOG%" 2>&1

echo.>>"%LOG%"
echo [%date% %time%] Building frontend...>>"%LOG%"
pushd "%~dp0frontend"
call npm run build>>"%LOG%" 2>&1
if errorlevel 1 (
    echo Build failed. See "%LOG%".
    powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('The UI build failed. See run.log in the project folder.','Marketing Bot')">>"%LOG%" 2>&1
    popd
    rmdir "%~dp0.launcher.lock" >nul 2>&1
    exit /b 1
)
popd
rmdir "%~dp0.launcher.lock" >nul 2>&1

echo [%date% %time%] Starting server on %APP_URL%...>>"%LOG%"
if exist "%~dp0backend.log" for %%A in ("%~dp0backend.log") do if %%~zA GTR 10485760 del /Q "%~dp0backend.log" >nul 2>&1
pushd "%~dp0backend"
"venv\Scripts\python.exe" main.py>>"%~dp0backend.log" 2>&1
popd
