// Capa histórica (src/capa-historica.ts, docs/epocas/CAPA-HISTORICA.md) con clics reales y fotogramas del motor real.
// Falla si: en globo no hay rellenos de color de los estados; el cambio de año por plano (1914 → 1920 → 1945) no ocurre;
// los nombres del mapa político se pisan, se salen de su estado o se cortan; el panel presenta un año sin instantánea
// sin decir cuál se muestra (1750 → 1783); el Paleolítico no pinta tierra emergida y hielo; falta el panel en inglés.
// Uso: node scripts/prueba-capa-historica.mjs [puerto] [hoja.jpg] [--video]   (necesita `npm run build`: sirve dist/)
// Capturas en .tmp/capa-historica/.
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const PUERTO = Number(process.argv[2] ?? 5893);
const HOJA = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
const VIDEO = process.argv.includes('--video');
// --completo: todas las capturas (1750, 1800, 1815, 1945 y Paleolítico, globo y plano, ES y EN) para la hoja; sin él (la
// puerta), lo justo para que cada comprobación falle si se rompe, en ≤ 5 min.
const COMPLETO = process.argv.includes('--completo');
// --sin-editor: solo el render (para rehacer la hoja con las capturas del editor ya hechas en .tmp/capa-historica).
const SIN_EDITOR = process.argv.includes('--sin-editor');
const DIR = '.tmp/capa-historica';
mkdirSync(DIR, {recursive: true});
// PRUEBA_DIST: otra carpeta compilada (p. ej. la de main, para ver que la prueba falla sin la capa).
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1', ...(process.env.PRUEBA_DIST ? ['--outDir', process.env.PRUEBA_DIST] : [])], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const fallos = [];
const capturas = [];
const inicio = Date.now();
const paso = (m) => console.log(`[${((Date.now() - inicio) / 1000).toFixed(0)} s] ${m}`);
let nav;
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  // Con --strictPort, si el puerto ya lo tenía otro servidor (una copia anterior), el nuestro muere y la prueba hablaría
  // con el otro (docs/APRENDIZAJES.md): se exige que el propio siga vivo.
  if (servidor.exitCode !== null) throw new Error(`el puerto ${PUERTO} está ocupado por otro servidor`);
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});

  // Colores de estado distintos (tono saturado en ≥ 0,3 % del cuadro; el azul del mar no cuenta).
  const coloresDistintos = async (png) => {
    const hp = await nav.newPage();
    const n = await hp.evaluate(async (b64) => {
      const i = new Image();
      await new Promise((ok) => { i.onload = ok; i.src = `data:image/png;base64,${b64}`; });
      const c = document.createElement('canvas');
      c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const cubos = new Map();
      let total = 0;
      for (let k = 0; k < d.length; k += 16) {
        const r = d[k] / 255, gg = d[k + 1] / 255, b = d[k + 2] / 255;
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        total++;
        if (mx - mn < 0.12 || mx < 0.35) continue;
        let hh = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4;
        hh = Math.round(((hh * 60 + 360) % 360) / 20);
        if (hh >= 9 && hh <= 11) continue;
        cubos.set(hh, (cubos.get(hh) ?? 0) + 1);
      }
      return [...cubos.values()].filter((v) => v > total * 0.003).length;
    }, png.toString('base64'));
    await hp.close();
    return n;
  };
  const solapes = (cajas, W, H, etq) => {
    for (const c of cajas) if (!c.dentro) fallos.push(`${etq}: «${c.nombre}» se sale de su estado`);
    for (const c of cajas) if (c.caja[0] < 0 || c.caja[1] < 0 || c.caja[2] > W || c.caja[3] > H) fallos.push(`${etq}: «${c.nombre}» cortado por el borde`);
    for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
      const [x, y] = [cajas[i].caja, cajas[j].caja];
      if (x[0] < y[2] + 3 && x[2] + 3 > y[0] && x[1] < y[3] + 3 && x[3] + 3 > y[1]) fallos.push(`${etq}: «${cajas[i].nombre}» y «${cajas[j].nombre}» se pisan`);
    }
  };

  // ── Editor: panel con clics reales ─────────────────────────────────────────────────────────────────────────────────
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  const pulsar = async (sel) => {
    await pag.$eval(sel, (b) => b.scrollIntoView({block: 'center'}));
    try { await pag.click(sel, {timeout: 4000}); } catch { await pag.click(sel, {force: true, timeout: 60000}); }
  };
  const abrir = async (idioma) => {
    await pag.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); } catch {} }, idioma);
    await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
    await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
    if (!(await pag.$('#capa-historica'))) throw new Error('no hay panel «Capa histórica» en el editor');
    if ((await pag.evaluate(() => document.body.dataset.vista)) !== 'editor') await pulsar('[data-vista=editor]');
  };
  const proyecto = () => pag.evaluate(() => window.eeProyecto());
  const lienzo = async () => {
    const caja = await pag.evaluate(() => { const r = window.eeMapa().getCanvas().getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; });
    return pag.screenshot({clip: caja, type: 'png', timeout: 120000});
  };
  // Cámara sobre Europa (la del proyecto vacío es el mundo entero) y espera a que se vaya el velo y pinte.
  const esperarEditor = async (centro = [15, 48], zoom = 2.6) => {
    // Condición, no tiempo: sin velo, estilo cargado, teselas cargadas y las fronteras del año en la fuente; dos veces
    // seguidas con 1 s entre medias (un cambio de globo recarga el estilo y el primer «listo» puede ser el del anterior).
    const listo = () => pag.waitForFunction(() => {
      const m = window.eeMapa?.();
      const velo = document.getElementById('cargando')?.classList.contains('fuera') ?? true;
      const p = window.eeProyecto?.();
      const epoca = p?.epoca == null || Boolean(m?.getSource('mm-epoca-0') && m.querySourceFeatures('mm-epoca-0').length);
      return velo && m?.isStyleLoaded() && m.areTilesLoaded() && epoca;
    }, null, {timeout: 240000, polling: 500});
    await listo();
    await pag.evaluate(([c, z]) => { window.eeMapa().jumpTo({center: c, zoom: z, bearing: 0, pitch: 0}); }, [centro, zoom]);
    await pag.waitForTimeout(1000);
    await listo();
    await pag.evaluate(() => Promise.race([window.eeEditor?.quieto?.(), new Promise((ok) => setTimeout(ok, 20000))])).catch(() => {});
    await pag.evaluate(() => document.querySelector('#sec-capa-historica')?.scrollIntoView({block: 'start'}));
    await pag.waitForTimeout(400);
  };
  // Globo/plano: la casilla de «Ajustes del estilo».
  const globo = async (si) => {
    await pag.evaluate((si) => {
      const det = document.querySelector('#opciones')?.closest('details');
      if (det) det.open = true;
      const l = [...document.querySelectorAll('#opciones label')].find((x) => /Globo 3D|3D globe/.test(x.textContent));
      const i = l?.querySelector('input');
      if (i && i.checked !== si) i.click();
    }, si);
    await pag.waitForTimeout(1500);
  };

  await abrir('es');
  if (!SIN_EDITOR) {
  paso('editor (ES)');
  await pag.$eval('#capa-activa', (i) => i.click());
  await pag.waitForSelector('#capa-periodo', {state: 'attached', timeout: 10000});
  if (!(await proyecto()).opciones?.capaHistorica) fallos.push('el panel no activa la capa histórica');
  // 1750: no hay instantánea; el panel dice cuál se muestra.
  await pag.fill('#capa-anio', '1750');
  await pag.press('#capa-anio', 'Enter');
  await pag.waitForTimeout(300);
  const aviso1750 = `${await pag.textContent('#capa-aviso')} ${await pag.textContent('#aviso')}`;
  if (!/1783/.test(aviso1750) || !/más cercana/.test(aviso1750)) fallos.push(`1750: el panel no dice que se muestra 1783 («${aviso1750.trim()}»)`);
  if ((await proyecto()).epoca !== 1783) fallos.push(`1750: la pieza quedó con ${(await proyecto()).epoca}, no con la instantánea 1783`);
  const editorCasos = COMPLETO ? [[1750, '1750'], [1800, '1800'], [1815, '1815'], [1945, '1945'], ['lgm', 'paleolitico']]
    : [[1815, '1815']];
  for (const [anio, nombre] of editorCasos) {
    await pag.selectOption('#capa-periodo', String(anio));
    await pag.waitForTimeout(300);
    for (const g of COMPLETO ? [false, true] : [true]) {
      await globo(g);
      await esperarEditor(anio === 'lgm' ? [20, 55] : [15, 48], g ? 2.2 : 3);
      if (anio === 'lgm') {
        await pag.waitForFunction(() => window.eeCapaHistorica?.().paleo === true, null, {timeout: 30000}).catch(() => {});
        if (!(await pag.evaluate(() => window.eeCapaHistorica?.().paleo))) fallos.push(`Paleolítico (${g ? 'globo' : 'plano'}): no se pintan la tierra emergida y el hielo`);
      } else {
        const n = await coloresDistintos(await lienzo());
        if (n < 6) fallos.push(`editor ${nombre} ${g ? 'globo' : 'plano'}: sin rellenos de color de los estados (${n} colores)`);
      }
      const ruta = `${DIR}/editor-${nombre}-${g ? 'globo' : 'plano'}-es.jpg`;
      await pag.screenshot({path: ruta, type: 'jpeg', quality: 78, timeout: 120000});
      capturas.push([ruta, `Editor · ${nombre} · ${g ? 'globo' : 'plano'} · ES`]);
    }
  }
  }
  const base = await proyecto();
  base.fuente = '';

  if (!SIN_EDITOR) {
  // Editor en inglés: panel en inglés y la época 1815 en globo.
  paso('editor (EN)');
  await abrir('en');
  if (!(await pag.$('#capa-activa'))) fallos.push('EN: falta el panel');
  const txt = await pag.textContent('#capa-historica');
  if (!/historical layer/i.test(txt ?? '')) fallos.push(`EN: el panel no está en inglés («${(txt ?? '').slice(0, 80)}»)`);
  if (!(await proyecto()).opciones?.capaHistorica) await pag.$eval('#capa-activa', (i) => i.click());
  await pag.waitForSelector('#capa-periodo', {state: 'attached', timeout: 10000});
  for (const anio of COMPLETO ? [1815, 1945] : []) {
    await pag.selectOption('#capa-periodo', String(anio));
    await globo(true);
    await esperarEditor([15, 48], 2.2);
    const ruta = `${DIR}/editor-${anio}-globo-en.jpg`;
    await pag.screenshot({path: ruta, type: 'jpeg', quality: 78, timeout: 120000});
    capturas.push([ruta, `Editor · ${anio} · globe · EN`]);
  }
  }
  else {
    const {readdirSync} = await import('node:fs');
    for (const n of readdirSync(DIR).filter((x) => x.startsWith('editor-')).sort()) capturas.push([`${DIR}/${n}`, `Editor · ${n.slice(7, -4).replace(/-/g, ' · ')}`]);
  }
  await pag.close();

  // ── Render: motor real (render.html) ───────────────────────────────────────────────────────────────────────────────
  paso('render');
  // Página de render nueva cada pocos fotogramas y, si el proceso muere (memoria con SwiftShader y otras pruebas en la
  // máquina: «Target crashed»), se abre otra y se repite el fotograma una vez.
  let rp = null;
  let usos = 0;
  const abrirRender = async () => {
    await rp?.close().catch(() => {});
    rp = await nav.newPage({viewport: {width: 1280, height: 800}});
    await rp.addInitScript(() => { window.eePruebaEpocas = true; });
    await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
    await rp.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 180000});
    usos = 0;
  };
  const enRender = async (fn) => {
    if (!rp || usos >= 4) await abrirRender();
    usos++;
    try { return await fn(); } catch (e) {
      if (!/crashed|closed|destroyed/i.test(String(e))) throw e;
      console.log('  (render caído: se repite)');
      await abrirRender();
      return await fn();
    }
  };
  const cam = (centro, zoom, rumbo = 0, inclinacion = 0) => ({id: 'k0', t: 0, centro, zoom, rumbo, inclinacion, curva: 'suave', vuelo: false});
  const hacer = (extra) => {
    const p = structuredClone(base);
    Object.assign(p, {elementos: [], epoca: 1815, duracion: 12}, extra);
    p.opciones = {...p.opciones, ...(extra.opciones ?? {})};
    return p;
  };
  const foto = async (p, t, ruta) => {
    const url = await enRender(() => rp.evaluate(([p, t]) => window.eeFoto(p, p.alto > p.ancho ? 405 : 960, t), [p, t]));
    writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));
    return Buffer.from(url.split(',')[1], 'base64');
  };
  const capa = {estilo: 'politico', opacidad: 0.6, nombres: true, ocupados: true};
  const casos = [];
  for (const [anio, centro, zoom] of [[1815, [20, 40], 1.6], [1945, [20, 50], 2.3]]) {
    for (const g of [true, false]) for (const idioma of ['es', 'en']) {
      if (!g && idioma === 'en') continue;
      casos.push([`${anio}-${g ? 'globo' : 'plano'}-${idioma}`, hacer({epoca: anio, camara: [cam(centro, g ? zoom : zoom + 1, 0, g ? 20 : 0)],
        opciones: {globo: g, idioma, politicaEpoca: true, capaHistorica: capa}}), g]);
    }
  }
  casos.push(['1800-globo-es', hacer({epoca: 1800, camara: [cam([15, 45], 2.2)], opciones: {globo: true, politicaEpoca: true, capaHistorica: capa}}), true]);
  casos.push(['1783-plano-superpuesta', hacer({epoca: 1783, camara: [cam([10, 48], 3.4)], opciones: {globo: false, politicaEpoca: true, capaHistorica: {...capa, estilo: 'superpuesta', opacidad: 0.5}}}), false]);
  casos.push(['1945-reel-globo', hacer({ancho: 1080, alto: 1920, epoca: 1945, camara: [cam([20, 50], 2.4)], opciones: {globo: true, politicaEpoca: true, capaHistorica: capa}}), true]);
  // Combinada con lo que ya había: país resaltado, ruta con flecha y ficha (todo encima de la época).
  casos.push(['1945-combinada', hacer({epoca: 1945, camara: [cam([18, 50], 3.6)], opciones: {globo: false, politicaEpoca: true, capaHistorica: capa},
    elementos: [{id: 'p1', tipo: 'pais', nombre: 'Alemania', iso: 'DEU', color: '#C8553D', opacidad: 0.6, borde: true, pulso: false, desde: 0, hasta: null, fundido: 0.5},
      {id: 'r1', tipo: 'ruta', nombre: 'Ruta', puntos: [[2.35, 48.85], [13.4, 52.5], [37.6, 55.75]], color: '#1F4E79', grosor: 4, discontinua: false, flecha: true, forma: 'recta', trazo: 0, desde: 0, hasta: null, fundido: 0.5},
      {id: 'f1', tipo: 'pin', nombre: 'Berlín', en: [13.4, 52.5], texto: 'Berlín', color: '#C8553D', estilo: 'ficha', etiqueta: 'ninguna', icono: 'tanque', forma: 'unidad', rumbo: 90, tamano: 1, desde: 0, hasta: null, fundido: 0.2}]}), false]);
  for (const g of [true, false]) {
    casos.push([`paleolitico-${g ? 'globo' : 'plano'}`, hacer({epoca: null, camara: [cam(g ? [118, 8] : [10, 54], g ? 2.3 : 3.6)],
      opciones: {globo: g, capaHistorica: {...capa, periodo: 'lgm'}}}), g, 'lgm']);
  }
  casos.push(['paleolitico-beringia-globo', hacer({epoca: null, camara: [cam([-170, 62], 2.6)], opciones: {globo: true, capaHistorica: {...capa, periodo: 'lgm'}}}), true, 'lgm']);
  const elegidos = COMPLETO ? casos : casos.filter(([n]) => ['1815-globo-es', 'paleolitico-globo'].includes(n));
  for (const [nombre, p, g, lgm] of elegidos) {
    paso(`render ${nombre}`);
    const ruta = `${DIR}/render-${nombre}.png`;
    let png = await foto(p, 1, ruta);
    // Con la puerta en dos carriles, SwiftShader a veces devuelve un cuadro entero en blanco (el mapa aún sin pintar):
    // se repite una vez y se avisa; un segundo cuadro vacío sí es fallo.
    if ((await coloresDistintos(png)) < 2) {
      console.log(`  (render ${nombre}: cuadro vacío, se repite una vez)`);
      png = await foto(p, 1, ruta);
    }
    capturas.push([ruta, `Render · ${nombre}`]);
    if (lgm) {
      if (!(await rp.evaluate(() => window.eeCapaHistorica?.().paleo))) fallos.push(`render ${nombre}: sin tierra emergida ni hielo`);
      continue;
    }
    const n = await coloresDistintos(png);
    if (g && n < 6) fallos.push(`render ${nombre}: en globo no hay rellenos de color de los estados (${n} colores)`);
    const cajas = await rp.evaluate(() => window.eeNombresPoliticos?.() ?? []);
    const minimo = g ? 6 : 4;
    if (cajas.length < minimo) fallos.push(`render ${nombre}: solo ${cajas.length} nombres de estado (${cajas.map((c) => c.nombre).join(', ')})`);
    const W = p.alto > p.ancho ? 405 : 960;
    solapes(cajas, W, Math.round((W * p.alto) / p.ancho), `render ${nombre}`);
  }

  // Cambio de año por plano: 1914 (0 s) → 1920 (4 s) → 1945 (8 s), con fundido de 1 s.
  paso('cambio de año por plano');
  const cambio = hacer({epoca: 1914, duracion: 12, camara: [cam([20, 50], 3.3)], opciones: {globo: false, politicaEpoca: true, capaHistorica: capa},
    elementos: [{id: 'e1', tipo: 'epoca', nombre: '1920', anio: 1920, desde: 4, hasta: 8, fundido: 1},
      {id: 'e2', tipo: 'epoca', nombre: '1945', anio: 1945, desde: 8, hasta: null, fundido: 1}]});
  const esperado = [[2, 1914], [6, 1920], [11, 1945]];
  // Un solo mapa para los tres fotogramas (eeFotos); por fotograma, el año que manda y los nombres colocados.
  const medir = () => rp.evaluate(() => { window.eeTextosReel = () => ({capa: window.eeCapaHistorica?.(), nombres: window.eeNombresPoliticos?.() ?? []}); });
  const fotos = await enRender(async () => { await medir(); return rp.evaluate(([p, ts]) => window.eeFotos(p, 960, ts, true), [cambio, esperado.map(([t]) => t)]); });
  for (const [i, [t, anio]] of esperado.entries()) {
    const f = fotos[i];
    const ruta = `${DIR}/cambio-t${t}.jpg`;
    writeFileSync(ruta, Buffer.from(f.url.split(',')[1], 'base64'));
    capturas.push([ruta, `Cambio de año · ${t} s → ${anio}`]);
    const visto = f.cajas?.capa?.anio;
    if (visto !== anio) fallos.push(`cambio de año: en ${t} s manda ${visto}, no ${anio}`);
    const nombres = (f.cajas?.nombres ?? []).map((x) => x.nombre.toLowerCase());
    // Lo que distingue cada año: Austria-Hungría (1914), Polonia sin Austria-Hungría (1920), URSS (1945).
    const marca = {1914: 'austria-hungría', 1920: 'polonia', 1945: 'urss'}[anio];
    const otros = {1914: 'urss', 1920: 'austria-hungría', 1945: 'austria-hungría'}[anio];
    if (!nombres.includes(marca)) fallos.push(`cambio de año: en ${t} s no se ve ${marca.toUpperCase()} (año ${anio}; nombres: ${nombres.join(', ')})`);
    if (nombres.includes(otros)) fallos.push(`cambio de año: en ${t} s sigue ${otros.toUpperCase()} (debería ser ${anio})`);
    solapes(f.cajas?.nombres ?? [], 960, 540, `cambio ${t} s`);
  }
  // Vídeo corto 1914 → 1945 (fotogramas del motor real y ffmpeg).
  if (VIDEO) {
    paso('vídeo corto');
    mkdirSync(`${DIR}/video`, {recursive: true});
    const tiempos = Array.from({length: 48}, (_, i) => +(i * 0.25).toFixed(2));
    const fs = await enRender(async () => { await abrirRender(); return rp.evaluate(([p, ts]) => window.eeFotos(p, 960, ts, true), [cambio, tiempos]); });
    fs.forEach((f, i) => writeFileSync(`${DIR}/video/f${String(i).padStart(3, '0')}.jpg`, Buffer.from(f.url.split(',')[1], 'base64')));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '4', '-i', `${DIR}/video/f%03d.jpg`, '-vf', 'scale=960:-2,fps=24',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', `${DIR}/capa-historica-1914-1945.mp4`]);
    if (r.status !== 0) fallos.push(`ffmpeg: ${r.stderr}`);
  }
  await rp?.close().catch(() => {});

  if (HOJA) {
    paso('hoja');
    const imgs = capturas.map(([r, t]) => [`data:image/${r.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(r).toString('base64')}`, t]);
    const hp = await nav.newPage({viewport: {width: 1200, height: 800}});
    const url = await hp.evaluate(async (imgs) => {
      const cargadas = await Promise.all(imgs.map(([src, t]) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i, t]); i.src = src; })));
      const col = 4, aw = 480, ah = 300, pie = 26;
      const c = document.createElement('canvas');
      c.width = col * aw;
      c.height = Math.ceil(cargadas.length / col) * (ah + pie);
      const g = c.getContext('2d');
      g.fillStyle = '#1b1c1f';
      g.fillRect(0, 0, c.width, c.height);
      cargadas.forEach(([i, t], k) => {
        const x = (k % col) * aw, y = Math.floor(k / col) * (ah + pie);
        const s = Math.min(aw / i.naturalWidth, ah / i.naturalHeight);
        const w = i.naturalWidth * s, h = i.naturalHeight * s;
        g.drawImage(i, x + (aw - w) / 2, y + (ah - h) / 2, w, h);
        g.fillStyle = '#eee';
        g.font = '15px sans-serif';
        g.fillText(t, x + 8, y + ah + 18);
      });
      return c.toDataURL('image/jpeg', 0.8);
    }, imgs);
    writeFileSync(HOJA, Buffer.from(url.split(',')[1], 'base64'));
    await hp.close();
  }
  await nav.close();
  paso(fallos.length ? `${fallos.length} FALLOS` : 'TODO BIEN');
  for (const f of fallos) console.log(' ✗', f);
  fin(fallos.length ? 1 : 0);
} catch (e) {
  console.error(e);
  await nav?.close().catch(() => {});
  fin(1);
}
