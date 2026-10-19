# Reglas comunes de toda tarea nocturna (el coordinador las añade a cada encargo)
- Trabaja SOLO en tu worktree (`/tmp/claude-0/wt-<rama>`, rama `<rama>`). Temporales en `.tmp/` dentro del worktree (está en .gitignore). Nunca en /tmp compartido.
- Si al empezar ya hay trabajo a medias (archivos sin commit o la rama `origin/wip/<rama>`), CONTINÚA desde ahí: revisa el estado con `git status`/`git diff` y termina lo que falte. No empieces de cero.
- Haz commits pequeños y frecuentes en tu rama (cada pieza o paso que funcione): así nada se pierde si se corta la sesión.
- Antes de terminar: `git merge main` (resuelve conflictos sin perder nada de ninguna parte) y `node scripts/noche/verificar.mjs` debe decir «TODO BIEN». No hagas commit de dist/.
- Imágenes: míralas TÚ con Read, con ojo crítico, e itera hasta que estén al nivel pedido. Rutas en docs/img/<tema>-*.jpg.
- Nunca pkill/killall (matan shells ajenas). Mata solo tus PID por número. El puerto 5174 es del servidor principal: no lo toques; usa tu propio puerto.
- Medidas, coordenadas y datos: reales con fuente, o con la incertidumbre marcada. No inventes precisión ni fuentes.
- Commit en español, comentarios al estilo del repo, terminando con:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: <URL de la sesión actual>
- Sin push (el coordinador fusiona y sube). Informe final conciso en español: qué hiciste (tabla), imágenes, qué está VERIFICADO y qué NO, hash del commit.
- Si las capturas de ciudad o combate se cuelgan, el Vite de desarrollo tiene dependencias obsoletas tras reoptimizar: reinícialo con `--force` (qa-catalogo-2 perdió casi una hora por esto).
- Vídeos finales: NO se renderizan aquí (sin GPU, ~16 s por fotograma). Se entregan proyectos, hojas de fotogramas y notas del juez; el usuario renderiza en su PC con su tarjeta gráfica (decisión del usuario, 19-10).
- Lee y cumple docs/APRENDIZAJES.md: cada arreglo debe ser general (toda historia futura), nunca un parche para un mapa.
