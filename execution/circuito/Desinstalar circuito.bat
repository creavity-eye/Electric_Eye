@echo off
rem Circuito de prueba en el PC (Electric Eye): quita la tarea programada, el codigo y los arboles de trabajo.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ejecutor.ps1" -Desinstalar
pause
