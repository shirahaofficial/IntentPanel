@echo off
setlocal
chcp 65001 >nul
set "IP_SCRIPT=%~dp0scripts\panel.mjs"
set "IP_PROJECT=%~1"
cd /d "%~dp0"
echo IntentPanel - 请选择 Codex 项目文件夹 / Choose your project folder
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -STA -Command "$ErrorActionPreference='Stop'; $node=(Get-Command node.exe -CommandType Application | Select-Object -First 1).Source; $folder=$env:IP_PROJECT; if(!$folder){Add-Type -AssemblyName System.Windows.Forms; $picker=New-Object System.Windows.Forms.FolderBrowserDialog; $picker.Description='IntentPanel - 选择项目根目录 / Select project folder'; $picker.ShowNewFolderButton=$false; if($picker.ShowDialog() -ne 'OK'){exit 0}; $folder=$picker.SelectedPath}; if(!(Test-Path -LiteralPath $folder -PathType Container)){throw 'Project folder not found'}; Set-Location -LiteralPath $folder; $url=(& $node $env:IP_SCRIPT start); if($LASTEXITCODE -or $url -notmatch '^http://127\.0\.0\.1:\d+/#[a-f0-9]{48}$'){throw 'Unable to start IntentPanel'}; Start-Process -FilePath $url"
if errorlevel 1 (
  echo 打开失败，请检查 Node.js 和项目文件夹权限。Check Node.js and folder permissions.
  pause
  exit /b 1
)
exit /b 0
