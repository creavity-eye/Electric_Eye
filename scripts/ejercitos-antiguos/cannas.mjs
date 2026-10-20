// Prueba en el motor real (render.html → window.eeFoto) de las piezas de época y la flecha de maniobra antigua:
// un esquema de Cannas (216 a. C.) en 16:9 y 9:16. Posiciones: esquema didáctico, no un despliegue medido.
// Uso: npx vite --port 5823 --strictPort y luego node scripts/ejercitos-antiguos/cannas.mjs → docs/img/ejercitos-flechas*.jpg
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = process.env.BASE ?? 'http://127.0.0.1:5823';
const base = JSON.parse(readFileSync(join(RAIZ, 'public/escenarios/bloqueo-taiwan.16x9.json'), 'utf8'));
const ROMA = '#B3362B', CARTAGO = '#2E5E9E';
const C = [16.13, 41.3];
const pin = (id, icono, en, color, bando, rumbo, tamano = 1.4) => ({id, desde: 0, hasta: 12, oculto: false, tipo: 'pin', nombre: icono, en,
  texto: '', color, estilo: 'ficha', etiqueta: 'ninguna', icono, fondo: 'color', tamano, fundido: 0.2, forma: 'unidad', rumbo, bando});
const ruta = (id, puntos, color, bando) => ({id, desde: 0.5, hasta: 12, oculto: false, tipo: 'ruta', nombre: 'Maniobra', puntos, color, grosor: 4,
  discontinua: false, flecha: false, forma: 'recta', trazo: 3, fundido: 0.2, estilo: 'antigua', anchoKm: 0.12, bando});
const d = (dx, dy) => [C[0] + dx, C[1] + dy];
const elementos = [
  ...[-0.012, 0, 0.012].map((x, i) => pin(`r${i}`, 'cohorte-romana', d(x, 0.006), ROMA, 'Roma', 180)),
  pin('rs', 'estandarte-spqr', d(0, 0.014), ROMA, 'Roma', 180, 0.9),
  pin('rc', 'caballeria-antigua', d(-0.026, 0.006), ROMA, 'Roma', 180, 1.2),
  ...[-0.012, 0.012].map((x, i) => pin(`a${i}`, 'falange-hoplita', d(x * 1.6, -0.008), CARTAGO, 'Cartago', 0)),
  pin('ac', 'caballeria-antigua', d(0.028, -0.006), CARTAGO, 'Cartago', 0, 1.2),
  pin('ae', 'elefante-de-guerra', d(0, -0.012), CARTAGO, 'Cartago', 0, 1.2),
  ruta('f1', [d(0.028, -0.004), d(0.034, 0.012), d(0.015, 0.024)], CARTAGO, 'Cartago'),
  ruta('f2', [d(-0.02, -0.006), d(-0.03, 0.004), d(-0.02, 0.012)], CARTAGO, 'Cartago'),
];
const proyecto = (ancho, alto) => ({...base, id: `cannas-${ancho}`, nombre: 'Cannas (prueba)', ancho, alto, duracion: 12,
  fuente: 'Esquema de Cannas (216 a. C.): posiciones didácticas', opciones: {...base.opciones, ocultarRotulos: []},
  camara: [{id: 'k0', t: 0, centro: d(0, 0.004), zoom: ancho < alto ? 11.8 : 12.7, rumbo: 0, inclinacion: 50, curva: 'lineal', vuelo: false}], elementos});
const navegador = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
try {
  for (const [ancho, alto, sufijo] of [[1920, 1080, ''], [1080, 1920, '-vertical']]) {
    const pag = await navegador.newPage({viewport: {width: ancho, height: alto}});
    pag.on('pageerror', (e) => console.log('pageerror', e.message));
    await pag.goto(`${BASE}/render.html`, {waitUntil: 'load', timeout: 600000});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
    const url = await pag.evaluate(([p]) => window.eeFoto(p, p.ancho, 6), [proyecto(ancho, alto)]);
    const salida = join(RAIZ, 'docs/img', `ejercitos-flechas${sufijo}.jpg`);
    writeFileSync(salida, Buffer.from(url.split(',')[1], 'base64'));
    console.log('→', salida);
    await pag.close();
  }
} finally {
  await navegador.close();
}
