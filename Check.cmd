@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请安装 Node.js LTS / Install Node.js LTS https://nodejs.org/
  if not defined INTENTPANEL_TEST pause
  exit /b 1
)
node tools\setup.mjs check
set "result=%errorlevel%"
if not defined INTENTPANEL_TEST pause
exit /b %result%
