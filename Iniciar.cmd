@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto requisitos
where npm.cmd >nul 2>nul
if errorlevel 1 goto requisitos
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 goto requisitos
if /i "%~1"=="setup" goto configurar
if not exist node_modules goto configurar
goto iniciar

:configurar
echo Instalando dependencias de CercaPuno...
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto error
call npm.cmd run setup
if errorlevel 1 goto error
if /i "%~1"=="setup" (
  echo Listo. Abre 01-Iniciar.cmd para iniciar CercaPuno.
  pause
  exit /b 0
)

:iniciar
call npm.cmd run build
if errorlevel 1 goto error
call npm.cmd run local -- --open
if errorlevel 1 goto error
exit /b 0

:requisitos
echo Instala Node.js 24 con npm. Cierra y vuelve a abrir esta ventana.
:error
echo Revisa los mensajes anteriores y README.md. Conserva .env y .runtime.
pause
exit /b 1
