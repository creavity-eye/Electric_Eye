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
// Máster al techo (12-11): bitrate siempre fijado; la «muy alta» de la librería (~11,6 Mbps en 1080p/30) daba bloques en
// follaje, humo y mar. Reel 1080×1920/30 ≥ 20 Mbps; 4K/60 = 100 Mbps.
const reel = planExportacion({...base, ancho: 1080, alto: 1920, fps: 30}).bitrate;
ok(Number.isFinite(reel) && reel >= 20e6 && reel <= 25e6, `bitrate del reel 1080×1920/30 ${reel} (20–25 Mbps)`);
ok(planExportacion({...base, ancho: 1920, alto: 1080, fps: 30}).bitrate >= 20e6, '1080p/30 con bitrate de máster ≥ 20 Mbps');
ok(p4k60.bitrate === 100e6, `bitrate 4K/60 ${p4k60.bitrate}`);
ok(/bitrate: plan\.bitrate,/.test(readFileSync(new URL('../src/exportar.ts', import.meta.url), 'utf8')), 'el exportador usa el bitrate del plan, sin caer en la calidad de la librería');
ok(planExportacion({...base, ancho: 3840, alto: 2160, fps: 60}, 500).ssMax === 1, 'con poca memoria el supermuestreo baja a ×1');
// Estimación de render del servidor: mismo supermuestreo que el motor.
const {ssMaxMemoria} = await import('../servidor/render.mjs');
for (const [a, h, fps, dur, mem] of [[1920, 1080, 30, 20, 3000], [3840, 2160, 60, 20, 3000], [3840, 2160, 60, 20, 500], [2160, 3840, 60, 60, 3000], [3840, 2160, 60, 600, 3000]]) {
  const q = {ancho: a, alto: h, fps, duracion: dur, ...base};
  ok(ssMaxMemoria(q, mem) === planExportacion(q, mem).ssMax, `ss del servidor ≠ editor en ${a}x${h}/${fps} ${dur}s ${mem}MB`);
}
// Márgenes de las zonas seguras copiados en el MCP (reencuadre de cambiar_formato) = los de src/formatos.ts.
const margenes = new Function(`return ${mcp.match(/ZONAS_SEGURAS_MARGENES = (\{[\s\S]*?\}\});/)[1]}`)();
for (const z of ZONAS_SEGURAS) {
  const m = margenes[z.id];
  ok(m && m.arriba === z.arriba && m.abajo === z.abajo && m.derecha === z.derecha && m.izquierda === z.izquierda, `márgenes de ${z.id} distintos en el MCP`);
}
// Reencuadre (servidor/reencuadre.mjs): Irán 16:9 → 9:16 deja todas las piezas de cada plano en la zona útil, y el
// reel de la galería, tras pasar por el generador, no tiene piezas fuera de cuadro ni bajo la interfaz de la app.
const {reencuadrar, fueraDeZona} = await import('../servidor/reencuadre.mjs');
const leerJ = (r) => JSON.parse(readFileSync(new URL(`../${r}`, import.meta.url), 'utf8'));
const iran = leerJ('public/escenarios/iran.16x9.json');
const r = reencuadrar(iran, 1080, 1920, {deltaSinFoco: -0.8});
ok(r.planos.every((x) => x.cabe), `reencuadre de Irán: planos que no caben ${JSON.stringify(r.planos.filter((x) => !x.cabe))}`);
ok(fueraDeZona({...iran, ancho: 1080, alto: 1920, camara: r.camara}).length === 0, 'Irán 9:16 reencuadrado con piezas fuera de zona');
ok(fueraDeZona({...iran, ancho: 1080, alto: 1920, camara: iran.camara.map((k) => ({...k, zoom: k.zoom - 0.8}))}).length > 0,
  'la regla de antes (solo −0,8) debería dejar piezas fuera en Irán 9:16');
console.log('4K/60 · 20 s:', JSON.stringify(p4k60));
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
