#!/usr/bin/env node
// Fotogramas de los encendidos de la misión Starship con el motor real (render.html → eeFotos), para medir las llamas
// con execution/medir_llama.py y montar las láminas antes/después (docs/img/llamas-*.jpg).
// Uso (Vite del worktree en marcha; con flock /tmp/claude-0/chromium.lock):
//   node scripts/llamas-fotogramas.mjs --puerto=5181 --salida=.tmp/llamas/despues [--escala=0.5] [--formato=16x9|9x16|ambos]
//        [--tiempos=2.9,5.9,9.35,17.2,20.5,29.2] [--rafaga=0.1,4]   (ráfaga: paso y n.º de fotogramas por tiempo, parpadeo)
// Escribe <salida>/<formato>-t<tiempo>.jpg y <salida>/fotos.json con el ms por fotograma y el estado de la misión.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const op = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const PUERTO = op('puerto', '5181');
const SAL = resolve(op('salida', join(RAIZ, '.tmp/llamas')));
const ESCALA = +op('escala', 0.5);
// Tiempos del proyecto necocli-iss (reloj de la misión: elemento desde 0,5 s): T+0 ≈ 2,9, T+10 ≈ 5,9, T+60 ≈ 9,35,
// separación en caliente ≈ 17,2, encendido de vuelta ≈ 20,5, encendido de aterrizaje ≈ 29,2.
export const TIEMPOS_LLAMAS = [2.9, 5.9, 9.35, 17.2, 20.5, 29.2];
const tiempos = op('tiempos', '') ? op('tiempos', '').split(',').map(Number) : TIEMPOS_LLAMAS;
const [paso, n] = op('rafaga', '0,1').split(',').map(Number);
const formatos = op('formato', 'ambos') === 'ambos' ? ['16x9', '9x16'] : [op('formato', '16x9')];
mkdirSync(SAL, {recursive: true});
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const salida = {fotos: []};
try {
  for (const f of formatos) {
    const p0 = JSON.parse(readFileSync(join(RAIZ, `scripts/cine-graficos/proyectos/necocli-iss.${f}.json`), 'utf8'));
    const p = {...p0, ancho: Math.round((p0.ancho * ESCALA) / 2) * 2, alto: Math.round((p0.alto * ESCALA) / 2) * 2};
    // Una página por formato (un «Context Lost» no se arrastra al siguiente).
    const pag = await nav.newPage({viewport: {width: Math.max(p.ancho, 800), height: Math.max(p.alto, 600)}});
    pag.on('pageerror', (e) => console.log('error:', e.message));
    await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 300000});
    await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 300000});
    const ts = tiempos.flatMap((t) => Array.from({length: n}, (_, i) => +(t + i * paso).toFixed(3)));
    const t0 = Date.now();
    const r = await pag.evaluate(([pp, a, tt]) => window.eeFotosCine(pp, a, tt, true), [p, p.ancho, ts]);
    const ms = (Date.now() - t0) / Math.max(1, ts.length);
    for (const foto of r) {
      if (!foto?.url) { console.log('sin imagen', f, foto?.t); continue; }
      const nombre = `${f}-t${foto.t.toFixed(2).padStart(5, '0')}.jpg`;
      writeFileSync(join(SAL, nombre), Buffer.from(foto.url.split(',')[1], 'base64'));
      salida.fotos.push({formato: f, t: foto.t, archivo: nombre, msMedio: Math.round(ms), mision: foto.cajas?.mision ?? null});
      console.log(nombre);
    }
    console.log(f, `${ts.length} fotogramas, ${Math.round(ms)} ms de media (con la carga de teselas)`);
    await pag.close();
  }
} finally {
  await nav.close();
  writeFileSync(join(SAL, 'fotos.json'), JSON.stringify(salida, null, 1));
}
