#!/usr/bin/env node
// Regla 12 (12-11): las pruebas ven los mismos datos que el usuario. El barrido global servía /gebco/ desde
// <repo>/datos-grandes (inexistente en las copias de trabajo) y no con la función del servidor real: el mar del
// Hiperreal salía sin agua viva y se «arreglaba» un fallo que solo existía en la prueba. Toda ruta de teselas que el
// servidor real (servidor/iniciar.mjs) sirve con una función debe servirse en las pruebas con ESA MISMA función.
import {readFileSync} from 'node:fs';
const leer = (r) => readFileSync(new URL(`../../${r}`, import.meta.url), 'utf8');
const servidor = leer('servidor/iniciar.mjs');
const fallos = [];
const RUTAS = [['/gebco/', 'teselaGebco'], ['/hiperreal/', 'teselaHiperreal']];
for (const archivo of ['scripts/qa/cazar.mjs']) {
  const src = leer(archivo);
  for (const [ruta, funcion] of RUTAS) {
    if (!servidor.includes(funcion)) continue;
    if (!src.includes(ruta)) continue;
    if (!new RegExp(`import\\s*\\{[^}]*\\b${funcion}\\b[^}]*\\}\\s*from\\s*'\\.\\./\\.\\./servidor/`).test(src) || !new RegExp(`${funcion}\\(`).test(src)) {
      fallos.push(`${archivo} sirve ${ruta} sin ${funcion}() del servidor real`);
    }
  }
}
for (const f of fallos) console.log('MAL:', f);
console.log(fallos.length ? `${fallos.length} fallo(s)` : 'Paridad pruebas/servidor: TODO BIEN');
process.exit(fallos.length ? 1 : 0);
