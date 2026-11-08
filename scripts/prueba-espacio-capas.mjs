// Prueba de las capas del espacio y de los satélites reales (src/espacio/capas.ts, satelites.ts; docs/ESPACIO.md).
//  1. Sin navegador: TLE de CelesTrak fechados y con su fuente; la ISS por SGP4 en el marco de la escena contra una
//     conversión independiente (astronomy-engine: EQJ → ecuador de la fecha → tiempo sidéreo aparente) < 0,05°; altura e
//     inclinación de la ISS; los anillos no derivan (el satélite sobre su anillo a +0 h, +6 h y +24 h); la matriz
//     TEME → EQJ casi fija en un día (realineación GMST); Starlink completo propagado; GPS y GEO a su altura; capas por
//     defecto iguales en el editor y en el MCP; fundidos de las capas; textos ES/EN sin mezclar.
//  2. Con navegador (render.html, el motor del vídeo): la ISS pintada en el píxel de su posición SGP4; encender
//     Starlink, nubes o Van Allen cambia el cuadro; leyenda viva sin el otro idioma; capturas 16:9 y 9:16, ES y EN, en
//     docs/img/espacio/despues/.
// Uso: node --experimental-strip-types scripts/prueba-espacio-capas.mjs [puerto] [--dev] [--sin-navegador]
import {registerHooks} from 'node:module';
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';

registerHooks({resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) {
    if (spec.startsWith('.') && !/\.\w+$/.test(spec)) return next(`${spec}.ts`, ctx);
    throw e;
  }
}});

const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 5897);
const DEV = args.includes('--dev');
const fallos = [];
const ok = (cond, msg) => { if (!cond) fallos.push(msg); console.log(`${cond ? '✓' : '✗'} ${msg}`); };

const S = await import('../src/espacio/satelites.ts');
const C = await import('../src/espacio/capas.ts');
const E = await import('../src/espacio/efemerides.ts');
const sat = await import('satellite.js');
const A = await import('astronomy-engine');
const {CAPAS_NUEVAS: CAPAS_MCP} = await import('../servidor/espacio.mjs');

const grupo = (g) => {
  const j = JSON.parse(readFileSync(`public/espacio/tle/${g}.json`, 'utf8'));
  return {...j, sats: S.leerTLE(j.tle)};
};
const D = Object.fromEntries(S.IDS_GRUPO.map((g) => [g, grupo(g)]));
for (const g of S.IDS_GRUPO) {
  ok(D[g].sats.length > 0 && !Number.isNaN(Date.parse(D[g].descargado)) && /Kelso/.test(D[g].fuente) && /celestrak\.org/.test(D[g].url),
    `TLE «${g}»: ${D[g].sats.length} satélites, descargado ${D[g].descargado}, fuente ${D[g].fuente}`);
}
const iss = D.estaciones.sats.find((s) => s.norad === 25544);
ok(Boolean(iss), 'la ISS (NORAD 25544) está en el grupo «stations»');

// Fecha de la prueba: dentro de la validez del TLE (±3 días de su época).
const ms0 = Math.round(Date.parse(D.estaciones.descargado) / 3600e3) * 3600e3;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const grados = (r) => (r * 180) / Math.PI;
const difLon = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// 1. ISS: escena (TEME → ECEF por GMST → EQJ con los ejes IAU de la Tierra) vs conversión independiente.
for (const dh of [0, 1.5, 6, 24]) {
  const ms = ms0 + dh * 3600e3;
  const fecha = new Date(ms);
  const ef = E.efemerides(fecha);
  const M = S.matrizTemeAEqj(ms, ef.tierra);
  const v = S.teme(iss, ms);
  const p = S.aplicar(M, v);
  // Independiente: EQJ → ecuador y equinoccio de la fecha (precesión + nutación) → giro por el tiempo sidéreo aparente.
  const t = A.MakeTime(fecha);
  const eqd = A.RotateVector(A.Rotation_EQJ_EQD(t), new A.Vector(p[0], p[1], p[2], t));
  const gast = (A.SiderealTime(t) * 15 * Math.PI) / 180;
  const lonInd = grados(Math.atan2(eqd.y * Math.cos(gast) - eqd.x * Math.sin(gast), eqd.x * Math.cos(gast) + eqd.y * Math.sin(gast)));
  const geo = sat.eciToGeodetic(v, sat.gstime(fecha));
  const lonSgp4 = grados(geo.longitude), latSgp4 = grados(geo.latitude);
  // Latitud geocéntrica de la escena vs la de SGP4 (geodésica → geocéntrica con WGS84 a la altura del satélite).
  const latEsc = grados(Math.asin(dot(p, ef.tierra.z) / Math.hypot(...p)));
  const ecf = sat.eciToEcf(v, sat.gstime(fecha));
  const latGeoc = grados(Math.asin(ecf.z / Math.hypot(ecf.x, ecf.y, ecf.z)));
  ok(difLon(lonInd, lonSgp4) < 0.05 && Math.abs(latEsc - latGeoc) < 0.05,
    `ISS +${dh} h: longitud escena ${lonInd.toFixed(3)}° vs SGP4 ${lonSgp4.toFixed(3)}° (Δ ${difLon(lonInd, lonSgp4).toFixed(4)}°), latitud ${latEsc.toFixed(3)}° vs ${latGeoc.toFixed(3)}° (geodésica ${latSgp4.toFixed(2)}°)`);
  ok(geo.height > 370 && geo.height < 460, `ISS +${dh} h: altura ${geo.height.toFixed(1)} km (NASA: 370–460 km)`);
  // Anillo: la ISS sobre su órbita dibujada (sin deriva por el giro de la Tierra).
  const anillo = S.anilloTeme(iss, ms).map((x) => S.aplicar(M, x));
  let dmin = Infinity;
  for (let i = 1; i < anillo.length; i++) {
    const a = anillo[i - 1], b = anillo[i], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const s = Math.max(0, Math.min(1, dot([p[0] - a[0], p[1] - a[1], p[2] - a[2]], ab) / dot(ab, ab)));
    dmin = Math.min(dmin, Math.hypot(p[0] - a[0] - ab[0] * s, p[1] - a[1] - ab[1] * s, p[2] - a[2] - ab[2] * s));
  }
  ok(dmin < 40, `anillo de la ISS +${dh} h: el satélite a ${dmin.toFixed(1)} km de su órbita dibujada (< 40 km ≈ 2 px en el globo 4K)`);
}
{
  // La Tierra pintada: el meridiano 0 y 90° E en el ecuador contra ObserverVector de astronomy-engine (otra ruta de cálculo).
  let peor = 0;
  for (const dh of [0, 12, 24 * 30]) {
    const f = new Date(ms0 + dh * 3600e3);
    const ef = E.efemerides(f);
    for (const lon of [0, 90]) {
      const o = A.ObserverVector(A.MakeTime(f), new A.Observer(0, lon, 0), false);
      const a = E.puntoSuperficie(ef.tierra, lon, 0, 1), b = [o.x, o.y, o.z];
      peor = Math.max(peor, grados(Math.acos(Math.min(1, dot(a, b) / Math.hypot(...b)))));
    }
  }
  ok(peor < 0.01, `Tierra de la escena: meridianos a ${peor.toFixed(4)}° de los de astronomy-engine (ObserverVector) en 30 días`);
}
{
  // Inclinación de la ISS desde el TLE.
  ok(Math.abs(grados(iss.rec.inclo) - 51.64) < 0.1, `ISS: inclinación ${grados(iss.rec.inclo).toFixed(3)}° (NASA: 51,6°)`);
  // Realineación GMST: TEME → EQJ apenas cambia en un día (solo precesión/nutación): el anillo no gira con la Tierra.
  const m1 = S.matrizTemeAEqj(ms0, E.efemerides(new Date(ms0)).tierra), m2 = S.matrizTemeAEqj(ms0 + 86400e3, E.efemerides(new Date(ms0 + 86400e3)).tierra);
  let peor = 0;
  for (const v of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const a = S.aplicar(m1, v), b = S.aplicar(m2, v);
    peor = Math.max(peor, grados(Math.acos(Math.min(1, dot(a, b) / Math.hypot(...a) / Math.hypot(...b)))));
  }
  ok(peor < 0.01, `TEME → EQJ en 24 h cambia ${peor.toFixed(5)}° (< 0,01°: el giro de la Tierra se compensa con el GMST)`);
}

// Constelaciones: Starlink entero, GPS en MEO, GEO en el anillo.
{
  const ef = E.efemerides(new Date(ms0));
  const M = S.matrizTemeAEqj(ms0, ef.tierra);
  const t0 = performance.now();
  const buf = S.posicionesGrupo(D.starlink, ms0, M);
  const ms = performance.now() - t0;
  let n = 0, leo = 0;
  for (let i = 0; i < buf.length; i += 3) {
    if (Number.isNaN(buf[i])) continue;
    n++;
    const h = Math.hypot(buf[i], buf[i + 1], buf[i + 2]) - 6378.137;
    if (h > 250 && h < 700) leo++;
  }
  ok(n > 9000 && leo / n > 0.97, `Starlink: ${n} de ${D.starlink.sats.length} propagados en ${ms.toFixed(0)} ms, ${(leo / n * 100).toFixed(1)} % entre 250 y 700 km`);
  const alt = (g) => { const b = S.posicionesGrupo(D[g], ms0, M); const r = []; for (let i = 0; i < b.length; i += 3) if (!Number.isNaN(b[i])) r.push(Math.hypot(b[i], b[i + 1], b[i + 2]) - 6378.137); return r; };
  const gps = alt('gps');
  ok(gps.every((h) => Math.abs(h - 20200) < 600), `GPS: ${gps.length} satélites a ${Math.min(...gps).toFixed(0)}–${Math.max(...gps).toFixed(0)} km (NASA/GPS.gov: ~20 200 km)`);
  const geo = alt('geo');
  const enGeo = geo.filter((h) => Math.abs(h - 35786) < 300).length / geo.length;
  ok(enGeo > 0.6, `GEO: ${(enGeo * 100).toFixed(0)} % de ${geo.length} a 35 786 ± 300 km`);
}

// Capas: valores por defecto iguales en el editor y en el MCP; fundidos; legado sin satélites.
ok(JSON.stringify(C.CAPAS_NUEVAS) === JSON.stringify(CAPAS_MCP), 'capas por defecto: src/espacio/capas.ts = servidor/espacio.mjs');
ok(C.IDS_CAPA.every((id) => id in C.CAPAS_NUEVAS), 'todas las capas tienen valor por defecto');
{
  const c = {'sat-starlink': {on: true, entra: 2, sale: 6}};
  const w = [1.9, 2.3, 4, 5.7, 6.1].map((t) => C.pesoCapa(c, 'sat-starlink', t));
  ok(w[0] === 0 && w[1] > 0.4 && w[1] < 0.6 && w[2] === 1 && w[3] > 0.4 && w[3] < 0.6 && w[4] === 0, `capa animada: entra en 2 s y sale en 6 s con fundido de 0,6 s (${w.map((x) => x.toFixed(2)).join(', ')})`);
  ok(C.pesoCapa(undefined, 'sat-starlink', 3) === 0 && C.pesoCapa(undefined, 'nubes', 3) === 1, 'elemento antiguo sin capas: se ve como antes (sin satélites reales)');
}
// Textos ES/EN: ningún texto inglés con letras o palabras españolas, ningún español con palabras inglesas típicas.
{
  const textos = [...C.CAPAS.flatMap((c) => [c.nombre, c.ayuda]), ...Object.values(C.SECCIONES), ...Object.values(S.CLASES), ...S.IDS_GRUPO.map((g) => S.GRUPOS[g].nombre)];
  const malEn = textos.filter((t) => /[áéíóúñ¿¡]|\b(de|del|los|las|y|con|cinturones|nubes|luces|reales)\b/i.test(t.en));
  const malEs = textos.filter((t) => /\b(the|of|and|with|belts|clouds|lights|real satellites)\b/i.test(t.es));
  ok(!malEn.length && !malEs.length, `capas y grupos: ${textos.length} textos ES/EN sin mezclar${malEn.length || malEs.length ? `: ${[...malEn, ...malEs].map((t) => t.es + ' / ' + t.en).join('; ')}` : ''}`);
}

// ── 2. Navegador ─────────────────────────────────────────────────────────────
if (!args.includes('--sin-navegador')) {
  const {chromium} = await import('playwright-core');
  const servidor = spawn('npx', DEV ? ['vite', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1']
    : ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
  const cerrar = () => { try { process.kill(-servidor.pid); } catch {} };
  let nav = null;
  try {
    for (let i = 0; i < 120; i++) {
      if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
    const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    await pag.routeWebSocket(/.*/, () => {});
    pag.on('pageerror', (e) => console.log('[página]', String(e)));
    await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function' && typeof window.eeEspacio === 'function', null, {timeout: 240000});

    const fechaISO = new Date(ms0).toISOString();
    const proyecto = (ancho, alto, idioma, capas, viaje = ['globo', 'orbitas']) => ({
      version: 1, esquema: 2, id: 'prueba-capas', creado: fechaISO, nombre: 'Capas del espacio', ancho, alto, fps: 30, duracion: 20,
      estilo: 'atlas', preset: null, marca: null, fuente: '',
      opciones: {relieve: false, terreno3d: false, globo: false, etiquetasPaises: false, ciudades: false, rios: false, mares: false, grano: 0, vineta: 0, desenfoque: 0, etalonaje: 0, idioma, idiomaElegido: true, ocultarRotulos: []},
      camara: [{id: 'a', t: 0, centro: [2, 20], zoom: 3, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
      elementos: [{id: 'esp', tipo: 'espacio', nombre: 'Espacio', desde: 0, hasta: 20, fundido: 0.01, fecha: fechaISO, viaje, orbitas: [],
        tramo: 4, pausa: 3, velocidad: 60, rotulos: true, leyenda: true, origen: [-40, 20], capas: {...C.CAPAS_NUEVAS, ...capas}}],
    });
    const foto = async (p, t) => {
      const ancho = p.ancho > p.alto ? 1280 : 540;
      // Dos pasadas: la primera pide los TLE; la segunda pinta con ellos.
      await pag.evaluate(async ([p, t, a]) => window.eeFoto(p, a, t), [p, t, ancho]);
      await pag.waitForTimeout(1500);
      const url = await pag.evaluate(async ([p, t, a]) => window.eeFoto(p, a, t), [p, t, ancho]);
      return {url, datos: await pag.evaluate(() => window.eeEspacio())};
    };
    const pixeles = (url) => pag.evaluate(async (url) => {
      const im = new Image(); im.src = url; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      return {w: im.width, h: im.height, d: Array.from(x.getImageData(0, 0, im.width, im.height).data)};
    }, url);
    const diferencia = (a, b) => { let n = 0; for (let i = 0; i < a.d.length; i += 4) if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]) > 30) n++; return n / (a.d.length / 4); };

    // La ISS en su píxel: sin textos, solo estaciones; el punto amarillo más cercano a la proyección de SGP4.
    {
      const base = Object.fromEntries(C.IDS_CAPA.map((id) => [id, {on: false}]));
      const p = proyecto(1920, 1080, 'es', {...base, diaNoche: {on: true}, 'sat-estaciones': {on: true}}, ['globo']);
      p.duracion = p.elementos[0].hasta = 60;
      // Se busca un instante con la ISS a la vista (1 s = 1 min simulado; media vuelta ≈ 46 min).
      let url, datos, d;
      for (const t of [1, 12, 24, 36, 48]) {
        ({url, datos} = await foto(p, t));
        d = datos.satelites?.destacados?.find((x) => x.norad === 25544);
        if (d?.visible && d.x > 40 && d.x < datos.ancho - 40 && d.y > 40 && d.y < datos.alto - 40) break;
      }
      ok(Boolean(d), 'la escena pinta la ISS con SGP4');
      if (d && d.visible && d.x != null) {
        const im = await pixeles(url);
        const k = im.w / datos.ancho;
        let mejor = Infinity;
        for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
          const o = (y * im.w + x) * 4;
          if (im.d[o] > 235 && im.d[o + 1] > 235 && im.d[o + 2] > 235) mejor = Math.min(mejor, Math.hypot(x / k - d.x, y / k - d.y));
        }
        ok(mejor < 3, `ISS pintada a ${mejor.toFixed(2)} px de su posición SGP4 proyectada (${d.x.toFixed(0)}, ${d.y.toFixed(0)})`);
      } else ok(false, 'la ISS no queda a la vista en 48 min simulados');
      ok(d && d.anilloKm < 40, `anillo de la ISS en el cuadro: ${d?.anilloKm.toFixed(1)} km del satélite`);
    }
    // Encender capas cambia el cuadro.
    {
      const p0 = proyecto(960, 540, 'es', {'sat-starlink': {on: false}, nubes: {on: false}, vanAllen: {on: false}});
      const a = await pixeles((await foto(p0, 1)).url);
      for (const [capa, minimo] of [['sat-starlink', 0.002], ['nubes', 0.02], ['vanAllen', 0.02]]) {
        const p1 = proyecto(960, 540, 'es', {'sat-starlink': {on: false}, nubes: {on: false}, vanAllen: {on: false}, [capa]: {on: true}});
        const {url, datos} = await foto(p1, capa === 'vanAllen' ? 6 : 1);
        const b = await pixeles(url);
        const a2 = capa === 'vanAllen' ? await pixeles((await foto(p0, 6)).url) : a;
        const dif = diferencia(a2, b);
        ok(dif > minimo, `capa «${capa}»: cambia el ${(dif * 100).toFixed(2)} % del cuadro${capa === 'sat-starlink' ? ` (${datos.satelites?.grupos?.starlink ?? 0} satélites)` : ''}`);
      }
    }
    // Leyenda viva e idioma; capturas antes/después.
    const carpeta = 'docs/img/espacio/despues';
    mkdirSync(carpeta, {recursive: true});
    for (const [ancho, alto, nombre] of [[1920, 1080, '16x9'], [1080, 1920, '9x16']]) {
      for (const idioma of ['es', 'en']) {
        for (const [plano, t, capas] of [['globo', 1, {}], ['orbitas', 9, {}], ['van-allen', 9, {vanAllen: {on: true}, 'sat-starlink': {on: false}}]]) {
          const p = proyecto(ancho, alto, idioma, capas);
          const {url, datos} = await foto(p, t);
          writeFileSync(`${carpeta}/${plano}-${nombre}-${idioma}.png`, Buffer.from(url.split(',')[1], 'base64'));
          const textos = [...datos.leyenda, ...datos.rotulos.map((r) => r.texto)].join(' | ');
          const otro = idioma === 'en' ? /[áéíóúñ]|\b(Satélites|Estaciones|Navegación|Cinturón|del|hasta|navegación)\b/ : /\b(Satellites|Stations|Navigation|belt|up to)\b/;
          ok(!otro.test(textos), `${plano} ${nombre} ${idioma}: leyenda y rótulos sin el otro idioma`);
          if (plano !== 'van-allen') ok(/Starlink/.test(textos) && /CelesTrak/.test(textos), `${plano} ${nombre} ${idioma}: leyenda viva con Starlink y la fuente CelesTrak`);
        }
      }
    }
  } finally {
    if (nav) await nav.close();
    cerrar();
  }
}

console.log(fallos.length ? `\n${fallos.length} fallo(s)` : '\nTodo bien');
process.exit(fallos.length ? 1 : 0);
