// Acabado «Hiperreal» del atlas (docs/MAPA-HIPERREAL.md, paso 1: luz suiza del relieve, etalonaje con curva, viñeta,
// grano por fotograma, perspectiva aérea y desenfoque suave en 9:16).
// Render real (render.html, el mismo motor que el editor y el vídeo) de tres escenas (Ormuz, frente de Ucrania, Taiwán)
// en 16:9 y 9:16, en español y en inglés, con el acabado atlas (por defecto) y el hiperreal. Comprueba:
//  - determinismo: el mismo fotograma sale con los mismos píxeles dos veces (mismo mapa y mapa nuevo);
//  - el grano depende del fotograma: dos fotogramas seguidos con la cámara quieta no son idénticos en hiperreal;
//  - el hiperreal cambia la imagen (≠ atlas) y el atlas por defecto no cambia por existir el acabado;
//  - en inglés no queda texto de pantalla en español (y en español la opción idioma es 'es').
// Uso: node scripts/prueba-hiperreal-luz.mjs [puerto] [carpeta-de-capturas]   (necesita `npm run build`)
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {proyectoEnIngles, textosEnEspanol} from '../servidor/textos-en.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PUERTO = Number(args[0] ?? 7761);
const SALIDA = args[1];
const RAPIDA = process.argv.includes('--rapida'); // solo Taiwán 16:9 y 9:16 en inglés (la puerta de calidad)
const CAPTURAS = process.argv.includes('--capturas'); // solo las capturas, un render por caso (sin las repeticiones)
if (SALIDA) mkdirSync(SALIDA, {recursive: true});
const fallos = [];

const ESCENAS = [['ormuz-flota', 'Ormuz'], ['frente-ucrania', 'Ucrania'], ['bloqueo-taiwan', 'Taiwán']].filter(([e]) => !RAPIDA || e === 'bloqueo-taiwan');
const T = 8; // plano inclinado (58°) y cerca (z ≈ 7,5): se ven relieve, aire y lente
const FORMATOS = [['16x9', 960], ['9x16', 540]];
const leer = (n, f) => JSON.parse(readFileSync(new URL(`../public/escenarios/${n}.${f}.json`, import.meta.url), 'utf8'));

const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const salir = (c) => { try { process.kill(-servidor.pid); } catch {} process.exit(c); };
let nav;
const hash = (url) => createHash('sha256').update(url).digest('hex').slice(0, 16);
const guardar = (nombre, url) => SALIDA && writeFileSync(`${SALIDA}/${nombre}.png`, Buffer.from(url.split(',')[1], 'base64'));
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  let rp;
  // Una página por escena y formato (cada mapa nuevo deja memoria de GPU por software: con una sola, se caía).
  const pagina = async () => {
    await rp?.close();
    rp = await nav.newPage({viewport: {width: 1280, height: 800}});
    rp.on('pageerror', (e) => console.log(`  [página] ${String(e).slice(0, 200)}`));
    await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
    await rp.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  };
  // Coste del etalonaje por fotograma en 1080×1920 (con SwiftShader, sin tarjeta): tope 30 ms.
  await pagina();
  const coste = await rp.evaluate(() => window.eeMedirEtalonaje(1080, 1920, 12));
  const cpu = await rp.evaluate(() => window.eeMedirEtalonaje(1080, 1920, 5, true));
  console.log(`Etalonaje 1080×1920: GPU mediana ${coste.mediana} ms (min ${coste.min}, max ${coste.max}); CPU ${cpu.mediana} ms`);
  // Con tarjeta de verdad, tope fijo de 30 ms; con SwiftShader (CPU), menos del 5 % del fotograma completo medido.
  const tarjeta = await rp.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return String(gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : '');
  });
  const software = /swiftshader|llvmpipe|software/i.test(tarjeta);
  const pf = {...structuredClone(leer('bloqueo-taiwan', '9x16')), ancho: 1080, alto: 1920};
  pf.opciones = {...pf.opciones, acabado: 'hiperreal'};
  await rp.evaluate(([p]) => window.eeFotos(p, 540, [7.9]), [pf]); // calienta (teselas, letra)
  const t0 = Date.now();
  await rp.evaluate(([p]) => window.eeFotos(p, 540, [8]), [pf]);
  const fotogramaMs = Date.now() - t0;
  const pct = (100 * coste.mediana) / fotogramaMs;
  console.log(`Tarjeta: ${tarjeta} · fotograma completo ${fotogramaMs} ms · etalonaje ${pct.toFixed(1)} %`);
  if (!CAPTURAS && !software && coste.mediana > 30) fallos.push(`etalonaje 1080×1920: ${coste.mediana} ms por fotograma (> 30 con GPU)`);
  if (!CAPTURAS && pct > 5) fallos.push(`etalonaje 1080×1920: ${pct.toFixed(1)} % del fotograma (> 5 %)`);
  for (const [esc] of ESCENAS) for (const [fmt, css] of FORMATOS) for (const idioma of RAPIDA ? ['en'] : ['es', 'en']) {
    await pagina();
    const base = leer(esc, fmt);
    const p0 = idioma === 'en' ? proyectoEnIngles(structuredClone(base)) : {...base, opciones: {...base.opciones, idioma: 'es'}};
    if (idioma === 'en') {
      // Los nombres internos de los países resaltados («Omán») no salen en pantalla: se rotula el país con su nombre del mapa.
      const malos = textosEnEspanol(p0).filter((x) => x.campo !== 'nombre');
      if (malos.length) fallos.push(`${esc} ${fmt} EN: texto en español ${JSON.stringify(malos).slice(0, 200)}`);
    }
    const como = `${esc} ${fmt} ${idioma}`;
    const hashes = {};
    for (const acabado of ['atlas', 'hiperreal']) {
      const p = {...structuredClone(p0), opciones: {...p0.opciones, acabado}};
      // Cada fotograma va precedido del anterior (como en el vídeo). T y T otra vez: mismo mapa; T + 1/30: grano nuevo.
      if (CAPTURAS) {
        const a = (await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, [T - 1 / 30, T]]))[1];
        guardar(`${esc}-${fmt}-${idioma}-${acabado}`, a.url);
        console.log(`${como} ${acabado}: captura`);
        continue;
      }
      const r = await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, [T - 1 / 30, T, T]]);
      const [antes, a, b] = r;
      if (hash(a.url) !== hash(b.url)) fallos.push(`${como} ${acabado}: el mismo fotograma sale distinto en el mismo mapa`);
      const otro = (await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p, css, [T - 1 / 30, T]]))[1];
      if (hash(otro.url) !== hash(a.url)) {
        fallos.push(`${como} ${acabado}: el mismo fotograma sale distinto en un mapa nuevo`);
        guardar(`dif-${esc}-${fmt}-${idioma}-${acabado}`, otro.url);
      }
      hashes[acabado] = hash(a.url);
      // Placa de créditos (16:9): encima de todo, oscura y sin nada que la tape (texto blanco fino aparte, ≥ 65 % oscuro).
      if (acabado === 'hiperreal' && fmt === '16x9') {
        const caja = await rp.evaluate(() => window.eePlacaCreditos());
        if (!caja) fallos.push(`${como}: sin placa de créditos`);
        else {
          const oscuro = await rp.evaluate(async ([url, c]) => {
            const img = new Image();
            img.src = url;
            await img.decode();
            const k = img.width / (c.w ?? img.width);
            const cv = document.createElement('canvas');
            cv.width = img.width;
            cv.height = img.height;
            const g = cv.getContext('2d');
            g.drawImage(img, 0, 0);
            const [x, y, w, h] = c.caja.map((v) => Math.round(v * k));
            const d = g.getImageData(x + 3, y + 3, w - 6, h - 6).data;
            let n = 0;
            for (let i = 0; i < d.length; i += 4) if (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] < 90) n++;
            return n / (d.length / 4);
          }, [a.url, {caja, w: 1920}]);
          if (oscuro < 0.65) fallos.push(`${como}: la placa de créditos tiene algo encima o no es oscura (${(oscuro * 100).toFixed(0)} % oscuro)`);
        }
      }
      if (acabado === 'hiperreal' && hash(antes.url) === hash(a.url)) fallos.push(`${como}: el grano no cambia entre fotogramas`);
      guardar(`${esc}-${fmt}-${idioma}-${acabado}`, a.url);
      console.log(`${como} ${acabado}: ${hash(a.url)}`);
    }
    if (CAPTURAS) continue;
    if (hashes.atlas === hashes.hiperreal) fallos.push(`${como}: el hiperreal sale igual que el atlas`);
    // Atlas por defecto: sin la opción da lo mismo que con acabado 'atlas'.
    if (fmt === '16x9') {
      const d = (await rp.evaluate(([p, css, ts]) => window.eeFotos(p, css, ts), [p0, css, [T - 1 / 30, T]]))[1];
      if (hash(d.url) !== hashes.atlas) fallos.push(`${como}: el atlas sin acabado no es el atlas por defecto`);
    }
  }
} catch (e) {
  fallos.push(`error: ${e?.stack ?? e}`);
} finally {
  await nav?.close();
}
if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  salir(1);
}
console.log('Hiperreal: TODO BIEN');
salir(0);
