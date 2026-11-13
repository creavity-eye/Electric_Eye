#!/usr/bin/env bash
# Turno de Chromium entre agentes: ejecuta el comando con el candado compartido SIN que los hijos lo hereden (-o).
# Uso: bash scripts/noche/turno-chromium.sh <comando…>     ·     bash scripts/noche/turno-chromium.sh --quien
# --quien: dice qué proceso tiene el candado y cuántos esperan (si la carga es ~0 con cola, ese dueño está colgado).
CANDADO=${EE_CANDADO_CHROMIUM:-/tmp/claude-0/chromium.lock}
if [ "$1" = "--quien" ]; then
  ino=$(stat -c %i "$CANDADO" 2>/dev/null) || { echo "sin candado"; exit 0; }
  grep ":$ino " /proc/locks | head -1 | awk '{print "dueño PID " $5}'
  echo "esperando: $(grep -c ":$ino " /proc/locks | awk '{print $1-1}') · carga: $(cut -d' ' -f1 /proc/loadavg)"
  for p in /proc/[0-9]*; do ls -l "$p/fd" 2>/dev/null | grep -q "$CANDADO" && echo "  fd abierto en $(basename "$p"): $(tr '\0' ' ' < "$p/cmdline" | cut -c1-120)"; done
  exit 0
fi
exec flock -o "$CANDADO" "$@"
