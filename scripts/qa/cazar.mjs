// Cazador de errores: busca fallos visibles en proyectos REALES antes de que los vea el usuario.
// Abre el motor de render (render.html → window.eeFotos, el mismo que hace los vídeos) con Chromium por software, monta
// cada caso de scripts/qa/casos.mjs (plantillas del chat, escenarios de la galería y una matriz de sitios del mundo en
// ES/EN, 16:9/9:16 y dos estilos), saca 4–6 fotogramas y pasa los detectores de scripts/qa/detectores.mjs: fotograma
// negro o vacío, textura plana, ciudad que no se ve donde hay población, textos cortados o solapados, texto del otro
// idioma, elementos fuera de cuadro, colores lavados, cuadros blancos, errores de consola, lentitud y cuelgues.
//
// Uso (sirve dist/: `npm run build` antes si cambió src/):
//   node scripts/qa/cazar.mjs --rapida            → selección de la puerta (< 10 min); sale con 1 si hay hallazgos altos
//   node scripts/qa/cazar.mjs                     → completo (cada noche): ~180 proyectos, ~850 fotogramas
//   node scripts/qa/cazar.mjs --solo=bogota       → solo los casos cuyo id casa con la expresión
//   opciones: --puerto=N  --dist=carpeta (otra compilación)  --fotos=N  --sin-hojas  --informe=docs/qa  --fotogramas=.tmp/f
// Escribe docs/qa/<fecha>-cazador[-rapida].md (+ .json) y las hojas de contactos en docs/img/qa/<fecha>/<caso>.jpg
// (la rápida, en .tmp/qa/). Nunca deja vivos el Chromium ni el vite preview (los mata por su PID).
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import {chromium} from 'playwright-core';
import {cuadrosBlancos} from '../../servidor/cuadros-blancos.mjs';
import {coordenadas, teselaHiperreal, tipoImagen} from '../../servidor/hiperreal-teselas.mjs';
import {teselaGebco} from '../../servidor/gebco-teselas.mjs';
import {construirCasos, RAIZ} from './casos.mjs';
import {casosGlobales, TIEMPOS_GLOBALES} from './global.mjs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {detectarCaso, detectarFotograma, esCorteRedExterna, GRAVEDAD, medirFoto, UMBRAL} from './detectores.mjs';

const args = process.argv.slice(2);
const opcion = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const RAPIDA = args.includes('--rapida');
const SOLO = opcion('solo', null);
const PUERTO = Number(opcion('puerto', 6000 + (process.pid % 1000) * 7));
const DIST = opcion('dist', null);
const HOJAS = !args.includes('--sin-hojas');
// --fotogramas=DIR (16-11): guarda además cada fotograma suelto (<caso>-t<t>.jpg) para medirlo contra su referente real
// (execution/medir_contraste.py, scripts/qa/referente-openfreemap.mjs) y montar láminas antes · después · referente.
const FOTOGRAMAS = opcion('fotogramas', null);
const FECHA = new Date().toISOString().slice(0, 10);
const DIR_INFORME = join(RAIZ, opcion('informe', RAPIDA ? '.tmp/qa' : 'docs/qa'));
const DIR_HOJAS = RAPIDA ? join(RAIZ, '.tmp/qa/hojas') : join(RAIZ, 'docs/img/qa', FECHA);
const GEBCO = join(process.env.EE_DATOS_GRANDES || join(RAIZ, 'datos-grandes'), 'gebco');
const TOPE_CASO = Number(opcion('tope', 900)) * 1000; // s por caso antes de darlo por colgado

// --global: el barrido de biomas × estilos × zooms 6/10/14/17 (scripts/qa/global.mjs); con --rapida, 4 casos.
const GLOBAL = args.includes('--global');
let casos = GLOBAL
  // --idioma=en: rótulos del mapa en inglés (láminas públicas del README, 21-12).
  ? casosGlobales({rapida: RAPIDA, idioma: opcion('idioma', 'es')}).map((c) => ({id: `global-${c.clave.replace('/', '-')}`, grupo: 'global',
    descripcion: `Barrido global «${c.sitio[1]}» (${c.sitio[5]}, ${c.estilo})`, proyecto: c.proyecto, idioma: opcion('idioma', 'es'),
    tiempos: TIEMPOS_GLOBALES, reproducir: `proyectoGlobal(«${c.sitio[0]}», '${c.estilo}') en scripts/qa/global.mjs`}))
  : construirCasos({rapida: RAPIDA, fotos: Number(opcion('fotos', 5))});

/** Estilos de noche (src/luces-noche.ts ESTILOS_NOCHE). */
const ESTILOS_NOCHE_QA = ['luces', 'noche', 'noche-dramatica'];
/** Baches (execution/detector_bache.py): manchas de color plano y bordes rectos entre zonas planas, por fotograma. */
const baches = (caso, fotos) => {
  const dir = join(tmpdir(), `ee-bache-${process.pid}`);
  mkdirSync(dir, {recursive: true});
  const rutas = fotos.filter((f) => f.url).map((f) => {
    const r = join(dir, `${caso.id}-${f.t}.jpg`);
    writeFileSync(r, Buffer.from(f.url.split(',')[1], 'base64'));
    return [f.t, r];
  });
  if (!rutas.length) return [];
  // Planos de continente (z < 9): la foto a esa escala es suave de verdad (2 km por píxel); allí el borrón empieza en 3.
  const zoomDe = (t) => fotos.find((f) => f.t === t)?.zoom ?? 99;
  // Estilos de carta: el mar liso de un atlas impreso no es un bache (decisión 12-11); hiperreal y satélite sí lo miden.
  const carta = !['hiperreal', 'satelite'].includes(caso.proyecto?.estilo) ? ['--carta'] : [];
  // Género minimalista (15-11): un mapa claro profesional real (Positron de OpenFreeMap, z10 a 25°: 3,1–7,5) cae con la
  // nitidez de 6,5 de los atlas; ampliado ×2 da 1,2–1,6. Su umbral es 2 (scripts/qa/referencias-detector/*-minimal-*).
  const minimal = caso.proyecto?.estilo === 'minimal' ? ['--min-nitidez=2'] : [];
  // Satélite a escala de región (16-11): pinta el mosaico de EOX tal cual y su océano lleva el borde de la plataforma
  // continental como un escalón recto entre dos mares (Nueva York z6: la isóbata de 200 m va pegada a él; el propio EOX da
  // borde recto 0,54). --frente-mar no cuenta ese borde; los mares que pintamos nosotros siguen juzgándose enteros.
  const frenteMar = (extra) => caso.proyecto?.estilo === 'satelite' && extra.includes('--regional') ? ['--frente-mar'] : [];
  const llamar = (rs, extra) => rs.length ? spawnSync('python3', [join(RAIZ, 'execution/detector_bache.py'), ...rs.map((x) => x[1]), '--json', ...carta, ...extra, ...minimal, ...frenteMar(extra)], {encoding: 'utf8'}).stdout : '{}';
  let datos = {};
  // Escala regional (z < 12: ≥ ~40 m por píxel del cuadro de 960): el océano de foto real es un azul uniforme (el mar de
  // fondo y el de viento caben en 1–2 px; Sentinel-2, EOX y Esri del Pacífico, 14-11): --regional lo exime de liso/mancha.
  // Noche (15-11): --noche (el suelo sin luces es oscuro y casi liso, execution/detector_bache.py noche_sin_luces), salvo en
  // los fotogramas a escala de ciudad (z ≥ 9) con una ciudad grande en cuadro: allí TIENE que haber luz y un cuadro oscuro
  // y liso es un fallo. A escala de región una ciudad es un punto (Kisangani, 1,6 M hab., casi a oscuras en el Black Marble).
  const noche = ESTILOS_NOCHE_QA.includes(caso.proyecto?.estilo);
  const conCiudad = (t) => zoomDe(t) >= 9 && (fotos.find((f) => f.t === t)?.info?.ciudades ?? []).length > 0;
  const grupos = [[(t) => zoomDe(t) < 9, ['--min-nitidez=3', '--max-rayas=9', '--regional']],
    [(t) => zoomDe(t) >= 9 && zoomDe(t) < 12, ['--regional']], [(t) => zoomDe(t) >= 12, []]];
  try {
    for (const [cond, extra] of grupos) {
      for (const n of [false, true]) {
        const rs = rutas.filter(([t]) => cond(t) && (noche && !conCiudad(t)) === n);
        datos = {...datos, ...JSON.parse(llamar(rs, n ? [...extra, '--noche'] : extra))};
      }
    }
  } catch { return [{codigo: 'BACHE', gravedad: 'media', t: null, detalle: 'detector_bache.py no respondió', sospechoso: 'execution/detector_bache.py'}]; }
  return rutas.flatMap(([t, r]) => {
    const d = datos[r];
    return d && !d.bien ? [{codigo: 'BACHE', gravedad: 'alta', t,
      detalle: `${d.fallos?.join(', ') ?? 'bache'}: mancha plana ${d.mancha} · liso ${d.liso} · borde recto ${d.borde_recto} · nitidez ${d.nitidez}${d.nitidez_detalle != null ? ` (detalle ${d.nitidez_detalle})` : ''}${d.nitidez_suelo != null ? ` (suelo ${d.nitidez_suelo})` : ''} · rayas ${d.rayas} · trama ${d.trama}`,
      sospechoso: 'src/hiperreal*.ts · servidor/costa-teselas.mjs · src/estilos*.ts'}] : [];
  });
};
if (SOLO) casos = casos.filter((c) => new RegExp(SOLO).test(c.id));
if (!casos.length) { console.log('Ningún caso casa con --solo.'); process.exit(2); }
mkdirSync(DIR_INFORME, {recursive: true});
if (HOJAS) mkdirSync(DIR_HOJAS, {recursive: true});

// Ciudades del catálogo con población (Natural Earth): se proyectan en cada fotograma para saber dónde DEBE verse ciudad.
const CIUDADES = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.geojson'), 'utf8')).features
  .filter((f) => f.properties.pob >= UMBRAL.ciudadPob)
  .map((f) => ({nombre: f.properties.nombre, pob: f.properties.pob, c: f.geometry.coordinates}));

// Puerto ocupado (23-11, encargo noche-luz-iss): con --strictPort el vite preview propio se cierra y el cazador fotografiaba
// lo que sirviera OTRO servidor en ese puerto (uno de depuración que, al morir a mitad, dejó la noche sin su luz urbana).
if (await fetch(`http://127.0.0.1:${PUERTO}/`, {signal: AbortSignal.timeout(2000)}).then(() => true, () => false)) {
  console.error(`El cazador no arranca: el puerto ${PUERTO} ya tiene un servidor (usa otro --puerto o ciérralo).`);
  process.exit(2);
}
const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1', ...(DIST ? ['--outDir', DIST] : [])],
  {cwd: RAIZ, stdio: 'ignore', detached: true});
let nav = null;
const fin = (codigo) => {
  try { process.kill(-srv.pid); } catch { /* ya cerrado */ }
  process.exit(codigo);
};
for (const sen of ['SIGTERM', 'SIGINT']) process.on(sen, () => {
  setTimeout(() => fin(1), 3000).unref();
  void (nav?.close() ?? Promise.resolve()).catch(() => {}).finally(() => fin(1));
});

/** Ganchos de la página: textos que pinta el overlay y, en cada fotograma, lo que hay en el mapa. */
const ganchos = ([ciudades]) => {
  const w = window;
  w.__textos = [];
  w.__info = [];
  w.__ciudades = ciudades;
  for (const proto of [CanvasRenderingContext2D.prototype, OffscreenCanvasRenderingContext2D.prototype]) {
    for (const m of ['fillText', 'strokeText']) {
      const orig = proto[m];
      proto[m] = function (texto, ...resto) {
        // Solo lo que se pinta en lienzos del tamaño del cuadro (overlay): las texturas de las piezas 3D (la bandera
        // francesa con «Empereur Napoléon») llevan su texto real en su idioma.
        const cv = this.canvas, pr = w.__p;
        const cuadro = cv && pr && cv.width >= 400 && Math.abs(cv.width / cv.height - pr.ancho / pr.alto) < 0.03;
        if (w.__grabar && cuadro && String(texto).trim().length > 1) w.__textos.push(String(texto));
        return orig.call(this, texto, ...resto);
      };
    }
  }
  const campos = (expr) => {
    const out = [];
    const ver = (x) => { if (!Array.isArray(x)) return; if (x[0] === 'get' && typeof x[1] === 'string') out.push(x[1]); x.forEach(ver); };
    ver(expr);
    return out;
  };
  w.eeMapaFotograma = (map, t) => {
    const cont = map.getContainer();
    const W = cont.clientWidth, H = cont.clientHeight;
    const info = {t, zoom: map.getZoom(), centro: map.getCenter().toArray(), W, H, textos: [...new Set(w.__textos.splice(0))], simbolos: [], ciudades: [], elementos: []};
    try {
      for (const l of map.getStyle().layers) {
        if (l.type !== 'symbol' || map.getLayoutProperty(l.id, 'visibility') === 'none') continue;
        const tf = map.getLayoutProperty(l.id, 'text-field');
        if (!tf) continue;
        const cs = typeof tf === 'string' ? [tf.replace(/[{}]/g, '')] : campos(tf);
        let fs = [];
        try { fs = map.queryRenderedFeatures({layers: [l.id]}); } catch { /* sin teselas */ }
        for (const f of fs.slice(0, 200)) {
          const k = cs.find((c) => f.properties?.[c] != null && String(f.properties[c]).trim());
          if (!k || f.geometry?.type !== 'Point') continue;
          const px = map.project(f.geometry.coordinates);
          const ts = f.layer?.layout?.['text-size'];
          info.simbolos.push({capa: l.id, texto: String(f.properties[k]), x: px.x, y: px.y, tam: typeof ts === 'number' ? ts : 14,
            // Dos estados apagan un nombre: 'tapada' (ciudades bajo un texto) y 'borde' (países y rótulos de época que se
            // saldrían del cuadro o quedan bajo un texto, título o leyenda de la pieza: regla 16, capas.ts rotulosAlBorde).
            // Sin mirar 'borde', «Lombardía» ya apagada bajo la leyenda contaba como SOLAPE_MAPA.
            visible: Number(f.state?.tapada ?? 0) < 0.5 && Number(f.state?.borde ?? 1) >= 0.5});
        }
      }
    } catch { /* estilo cambiando */ }
    for (const c of w.__ciudades) {
      const px = map.project(c.c);
      if (!(px.x >= 0 && px.y >= 0 && px.x <= W && px.y <= H)) continue;
      // Lo urbano que pinta el mapa alrededor (calles, edificios, usos del suelo: capas plano-* y ee-ciudad-* de las
      // teselas de OpenStreetMap). Sin nada, la ciudad no está aunque haya millones de habitantes.
      let urbano = 0;
      if (map.getZoom() >= 9) {
        const r = 0.12 * Math.min(W, H);
        try {
          for (const f of map.queryRenderedFeatures([[px.x - r, px.y - r], [px.x + r, px.y + r]])) {
            if (/^(plano|ee-ciudad)-/.test(f.layer.id) || /^(transportation|building|landuse)$/.test(f.sourceLayer ?? '')) urbano++;
          }
        } catch { /* sin teselas */ }
      }
      info.ciudades.push({nombre: c.nombre, pob: c.pob, x: px.x / W, y: px.y / H, urbano});
    }
    for (const e of w.__p?.elementos ?? []) {
      if (e.oculto || !Array.isArray(e.en) || !['texto', 'pin'].includes(e.tipo) || !String(e.texto ?? '').trim()) continue;
      const fin = e.hasta ?? Infinity;
      // Solo a media vida (sin el medio segundo de entrada y de salida): el fundido puede caer en el corte.
      if (t < e.desde + 0.5 || t > fin - 0.5) continue;
      const px = map.project(e.en);
      info.elementos.push({tipo: e.tipo, texto: e.texto, x: px.x, y: px.y, dentro: px.x >= -2 && px.y >= -2 && px.x <= W + 2 && px.y <= H + 2});
    }
    w.__info.push(info);
  };
};

const abrirPagina = async () => {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.addInitScript(ganchos, [CIUDADES]);
  // Lo que sirve servidor/iniciar.mjs y no vite preview: la textura del Hiperreal (caché de EOX, la pide si falta), la
  // batimetría GEBCO y las capas temáticas. Sin esto el Hiperreal salía con la base de z5 escalada (borroso).
  await pag.route(/\/(hiperreal|gebco)\/|\/data\/tematicas\//, async (ruta) => {
    const p = new URL(ruta.request().url()).pathname;
    if (p.startsWith('/hiperreal/')) {
      const c = coordenadas(p.slice('/hiperreal/'.length));
      const b = c ? await teselaHiperreal(...c).catch(() => null) : null;
      return b ? ruta.fulfill({status: 200, contentType: tipoImagen(b), body: b}) : ruta.fulfill({status: 404, body: ''});
    }
    // Batimetría con la MISMA función que servidor/iniciar.mjs (GEBCO local, Terrarium de AWS guardada o la madre).
    // Hasta el 12-11 se leía solo <repo>/datos-grandes/gebco: en las copias de trabajo no existe, el mar del Hiperreal
    // salía sin agua viva (profundidad 0) y el barrido daba «PLANO» por un fallo de la prueba, no del producto.
    if (p.startsWith('/gebco/')) {
      const m = p.match(/^\/gebco\/(\d+)\/(\d+)\/(\d+)\.png$/);
      const b = m ? await teselaGebco(+m[1], +m[2], +m[3]).catch(() => null) : null;
      return b ? ruta.fulfill({status: 200, contentType: 'image/png', body: b}) : ruta.fulfill({status: 204, body: ''});
    }
    const f = join(RAIZ, 'public', p);
    if (existsSync(f)) return ruta.fulfill({status: 200, body: readFileSync(f)});
    return ruta.fulfill({status: p.startsWith('/gebco/') ? 204 : 404, body: ''});
  });
  const errores = [];
  pag.on('pageerror', (e) => errores.push(`pageerror: ${String(e.stack ?? e).split('\n').slice(0, 3).join(' | ')}`));
  pag.on('console', (m) => {
    if (m.type() !== 'error') return;
    const txt = m.text(), url = m.location()?.url ?? '';
    // Esperados sin el servidor de Electric Eye (la página de render sola): subidas, trabajos y marca propia.
    if (/\/api\/|marca-propia|trabajos|retratos|WebSocket|ERR_CONNECTION_REFUSED/.test(txt + url)) return;
    // Corte de red pasajero de un servidor de teselas EXTERNO (12-11: S3 de Terrarium devolvió ERR_EMPTY_RESPONSE en una
    // pasada y 200 al repetir): no es un error de la app, MapLibre sigue con la tesela madre. Se avisa, no se cuenta.
    // Un 404/500 o cualquier fallo de 127.0.0.1 (nuestro servidor) sí sigue contando.
    if (esCorteRedExterna(txt, url)) {
      console.log(`  (aviso) red externa: ${txt.slice(0, 80)} ← ${url.slice(0, 120)}`);
      return;
    }
    errores.push(`${txt.slice(0, 300)}${/Failed to load resource/.test(txt) ? ` ← ${url.slice(0, 160)}` : ''}`);
  });
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 180000});
  await pag.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  return {pag, errores};
};

/** Hoja de contactos de un caso: los fotogramas en fila, con lo detectado marcado en rojo (cajas) y magenta (ciudades). */
const hojaDe = (pag, fotos, titulo, hallazgos) => pag.evaluate(async ([fotos, titulo, hallazgos]) => {
  const imgs = await Promise.all(fotos.map(async (f) => (f.url ? createImageBitmap(await (await fetch(f.url)).blob()) : null)));
  const ref = imgs.find(Boolean);
  const vertical = ref ? ref.height > ref.width : false;
  const W = vertical ? 216 : 384, H = vertical ? 384 : 216;
  const cab = 34, pie = 46, col = Math.min(fotos.length, vertical ? 6 : 3);
  const filas = Math.ceil(fotos.length / col);
  const c = new OffscreenCanvas(col * (W + 8) + 8, cab + filas * (H + pie));
  const g = c.getContext('2d');
  g.fillStyle = '#16161a'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#f2f2f2'; g.font = '600 15px sans-serif'; g.fillText(titulo.slice(0, 110), 8, 22);
  for (const [i, f] of fotos.entries()) {
    const x = 8 + (i % col) * (W + 8), y = cab + Math.floor(i / col) * (H + pie);
    if (imgs[i]) g.drawImage(imgs[i], x, y, W, H);
    else { g.fillStyle = '#400'; g.fillRect(x, y, W, H); }
    const k = W / 1080;
    const mios = hallazgos.filter((h) => h.t === f.t);
    for (const h of mios) {
      g.lineWidth = 2;
      if (h.caja) { g.strokeStyle = '#ff2a2a'; g.strokeRect(x + h.caja[0] * k, y + h.caja[1] * k, (h.caja[2] - h.caja[0]) * k, (h.caja[3] - h.caja[1]) * k); }
      if (h.marca) { g.strokeStyle = '#ff2aff'; g.beginPath(); g.arc(x + h.marca.x * W, y + h.marca.y * H, h.marca.r * Math.min(W, H) * 2, 0, 7); g.stroke(); }
    }
    g.fillStyle = mios.some((h) => h.gravedad === 'alta') ? '#ff6b6b' : mios.length ? '#ffc04d' : '#8fd18f';
    g.font = '600 12px sans-serif';
    g.fillText(`${f.t} s · z ${f.zoom != null ? f.zoom.toFixed(1) : '?'}${mios.length ? ` · ${[...new Set(mios.map((h) => h.codigo))].join(' ')}` : ' · ok'}`, x, y + H + 15);
    g.fillStyle = '#bbb'; g.font = '11px sans-serif';
    const txt = mios.map((h) => h.detalle).join(' · ');
    g.fillText(txt.slice(0, Math.floor(W / 5.6)), x, y + H + 30);
    if (txt.length > W / 5.6) g.fillText(txt.slice(Math.floor(W / 5.6), Math.floor(W / 2.8)), x, y + H + 43);
  }
  const b = await c.convertToBlob({type: 'image/jpeg', quality: 0.8});
  const r = new FileReader();
  return await new Promise((ok) => { r.onload = () => ok(r.result); r.readAsDataURL(b); });
}, [fotos, titulo, hallazgos]);

const resultados = [];
const t00 = Date.now();
try {
  for (let i = 0; i < 120 && !(await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 500));
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  let {pag, errores} = await abrirPagina();
  const fnBlancos = cuadrosBlancos.toString();
  const fnMedir = medirFoto.toString();
  console.log(`Cazador ${RAPIDA ? 'rápido' : 'completo'}: ${casos.length} casos, ${casos.reduce((a, c) => a + c.tiempos.length, 0)} fotogramas`);
  for (const [n, caso] of casos.entries()) {
    const p0 = caso.proyecto;
    // A media resolución (960×540 / 540×960), como las miniaturas: misma composición, la mitad de tiempo.
    const p = {...p0, ancho: Math.round(p0.ancho / 2), alto: Math.round(p0.alto / 2)};
    const anchoCss = (540 * p.ancho) / p.alto;
    errores.length = 0;
    const t0 = Date.now();
    let fotos = [], cuelgue = null;
    try {
      await pag.evaluate((pp) => { window.__p = pp; window.__info = []; window.__textos = []; window.__grabar = true; }, p0);
      const tarea = pag.evaluate(([pp, a, ts]) => window.eeFotos(pp, a, ts, true), [p, anchoCss, caso.tiempos]);
      const tope = new Promise((_, no) => setTimeout(() => no(new Error(`sin respuesta en ${TOPE_CASO / 1000} s`)), TOPE_CASO));
      const r = await Promise.race([tarea, tope]);
      const infos = await pag.evaluate(() => { window.__grabar = false; return window.__info; });
      for (const [j, f] of r.entries()) {
        const info = infos.find((x) => Math.abs(x.t - f.t) < 1e-6 && !x.usado) ?? infos[j];
        if (info) info.usado = true;
        const medidas = f.url ? await pag.evaluate(async ([url, ciu, fb, fm]) => new Function(`return (${fm})`)()(url, ciu, fb),
          [f.url, info?.ciudades ?? [], fnBlancos, fnMedir]) : null;
        fotos.push({t: f.t, url: f.url, cajas: f.cajas, info, medidas, zoom: info?.zoom});
        if (FOTOGRAMAS && f.url) {
          mkdirSync(join(RAIZ, FOTOGRAMAS), {recursive: true});
          writeFileSync(join(RAIZ, FOTOGRAMAS, `${caso.id}-t${f.t}.jpg`), Buffer.from(f.url.split(',')[1], 'base64'));
        }
      }
    } catch (e) {
      cuelgue = String(e.message ?? e).split('\n')[0].slice(0, 200);
      // La página puede haber quedado bloqueada: se abre otra para los casos siguientes.
      await pag.close().catch(() => {});
      ({pag, errores} = await abrirPagina());
    }
    const seg = (Date.now() - t0) / 1000;
    const hallazgos = [
      ...detectarCaso(caso, {errores: [...new Set(errores)], cuelgue, segundosPorFoto: seg / Math.max(1, caso.tiempos.length)}),
      ...fotos.flatMap((f) => detectarFotograma(caso, f)),
      ...(GLOBAL ? baches(caso, fotos) : []),
    ];
    let hoja = null;
    if (HOJAS && fotos.length) {
      const url = await hojaDe(pag, fotos.map(({t, url, zoom}) => ({t, url, zoom})), `${caso.descripcion} · ${caso.id}`,
        hallazgos.map(({t, caja, marca, codigo, gravedad, detalle}) => ({t, caja, marca, codigo, gravedad, detalle}))).catch(() => null);
      if (url) {
        hoja = join(DIR_HOJAS, `${caso.id}.jpg`);
        writeFileSync(hoja, Buffer.from(url.split(',')[1], 'base64'));
      }
    }
    const altos = hallazgos.filter((h) => h.gravedad === 'alta').length;
    console.log(`${String(n + 1).padStart(3)}/${casos.length} ${altos ? 'MAL' : hallazgos.length ? 'ojo' : 'ok '} ${caso.id} · ${Math.round(seg)} s · ` +
      `${hallazgos.length} hallazgos${hallazgos.length ? `: ${[...new Set(hallazgos.map((h) => h.codigo))].join(', ')}` : ''}`);
    resultados.push({id: caso.id, grupo: caso.grupo, descripcion: caso.descripcion, idioma: caso.idioma, formato: `${p0.ancho}×${p0.alto}`,
      estilo: p0.estilo, reproducir: caso.reproducir, tiempos: caso.tiempos, segundos: Math.round(seg), hoja: hoja && relative(RAIZ, hoja),
      hallazgos, medidas: fotos.map((f) => ({t: f.t, zoom: f.zoom, ...(f.medidas ? {media: f.medidas.media, rango: f.medidas.rango, sat: f.medidas.sat, agua: f.medidas.agua,
        bordes: f.medidas.bordes, celdasPlanas: f.medidas.celdasPlanas, ciudades: f.medidas.ciudades} : {})}))});
  }
  await nav.close();
} catch (e) {
  console.log(`El cazador no pudo terminar: ${String(e?.stack ?? e)}`);
  resultados.push({id: '(cazador)', grupo: '-', descripcion: 'fallo del propio cazador', hallazgos: [{codigo: 'CUELGUE', gravedad: 'alta', t: null,
    detalle: String(e?.message ?? e).slice(0, 200), sospechoso: 'scripts/qa/cazar.mjs'}]});
}

// ── Informe ─────────────────────────────────────────────────────────────────────────────────────────────────────
const todos = resultados.flatMap((r) => r.hallazgos.map((h) => ({...h, caso: r.id, reproducir: r.reproducir, hoja: r.hoja})));
// Agrupados por tipo y texto sin números (el mismo fallo en muchos casos es UN hallazgo con muchos casos).
const clave = (h) => `${h.codigo}|${h.detalle.replace(/[\d.,]+/g, '#').replace(/«[^»]*»/g, '«…»')}`;
const grupos = new Map();
for (const h of todos) {
  const k = clave(h);
  if (!grupos.has(k)) grupos.set(k, {codigo: h.codigo, gravedad: h.gravedad, sospechoso: h.sospechoso, ejemplos: [], casos: new Set()});
  const g = grupos.get(k);
  g.casos.add(h.caso);
  if (g.ejemplos.length < 4) g.ejemplos.push(h);
}
const lista = [...grupos.values()].sort((a, b) => GRAVEDAD[b.gravedad] - GRAVEDAD[a.gravedad] || b.casos.size - a.casos.size);
const minutos = ((Date.now() - t00) / 60000).toFixed(1);
const nAltos = todos.filter((h) => h.gravedad === 'alta').length;
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
let md = `# Cazador de errores · ${FECHA}${RAPIDA ? ' (rápida)' : ''}\n\n` +
  `Generado por \`node scripts/qa/cazar.mjs${RAPIDA ? ' --rapida' : ''}${SOLO ? ` --solo=${SOLO}` : ''}\` en ${minutos} min: ` +
  `${resultados.length} proyectos, ${resultados.reduce((a, r) => a + (r.tiempos?.length ?? 0), 0)} fotogramas, ` +
  `${todos.length} hallazgos (${nAltos} de gravedad alta) en ${lista.length} grupos.\n\n` +
  `Detectores y umbrales: \`scripts/qa/detectores.mjs\`. Cómo leerlo y cómo reproducir: \`docs/qa/README.md\`.\n\n` +
  `## Hallazgos priorizados\n\n| # | Gravedad | Tipo | Hallazgo (ejemplo) | Casos | Cómo reproducirlo | Archivo sospechoso |\n|---|---|---|---|---|---|---|\n`;
lista.forEach((g, i) => {
  const e = g.ejemplos[0];
  const casosTxt = [...g.casos].slice(0, 4).join(', ') + (g.casos.size > 4 ? ` y ${g.casos.size - 4} más` : '');
  md += `| ${i + 1} | ${g.gravedad} | ${g.codigo} | ${esc(e.detalle)}${e.t != null ? ` (t = ${e.t} s)` : ''} | ${g.casos.size}: ${esc(casosTxt)} | ` +
    `\`node scripts/qa/cazar.mjs --solo=${e.caso}\` · ${esc(e.reproducir)} | ${esc(g.sospechoso)} |\n`;
});
md += `\n## Proyectos\n\n| Proyecto | Formato | Idioma | Estilo | s | Hallazgos | Hoja |\n|---|---|---|---|---|---|---|\n`;
for (const r of resultados) {
  const cod = [...new Set(r.hallazgos.map((h) => h.codigo))].join(' ');
  md += `| ${esc(r.descripcion)} | ${r.formato ?? ''} | ${r.idioma ?? ''} | ${r.estilo ?? ''} | ${r.segundos ?? ''} | ${r.hallazgos.length ? `${r.hallazgos.length} (${cod})` : 'ninguno'} | ` +
    `${r.hoja ? `[hoja](${relative(DIR_INFORME, join(RAIZ, r.hoja))})` : '—'} |\n`;
}
const base = join(DIR_INFORME, `${FECHA}-cazador${GLOBAL ? '-global' : ''}${RAPIDA ? '-rapida' : ''}${SOLO ? '-parcial' : ''}`);
writeFileSync(`${base}.md`, md);
writeFileSync(`${base}.json`, JSON.stringify({fecha: FECHA, rapida: RAPIDA, minutos: +minutos, resultados}, null, 1));
console.log(`\n${todos.length} hallazgos (${nAltos} altos) en ${lista.length} grupos · ${minutos} min · informe: ${relative(RAIZ, base)}.md`);
for (const g of lista.slice(0, 15)) console.log(`  [${g.gravedad}] ${g.codigo} ×${g.casos.size}: ${g.ejemplos[0].detalle}`);
fin(nAltos ? 1 : 0);
