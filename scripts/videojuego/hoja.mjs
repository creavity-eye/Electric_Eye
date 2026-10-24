// Hojas antes/después del estilo «videojuego» (H, fase 1): para cada plantilla, arriba tres fotogramas con su estilo y
// abajo los mismos con el estilo videojuego (opciones del estilo + cámara de estrategia de src/videojuego.ts, como al
// elegirlo en el editor). Salida: docs/img/videojuego-<plantilla>.jpg.
// Uso: BASE=http://127.0.0.1:<puerto de un Vite de este repo> node --experimental-strip-types --no-warnings \
//        scripts/videojuego/hoja.mjs [naval ataque]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {camaraEstrategia} from '../../src/videojuego.ts';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = process.env.BASE ?? 'http://127.0.0.1:5174';
const PLANTILLAS = process.argv.slice(2).length ? process.argv.slice(2) : ['naval', 'ataque'];
// Las opciones del estilo, sacadas de OPCIONES_DE_ESTILO (src/proyecto.ts) para no copiarlas a mano.
const fuente = readFileSync(join(RAIZ, 'src', 'proyecto.ts'), 'utf8');
const OPC = Function(`return {${fuente.match(/\n  videojuego: \{([^}]*)\}/)[1]}}`)();

const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const ejecutable = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch({...(ejecutable ? {executablePath: ejecutable} : {}), args: ['--ignore-gpu-blocklist', ...sw]});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});

for (const id of PLANTILLAS) {
  const t0 = Date.now();
  const antes = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `${id}.16x9.json`), 'utf8'));
  const despues = {...antes, estilo: 'videojuego', preset: null, opciones: {...antes.opciones, ...OPC}, camara: camaraEstrategia(antes.camara)};
  const tiempos = [0.3, 0.6, 0.9].map((f) => Math.round(antes.duracion * f * 10) / 10);
  const url = await pag.evaluate(async ([pares, tiempos, titulo]) => {
    const filas = [];
    for (const p of pares) {
      const fila = [];
      for (const t of tiempos) {
        const img = new Image();
        img.src = await window.eeFoto(p, 960, t);
        await img.decode();
        fila.push(img);
      }
      filas.push(fila);
    }
    const W = 800, H = 450, M = 12, CAB = 64, ROT = 34;
    const c = document.createElement('canvas');
    c.width = 3 * W + 4 * M;
    c.height = CAB + 2 * (ROT + H) + 2 * M;
    const g = c.getContext('2d');
    g.fillStyle = '#16181C';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#EEE';
    g.font = '600 30px sans-serif';
    g.fillText(titulo, M, 44);
    filas.forEach((fila, i) => {
      const y = CAB + i * (ROT + H + M);
      g.font = '600 22px sans-serif';
      g.fillStyle = i ? '#FFB020' : '#BBB';
      g.fillText(i ? `DESPUÉS · estilo videojuego (cámara de estrategia, piezas con luz de juego)` : `ANTES · estilo ${pares[0].estilo}`, M, y + 24);
      fila.forEach((im, j) => {
        g.drawImage(im, M + j * (W + M), y + ROT, W, H);
        g.fillStyle = 'rgba(0,0,0,0.6)';
        g.fillRect(M + j * (W + M), y + ROT, 90, 30);
        g.fillStyle = '#FFF';
        g.font = '600 18px sans-serif';
        g.fillText(`t = ${tiempos[j]} s`, M + j * (W + M) + 8, y + ROT + 21);
      });
    });
    return c.toDataURL('image/jpeg', 0.86);
  }, [[antes, despues], tiempos, `Plantilla «${id}» · antes y después del estilo videojuego`]);
  const salida = join(RAIZ, 'docs', 'img', `videojuego-${id}${process.env.SUFIJO ?? ''}.jpg`);
  mkdirSync(dirname(salida), {recursive: true});
  writeFileSync(salida, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${id} en ${Math.round((Date.now() - t0) / 1000)} s → ${salida}`);
}
await nav.close();
