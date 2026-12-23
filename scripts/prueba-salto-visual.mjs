#!/usr/bin/env node
// Prueba del salto visual (lente de cine, sombras, humo con volumen): que cada efecto exista, esté conectado al render de
// exportación y sea determinista. Sin navegador (estática + funciones puras).
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-salto-visual.mjs
import {readFileSync} from 'node:fs';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO', m); } };
const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const lente = leer('src/lente-cine.ts'), mapa = leer('src/lente-mapa.ts'), det = leer('src/plano-detalle.ts');
const ov = leer('src/overlay.ts'), at = leer('src/efectos-ataque.ts'), co = leer('src/efectos-combate.ts'), ex = leer('src/exportar.ts');
// 1. Lente 3D: AO (GTAO), bloom HDR, DOF, salida con tone mapping y acabado (grano, viñeta, aberración, dos temperaturas).
for (const p of ['GTAOPass', 'UnrealBloomPass', 'BokehPass', 'OutputPass', 'HalfFloatType']) ok(lente.includes(p), `lente-cine sin ${p}`);
for (const u of ['uGrano', 'uVineta', 'uAberracion', 'uTemp']) ok(lente.includes(u), `acabado de película sin ${u}`);
ok(!/Math\.random|performance\.now|Date\.now/.test(lente + mapa), 'lente no determinista (azar o reloj)');
ok(/uSemilla\.value = Math\.round\(t \* 600\)/.test(lente), 'el grano 3D no depende del tiempo del proyecto');
// 2. Conectada al plano de detalle (render de exportación) y con interruptor antes/después.
ok(/lente\.pintar\(t, /.test(det) && /eeSinLente/.test(det), 'plano-detalle no pinta con la lente');
ok(/lentes\.get\(sv\.escena\)\?\.liberar\(\)/.test(det), 'la lente no se libera al expulsar escenas');
// 3. Sombras suaves del sol bajo + capa receptora + sombra de contacto.
ok(/shadowMap\.enabled = true/.test(det) && /luz\.castShadow = true/.test(det) && /shadow\.radius = 4/.test(det), 'sin sombras suaves del sol');
ok(/ShadowMaterial/.test(det) && /Sombra de contacto/.test(det), 'sin receptor de sombra o sin sombra de contacto');
// 4. Mapa: acabado en todos los estilos; los gráficos sin grano.
ok(/acabadoLenteMapa\(ctx, w, h, acabadoMapaDe\(estilo\)/.test(ov), 'componerMapa no aplica el acabado de lente');
const {acabadoMapaDe} = await import('../src/lente-mapa.ts');
for (const e of ['atlas', 'minimal', 'calles', 'grabado', 'videojuego']) ok(acabadoMapaDe(e).grano === 0 && acabadoMapaDe(e).vineta <= 0.15, `estilo gráfico ${e} con filtro de foto`);
for (const e of ['satelite', 'realista', 'hiperreal', 'noche']) ok(acabadoMapaDe(e).grano > 0, `estilo de foto ${e} sin grano`);
ok(JSON.stringify(acabadoMapaDe('satelite')) === JSON.stringify(acabadoMapaDe('satelite')), 'acabado no determinista');
// 5. Humo con volumen: luz de la llama, dispersión hacia delante, Beer-Lambert; conectado en impactos y combate.
ok(/uFuegoColor/.test(at) && /Henyey-Greenstein/.test(at) && /exp\(-a \* 2\.4\)/.test(at), 'humo sin luz de llama, dispersión o densidad');
ok(/humo\.fuego\(/.test(at) && /humo\.fuego\(/.test(co) && /polvo\.fuego\(/.test(co), 'el humo de impactos/combate no recibe la luz del fuego');
// 6. Motion blur por subfotogramas en la exportación: obturador de 180° con N adaptativo y acumulación en coma flotante
// (23-12, src/obturador.ts; la prueba completa es scripts/prueba-movimiento.mjs).
ok(/desenfoqueMovimiento/.test(ex) && /instantesObturador\(/.test(ex) && /acumulador\(/.test(ex) && /planMovimiento\(t\)/.test(ex), 'sin desenfoque de movimiento por subfotogramas (180°)');
console.log(fallos ? `${fallos} fallos` : 'OK salto visual');
process.exit(fallos ? 1 : 0);
