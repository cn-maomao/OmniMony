@echo off
setlocal
cd /d "%~dp0"
echo [OmniMony] Starting Multi-OS Mobile Studio on Windows...
if not exist "node_modules" (
  echo [OmniMony] Installing workspace dependencies...
  call npm install
)
if not exist "server\dist\index.js" call npm run build:server
if not exist "web\dist\index.html" call npm run build:web

if "%1"=="--web" (
  echo [OmniMony] Launching Web Studio on http://localhost:8787
  start "" http://localhost:8787
  call npm run start
) else (
  echo [OmniMony] Launching Windows Desktop Client...
  call npm run desktop:dev
)
