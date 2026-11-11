// Láminas antes/después de la luz del relieve por estilo (encargo «mapas de mayor nivel», agente B): para cada estilo,
// las zonas de prueba de montaña (Alpes suizos, estrecho de Taiwán) con y sin la luz del relieve + perspectiva aérea.
// Mide cada fotograma con execution/medir_estilo_video.py y guarda docs/img/mapas-nivel/relieve-<estilo>.jpg
// (fila de arriba: antes; abajo: después) y docs/img/mapas-nivel/relieve-medidas.json.
// Uso: node scripts/laminas-relieve.mjs [puerto=8971] [estilos separados por comas]   (arranca su propio Vite)
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 8971);
const ESTILOS = (process.argv[3] ?? 'atlas,hiperreal,satelite,noche,realista,documental,grabado,minimal,calles,geopolitico,videojuego,hipsometrico,tierra,coberturas,luces,noche-dramatica').split(',');
const SALIDA = 'docs/img/mapas-nivel';
const ZONAS = [
  {id: 'alpes', centro: [7.9, 46.55], zoom: 10.6, rumbo: 160, inclinacion: 58},
  {id: 'taiwan', centro: [120.95, 23.75], zoom: 9.2, rumbo: 70, inclinacion: 50},
];
const proyecto = (estilo, z, luz) => ({version: 1, esquema: 2, id: `relieve-${estilo}-${z.id}`, nombre: 'Relieve', creado: '2026-11-11T12:00:00Z',
  ancho: 1280, alto: 720, fps: 30, duracion: 4, estilo,
  opciones: {idioma: 'es', idiomaElegido: true, relieve: true, etiquetasPaises: false, ciudades: false, rios: true, mares: false,
    luzRelieve: luz, perspectivaAerea: luz && process.env.SIN_BRUMA !== '1', solLat: z.centro[1], solFecha: '2026-11-13', ...(estilo === 'hiperreal' ? {acabado: 'hiperreal'} : {})},
  camara: [{id: 'a', t: 0, centro: z.centro, zoom: z.zoom, rumbo: z.rumbo, inclinacion: z.inclinacion, curva: 'suave', vuelo: false}], elementos: []});

const srv = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const tmp = mkdtempSync(join(tmpdir(), 'laminas-relieve-'));
let nav = null;
const fin = async (c) => { await nav?.close().catch(() => {}); try { process.kill(-srv.pid); } catch {} rmSync(tmp, {recursive: true, force: true}); process.exit(c); };
try {
  const base = `http://127.0.0.1:${PUERTO}`;
  for (let i = 0; i < 240 && !(await fetch(`${base}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 600000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
  mkdirSync(SALIDA, {recursive: true});
  const medidas = {};
  for (const estilo of ESTILOS) {
    const rutas = [];
    for (const luz of [false, true]) for (const z of ZONAS) {
      const p = proyecto(estilo, z, luz);
      await pag.evaluate(([p]) => window.eeFoto(p, 960, 0), [p]); // teselas a la caché (y al servidor)
      await pag.waitForTimeout(2500);
      const url = await pag.evaluate(([p]) => window.eeFoto(p, 960, 0), [p]);
      const r = join(tmp, `${estilo}-${z.id}-${luz ? 'despues' : 'antes'}.${url.startsWith('data:image/png') ? 'png' : 'jpg'}`);
      writeFileSync(r, Buffer.from(url.split(',')[1], 'base64'));
      rutas.push(r);
    }
    const m = JSON.parse(spawnSync('python3', ['execution/medir_estilo_video.py', '-', '--imagenes', ...rutas], {encoding: 'utf8'}).stdout || '{}');
    medidas[estilo] = Object.fromEntries(rutas.map((r) => [r.split('/').pop().replace(/\.(png|jpg)$/, ''), m[r]]));
    const py = `from PIL import Image\nimport sys\nr=sys.argv[2:]\nims=[Image.open(x).convert('RGB') for x in r]\nw,h=ims[0].size\nL=Image.new('RGB',(2*w,2*h))\nfor i,im in enumerate(ims): L.paste(im.resize((w,h)),((i%2)*w,(i//2)*h))\nL.save(sys.argv[1],quality=86)`;
    spawnSync('python3', ['-c', py, join(SALIDA, `relieve-${estilo}.jpg`), ...rutas]);
    const f = (k) => medidas[estilo][k] ? `contraste ${medidas[estilo][k].contraste.toFixed(2)} R/B ${medidas[estilo][k].rb.toFixed(2)}` : '—';
    console.log(`${estilo.padEnd(16)} antes ${f(`${estilo}-alpes-antes`)} · después ${f(`${estilo}-alpes-despues`)}`);
  }
  writeFileSync(join(SALIDA, 'relieve-medidas.json'), JSON.stringify(medidas, null, 1));
} catch (e) {
  console.error(e);
  await fin(1);
}
await fin(0);
