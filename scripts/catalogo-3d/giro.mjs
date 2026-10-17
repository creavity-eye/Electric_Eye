// GIF de la cabecera del catálogo 3D (docs/img/catalogo-3d-giro.gif): seis piezas emblemáticas girando 360° sobre el
// suelo de atlas, con su nombre, país y largo (o alto) real. Abre scripts/catalogo-3d/giro.html en Chromium sin
// interfaz (swiftshader, sin tarjeta gráfica), guarda los fotogramas en .tmp/giro/ y los codifica con ffmpeg
// (paleta propia, 640 px, 12 fps; < 4 MB). Arranca su propio Vite (puerto 5893, o PUERTO_GIRO) y lo cierra al terminar.
// Uso: node scripts/catalogo-3d/giro.mjs [salida.gif]
import {execFileSync} from 'node:child_process';
import {mkdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {createServer} from 'vite';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const salida = resolve(process.argv[2] ?? join(RAIZ, 'docs', 'img', 'catalogo-3d-giro.gif'));
const puerto = Number(process.env.PUERTO_GIRO ?? 5893);
const N = 30; // fotogramas por vuelta (12°)
// [clave, país de la pintura, elevación (°), distancia (radios), título, pie]
const PIEZAS = [
  ['f-35', 'USA', 24, 2.9, 'F-35 Lightning II', 'Estados Unidos · 15,7 m'],
  ['kheibar-shekan-tel', 'IRN', 20, 3.6, 'Kheibar Shekan', 'Irán · lanzador de 10,8 m'],
  ['merkava-4', 'ISR', 24, 3.1, 'Merkava Mk IV', 'Israel · 9,04 m'],
  ['fujian', 'CHN', 26, 3.0, 'Fujian (Type 003)', 'China · 316 m'],
  ['su-57', 'RUS', 24, 2.9, 'Su-57', 'Rusia · 20,1 m'],
  ['torre-eiffel', undefined, 10, 4.3, 'Torre Eiffel', 'París · 330 m'],
];

const dir = join(RAIZ, '.tmp', 'giro');
rmSync(dir, {recursive: true, force: true});
mkdirSync(dir, {recursive: true});
const servidor = await createServer({root: RAIZ, configFile: resolve(RAIZ, 'vite.config.ts'), server: {port: puerto, strictPort: true},
  logLevel: 'error'});
await servidor.listen();
const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const pag = await nav.newPage({viewport: {width: 1280, height: 720}});
  pag.on('pageerror', (e) => console.log('[página]', e.message));
  await pag.goto(`http://localhost:${puerto}/scripts/catalogo-3d/giro.html`, {timeout: 300000});
  await pag.waitForFunction(() => window.listo, null, {timeout: 300000});
  let k = 0;
  for (const [clave, pais, el, dist] of PIEZAS) {
    for (let i = 0; i < N; i++) {
      const url = await pag.evaluate((a) => window.foto(...a), [clave, pais, 200 + (360 * i) / N, el, dist]);
      writeFileSync(join(dir, `f${String(k++).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(`  ✓ ${clave}`);
  }
} finally {
  await nav.close();
  await servidor.close();
}

// Rótulos con ffmpeg (drawtext, Oswald e Inter del proyecto) y GIF con paleta propia.
const fuente = (f) => relative(RAIZ, join(RAIZ, 'public', 'fuentes', f)).replaceAll('\\', '/');
const texto = (s) => s.replaceAll(':', '\\:').replaceAll("'", "\\'");
const rotulos = PIEZAS.flatMap(([, , , , titulo, pie], i) => {
  const en = `enable='between(n,${i * N},${i * N + N - 1})'`;
  return [
    `drawtext=fontfile=${fuente('Oswald.ttf')}:text='${texto(titulo.toUpperCase())}':x=48:y=h-150:fontsize=60:fontcolor=0x2A2A26:box=1:boxcolor=0xE6DED2@0.8:boxborderw=10:${en}`,
    `drawtext=fontfile=${fuente('Inter.ttf')}:text='${texto(pie)}':x=50:y=h-66:fontsize=34:fontcolor=0x5A5248:box=1:boxcolor=0xE6DED2@0.8:boxborderw=8:${en}`,
  ];
});
const filtro = [...rotulos, `drawtext=fontfile=${fuente('Inter.ttf')}:text='Catálogo 3D · Electric Eye':x=w-tw-40:y=40:fontsize=34:fontcolor=0x7A7064`,
  'scale=640:-1:flags=lanczos', 'split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle']
  .join(',');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '12', '-i', join(dir, 'f%04d.png'), '-vf', filtro, salida],
  {cwd: RAIZ, stdio: 'inherit'});
console.log(`${relative(RAIZ, salida)}: ${(statSync(salida).size / 1e6).toFixed(2)} MB`);
