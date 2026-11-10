# Circuito de prueba en el PC · Electric Eye (Windows)
# Uso:
#   ejecutor.ps1 -Instalar [-Repo C:\electric-eye] [-Salidas "E:\ELECTRIC EYE MEJORA\OUTPUTS\circuito"] [-Rama wip/circuito-pc]
#   ejecutor.ps1 -Desinstalar
#   ejecutor.ps1 -Bucle        (lo lanza la tarea programada al iniciar sesión: un ciclo cada 2 min)
#   ejecutor.ps1 -UnaVez       (un ciclo ahora, para probar a mano)
#   ejecutor.ps1 -Estado
# Cada ciclo: actualiza este código desde origin/<Rama> (execution/circuito/*) y llama a ejecutor.py --una-vez.
param([switch]$Instalar, [switch]$Desinstalar, [switch]$Bucle, [switch]$UnaVez, [switch]$Estado,
      [string]$Repo = 'C:\electric-eye', [string]$Salidas = 'E:\ELECTRIC EYE MEJORA\OUTPUTS\circuito',
      [string]$Rama = 'wip/circuito-pc', [int]$Puerto = 5391, [int]$Intervalo = 120)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Tarea = 'ElectricEyeCircuito'
$Base = Join-Path $env:LOCALAPPDATA 'ElectricEyeCircuito'
$Codigo = Join-Path $Base 'codigo'
$Config = Join-Path $Base 'config.json'

function Python {
  foreach ($c in @('py', 'python', 'python3')) {
    $cmd = Get-Command $c -ErrorAction SilentlyContinue
    if ($cmd) { if ($c -eq 'py') { return @($cmd.Source, '-3') } else { return @($cmd.Source) } }
  }
  throw 'No encuentro Python 3 (py/python). Instálalo desde python.org y marca "Add to PATH".'
}

function Leer-Config {
  if (Test-Path $Config) { return Get-Content $Config -Raw -Encoding UTF8 | ConvertFrom-Json }
  throw "Sin configuración ($Config): ejecuta primero 'Instalar circuito.bat'."
}

function Actualizar-Codigo($cfg) {
  # Trae execution/circuito/* de origin/<rama> (o de main si la rama ya no existe) sin tocar el árbol del usuario.
  foreach ($r in @($cfg.rama, 'main')) {
    git -C $cfg.repo fetch -q origin "+refs/heads/${r}:refs/circuito/ejecutor" 2>$null
    if ($LASTEXITCODE -eq 0) {
      $lista = git -C $cfg.repo ls-tree --name-only refs/circuito/ejecutor execution/circuito/
      $tieneMedir = git -C $cfg.repo ls-tree --name-only refs/circuito/ejecutor execution/medir_estilo_video.py
      if (-not $lista) { continue }
      New-Item -ItemType Directory -Force -Path $Codigo | Out-Null
      foreach ($f in @($lista) + @($tieneMedir)) {
        if (-not $f -or $f -like '*/peticiones') { continue }
        $destino = Join-Path $Codigo (Split-Path $f -Leaf)
        $tmp = "$destino.nuevo"
        cmd /c "git -C `"$($cfg.repo)`" show refs/circuito/ejecutor:$f > `"$tmp`"" 2>$null
        if ($LASTEXITCODE -eq 0) { Move-Item -Force $tmp $destino } else { Remove-Item -Force $tmp -ErrorAction SilentlyContinue }
      }
      return $r
    }
  }
}

function Ciclo($cfg) {
  try { Actualizar-Codigo $cfg | Out-Null } catch { "[$(Get-Date -Format s)] no pude actualizar el código: $_" | Add-Content -Encoding UTF8 (Join-Path $cfg.salidas 'ejecutor.log') }
  $py = Python
  $a = @("$Codigo\ejecutor.py", '--repo', $cfg.repo, '--salidas', $cfg.salidas, '--puerto', "$($cfg.puerto)", '--una-vez')
  & $py[0] @($py[1..9] + $a) *>> (Join-Path $cfg.salidas 'ejecutor-consola.log')
}

if ($Instalar) {
  if (-not (Test-Path (Join-Path $Repo '.git'))) { throw "No encuentro el repo en $Repo (pasa -Repo)." }
  if ($Puerto -eq 5174) { throw 'El puerto 5174 es del servidor principal.' }
  if (-not (Test-Path (Split-Path $Salidas -Qualifier))) { $Salidas = Join-Path $env:USERPROFILE 'Videos\ElectricEye\circuito' }
  New-Item -ItemType Directory -Force -Path $Base, $Codigo, $Salidas | Out-Null
  @{ repo = $Repo; salidas = $Salidas; rama = $Rama; puerto = $Puerto } | ConvertTo-Json | Set-Content -Encoding UTF8 $Config
  Copy-Item -Force (Join-Path $PSScriptRoot '*') $Codigo -Exclude 'peticiones'
  $medir = Join-Path $PSScriptRoot '..\medir_estilo_video.py'
  if (Test-Path $medir) { Copy-Item -Force $medir $Codigo }
  $py = Python
  & $py[0] @($py[1..9] + @('-m', 'pip', 'install', '--user', '-q', 'numpy', 'pillow'))
  git -C $Repo ls-remote --heads origin | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'git no llega a origin: revisa el acceso de push.' }
  $accion = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Codigo\ejecutor.ps1`" -Bucle"
  schtasks /Create /F /TN $Tarea /SC ONLOGON /RL LIMITED /TR $accion | Out-Null
  schtasks /Run /TN $Tarea | Out-Null
  Write-Host "Circuito instalado. Repo: $Repo · resultados y logs: $Salidas · tarea: $Tarea (al iniciar sesión, cada 2 min)."
  exit 0
}
if ($Desinstalar) {
  schtasks /End /TN $Tarea 2>$null | Out-Null
  schtasks /Delete /F /TN $Tarea 2>$null | Out-Null
  $cfg = $null; try { $cfg = Leer-Config } catch {}
  if ($cfg) { Get-ChildItem (Join-Path $Base 'arbol-*') -Directory -ErrorAction SilentlyContinue | ForEach-Object { git -C $cfg.repo worktree remove --force $_.FullName 2>$null } }
  Remove-Item -Recurse -Force $Base -ErrorAction SilentlyContinue
  if ($cfg) { git -C $cfg.repo worktree prune 2>$null }
  Write-Host 'Circuito desinstalado (tarea, código y árboles de trabajo borrados; los resultados se conservan).'
  exit 0
}
if ($Estado) {
  schtasks /Query /TN $Tarea /V /FO LIST 2>$null | Select-String 'Estado|Status|Última|Last'
  $cfg = Leer-Config; $cfg | Format-List
  Get-Content (Join-Path $cfg.salidas 'ejecutor.log') -Tail 30 -ErrorAction SilentlyContinue
  exit 0
}
$cfg = Leer-Config
New-Item -ItemType Directory -Force -Path $cfg.salidas | Out-Null
if ($UnaVez) { Ciclo $cfg; exit 0 }
if ($Bucle) {
  while ($true) { Ciclo $cfg; Start-Sleep -Seconds $Intervalo }
}
Write-Host 'Usa -Instalar, -Desinstalar, -UnaVez, -Bucle o -Estado.'
