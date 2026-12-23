#!/usr/bin/env node
// Hora dorada sin teñir las piezas 3D (crítico 11-11, «De Necoclí a la ISS»: torre, losa y tanques beige-rosados).
// La película del mapa (src/lente-mapa.ts) vira el cuadro hacia R/B ≈ 1,45 con el sol bajo; sobre el acero eso daba beige.
// Ahora el calor de las piezas lo pone el sol 3D (src/luz-piezas3d.ts: sol cálido, cielo frío) y la película usa la marca de
// alfa de las capas 3D como máscara. Comprueba:
//  1. (sin navegador) la luz de las piezas con sol bajo: sol cálido (R/B ≥ 1,25) y cielo frío (B > R); a mediodía, neutra.
//  2. el proyecto de Necoclí lleva la hora dorada (ciudadHoraDorada) en 16:9 y 9:16.
//  3. (render SwiftShader 960×540) en t = 0, 4 y 32 s: la máscara cubre las piezas (≥ 300 px), las piezas quedan grises
//     (mediana de R/B por píxel ≤ 1,30 y más fría que el suelo; antes, torre 1,33 y losa 1,61; la mediana deja fuera
//     el resplandor de los motores) y el suelo sigue en hora dorada (R/B de la tierra, sin el agua, ≥ 1,25): la película no se ha apagado sin más.
// Uso: node scripts/prueba-dorada-piezas3d.mjs [puerto] [carpeta para guardar fotogramas]
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright-core';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const PUERTO = Number(process.argv[2] ?? 9083);
const GUARDAR = process.argv[3];
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// ── 1. Luz de las piezas ──
{
  const ruta = join(raiz, 'src', 'luz-piezas3d.ts');
  if (!existsSync(ruta)) ok(false, 'falta src/luz-piezas3d.ts (luz de hora dorada de las piezas 3D y máscara de la película)');
  else {
    const out = join(raiz, '.tmp', 'prueba-dorada-luz.mjs');
    mkdirSync(join(raiz, '.tmp'), {recursive: true});
    await build({entryPoints: [ruta], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent'});
    const L = await import(`${out}?${Date.now()}`);
    const srgb = (c) => { const h = c.getHex(); return {r: (h >> 16) / 255, b: (h & 255) / 255}; };
    // Con el cielo físico (src/cielo-fisico.ts, 23-12) el color sale de la elevación: calidez 1 es todo sol ≤ 10° y su
    // inversa da el borde (10°, sol de ~4000 K: R/B 1,20 en sRGB, como una cámara con balance de día). El sol más bajo del
    // mapa es 6° (solMapa); ahí se exige el sol cálido. Las fotos de referencia (referencias/cielo/) dan 1,78 a 2,8°.
    const d = Object.fromEntries(Object.entries(L.luzPiezas(1, 6)).map(([k, v]) => [k, v.getHex ? srgb(v) : v]));
    const m = Object.fromEntries(Object.entries(L.luzPiezas(0.3)).map(([k, v]) => [k, v.getHex ? srgb(v) : v]));
    ok(d.sol.r / d.sol.b >= 1.25 && d.cielo.b > d.cielo.r, `sol bajo (6°): sol cálido R/B ${(d.sol.r / d.sol.b).toFixed(2)}, cielo frío (B ${d.cielo.b.toFixed(2)} > R ${d.cielo.r.toFixed(2)})`);
    ok(m.sol.r / m.sol.b < 1.25, `sol alto: luz casi neutra (R/B ${(m.sol.r / m.sol.b).toFixed(2)})`);
  }
}

// ── 2. Proyecto de Necoclí en hora dorada ──
const proyectos = Object.fromEntries(['16x9', '9x16'].map((f) => [f, JSON.parse(readFileSync(join(raiz, 'scripts', 'cine-graficos', 'proyectos', `necocli-iss.${f}.json`), 'utf8'))]));
for (const [f, p] of Object.entries(proyectos)) ok(p.opciones.ciudadHoraDorada === true, `Necoclí ${f}: hora dorada activa`);

// ── 3. Render ──
const vite = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {cwd: raiz, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
const cerrar = () => { try { process.kill(-vite.pid, 'SIGTERM'); } catch { /* cerrado */ } };
process.on('exit', cerrar);
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('Vite no arranca')), 120000);
  vite.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } });
});
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((x) => existsSync(x));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFotosCine === 'function', null, {timeout: 240000});
  const TS = [0, 4, 32];
  const q = {...proyectos['16x9'], ancho: 960, alto: 540};
  const r = await pag.evaluate(async ([q, TS]) => {
    const mascaras = [];
    window.eeDepurarMascara3d = (m) => {
      const k = document.createElement('canvas'); k.width = q.ancho; k.height = q.alto;
      const x = k.getContext('2d', {willReadFrequently: true}); x.globalCompositeOperation = 'copy'; x.drawImage(m, 0, 0, k.width, k.height);
      mascaras.push(x.getImageData(0, 0, k.width, k.height).data);
    };
    const fotos = await window.eeFotosCine(q, q.ancho / 1.7778, TS, true);
    const res = [];
    for (let i = 0; i < fotos.length; i++) {
      const img = new Image(); img.src = fotos[i].url; await img.decode();
      const c = document.createElement('canvas'); c.width = q.ancho; c.height = q.alto;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data, m = mascaras[mascaras.length - fotos.length + i];
      let n = 0, sr = 0, sb = 0, s = 0, na = 0; const rb = [];
      for (let j = 0; m && j < d.length; j += 4) {
        // Solo el núcleo de la máscara (sus 4 vecinos marcados): el borde mezcla pieza y suelo.
        const w = q.ancho * 4;
        const dentro = [0, 4, -4, w, -w].every((o) => m[j + o + 3] === 254); // 254 = pieza sólida; 253 = grava/hollín (src/luz-piezas3d.ts)
        // Suelo = tierra: el agua (azul > rojo y < 0,5 de luz, la misma definición que execution/naturalidad_foto.py) conserva
        // su color medido de Sentinel-2 sin el viraje dorado (13-11, src/overlay.ts etalonajeFoto); contarla como «suelo»
        // bajaba el R/B del resto aunque la tierra siguiera dorada.
        // Y solo por debajo del 45 % del alto, la franja con que la película calibra la tierra (src/lente-mapa.ts) y que mide
        // prueba-cine-pelicula: arriba están el cielo y el aire lejano (R/B ≈ 1,0 en t=4, 15 % del cuadro), que no son suelo.
        const agua = (d[j + 2] > d[j] && 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2] < 127.5) || j < w * Math.floor(0.45 * q.alto);
        if (dentro) { rb.push((d[j] + 1) / (d[j + 2] + 1)); n++; } else if (m[j + 3] === 255) { if (agua) na++; else { sr += d[j]; sb += d[j + 2]; s++; } }
      }
      res.push({t: TS[i], n, piezas: rb.sort((a, b) => a - b)[rb.length >> 1] ?? 0, resto: sr / Math.max(1, sb), agua: na / Math.max(1, na + s), url: fotos[i].url});
    }
    return res;
  }, [q, TS]);
  for (const x of r) {
    if (GUARDAR) { mkdirSync(GUARDAR, {recursive: true}); writeFileSync(join(GUARDAR, `dorada-t${x.t}.jpg`), Buffer.from(x.url.split(',')[1], 'base64')); }
    ok(x.n >= 300, `t=${x.t}: máscara de piezas 3D (${x.n} px)`);
    ok(x.n >= 300 && x.piezas <= 1.3 && x.piezas <= x.resto - 0.04,
      `t=${x.t}: acero y hormigón grises con reflejo cálido, no beige (R/B ${x.piezas.toFixed(2)} ≤ 1,30 y bajo el suelo ${x.resto.toFixed(2)})`);
    ok(x.resto >= 1.25, `t=${x.t}: el suelo sigue en hora dorada (R/B de la tierra ${x.resto.toFixed(2)} ≥ 1,25; agua y cielo fuera, ${(x.agua * 100).toFixed(0)} % del cuadro sin piezas)`);
  }
} finally {
  await nav.close();
  cerrar();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: hora dorada sin teñir las piezas 3D');
process.exit(fallos ? 1 : 0);
