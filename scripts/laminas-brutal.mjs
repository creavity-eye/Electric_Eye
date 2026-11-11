// Láminas «más brutal» (11-11): los 16 estilos en las 6 zonas del encargo (docs/noche/tareas/mapas-nivel.md) con cámara
// inclinada y sol de tarde (12°, hora dorada), para comparar ANTES (otro servidor, p. ej. un worktree en fcfa6f84) y
// DESPUÉS (este). Paso 1, por servidor: guarda los fotogramas crudos en EE_CRUDOS/<estilo>-<zona>[-9x16-en].jpg.
// Paso 2 (`componer`): pega antes|después, mide con execution/medir_estilo_video.py y execution/naturalidad_foto.py y
// escribe docs/img/mapas-nivel/brutal-<estilo>-<zona>[-9x16-en].jpg + brutal-medidas.json.
// Uso: EE_WEB=http://127.0.0.1:8991 EE_CRUDOS=/ruta/despues node scripts/laminas-brutal.mjs fotos [estilos] [zonas]
//      node scripts/laminas-brutal.mjs componer <crudos-antes> <crudos-despues>
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

export const ESTILOS = 'atlas,hiperreal,satelite,noche,realista,documental,grabado,minimal,calles,geopolitico,videojuego,hipsometrico,tierra,coberturas,luces,noche-dramatica'.split(',');
export const ZONAS = {
  uraba: {centro: [-76.6, 8.4], zoom: 10.4, rumbo: 200, inc: 58, es: 'Necoclí · Golfo de Urabá', en: 'Necoclí · Gulf of Urabá'},
  bocachica: {centro: [-97.18, 25.99], zoom: 11.6, rumbo: 90, inc: 56, es: 'Boca Chica, Texas', en: 'Boca Chica, Texas'},
  taiwan: {centro: [120.95, 23.75], zoom: 9.4, rumbo: 70, inc: 58, es: 'Estrecho de Taiwán', en: 'Taiwan Strait'},
  ormuz: {centro: [56.3, 26.6], zoom: 9.2, rumbo: 20, inc: 56, es: 'Estrecho de Ormuz', en: 'Strait of Hormuz'},
  donbas: {centro: [37.8, 48.1], zoom: 10.6, rumbo: 120, inc: 56, es: 'Donbás', en: 'Donbas'},
  alpes: {centro: [7.9, 46.55], zoom: 10.6, rumbo: 160, inc: 60, es: 'Alpes suizos', en: 'Swiss Alps'},
};
const modo = process.argv[2];

if (modo === 'fotos') {
  const {chromium} = await import('playwright-core');
  const base = process.env.EE_WEB ?? 'http://127.0.0.1:8991';
  const crudos = process.env.EE_CRUDOS;
  if (!crudos) throw new Error('falta EE_CRUDOS');
  mkdirSync(crudos, {recursive: true});
  const estilos = (process.argv[3] || ESTILOS.join(',')).split(',');
  const zonas = (process.argv[4] || Object.keys(ZONAS).join(',')).split(',');
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {args: sw});
  try {
    const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
    await pag.routeWebSocket(/.*/, () => {});
    await pag.goto(`${base}/render.html`, {waitUntil: 'load', timeout: 600000});
    await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 600000});
    for (const zona of zonas) for (const estilo of estilos) for (const vertical of [false, true]) {
      // 9:16 en inglés: una por zona (el estilo cambia por zona para cubrir varios).
      if (vertical && estilo !== ESTILOS[(Object.keys(ZONAS).indexOf(zona) * 3 + 1) % ESTILOS.length]) continue;
      const Z = ZONAS[zona], idioma = vertical ? 'en' : 'es';
      const f = join(crudos, `${estilo}-${zona}${vertical ? '-9x16-en' : ''}.jpg`);
      if (existsSync(f)) continue;
      const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
      const p = {version: 1, esquema: 2, id: `brutal-${estilo}-${zona}`, nombre: Z[idioma], creado: '2026-11-11T12:00:00Z', ancho: W, alto: H,
        fps: 30, duracion: 4, estilo, fuente: '', opciones: {idioma, idiomaElegido: true, relieve: true, etiquetasPaises: true, ciudades: true,
          rios: true, mares: true, ciudadHoraDorada: true, solFecha: '2026-11-13', solLat: Z.centro[1], ...(estilo === 'hiperreal' ? {acabado: 'hiperreal'} : {}),
          ...(process.env.EE_SIN_BRUMA ? {perspectivaAerea: false} : {}), ...(process.env.EE_SIN_LUZ ? {luzRelieve: false} : {})},
        camara: [{id: 'a', t: 0, centro: Z.centro, zoom: Z.zoom, rumbo: Z.rumbo, inclinacion: Z.inc, curva: 'suave', vuelo: false}], elementos: []};
      const t0 = Date.now();
      await pag.evaluate(([p, w]) => window.eeFoto(p, w, 0), [p, vertical ? 540 : 960]);
      await pag.waitForTimeout(2500);
      const url = await pag.evaluate(([p, w]) => window.eeFoto(p, w, 0), [p, vertical ? 540 : 960]);
      // Siempre JPEG (el render puede dar PNG): Python lo convierte.
      const tmp = `${f}.tmp`;
      writeFileSync(tmp, Buffer.from(url.split(',')[1], 'base64'));
      spawnSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=90)', tmp, f]);
      spawnSync('rm', ['-f', tmp]);
      console.log(estilo, zona, vertical ? '9:16 EN' : '16:9 ES', `${Date.now() - t0} ms`);
    }
  } finally { await nav.close(); }
} else if (modo === 'componer') {
  const [antes, despues] = process.argv.slice(3);
  const salida = 'docs/img/mapas-nivel';
  const nombres = readdirSync(despues).filter((n) => n.endsWith('.jpg') && existsSync(join(antes, n)));
  const medir = (rutas) => JSON.parse(spawnSync('python3', ['execution/medir_estilo_video.py', '-', '--imagenes', ...rutas], {encoding: 'utf8', maxBuffer: 1 << 26}).stdout || '{}');
  const ra = nombres.map((n) => join(antes, n)), rd = nombres.map((n) => join(despues, n));
  const ma = medir(ra), md = medir(rd);
  // Naturalidad del después frente al antes (ΔE, luces quemadas, amarillo, bloques en el agua).
  const nat = (a, d) => { const o = spawnSync('python3', ['execution/naturalidad_foto.py', a, d], {encoding: 'utf8'}); try { return Object.values(JSON.parse(o.stdout))[0]; } catch { return null; } };
  const medidas = {};
  const py = `import sys\nfrom PIL import Image, ImageDraw\na,b=[Image.open(x).convert('RGB') for x in sys.argv[2:4]]\nw,h=a.size\nL=Image.new('RGB',(2*w+8,h+30),(17,17,17))\nL.paste(a,(0,30));L.paste(b,(w+8,30))\nd=ImageDraw.Draw(L)\nd.text((8,8),sys.argv[4],fill=(255,255,255));d.text((w+16,8),sys.argv[5],fill=(255,255,255))\nL.save(sys.argv[1],quality=86)`;
  for (const [i, n] of nombres.entries()) {
    const k = n.replace(/\.jpg$/, '');
    const A = ma[ra[i]], D = md[rd[i]];
    medidas[k] = {antes: A, despues: D, naturalidad: nat(ra[i], rd[i])};
    const t = (m) => (m ? `contraste ${m.contraste.toFixed(2)} · lum ${m.lum.toFixed(2)} · R/B ${m.rb.toFixed(2)}` : '');
    spawnSync('python3', ['-c', py, join(salida, `brutal-${k}.jpg`), ra[i], rd[i], `ANTES fcfa6f84 · ${k} · ${t(A)}`, `DESPUÉS · ${t(D)}`]);
    console.log(k.padEnd(34), A && D ? `${A.contraste.toFixed(2)} → ${D.contraste.toFixed(2)}${D.contraste + 0.005 < A.contraste ? '  ← BAJA' : ''}` : '');
  }
  writeFileSync(join(salida, 'brutal-medidas.json'), JSON.stringify(medidas, null, 1));
} else {
  console.error('Uso: fotos [estilos] [zonas] | componer <antes> <despues>');
  process.exit(2);
}
