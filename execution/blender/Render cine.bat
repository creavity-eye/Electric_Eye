@echo off
rem Render cine (Blender) · Electric Eye
rem Uso: "Render cine.bat" [paquete] [--perfil borrador^|final] [--muestras 256] [--tiempos 12,31] [--escala 50] [--cpu]
rem Sin paquete usa la carpeta de este .bat. Salida: E:\ELECTRIC EYE MEJORA\OUTPUTS\render-cine\<proyecto>\
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
set "PAQ=%~dp0"
if not "%~1"=="" if exist "%~1\escena.json" (set "PAQ=%~f1" & shift)
if "%PAQ:~-1%"=="\" set "PAQ=%PAQ:~0,-1%"
set "ARGS="
:mas
if "%~1"=="" goto fin_args
set "ARGS=!ARGS! %1"
shift
goto mas
:fin_args
for %%I in ("%PAQ%") do set "NOMBRE=%%~nxI"
set "RAIZ=E:\ELECTRIC EYE MEJORA\OUTPUTS\render-cine"
if not exist "E:\" set "RAIZ=%USERPROFILE%\Videos\render-cine"
set "SALIDA=%RAIZ%\%NOMBRE%"
if not exist "%SALIDA%" mkdir "%SALIDA%"

rem Blender: variable BLENDER, PATH o la versión más nueva en Program Files / Steam
set "BL=%BLENDER%"
if not defined BL for /f "delims=" %%B in ('where blender.exe 2^>nul') do if not defined BL set "BL=%%B"
if not defined BL for /f "delims=" %%D in ('dir /b /ad /o-n "%ProgramFiles%\Blender Foundation" 2^>nul') do if not defined BL if exist "%ProgramFiles%\Blender Foundation\%%D\blender.exe" set "BL=%ProgramFiles%\Blender Foundation\%%D\blender.exe"
if not defined BL if exist "%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe" set "BL=%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe"
if not defined BL (
  echo No encuentro blender.exe. Instala Blender 4.2 o posterior ^(blender.org^) o define BLENDER=ruta\blender.exe
  pause & exit /b 1
)
echo Blender: %BL%
echo Paquete: %PAQ%
echo Salida : %SALIDA%
"%BL%" -b --factory-startup -noaudio -P "%PAQ%\escena_blender.py" -- "%PAQ%" --salida "%SALIDA%" %ARGS%
if errorlevel 1 (echo El render falló. & pause & exit /b 1)
where ffmpeg >nul 2>nul && (
  ffmpeg -y -loglevel error -framerate 30 -pattern_type sequence -start_number 0 -i "%SALIDA%\f%%05d.png" -c:v libx264 -crf 16 -pix_fmt yuv420p "%SALIDA%\%NOMBRE%.mp4" 2>nul
  if exist "%SALIDA%\%NOMBRE%.mp4" echo Vídeo: %SALIDA%\%NOMBRE%.mp4
)
echo Listo: %SALIDA%
start "" "%SALIDA%"
endlocal
