@echo off
setlocal
cd /d "%~dp0"
echo [OmniMony] Starting Multi-OS Mobile Studio on Windows...
if not exist "node_modules" (
  echo [OmniMony] Installing workspace dependencies...
  call npm install --no-audit --no-fund
  if errorlevel 1 exit /b 1
)
if not exist "server\dist\index.js" (
  call npm run build:server
  if errorlevel 1 exit /b 1
)
if not exist "web\dist\index.html" (
  call npm run build:web
  if errorlevel 1 exit /b 1
)

if "%1"=="--web" (
  echo [OmniMony] Launching Web Studio on http://localhost:8787
  start "" http://localhost:8787
  call npm run start
  exit /b %errorlevel%
)

echo [OmniMony] Ensuring Windows Electron runtime...
call npm --workspace=@omnimony/desktop run ensure-electron
if errorlevel 1 (
  echo [OmniMony] Electron unavailable; falling back to Browser Web Studio on http://localhost:8787
  start "" http://localhost:8787
  call npm run start
  exit /b %errorlevel%
)

echo [OmniMony] Launching Windows Desktop Client...
call npm run desktop:dev
exit /b %errorlevel%
