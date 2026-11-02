// Hojas antes/después del estilo «videojuego» (H, fase 1): para cada plantilla, arriba tres fotogramas con su estilo y
// abajo los mismos con el estilo videojuego (opciones del estilo + cámara de estrategia de src/videojuego.ts, como al
// elegirlo en el editor). Salida: docs/img/videojuego-<plantilla>.jpg.
// Uso: BASE=http://127.0.0.1:<puerto de un Vite de este repo> node --experimental-strip-types --no-warnings \
//        scripts/videojuego/hoja.mjs [naval ataque ficha-tecnica blindados]
// TIEMPOS=6,10.5,11 fija los segundos de los fotogramas (por defecto el 30, 60 y 90 % de la duración). «blindados» no es
// una plantilla: es la de ataque con dos agrupaciones de carros (H fase 2) para ver de cerca los anillos de selección.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {camaraEstrategia, encuadreChoque, orbitaChoque} from '../../src/videojuego.ts';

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

// Dos agrupaciones de carros en la estepa del Donbás (llano: en las colinas de Judea el relieve ×2 tapaba los anillos) (fichas con forma de unidad) frente a frente, con la cámara cerca: los anillos se leen.
// Vida variada (sexta tanda): la barra de cada carro refleja su campo `vida` (llena, ámbar, roja).
const VIDAS = [1, 0.7, 0.45, 0.2, 0.9, 0.55, 0.15];
function blindados() {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', 'ataque.16x9.json'), 'utf8'));
  const carro = (i, bando, icono, color, en, rumbo, pais) => ({id: `bl${i}`, desde: 0.2 + i * 0.15, hasta: null, oculto: false, bando,
    tipo: 'pin', nombre: icono, en, texto: '', color, estilo: 'ficha', etiqueta: 'ninguna', icono, fondo: 'color', tamano: 1.3,
    fundido: 0.2, forma: 'unidad', rumbo, pais, vida: VIDAS[i]});
  // Novena tanda: además de carros, un blindado de ruedas, un lanzador, un helicóptero y un dron por bando.
  const AZUL = ['leopard-2a7', 'stryker', 'himars', 'ah-64e'], ROJO = ['t-90m', 'btr-82a', 'orlan-10'];
  const azul = [[37.6, 47.9], [37.67, 47.85], [37.74, 47.92], [37.65, 47.98]].map((en, i) => carro(i, 'Ucrania', AZUL[i], '#3E7BD6', en, 70, 'UKR'));
  const rojo = [[37.92, 47.96], [37.98, 47.9], [38.0, 48.0]].map((en, i) => carro(i + 4, 'Rival', ROJO[i], '#C74227', en, 250, 'RUS'));
  return {...p, duracion: 6, elementos: [...azul, ...rojo], camara: [
    {id: 'b0', t: 0, centro: [37.8, 47.94], zoom: 10.2, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false},
    {id: 'b1', t: 6, centro: [37.8, 47.94], zoom: 10.6, rumbo: 10, inclinacion: 0, curva: 'suave', vuelo: false}]};
}

// Hoja de un modo del plano de detalle (rayosx, ir): la ficha técnica con tres planos seguidos del modo, uno por pieza
// (caza, carro y misil), para ver el modo de juego en cada familia. Fotogramas a mitad de cada plano.
const PIEZAS_MODO = [['f-15', 'canon', 'M61A1 · 20 MM'], ['leopard-2a7', 'motores', 'MTU MB 873'], ['tomahawk', 'ojiva', 'WDU-36/B']];
function modoDetalle(modo) {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', 'ficha-tecnica.16x9.json'), 'utf8'));
  const base = p.elementos.find((e) => e.tipo === 'detalle' && e.modo === modo);
  const det = PIEZAS_MODO.map(([pieza, parte, rotulo], i) => ({...base, id: `md${i}`, pieza, nombre: `Detalle: ${pieza}`,
    desde: i * 4, hasta: (i + 1) * 4, entrada: 0, salida: 0, ...(modo === 'rayosx' ? {parte, rotulo} : {})}));
  return {...p, duracion: 12, elementos: [...p.elementos.filter((e) => e.tipo !== 'detalle'), ...det]};
}

// Multitudes (modo videojuego, puntos 3–5): Azincourt con la carga francesa montada (la ruta lleva sus caballeros, que
// marchan y cargan con polvo), los arqueros largos tirando voleas en arco y, en el «después», la órbita baja del choque.
// FORMATO=9x16 usa la variante vertical; IDIOMA=en, los textos en inglés.
const FORMATO = process.env.FORMATO ?? '16x9';
function carga() {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `batalla-historica-azincourt.${FORMATO}.json`), 'utf8'));
  const elementos = p.elementos.map((e) => (e.tipo === 'ruta' && /Carga francesa|French charge/.test(e.nombre)
    ? {...e, movil: 'caballeros', tamanoMovil: 1.2, trazo: 6} : e));
  return {...p, elementos};
}

// Fusilería (humo de pólvora): Austerlitz con la línea de mosqueteros aliada adelantada a tiro de la infantería francesa
// y la cámara cerca, para ver las descargas y el humo de los cañones (las piezas entran a 9,3 s: TIEMPOS=12,13.4,15).
function fusileria() {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `batalla-historica-austerlitz.${FORMATO}.json`), 'utf8'));
  const elementos = p.elementos.map((e) => (e.tipo === 'pin' && /Mosqueteros/.test(e.nombre) ? {...e, en: [e.en[0], 49.1245]} : e));
  return {...p, elementos, camara: [
    {id: 'f0', t: 0, centro: [16.762, 49.1225], zoom: 13.2, rumbo: -15, inclinacion: 55, curva: 'lineal', vuelo: false},
    {id: 'f1', t: 24, centro: [16.762, 49.1225], zoom: 13.4, rumbo: 5, inclinacion: 55, curva: 'lineal', vuelo: false}]};
}

for (const id of PLANTILLAS) {
  const t0 = Date.now();
  if ((id === 'rayosx' || id === 'ir') && !process.env.TIEMPOS) process.env.TIEMPOS = '2.6,6.6,10.6';
  const antes = id === 'fusileria' ? fusileria() : id === 'carga' ? carga() : id === 'blindados' ? blindados() : id === 'rayosx' || id === 'ir' ? modoDetalle(id)
    : JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `${id}.${FORMATO}.json`), 'utf8'));
  if (process.env.IDIOMA) antes.opciones = {...antes.opciones, idioma: process.env.IDIOMA};
  let camara = camaraEstrategia(antes.camara);
  // Carga: de 15 a 20 s, órbita baja alrededor del choque (cámara de juego), entre los arqueros y los caballeros.
  // Centro y zoom salen de las formaciones que chocan y del formato (en 9:16 los dos bandos caben en todo el giro).
  if (id === 'carga') {
    const pos = antes.elementos.filter((e) => e.tipo === 'pin' && /Caballeros|Arqueros|Knights|archers/i.test(e.nombre)).map((e) => e.en)
      .concat(antes.elementos.filter((e) => e.tipo === 'ruta' && e.movil).map((e) => e.puntos.at(-1)));
    const enc = encuadreChoque(pos, antes.ancho, antes.alto);
    console.log(`  órbita del choque: ${pos.length} posiciones → centro ${enc.centro}, zoom ${enc.zoom}`);
    camara = [...camara.filter((k) => k.t < 14.9 || k.t > 20.1), ...orbitaChoque(enc.centro, enc.zoom, 15, 20, -30, 60, 4, enc.bajar)].sort((a, b) => a.t - b.t);
  }
  const despues = {...antes, estilo: 'videojuego', preset: null, opciones: {...antes.opciones, ...OPC}, camara};
  const tiempos = process.env.TIEMPOS ? process.env.TIEMPOS.split(',').map(Number)
    : [0.3, 0.6, 0.9].map((f) => Math.round(antes.duracion * f * 10) / 10);
  const url = await pag.evaluate(async ([pares, tiempos, titulo, vertical, en]) => {
    const filas = [];
    for (const p of pares) {
      const fila = [];
      for (const t of tiempos) {
        const img = new Image();
        img.src = await window.eeFoto(p, vertical ? 540 : 960, t);
        await img.decode();
        fila.push(img);
      }
      filas.push(fila);
    }
    const W = vertical ? 300 : 800, H = vertical ? 533 : 450, M = 12, CAB = 64, ROT = 34;
    const c = document.createElement('canvas');
    c.width = Math.max(3 * W + 4 * M, 1100);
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
      g.fillText(i ? (en ? 'AFTER · video-game style (strategy camera, crowds, game lighting)' : 'DESPUÉS · estilo videojuego (cámara de estrategia, multitudes, luz de juego)') : `${en ? 'BEFORE · style' : 'ANTES · estilo'} ${pares[0].estilo}`, M, y + 24);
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
  }, [[antes, despues], tiempos, `«${id}» · ${process.env.IDIOMA === 'en' ? 'before and after the video-game style' : 'antes y después del estilo videojuego'}`, FORMATO === '9x16', process.env.IDIOMA === 'en']);
  const salida = join(RAIZ, 'docs', 'img', `videojuego-${id}${process.env.SUFIJO ?? ''}.jpg`);
  mkdirSync(dirname(salida), {recursive: true});
  writeFileSync(salida, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`✓ ${id} en ${Math.round((Date.now() - t0) / 1000)} s → ${salida}`);
}
await nav.close();
