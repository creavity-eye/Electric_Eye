// Juez de calidad de los reels 9:16 (docs/REELS-CINE.md §10): mide en el RENDER, fotograma a fotograma (cada --paso s),
// lo que la hoja de contactos no cuenta: cuánto de su tiempo útil se ve cada rótulo (descartes del motor de rótulos),
// cuánto se aleja de su punto (línea guía), cuántos textos hay a la vez, y la duración de cada plano y de cada corte.
//
// Uso (con un servidor del editor en marcha, p. ej. `npx vite --port 5841`):
//   BASE=http://127.0.0.1:5841 node scripts/juez-reel.mjs [--paso=0.2] [--salida=.tmp/juez] [frente-ucrania …]
// Escribe <salida>/<id>.json y un resumen por consola. Umbrales: un rótulo debe verse >= 90 % de su tiempo útil
// (su vida recortada a los cortes, como la pinta src/capas.ts, menos los fundidos) y quedar a <= 120 px de su punto de
// media (§5.4: más de 40 px, con línea guía). Ritmo: avisa de cada plano con más de --ritmo-max s (9) sin evento y de una
// mediana de plano fuera de --ritmo-mediana (3-5 s) (servidor/ritmo-planos.mjs).
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {planosDe} from '../servidor/reencuadre.mjs';
import {eventosDe, medirRitmo, RITMO} from '../servidor/ritmo-planos.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.BASE ?? 'http://127.0.0.1:5174').replace(/\/$/, '');
const args = process.argv.slice(2);
const opcion = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const paso = Number(opcion('paso', '0.2'));
// Ritmo (directives/estilo-cine-realista.md, regla 11): --ritmo-max=9 (s sin evento en un plano) y --ritmo-mediana=3-5.
const ritmoMax = Number(opcion('ritmo-max', String(RITMO.maxSinEvento)));
const ritmoMediana = opcion('ritmo-mediana', RITMO.mediana.join('-')).split('-').map(Number);
const salida = join(RAIZ, opcion('salida', '.tmp/juez'));
// --origen=dir: lee los proyectos de dir/escenarios/<id>.9x16.json (p. ej. una copia de antes de corregir).
const origen = opcion('origen', null);
const ids = args.filter((a) => !a.startsWith('--'));
const indice = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/indice.json'), 'utf8'));
// --proyectos=a.json,b.json: juzga esos proyectos sueltos (p. ej. los reels de 90 s de scripts/reel-maestro/proyectos).
const sueltos = opcion('proyectos', null)?.split(',').map((f) => ({id: f.replace(/^.*\//, '').replace(/\.json$/, ''), fichero: f}));
const lista = sueltos ?? (Array.isArray(indice) ? indice : indice.escenarios).filter((e) => !ids.length || ids.includes(e.id));
mkdirSync(salida, {recursive: true});

const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
await pag.routeWebSocket(/.*/, () => {});
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});

/** Hoja de contactos: una fila de 3 por plano (inicio, mitad, final), dos planos por fila, con las guías de la rejilla. */
const hoja = async (pag, fotos, titulo) => pag.evaluate(async ([fotos, titulo]) => {
  const W = 216, H = 384, col = 6, filas = Math.ceil(fotos.length / col), cab = 30;
  const c = document.createElement('canvas');
  c.width = col * (W + 6) + 12;
  c.height = filas * (H + 24) + cab + 6;
  const g = c.getContext('2d');
  g.fillStyle = '#111';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#eee';
  g.font = '600 16px sans-serif';
  g.fillText(titulo, 8, 21);
  for (const [i, f] of fotos.entries()) {
    const img = new Image();
    img.src = f.url;
    await img.decode();
    const x = 6 + (i % col) * (W + 6) + (i % col >= 3 ? 6 : 0), y = cab + Math.floor(i / col) * (H + 24);
    g.drawImage(img, x, y, W, H);
    const k = W / 1080;
    g.save();
    g.translate(x, y);
    g.strokeStyle = 'rgba(0,200,255,0.7)';
    g.setLineDash([4, 3]);
    g.strokeRect(120 * k, 470 * k, 840 * k, 580 * k);
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,40,200,0.9)';
    g.strokeRect(480 * k, 680 * k, 120 * k, 160 * k);
    g.restore();
    g.fillStyle = '#ddd';
    g.font = '12px sans-serif';
    g.fillText(`plano ${Math.floor(i / 3) + 1}${'abc'[i % 3]} · t=${f.t}s`, x + 2, y + H + 15);
  }
  return c.toDataURL('image/jpeg', 0.82);
}, [fotos, titulo]);

const norm = (x) => String(x ?? '').toLocaleUpperCase('es').replace(/\s+/g, ' ').trim();
const r2 = (v) => Math.round(v * 100) / 100;
let malos = 0;
for (const e of lista) {
  const p0 = JSON.parse(readFileSync(e.fichero ? join(RAIZ, e.fichero) : origen ? join(RAIZ, origen, e.proyectos.v) : join(RAIZ, 'public', e.proyectos.v), 'utf8'));
  const p = {...p0, ancho: 540, alto: 960};
  const textos = p0.elementos.filter((x) => x.tipo === 'texto' && !x.oculto && String(x.texto ?? '').trim());
  const est = new Map(textos.map((x) => [x.id, {texto: x.texto, desde: x.desde ?? 0, hasta: x.hasta ?? p0.duracion, util: 0, visto: 0, desvios: []}]));
  let maxSimult = 0;
  const pls0 = planosDe(p0.camara);
  // Fotogramas de la hoja: inicio (+0,15 s), mitad y final (−0,15 s) de cada plano.
  const hojaT = pls0.flatMap((pl, i) => {
    const t0 = pl[0].t, t1 = i + 1 < pls0.length ? pls0[i + 1][0].t : p0.duracion;
    return [r2(t0 + 0.15), r2((t0 + t1) / 2), r2(t1 - 0.15)];
  });
  const medidaT = [];
  for (let t = 0; t <= p0.duracion - 0.05; t = r2(t + paso)) medidaT.push(t);
  const tiempos = [...new Set([...medidaT, ...hojaT])].sort((a, b) => a - b);
  const conHoja = new Set(hojaT);
  const cortesV = pls0.slice(1).map((pl) => pl[0].t);
  const vida = (x) => {
    let {desde = 0, hasta = null} = x;
    const f = Math.max(0.0001, x.fundido ?? 0.4);
    for (const c of cortesV) {
      if (hasta != null && desde < c - f && hasta + f > c && hasta - c <= 1) hasta = c - f;
      if (desde < c && c - desde <= 1 && (hasta == null || hasta > c + 1)) desde = c;
    }
    return [desde, hasta];
  };
  const fotos = [];
  // En tandas (un mapa por tanda) para no perderlo todo si algo se cuelga.
  for (let i = 0; i < tiempos.length; i += 40) {
    const tanda = tiempos.slice(i, i + 40);
    const res = await pag.evaluate(async ([p, ts, conH]) => {
      const r = await window.eeFotos(p, 303.75, ts, true);
      return r.map((x) => ({...x, url: conH.includes(x.t) ? x.url : null}));
    }, [p, tanda, hojaT]);
    fotos.push(...res);
    console.log(`  ${e.id}: ${fotos.length}/${tiempos.length}`);
  }
  for (const {t, cajas} of fotos) {
    const rot = (cajas ?? []).filter((c) => c.tipo === 'rotulo' || c.tipo === 'cartela');
    if (!medidaT.includes(t)) continue;
    maxSimult = Math.max(maxSimult, rot.length);
    for (const x of textos) {
      const f = x.fundido ?? 0.4;
      // Vida tal como la pinta src/capas.ts (vidaEnPlanos de src/geo.ts: recortada o retrasada al corte de cámara).
      const [vd, vh] = vida(x);
      if (t < vd + f || (vh != null && t > vh - f)) continue;
      const s = est.get(x.id);
      s.util++;
      const c = rot.find((c) => norm(c.texto) === norm(x.texto));
      if (c) {
        s.visto++;
        s.desvios.push(c.desvio ?? 0);
      }
    }
  }
  const hojaFotos = fotos.filter((x) => conHoja.has(x.t) && x.url).sort((a, b) => a.t - b.t);
  const url = await hoja(pag, hojaT.map((t) => hojaFotos.find((x) => x.t === t)).filter(Boolean), `${e.id} 9:16 · render · inicio / mitad / final de cada plano`);
  writeFileSync(join(salida, `${e.id}-hoja.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  // Planos y cortes (de la cámara del proyecto).
  const pls = pls0;
  const planos = pls.map((pl, i) => ({t0: pl[0].t, dur: r2((i + 1 < pls.length ? pls[i + 1][0].t : p0.duracion) - pl[0].t),
    plano: pl[0].plano ?? null, ritmo: Boolean(pl[0].ritmo), inclinacion: pl[0].inclinacion, rumbo: pl[0].rumbo}));
  const rotulos = [...est.values()].map((s) => {
    const media = s.desvios.length ? s.desvios.reduce((a, b) => a + b, 0) / s.desvios.length : null;
    return {texto: s.texto, desde: s.desde, hasta: s.hasta, util_s: r2(s.util * paso), visto_s: r2(s.visto * paso),
      fraccion: s.util ? r2(s.visto / s.util) : null, desvio_medio: media == null ? null : Math.round(media),
      desvio_max: s.desvios.length ? Math.round(Math.max(...s.desvios)) : null};
  });
  const fallos = rotulos.filter((r) => r.util_s > 0 && (r.fraccion < 0.9 || (r.desvio_medio ?? 0) > 120));
  malos += fallos.length;
  const ritmo = medirRitmo(planos, eventosDe(p0), {maxSinEvento: ritmoMax, mediana: ritmoMediana});
  writeFileSync(join(salida, `${e.id}.json`), JSON.stringify({id: e.id, paso, maxSimult, planos, rotulos, fallos, ritmo}, null, 1));
  console.log(`${e.id}: ritmo · mediana de plano ${ritmo.mediana} s (objetivo ${ritmoMediana.join('–')} s), ${ritmo.avisos.length} aviso(s)`);
  for (const a of ritmo.avisos) console.log(`   AVISO ritmo: ${a.es}`);
  console.log(`${e.id}: ${planos.length} planos (${planos.filter((x) => x.ritmo).length} de ritmo), máx. ${maxSimult} textos a la vez, ` +
    `${fallos.length} rótulo(s) con fallo`);
  for (const f of fallos) console.log(`   «${f.texto}» ${f.desde}–${f.hasta}s: visto ${f.visto_s}/${f.util_s}s, desvío medio ${f.desvio_medio} px (máx ${f.desvio_max})`);
}
await nav.close();
console.log(malos ? `JUEZ: ${malos} rótulo(s) con fallo` : 'JUEZ: rótulos bien');
