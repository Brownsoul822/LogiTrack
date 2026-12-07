@echo off
setlocal
cd /d "%~dp0"
title LogiTrack Local Server
where node >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js LTS version 22 or later: https://nodejs.org/en/download
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>20||(a===20&&b>=19)?0:1)"
if errorlevel 1 (
  echo Node.js 20.19 or newer is required. Node.js 22 LTS is recommended.
  pause
  exit /b 1
)
node -e "require('express');require('mongoose');require('bcryptjs');require('jsonwebtoken')" >nul 2>&1
if errorlevel 1 (
  echo Installing dependencies. Internet connection is required for this step.
  call npm ci
  if errorlevel 1 (
    echo Installation failed. Check your internet connection.
    pause
    exit /b 1
  )
)
if /I "%~1"=="both" (
  set LOGITRACK_ENTRY=both
) else (
  set LOGITRACK_ENTRY=customer
)
set LOGITRACK_MODE=account
set PORT=3000
set LOGITRACK_DATA_FILE=
node launch.js
pause
