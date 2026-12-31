@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
echo IntentPanel v0.1.1 - Uninstall for this Windows user
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js LTS from https://nodejs.org/ and retry.
  echo 请先安装 Node.js 长期支持版，再重新双击本文件。
  if not defined INTENTPANEL_TEST pause
  exit /b 1
)
node "%~dp0tools\setup.mjs" uninstall
set "result=%errorlevel%"
if not defined INTENTPANEL_TEST pause
exit /b %result%
