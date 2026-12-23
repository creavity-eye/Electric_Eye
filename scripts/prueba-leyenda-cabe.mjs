// Ninguna pastilla de la leyenda viva del reel sale con el texto cortado (23-12: en las hojas de los reels de la galería
// «Instalaciones atacadas (jun. 20» de iran y «China: piezas del cerco (esquen» de bloqueo-taiwan topaban en x 780 y el
// texto se recortaba). Mide con la letra real (Inter 600 de public/fuentes en Chromium) y el MISMO ajuste del motor
// (src/reel.ts ajusteLeyenda, llevado a la página con su toString):
//   1. Todas las filas de leyenda y los bandos de los reels 9:16 de la galería, en español y en inglés
//      (public/escenarios/textos-en.json), caben enteras a ≥ 34 px (el mínimo de comprobar-reel), en una línea o, si no
//      hay otra, en dos; a 1080 px de ancho y a las escalas del crítico (la letra se redondea a px enteros del lienzo).
//   2. Malo conocido: con el pintor de main (36 px fijos, pastilla topada en x 780, recorte 18 px antes de su borde) los
//      dos textos de las hojas se cortaban a la escala del crítico (0,35).
//   3. Un texto que no cabe en una línea ni a 34 px va en dos líneas que caben las dos (el motor nunca recorta).
//   4. El pintor usa el ajuste y la pila reserva dos huecos para una de dos líneas.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-leyenda-cabe.mjs
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {ajusteLeyenda, avanzarLeyenda} from '../src/reel.ts';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const fallos = [];
const ok = (c, m) => { if (!c) fallos.push(m); };
const HUECO = 780 - 120 - (16 * 2 + 26 + 14);
const tabla = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/textos-en.json'), 'utf8'));
const textos = new Map(); // texto → de dónde
for (const f of readdirSync(join(RAIZ, 'public/escenarios')).filter((x) => x.endsWith('.9x16.json'))) {
  const p = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios', f), 'utf8'));
  for (const e of p.elementos ?? []) {
    const ts = [...(e.tipo === 'leyenda' ? (e.entradas ?? []).map((x) => x.texto) : []), ...(e.bando ? [e.bando] : [])];
    for (const t of ts) {
      if (!t) continue;
      textos.set(t, `${f} (es)`);
      if (tabla[t]) textos.set(tabla[t], `${f} (en)`);
    }
  }
}
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((x) => existsSync(x));
const nav = await chromium.launch(exe ? {executablePath: exe} : {});
try {
  const pag = await nav.newPage();
  const ttf = readFileSync(join(RAIZ, 'public/fuentes/Inter.ttf')).toString('base64');
  await pag.setContent('<html><body></body></html>');
  await pag.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const cara = new FontFace('Inter', bin.buffer, {weight: '100 900'});
    await cara.load();
    document.fonts.add(cara);
  }, ttf);
  const r = await pag.evaluate(([fuente, lista, hueco]) => {
    const ajuste = new Function(`return (${fuente})`)();
    const ctx = new OffscreenCanvas(10, 10).getContext('2d');
    // Como el motor (medidorLeyenda): la letra se pide en px enteros del lienzo (round(px·s)) y se mide en px de 1080.
    const medirA = (s) => (t, px, esp) => { ctx.font = `600 ${Math.round(px * s)}px "Inter"`; ctx.letterSpacing = `${esp * s}px`; return ctx.measureText(t).width / s; };
    // El pintor de main (malo conocido): 36 px fijos, pastilla topada en x 780 y el texto recortado 18 px antes de su borde.
    const cortaAntes = (t, s) => {
      ctx.font = `600 ${Math.round(36 * s)}px "Inter"`; ctx.letterSpacing = `${0.6 * s}px`;
      const W = ctx.measureText(t).width;
      const ancho = Math.min(W + 72 * s, 660 * s);
      return 176 * s + W > 120 * s + ancho - (54 * s) / 3 + 0.5;
    };
    const largo = 'Instalaciones nucleares atacadas por Israel y EE. UU. (junio de 2025)';
    const escalas = [1, 0.5, 0.35];
    return {
      filas: lista.flatMap(([t, de]) => escalas.map((s) => ({t, de, s, aj: ajuste(t, medirA(s))}))),
      largo: escalas.map((s) => ajuste(largo, medirA(s))), largoAntes: medirA(1)(largo, 36, 0.6),
      viejos: ['Instalaciones atacadas (jun. 2025)', 'China: piezas del cerco (esquema)'].map((t) => cortaAntes(t, 0.35)),
      fuente: document.fonts.check('600 36px "Inter"'),
    };
  }, [ajusteLeyenda.toString(), [...textos], HUECO]);
  ok(r.fuente, 'la letra Inter no cargó en la página de medida');
  // 1. Galería: cada fila cabe entera (una línea, o dos si no hay otra) a ≥ 34 px, a 1080 y a las escalas del crítico.
  const lineas = (aj) => aj.lineas.length;
  for (const x of r.filas) {
    ok(lineas(x.aj) <= 2 && x.aj.px >= 34 && x.aj.ancho <= HUECO + 0.01, `«${x.t}» (${x.de}, escala ${x.s}) no cabe: ${lineas(x.aj)} líneas a ${x.aj.px} px, ${x.aj.ancho.toFixed(0)} px de ${HUECO}`);
  }
  const de1 = r.filas.filter((x) => x.s === 1);
  ok(de1.filter((x) => lineas(x.aj) === 2).length <= 6, `demasiadas filas de la galería en dos líneas (${de1.filter((x) => lineas(x.aj) === 2).map((x) => x.t)})`);
  // 2. Malo conocido: los dos textos de las hojas con el pintor de main, a la escala del crítico (0,35), se cortaban.
  ok(r.viejos.every(Boolean), `el malo conocido (pintor de main a 0,35) no corta los dos textos de las hojas (${r.viejos})`);
  // 3. Un texto largo: dos líneas que caben, a 34 px, en todas las escalas.
  ok(r.largoAntes > HUECO, 'el texto largo de prueba ya cabía en una línea');
  ok(r.largo.every((aj) => aj.lineas.length === 2 && aj.ancho <= HUECO && aj.px === 34), `el texto largo no va en dos líneas que quepan (${JSON.stringify(r.largo)})`);
  // 4. El pintor usa el ajuste, no recorta el texto con el tope de la zona, y la pila da dos huecos a una de dos líneas.
  const src = readFileSync(join(RAIZ, 'src/reel.ts'), 'utf8');
  const pintor = src.slice(src.indexOf('export const pintarLeyendaReel'), src.indexOf('export type PlacaCapa'));
  ok(/ajusteLeyenda\(it\.texto, medir\)/.test(pintor), 'pintarLeyendaReel no usa ajusteLeyenda');
  ok(!/Math\.min\(ctx\.measureText\(it\.texto\)\.width[^)]*\(V\.xMax - V\.x\)/.test(pintor), 'pintarLeyendaReel vuelve a topar la pastilla en x 780 recortando el texto');
  avanzarLeyenda(-5, [], [], 'cabe');
  const dos = {texto: 'Una fila larga', color: '#E29D64', op: 1, relevante: true, area: 1, lineas: 2};
  const una = {texto: 'Otra', color: '#7FA7C9', op: 1, relevante: true, area: 1};
  const it = avanzarLeyenda(3, [dos, una], [], 'cabe-2', 3);
  const d = it.find((x) => x.texto === dos.texto), u = it.find((x) => x.texto === una.texto);
  ok(d && u && d.lineas === 2 && Math.abs(d.ranura - u.ranura) >= (u.ranura > d.ranura ? 2 : 1), `la pila no reserva dos huecos a la fila de dos líneas (${JSON.stringify(it.map((x) => [x.texto, x.ranura, x.lineas]))})`);
  ok(it.every((x) => x.ranura + x.lineas - 1 < 3), 'una pastilla sale de la zona de la leyenda (3 huecos)');
  avanzarLeyenda(-5, [], [], '');
  console.log(de1.filter((x) => x.aj.px < 36 || lineas(x.aj) > 1).map((x) => `  ${x.aj.px} px · ${lineas(x.aj)} línea(s) · ${x.aj.ancho.toFixed(0)}/${HUECO} · ${x.t} (${x.de})`).join('\n'));
  console.log(`  ${de1.length} filas de la galería medidas (ES y EN), a 1080, 540 y 378 px de ancho`);
} finally {
  await nav.close();
}
console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nLeyenda viva: ningún texto se corta (ES y EN)');
process.exit(fallos.length ? 1 : 0);
