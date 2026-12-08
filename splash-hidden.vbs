' Launch the splash so its PowerShell console is hidden from the moment it is
' created. `start "" powershell -WindowStyle Hidden` (the previous approach)
' still shows the console briefly - or, on some machines, for the whole splash.
' WScript's window style 0 maps to SW_HIDE at process creation, so nothing flashes.
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
dq = Chr(34)

shell.Run dq & "powershell.exe" & dq & " -NoProfile -STA -ExecutionPolicy Bypass -File " & dq & root & "\splash.ps1" & dq, 0, False
