// Hiperreal sin «bachas» (queja del 10-11: «Necoclí to the ISS» salía con tierra beige lisa, mar azul liso y un anillo
// alrededor del centro). Renderiza con el motor real (render.html) fotogramas del estilo Hiperreal a todas las escalas
// —ascenso con cámara de seguimiento a escala de ciudad, región, continente; 16:9 y 9:16, ES y EN— y mide con
// scripts/hiperreal/bachas.mjs la fracción de cuadro lisa (sin textura) y la mayor mancha lisa conexa. Debe parecer foto
// de satélite: ≤ 12 % liso y ninguna mancha > 6 % del cuadro (calibrado con la captura del usuario: 31 % y 9 %;
// el mismo fotograma arreglado: 0,3 % y 0,2 %). También comprueba /hiperreal/estado (aviso de teselas que
// faltan). Corre SIN RED (EE_HIPERREAL_SIN_RED=1, solo caché): lo que falte cae a la tesela padre escalada, nunca a plano.
// Uso: node scripts/prueba-hiperreal-bachas.mjs [puerto] [carpeta para guardar]   (necesita `npm run build`)
//      EE_WEB=http://127.0.0.1:8870 node scripts/prueba-hiperreal-bachas.mjs   (contra un Vite ya arrancado)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {medirBachas} from './hiperreal/bachas.mjs';

const PUERTO = Number(process.argv[2] ?? 5949);
const GUARDAR = process.argv[3];
const DATOS = join(process.env.EE_DATOS_GRANDES ?? '/tmp/claude-0/datos-grandes', 'hiperreal');
if (!existsSync(join(DATOS, 'eox', '0', '0', '0.jpg'))) {
  console.log('Sin caché de la textura hiperreal ($EE_DATOS_GRANDES/hiperreal): prueba omitida (scripts/hiperreal/preparar-textura.py).');
  process.exit(0);
}
const MAX_LISO = 0.12;
const MAX_MANCHA = 0.06;
const NECOCLI = [-76.79, 8.445];
const proyecto = (nombre, ancho, alto, idioma, camara, conLanzamiento) => ({version: 1, esquema: 2, id: `bachas-${nombre}`, nombre: 'Necoclí → ISS',
  creado: '2026-11-10T12:00:00Z', ancho, alto, fps: 30, duracion: 66, estilo: 'hiperreal', fuente: idioma === 'en' ? 'Typical profile: SpaceX · hypothetical site' : 'Perfil típico: SpaceX · sitio hipotético',
  opciones: {idioma, idiomaElegido: true, relieve: true, etiquetasPaises: true, ciudades: true, rios: true, mares: true, vineta: 0.3, acabado: 'hiperreal'},
  camara, elementos: conLanzamiento ? [{id: 'l', tipo: 'lanzamiento', modelo: 'starship', origen: NECOCLI, regreso: 'torre', desde: 0.5}] : []});
const seguir = (zoom, rumbo, inc) => [{id: 'a', t: 0, centro: NECOCLI, zoom, rumbo, inclinacion: inc, curva: 'suave', vuelo: false, seguir: 'starship'}];
const fija = (centro, zoom, inc = 0) => [{id: 'a', t: 0, centro, zoom, rumbo: 0, inclinacion: inc, curva: 'suave', vuelo: false}];
// [nombre, ancho, alto, idioma, cámara, t, con lanzamiento]
const casos = [
  ['ascenso-16x9-en', 1920, 1080, 'en', seguir(12.3, -20, 45), 12, true],
  ['ascenso-9x16-es', 1080, 1920, 'es', seguir(11.9, 40, 55), 12, true],
  ['ciudad-16x9-es', 1920, 1080, 'es', fija(NECOCLI, 11.2, 40), 2, false],
  ['region-16x9-en', 1920, 1080, 'en', fija([-76.4, 8.6], 8.6, 30), 2, false],
  ['continente-16x9-es', 1920, 1080, 'es', fija([-78, 11], 4.8), 2, false],
];

const fallos = [];
let srv = null;
const base = process.env.EE_WEB ?? `http://127.0.0.1:${PUERTO}`;
if (!process.env.EE_WEB) {
  srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true,
    env: {...process.env, EE_HIPERREAL_SIN_RED: '1'}});
}
const fin = (c) => { if (srv) try { process.kill(-srv.pid); } catch {} process.exit(c); };
try {
  for (let i = 0; i < 120 && !(await fetch(`${base}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  // Aviso de teselas que faltan: el servidor expone su estado (nunca un mapa liso en silencio).
  const est = await fetch(`${base}/hiperreal/estado`).then((r) => r.json()).catch(() => null);
  if (!est || typeof est.fallos !== 'number') fallos.push('/hiperreal/estado no responde con el estado de la textura');
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 600000});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
  if (GUARDAR) mkdirSync(GUARDAR, {recursive: true});
  for (const [nombre, w, h, idioma, camara, t, lz] of casos) {
    const p = proyecto(nombre, w, h, idioma, camara, lz);
    await pag.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]); // primera pasada: teselas a la caché del navegador
    await pag.waitForTimeout(1500);
    const r = await pag.evaluate(async ([p, t, fn]) => {
      const url = await window.eeFoto(p, 960, t);
      const img = await createImageBitmap(await (await fetch(url)).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
      c.drawImage(img, 0, 0);
      return {url, ...eval(`(${fn})`)(c.getImageData(0, 0, img.width, img.height).data, img.width, img.height)};
    }, [p, t, medirBachas.toString()]);
    if (GUARDAR) writeFileSync(join(GUARDAR, `${nombre}.jpg`), Buffer.from(r.url.split(',')[1], 'base64'));
    const ok = r.liso <= MAX_LISO && r.mayor <= MAX_MANCHA;
    console.log(`${ok ? 'bien' : 'MAL '} ${nombre}: liso ${(r.liso * 100).toFixed(1)} % · mayor mancha ${(r.mayor * 100).toFixed(1)} %`);
    if (!ok) fallos.push(`${nombre}: ${(r.liso * 100).toFixed(1)} % del cuadro liso, mancha de ${(r.mayor * 100).toFixed(1)} % (máx. ${MAX_LISO * 100} % y ${MAX_MANCHA * 100} %): colores planos sobre la foto`);
  }
  // Color frente al referente (EOX Sentinel-2 cloudless, las mismas teselas que usa el estilo): media Lab del cuadro
  // cenital frente a la media de las 5×5 teselas EOX del centro. ΔE76 < 10 en el mar somero, el mar abierto y la tierra:
  // ni turquesa inventado, ni mar negro, ni verde apagado.
  // Criterio explícito (11-11): el ΔE mide la TEXTURA BASE (fidelidad de la foto frente a EOX), con el etalonaje de cine
  // apagado (`etalonajeFoto: false`). El etalonaje (src/overlay.ts, etalonajeFoto) es una capa cinematográfica posterior
  // que calienta y contrasta a propósito (directives/estilo-cine-realista.md); lo vigila scripts/prueba-perfil-luz.mjs.
  for (const [nombre, centro, z] of [['golfo-uraba (mar somero)', [-76.86, 8.33], 10], ['caribe (mar abierto)', [-77.4, 12.2], 7],
    ['tierra (Urabá)', [-76.45, 7.9], 10]]) {
    const p = proyecto(`de-${z}`, 1920, 1080, 'es', fija(centro, z), false);
    p.opciones = {...p.opciones, etiquetasPaises: false, ciudades: false, rios: false, mares: false, etalonajeFoto: false};
    p.fuente = '';
    await pag.evaluate(([p]) => window.eeFoto(p, 960, 2), [p]);
    await pag.waitForTimeout(1500);
    const r = await pag.evaluate(async ([p, centro, z]) => {
      const lab = (r, g, b) => {
        const f = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
        const [R, G, B] = [f(r), f(g), f(b)];
        const q = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
        const X = q((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), Y = q(0.2126 * R + 0.7152 * G + 0.0722 * B), Zz = q((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
        return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Zz)];
      };
      const media = (d, w, h, x0, y0, x1, y1) => {
        let r = 0, g = 0, b = 0, n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        return lab(r / n, g / n, b / n);
      };
      const img = await createImageBitmap(await (await fetch(await window.eeFoto(p, 960, 2))).blob());
      const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
      c.drawImage(img, 0, 0);
      const W = img.width, H = img.height;
      const nuestro = media(c.getImageData(0, 0, W, H).data, W, H, Math.round(W * 0.3), Math.round(H * 0.3), Math.round(W * 0.7), Math.round(H * 0.7));
      const n = 2 ** z, fx = (centro[0] + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(centro[1] * Math.PI / 180)) / Math.PI) / 2 * n;
      const m = new OffscreenCanvas(256, 256).getContext('2d');
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const t = await createImageBitmap(await (await fetch(`hiperreal/${z}/${x0}/${y0}.jpg`)).blob());
      m.drawImage(t, 0, 0);
      const eox = media(m.getImageData(0, 0, 256, 256).data, 256, 256, 0, 0, 256, 256);
      return {nuestro, eox, de: Math.hypot(nuestro[0] - eox[0], nuestro[1] - eox[1], nuestro[2] - eox[2])};
    }, [p, centro, z]);
    const ok = r.de < 10;
    const f = (v) => v.map((x) => x.toFixed(0)).join('/');
    console.log(`${ok ? 'bien' : 'MAL '} ΔE ${nombre}: ${r.de.toFixed(1)} (nuestro Lab ${f(r.nuestro)} · EOX ${f(r.eox)})`);
    if (!ok) fallos.push(`ΔE ${nombre} = ${r.de.toFixed(1)} frente a EOX (máx. 10)`);
  }
  await nav.close();
} catch (e) {
  fallos.push(String(e?.stack ?? e));
}
if (fallos.length) { console.log('FALLOS:\n- ' + fallos.join('\n- ')); fin(1); }
console.log('Hiperreal sin bachas: todo bien.');
fin(0);
