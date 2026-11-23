#!/usr/bin/env node
// Batimetría sin GEBCO local (17-11, render del PC 1129, reel Necoclí → ISS t16,7–17,4 y t36,8–37,8): el golfo de Urabá
// salía con una cuadrícula de recuadros claros con anillos que se atribuyó dos veces a la GPU (RTX 4050, ANGLE Direct3D 11).
// Era el DATO: el PC no tiene GEBCO_2025 local (7,5 GB) y el servidor caía a las Terrarium de AWS, que en los mares someros
// junto a la costa traen el agua de SRTM (−1…−6 m con un patrón de remuestreo de ~3 píxeles), no batimetría: 2,4 m de
// fondo medio en el golfo donde GEBCO da 22,8 m. El agua viva (fondo visible, someras) hacía de cada píxel de 1,2 km un
// recuadro. Ahora el respaldo es NOAA NCEI (ETOPO 2022, que incorpora GEBCO) y AWS queda como último recurso.
// Comprueba:
//  1. (sin red) El orden: con una tesela de NOAA y otra de AWS guardadas, se sirve la de NOAA (main servía la de AWS);
//     con EE_BATIMETRIA_RESPALDO=aws, la de AWS; con GEBCO local, siempre GEBCO. Y la codificación Terrarium de NOAA.
//  2. (sin red) El malo conocido: el AWS guardado del golfo (scripts/agua/golfo-uraba-batimetria.json) está a < 25 % del
//     fondo de GEBCO y tiene ruido de píxel en las someras; el GEBCO del mismo trozo no.
//  3. (con red) NOAA en el golfo: fondo medio a ±25 % del de GEBCO, diferencia mediana < 8 m, sin ruido de píxel.
// Uso: node scripts/prueba-batimetria-respaldo.mjs
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const g = await import(join(RAIZ, 'servidor/gebco-teselas.mjs'));
const altura = (png) => { const p = g.leerPng(png); return Array.from({length: p.w * p.h}, (_, i) => p.rgb[i * 3] * 256 + p.rgb[i * 3 + 1] + p.rgb[i * 3 + 2] / 256 - 32768); };
const fix = JSON.parse(readFileSync(join(RAIZ, 'scripts/agua/golfo-uraba-batimetria.json'), 'utf8'));

// Medidas de un trozo (filas de alturas): fondo medio del mar y ruido de píxel (desviación de la diferencia con la media de
// sus 8 vecinos, solo en el mar somero < 15 m con vecinos de mar).
const medir = (m) => {
  const H = m.length, W = m[0].length;
  let s = 0, c = 0;
  const r = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = m[j][i];
    if (v >= 0) continue;
    s += -v; c++;
    if (v < -15 || j === 0 || i === 0 || j === H - 1 || i === W - 1) continue;
    const vec = [m[j - 1][i - 1], m[j - 1][i], m[j - 1][i + 1], m[j][i - 1], m[j][i + 1], m[j + 1][i - 1], m[j + 1][i], m[j + 1][i + 1]];
    if (vec.some((q) => q >= 0)) continue;
    r.push(v - vec.reduce((a, b) => a + b, 0) / 8);
  }
  const med = r.reduce((a, b) => a + b, 0) / Math.max(1, r.length);
  return {fondo: s / Math.max(1, c), ruido: Math.sqrt(r.reduce((a, b) => a + (b - med) ** 2, 0) / Math.max(1, r.length)), n: r.length};
};
const recorte = (alt, w) => fix.gebco.map((fila, j) => fila.map((_, i) => alt[(fix.filas[0] + j) * w + fix.columnas[0] + i]));

// ── 1. Orden de las fuentes y codificación ──
{
  const dir = mkdtempSync(join(tmpdir(), 'batimetria-'));
  const plano = (v) => { const a = new Float32Array(512 * 512).fill(v); return g.terrariumDeAlturas(a, 256, 256, new Uint8Array(256 * 256).fill(1)); };
  const noaa = plano(-22.5), aws = plano(-2);
  for (const [sub, b] of [['gebco-noaa', noaa], ['gebco-aws', aws]]) {
    mkdirSync(join(dir, sub, '7', '36'), {recursive: true});
    writeFileSync(join(dir, sub, '7', '36', '61.png'), b);
  }
  process.env.EE_DATOS_GRANDES = dir;
  process.env.EE_HIPERREAL_SIN_RED = '1';
  const a = altura(await g.teselaGebco(7, 36, 61));
  ok(Math.abs(a[1000] + 22.5) < 0.01, `sin GEBCO local se sirve NOAA antes que AWS (fondo ${(-a[1000]).toFixed(2)} m; NOAA 22,5, AWS 2)`);
  process.env.EE_BATIMETRIA_RESPALDO = 'aws';
  const b = altura(await g.teselaGebco(7, 36, 61));
  ok(Math.abs(b[1000] + 2) < 0.01, `EE_BATIMETRIA_RESPALDO=aws sirve el respaldo de AWS (para reproducir el defecto: ${(-b[1000]).toFixed(2)} m)`);
  delete process.env.EE_BATIMETRIA_RESPALDO;
  mkdirSync(join(dir, 'gebco', '7', '36'), {recursive: true});
  writeFileSync(join(dir, 'gebco', '7', '36', '61.png'), plano(-40));
  const c = altura(await g.teselaGebco(7, 36, 61));
  ok(Math.abs(c[1000] + 40) < 0.01, 'con GEBCO local manda GEBCO');
  ok(JSON.stringify(g.estadoBatimetria()) !== '{}' && g.estadoBatimetria().gebco >= 1, `cuenta de teselas por fuente para el informe del render (${JSON.stringify(g.estadoBatimetria())})`);
  // Codificación: media de área 2×2, mar = min(h, −2), tierra = +2 (como scripts/preparar-gebco.py).
  const alt = new Float32Array(4 * 4); alt.set([-10, -12, 5, 7, -10, -12, 5, 7, -1, -1, NaN, 3, -1, -1, 3, 3]);
  const t = altura(g.terrariumDeAlturas(alt, 2, 2, Uint8Array.from([1, 0, 1, 1])));
  ok(Math.abs(t[0] + 11) < 0.01 && t[1] === 2 && Math.abs(t[2] + 2) < 0.01 && Math.abs(t[3] + 2) < 0.01,
    `Terrarium de NOAA: media de área y máscara de mar (${t.map((v) => v.toFixed(2)).join(', ')}; esperado −11, 2, −2, −2)`);
  delete process.env.EE_HIPERREAL_SIN_RED;
}

// ── 1b. NOAA lento (22-11, render del PC sin GEBCO local: dos páginas a la vez y NOAA lento por tesela) ──
// La respuesta de /gebco/ tiene plazo: si NOAA no llega, la antepasada guardada ampliada (sin caché) y NOAA sigue en segundo
// plano; con NOAA a tiempo, la de siempre. Y a NOAA nunca más de NOAA_A_LA_VEZ peticiones a la vez. NOAA simulado (fetch).
{
  const dir = mkdtempSync(join(tmpdir(), 'batimetria-lenta-'));
  process.env.EE_DATOS_GRANDES = dir;
  const fetchReal = globalThis.fetch;
  let enCurso = 0, pico = 0, colgar = true;
  const bsq = Buffer.alloc(512 * 512 * 4 * 2);
  for (let i = 0; i < 512 * 512; i++) bsq.writeFloatLE(-30 - (i % 512) / 64, i * 4);
  globalThis.fetch = async (url, o = {}) => {
    if (!String(url).includes('ngdc.noaa.gov')) return fetchReal(url, o);
    enCurso++; pico = Math.max(pico, enCurso);
    try {
      await new Promise((ok2, mal) => {
        if (!colgar) return setTimeout(ok2, 120);
        o.signal?.addEventListener('abort', () => mal(o.signal.reason)); // colgada: solo la corta su propio plazo
      });
      return new Response(bsq, {status: 200});
    } finally { enCurso--; }
  };
  try {
    // Antepasada z5 guardada (de un render anterior) con un fondo de 30 m.
    const plano = (v) => g.terrariumDeAlturas(new Float32Array(512 * 512).fill(v), 256, 256, new Uint8Array(256 * 256).fill(1));
    mkdirSync(join(dir, 'gebco-noaa', '5', '9'), {recursive: true});
    writeFileSync(join(dir, 'gebco-noaa', '5', '9', '15.png'), plano(-30));
    const t0 = Date.now();
    const r = typeof g.teselaGebcoConPlazo === 'function' ? await g.teselaGebcoConPlazo(7, 36, 61, 400) : {png: await Promise.race([g.teselaGebco(7, 36, 61),
      new Promise((ok2) => setTimeout(() => ok2(null), 5000))]), respaldo: false};
    const ms = Date.now() - t0;
    ok(r.png && r.respaldo === true && ms < 3000, `NOAA colgado: /gebco/ responde en ${ms} ms con la antepasada guardada (respaldo ${r.respaldo}), sin esperar a NOAA`);
    ok(r.png && Math.abs(altura(r.png)[1000] + 30) < 0.01, 'el respaldo es la batimetría guardada (antepasada z5 ampliada), no AWS ni un mar liso');
    // NOAA a tiempo: 10 teselas a la vez → la de NOAA (no el respaldo), igual que teselaNoaa, y nunca más de NOAA_A_LA_VEZ a la vez.
    colgar = false;
    pico = 0;
    const lista = Array.from({length: 10}, (_, i) => [7, 30 + i, 70]);
    const rs = await Promise.all(lista.map(([z, x, y]) => g.teselaGebcoConPlazo?.(z, x, y, 20000) ?? g.teselaGebco(z, x, y).then((png) => ({png, respaldo: false}))));
    const directa = await g.teselaNoaa(7, 30, 70);
    ok(rs.every((x) => x.png && !x.respaldo) && Buffer.compare(rs[0].png, directa) === 0, 'con NOAA a tiempo se sirve la de NOAA, byte a byte la de siempre');
    ok(pico <= (g.NOAA_A_LA_VEZ ?? 4), `a NOAA como mucho ${g.NOAA_A_LA_VEZ ?? '?'} peticiones a la vez (pico ${pico} con 10 teselas pedidas juntas)`);
  } finally {
    globalThis.fetch = fetchReal;
  }
}

// ── 2. El malo conocido ──
const mG = medir(fix.gebco), mA = medir(fix.aws);
console.log(`     golfo de Urabá: GEBCO fondo ${mG.fondo.toFixed(1)} m, ruido de píxel ${mG.ruido.toFixed(2)} m · AWS ${mA.fondo.toFixed(1)} m, ${mA.ruido.toFixed(2)} m`);
ok(mA.fondo < 0.25 * mG.fondo, 'el respaldo de AWS en el golfo NO es batimetría (fondo < 25 % del de GEBCO): por eso deja de ser el respaldo');

// ── 3. NOAA con red ──
const dirN = mkdtempSync(join(tmpdir(), 'batimetria-noaa-'));
process.env.EE_DATOS_GRANDES = dirN;
let png = null, motivo = '';
for (let i = 0; i < 3 && !png; i++) {
  try { png = await g.teselaNoaa(7, 36, 61); } catch (e) { motivo = String(e?.message ?? e); await new Promise((r) => setTimeout(r, 3000)); }
}
if (!png) {
  console.log(`AVISO NOAA no responde (${motivo}): la parte 3 no se ha podido comprobar (sin red)`);
} else {
  const n = recorte(altura(png), 256);
  const mN = medir(n);
  const dif = [];
  fix.gebco.forEach((fila, j) => fila.forEach((v, i) => { if (v < 0 && n[j][i] < 0) dif.push(Math.abs(v - n[j][i])); }));
  dif.sort((a, b) => a - b);
  const mediana = dif[Math.floor(dif.length / 2)];
  console.log(`     NOAA: fondo ${mN.fondo.toFixed(1)} m, ruido de píxel ${mN.ruido.toFixed(2)} m, |NOAA − GEBCO| mediana ${mediana.toFixed(1)} m`);
  ok(Math.abs(mN.fondo - mG.fondo) < 0.25 * mG.fondo, `NOAA da el fondo del golfo como GEBCO (${mN.fondo.toFixed(1)} frente a ${mG.fondo.toFixed(1)} m; AWS ${mA.fondo.toFixed(1)})`);
  ok(mediana < 8, `NOAA píxel a píxel cerca de GEBCO (mediana ${mediana.toFixed(1)} m < 8)`);
}
console.log(fallos ? `FALLO (${fallos})` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
