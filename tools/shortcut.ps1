$ErrorActionPreference = 'Stop'
$programs = [Environment]::GetFolderPath('Programs')
if (!$programs) { throw 'No Start menu' }
$link = Join-Path $programs 'IntentPanel.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
$exists = Test-Path -LiteralPath $link
if ($exists -and ($shortcut.TargetPath -ne $env:IP_TARGET -or $shortcut.Description -ne 'IntentPanel - Open requirements panel')) {
  throw 'Existing shortcut preserved'
}
if ($env:IP_ACTION -eq 'uninstall') {
  if ($exists) { Remove-Item -LiteralPath $link }
  exit 0
}
if ($env:IP_ACTION -eq 'install' -and !$exists) {
  $shortcut.TargetPath = $env:IP_TARGET
  $shortcut.WorkingDirectory = Split-Path -LiteralPath $env:IP_TARGET
  $shortcut.Description = 'IntentPanel - Open requirements panel'
  $shortcut.Save()
}
if (!(Test-Path -LiteralPath $link) -or !(Test-Path -LiteralPath $env:IP_TARGET)) { exit 1 }
