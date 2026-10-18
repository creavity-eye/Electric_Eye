// Prueba sin red ni editor de las reglas del director (servidor/direccion.mjs) y de las licencias de los retratos
// (servidor/retratos.mjs, con Wikimedia simulado): planos con las velocidades y cortes de CaspianReport, avisos de
// cámara, colores de bando, colocación de fichas y política de licencias.
//   node scripts/prueba-director.mjs
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  anchoFichaPx, anchosEntre, aMerc, avisosCamara, CAMARA, colorDe, difAng, hileraDeFichas, montarPlanos, planosDe,
  rotuloDe, sitioLider,
} from '../servidor/direccion.mjs';

let fallos = 0;
const caso = async (nombre, fn) => {
  try {
    await fn();
    console.log(`  ok   ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  MAL  ${nombre}\n       ${e.message.split('\n').join('\n       ')}`);
  }
};

const LUGARES = {
  kuwait: {centro: [47.98, 29.37], zoom: 7},
  bagdad: {centro: [44.39, 33.32], zoom: 7},
  irak: {centro: [43.7, 33.0], zoom: 5.6},
  golfo: {centro: [51.5, 27.0], zoom: 5},
};
const resolverLugar = (q) => {
  const l = LUGARES[String(q).toLowerCase()];
  if (!l) throw new Error(`lugar ${q}`);
  return l;
};
const ctx = {resolverLugar, atlas: true, vertical: false, anchoRef: 960};

/** Velocidades de un tramo entre dos tomas (por segundo). */
const ritmo = (a, b) => {
  const dt = b.t - a.t;
  return {zoom: (b.zoom - a.zoom) / dt, giro: (b.rumbo - a.rumbo) / dt, anchos: anchosEntre(a.centro, b.centro, Math.max(a.zoom, b.zoom)) / dt,
    inc: (b.inclinacion - a.inclinacion) / dt};
};
const entre = (v, a, b) => v >= a - 1e-9 && v <= b + 1e-9;

console.log('Director: planos de cámara');

const pieza = [
  {tipo: 'establecer', lugar: 'Irak'},
  {tipo: 'orbita', lugar: 'Bagdad', zoom: 6.4},
  {tipo: 'deriva'},
  {tipo: 'acercar', hasta_lugar: 'Kuwait'},
  {tipo: 'alejar'},
];
const m = montarPlanos(pieza, ctx);
const planos = planosDe(m.kfs);

await caso('cinco planos de 5 s, uno por cada plano pedido, con un corte al empezar cada uno salvo el primero', () => {
  assert.equal(planos.length, 5);
  assert.equal(m.kfs.filter((k) => k.corte).length, 4);
  assert.ok(!m.kfs[0].corte);
  for (const [i, pl] of planos.entries()) {
    const fin = planos[i + 1]?.[0].t ?? pl[pl.length - 1].t;
    assert.ok(entre(fin - pl[0].t, 4.9, 5.01), `plano ${i}: dura ${fin - pl[0].t}`);
  }
});

await caso('el plano anterior acaba 0,01 s antes del corte (el orden no depende de la ordenación)', () => {
  for (let i = 1; i < planos.length; i++) {
    const a = planos[i - 1][planos[i - 1].length - 1];
    assert.ok(Math.abs(planos[i][0].t - a.t - 0.01) < 1e-6, `corte ${i}: ${a.t} → ${planos[i][0].t}`);
  }
});

await caso('dentro de cada plano: curva lineal, inclinación fija de 58° y velocidad constante', () => {
  for (const pl of planos) {
    for (const k of pl) assert.equal(k.inclinacion, 58);
    for (let i = 1; i < pl.length; i++) assert.equal(pl[i].curva, 'lineal');
    // Con varias tomas (órbita), todos los tramos van al mismo ritmo.
    const r = pl.slice(1).map((b, i) => ritmo(pl[i], b));
    for (const x of r) {
      assert.ok(Math.abs(x.giro - r[0].giro) < 0.02 && Math.abs(x.zoom - r[0].zoom) < 0.002, JSON.stringify(r));
    }
  }
});

await caso('establecer: zoom 0,03–0,06 niveles/s y giro ~0,75°/s', () => {
  const r = ritmo(planos[0][0], planos[0][planos[0].length - 1]);
  assert.ok(entre(r.zoom, 0.03, 0.06), `zoom ${r.zoom}`);
  assert.ok(entre(Math.abs(r.giro), 0.7, 0.8), `giro ${r.giro}`);
});

await caso('orbita: giro 0,75°/s con zoom mínimo', () => {
  const pl = planos[1];
  const r = ritmo(pl[0], pl[pl.length - 1]);
  assert.ok(entre(Math.abs(r.giro), 0.7, 0.8), `giro ${r.giro}`);
  assert.ok(entre(r.zoom, 0.02, 0.06), `zoom ${r.zoom}`);
});

await caso('deriva: 0,034–0,044 anchos de pantalla/s', () => {
  const pl = planos[2];
  const r = ritmo(pl[0], pl[pl.length - 1]);
  assert.ok(entre(r.anchos, 0.034, 0.044), `deriva ${r.anchos}`);
  assert.ok(Math.abs(r.giro) < 0.5 && Math.abs(r.zoom) < 0.02, JSON.stringify(r));
});

await caso('acercar a otro sitio: corte cerca del destino y espiral lenta (zoom ≤ 0,06/s, ≤ 0,044 anchos/s) hasta Kuwait', () => {
  const pl = planos[3];
  const [a, b] = [pl[0], pl[pl.length - 1]];
  const r = ritmo(a, b);
  assert.ok(entre(r.zoom, 0.03, 0.0601), `zoom ${r.zoom}`);
  assert.ok(r.anchos <= 0.0441, `desplazamiento ${r.anchos}`);
  assert.ok(entre(Math.abs(r.giro), 0.7, 0.8), `giro ${r.giro}`);
  // Acaba 0,01 s antes del corte siguiente: prácticamente en Kuwait a zoom 7.
  assert.ok(Math.abs(b.zoom - 7) < 0.002, `zoom final ${b.zoom}`);
  assert.ok(anchosEntre(b.centro, LUGARES.kuwait.centro, 7) < 0.001, `centro final ${b.centro}`);
  assert.ok(m.notas.some((n) => n.includes('corte al detalle')), m.notas.join('\n'));
  // Con un salto de zoom grande desde un lugar con zoom propio, igual: entra cerca del detalle.
  const g = montarPlanos([{tipo: 'acercar', lugar: 'Golfo', hasta_lugar: 'Kuwait', zoom: 4}], ctx);
  const rg = ritmo(g.kfs[0], g.kfs[1]);
  assert.ok(rg.zoom <= 0.0601 && rg.anchos <= 0.0441 && g.kfs[1].zoom === 7, JSON.stringify({rg, kfs: g.kfs}));
});

await caso('cortes: rumbo 15–45° y zoom 0,5–1,5 cuando no se dan; rumbo siempre dentro de ±60°', () => {
  for (let i = 1; i < planos.length; i++) {
    const a = planos[i - 1][planos[i - 1].length - 1];
    const b = planos[i][0];
    const dr = difAng(a.rumbo, b.rumbo);
    const dz = Math.abs(b.zoom - a.zoom);
    const dc = anchosEntre(a.centro, b.centro, Math.max(a.zoom, b.zoom));
    // Un corte se lee si cambia el rumbo, el zoom o el sitio; el rumbo automático va de 15 a 45°.
    assert.ok(dr >= 15 || dz >= 0.5 || dc >= 0.5, `corte ${i}: rumbo ${dr}, zoom ${dz}, sitio ${dc}`);
    if (!pieza[i].rumbo) assert.ok(entre(dr, 15, 45), `corte ${i}: rumbo ${dr}`);
    if (!pieza[i].zoom && !pieza[i].lugar && pieza[i].tipo !== 'acercar') assert.ok(entre(dz, 0.5, 1.5), `corte ${i}: zoom ${dz}`);
  }
  for (const k of m.kfs) assert.ok(Math.abs(k.rumbo) <= 60, `rumbo ${k.rumbo}`);
});

await caso('la pieza montada no da ningún aviso', () => {
  const avisos = avisosCamara(m.kfs, {...ctx, exentos: m.exentos});
  assert.deepEqual(avisos, []);
});

await caso('encadenar: sin corte, sin toma repetida y sigue donde acabó', () => {
  const e = montarPlanos([{tipo: 'establecer', lugar: 'Irak'}, {tipo: 'orbita', encadenar: true}], ctx);
  assert.equal(e.kfs.filter((k) => k.corte).length, 0);
  assert.equal(planosDe(e.kfs).length, 1);
  const ts = e.kfs.map((k) => k.t);
  assert.equal(new Set(ts).size, ts.length);
  const fin = e.kfs.find((k) => k.t === 5);
  assert.ok(fin && Math.abs(fin.zoom - (5.6 + 0.045 * 5)) < 0.002, JSON.stringify(fin));
});

await caso('acercar encadenado con salto grande: se alarga en vez de cortar', () => {
  const e = montarPlanos([{tipo: 'establecer', lugar: 'Irak'}, {tipo: 'acercar', hasta_lugar: 'Kuwait', encadenar: true}], ctx);
  const ult = e.kfs[e.kfs.length - 1];
  const r = (ult.zoom - 5.825) / (ult.t - 5);
  assert.ok(r <= CAMARA.limiteZoom + 1e-6, `zoom ${r}`);
  assert.equal(e.kfs.filter((k) => k.corte).length, 0);
});

await caso('órbita a 4°/s: se limita a 1,5°/s', () => {
  const e = montarPlanos([{tipo: 'orbita', lugar: 'Bagdad', velocidad: 4}], ctx);
  const r = ritmo(e.kfs[0], e.kfs[e.kfs.length - 1]);
  assert.ok(Math.abs(Math.abs(r.giro) - 1.5) < 0.01, `giro ${r.giro}`);
});

await caso('rumbo: una órbita que se saldría de ±60° gira al otro lado', () => {
  const e = montarPlanos([{tipo: 'orbita', lugar: 'Bagdad', rumbo: 57, velocidad: 1}], ctx);
  for (const k of e.kfs) assert.ok(Math.abs(k.rumbo) <= 60, `rumbo ${k.rumbo}`);
  assert.ok(e.notas.some((n) => n.includes('giro invertido')));
});

await caso('9:16: inclinación 55° por defecto (§7.9 de REELS-ESPECIFICACION); fuera del atlas no se limita el rumbo ni la inclinación mínima', () => {
  const v = montarPlanos([{tipo: 'establecer', lugar: 'Irak'}], {...ctx, vertical: true, anchoRef: 304});
  assert.equal(v.kfs[0].inclinacion, 55);
  const o = montarPlanos([{tipo: 'establecer', lugar: 'Irak', inclinacion: 40, rumbo: 120}], {...ctx, atlas: false});
  assert.equal(o.kfs[0].inclinacion, 40);
  assert.equal(o.kfs[0].rumbo, 120);
  const a = montarPlanos([{tipo: 'establecer', lugar: 'Irak', inclinacion: 40}], ctx);
  assert.equal(a.kfs[0].inclinacion, 50);
});

console.log('Director: avisos de cámara');

const kf = (t, zoom, rumbo = 0, inclinacion = 58, extra = {}) => ({t, centro: [44, 33], zoom, rumbo, inclinacion, curva: 'suave', vuelo: false, ...extra});
await caso('avisa del zoom de más de 0,12 niveles/s dentro del plano (el de antes: 3 → 6 en 5 s)', () => {
  const a = avisosCamara([kf(0, 3), kf(5, 6)]);
  assert.ok(a.some((x) => x.includes('el zoom va a')), a.join('\n'));
});
await caso('avisa del giro de más de 1,5°/s (la órbita de antes, 4°/s)', () => {
  const a = avisosCamara([kf(0, 6, 0, 58, {curva: 'lineal'}), kf(4, 6, 16, 58, {curva: 'lineal'})]);
  assert.ok(a.some((x) => x.includes('gira a')), a.join('\n'));
});
await caso('avisa del desplazamiento de más de 0,07 anchos/s y no lo hace en un vuelo o un tramo exento', () => {
  const lejos = {...kf(4, 6), centro: [46, 33]};
  assert.ok(avisosCamara([kf(0, 6), lejos]).some((x) => x.includes('se desplaza')));
  assert.ok(!avisosCamara([kf(0, 6), {...lejos, vuelo: true}]).some((x) => x.includes('se desplaza')));
  assert.ok(!avisosCamara([kf(0, 6), lejos], {exentos: [[0, 4]]}).some((x) => x.includes('se desplaza')));
});
await caso('no avisa de saltos a través de un corte, pero sí de un corte sin cambio de encuadre', () => {
  const a = avisosCamara([kf(0, 4, 0, 58, {curva: 'lineal'}), kf(4.99, 4.2, -4, 58, {curva: 'lineal'}), kf(5, 7, 25, 58, {corte: true, curva: 'lineal'}), kf(10, 7.2, 21, 58, {curva: 'lineal'})]);
  assert.deepEqual(a, []);
  const b = avisosCamara([kf(0, 4, 0, 58, {curva: 'lineal'}), kf(4.99, 4.2, -4, 58, {curva: 'lineal'}), kf(5, 4.3, 0, 58, {corte: true, curva: 'lineal'}), kf(10, 4.5, -4, 58, {curva: 'lineal'})]);
  assert.ok(b.some((x) => x.includes('casi sin cambio')), b.join('\n'));
});
await caso('avisa de planos de más de 8 s, rumbo de más de 60°, inclinación baja, grúa y cámara quieta', () => {
  const a = avisosCamara([kf(0, 5, 0, 58, {curva: 'lineal'}), kf(12, 5.3, 0, 58, {curva: 'lineal'})]);
  assert.ok(a.some((x) => x.includes('sin corte')), a.join('\n'));
  assert.ok(avisosCamara([kf(0, 5, 90), kf(5, 5.2, 90)]).some((x) => x.includes('±60')));
  assert.ok(avisosCamara([kf(0, 5, 0, 35), kf(5, 5.2, 0, 35)]).some((x) => x.includes('por debajo de 50')));
  assert.ok(avisosCamara([kf(0, 5, 0, 30, {curva: 'lineal'}), kf(5, 5.2, 0, 58, {curva: 'lineal'})]).some((x) => x.includes('inclinación cambia')));
  assert.ok(avisosCamara([kf(0, 5), kf(5, 5)]).some((x) => x.includes('quieta')));
});

console.log('Director: colores, fichas y líderes');

await caso('bandos: colores medidos, alias y mayúsculas', () => {
  assert.equal(colorDe('adversario'), '#E29D64');
  assert.equal(colorDe('Aliado'), '#679759');
  assert.equal(colorDe('bloque'), '#DD2736');
  assert.equal(colorDe('neutro'), '#9A9084');
  assert.equal(colorDe('tercero'), '#9A9084');
  assert.equal(colorDe('neutral'), '#D2C3B4');
  assert.equal(colorDe('neutral_claro'), '#D2C3B4');
  assert.equal(colorDe('#123456'), '#123456');
  assert.equal(colorDe(undefined, '#ABCDEF'), '#ABCDEF');
});

await caso('ancho de ficha: 44 px a z 7,6, ×1,86 por nivel y 12–15 px en plano general (z 5,6–5,85)', () => {
  assert.ok(Math.abs(anchoFichaPx(7.6) - 44) < 1e-9);
  assert.ok(Math.abs(anchoFichaPx(6.6) * 1.86 - 44) < 1e-9);
  assert.ok(entre(anchoFichaPx(5.6), 12, 15) && entre(anchoFichaPx(5.85), 12, 15), `${anchoFichaPx(5.6)} ${anchoFichaPx(5.85)}`);
});

await caso('hilera: n fichas por igual a lo largo del frente; paso en anchos de ficha y avisos fuera de 0,7–1,5', () => {
  const linea = [[44, 30.5], [46.5, 31.5]];
  const z = 7;
  const h = hileraDeFichas(linea, {n: 20, zoom: z});
  assert.equal(h.puntos.length, 20);
  const pasoPx = anchosEntre(h.puntos[0], h.puntos[1], z) * 960;
  assert.ok(Math.abs(pasoPx / anchoFichaPx(z) - h.paso) < 0.02, `${pasoPx / anchoFichaPx(z)} vs ${h.paso}`);
  const porPaso = hileraDeFichas(linea, {paso: 1, zoom: z});
  assert.ok(entre(porPaso.paso, 0.9, 1.1), `paso ${porPaso.paso}`);
  assert.ok(hileraDeFichas(linea, {n: 4, zoom: z}).avisos.length > 0);
});

await caso('ficha de líder: base 56 px a la izquierda y 12 arriba del punto en pantalla (media de f_0143 y f_0161), con cualquier rumbo', () => {
  for (const rumbo of [0, 30, -45]) {
    const vista = {zoom: 5.5, rumbo, inclinacion: 58};
    const cap = LUGARES.bagdad.centro;
    const s = sitioLider(cap, vista);
    // Proyección ortográfica local: derecha = (cos b, −sin b), adelante = (sin b, cos b) en (este, norte).
    const [x0, y0] = aMerc(cap);
    const [x1, y1] = aMerc(s);
    const k = 512 * 2 ** 5.5;
    const este = (x1 - x0) * k;
    const norte = -(y1 - y0) * k;
    const b = (rumbo * Math.PI) / 180;
    const derecha = este * Math.cos(b) - norte * Math.sin(b);
    const adelante = este * Math.sin(b) + norte * Math.cos(b);
    assert.ok(Math.abs(derecha + 56) < 0.5, `rumbo ${rumbo}: derecha ${derecha}`);
    assert.ok(Math.abs(adelante * Math.cos((58 * Math.PI) / 180) - 12) < 0.5, `rumbo ${rumbo}: arriba ${adelante * Math.cos((58 * Math.PI) / 180)}`);
  }
});

await caso('rótulo por defecto: apellido con partícula', () => {
  assert.equal(rotuloDe('Saddam Hussein'), 'HUSSEIN');
  assert.equal(rotuloDe('Mohammed bin Salman'), 'BIN SALMAN');
  assert.equal(rotuloDe('Xi Jinping'), 'JINPING');
});

console.log('Retratos: licencias (Wikimedia simulado)');

const dir = mkdtempSync(join(tmpdir(), 'retratos-'));
process.env.EE_CACHE_RETRATOS = dir;
const pedidas = [];
const LIC = {
  'PD.jpg': {lic: 'Public domain', autor: 'Daniel Torok', credito: 'The White House'},
  'BY.jpg': {lic: 'CC BY 4.0', autor: 'Kremlin.ru', credito: 'kremlin.ru'},
  'BYSA.jpg': {lic: 'CC BY-SA 3.0', autor: 'Fulano', credito: 'Trabajo propio'},
  'GFDL.jpg': {lic: 'GFDL', autor: 'Mengano', credito: 'Trabajo propio'},
  'AP.jpg': {lic: 'CC BY 2.0', autor: 'Evan Vucci', credito: 'AP Photo/Evan Vucci'},
};
const ENT = Object.fromEntries(Object.keys(LIC).map((f, i) => [`Q${i + 1}`, {id: `Q${i + 1}`, labels: {es: {value: `Persona ${f}`}},
  claims: {P31: [{mainsnak: {snaktype: 'value', datavalue: {value: {id: 'Q5'}}}, rank: 'normal'}],
    P18: [{mainsnak: {snaktype: 'value', datavalue: {value: f}}, rank: 'normal'}]}}]));
globalThis.fetch = async (url, init) => {
  const u = new URL(url);
  pedidas.push({url: String(url), ua: init?.headers?.['User-Agent']});
  const p = Object.fromEntries(u.searchParams);
  const json = (o) => new Response(JSON.stringify(o), {status: 200, headers: {'content-type': 'application/json'}});
  if (u.host === 'www.wikidata.org' && p.action === 'wbgetentities') {
    return json({entities: Object.fromEntries(p.ids.split('|').map((id) => [id, ENT[id] ?? {id, missing: ''}]))});
  }
  if (u.host === 'commons.wikimedia.org') {
    const f = p.titles.replace(/^File:/, '');
    const w = Number(p.iiurlwidth);
    return json({query: {pages: [{title: p.titles, imageinfo: [{url: `https://upload.wikimedia.org/x/${f}`,
      thumburl: `https://upload.wikimedia.org/x/${w}px-${f}`, thumbwidth: w, thumbheight: w, descriptionurl: `https://commons.wikimedia.org/wiki/File:${f}`,
      mime: 'image/jpeg', thumbmime: 'image/jpeg', extmetadata: {LicenseShortName: {value: LIC[f].lic}, Artist: {value: LIC[f].autor},
        Credit: {value: LIC[f].credito}, AttributionRequired: {value: LIC[f].lic.startsWith('CC') ? 'true' : 'false'}, NonFree: {value: 'false'}}}]}]}});
  }
  if (u.host === 'upload.wikimedia.org') return new Response(Buffer.from([0xff, 0xd8, 0xff, 0xd9]), {status: 200, headers: {'content-type': 'image/jpeg'}});
  return new Response('no', {status: 404});
};
const R = await import('../servidor/retratos.mjs');

await caso('clasificarLicencia: PD/CC0/CC BY sí; BY-SA solo aceptándola, con aviso; GFDL, NC y agencia no', () => {
  const c = R.clasificarLicencia;
  assert.equal(c('Public domain').permitida, true);
  assert.equal(c('PD-USGov').clase, 'dominio-publico');
  assert.equal(c('CC0').clase, 'cc0');
  assert.equal(c('CC BY 4.0').clase, 'cc-by');
  assert.equal(c('CC-BY-2.0').permitida, true);
  assert.equal(c('CC BY-SA 4.0').permitida, false);
  assert.ok(c('CC BY-SA 4.0', {aceptarBySa: true}).permitida && c('CC BY-SA 4.0', {aceptarBySa: true}).aviso);
  assert.equal(c('GFDL').permitida, false);
  assert.equal(c('GFDL', {aceptarBySa: true}).permitida, false);
  assert.equal(c('CC BY-NC-SA 2.0', {aceptarBySa: true}).permitida, false);
  assert.equal(c('CC BY 2.0', {credito: 'AP Photo/Evan Vucci'}).clase, 'agencia');
  assert.equal(c('Foo').permitida, false);
});

await caso('obtenerRetrato: dominio público y CC BY pasan; BY-SA, GFDL y agencia se rechazan por defecto', async () => {
  assert.equal((await R.obtenerRetrato({qid: 'Q1'})).clase, 'dominio-publico');
  assert.equal((await R.obtenerRetrato({qid: 'Q2'})).clase, 'cc-by');
  await assert.rejects(R.obtenerRetrato({qid: 'Q3'}), /copyleft/);
  const sa = await R.obtenerRetrato({qid: 'Q3', licencias: 'by-sa'});
  assert.ok(sa.permitida && sa.aviso);
  await assert.rejects(R.obtenerRetrato({qid: 'Q4', licencias: 'by-sa'}), /GFDL/);
  await assert.rejects(R.obtenerRetrato({qid: 'Q5'}), /agencia/);
  const todas = await R.obtenerRetrato({qid: 'Q4', licencias: 'todas'});
  assert.equal(todas.permitida, false);
});

await caso('peticiones a Wikimedia: User-Agent con nombre, versión y contacto; maxlag; miniaturas de ancho estándar', async () => {
  await R.obtenerRetrato({qid: 'Q2', ancho: 700, refrescar: true});
  assert.ok(pedidas.every((x) => /^ElectricEye\/\S+ \(https?:\/\/\S+\) Node\.js\/\S+$/.test(x.ua)), pedidas[0].ua);
  assert.ok(pedidas.filter((x) => /wikidata|commons/.test(x.url)).every((x) => x.url.includes('maxlag=5')));
  const anchos = pedidas.filter((x) => x.url.includes('iiurlwidth')).map((x) => Number(new URL(x.url).searchParams.get('iiurlwidth')));
  assert.ok(anchos.includes(960) && anchos.every((w) => [120, 250, 330, 500, 960, 1280, 1920].includes(w)), anchos.join(','));
});

rmSync(dir, {recursive: true, force: true});
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
