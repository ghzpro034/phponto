@echo off
title Ponto - Banco de horas
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando dependencias pela primeira vez...
  call npm install --no-fund --no-audit
)

echo Preparando o app...
call npm run build --silent
if errorlevel 1 (
  echo Falha ao compilar o app.
  pause
  exit /b 1
)

node server.js --abrir
pause
