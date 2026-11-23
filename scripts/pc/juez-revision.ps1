# Juez de entrega sobre el MP4 renderizado en el PC (.claude/skills/entrega-video/SKILL.md, paso 5). Lo llama
# scripts\pc\render-revision.ps1 al terminar el render, con la carpeta de la revision que sube a wip/revision-pc:
#   & "$Repo\scripts\pc\juez-revision.ps1" -Repo $Repo -Mp4 $e.ruta -Dest $dest -Proyecto $Proyecto
# Deja en -Dest: sonda.json (codec, tamano, fps, duracion, bitrate, audio, faststart; node + mediabunny, sin ffmpeg),
# juez.log y, si el PC tiene Python (numpy, Pillow, scipy) y ffmpeg, juez\ficha.md, juez\hoja.jpg y juez\mirar-NN.jpg.
# Todo es opcional: si falta algo se anota en juez.log y el render sigue subiendose igual.
param(
  [string]$Repo = 'C:\electric-eye',
  [Parameter(Mandatory = $true)][string]$Mp4,
  [Parameter(Mandatory = $true)][string]$Dest,
  [string]$Proyecto = 'scripts\cine-graficos\proyectos\necocli-iss.16x9.json'
)
$ErrorActionPreference = 'Continue'
# Python en Windows abre el texto en cp1252 y las flechas, signos y tildes tumbaban el juez (render 20261116-1220): UTF-8 siempre.
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
if (-not (Test-Path $Mp4)) { 'juez: no hay MP4 (' + $Mp4 + ')' | Out-File "$Dest\juez.log" -Encoding UTF8; return }
node "$Repo\scripts\qa\sonda-mp4.mjs" $Mp4 "$Dest\sonda.json" 2>&1 | Out-File "$Dest\juez.log" -Encoding UTF8
if ((Get-Command python -ErrorAction SilentlyContinue) -and (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  # Cajas del motor (textos y sujetos 3D por segundo) que el render deja en informe.json (23-11): sin ellas el juez del MP4
  # tomaba el vapor de la captura por un sujeto que crece x3,3 (render 1129, t32). La revision ya esta copiada en -Dest.
  $extra = @()
  if (Test-Path "$Dest\informe.json") { $extra = @('--cajas', "$Dest\informe.json") }
  python "$Repo\execution\juez_entrega.py" --mp4 $Mp4 --proyecto (Join-Path $Repo $Proyecto) --salida "$Dest\juez" @extra 2>&1 |
    Out-File "$Dest\juez.log" -Append -Encoding UTF8
  Remove-Item "$Dest\juez\fotogramas" -Recurse -Force -ErrorAction SilentlyContinue
} else {
  'juez: sin python o ffmpeg en este PC; la especificacion se juzga en la nube con juez_entrega.py --sonda sonda.json' |
    Out-File "$Dest\juez.log" -Append -Encoding UTF8
}
