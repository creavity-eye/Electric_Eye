#!/usr/bin/env bash
# Fusiona una rama de agente en main de forma atómica: merge → catálogo y tabla regenerados → puerta de calidad →
# commit del dist → push. Si algo falla, NO sube nada y deja main local como estaba antes (git reset --hard ORIG).
# Uso: bash scripts/noche/fusionar.sh <rama> "<mensaje del commit del dist>"
set -euo pipefail
rama="$1"; mensaje="${2:-dist tras fusionar $1}"
raiz=$(git rev-parse --show-toplevel); cd "$raiz"
trailers=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: '"${CLAUDE_SESSION_URL:-https://claude.ai/code/session_01X7ngWhTgCHWH4KjAfksNdX}"
[ -z "$(git status --porcelain)" ] || { echo "FALLO: main tiene cambios sin commit; no fusiono."; exit 1; }
git fetch -q origin main && git merge -q --ff-only origin/main
antes=$(git rev-parse HEAD)
deshacer() { echo "FALLO: $1. Deshago la fusión (main vuelve a ${antes:0:7}) y no subo nada."; git merge --abort 2>/dev/null || true; git reset -q --hard "$antes"; exit 1; }
trap 'deshacer "error inesperado en la línea $LINENO"' ERR
git merge -q --no-edit "$rama" || {
  # Conflictos solo en archivos generados: se regeneran. Cualquier otro conflicto se resuelve a mano.
  otros=$(git diff --name-only --diff-filter=U | grep -vE '^(docs/CATALOGO-3D\.md|servidor/catalogo3d\.json|dist/)' || true)
  [ -z "$otros" ] || deshacer "conflictos en: $(echo $otros)"
  git checkout -q --theirs -- docs/CATALOGO-3D.md servidor/catalogo3d.json 2>/dev/null || true
  git add -A docs/CATALOGO-3D.md servidor/catalogo3d.json dist 2>/dev/null || true
  git commit -q --no-edit
}
# Nada de node_modules ni de enlaces fuera del repo en el índice.
if git ls-files -s | awk '$1=="120000"{print $4}' | grep -q .; then deshacer "la fusión trae enlaces simbólicos versionados: $(git ls-files -s | awk '$1=="120000"{print $4}' | tr '\n' ' ')"; fi
# Si la fusión cambió las dependencias, se instalan antes de la puerta (09-11: satellite.js faltaba y tsc fallaba).
if ! git diff --quiet "$antes" HEAD -- package-lock.json; then npm ci --no-audit --no-fund >/dev/null || deshacer "npm ci falló"; fi
node scripts/generar-catalogo3d.mjs >/dev/null
node scripts/generar-tabla-catalogo3d.mjs >/dev/null
node scripts/noche/verificar.mjs --desde "$antes" || deshacer "la puerta de calidad no dio TODO BIEN"
git add -A dist servidor/catalogo3d.json docs/CATALOGO-3D.md
git diff --cached --quiet || git commit -q -m "$mensaje$trailers"
for espera in 0 2 4 8 16; do sleep "$espera"; git push -q origin main && { echo "SUBIDO: $(git log --oneline -1)"; exit 0; }; done
echo "FALLO: el push no salió tras 5 intentos (main local queda fusionado y verificado)."; exit 1
