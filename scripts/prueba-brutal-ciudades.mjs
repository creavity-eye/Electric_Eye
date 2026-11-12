#!/usr/bin/env node
// Ciudades 3D «brutales» (11-11): Bogotá, Nueva York, Dubái y Kiev en 3D de día y de noche con el motor del vídeo
// (render.html). Comprueba que las fachadas no son cajas lisas (textura medida: desviación local del brillo en la zona
// de edificios), que de día hay sombras proyectadas (zonas oscuras coherentes) y que de noche hay ventanas encendidas
// (píxeles cálidos brillantes sobre fondo oscuro). Con --capturas deja láminas en docs/img/brutal/ciudades-<id>[-<sufijo>].jpg.
// Umbrales medidos (11-11, SwiftShader 960×540): día textura 14–22, oscuro 5–7 %; noche cálidos 2,4–8,9 ‰, brillo 30–43.
// Uso: node scripts/prueba-brutal-ciudades.mjs [puerto] [--capturas] [--sufijo=antes] [--solo=bogota,kiev]
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 9041);
const capt = args.includes('--capturas');
const sufijo = args.find((a) => a.startsWith('--sufijo='))?.split('=')[1] ?? '';
const solo = args.find((a) => a.startsWith('--solo='))?.split('=')[1].split(',');
// Por defecto solo Bogotá (la puerta debe tardar < 3 min en 4 CPU); --todas para las cuatro (láminas: mejor en el PC con GPU).
const CIUDADES = (args.includes('--todas') || solo ? ['bogota', 'nueva-york', 'dubai', 'kiev'] : ['bogota']).filter((id) => !solo || solo.includes(id));
const cat = JSON.parse(readFileSync(join(RAIZ, 'public/data/ciudades.json'), 'utf8')).ciudades;
const fallos = [];
const ver = (ok, txt) => { console.log(`${ok ? '✓' : '✗'} ${txt}`); if (!ok) fallos.push(txt); };
const LIMITE_DOMINANTE = 0.25;
// Ciudades cuyo encuadre centra un monumento 3D (Empire State, Torre Colpatria).
const CON_HITO = ['nueva-york', 'bogota'];
const PUNTOS_MIN = 10000, LEJANA_MIN = 6, MAX_ROTULOS = 8;
const [ANCHO, ALTO] = capt ? [960, 540] : [640, 360];

// Métricas en el navegador sobre la imagen: textura (desviación local 4×4 del brillo, media), fracción oscura
// (sombras) y fracción de píxeles cálidos brillantes (ventanas encendidas).
const medir = async (pag, url) => pag.evaluate(async (url) => {
  const im = new Image(); im.src = url; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  let tex = 0, n = 0, osc = 0, calidos = 0, media = 0;
  for (let y = Math.floor(H * 0.3); y < H - 4; y += 4) for (let xx = 0; xx < W - 4; xx += 4) {
    let s = 0, s2 = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = L[(y + j) * W + xx + i]; s += v; s2 += v * v; }
    const m = s / 16; tex += Math.sqrt(Math.max(0, s2 / 16 - m * m)); n++;
  }
  for (let i = 0; i < W * H; i++) {
    media += L[i];
    if (L[i] < 60) osc++;
    if (L[i] > 150 && d[i * 4] > d[i * 4 + 2] + 40) calidos++;
  }
  // Textura lejana: la misma desviación local en la franja alta (20–45 % del alto), donde están las torres del fondo.
  let texL = 0, nL = 0;
  for (let y = Math.floor(H * 0.2); y < H * 0.45; y += 4) for (let xx = 0; xx < W - 4; xx += 4) {
    let s = 0, s2 = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = L[(y + j) * W + xx + i]; s += v; s2 += v * v; }
    const m = s / 16; if (m < 40 || m > 230) continue; // ni cielo quemado ni negro
    texL += Math.sqrt(Math.max(0, s2 / 16 - m * m)); nL++;
  }
  // Quemado: píxeles casi blancos (el Empire State salía como una columna blanca de día y de noche).
  let quemado = 0;
  for (let i = 0; i < W * H; i++) if (L[i] > 242) quemado++;
  // Puntos de luz (noche): componentes conexas de píxeles encendidos (mucho más claros que su entorno de 9×9) de 1 a
  // 24 px, por megapíxel, y fracción de la luz en manchas grandes de relleno casi rectangular (bloques de ventanas).
  const enc = new Uint8Array(W * H);
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) I[(y + 1) * (W + 1) + xx + 1] = L[y * W + xx] + I[y * (W + 1) + xx + 1] + I[(y + 1) * (W + 1) + xx] - I[y * (W + 1) + xx];
  const r = 4;
  for (let y = r; y < H - r - 1; y++) for (let xx = r; xx < W - r - 1; xx++) {
    const sum = I[(y + r + 1) * (W + 1) + xx + r + 1] - I[(y - r) * (W + 1) + xx + r + 1] - I[(y + r + 1) * (W + 1) + xx - r] + I[(y - r) * (W + 1) + xx - r];
    const loc = sum / ((2 * r + 1) ** 2), v = L[y * W + xx];
    if (v > 70 && v > loc * 1.35 + 12) enc[y * W + xx] = 1;
  }
  let puntos = 0, luzTotal = 0, luzBloques = 0;
  const pila = [];
  for (let i0 = 0; i0 < W * H; i0++) {
    if (enc[i0] !== 1) continue;
    let n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    enc[i0] = 2; pila.push(i0);
    while (pila.length) {
      const i = pila.pop(), x = i % W, y = (i - x) / W; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && enc[j] === 1) { enc[j] = 2; pila.push(j); }
    }
    luzTotal += n;
    if (n <= 24) puntos++;
    else if (n >= 30 && n / ((x1 - x0 + 1) * (y1 - y0 + 1)) > 0.6) luzBloques += n;
  }
  return {textura: tex / n, oscuro: osc / (W * H), calidos: calidos / (W * H), media: media / (W * H), texturaLejana: nL ? texL / nL : 0,
    quemado: quemado / (W * H), puntos: puntos / (W * H) * 1e6, bloques: luzTotal ? luzBloques / luzTotal : 0};
}, url);

let vite = null, nav = null;
try {
  const {createServer} = await import('vite');
  vite = await createServer({root: RAIZ, configFile: join(RAIZ, 'vite.config.ts'), logLevel: 'error', optimizeDeps: {esbuildOptions: {target: 'es2022'}},
    server: {host: '127.0.0.1', port: PUERTO, strictPort: true, hmr: false, watch: null}});
  await vite.listen();
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  if (args.includes('--referentes')) {
    // Las mismas métricas sobre las fotos reales (regla 10: umbrales medidos en el referente, no a ojo).
    const pr = await nav.newPage();
    for (const a of ['bogota', 'nueva-york', 'dubai', 'kiev']) for (const m of ['dia', 'noche']) {
      const f = join(RAIZ, 'docs/img/brutal/referentes', `${a}-${m}.jpg`);
      if (!existsSync(f)) continue;
      const r = await medir(pr, 'data:image/jpeg;base64,' + readFileSync(f).toString('base64'));
      console.log(`· referente ${a} ${m}: ${JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(4)])))}`);
    }
    await pr.close();
    process.exit(0);
  }
  if (capt) mkdirSync(join(RAIZ, 'docs/img/brutal'), {recursive: true});
  // Una sola página para todos los fotogramas (12-11): con una página por fotograma cada uno pagaba otra vez la carga de
  // render.html y la transformación de Vite (~120 s por fotograma en 4 CPU); con la página caliente, la puerta < 3 min.
  const pagina = await nav.newPage({viewport: {width: 1100, height: 700}});
  await pagina.routeWebSocket(/.*/, () => {});
  const tCarga = Date.now();
  await pagina.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load', timeout: 240000});
  await pagina.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 240000});
  console.log(`· render.html cargado (${((Date.now() - tCarga) / 1000).toFixed(0)} s)`);
  if (!solo || solo.includes('sevilla')) {
    // Sevilla en Hiperreal a z15 (queja 12-11: barrios de un solo color en la foto): tonos de tejado distintos medidos
    // como la fracción del centro del cuadro que ocupa el color cuantizado (8 niveles por canal) más frecuente.
    const p = {version: 1, id: 'bc-sevilla', nombre: 'Sevilla', ancho: ANCHO, alto: ALTO, fps: 30, duracion: 3, estilo: 'hiperreal', esquema: 2,
      opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: true, idioma: 'es', idiomaElegido: true, ciudad: true},
      fuente: '© OpenStreetMap contributors', elementos: [],
      camara: [{id: 'a', t: 0, centro: [-5.9845, 37.392], zoom: 15, rumbo: 0, inclinacion: 45, curva: 'suave', vuelo: false}]};
    const pag = pagina;
    try {
      const url = await pag.evaluate(async (p) => (await window.eeFotos(p, p.ancho, [0.4], true))[0].url, p);
      const tonos = await pag.evaluate(async (url) => {
        const im = new Image(); im.src = url; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const x = c.getContext('2d'); x.drawImage(im, 0, 0);
        const d = x.getImageData(c.width * 0.2, c.height * 0.3, c.width * 0.6, c.height * 0.6).data;
        const h = new Map(); const n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5); h.set(k, (h.get(k) ?? 0) + 1); }
        return Math.max(...h.values()) / n;
      }, url);
      console.log(`· sevilla hiperreal z15: color dominante ${(tonos * 100).toFixed(1)} % del centro`);
      ver(tonos < LIMITE_DOMINANTE, `sevilla hiperreal z15: ningún tono de tejado domina el barrio (${(tonos * 100).toFixed(1)} % < ${LIMITE_DOMINANTE * 100} %)`);
      if (capt) writeFileSync(join(RAIZ, 'docs/img/brutal', `ciudades-sevilla-foto${sufijo ? '-' + sufijo : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    } catch (err) {
      ver(false, `sevilla hiperreal: ${err.message.split('\n')[0]}`);
    }
  }
  for (const id of CIUDADES) {
    const c = cat.find((x) => x.id === id);
    if (!c?.encuadre3d) { ver(false, `${id}: sin encuadre 3D en el catálogo`); continue; }
    const imgs = [];
    for (const noche of args.includes('--noche') ? [true] : args.includes('--dia') ? [false] : [false, true]) {
      const e = c.encuadre3d;
      const p = {version: 1, id: `bc-${id}`, nombre: c.nombre, ancho: ANCHO, alto: ALTO, fps: 30, duracion: 3, estilo: 'atlas', esquema: 2,
        opciones: {relieve: true, globo: false, modelos3d: true, ciudades: true, mares: true, etiquetasPaises: true, idioma: 'es', idiomaElegido: true,
          ciudad: true, ciudad3d: true, ciudadAspecto: c.aspecto, ciudadNoche: noche,
          // Media tarde (16:30 solar): sol de costado y sombras largas por las calles, como en las fotos aéreas de día.
          ciudadHora: noche ? undefined : 16.5},
        fuente: '© OpenStreetMap contributors', elementos: [],
        camara: [{id: 'a', t: 0, centro: e.centro, zoom: Math.max(e.zoom, 15.6), rumbo: e.rumbo, inclinacion: Math.max(e.inclinacion, 58), curva: 'suave', vuelo: false}]};
      const pag = pagina;
      const t0 = Date.now();
      try {
        await pag.evaluate(() => {
          window.eeOjoHitos = null;
          // Rótulos del plano de ciudad pintados en el fotograma: texto que muestra cada uno según su text-field (si el
          // primer campo es name:es, el nombre traducido cuando lo hay) y si ese texto es una traducción.
          window.eeMapaFotograma = (m) => {
            const vistos = m.queryRenderedFeatures().filter((f) => f.layer.type === 'symbol' && /^plano-(rotulo|poi)/.test(f.layer.id));
            window.eeRotulosCiudad = vistos.map((f) => {
              const campo = JSON.stringify(m.getLayoutProperty(f.layer.id, 'text-field') ?? '');
              const local = f.properties['name:latin'] ?? f.properties.name_en ?? f.properties.name ?? '';
              const es = f.properties['name:es'];
              const usaEs = campo.indexOf('"name:es"') >= 0 && campo.indexOf('"name:es"') < Math.max(0, campo.indexOf('"name:latin"'));
              const texto = usaEs && es ? es : local;
              return {capa: f.layer.id, texto, traducido: Boolean(usaEs && es && es !== local)};
            });
          };
        });
        const url = await pag.evaluate(async (p) => (await window.eeFotos(p, p.ancho, [0.4], true))[0].url, p);
        const m = await medir(pag, url);
        const et = `${id} ${noche ? 'noche' : 'día'}`;
        console.log(`· ${et}: textura ${m.textura.toFixed(2)}, oscuro ${(m.oscuro * 100).toFixed(1)} %, cálidos ${(m.calidos * 1000).toFixed(1)} ‰, media ${m.media.toFixed(0)}, lejana ${m.texturaLejana.toFixed(1)}, puntos ${m.puntos.toFixed(0)}/Mpx, bloques ${(m.bloques * 100).toFixed(1)} %, ojo hitos ${JSON.stringify(await pag.evaluate(() => window.eeOjoHitos ?? null))} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
        if (!noche) ver(m.textura > 8, `${et}: fachadas y calles con textura, no cajas lisas (desviación local ${m.textura.toFixed(2)} > 8)`);
        if (!noche) ver(m.oscuro > 0.02 && m.oscuro < 0.4, `${et}: sombras proyectadas presentes sin tapar la escena`);
        if (noche) ver(m.calidos > 0.0015, `${et}: ventanas y calles encendidas (${(m.calidos * 1000).toFixed(1)} ‰ de píxeles cálidos)`);
        if (noche) ver(m.media < 70, `${et}: es de noche (brillo medio ${m.media.toFixed(0)})`);
        // Ventanas sueltas y numerosas, no bloques (lámina NY 12-11). Fotos de noche de referencia (--referentes):
        // 5200–16200 puntos/Mpx; antes, con el encendido por grupos: NY 6600, Dubái 6100, Kiev 8300; después, 12000–17000.
        if (noche) ver(m.puntos > PUNTOS_MIN, `${et}: puntos de luz sueltos (${m.puntos.toFixed(0)}/Mpx > ${PUNTOS_MIN})`);
        // Torres del fondo con vanos de día (no cajas lisas).
        if (!noche) ver(m.texturaLejana > LEJANA_MIN, `${et}: torres lejanas con ventanas (desviación ${m.texturaLejana.toFixed(1)} > ${LEJANA_MIN})`);
        // Monumentos alumbrados con la cámara real (no un cono blanco quemado): el ojo del sombreador sobre el suelo.
        const ojo = await pag.evaluate(() => window.eeOjoHitos ?? null);
        // Un solo idioma en los rótulos del plano (revisión 12-11: «Calle 28» junto a «West 29th Street») y pocos
        // rótulos en la vista oblicua de ciudad (≤ 8: 3–5 vías principales y los hitos).
        const rot = await pag.evaluate(() => window.eeRotulosCiudad ?? []);
        const unicos = [...new Map(rot.map((r) => [r.texto, r])).values()];
        const trad = unicos.filter((r) => r.traducido), sinTrad = unicos.filter((r) => !r.traducido);
        console.log(`  rótulos (${unicos.length}): ${unicos.map((r) => r.texto + (r.traducido ? '*' : '')).join(' · ')}`);
        ver(!(trad.length && sinTrad.length), `${et}: rótulos del plano en un solo idioma (${trad.length} traducidos, ${sinTrad.length} locales)`);
        ver(unicos.length <= MAX_ROTULOS, `${et}: pocos rótulos sobre la ciudad 3D (${unicos.length} ≤ ${MAX_ROTULOS})`);
        if (CON_HITO.includes(id)) ver(Boolean(ojo && ojo[2] > 0), `${et}: el sombreado del monumento usa la cámara real (ojo ${ojo ? (ojo[2] > 0 ? 'sobre el suelo' : 'a ras del pie') : 'sin fijar'})`);
        imgs.push(url);
        if (capt) writeFileSync(join(RAIZ, '.tmp', `bc-${id}-${noche ? 'noche' : 'dia'}${sufijo ? '-' + sufijo : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      } catch (err) {
        ver(false, `${id} ${noche ? 'noche' : 'día'}: ${err.message.split('\n')[0]}`);
      }
    }
    if (capt && imgs.length === 2) {
      // Lámina (regla 10): referente real (foto de Commons, execution/referentes_ciudades.py) · antes · después; día arriba,
      // noche abajo. «Antes» son las capturas guardadas con --sufijo=antes (.tmp/bc-<id>-<momento>-antes.jpg); sin ellas,
      // dos columnas. Cada imagen se recorta a 16:9; el referente lleva su crédito.
      const refs = JSON.parse(existsSync(join(RAIZ, 'docs/img/brutal/referentes/referentes.json'))
        ? readFileSync(join(RAIZ, 'docs/img/brutal/referentes/referentes.json'), 'utf8') : '{}');
      const datos = (f) => existsSync(f) ? 'data:image/jpeg;base64,' + readFileSync(f).toString('base64') : null;
      const ref = (m) => {
        const u = datos(join(RAIZ, 'docs/img/brutal/referentes', `${id}-${m}.jpg`));
        return u ? {url: u, credito: `${refs[`${id}-${m}`]?.titulo ?? ''} · ${refs[`${id}-${m}`]?.licencia ?? ''}`} : null;
      };
      const antes = sufijo === 'antes' ? [null, null] : ['dia', 'noche'].map((m) => datos(join(RAIZ, '.tmp', `bc-${id}-${m}-antes.jpg`)));
      const pag = await nav.newPage({viewport: {width: 800, height: 600}});
      const url = await pag.evaluate(async ([a, b, ra, rb, aa, ab, t]) => {
        const cols = aa && ab ? 3 : 2;
        const c = document.createElement('canvas'); c.width = 960 * cols; c.height = 1080;
        const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, 1080);
        const poner = async (u, dx, dy) => {
          const im = new Image(); im.src = u; await im.decode();
          const k = Math.max(960 / im.width, 540 / im.height), w = 960 / k, h = 540 / k;
          x.drawImage(im, (im.width - w) / 2, (im.height - h) / 2, w, h, dx, dy, 960, 540);
        };
        const rot = (txt, dx, dy, tam = 22) => { x.font = `bold ${tam}px sans-serif`; const w = x.measureText(txt).width + 20;
          x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(dx, dy, w, tam + 12); x.fillStyle = '#fff'; x.fillText(txt, dx + 10, dy + tam + 3); };
        for (const [r, dy] of [[ra, 0], [rb, 540]]) {
          if (r) { await poner(r.url, 0, dy); rot(r.credito.slice(0, 90), 0, dy + 500, 14); } else rot('sin referente real', 140, dy + 250);
        }
        const xd = (cols - 1) * 960;
        if (cols === 3) { await poner(aa, 960, 0); await poner(ab, 960, 540); rot('antes', 960, 40); }
        await poner(a, xd, 0); await poner(b, xd, 540);
        rot('referente real (Wikimedia Commons)', 0, 0); rot(`${t} · Electric Eye`, xd, 0);
        return c.toDataURL('image/jpeg', 0.86);
      }, [imgs[0], imgs[1], ref('dia'), ref('noche'), antes[0], antes[1], `${c.nombre} · día / noche${sufijo ? ' · ' + sufijo : ''}`]);
      writeFileSync(join(RAIZ, 'docs/img/brutal', `ciudades-${id}${sufijo ? '-' + sufijo : ''}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      await pag.close();
    }
  }
} finally {
  await nav?.close().catch(() => {});
  await vite?.close().catch(() => {});
}
if (fallos.length) { console.log(`\n✗ ${fallos.length} fallo(s)`); process.exit(1); }
console.log('\n✓ Ciudades 3D brutales: textura, sombras y noche en orden');
process.exit(0);
