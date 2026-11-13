# Render de prueba automatico en el PC del usuario y subida de la revision a GitHub (rama wip/revision-pc).
# Uso (una sola linea, en PowerShell normal, no dentro de Claude Code):
#   powershell -ExecutionPolicy Bypass -File C:\electric-eye\scripts\pc\render-revision.ps1
# Hace: cierra el servidor viejo, git pull, arranca el servidor con su registro en salidas\servidor-AAAAMMDD-HHMM.log,
# encarga el render del reel de prueba, sigue el avance y, al terminar (bien o mal), sube a wip/revision-pc:
# registro del servidor, estado final, RAM/GPU del equipo, informe y hojas de contacto (sin los fotogramas sueltos).
param(
  [string]$Repo = 'C:\electric-eye',
  [string]$Proyecto = 'scripts\cine-graficos\proyectos\necocli-iss.16x9.json'
)
$ErrorActionPreference = 'Continue'
Set-Location $Repo
$sello = Get-Date -Format 'yyyyMMdd-HHmm'
Get-NetTCPConnection -LocalPort 5174,5175 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Start-Sleep 2
git pull
$commit = (git rev-parse --short HEAD)
New-Item -ItemType Directory -Force -Path "$Repo\salidas" | Out-Null
$log = "$Repo\salidas\servidor-$sello.log"
$srv = Start-Process cmd -ArgumentList '/c', "npm run iniciar > `"$log`" 2>&1" -WorkingDirectory $Repo -WindowStyle Minimized -PassThru
$ok = $false
for ($i = 0; $i -lt 120 -and -not $ok; $i++) { Start-Sleep 2; try { Invoke-RestMethod http://127.0.0.1:5174/api/render/cola -TimeoutSec 3 | Out-Null; $ok = $true } catch {} }
$libre0 = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
$e = $null; $id = $null; $ini = Get-Date; $muestras = @()
if ($ok) {
  $p = Get-Content (Join-Path $Repo $Proyecto) -Raw -Encoding UTF8
  $body = '{"anchoCss":960,"proyecto":' + $p + '}'
  $t = Invoke-RestMethod http://127.0.0.1:5174/api/render -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
  $id = $t.id
  do {
    Start-Sleep 30
    try { $e = Invoke-RestMethod "http://127.0.0.1:5174/api/render/estado?id=$id" -TimeoutSec 10 } catch { $e = [pscustomobject]@{fase = 'error'; error = 'el servidor dejo de responder'} }
    $libre = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
    $linea = '{0:hh\:mm\:ss} | {1} | {2}/{3} | quedan ~{4} s | RAM libre {5:N1} GB' -f ((Get-Date) - $ini), $e.fase, $e.hecho, $e.total, $e.restante, $libre
    $linea; $muestras += $linea
  } while ($e.fase -notin 'listo', 'error', 'cancelado')
}
$dur = (Get-Date) - $ini
# Revision a GitHub en una copia aparte (no toca tu carpeta de trabajo).
$remoto = git remote get-url origin
$tmp = Join-Path $env:TEMP "ee-revision-$sello"
git clone --depth 1 --branch wip/revision-pc $remoto $tmp 2>$null
if (-not (Test-Path $tmp)) { git clone --depth 1 $remoto $tmp; Push-Location $tmp; git checkout -b wip/revision-pc; Pop-Location }
$dest = Join-Path $tmp "revisiones\$sello"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
if (Test-Path $log) { Copy-Item $log "$dest\servidor.log" }
$gpu = (Get-CimInstance Win32_VideoController | ForEach-Object Name) -join ' / '
@(
  "commit: $commit", "proyecto: $Proyecto", "id: $id", "fase: $($e.fase)", "error: $($e.error)", "aviso: $($e.aviso)",
  "fotogramas: $($e.hecho)/$($e.total)", ('duracion: {0:hh\:mm\:ss}' -f $dur), "video: $($e.ruta)", "MB: $($e.mb)",
  ('RAM libre al empezar: {0:N1} GB' -f $libre0), "CPU: $((Get-CimInstance Win32_Processor).Name)", "GPU: $gpu", '', 'muestras:') + $muestras |
  Set-Content "$dest\estado.txt" -Encoding UTF8
if ($e.ruta -and (Test-Path $e.ruta)) {
  $rev = Join-Path (Split-Path $e.ruta) ('Revisi' + [char]0x00F3 + 'n\' + [IO.Path]::GetFileNameWithoutExtension($e.ruta))
  if (Test-Path $rev) { Get-ChildItem $rev -File | Copy-Item -Destination $dest }
  # Juez de entrega (.claude/skills/entrega-video/SKILL.md, paso 5): sonda del MP4 con node (sin ffmpeg) y, si hay Python con
  # numpy/Pillow/scipy y ffmpeg, la ficha con veto y las hojas para mirar. Todo opcional: si falta algo, se anota y se sigue.
  node "$Repo\scripts\qa\sonda-mp4.mjs" $e.ruta "$dest\sonda.json" 2>&1 | Out-File "$dest\juez.log" -Encoding UTF8
  if ((Get-Command python -ErrorAction SilentlyContinue) -and (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
    python "$Repo\execution\juez_entrega.py" --mp4 $e.ruta --proyecto (Join-Path $Repo $Proyecto) --salida "$dest\juez" 2>&1 |
      Out-File "$dest\juez.log" -Append -Encoding UTF8
    Remove-Item "$dest\juez\fotogramas" -Recurse -Force -ErrorAction SilentlyContinue
  } else { 'juez: sin python o ffmpeg en este PC; se juzga la sonda en la nube (juez_entrega.py --sonda)' | Out-File "$dest\juez.log" -Append -Encoding UTF8 }
}
Push-Location $tmp
git add -A
git commit -q -m "Revision automatica del render $sello ($($e.fase), commit $commit)"
git push -q origin wip/revision-pc
Pop-Location
"FIN: $($e.fase) en {0:hh\:mm\:ss} | $($e.ruta) $($e.error) | revision subida a wip/revision-pc/revisiones/$sello" -f $dur
