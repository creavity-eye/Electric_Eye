// GIFs del README en inglés (docs/img/*-en.gif), con la app de verdad:
//   inicio  → pantalla «Scenarios»: se escribe «railway» y salen los resultados ordenados con el resaltado
//   iphone  → cadena del iPhone en inglés, 16:9: pictogramas en el mapa → acercamiento a la fábrica 3D (render real)
//   ferro   → el ferrocarril de 1825 a hoy en inglés: un trozo de cada plano, la red creciendo hasta 2026 (render real)
// Uso: con un servidor de la app (npx vite --port P --strictPort):
//   node --experimental-strip-types scripts/readme-gifs.mjs P [inicio|iphone|ferro …]
// Los fotogramas van a .tmp/readme-gifs/<gif>/ (para revisarlos uno a uno) y el GIF se hace con ffmpeg (paleta propia).
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {cadenaAProyecto} from '../servidor/cadenas.mjs';
import {proyectoEnIngles} from '../src/textos-video.ts';

const PUERTO = Number(process.argv[2]);
const pedidos = process.argv.slice(3);
const BASE = `http://127.0.0.1:${PUERTO}`;
const quiere = (x) => !pedidos.length || pedidos.includes(x);
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((x) => existsSync(x));
const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});

const carpeta = (n) => {
  const d = `.tmp/readme-gifs/${n}`;
  rmSync(d, {recursive: true, force: true});
  mkdirSync(d, {recursive: true});
  return d;
};
/** GIF con paleta propia; baja el ancho hasta que pese menos de 6 MB. Los renders (cámara siempre en movimiento: cada
 *  fotograma cambia entero) van a 8 fps, con un poco de limpieza de ruido, una paleta para todo y sin tramado. */
const gif = (dir, fps, salida, anchos, render = false) => {
  for (const ancho of anchos) {
    const filtro = render
      ? `fps=8,scale=${ancho}:-1:flags=lanczos,hqdn3d=4:3:8:8,split[a][b];[a]palettegen=max_colors=72:stats_mode=full[p];` +
        '[b][p]paletteuse=dither=none:diff_mode=rectangle'
      : `scale=${ancho}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];` +
        '[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle';
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', `${dir}/%04d.jpg`, '-vf', filtro, '-loop', '0', salida]);
    const mb = statSync(salida).size / 1e6;
    console.log(`${salida}: ${ancho} px · ${fps} fps · ${mb.toFixed(2)} MB`);
    if (mb < 5.8) return;
  }
};

/** Fotogramas del render real (window.eeFotos: un solo mapa para todos), a media resolución. */
const renderizar = async (nombre, p0, tiempos) => {
  const dir = carpeta(nombre);
  const p = {...p0, ancho: Math.round(p0.ancho / 2), alto: Math.round(p0.alto / 2)};
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.setDefaultTimeout(3600000);
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${BASE}/render.html`);
  await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 300000});
  const t0 = Date.now();
  // Por tandas de 20, para no acumular cientos de data URL en la página.
  let n = 0;
  for (let i = 0; i < tiempos.length; i += 20) {
    const r = await pag.evaluate(([p, a, ts]) => window.eeFotos(p, a, ts), [p, (540 * p.ancho) / p.alto, tiempos.slice(i, i + 20)]);
    for (const f of r) writeFileSync(`${dir}/${String(++n).padStart(4, '0')}.jpg`, Buffer.from(f.url.split(',')[1], 'base64'));
    console.log(`  ${nombre}: ${n}/${tiempos.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  await pag.close();
  return dir;
};
const tabla = JSON.parse(readFileSync('public/escenarios/textos-en.json', 'utf8'));
const paso = (desde, hasta, fps) => Array.from({length: Math.round((hasta - desde) * fps)}, (_, i) => +(desde + i / fps).toFixed(3));

if (quiere('inicio')) {
  // Capturas de pantalla seguidas mientras se escribe, a 10 fps.
  const dir = carpeta('inicio');
  const ctx = await nav.newContext({viewport: {width: 1280, height: 760}, colorScheme: 'light'});
  await ctx.addInitScript(() => { try { localStorage.setItem('electric-eye:idioma', 'en'); } catch {} });
  const pag = await ctx.newPage();
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`${BASE}/`);
  await pag.waitForSelector('.gal-tarjeta', {timeout: 180000});
  await pag.waitForFunction(() => [...document.querySelectorAll('.gal-mini-h')].slice(0, 8).every((i) => i.complete && i.naturalWidth), null, {timeout: 120000});
  await pag.waitForTimeout(1500);
  let n = 0;
  const foto = async (veces = 1) => {
    const b = await pag.screenshot({type: 'jpeg', quality: 90});
    for (let i = 0; i < veces; i++) writeFileSync(`${dir}/${String(++n).padStart(4, '0')}.jpg`, b);
  };
  await foto(15); // 1,5 s en reposo
  await pag.click('.gal-buscar');
  await foto(3);
  for (const letra of 'railway') {
    await pag.keyboard.type(letra);
    await pag.waitForTimeout(120);
    await foto(2);
  }
  await pag.waitForTimeout(400);
  await foto(40); // resultados con el resaltado, 4 s
  await pag.mouse.move(330, 470);
  await pag.waitForTimeout(400);
  await foto(15);
  await ctx.close();
  gif(dir, 10, 'docs/img/escenarios-busqueda-en.gif', [960, 880, 800, 720]);
}

if (quiere('iphone')) {
  const c = JSON.parse(readFileSync('public/cadenas/iphone.json', 'utf8'));
  const p = cadenaAProyecto(c, {formato: '16:9', idioma: 'en'}).proyecto;
  // Pictogramas sobre el mundo (6,2 s) → corte al plano de ciudad (9,9 s) → acercamiento a la fábrica 3D (hasta 12,4 s).
  const dir = await renderizar('iphone', p, paso(5.6, 12.4, 10));
  gif(dir, 10, 'docs/img/cadena-iphone-en.gif', [720, 640, 608, 560], true);
}

if (quiere('ferro')) {
  const p = proyectoEnIngles(JSON.parse(readFileSync('public/escenarios/ferrocarril-1825-hoy.16x9.json', 'utf8')), tabla);
  // 0,8 s de cada plano, a los 2 s de empezar (con su fecha y sus rótulos ya puestos, antes de que se vayan al cortar):
  // de 1825 a 2026 en ~10 s.
  const inicios = [0, ...new Set(p.camara.filter((k) => k.corte).map((k) => k.t))];
  const tiempos = inicios.flatMap((t) => paso(t + 2, t + 2.8, 10));
  const dir = await renderizar('ferro', p, tiempos);
  gif(dir, 10, 'docs/img/ferrocarril-1825-hoy-en.gif', [720, 640, 608, 560], true);
}
await nav.close();
