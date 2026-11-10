# Crea la estructura de trabajo de Electric Eye en el disco externo (Windows). Uso: clic derecho > Ejecutar con PowerShell
param([string]$Raiz = "E:\ELECTRIC EYE MEJORA")
$carpetas = @(
  "01_REFERENCIAS_VIDEO\_SIN_PROCESAR",        # deja aquí los vídeos (p. ej. videoplayback, US-Space-Force)
  "02_FOTOGRAMAS",                               # fotogramas, cortes y hojas por vídeo
  "03_TEXTURAS\satelite", "03_TEXTURAS\tierra_desde_espacio", "03_TEXTURAS\materiales_pbr",
  "04_LUZ_Y_SOMBRAS",
  "05_DATOS_GRANDES\hiperreal",                  # datos del estilo Hiperreal ($EE_DATOS_GRANDES)
  "06_SALIDAS_RENDER",
  "07_COMPARACIONES",                            # nuestro fotograma junto al del referente
  "08_APRENDIZAJES"
)
foreach ($c in $carpetas) { New-Item -ItemType Directory -Force -Path (Join-Path $Raiz $c) | Out-Null }
Write-Host "Listo: $Raiz"; Get-ChildItem $Raiz | Format-Table Name
