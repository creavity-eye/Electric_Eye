@echo off
rem Circuito de prueba en el PC (Electric Eye): instala la tarea programada que atiende las peticiones de la nube.
rem Uso: "Instalar circuito.bat" [ruta del repo]   (por defecto C:\electric-eye)
chcp 65001 >nul
set "REPO=%~1"
if "%REPO%"=="" set "REPO=C:\electric-eye"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ejecutor.ps1" -Instalar -Repo "%REPO%"
if errorlevel 1 (echo La instalacion fallo. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ejecutor.ps1" -Estado
pause
