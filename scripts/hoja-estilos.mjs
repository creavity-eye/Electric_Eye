// Hojas de los estilos de imagen fija: docs/img/estilos-nuevos-<id>.jpg con cuatro lugares en 16:9 (Andes y
// Catatumbo, Golfo Pérsico, Europa, Ártico) y uno en 9:16, con un país resaltado, un rótulo y una ficha (legibilidad).
//
// Uso: BASE=http://127.0.0.1:5291 node scripts/hoja-estilos.mjs [hipsometrico tierra noche-dramatica coberturas grabado]
// (con un Vite de este repositorio en BASE; motor del render: render.html → window.eeFoto).
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE ?? 'http://127.0.0.1:5174';
const ESTILOS = process.argv.slice(2).length ? process.argv.slice(2) : ['hipsometrico', 'tierra', 'noche-dramatica', 'coberturas', 'grabado'];

const LUGARES = [
  {nombre: 'Andes y Catatumbo', centro: [-72.6, 8.6], zoom: 5.4, iso: 'VEN', rotulo: ['CATATUMBO', [-72.9, 8.9]], ficha: ['Cúcuta', [-72.5, 7.9]]},
  {nombre: 'Golfo Pérsico', centro: [52.5, 27.5], zoom: 4.6, iso: 'IRN', rotulo: ['ESTRECHO DE ORMUZ', [56.4, 26.4]], ficha: ['Bandar Abás', [56.27, 27.18]]},
  {nombre: 'Europa', centro: [12, 48], zoom: 3.6, iso: 'DEU', rotulo: ['ALPES', [10.5, 46.6]], ficha: ['Viena', [16.37, 48.21]]},
  {nombre: 'Ártico', centro: [40, 72], zoom: 2.6, iso: 'NOR', rotulo: ['MAR DE BARENTS', [40, 74]], ficha: ['Múrmansk', [33.08, 68.97]]},
];

// Opciones del proyecto: las de base de un escenario y las del estilo (OPCIONES_DE_ESTILO de src/proyecto.ts).
const OPC_BASE = {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: false,
  modelos3d: true, ciudades: true, rios: false, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45,
  desenfoque: 0.3, etalonaje: 0, idioma: 'es'};
const OPC_ESTILO = {
  hipsometrico: {relieve: false, grano: 0.12, vineta: 0.35}, tierra: {relieve: false, grano: 0.1, vineta: 0.45},
  'noche-dramatica': {relieve: false, grano: 0.14, vineta: 0.6}, coberturas: {relieve: false, grano: 0.08, vineta: 0.35},
  grabado: {relieve: false, rios: false, grano: 0.3, vineta: 0.5, desenfoque: 0.2},
};
const MOLDE = JSON.parse(readFileSync(join(RAIZ, 'public', 'escenarios', 'bloqueo-taiwan.16x9.json'), 'utf8'));
const proyecto = (estilo, l, ancho, alto) => ({
  ...MOLDE, opciones: {...MOLDE.opciones, ...OPC_BASE, ...(OPC_ESTILO[estilo] ?? {}), ocultarRotulos: []},
  opciones: {...OPC_BASE, ...(OPC_ESTILO[estilo] ?? {})}, preset: null, marca: null,
  version: 1, nombre: `${estilo} · ${l.nombre}`, ancho, alto, fps: 30, duracion: 4, estilo,
  fuente: 'Prueba de estilo', camara: [{id: 'k0', t: 0, centro: l.centro, zoom: alto > ancho ? l.zoom - 0.6 : l.zoom, rumbo: 0, inclinacion: 0, curva: 'lineal', vuelo: false}],
  elementos: [
    {id: 'p', desde: 0, hasta: null, tipo: 'pais', nombre: l.iso, iso: l.iso, color: '#C0392B', opacidad: 0.35, borde: true, pulso: false, fundido: 0},
    {id: 'r', desde: 0, hasta: null, tipo: 'texto', nombre: l.rotulo[0], en: l.rotulo[1], texto: l.rotulo[0], color: ['tierra', 'noche-dramatica', 'coberturas'].includes(estilo) ? '#FFFFFF' : '#3E362F', tamano: 20, mayusculas: true, cursiva: true, espaciado: 0.2, fundido: 0},
    {id: 'f', desde: 0, hasta: null, tipo: 'pin', nombre: l.ficha[0], en: l.ficha[1], texto: l.ficha[0], color: '#1F4B8E', fundido: 0},
  ],
});

const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const ejecutable = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch({...(ejecutable ? {executablePath: ejecutable} : {}), args: ['--ignore-gpu-blocklist', ...sw]});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});

for (const estilo of ESTILOS) {
  const t0 = Date.now();
  const fotos = [];
  for (const l of LUGARES) fotos.push(proyecto(estilo, l, 960, 540));
  fotos.push(proyecto(estilo, LUGARES[0], 540, 960));
  const url = await pag.evaluate(async ([fotos, titulo]) => {
    const imgs = [];
    for (const p of fotos) {
      const img = new Image();
      img.src = await window.eeFoto(p, (540 * p.ancho) / p.alto, 1);
      await img.decode();
      imgs.push(img);
    }
    // Rejilla: 2 × 2 de 16:9 (960 × 540) a la izquierda y el 9:16 (540 × 960 → 608 × 1080) a la derecha.
    const c = document.createElement('canvas');
    c.width = 1920 + 608 + 30;
    c.height = 1080 + 70;
    const g = c.getContext('2d');
    g.fillStyle = '#16181C';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#EEE';
    g.font = '600 30px sans-serif';
    g.fillText(titulo, 16, 46);
    imgs.slice(0, 4).forEach((im, i) => g.drawImage(im, (i % 2) * 970, 70 + Math.floor(i / 2) * 545, 960, 540));
    g.drawImage(imgs[4], 1950, 70, 608, 1080);
    return c.toDataURL('image/jpeg', 0.86);
  }, [fotos, `Estilo «${estilo}» · Andes y Catatumbo · Golfo Pérsico · Europa · Ártico · 9:16`]);
  const salida = join(RAIZ, 'docs', 'img', `estilos-nuevos-${estilo}.jpg`);
  mkdirSync(dirname(salida), {recursive: true});
  writeFileSync(salida, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${estilo} en ${Math.round((Date.now() - t0) / 1000)} s → ${salida}`);
}
await nav.close();
