# Electric Eye · instrucciones para Claude

- **Antes de cualquier cambio de reels, mapas o chat: leer y cumplir `docs/APRENDIZAJES.md`** (errores reales convertidos en reglas generales).

- Cola de trabajo pendiente: `docs/noche/cola.md` (fuente de verdad). Encargos completos en `docs/noche/tareas/`.
- **Modo nocturno / modo D / «trabaja toda la noche»**: seguir `.claude/skills/modo-nocturno/SKILL.md` al pie de la letra
  (despertador horario, reanudación automática tras agotarse créditos o reiniciarse la sesión, puerta de calidad, informe).
- **Modo diurno (A, por defecto)**: máximo 3 agentes en paralelo, en el orden de la cola.
- Antes de cada push a `main`: `node scripts/noche/verificar.mjs` debe decir «TODO BIEN»; después `npm run build` ya
  dejó `dist/` al día y se sube con el resto (dist/ está versionado).
- Nunca `pkill`/`killall`; el puerto 5174 es del servidor principal (`servidor/iniciar.mjs`).
- Regla del usuario: «corrige todo / déjalo al 100 %» = corregir todo lo detectado en la misma tanda, verificar y subir;
  sin preguntas ni justificaciones.
- Regla del usuario (23-10): los pendientes se presentan SIEMPRE en tabla «Tarea · % del uso semanal estimado para hacerla completa y con alta calidad · Valor (en viñetas)», ordenada de menor a mayor %; el usuario decide la prioridad.
- Regla del usuario (23-10): al terminar CADA actividad, informar en tabla: Logramos · Obtuvimos · Resolvimos · Falta. Hoja de ruta en docs/ROADMAP.md (letras A…K).
- Regla del usuario (27-10): todo lo que se haga va con el máximo detalle y texturas posible — atractivo, preciso y 100 % fiel a la realidad (fuentes). Nunca piezas planas o genéricas si se puede mejorar.
- Regla del usuario (27-10): todo debe poder generarse en inglés y en español; todos los textos en ambos idiomas y las pruebas comprueban que no se mezclan.
- Regla DURA del usuario (10-11): si un proceso es cuello de botella (puerta lenta, agente parado, recurso agotado), no esperar: diagnosticarlo y resolverlo en el acto (agentes, unir ramas en una sola puerta, liberar CPU/memoria/disco) y continuar sin pedir permiso.
- **Al añadir o cambiar una pieza 3D del catálogo** (`src/catalogo3d.ts`): `npm run miniaturas-objetos` (rehace solo las
  que faltan o cuya ficha cambió; arranca su propio Vite si no hay uno; `--todas` o claves sueltas si cambió la geometría)
  y subir `public/objetos/miniaturas/`. La puerta (`npm run prueba-miniaturas-objetos`) falla si falta alguna o está vacía.
