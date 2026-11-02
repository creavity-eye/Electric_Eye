// Rendimiento de las multitudes (modo videojuego): mismo fotograma de Azincourt (estilo videojuego, carga montada)
// con y sin multitud (window.eeSinMultitud), mediana de 5 capturas, y el recuento de figuras/flechas/polvo.
// Uso: BASE=http://127.0.0.1:<puerto Vite> node --experimental-strip-types --no-warnings scripts/videojuego/perf-multitud.mjs
import {existsSync, readFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = process.env.BASE ?? 'http://127.0.0.1:5174';
const fuente = readFileSync(join(RAIZ, 'src', 'proyecto.ts'), 'utf8');
const OPC = Function(`return {${fuente.match(/\n  videojuego: \{([^}]*)\}/)[1]}}`)();
const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', 'batalla-historica-azincourt.16x9.json'), 'utf8'));
p.elementos = p.elementos.map((e) => (e.tipo === 'ruta' && /Carga francesa/.test(e.nombre) ? {...e, movil: 'caballeros', trazo: 6} : e));
const proy = {...p, estilo: 'videojuego', preset: null, opciones: {...p.opciones, ...OPC}};
const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const ejecutable = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((x) => existsSync(x));
const nav = await chromium.launch({...(ejecutable ? {executablePath: ejecutable} : {}), args: ['--ignore-gpu-blocklist', ...sw]});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
await pag.goto(`${BASE}/render.html`);
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
const r = await pag.evaluate(async (proy) => {
  const medir = async (sin) => {
    window.eeSinMultitud = sin;
    await window.eeFoto(proy, 960, 16.5); // calienta
    const ts = [];
    for (let i = 0; i < 5; i++) { const a = performance.now(); await window.eeFoto(proy, 960, 16.5 + i * 0.1); ts.push(performance.now() - a); }
    return {mediana: ts.sort((x, y) => x - y)[2], cuenta: sin ? null : window.eeMultitud()};
  };
  return {antes: await medir(true), despues: await medir(false)};
}, proy);
console.log(JSON.stringify(r));
await nav.close();
