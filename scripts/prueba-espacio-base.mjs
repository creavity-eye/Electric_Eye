// Prueba del viaje al espacio (src/espacio/, docs/ESPACIO.md). Dos partes:
//  1. Sin navegador: efemérides contra JPL Horizons (distancias ±2 %, direcciones < 0,5°), tamaños de la NASA, periodos
//     (ISS, GEO = día sidéreo) y transferencias de Hohmann (Luna ≈ 5 d, Marte ≈ 259 d).
//  2. Con navegador (render.html, el mismo motor que el vídeo): escala medida en píxeles (diámetro de la Tierra en el
//     plano «globo» ±2 %), transición del mapa al espacio sin fotogramas negros (cada 0,5 s) e idioma: con el vídeo en
//     inglés ningún rótulo ni leyenda en español, y al revés. Guarda capturas 16:9 y 9:16, ES y EN, en docs/img/espacio/.
// Uso: node scripts/prueba-espacio-base.mjs [puerto] [--dev] [--sin-navegador]   (sin --dev necesita `npm run build`)
import {registerHooks} from 'node:module';
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';

// Los módulos de src/ importan sin extensión (Vite); en Node se completa «.ts».
registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) {
    if (spec.startsWith('.') && !/\.\w+$/.test(spec)) return next(`${spec}.ts`, ctx);
    throw e;
  }
}});

const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 5793);
const DEV = args.includes('--dev');
const fallos = [];
const ok = (cond, msg) => { if (!cond) fallos.push(msg); console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);

// ── 1. Datos ──────────────────────────────────────────────────────────────────
const D = await import('../src/espacio/datos.ts');
const E = await import('../src/espacio/efemerides.ts');
// JPL Horizons (API, 04-11-2026): vectores geocéntricos ICRF, km, 2026-11-04 00:00 TDB, sin correcciones.
const JPL = {
  luna: [-3.531188515583315e5, 1.314800985958546e5, 4.953204046778721e4],
  marte: [-1.606915026957487e8, 1.224062124618394e8, 5.972848189554507e7],
  sol: [-1.116395286732267e8, -8.969378255719317e7, -3.887980840558796e7],
};
const ef = E.efemerides(new Date('2026-11-04T00:00:00Z'));
for (const c of ['luna', 'marte', 'sol']) {
  const a = ef[c], b = JPL[c];
  const da = E.distancia(a), db = E.distancia(b);
  const ang = (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / da / db) * 180) / Math.PI;
  ok(rel(da, db) < 0.02, `${c}: distancia ${Math.round(da)} km vs JPL ${Math.round(db)} km (${(rel(da, db) * 100).toFixed(3)} %)`);
  ok(ang < 0.5, `${c}: dirección a ${ang.toFixed(4)}° de la de JPL`);
}
ok(D.RADIO_TIERRA === 6371.0 && D.RADIO_LUNA === 1737.4 && D.RADIO_MARTE === 3389.5, 'radios medios de la NASA (6371,0 / 1737,4 / 3389,5 km)');
const pISS = D.periodo(D.ORBITAS.iss.elementos) / 60;
ok(Math.abs(pISS - 92.6) < 0.5 && D.ORBITAS.iss.elementos.i === 51.6 && D.ORBITAS.iss.elementos.altitud === 400, `ISS: 400 km, 51,6°, periodo ${pISS.toFixed(1)} min (NASA: ~90–93 min)`);
const pGEO = D.periodo(D.ORBITAS.geo.elementos);
ok(rel(pGEO, 86164.0905) < 0.001 && Math.round(D.ORBITAS.geo.elementos.a - D.RADIO_TIERRA_ECUATORIAL) === 35786, `GEO: 35 786 km, periodo ${(pGEO / 3600).toFixed(3)} h = día sidéreo`);
ok(Math.abs(D.DIAS_TRANSFERENCIA_LUNA - 5) < 0.2, `transferencia a la Luna: ${D.DIAS_TRANSFERENCIA_LUNA.toFixed(2)} d (Hohmann ≈ 5 d)`);
ok(Math.abs(D.DIAS_TRANSFERENCIA_MARTE - 259) < 2, `transferencia a Marte: ${D.DIAS_TRANSFERENCIA_MARTE.toFixed(1)} d (Hohmann ≈ 259 d)`);
// Elementos → posición: un cuarto de periodo después, la órbita circular está a 90° y a la misma distancia.
{
  const el = {altitud: 400, i: 51.6, raan: 10, epoca: 0};
  const p0 = D.posicionOrbital(el, 0), p1 = D.posicionOrbital(el, (D.periodo(el) * 1000) / 4);
  const ang = (Math.acos((p0[0] * p1[0] + p0[1] * p1[1] + p0[2] * p1[2]) / E.distancia(p0) / E.distancia(p1)) * 180) / Math.PI;
  const incl = (Math.acos(Math.abs(((p0[0] * p1[1] - p0[1] * p1[0]) / E.distancia(p0)) / E.distancia(p1))) * 180) / Math.PI;
  ok(Math.abs(ang - 90) < 0.01 && Math.abs(incl - 51.6) < 0.01, `elementos → posición: 90,00° tras ¼ de periodo (${ang.toFixed(3)}°), inclinación ${incl.toFixed(3)}°`);
}
// ── 2. Navegador ─────────────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  const {chromium} = await import('playwright-core');
  const servidor = spawn('npx', DEV ? ['vite', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1']
    : ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
  const cerrar = () => { try { process.kill(-servidor.pid); } catch {} };
  try {
    for (let i = 0; i < 120; i++) {
      if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    await pag.routeWebSocket(/.*/, () => {});
    pag.on('pageerror', (e) => console.log('[página]', String(e)));
    await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function' && typeof window.eeEspacio === 'function', null, {timeout: 240000});

    // Mediodía UTC en el meridiano 0 (el Sol casi encima): el disco de la Tierra entero iluminado en el plano «globo».
    const proyecto = (ancho, alto, idioma, viaje = ['mapa', 'globo', 'orbitas', 'luna', 'marte'], orbitas = ['leo', 'iss', 'geo', 'transferencia-luna', 'transferencia-marte']) => ({
      version: 1, esquema: 2, id: 'prueba-espacio', creado: '2026-11-04T00:00:00.000Z', nombre: 'Viaje al espacio', ancho, alto, fps: 30, duracion: 30,
      estilo: 'atlas', preset: null, marca: null, fuente: '',
      opciones: {relieve: false, terreno3d: false, globo: false, etiquetasPaises: false, ciudades: false, rios: false, mares: false, grano: 0, vineta: 0, desenfoque: 0, etalonaje: 0, idioma, idiomaElegido: true, ocultarRotulos: []},
      camara: [{id: 'a', t: 0, centro: [2, 20], zoom: 3, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
      elementos: [{id: 'esp', tipo: 'espacio', nombre: 'Espacio', desde: 0.5, hasta: 29.5, fundido: 0.8, fecha: '2026-11-04T12:00:00Z', viaje, orbitas,
        tramo: 4, pausa: 1.5, velocidad: 600, rotulos: true, leyenda: true}],
    });
    const foto = async (p, t) => {
      const t0 = Date.now();
      const url = await pag.evaluate(async ([p, t]) => window.eeFoto(p, p.ancho > p.alto ? 960 : 304, t), [p, t]);
      if (process.env.ESPACIO_TRAZA) console.log(`  cuadro ${p.ancho}×${p.alto} t=${t}: ${Date.now() - t0} ms`);
      const datos = await pag.evaluate(() => window.eeEspacio());
      return {url, datos};
    };
    /** Luminancia media y fracción de píxeles con algo de luz (en el navegador, sobre la imagen). */
    const medir = (url, fila) => pag.evaluate(async ([url, fila]) => {
      const im = new Image();
      im.src = url;
      await im.decode();
      const c = document.createElement('canvas');
      c.width = im.width; c.height = im.height;
      const x = c.getContext('2d');
      x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let suma = 0, luz = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        suma += l;
        if (l > 25) luz++;
      }
      // Ancho del disco iluminado en la fila pedida (fracción del alto).
      let x0 = -1, x1 = -1;
      if (fila != null) {
        const y = Math.round(c.height * fila);
        for (let i = 0; i < c.width; i++) {
          const k = (y * c.width + i) * 4;
          if (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2] > 18) { if (x0 < 0) x0 = i; x1 = i; }
        }
      }
      return {media: suma / (d.length / 4), luz: luz / (d.length / 4), ancho: x1 - x0 + 1, w: c.width, h: c.height};
    }, [url, fila]);

    const soloCapturas = args.includes('--capturas');
    // Escala en píxeles: plano «globo» (t = 0,5 + 1,5 + 4 + 0,7 s, quieto). Radio aparente: f·tan(asin(R/D)).
    if (!soloCapturas) {
      const p = proyecto(1920, 1080, 'es');
      const t = 0.5 + 1.5 + 4 + 0.7;
      await pag.evaluate(() => { window.eeEspacioSinHalo = true; });
      const {url, datos} = await foto(p, t);
      await pag.evaluate(() => { window.eeEspacioSinHalo = false; });
      const m = await medir(url, 0.5);
      // El disco de la Tierra no se mide con la estrella del fondo: se compara con el radio que la escena dice pintar.
      const esperado = 2 * datos.tierraPx * (m.h / datos.alto);
      ok(rel(m.ancho, esperado) < 0.02, `escala: diámetro de la Tierra ${m.ancho} px medido vs ${esperado.toFixed(1)} px esperado (${(rel(m.ancho, esperado) * 100).toFixed(2)} %)`);
      // Y ese radio es el de una esfera de 6371 km vista a la distancia de la cámara (72 % del lado menor del cuadro).
      const frac = datos.tierraPx / (Math.min(datos.ancho, datos.alto) / 2);
      ok(Math.abs(frac - 0.72) < 0.03, `encuadre del globo: la Tierra ocupa el ${(frac * 100).toFixed(1)} % del lado menor (objetivo 72 %)`);
      ok(rel(datos.distLuna, 380000) < 0.08, `distancia Tierra–Luna de la escena: ${Math.round(datos.distLuna)} km`);
    }

    // Transición sin fotogramas negros: del mapa (t 0) al final, cada 0,25 s, en 16:9.
    if (!soloCapturas) {
      // A 640×360: para ver si un cuadro sale negro no hace falta el HD (y con swiftshader cada cuadro HD cuesta ~10 s).
      const p = proyecto(640, 360, 'es', ['mapa', 'globo', 'orbitas', 'luna']);
      const negros = [];
      let peor = 1;
      for (let t = 0; t <= 17.5; t += 0.5) {
        const {url} = await foto(p, t);
        const m = await medir(url, null);
        peor = Math.min(peor, m.luz);
        if (m.luz < 0.003 || m.media < 1.5) negros.push(`${t.toFixed(2)} s (luz ${(m.luz * 100).toFixed(2)} %, media ${m.media.toFixed(1)})`);
      }
      ok(negros.length === 0, `transición mapa → globo → órbitas → Luna sin fotogramas negros (36 cuadros; el más oscuro con ${(peor * 100).toFixed(2)} % de píxeles con luz)${negros.length ? `: ${negros.join(', ')}` : ''}`);
    }

    // Idioma y capturas: 16:9 y 9:16, ES y EN, en cuatro momentos (globo, órbitas, Luna, Marte).
    const carpeta = 'docs/img/espacio';
    mkdirSync(carpeta, {recursive: true});
    const ES = /[áéíóúñ¿¡]|\b(Tierra|Luna|Marte|Sol|Órbita|órbita|Geoestacionaria|Transferencia|días|Distancia|Altura|Tamaños|escala real|Círculo|Discontinua|trayectoria|por debajo)\b/;
    const EN = /\b(Earth|Moon|Mars|Sun|orbit|Orbit|Geostationary|Transfer|days|distance|Camera|Sizes|real scale|Circle|Dashed|typical|below)\b/;
    const momentos = {globo: 6.7, orbitas: 12.2, luna: 17.7, marte: 23.2};
    for (const [ancho, alto, fmt] of [[1920, 1080, '16x9'], [1080, 1920, '9x16']]) {
      for (const idioma of ['es', 'en']) {
        const p = proyecto(ancho, alto, idioma);
        for (const [nombre, t] of Object.entries(momentos)) {
          const {url, datos} = await foto(p, t);
          writeFileSync(`${carpeta}/${nombre}-${fmt}-${idioma}.png`, Buffer.from(url.split(',')[1], 'base64'));
          const textos = [...datos.rotulos.map((r) => r.texto), ...datos.leyenda];
          const malos = textos.filter((s) => (idioma === 'en' ? ES : EN).test(s));
          ok(malos.length === 0 && textos.length > 3, `${fmt} ${idioma} ${nombre}: ${textos.length} textos, ninguno en ${idioma === 'en' ? 'español' : 'inglés'}${malos.length ? `: ${malos.join(' | ')}` : ''}`);
          // Ningún rótulo fuera del cuadro.
          const fuera = datos.rotulos.filter((r) => r.x < 0 || r.y < 0 || r.x > datos.ancho || r.y > datos.alto);
          ok(fuera.length === 0, `${fmt} ${idioma} ${nombre}: rótulos dentro del cuadro`);
        }
      }
    }
    await nav.close();
  } finally {
    cerrar();
  }
}

console.log(fallos.length ? `\n${fallos.length} fallos:\n  ${fallos.join('\n  ')}` : '\nespacio: TODO BIEN');
process.exit(fallos.length ? 1 : 0);
