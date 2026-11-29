#!/usr/bin/env node
// Cola de red de la página del render (22-11, render de revisión del PC del usuario: RTX 4050, el reel Necoclí → ISS cayó
// al 50 % con cientos de net::ERR_INSUFFICIENT_RESOURCES, una página «colgada» 300 s y «3 fotogramas seguidos esperaron en
// vano a que cargara el mapa»). Las teselas de MapLibre (imágenes con su cola de 16 y vectoriales SIN límite) y las de la
// vista espacial (otra cola de 24) iban sin tiempo máximo: una petición que el servidor dejaba colgada no volvía nunca.
//  1. Sin navegador: las teselas del mapa (transformRequest) y las de la vista espacial pasan por src/cola-red.ts, que
//     tiene límite de peticiones en vuelo, tiempo máximo por intento (AbortController) y reintento.
//  2. Con navegador (render.html del build en `vite preview`): servidor de teselas LENTO (150–600 ms por tesela) que deja
//     COLGADA para siempre la primera petición de 1 de cada 5 teselas del mapa. Se abre el render de Necoclí → ISS (con la
//     precarga de la órbita: cientos de teselas de NASA GIBS, servidas aquí con una foto) y se dibuja un fotograma con mapa:
//     a) el pico de peticiones de teselas en vuelo (contado por el propio navegador) no pasa de EN_VUELO_MAX;
//     b) el fotograma termina sin agotar la espera del mapa (eeTeselasAgotadas no salta) y es IDÉNTICO al del servidor sano
//        (las colgadas se cortan y se repiten: mismos bytes, misma imagen).
//     Con el código anterior (sin cola) las colgadas ocupaban para siempre los 16 turnos de imágenes de MapLibre: el
//     fotograma agotaba su espera y salía sin esas teselas, y las vectoriales y las de GIBS pasaban de 24 a la vez.
//  3. Un contexto WebGL perdido sin pedirlo avisa al servidor del render (eeContextoPerdido: cierra esa página y sigue con
//     una); el que se pide con WEBGL_lose_context (MapLibre al quitar un mapa) no.
// Uso: node scripts/prueba-cola-red.mjs [puerto] [--sin-navegador] [--dist=.tmp/dist]
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';

const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 5911);
const DIST = args.find((a) => a.startsWith('--dist='))?.split('=')[1];
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// ── 1. Reglas ────────────────────────────────────────────────────────────────────────────────────────────────────
const cola = readFileSync('src/cola-red.ts', 'utf8');
const exportar = readFileSync('src/exportar.ts', 'utf8');
const tierra = readFileSync('src/espacio/tierra-real.ts', 'utf8');
const LIMITE = Number(cola.match(/export const EN_VUELO_MAX = (\d+)/)?.[1]);
ok(LIMITE >= 8 && LIMITE <= 32, `límite de peticiones en vuelo de la página: ${LIMITE}`);
ok(/setTimeout\(\(\) => \{ vencido = true; ctl\.abort\(/.test(cola) && /for \(let i = 0; i <= reintentos; i\+\+\)/.test(cola),
  'cada intento tiene tiempo máximo (AbortController) y se reintenta');
ok(/if \(tipo !== 'Tile'\) return \{url\};/.test(exportar) && /porCola\(url\)/.test(exportar) && /registrarColaMapLibre\(\)/.test(exportar),
  'las teselas de MapLibre (imágenes y vectoriales de los trabajadores) van por la cola de la página');
ok(/^instalarFetchCola\(\);$/m.test(readFileSync('src/render.ts', 'utf8')) && /fetchOriginal\(url, \{\.\.\.init, signal: ctl\.signal\}\)/.test(cola),
  'el resto de descargas de la página del render (fetch GET: datos, vías de OSM, estilos y fuentes de MapLibre) también va por la cola');
ok(/const imagen = \(url: string\) => imagenCola\(url\);/.test(tierra) && !/new Image\(\);\s*im\.crossOrigin/.test(tierra),
  'las teselas de la vista espacial (NASA GIBS y foto del mapa) van por la misma cola');

// ── 2. Con navegador ─────────────────────────────────────────────────────────────────────────────────────────────
const TESELA = /\/(hiperreal|luz-relieve|cobertura|costa|gebco|dem-detalle|dem|relieve|pueblo|luz-urbana|imagen-alta|luces)\/\d+\/\d+\/\d+|openfreemap\.org\/.+\.pbf|gibs\.earthdata\.nasa\.gov/;
if (!args.includes('--sin-navegador')) {
  const {chromium} = await import('playwright-core');
  const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1', ...(DIST ? ['--outDir', DIST] : [])], {stdio: 'ignore', detached: true});
  const cerrar = () => { try { process.kill(-servidor.pid); } catch { /* ya cerrado */ } };
  let nav = null;
  try {
    for (let i = 0; i < 240; i++) {
      if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    // Lienzos 2D en la CPU: dos pasadas comparables píxel a píxel (CLAUDE.md, 13-11).
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-accelerated-2d-canvas'];
    nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const foto = readFileSync('public/cadenas/portadas/iphone-16x9.jpg');
    const p0 = JSON.parse(readFileSync('scripts/cine-graficos/proyectos/necocli-iss.16x9.json', 'utf8'));
    const p = {...(p0.proyecto ?? p0), ancho: 480, alto: 270};
    const T = 12;
    /** Un fotograma t con el servidor sano o lento con colgadas. Devuelve la imagen, el pico de teselas en vuelo y más. */
    const pasada = async (lento) => {
      const pag = await nav.newPage({viewport: {width: 800, height: 600}});
      await pag.routeWebSocket(/.*/, () => {});
      const enVuelo = new Set();
      let pico = 0, colgadas = 0, agotadas = 0;
      const vistas = new Map();
      pag.on('request', (r) => { if (TESELA.test(r.url())) { enVuelo.add(r); pico = Math.max(pico, enVuelo.size); } });
      pag.on('requestfinished', (r) => enVuelo.delete(r));
      pag.on('requestfailed', (r) => enVuelo.delete(r));
      // NASA GIBS: una foto (sin depender de la red) un poco tarde, como en scripts/prueba-relevo-detalle.mjs.
      await pag.route(/gibs\.earthdata\.nasa\.gov/, async (r) => {
        await new Promise((ok2) => setTimeout(ok2, lento ? 300 : 20));
        return r.fulfill({status: 200, contentType: 'image/jpeg', body: foto, headers: {'Access-Control-Allow-Origin': '*'}});
      });
      if (lento) {
        // Teselas del servidor local: lentas, y la PRIMERA petición de 1 de cada 5 no contesta nunca.
        await pag.route((u) => u.hostname === '127.0.0.1' && TESELA.test(u.href), async (r) => {
          const u = r.request().url();
          const n = (vistas.get(u) ?? 0) + 1;
          vistas.set(u, n);
          if (n === 1 && vistas.size % 5 === 0) { colgadas++; return; } // colgada: ni responde ni falla
          await new Promise((ok2) => setTimeout(ok2, 150 + (vistas.size % 4) * 150));
          return r.fallback();
        });
      }
      await pag.exposeFunction('eeTeselasAgotadas', () => { agotadas++; });
      const perdidos = [];
      await pag.exposeFunction('eeContextoPerdido', (q) => perdidos.push(q));
      let latidos = 0;
      await pag.exposeFunction('eeLatidoRed', () => { latidos++; });
      const t0 = Date.now();
      await pag.goto(`http://127.0.0.1:${PUERTO}/render.html?plazoRed=6000`, {waitUntil: 'load', timeout: 180000});
      await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
      const [f] = await pag.evaluate(([pp, a, t]) => window.eeFotos(pp, a, [t], true), [p, p.ancho, T]);
      const red = await pag.evaluate(() => globalThis.eeRed ?? null);
      const s = (Date.now() - t0) / 1000;
      // 3. Contexto WebGL perdido sin pedirlo (lo que hace la tarjeta llena) → se avisa al servidor del render; el pedido
      //    (WEBGL_lose_context, como MapLibre al quitar un mapa) no.
      await pag.evaluate(async () => {
        const a = document.createElement('canvas');
        a.getContext('webgl2');
        a.dispatchEvent(new Event('webglcontextlost'));
        const b = document.createElement('canvas');
        b.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
        await new Promise((ok2) => setTimeout(ok2, 500));
      });
      await pag.close();
      return {url: f.url, pico, colgadas, agotadas, red, s, perdidos, latidos};
    };
    const sano = await pasada(false);
    const lento = await pasada(true);
    console.log(`info sano: ${sano.s.toFixed(0)} s, pico ${sano.pico} · lento: ${lento.s.toFixed(0)} s, pico ${lento.pico}, colgadas ${lento.colgadas}, ` +
      `cola ${JSON.stringify(lento.red)}`);
    ok(lento.colgadas >= 3, `el servidor lento dejó colgadas ${lento.colgadas} peticiones`);
    ok(sano.pico <= LIMITE && lento.pico <= LIMITE, `teselas en vuelo a la vez: ${sano.pico} (sano) y ${lento.pico} (lento) ≤ ${LIMITE}`);
    ok(lento.agotadas === 0, `con peticiones colgadas el fotograma no agota su espera (${lento.agotadas} esperas agotadas)`);
    ok(lento.red?.plazos >= lento.colgadas && lento.red?.reintentos >= lento.colgadas,
      `las colgadas se cortan por tiempo y se repiten (${lento.red?.plazos} plazos, ${lento.red?.reintentos} reintentos)`);
    ok(sano.url && sano.url === lento.url, 'el fotograma con el servidor lento y colgadas es IDÉNTICO al del servidor sano');
    ok(lento.latidos >= 3, `mientras llegan descargas la página late para el vigilante del render (${lento.latidos} latidos en ${lento.s.toFixed(0)} s)`);
    ok(sano.perdidos.length === 1, `contexto WebGL perdido sin pedirlo → aviso al servidor del render; el pedido no (${sano.perdidos.length} avisos, se espera 1)`);
  } finally {
    await nav?.close();
    cerrar();
  }
}
console.log(fallos ? `\n${fallos} FALLOS` : '\nCola de red del render: límite, tiempo máximo y reintento, misma imagen: todo bien.');
process.exit(fallos ? 1 : 0);
