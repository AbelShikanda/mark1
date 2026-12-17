$root = $PSScriptRoot
$venvPython = Join-Path $root 'backend\venv\Scripts\python.exe'

# Read API_PORT from backend\.env (fallback 8299) so this matches the server.
$appPort = 8299
$envFile = Join-Path $root 'backend\.env'
if (Test-Path $envFile) {
    $m = Select-String -Path $envFile -Pattern '^\s*API_PORT\s*=\s*(\d+)\s*$' | Select-Object -Last 1
    if ($m) { $appPort = [int]$m.Matches[0].Groups[1].Value }
}

$pids = New-Object System.Collections.Generic.HashSet[int]

# Anything currently listening on the app port.
Get-NetTCPConnection -State Listen -LocalPort $appPort -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.OwningProcess -gt 0) { [void]$pids.Add([int]$_.OwningProcess) }
}

# The venv launcher (and, through taskkill /T, its interpreter child).
Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.ExecutablePath -and $_.ExecutablePath -ieq $venvPython
} | ForEach-Object {
    [void]$pids.Add([int]$_.ProcessId)
}

if ($pids.Count -eq 0) {
    Write-Host 'Marketing Bot is not running.'
    exit 0
}

foreach ($serverPid in $pids) {
    $proc = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    if ($proc.ProcessName -notlike 'python*') {
        Write-Host "Port $appPort is held by $($proc.ProcessName) (PID $serverPid); refusing to stop it."
        exit 1
    }
    Write-Host "Stopping $($proc.ProcessName) PID $serverPid (and its children)..."
    taskkill /PID $serverPid /T /F 2>$null | Out-Null
}

Start-Sleep -Milliseconds 1200

if (Get-NetTCPConnection -State Listen -LocalPort $appPort -ErrorAction SilentlyContinue) {
    Write-Host "Port $appPort is still in use."
    exit 1
}

Write-Host 'Stopped. You can start Marketing Bot again.'
exit 0
