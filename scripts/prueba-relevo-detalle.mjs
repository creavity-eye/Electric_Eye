#!/usr/bin/env node
// Relevo mapa → vista espacial con detalle aun sin red a NASA GIBS (13-11, «cero errores en la transición espacial»): en el reel Necoclí → ISS,
// t38,5–39 (16:9) era un velo beige sin contraste (juez VELO p95−p5 0,07 y 0,23). Comprobado en un render: la tesela fina
// SÍ cargaba (eeDetalleTierra {grueso, fino, origen} = true, 0 fallos de red); el velo era la foto VIIRS del día (un día
// nuboso sobre Urabá) entrando con opacidad parcial (nubesVis 0,2–0,5): una nube translúcida sobre todo el suelo.
//  1. Sin navegador: el exportador espera la tesela fina bajo la plataforma (relevo), y sin NASA GIBS la tesela fina sale
//     de la foto del propio mapa (hiperreal), nunca de la Tierra global de ~5 km ampliada.
//  2. Con navegador (render.html, necesita el build): con GIBS cortado (page.route → abort) el relevo tiene detalle
//     (eeDetalleTierra.origen y respaldo de la foto del mapa); el contraste de t38,5–39,5 se imprime como información.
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
ok(/conOrbita\(this\.p\) \? cargarOrbitaAcople\(\)\.then\(\(m\) => m\.precargarOrbitaAcople\(this\.p\)\)/.test(exportar),
  'el exportador espera la precarga de la órbita (con las teselas de detalle) antes del primer fotograma');
ok(/cargarDetalleMapa\(e\.origen\[0\], e\.origen\[1\], rumbo, ZONA_ORIGEN, luz\)/.test(vista), 'la tesela del relevo es SIEMPRE la foto del mapa con su luz del relieve (continuidad mapa → 3D)');
ok(/cargarDetalleTierra\(e\.origen\[0\], e\.origen\[1\], rumbo, true, ZONA_ORIGEN\)/.test(vista), 'sin la foto del mapa, la tesela fina de NASA GIBS bajo la plataforma');
const desde = Number(vista.match(/nubesDesde: ([\d.]+)/)?.[1]), durante = Number(vista.match(/nubesEn: ([\d.]+)/)?.[1]);
// Y no más tarde de 0,7 s (23-11, juez VELO 16:9 t39 con los datos del PC: con 0,8 la cámara subía la mirada sobre el llano
// del Sinú sin nubes ni relieve y el cuadro se apagaba un instante, p95−p5 0,31 → 0,24 → 0,29 en t38,85–39,05).
ok(desde <= 0.7, `las nubes del día entran antes de que la cámara mire el llano sin relieve (desde ${desde} s ≤ 0,7: sin hueco de contraste en t39)`);
ok(desde >= 0.6 && durante >= 0.6 && /const nubesSubida = t < tr\.s0 \? suave01\(\(t - sp - relevoLuz\(\)\.nubesDesde\) \/ relevoLuz\(\)\.nubesEn\)/.test(vista),
  `las nubes del día no entran con la cámara aún sobre el sitio (desde ${desde} s tras el relevo, en ${durante} s): sin velo sobre el suelo del mapa`);
ok(/const negroRel = RELEVO_LUZ\.negro \* \(t < tr\.s0 \? 1 - suave01/.test(vista), 'los niveles de cámara del relevo (punto negro) vuelven a 0 en la órbita: el acabado calibrado con la NASA no cambia');
// Mar del relevo (13-11, t39,5–41): el punto negro restado canal a canal dejaba el Caribe en azul puro (saturación del mar
// 0,53–0,60 frente a 0,39 de la órbita calibrada); en el AGUA los niveles van por luminancia y con la saturación del relevo,
// solo agua sin nube (la tierra no gira de tono), y los dos vuelven a 0 / 1 con los niveles (la órbita no cambia).
ok(/vec3 nivelesLuz\(vec3 c, float n\)/.test(tierra) && /float wMar = agua \* \(1\.0 - alfaN\) \* \(1\.0 - smoothstep/.test(tierra) && /mix\(salida, nivelesLuz\(cam0, negro\), marRelevo\.x\)/.test(tierra)
  && /topeSaturacion\(m0, marRelevo\.z\)/.test(tierra),
  'en el agua de la Tierra 3D los niveles del relevo van por luminancia y con tope de saturación, solo agua sin nube (ni la de la foto VIIRS)');
ok(/marNiveles: RELEVO_LUZ\.marNiveles \* marSubida \* pesoNiveles/.test(vista) && /marNegro: RELEVO_LUZ\.marNegro \* marSubida \* pesoNiveles/.test(vista)
  && /RELEVO_LUZ\.expMar \* marSubida \* pesoNiveles/.test(vista) && /marDesde: 0\.8[,}]/.test(vista),
  'el agua del relevo cambia con el giro al mar (el primer cuadro 3D es el golfo del mapa) y vuelve a la órbita calibrada con la NASA');
// 14-11 («relevo cero»): el mapa que sube ya lleva el tope y el aire de la órbita sobre el agua (aireMarOrbita, src/overlay.ts),
// así que el primer cuadro 3D los lleva también (si no, t38 → t38,5 oscurecía el mar: salto de luz 0,09) y el aire se va con el giro.
ok(/marTope: 1 \+ \(RELEVO_LUZ\.marTope - 1\) \* \(t < tr\.s0 \? 1 : 1 - suave01/.test(vista) && /marAire: t < tr\.s0 \? 1 - marSubida : 0/.test(vista)
  && /uniform float marAire;/.test(tierra) && /AIRE_MAR_ORBITA/.test(tierra),
  'el agua del primer cuadro 3D lleva el tope y el aire de la órbita del mapa que sube (sin escalón en la costura) y el aire se va con el giro');
const num = (k) => Number(vista.match(new RegExp(`${k}: ([\\d.]+)[,}]`))?.[1]);
ok(num('marNiveles') === 1 && num('marTope') >= 0.38 && num('marTope') <= 0.5 && num('marNegro') > 0 && num('marNegro') <= 0.2 && num('expMar') > 0 && num('expMar') <= 0.6,
  `agua del relevo calibrada: tope de saturación ${num('marTope')} (mar 0,35–0,44 frente a 0,53–0,65; NASA iss-limbo 0,41), negro +${num('marNegro')}, exposición al mar ×${1 + num('expMar')}`);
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
      // Informativo: el velo del relevo (t38,5–39) sigue pendiente (ver CLAUDE.md, 13-11); lo juzga juez_entrega (VELO).
      console.log(`info t${f.t}: p95−p5 ${rango.toFixed(2)} (juez VELO pide ≥ 0,25)`);
    }
    // 3. Con NASA GIBS RESPONDIENDO (13-11): las ~300 teselas de la órbita y las ~200 del relevo se pedían a la vez,
    //    Chromium daba net::ERR_INSUFFICIENT_RESOURCES, fallaban teselas de la foto del mapa y el relevo caía a Blue Marble
    //    sin la luz del mapa (t38,5: luz 0,30 → 0,14, Tierra casi negra). GIBS simulado (responde tarde, con una foto):
    //    cola de descargas (≤ EN_VUELO_MAX de src/cola-red.ts en vuelo) y el relevo sigue siendo la foto del mapa.
    const pag2 = await nav.newPage({viewport: {width: 800, height: 600}});
    await pag2.routeWebSocket(/.*/, () => {});
    const foto = readFileSync('public/cadenas/portadas/iphone-16x9.jpg');
    let servidas = 0;
    await pag2.route(/gibs\.earthdata\.nasa\.gov/, async (r) => {
      await new Promise((ok) => setTimeout(ok, 150));
      servidas++;
      return r.fulfill({status: 200, contentType: 'image/jpeg', body: foto, headers: {'Access-Control-Allow-Origin': '*'}});
    });
    await pag2.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 180000});
    await pag2.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
    await pag2.evaluate(([pp, a]) => window.eeFotos(pp, a, [38.5], false), [p, p.ancho]);
    const r2 = await pag2.evaluate(() => ({max: globalThis.eeDescargasMax ?? 0, origen: globalThis.eeOrigenDelMapa, d: globalThis.eeDetalleTierra}));
    // Desde el 22-11 la cola es la única de la página (src/cola-red.ts): las teselas del mapa y las de la órbita juntas.
    const limite = Number(readFileSync('src/cola-red.ts', 'utf8').match(/export const EN_VUELO_MAX = (\d+)/)?.[1]);
    ok(servidas > 50, `GIBS simulado respondiendo (${servidas} teselas servidas)`);
    ok(r2.max > 0 && r2.max <= limite, `teselas de la vista espacial en cola: como mucho ${r2.max} en vuelo (≤ ${limite})`);
    ok(r2.origen === true && r2.d?.grueso === true, `con GIBS respondiendo, el relevo sigue siendo la foto del mapa (origen del mapa ${r2.origen}, órbita de GIBS ${r2.d?.grueso})`);
  } finally {
    await nav?.close();
    cerrar();
  }
}
console.log(fallos ? `\n${fallos} FALLOS` : '\nRelevo mapa → órbita con detalle aun sin NASA GIBS: todo bien.');
process.exit(fallos ? 1 : 0);
