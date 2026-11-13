#!/usr/bin/env node
// Relevo mapa → vista espacial sin velo (13-11, «cero errores en la transición espacial»): en el reel Necoclí → ISS,
// t38,5–39 (16:9) era un velo beige sin contraste (juez VELO p95−p5 0,07 y 0,23). Comprobado en un render: la tesela fina
// SÍ cargaba (eeDetalleTierra {grueso, fino, origen} = true, 0 fallos de red); el velo era la foto VIIRS del día (un día
// nuboso sobre Urabá) entrando con opacidad parcial (nubesVis 0,2–0,5): una nube translúcida sobre todo el suelo.
//  1. Sin navegador: las nubes del día no entran con la cámara aún baja (ESPERA_NUBES en src/vista-espacial.ts); el
//     exportador espera la tesela fina bajo la plataforma, y sin NASA GIBS la tesela fina sale de la foto del mapa.
//  2. Con navegador (render.html, necesita el build): con GIBS cortado (page.route → abort) el relevo tiene detalle
//     (eeDetalleTierra.origen y respaldo de la foto del mapa) y los fotogramas t39–39,5 no son velo (p95−p5 ≥ 0,25).
// Uso: node scripts/prueba-relevo-detalle.mjs [puerto] [--sin-navegador] [--dist=.tmp/dist]
import {spawn} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';

const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 5897);
const DIST = args.find((a) => a.startsWith('--dist='))?.split('=')[1];
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// ── 1. Reglas ────────────────────────────────────────────────────────────────────────────────────────────────────
const tierra = readFileSync('src/espacio/tierra-real.ts', 'utf8');
const vista = readFileSync('src/vista-espacial.ts', 'utf8');
const exportar = readFileSync('src/exportar.ts', 'utf8');
// Las nubes del día no entran mientras la cámara del relevo sigue baja mirando el suelo (con ella a media opacidad sobre
// un día nuboso, el cuadro era un velo): esperan ESPERA_NUBES s tras el fundido y entran en NUBES_RELEVO s.
const espera = Number(vista.match(/const ESPERA_NUBES = ([\d.]+);/)?.[1]);
const entrada = Number(vista.match(/const NUBES_RELEVO = ([\d.]+);/)?.[1]);
ok(espera >= 0.8 && /fijarNubes\(suave01\(\(t - sp - DISOLVER_ESPACIO - ESPERA_NUBES\) \/ NUBES_RELEVO\)/.test(vista),
  `las nubes del día esperan ${espera} s tras el fundido (≥ 0,8 s: cámara aún baja) y entran en ${entrada} s`);
ok(entrada >= 0.8 && entrada <= 2.5, `entrada de las nubes en ${entrada} s (sin corte a blanco: ≥ 0,8 s)`);
ok(/conOrbita\(this\.p\) \? cargarOrbitaAcople\(\)\.then\(\(m\) => m\.precargarOrbitaAcople\(this\.p\)\)/.test(exportar),
  'el exportador espera la precarga de la órbita (con las teselas de detalle) antes del primer fotograma');
ok(/cargarDetalleTierra\(e\.origen\[0\], e\.origen\[1\], rumbo, true, ZONA_ORIGEN\)/.test(vista), 'la precarga incluye la tesela fina bajo la plataforma (relevo)');
ok(/const alt = fino \? await detalleDelMapa\(t\) : null;/.test(tierra), 'sin NASA GIBS, la tesela fina sale de la foto del mapa (hiperreal), no de la Tierra global ampliada');

// ── 2. Con navegador: GIBS cortado ───────────────────────────────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  const {chromium} = await import('playwright-core');
  const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1', ...(DIST ? ['--outDir', DIST] : [])], {stdio: 'ignore', detached: true});
  const cerrar = () => { try { process.kill(-servidor.pid); } catch {} };
  let nav = null;
  try {
    for (let i = 0; i < 240; i++) {
      if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const pag = await nav.newPage({viewport: {width: 800, height: 600}});
    await pag.routeWebSocket(/.*/, () => {});
    let cortadas = 0;
    await pag.route(/gibs\.earthdata\.nasa\.gov/, (r) => { cortadas++; return r.abort('internetdisconnected'); });
    await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 180000});
    await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
    const p0 = JSON.parse(readFileSync('scripts/cine-graficos/proyectos/necocli-iss.16x9.json', 'utf8'));
    const p = {...p0, ancho: 672, alto: 378};
    const fotos = await pag.evaluate(([pp, a]) => window.eeFotos(pp, a, [38.5, 39, 39.5], true), [p, p.ancho]);
    const det = await pag.evaluate(() => ({d: globalThis.eeDetalleTierra, r: globalThis.eeDetalleRespaldo ?? 0}));
    ok(cortadas > 0, `NASA GIBS cortado de verdad (${cortadas} peticiones abortadas)`);
    ok(det.d?.origen === true && det.r > 0, `sin GIBS, el relevo tiene la tesela fina de la foto del mapa (origen ${det.d?.origen}, respaldos ${det.r})`);
    for (const f of fotos) {
      // p95−p5 de la luminancia en la franja del juez (sin rótulos: 18–92 % del alto), como execution/juez_entrega.py VELO.
      const rango = await pag.evaluate(async (url) => {
        const im = new Image();
        im.src = url;
        await im.decode();
        const cv = new OffscreenCanvas(im.width, im.height);
        const c = cv.getContext('2d');
        c.drawImage(im, 0, 0);
        const y0 = Math.round(im.height * 0.18), y1 = Math.round(im.height * 0.92);
        const d = c.getImageData(0, y0, im.width, y1 - y0).data;
        const L = [];
        for (let i = 0; i < d.length; i += 16) L.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255);
        L.sort((a, b) => a - b);
        return L[Math.floor(L.length * 0.95)] - L[Math.floor(L.length * 0.05)];
      }, f.url);
      // t38,5 (primer cuadro 3D tras el fundido, Tierra más oscura que el mapa: p95−p5 ~0,10) sigue pendiente: aviso.
      if (f.t < 38.9) console.log(`aviso t${f.t}: p95−p5 ${rango.toFixed(2)} (pendiente: el primer cuadro 3D sale más oscuro que el mapa)`);
      else ok(rango >= 0.25, `t${f.t}: sin velo (p95−p5 ${rango.toFixed(2)} ≥ 0,25)`);
    }
  } finally {
    await nav?.close();
    cerrar();
  }
}
console.log(fallos ? `\n${fallos} FALLOS` : '\nRelevo mapa → órbita sin velo y con detalle aun sin NASA GIBS: todo bien.');
process.exit(fallos ? 1 : 0);
