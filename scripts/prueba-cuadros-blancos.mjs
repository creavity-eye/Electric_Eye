// Iconos sin dibujar (docs/APRENDIZAJES.md, regla 18). En el vídeo de la batalla de Boyacá (7-ago-1819) los extremos de
// la ruta medida Tunja–Puente de Boyacá salían como cuadros blancos: marcadores sin texto con cartela de papel, que
// MapLibre pinta sin letras (icon-text-fit) como un papel vacío. Esta prueba:
//   1. comprueba que el detector (servidor/cuadros-blancos.mjs) encuentra un cuadro blanco dibujado y no una cartela con texto;
//   2. renderiza con el motor real (dist/render.html) el caso Tunja en 16:9 y 9:16 y dos plantillas con rutas
//      (ataque, ruta-comercial) y falla si sale algún cuadro blanco macizo;
// Uso: node scripts/prueba-cuadros-blancos.mjs [puerto] [carpeta para guardar los fotogramas]   (necesita `npm run build`)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {cuadrosBlancos} from '../servidor/cuadros-blancos.mjs';

const PUERTO = Number(process.argv[2] ?? 5933);
const GUARDAR = process.argv[3];
// Tunja (plaza de Bolívar) y el Puente de Boyacá, coordenadas de OpenStreetMap redondeadas a ~100 m.
const TUNJA = [-73.3678, 5.5353], PUENTE = [-73.4137, 5.4507];
const tunja = (ancho, alto) => ({version: 1, id: 'tunja', nombre: 'Batalla de Boyacá', ancho, alto, fps: 30, duracion: 6, estilo: 'atlas', esquema: 2,
  opciones: {relieve: true, modelos3d: true, ciudades: true, mares: true, idioma: 'es', etiquetasPaises: true},
  camara: [{id: 'a', t: 0, centro: [-73.39, 5.493], zoom: ancho > alto ? 10.6 : 10.2, rumbo: 0, inclinacion: 40, curva: 'suave'}],
  elementos: [
    {id: 'r', tipo: 'ruta', nombre: 'Ruta', desde: 0.2, hasta: null, puntos: [TUNJA, PUENTE], color: '#C74227', grosor: 4, discontinua: true,
      flecha: false, forma: 'recta', trazo: 1.2, fundido: 0.2, estilo: 'linea'},
    // Extremos como los deja el editor (texto vacío, cartela de papel por defecto): el caso del vídeo.
    {id: 'p1', tipo: 'pin', nombre: 'Tunja', en: TUNJA, texto: '', color: '#C74227', estilo: 'pulso', etiqueta: 'papel', desde: 0.2, hasta: null, fundido: 0.3},
    {id: 'p2', tipo: 'pin', nombre: 'Puente de Boyacá', en: PUENTE, texto: ' ', color: '#C74227', estilo: 'punto', etiqueta: 'papel', desde: 0.2, hasta: null, fundido: 0.3},
    {id: 't', tipo: 'texto', nombre: 'Medida', en: [-73.36, 5.49], texto: '≈ 10 km', color: '#1A1A17', tamano: 26, desde: 0.5, hasta: null, fundido: 0.3},
  ]});
const plantilla = (id, f) => JSON.parse(readFileSync(new URL(`./plantillas/proyectos/${id}.${f}.json`, import.meta.url), 'utf8'));
const casos = [['tunja-16x9', tunja(1920, 1080), 2.5], ['tunja-9x16', tunja(1080, 1920), 2.5],
  ['ataque-16x9', plantilla('ataque', '16x9'), 12], ['ruta-comercial-9x16', plantilla('ruta-comercial', '9x16'), 14]];

const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (c) => { try { process.kill(-srv.pid); } catch {} process.exit(c); };
const fallos = [];
try {
  for (let i = 0; i < 60 && !(await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
  const fn = cuadrosBlancos.toString();
  // 1. El detector: un cuadro blanco de 30 px sobre crema sí; ni una cartela blanca con texto ni el punto de unos dos puntos (9 px).
  const auto = await pag.evaluate((fn) => {
    const c = new OffscreenCanvas(1080, 600).getContext('2d');
    c.fillStyle = '#E8DCC4'; c.fillRect(0, 0, 1080, 600);
    c.fillStyle = '#FFFFFF'; c.fillRect(100, 100, 30, 30); c.fillRect(300, 100, 9, 10); c.fillRect(400, 100, 220, 50);
    c.fillStyle = '#1A1A17'; c.font = '28px serif'; c.fillText('Tunja', 470, 136);
    return new Function(`return (${fn})`)()(c.getImageData(0, 0, 1080, 600).data, 1080, 600);
  }, fn);
  if (auto.length !== 1 || auto[0].x !== 100) fallos.push(`detector: esperaba 1 cuadro en (100, 100), da ${JSON.stringify(auto)}`);
  if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
  for (const [nombre, p, t] of casos) {
    const [cuadros, url] = await pag.evaluate(async ([p, t, fn]) => {
      const url = await window.eeFoto(p, 640, t);
      const img = await createImageBitmap(await (await fetch(url)).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
      c.drawImage(img, 0, 0);
      const d = c.getImageData(0, 0, img.width, img.height).data;
      return [new Function(`return (${fn})`)()(d, img.width, img.height), url];
    }, [p, t, fn]);
    if (GUARDAR) writeFileSync(`${GUARDAR}/${nombre}.png`, Buffer.from(url.split(',')[1], 'base64'));
    for (const q of cuadros) fallos.push(`${nombre}: cuadro blanco macizo de ${q.ancho}×${q.alto} px en (${q.x}, ${q.y})`);
    console.log(`${nombre}: ${cuadros.length} cuadros blancos`);
  }
  await nav.close();
} catch (e) { fallos.push(String(e?.stack ?? e)); }
console.log(fallos.length ? `FALLOS:\n  ${fallos.join('\n  ')}` : 'sin cuadros blancos');
fin(fallos.length ? 1 : 0);
