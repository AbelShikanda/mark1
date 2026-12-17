# Creates (or refreshes) a Windows Desktop shortcut for Marketing Bot.
# The shortcut uses the project's hidden launcher, so it opens the same splash
# and dashboard as a normal cold start, without leaving a console window around.
[CmdletBinding()]
param(
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $root 'launch-hidden.vbs'
$runBat = Join-Path $root 'run.bat'
$icon = Join-Path $root 'frontend\public\icons\favicon.ico'
$desktop = [Environment]::GetFolderPath('Desktop')

if (-not (Test-Path -LiteralPath $desktop)) {
    throw "Could not find the Desktop folder."
}
if (-not (Test-Path -LiteralPath $runBat)) {
    throw "run.bat was not found in $root"
}

$target = $runBat
$arguments = ''
if (Test-Path -LiteralPath $launcher) {
    $wscript = Join-Path $env:WINDIR 'System32\wscript.exe'
    if (Test-Path -LiteralPath $wscript) {
        $target = $wscript
        $arguments = "`"$launcher`""
    }
}

$shortcutPath = Join-Path $desktop 'Marketing Bot.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $target
$shortcut.Arguments = $arguments
$shortcut.WorkingDirectory = $root
$shortcut.Description = 'Open Marketing Bot - WhatsApp campaign command centre'
if (Test-Path -LiteralPath $icon) {
    $shortcut.IconLocation = "$icon,0"
}
$shortcut.Save()

if (-not $Quiet) {
    Write-Host "Desktop shortcut ready: $shortcutPath"
    Write-Host 'Double-click "Marketing Bot" on your desktop to open the dashboard.'
}
