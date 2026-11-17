#!/usr/bin/env node
// Sin tierra falsa en el mar (17-11, pulido final; aprendizaje 14-11 «el mar de Nuuk a z17 con escalones blandos de ~50 px
// junto a la costa»). El sombreado de detalle (`dem-detalle`: hillshade del atlas, relieve nítido, altitud) usaba Terrarium
// de AWS directo, y por encima de 60° N Terrarium da cota POSITIVA en el agua (fiordo de Nuuk: 5–26 m donde OSM dice mar),
// que el sombreado exagerado dibujaba como bloques blandos de una celda z12 ampliada. servidor/dem-teselas.mjs la quita
// donde el mar de OSM (servidor/costa-teselas.mjs) está a > 12 m de la orilla. Sin navegador:
//  1. aplanarMar en sintético: tierra intacta, cota positiva del mar a 0, batimetría negativa conservada, fundido en la
//     orilla (sin escalón nuevo);
//  2. caso real de Nuuk (teselas z14 5838/4350–4351 con la caché de datos grandes; sin ella, aviso): la tesela cruda trae
//     la tierra falsa (p90 > 5 m en el mar) y la servida no (≤ 0,01 m), con la tierra igual bit a bit;
//  3. el estilo pide `dem-detalle` al servidor y las tres puertas (Vite, vite preview y servidor/iniciar.mjs) la sirven.
// Con el código anterior falla (no había módulo ni ruta).
import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fallos++; };
let dem = null;
try { dem = await import(join(RAIZ, 'servidor/dem-teselas.mjs')); } catch (e) { ok(false, `servidor/dem-teselas.mjs carga (${String(e.message).split('\n')[0]})`); }
const {codificarDistancia, decodificarDistancia, rutaCosta} = await import(join(RAIZ, 'servidor/costa-teselas.mjs'));
const {leerPng} = await import(join(RAIZ, 'servidor/gebco-teselas.mjs'));

// 1. Sintético: una orilla vertical (x < 128 tierra, x ≥ 128 mar) en una tesela de costa de 512 px.
if (dem) {
  const w = 512, n = 256, mPx = 2; // metros por píxel de la tesela de costa
  const rgb = Buffer.alloc(w * w * 3);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) rgb[3 * (y * w + x)] = codificarDistancia((x - 256 + 0.5) * mPx);
  const e = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) e[j * n + i] = i < 128 ? 40 + (j % 7) : (j % 2 ? 15 : -30);
  const antes = e.slice();
  dem.aplanarMar(e, n, {w, h: w, rgb});
  let tierra = true, marPos = 0, batim = true, salto = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = j * n + i, d = (i + 0.5 - 128) * 2 * mPx;
    if (d < 0 && e[p] !== antes[p]) tierra = false;
    if (d > 2 * dem.ORILLA_M + 4 && e[p] > 1e-3) marPos++;
    if (antes[p] < 0 && e[p] !== antes[p]) batim = false;
    if (i > 0 && j % 2 && (i - 1 + 0.5 - 128) > 0) salto = Math.max(salto, Math.abs(e[p] - e[p - 1])); // entre píxeles de mar
  }
  ok(tierra, 'sintético: la tierra no cambia ni un bit');
  ok(marPos === 0, `sintético: sin cota positiva mar adentro (${marPos} píxeles)`);
  ok(batim, 'sintético: la batimetría negativa se conserva');
  ok(salto <= 15 * 0.6, `sintético: fundido en la orilla, sin escalón de golpe (mayor paso ${salto.toFixed(1)} m de 15)`);
}

// 1b. Tierra adentro no se pide la orilla (coste): los Alpes no, Nuuk sí.
if (dem) {
  ok(!dem.cercaDelMar(12, 2132, 1462) && dem.cercaDelMar(12, 1459, 1087) && dem.cercaDelMar(14, 5838, 4351),
    'cercaDelMar: Chamonix (z12) tierra adentro sin orilla; Nuuk (z12 y z14) junto al mar');
}

// 2. Nuuk real.
{
  const dg = ['/tmp/claude-0/datos-grandes', join(RAIZ, 'datos-grandes'), process.env.EE_DATOS_GRANDES].filter(Boolean);
  // La orilla de la caché vigente (v6 al norte de 60°: sin islotes de relieve, 17-11).
  const hay = (y) => dg.some((d) => existsSync(rutaCosta(14, 5838, y, d)) && existsSync(join(d, 'terrarium', '14', '5838', `${y}.png`)));
  if (!dem || ![4350, 4351].every(hay)) {
    console.log('AVISO sin la caché de Nuuk (costa y terrarium z14 5838/4350–4351): se salta el caso real');
  } else {
    const base = dg.find((d) => existsSync(rutaCosta(14, 5838, 4351, d)));
    for (const y of [4350, 4351]) {
      const cruda = leerPng(readFileSync(join(base, 'terrarium', '14', '5838', `${y}.png`)));
      const costa = leerPng(readFileSync(rutaCosta(14, 5838, y, base)));
      const servida = leerPng(await dem.teselaDem(14, 5838, y));
      const cota = (p, i) => p.rgb[3 * i] * 256 + p.rgb[3 * i + 1] + p.rgb[3 * i + 2] / 256 - 32768;
      const marCruda = [], marServida = [];
      let tierraIgual = true;
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
        const q = 3 * ((2 * j + 1) * 512 + 2 * i + 1);
        const d = decodificarDistancia(costa.rgb[q]);
        const k = j * 256 + i;
        if (d > 3 * dem.ORILLA_M) { marCruda.push(cota(cruda, k)); marServida.push(cota(servida, k)); }
        if (d < -5 && cota(cruda, k) !== cota(servida, k)) tierraIgual = false;
      }
      marCruda.sort((a, b) => a - b);
      const p90 = marCruda[Math.floor(marCruda.length * 0.9)] ?? 0;
      ok(y === 4350 || p90 > 5, `Nuuk 14/5838/${y}: Terrarium crudo trae tierra falsa en el mar (p90 ${p90.toFixed(1)} m, ${marCruda.length} píxeles de mar)`);
      ok(Math.max(0, ...marServida) <= 0.01, `Nuuk 14/5838/${y}: la tesela servida no tiene cota positiva mar adentro (máx ${Math.max(0, ...marServida).toFixed(2)} m)`);
      ok(tierraIgual, `Nuuk 14/5838/${y}: la tierra sale igual que en Terrarium`);
    }
  }
}

// 3. Estilo y rutas.
{
  const est = readFileSync(join(RAIZ, 'src/estilos.ts'), 'utf8');
  ok(/'dem-detalle': \{type: 'raster-dem', tiles: \[abs\('dem-detalle\/'\) \+ '\{z\}\/\{x\}\/\{y\}\.png'\]/.test(est), 'src/estilos.ts: dem-detalle se pide al servidor, no a AWS directo');
  const vite = readFileSync(join(RAIZ, 'vite.config.ts'), 'utf8');
  ok((vite.match(/use\('\/dem-detalle', servirDem\)/g) ?? []).length === 2, 'vite.config.ts: la ruta en desarrollo y en vite preview');
  ok(/startsWith\('\/dem-detalle\/'\)/.test(readFileSync(join(RAIZ, 'servidor/iniciar.mjs'), 'utf8')), 'servidor/iniciar.mjs: la ruta en el servidor del usuario');
}

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO BIEN: sin tierra falsa en el mar');
process.exit(fallos ? 1 : 0);
