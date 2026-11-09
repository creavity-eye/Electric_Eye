// Prueba de la atmósfera de Bruneton en el globo (src/espacio/atmosfera.ts, docs/MAPA-HIPERREAL.md):
//  1. Sin navegador: las tres tablas precalculadas están y miden lo que deben (Float16 RGBA).
//  2. Con navegador (render.html, el motor del vídeo): determinismo (el mismo fotograma, pintado dos veces con otro en
//     medio, da los mismos píxeles); Bruneton cambia el cuadro frente al halo clásico; capturas antes/después del globo
//     y de las órbitas en 16:9 y 9:16, ES y EN, en docs/img/espacio/atmosfera/.
// Uso: node scripts/prueba-espacio-atmosfera.mjs [puerto] [--sin-navegador]   (necesita el build: npm run build)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {CAPAS_NUEVAS} from '../servidor/espacio.mjs';

const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 5898);
const fallos = [];
const ok = (cond, msg) => { if (!cond) fallos.push(msg); console.log(`${cond ? '✓' : '✗'} ${msg}`); };

// 1. Tablas
for (const [f, bytes] of [['transmittance.bin', 256 * 64 * 8], ['scattering.bin', 256 * 128 * 32 * 8], ['irradiance.bin', 64 * 16 * 8]]) {
  const r = `public/espacio/atmosfera/${f}`;
  ok(existsSync(r) && statSync(r).size === bytes, `tabla ${f}: ${existsSync(r) ? statSync(r).size : 0} bytes (esperados ${bytes})`);
}

if (!args.includes('--sin-navegador')) {
  const {chromium} = await import('playwright-core');
  const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
  const cerrar = () => { try { process.kill(-servidor.pid); } catch {} };
  let nav = null;
  try {
    for (let i = 0; i < 120; i++) {
      if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const pagina = async (clasica) => {
      const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
      await pag.routeWebSocket(/.*/, () => {});
      pag.on('pageerror', (e) => console.log('[página]', String(e)));
      pag.on('console', (m) => { if (m.type() === 'error') console.log('[consola]', m.text().slice(0, 600)); });
      if (clasica) await pag.addInitScript(() => { window.eeAtmosfera = 'clasica'; });
      await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
      await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 240000});
      return pag;
    };
    // Fecha dentro de la validez de los TLE (CelesTrak, ±3 días): así salen la ISS y los satélites de las capas.
    const tle = JSON.parse(readFileSync('public/espacio/tle/estaciones.json', 'utf8'));
    const fecha = new Date(Math.round(Date.parse(tle.descargado) / 3600e3) * 3600e3).toISOString();
    const proyecto = (ancho, alto, idioma, viaje) => ({
      version: 1, esquema: 2, id: 'prueba-atm', creado: fecha, nombre: 'Atmósfera', ancho, alto, fps: 30, duracion: 20,
      estilo: 'atlas', preset: null, marca: null, fuente: '',
      opciones: {relieve: false, terreno3d: false, globo: false, etiquetasPaises: false, ciudades: false, rios: false, mares: false, grano: 0, vineta: 0, desenfoque: 0, etalonaje: 0, idioma, idiomaElegido: true, ocultarRotulos: []},
      camara: [{id: 'a', t: 0, centro: [2, 20], zoom: 3, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
      elementos: [{id: 'esp', tipo: 'espacio', nombre: 'Espacio', desde: 0, hasta: 20, fundido: 0.01, fecha, viaje, orbitas: [],
        tramo: 4, pausa: 3, velocidad: 60, rotulos: true, leyenda: true, origen: [-40, 20], capas: {...CAPAS_NUEVAS}}],
    });
    const foto = async (pag, p, t) => {
      const ancho = p.ancho > p.alto ? 1280 : 540;
      await pag.evaluate(async ([p, t, a]) => window.eeFoto(p, a, t), [p, t, ancho]);
      await pag.waitForTimeout(1500);
      return pag.evaluate(async ([p, t, a]) => window.eeFoto(p, a, t), [p, t, ancho]);
    };
    const pixeles = (pag, url) => pag.evaluate(async (url) => {
      const im = new Image(); im.src = url; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      return Array.from(x.getImageData(0, 0, im.width, im.height).data);
    }, url);
    const dif = (a, b, umbral) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > umbral) n++; return n / (a.length / 4); };

    const nueva = await pagina(false);
    const vieja = await pagina(true);
    // Determinismo: mismo fotograma, otro en medio.
    {
      const p = proyecto(960, 540, 'es', ['globo', 'orbitas']);
      const a = await pixeles(nueva, await foto(nueva, p, 1));
      await foto(nueva, p, 9);
      const b = await pixeles(nueva, await foto(nueva, p, 1));
      const d = dif(a, b, 0);
      ok(d === 0, `determinismo: el mismo fotograma repetido difiere en el ${(d * 100).toFixed(3)} % de los píxeles`);
      const c = await pixeles(vieja, await foto(vieja, p, 1));
      const dv = dif(a, c, 24);
      ok(dv > 0.01, `Bruneton cambia el globo frente al halo clásico (${(dv * 100).toFixed(2)} % del cuadro)`);
    }
    // Capturas antes/después.
    const carpeta = 'docs/img/espacio/atmosfera';
    mkdirSync(carpeta, {recursive: true});
    for (const [ancho, alto, nombre] of [[1920, 1080, '16x9'], [1080, 1920, '9x16']]) {
      for (const idioma of ['es', 'en']) {
        for (const [plano, t] of [['globo', 1], ['orbitas', 9]]) {
          const p = proyecto(ancho, alto, idioma, ['globo', 'orbitas']);
          for (const [pag, cuando] of [[vieja, 'antes'], [nueva, 'despues']]) {
            const url = await foto(pag, p, t);
            writeFileSync(`${carpeta}/${plano}-${nombre}-${idioma}-${cuando}.png`, Buffer.from(url.split(',')[1], 'base64'));
          }
        }
      }
    }
    ok(true, `capturas en ${carpeta}/`);
  } finally {
    if (nav) await nav.close();
    cerrar();
  }
}

console.log(fallos.length ? `\n${fallos.length} fallo(s)` : '\nAtmósfera del globo: TODO BIEN');
process.exit(fallos.length ? 1 : 0);
