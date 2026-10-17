// Capturas de la misión de Starship (Chromium sin GPU, SwiftShader) a docs/img/starship-mision-*.jpg.
// Uso: npx vite --port 5871 --strictPort (desde la raíz) y luego:
//   node scripts/starship-mision/capturar.mjs cerca [hoja,…] → las cuatro hojas de primer plano (editor real)
//   node scripts/starship-mision/capturar.mjs banco         → las mismas en el banco sin mapa (a .tmp/)
//   node scripts/starship-mision/capturar.mjs modelo [salida] → detalle de los modelos (docs/img/starship-mision-modelos.jpg)
//   node scripts/starship-mision/capturar.mjs mapa          → la tira a escala de mapa con el editor real (render.html)
//   node scripts/starship-mision/capturar.mjs "?vista=cerca&t=5=.tmp/a.jpg"   → tomas sueltas del banco
//   node scripts/starship-mision/capturar.mjs mapa 3,5      → sólo esos paneles de la tira (a .tmp/)
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5871';
const modo = process.argv[2] ?? 'cerca';
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
mkdirSync('.tmp', {recursive: true});

const banco = async (consulta, archivo) => {
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  pag.on('pageerror', (e) => console.log('error:', e.message));
  pag.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text().slice(0, 300)));
  const t0 = Date.now();
  await pag.goto(`${BASE}/scripts/starship-mision/index.html${consulta}`, {waitUntil: 'commit', timeout: 120000});
  await pag.waitForFunction(() => window.listo === true || window.error, null, {timeout: 900000});
  const err = await pag.evaluate(() => window.error);
  if (err) console.log('FALLO', archivo, err);
  else {
    const datos = await pag.evaluate(() => document.getElementById('salida').toDataURL('image/jpeg', 0.9));
    writeFileSync(archivo, Buffer.from(datos.split(',')[1], 'base64'));
    console.log(archivo, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  await pag.close();
};

// Tira a escala de mapa: el editor real (render.html → eeFoto) con un elemento lanzamiento por defecto en Starbase.
// Cada panel: segundo, centro, zoom, rumbo, inclinación y rótulo. Los planos van de ~120 a ~700 km de ancho, salvo el
// último, que enseña la traza entera.
const STARBASE = [-97.157, 25.997];
// sigue: qué se encuadra (la plataforma, la nave o el propulsor); el centro se calcula con posicionMision y se corre
// hacia delante lo que la altitud levanta al vehículo en pantalla con esa inclinación.
const PANELES = [
  {t: 4.6, sigue: 'pad', z: 9.0, r: -8, i: 55, tit: '1 · Despegue', sub: 'T+5 s · nube de lanzamiento, columna de escape y torre (~130 km)'},
  {t: 9.6, sigue: 'nave', z: 8.6, r: -10, i: 55, tit: '2 · Max-Q', sub: 'T+1:05 · estela que se abre con la altura y el viento (~175 km)'},
  {t: 17.5, sigue: 'nave', z: 7.6, r: -12, i: 40, tit: '3 · Separación en caliente', sub: 'T+2:47 · destello y anillo; MECO y separación en la traza (~350 km)'},
  {t: 24.5, sigue: 'propulsor', z: 7.6, r: -12, i: 45, tit: '4 · Regreso del propulsor', sub: 'T+5:15 · vuelve a la torre (ámbar); la nave sigue (~350 km)'},
  {t: 31.8, sigue: 'pad', z: 9.0, r: -8, i: 55, tit: '5 · Captura', sub: 'T+6:50 · la torre lo atrapa con los palillos (~130 km)'},
  {t: 36.6, sigue: 'nave', z: 6.6, r: -6, i: 30, tit: '6 · Nave a órbita', sub: 'T+10 min · tras el SECO: estela que se pierde en altura (~700 km)'},
  {t: 49, sigue: 'nave', z: 6.6, r: 0, i: 40, tit: '7 · Reingreso', sub: 'T+53 min · franja de plasma sobre el Índico (~700 km)'},
  {t: 59.7, sigue: 'nave', z: 8.8, r: 0, i: 52, tit: '8 · Amerizaje', sub: 'T+1:05:30 · giro, encendido y salpicadura (~150 km)'},
  {t: 62, centro: [-6, 0], z: 1.45, r: 0, i: 0, tit: '9 · Toda la misión', sub: 'Traza en el suelo de Starbase al Índico con sus hitos'},
];

/** Primeros planos con el mismo editor (mapa real): dos paneles por hoja, a ras de suelo en la plataforma. */
const HOJAS = {
  despegue: {titulo: 'Starship · despegue: nube de lanzamiento, columna de escape y torre con palillos (editor, primer plano)', paneles: [
    {t: 1.6, sigue: 'pad', hmira: 2.6, z: 11.3, r: -25, i: 72, tit: '1 · Encendido', sub: 'T−0:01 · 33 Raptor, resplandor en el suelo; la nube sale bajo la mesa'},
    {t: 6.2, sigue: 'pad', hmira: 7.5, z: 10.5, r: -25, i: 70, tit: '2 · Despegue', sub: 'T+0:18 · núcleo blanco, llama y diamantes; la nube rueda con el viento'},
  ]},
  // A 70 km de altura, la cámara de seguimiento del editor (seguir: la toma mira al vehículo a su altitud, src/camara.ts):
  // la separación, el regreso y el reingreso salen del editor real con el mapa debajo, no del banco.
  separacion: {titulo: 'Starship · Max-Q, separación en caliente y regreso del propulsor (editor; 2 y 3 con la cámara de seguimiento)', paneles: [
    {t: 9.3, sigue: 'nave', z: 9.4, r: -20, i: 58, tit: '1 · Max-Q', sub: 'T+1:03 · ~13 km · cono de condensación'},
    {t: 17.25, seguir: 'starship', z: 11.75, r: -30, i: 62, tit: '2 · Separación en caliente', sub: 'T+2:46 · ~67 km · el anillo brilla; destello'},
    {t: 20.4, seguir: 'propulsor', z: 11.6, r: -45, i: 60, tit: '3 · Encendido de vuelta', sub: 'T+3:02 · ~76 km · Super Heavy enciende hacia la costa'},
  ]},
  captura: {titulo: 'Super Heavy · regreso y captura por la torre (editor, primer plano)', paneles: [
    {t: 29.6, sigue: 'pad', hmira: 3.2, z: 11.0, r: -30, i: 72, tit: '1 · Encendido de aterrizaje', sub: 'T+6:38 · cae de cola hacia la torre; los palillos esperan abiertos'},
    {t: 31.9, sigue: 'pad', hmira: 2.8, z: 11.4, r: -30, i: 72, tit: '2 · Captura', sub: 'T+6:50 · los palillos se cierran bajo las aletas de rejilla'},
  ]},
  reingreso: {titulo: 'Starship · reingreso con plasma y amerizaje en el Índico (editor; 1 y 2 con la cámara de seguimiento)', paneles: [
    {t: 48, seguir: 'starship', z: 12.3, r: 40, i: 60, tit: '1 · Reingreso', sub: 'T+52 min · ~70 km · de panza, plasma y estela ionizada'},
    {t: 55.8, seguir: 'starship', z: 12.3, r: 25, i: 58, tit: '2 · Giro y encendido', sub: 'T+1:04:43 · de panza a vertical; enciende 3 Raptor'},
    {t: 60.3, sigue: 'nave', sinLift: true, z: 10.6, r: 10, i: 65, tit: '3 · Amerizaje', sub: 'T+1:05:40 · salpicadura y explosión al volcar'},
  ]},
};

/** Fotografía cada panel con el editor real (render.html → eeFoto) y devuelve los PNG de 1920 × 1080. */
const fotografiar = async (paneles, prefijo) => {
  const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
  pag.on('pageerror', (e) => console.log('error:', String(e).slice(0, 300)));
  await pag.goto(`${BASE}/render.html`, {waitUntil: 'load'});
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 120000});
  const fotos = [];
  for (const [i, p] of paneles.entries()) {
    if (p.banco) {
      const archivo = `.tmp/${prefijo}-${i + 1}.jpg`;
      await banco(p.banco, archivo);
      fotos.push({...p, archivo});
      continue;
    }
    const c = p.seguir ? [0, 0] : p.centro ?? await pag.evaluate(async ([p, origen]) => {
      const m = await import('/src/mision-starship.ts');
      const pos = m.posicionMision(origen, 97.6, p.t);
      const [lon, lat, alt] = p.sigue === 'pad' ? [origen[0], origen[1], p.hmira ?? 0] : pos[p.sigue];
      // Centro: el punto del suelo que tapa el vehículo visto desde la cámara del plano (punto fijo). Píxel con
      // teselas de 512 (MapLibre) y 540 px CSS de alto; cámara a 1,5 alturas de pantalla.
      const mpp = (40075016 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** p.z);
      const fp = Math.max(1, Math.min(8, (80 * mpp / 2) / (123 * 35)));
      const h = (alt + (p.sigue === 'pad' || p.sinLift ? 0 : (20 + 210) * 35 * fp / 1000)) * 1000;
      const D = 1.5 * 540 * mpp;
      const pr = (p.i * Math.PI) / 180;
      const b = (p.r * Math.PI) / 180;
      const f = h / Math.max(D * Math.cos(pr) - h, 1);
      const avance = (f / (1 + f)) * D * Math.sin(pr) + (p.dy ?? 0) * 1000;
      return [lon + (Math.sin(b) * avance) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (Math.cos(b) * avance) / 110570];
    }, [p, STARBASE]);
    // Sin desenfoque de profundidad: en estas hojas se juzga la lectura de placas y rótulos en todo el cuadro.
    const proyecto = {nombre: 'Misión Starship', ancho: 1920, alto: 1080, fps: 30, duracion: 66, estilo: 'atlas', opciones: {desenfoque: 0},
      camara: [{t: 0, centro: c, zoom: p.z, rumbo: p.r, inclinacion: p.i, ...(p.seguir ? {seguir: p.seguir} : {})}],
      elementos: [{tipo: 'lanzamiento', modelo: 'starship', origen: STARBASE, desde: 0}]};
    const t0 = Date.now();
    const d = await pag.evaluate(async ([pr, t]) => {
      const m = await import('/src/proyecto.ts');
      return window.eeFoto(m.normalizar(pr), 960, t);
    }, [proyecto, p.t]);
    const archivo = `.tmp/${prefijo}-${i + 1}.png`;
    writeFileSync(archivo, Buffer.from(d.split(',')[1], 'base64'));
    console.log(archivo, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
    fotos.push({...p, archivo});
  }
  await pag.close();
  return fotos;
};

/** Hoja: paneles de W × H en `cols` columnas con su rótulo, bajo una cabecera. */
const componer = async (fotos, cols, W, H, titulo, salida) => {
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  const imgs = fotos.map((f) => ({...f, src: `data:image/${f.archivo.endsWith('.jpg') ? 'jpeg' : 'png'};base64,${readFileSync(f.archivo).toString('base64')}`}));
  const datos = await pag.evaluate(async ([imgs, cols, W, H, titulo]) => {
    const cab = 56;
    const filas = Math.ceil(imgs.length / cols);
    const cv = document.createElement('canvas');
    cv.width = W * cols;
    cv.height = cab + H * filas;
    const c = cv.getContext('2d');
    c.fillStyle = '#F4EFE6';
    c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#1E1A16';
    c.font = '600 26px "Segoe UI", Arial, sans-serif';
    c.fillText(titulo, 18, 37);
    for (const [i, f] of imgs.entries()) {
      const im = new Image();
      im.src = f.src;
      await im.decode();
      const x = (i % cols) * W;
      const y = cab + Math.floor(i / cols) * H;
      c.drawImage(im, x, y, W, H);
      c.font = '600 22px "Segoe UI", Arial, sans-serif';
      const w1 = c.measureText(f.tit).width;
      c.font = '17px "Segoe UI", Arial, sans-serif';
      const w2 = c.measureText(f.sub).width;
      c.fillStyle = 'rgba(250,246,238,0.93)';
      c.fillRect(x + 10, y + H - 74, Math.max(w1, w2) + 24, 64);
      c.fillStyle = '#1E1A16';
      c.font = '600 22px "Segoe UI", Arial, sans-serif';
      c.fillText(f.tit, x + 22, y + H - 46);
      c.fillStyle = '#5A5248';
      c.font = '17px "Segoe UI", Arial, sans-serif';
      c.fillText(f.sub, x + 22, y + H - 21);
      c.strokeStyle = '#F4EFE6';
      c.lineWidth = 3;
      c.strokeRect(x, y, W, H);
    }
    return cv.toDataURL('image/jpeg', 0.88);
  }, [imgs, cols, W, H, titulo]);
  writeFileSync(salida, Buffer.from(datos.split(',')[1], 'base64'));
  console.log(salida);
  await pag.close();
};

if (modo === 'cerca') {
  const solo = process.argv[3]?.split(',');
  for (const [k, h] of Object.entries(HOJAS)) {
    if (solo && !solo.includes(k)) continue;
    const cols = h.paneles.length;
    await componer(await fotografiar(h.paneles, `cerca-${k}`), cols, 960, 540, h.titulo, `docs/img/starship-mision-${k}.jpg`);
  }
} else if (modo === 'modelo') {
  // Hoja de detalle de los modelos (scripts/starship-mision/modelo.ts).
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  pag.on('pageerror', (e) => console.log('error:', e.message));
  await pag.goto(`${BASE}/scripts/starship-mision/modelo.html`, {waitUntil: 'commit', timeout: 120000});
  await pag.waitForFunction(() => window.listo === true || window.error, null, {timeout: 900000});
  const err = await pag.evaluate(() => window.error);
  if (err) console.log('FALLO', err);
  else {
    const datos = await pag.evaluate(() => document.getElementById('salida').toDataURL('image/jpeg', 0.9));
    const archivo = process.argv[3] ?? 'docs/img/starship-mision-modelos.jpg';
    writeFileSync(archivo, Buffer.from(datos.split(',')[1], 'base64'));
    console.log(archivo);
  }
} else if (modo === 'banco') {
  // Hojas del banco de pruebas sin mapa (scripts/starship-mision/main.ts), a .tmp/.
  for (const h of ['despegue', 'separacion', 'captura', 'reingreso']) await banco(`?hoja=${h}`, `.tmp/banco-${h}.jpg`);
} else if (modo === 'mapa') {
  const solo = process.argv[3] ? process.argv[3].split(',').map(Number) : null;
  const fotos = await fotografiar(PANELES.filter((_, i) => !solo || solo.includes(i + 1)), 'mapa');
  if (!solo) {
    await componer(fotos, 3, 960, 540, 'Misión de Starship a escala de mapa (editor real, ×35) · despegue, Max-Q, separación, regreso, ' +
      'órbita, reingreso y amerizaje', 'docs/img/starship-mision-mapa.jpg');
  }
} else {
  for (const a of process.argv.slice(2)) {
    const i = a.lastIndexOf('=');
    await banco(a.slice(0, i), a.slice(i + 1));
  }
}
await nav.close();
