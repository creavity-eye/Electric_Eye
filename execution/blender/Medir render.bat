@echo off
rem Medir render · Electric Eye (Blender): 3 fotogramas representativos (despegue, captura del Super Heavy, vista alta)
rem en «borrador» y «final» (EEVEE) y 1 en «heroe» (Cycles OptiX), 1080p. Escribe s/fotograma, VRAM pico y estimación
rem del reel completo en OUTPUTS\render-cine\benchmark.txt.
setlocal
chcp 65001 >nul
set "PAQ=%~dp0"
if not "%~1"=="" set "PAQ=%~f1"
if "%PAQ:~-1%"=="\" set "PAQ=%PAQ:~0,-1%"
set "RAIZ=E:\ELECTRIC EYE MEJORA\OUTPUTS\render-cine"
if not exist "E:\" set "RAIZ=%USERPROFILE%\Videos\render-cine"
if not exist "%RAIZ%" mkdir "%RAIZ%"
set "INF=%RAIZ%\benchmark.txt"
echo === %DATE% %TIME% · %PAQ% >> "%INF%"
call "%PAQ%\Render cine.bat" "%PAQ%" --perfil borrador --tiempos 12,31,40 --informe "%INF%"
call "%PAQ%\Render cine.bat" "%PAQ%" --perfil final --tiempos 12,31,40 --informe "%INF%"
call "%PAQ%\Render cine.bat" "%PAQ%" --perfil heroe --muestras 128 --tiempos 12 --informe "%INF%"
type "%INF%"
pause
