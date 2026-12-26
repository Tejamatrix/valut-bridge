@echo off
setlocal
cd /d "%~dp0"
title MomSafe - Fictional data development
echo MomSafe product foundation - DO NOT enter real patient details.
where node >nul 2>&1
if errorlevel 1 goto missingnode
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 goto missingnode
if not exist ".venv\Scripts\python.exe" (
 where py >nul 2>&1
 if errorlevel 1 (
  python -m venv .venv
 ) else (
  py -3 -m venv .venv
 )
 if errorlevel 1 goto fail
)
set "MOMSAFE_PYTHON=%CD%\.venv\Scripts\python.exe"
if not exist ".local\python-installed" (
 "%MOMSAFE_PYTHON%" -m pip install -r requirements.txt
 if errorlevel 1 goto fail
 if not exist ".local" mkdir ".local"
 echo installed> ".local\python-installed"
)
if not exist "infra\node_modules\embedded-postgres" (
 call npm ci --prefix infra
 if errorlevel 1 goto fail
)
node infra\start-local.mjs
if errorlevel 1 goto fail
exit /b 0
:missingnode
echo Install Node.js 22 or newer, then double-click this file again.
goto fail
:fail
echo MomSafe did not start. Check the error above. Python 3.11+ and Node 22+ are required.
pause
exit /b 1
