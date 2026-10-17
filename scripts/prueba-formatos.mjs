#!/usr/bin/env node
// Prueba de src/formatos.ts (formatos, zonas seguras, reencuadre, plan 4K/60) y de que la copia de deltaZoomFormato
// de servidor/mcp.mjs da lo mismo que la del editor. Uso: node --experimental-strip-types scripts/prueba-formatos.mjs
import {readFileSync} from 'node:fs';
import {deltaZoomFormato, FORMATOS, planExportacion, ZONAS_SEGURAS} from '../src/formatos.ts';

let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.log('FALLO', msg); } };

// Copia del servidor MCP, extraída del código fuente y ejecutada.
const mcp = readFileSync(new URL('../servidor/mcp.mjs', import.meta.url), 'utf8');
const trozo = mcp.slice(mcp.indexOf('const deltaZoomFormato'), mcp.indexOf('const ZONAS_SEGURAS_IDS'));
const deltaMcp = new Function(`${trozo}; return deltaZoomFormato;`)();
const ids = mcp.match(/ZONAS_SEGURAS_IDS = \[(.*?)\]/)[1].replaceAll("'", '').split(', ');
ok(JSON.stringify(ids) === JSON.stringify(ZONAS_SEGURAS.map((z) => z.id)), 'ids de zonas seguras distintos en el MCP');

for (const a of FORMATOS) for (const b of FORMATOS) {
  const d1 = deltaZoomFormato(a.ancho, a.alto, b.ancho, b.alto), d2 = deltaMcp(a.ancho, a.alto, b.ancho, b.alto);
  ok(d1 === d2, `delta ${a.id}→${b.id}: editor ${d1} / mcp ${d2}`);
  ok(deltaZoomFormato(b.ancho, b.alto, a.ancho, a.alto) === -d1 || Math.abs(deltaZoomFormato(b.ancho, b.alto, a.ancho, a.alto) + d1) < 0.011, `simetría ${a.id}↔${b.id}`);
}
ok(deltaZoomFormato(1920, 1080, 1080, 1920) === -0.8 && deltaZoomFormato(1080, 1920, 1920, 1080) === 0.8, '16:9↔9:16 = ∓0,8');
ok(deltaZoomFormato(1920, 1080, 3840, 2160) === 0, '1080p→4K no cambia el zoom');
ok(deltaZoomFormato(1920, 1080, 2160, 3840) === -0.8, '16:9→9:16 4K = −0,8');

const base = {duracion: 20, opciones: {desenfoqueMovimiento: true}};
const p4k60 = planExportacion({...base, ancho: 3840, alto: 2160, fps: 60});
ok(p4k60.avc === 'avc1.640034', `4K/60 pide nivel 5.2, sale ${p4k60.avc}`);
ok(planExportacion({...base, ancho: 3840, alto: 2160, fps: 30}).avc === 'avc1.640033', '4K/30 nivel 5.1');
ok(planExportacion({...base, ancho: 1920, alto: 1080, fps: 30}).avc === 'avc1.640028', '1080p/30 nivel 4.0');
ok(planExportacion({...base, ancho: 1920, alto: 1080, fps: 30}).bitrate === null, '1080p/30 mantiene el bitrate de la librería');
ok(p4k60.bitrate > 40e6 && p4k60.bitrate <= 80e6, `bitrate 4K/60 ${p4k60.bitrate}`);
ok(planExportacion({...base, ancho: 3840, alto: 2160, fps: 60}, 500).ssMax === 1, 'con poca memoria el supermuestreo baja a ×1');
// Estimación de render del servidor: mismo supermuestreo que el motor.
const {ssMaxMemoria} = await import('../servidor/render.mjs');
for (const [a, h, fps, dur, mem] of [[1920, 1080, 30, 20, 3000], [3840, 2160, 60, 20, 3000], [3840, 2160, 60, 20, 500], [2160, 3840, 60, 60, 3000], [3840, 2160, 60, 600, 3000]]) {
  const q = {ancho: a, alto: h, fps, duracion: dur, ...base};
  ok(ssMaxMemoria(q, mem) === planExportacion(q, mem).ssMax, `ss del servidor ≠ editor en ${a}x${h}/${fps} ${dur}s ${mem}MB`);
}
console.log('4K/60 · 20 s:', JSON.stringify(p4k60));
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
