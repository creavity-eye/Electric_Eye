#!/usr/bin/env bash
# Respaldo del modo nocturno: sube a GitHub una foto del trabajo SIN COMMIT de cada worktree de agente, como rama
# wip/<rama>. No toca el índice, los commits ni los archivos del agente (usa un índice temporal), así que se puede
# lanzar mientras el agente trabaja. Si el contenedor se recicla, el trabajo se recupera con:
#   git fetch origin wip/<rama> && git worktree add -b <rama> <dir> origin/wip/<rama>
# Respeta .gitignore (no sube node_modules, dist/ de worktree, .tmp/ ni vídeos).
# Uso: bash scripts/noche/respaldar.sh [carpeta de worktrees]   (por defecto /tmp/claude-0)
set -u
base="${1:-/tmp/claude-0}"
for wt in "$base"/wt-*; do
  [ -d "$wt/.git" ] || [ -f "$wt/.git" ] || continue
  rama=$(git -C "$wt" rev-parse --abbrev-ref HEAD 2>/dev/null) || continue
  [ "$rama" = "HEAD" ] && continue
  idx=$(mktemp)
  cp "$(git -C "$wt" rev-parse --git-path index)" "$idx" 2>/dev/null || true
  GIT_INDEX_FILE="$idx" git -C "$wt" add -A -- . ':(exclude)dist' ':(exclude).tmp' 2>/dev/null
  arbol=$(GIT_INDEX_FILE="$idx" git -C "$wt" write-tree)
  rm -f "$idx"
  cabeza=$(git -C "$wt" rev-parse HEAD)
  if [ "$arbol" = "$(git -C "$wt" rev-parse 'HEAD^{tree}')" ]; then foto=$cabeza
  else foto=$(echo "WIP $rama (respaldo automático del modo nocturno)" | git -C "$wt" commit-tree "$arbol" -p "$cabeza"); fi
  if git -C "$wt" push -q -f origin "$foto:refs/heads/wip/$rama" 2>/dev/null; then echo "ok    wip/$rama ← ${foto:0:7}"
  else echo "FALLO wip/$rama (push)"; fi
done
