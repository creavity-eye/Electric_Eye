# Render de prueba en el PC del usuario, con el estado a la vista y subido a GitHub (rama wip/revision-pc).
# UN SOLO COMANDO (PowerShell normal de Windows, 5.1 o mas nuevo):
#   powershell -ExecutionPolicy Bypass -File C:\electric-eye\scripts\pc\render-revision.ps1
# Que hace:
#   1. Cierra SOLO nuestros servidores (lo que escucha en los puertos 5174/5175 y es node) y los navegadores ocultos que
#      abrio el render (Edge/Chrome con perfil temporal de Playwright). Nunca cierra programas del usuario (Brave, Edge...).
#   2. git pull, arranca el servidor (registro en salidas\servidor-AAAAMMDD-HHMM.log) y encarga el render del reel.
#   3. Cada 30 s imprime el avance; cada ~2 min imprime salidas\estado-render.txt y lo sube a wip/revision-pc
#      (revisiones\<sello>\estado.txt) para que se vea desde la nube.
#   4. Al terminar sube registro, estado, hojas de contacto e informe, y escribe UNA linea final:
#        LISTO en X min -> ruta del MP4 | juez: APROBADO/RECHAZADO      o      FALLO: motivo -> que hacer
#      (el juez es scripts\pc\juez-revision.ps1: sonda.json, ficha y hoja del MP4 en la misma revision)
# Si se corta (PC reiniciado, ventana cerrada), volver a lanzarlo: el render sigue desde las piezas guardadas.
param(
  [string]$Repo = 'C:\electric-eye',
  [string]$Proyecto = 'scripts\cine-graficos\proyectos\necocli-iss.16x9.json',
  [int]$MinutosMaximo = 90
)
$ErrorActionPreference = 'Continue'
$sello = Get-Date -Format 'yyyyMMdd-HHmm'
$web = 'http://127.0.0.1:5174'
$final = $null

function Escribir([string]$texto) { Write-Host $texto }

function Reintentar([scriptblock]$bloque, [int]$veces = 3) {
  for ($i = 1; $i -le $veces; $i++) {
    & $bloque
    if ($LASTEXITCODE -eq 0) { return $true }
    Start-Sleep -Seconds (5 * $i)
  }
  return $false
}

if (-not (Test-Path $Repo)) { Escribir "FALLO: no existe la carpeta $Repo -> pasa la ruta del repositorio con -Repo"; exit 1 }
Set-Location $Repo

# ---- 1. Solo nuestros servidores y los navegadores ocultos del render ----
$conexiones = Get-NetTCPConnection -LocalPort 5174, 5175 -State Listen -ErrorAction SilentlyContinue
$propios = @($conexiones | Select-Object -ExpandProperty OwningProcess -Unique)
foreach ($procId in $propios) {
  $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if ($proc -and $proc.ProcessName -eq 'node') {
    Escribir ('Cierro el servidor viejo de Electric Eye (node, PID {0})' -f $procId)
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
  } elseif ($proc) {
    Escribir ('AVISO: el puerto 5174/5175 lo usa {0} (PID {1}); no es nuestro y no lo cierro.' -f $proc.ProcessName, $procId)
  }
}
# Navegadores del render que quedaron huerfanos: solo los de perfil temporal de Playwright (nunca el Edge/Brave del usuario).
$huerfanos = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
  ($_.Name -eq 'msedge.exe' -or $_.Name -eq 'chrome.exe') -and $_.CommandLine -and $_.CommandLine -match 'playwright_chromiumdev_profile'
})
foreach ($h in $huerfanos) {
  if ($h) { Stop-Process -Id $h.ProcessId -Force -ErrorAction SilentlyContinue }
}
if ($huerfanos.Count -gt 0) { Escribir ('Cerrados {0} procesos de navegadores ocultos de renders anteriores.' -f $huerfanos.Count) }
Start-Sleep -Seconds 2

# ---- 2. Actualizar ----
git pull --ff-only
if ($LASTEXITCODE -ne 0) { Escribir 'AVISO: git pull no pudo actualizar; sigo con la version que hay.' }
$commit = (git rev-parse --short HEAD)

# Equipo: tarjetas graficas y memoria. En portatiles con dos tarjetas, Windows decide por programa: se pide la potente
# (NVIDIA) para Edge y Chrome (preferencia de Windows "Alto rendimiento"; solo cambia que tarjeta usan, se deshace en
# Configuracion > Sistema > Pantalla > Graficos).
$gpus = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
$cpu = (Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1).Name
$libre0 = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
Escribir ('Equipo: {0} | GPU: {1} | RAM libre {2:N1} GB | commit {3}' -f $cpu, ($gpus -join ' / '), $libre0, $commit)
if (($gpus -join ' ') -match 'NVIDIA') {
  $claveGpu = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'
  if (-not (Test-Path $claveGpu)) { New-Item -Path $claveGpu -Force | Out-Null }
  $navegadores = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
  )
  foreach ($exe in $navegadores) {
    if (Test-Path $exe) { New-ItemProperty -Path $claveGpu -Name $exe -Value 'GpuPreference=2;' -PropertyType String -Force | Out-Null }
  }
  Escribir 'Edge/Chrome: preferencia de tarjeta grafica = alto rendimiento (NVIDIA).'
}
if ($libre0 -lt 8) { Escribir ('AVISO: solo {0:N1} GB de RAM libres. Cierra pestanas de Brave que no uses: el render abrira menos paginas.' -f $libre0) }

# ---- 3. Servidor ----
New-Item -ItemType Directory -Force -Path "$Repo\salidas" | Out-Null
$log = "$Repo\salidas\servidor-$sello.log"
$estadoArchivo = "$Repo\salidas\estado-render.txt"
$env:EE_SIN_NAVEGADOR = '1'
Start-Process cmd -ArgumentList '/c', "npm run iniciar > `"$log`" 2>&1" -WorkingDirectory $Repo -WindowStyle Minimized | Out-Null
$ok = $false
for ($i = 0; $i -lt 120 -and -not $ok; $i++) {
  Start-Sleep -Seconds 2
  try { Invoke-RestMethod "$web/api/render/cola" -TimeoutSec 3 | Out-Null; $ok = $true } catch { }
}

# Copia aparte para subir el estado (no toca la carpeta de trabajo).
$remoto = git remote get-url origin
$tmp = Join-Path $env:TEMP "ee-revision-$sello"
git clone -q --depth 1 --branch wip/revision-pc $remoto $tmp 2>$null
if (-not (Test-Path "$tmp\.git")) {
  git clone -q --depth 1 $remoto $tmp
  Push-Location $tmp; git checkout -q -b wip/revision-pc; Pop-Location
}
$dest = Join-Path $tmp "revisiones\$sello"
New-Item -ItemType Directory -Force -Path $dest | Out-Null

function Subir([string]$mensaje) {
  Push-Location $tmp
  git add -A revisiones 2>$null
  git commit -q -m $mensaje 2>$null | Out-Null
  $subido = Reintentar { git push -q origin HEAD:wip/revision-pc 2>$null }
  if (-not $subido) {
    git pull -q --rebase origin wip/revision-pc 2>$null
    $subido = Reintentar { git push -q origin HEAD:wip/revision-pc 2>$null }
  }
  Pop-Location
  if (-not $subido) { Escribir 'AVISO: no pude subir el estado a GitHub (sin red?); sigo con el render.' }
}

function CopiarEstado {
  if (Test-Path $estadoArchivo) { Copy-Item $estadoArchivo "$dest\estado.txt" -Force }
  if (Test-Path $log) { Copy-Item $log "$dest\servidor.log" -Force -ErrorAction SilentlyContinue }
}

$e = $null; $id = $null; $ini = Get-Date; $muestras = @()
if (-not $ok) {
  $final = 'FALLO: el servidor no arranco en 4 min -> abre ' + $log + ' y mira el ultimo error (falta npm/node o dist/?).'
} else {
  # ---- 4. Encargar el render ----
  $p = Get-Content (Join-Path $Repo $Proyecto) -Raw -Encoding UTF8
  # perfil: la pagina 1 mide cuanto cuesta cada paso del fotograma (sale en el registro, en el estado y en informe.json).
  $body = '{"anchoCss":960,"perfil":true,"proyecto":' + $p + '}'
  try {
    $t = Invoke-RestMethod "$web/api/render" -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 60
    $id = $t.id
    if ($t.yaEnMarcha) { Escribir "El mismo render ya estaba en marcha (reanudado tras el reinicio): lo sigo ($id)." }
    else { Escribir "Render encargado ($id). Estimacion previa: $($t.estimado.texto)" }
  } catch {
    $final = 'FALLO: el servidor no acepto el encargo (' + $_.Exception.Message + ') -> mira ' + $log
  }
  $sinRespuesta = 0; $ultimaSubida = Get-Date; $ultimaImpresion = Get-Date
  while ($id -and -not $final) {
    Start-Sleep -Seconds 30
    try {
      $e = Invoke-RestMethod "$web/api/render/estado?id=$id" -TimeoutSec 15
      $sinRespuesta = 0
    } catch {
      $sinRespuesta++
      Escribir ('El servidor no responde ({0}/6)...' -f $sinRespuesta)
      if ($sinRespuesta -ge 6) { $final = 'FALLO: el servidor dejo de responder 3 min -> vuelve a lanzar este comando: el render sigue desde las piezas guardadas. Registro: ' + $log }
      continue
    }
    $libre = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB
    $quedan = 'calculando'
    if ($null -ne $e.restante) { $quedan = ('{0:N0} min' -f ($e.restante / 60)) }
    $fps = '?'
    if ($null -ne $e.fps) { $fps = ('{0:N2}' -f $e.fps) }
    $linea = '{0:hh\:mm\:ss} | {1} | {2}/{3} | {4} fps | quedan {5} | RAM libre {6:N1} GB' -f ((Get-Date) - $ini), $e.fase, $e.hecho, $e.total, $fps, $quedan, $libre
    Escribir $linea
    $muestras += $linea
    if (((Get-Date) - $ultimaImpresion).TotalSeconds -ge 115 -and (Test-Path $estadoArchivo)) {
      Escribir '------------------------------------------------------------'
      Get-Content $estadoArchivo -Encoding UTF8 | ForEach-Object { Escribir $_ }
      Escribir '------------------------------------------------------------'
      $ultimaImpresion = Get-Date
    }
    if (((Get-Date) - $ultimaSubida).TotalSeconds -ge 115) {
      CopiarEstado
      Subir ("Estado del render $sello ({0}/{1}, {2})" -f $e.hecho, $e.total, $e.fase)
      $ultimaSubida = Get-Date
    }
    if ($e.fase -eq 'listo') {
      $final = ('LISTO en {0:N0} min -> {1}' -f ((Get-Date) - $ini).TotalMinutes, $e.ruta)
    } elseif ($e.fase -eq 'error') {
      $final = 'FALLO: ' + $e.error + ' -> vuelve a lanzar este comando: sigue desde las piezas guardadas (estado en ' + $estadoArchivo + ')'
    } elseif ($e.fase -eq 'cancelado') {
      $final = 'FALLO: el render se cancelo -> vuelve a lanzar este comando si no lo cancelaste tu.'
    } elseif (((Get-Date) - $ini).TotalMinutes -gt $MinutosMaximo) {
      $final = ('FALLO: pasaron {0} min sin terminar ({1}/{2}) -> el render sigue en el servidor; mira {3}' -f $MinutosMaximo, $e.hecho, $e.total, $estadoArchivo)
    }
  }
}

# ---- 5. Revision final a GitHub ----
$dur = (Get-Date) - $ini
CopiarEstado
@(
  "commit: $commit", "proyecto: $Proyecto", "id: $id", "fase: $($e.fase)", "error: $($e.error)", "aviso: $($e.aviso)",
  "fotogramas: $($e.hecho)/$($e.total)", ('duracion: {0:hh\:mm\:ss}' -f $dur), "video: $($e.ruta)", "MB: $($e.mb)",
  "tarjeta del render: $($e.tarjeta)", ('RAM libre al empezar: {0:N1} GB' -f $libre0), "CPU: $cpu", "GPU: $($gpus -join ' / ')",
  "resultado: $final", '', 'muestras:') + $muestras | Set-Content "$dest\resumen.txt" -Encoding UTF8
if ($e.ruta -and (Test-Path $e.ruta)) {
  $rev = Join-Path (Split-Path $e.ruta) ('Revisi' + [char]0x00F3 + 'n\' + [IO.Path]::GetFileNameWithoutExtension($e.ruta))
  if (Test-Path $rev) { Get-ChildItem $rev -File | Copy-Item -Destination $dest }
  # Con que DATOS se pinto el mar (17-11: el render 1129 uso el respaldo de AWS sin GEBCO local y se culpo a la GPU).
  try {
    $inf0 = Join-Path $rev 'informe.json'
    if (Test-Path $inf0) {
      $b = (Get-Content $inf0 -Raw -Encoding UTF8 | ConvertFrom-Json).batimetria
      if ($b) { "batimetria (teselas): gebco=$($b.gebco) noaa=$($b.noaa) aws=$($b.aws) madre=$($b.madre) nada=$($b.nada)" | Add-Content "$dest\resumen.txt" -Encoding UTF8 }
    }
  } catch { }
  # Fotogramas a tamano completo de los segundos de scripts\pc\fotogramas-revision.txt (lo que la GPU del usuario pinta
  # distinto que SwiftShader: las hojas de 192 px no bastan para ver un defecto de teselas). Opcional: si algo falla, sigue.
  # 17-11: la carpeta Fotogramas de la revision trae los fotogramas REDUCIDOS a 640 px (render 1129: la cuadricula del golfo
  # no se podia medir). Con ffmpeg se sacan del MP4 a su tamano real (1920x1080); sin ffmpeg, la copia reducida lo avisa.
  try {
    $lista = Join-Path $Repo 'scripts\pc\fotogramas-revision.txt'
    $fdir = Join-Path $rev 'Fotogramas'
    $ffmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
    if ((Test-Path $lista) -and $ffmpeg) {
      New-Item -ItemType Directory -Force -Path "$dest\fotogramas" | Out-Null
      foreach ($l in Get-Content $lista -Encoding UTF8) {
        $l = ($l -split '#')[0].Trim()
        if (-not $l) { continue }
        $t = [double]::Parse($l, [Globalization.CultureInfo]::InvariantCulture)
        $ss = $t.ToString('0.000', [Globalization.CultureInfo]::InvariantCulture)
        $sal = ("$dest\fotogramas\t{0:000.0}.jpg" -f $t).Replace(',', '.')
        & $ffmpeg.Source -v error -y -ss $ss -i $e.ruta -frames:v 1 -q:v 2 $sal
      }
      'fotogramas de revision: del MP4 a tamano completo (ffmpeg)' | Out-File "$dest\juez.log" -Append -Encoding UTF8
    } elseif ((Test-Path $lista) -and (Test-Path $fdir)) {
      'fotogramas de revision: SIN ffmpeg, copia REDUCIDA de la revision (no sirve para medir teselas)' | Out-File "$dest\juez.log" -Append -Encoding UTF8
      $fps = 30
      $inf = Join-Path $rev 'informe.json'
      if (Test-Path $inf) { $j = Get-Content $inf -Raw -Encoding UTF8 | ConvertFrom-Json; if ($j.hojas.fps) { $fps = [double]$j.hojas.fps } }
      $fs = @(Get-ChildItem $fdir -File | Sort-Object Name)
      New-Item -ItemType Directory -Force -Path "$dest\fotogramas" | Out-Null
      foreach ($l in Get-Content $lista -Encoding UTF8) {
        $l = ($l -split '#')[0].Trim()
        if (-not $l) { continue }
        $t = [double]::Parse($l, [Globalization.CultureInfo]::InvariantCulture)
        $i = [int][Math]::Round($t * $fps)
        if ($i -ge 0 -and $i -lt $fs.Count) {
          Copy-Item $fs[$i].FullName ("$dest\fotogramas\t{0:000.0}{1}" -f $t, $fs[$i].Extension).Replace(',', '.') -Force
        }
      }
    }
  } catch { "fotogramas de revision: $($_.Exception.Message)" | Out-File "$dest\juez.log" -Append -Encoding UTF8 }
}
# Juez de entrega sobre el MP4 (sonda.json sin ffmpeg; ficha y hoja si el PC tiene Python y ffmpeg). Su veredicto va en la
# linea final. Sin Python/ffmpeg no hay veredicto local: la sonda se sube y se juzga en la nube.
$veredicto = 'sin MP4'
if ($e.ruta -and (Test-Path $e.ruta)) {
  $juez = Join-Path $Repo 'scripts\pc\juez-revision.ps1'
  if (Test-Path $juez) {
    & $juez -Repo $Repo -Mp4 $e.ruta -Dest $dest -Proyecto $Proyecto
    $veredicto = 'sin veredicto local (sin Python/ffmpeg; sonda.json subida, se juzga en la nube)'
    if (Test-Path "$dest\juez.log") {
      $v = Select-String -Path "$dest\juez.log" -Pattern 'Juez de entrega: (APROBADO|RECHAZADO)' | Select-Object -Last 1
      if ($v) { $veredicto = $v.Matches[0].Groups[1].Value }
    }
  } else {
    $veredicto = 'sin juez (falta scripts\pc\juez-revision.ps1)'
  }
}
if ($final -and $final.StartsWith('LISTO')) { $final = $final + ' | juez: ' + $veredicto }
Subir "Revision automatica del render $sello ($($e.fase), commit $commit)"
Escribir "Revision subida a wip/revision-pc/revisiones/$sello"
Escribir ''
Escribir $final
