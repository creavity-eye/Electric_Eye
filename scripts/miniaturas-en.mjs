// Miniaturas en inglés de la galería (pantalla de inicio «Escenarios»): con la interfaz en inglés, la galería pide
// <miniatura>.en.jpg (src/galeria.ts, miniaturaEn) y, si no existe, usa la española. Este script las saca con el mismo
// motor que el render (render.html → window.eeFoto) a partir del proyecto EN de cada pieza:
//   · escenarios: proyectoEnIngles(proyecto, public/escenarios/textos-en.json) en su `momento` → public/escenarios/mini/<id>-<h|v>.en.jpg
//   · cadenas de valor: cadenaAProyecto(…, idioma 'en'), fotograma final → public/cadenas/portadas/<id>-16x9.en.jpg
//     (y rehace la ES, <id>-16x9.jpg, desde el proyecto ES: antes era el fotograma EN)
//   · batallas: proyecto revisado ES y EN, maniobra (16,5 s), mismo encuadre → docs/img/portadas/<id>-{16x9,9x16}{,.en}.jpg
//     (sustituye a las ES recortadas de la hoja por scripts/portadas-batallas.py, de otro estilo)
//   · cadenas en vertical: proyecto EN 9:16, fotograma final → public/cadenas/portadas/<id>-9x16.en.jpg
// Uso: con un servidor de la app (npx vite --port P --strictPort):  node --experimental-strip-types scripts/miniaturas-en.mjs P [--todas] [id …]
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {cadenaAProyecto} from '../servidor/cadenas.mjs';
import {proyectoEnIngles} from '../src/textos-video.ts';

const PUERTO = Number(process.argv[2]);
const todas = process.argv.includes('--todas');
const ids = process.argv.slice(3).filter((a) => !a.startsWith('--'));
const tabla = JSON.parse(readFileSync('public/escenarios/textos-en.json', 'utf8'));
const indice = JSON.parse(readFileSync('public/escenarios/indice.json', 'utf8'));
const escenarios = Array.isArray(indice) ? indice : indice.escenarios;
const cadenas = JSON.parse(readFileSync('public/cadenas/indice.json', 'utf8')).cadenas;
const batallas = JSON.parse(readFileSync('public/batallas/batallas.json', 'utf8')).batallas;

/** Trabajos: [salida, proyecto, segundo, ancho del JPG]. */
const trabajos = [];
const pide = (id) => !ids.length || ids.includes(id);
for (const e of escenarios) {
  if (!pide(e.id)) continue;
  for (const f of ['h', 'v']) {
    const p = JSON.parse(readFileSync(`public/${e.proyectos[f]}`, 'utf8'));
    const t = Math.min(Number(e.momento ?? p.duracion * 0.4) || 0, p.duracion);
    trabajos.push([`public/${(e.miniatura?.[f] ?? `escenarios/mini/${e.id}-${f}.jpg`).replace(/\.jpg$/, '.en.jpg')}`, proyectoEnIngles(p, tabla), t, 480]);
  }
}
for (const id of cadenas) {
  if (!pide(id)) continue;
  const c = JSON.parse(readFileSync(`public/cadenas/${id}.json`, 'utf8'));
  for (const idioma of ['en', 'es']) {
    const p = cadenaAProyecto(c, {formato: '16:9', idioma}).proyecto;
    trabajos.push([`public/cadenas/portadas/${id}-16x9${idioma === 'en' ? '.en' : ''}.jpg`, p, p.duracion - 1.5, 640]);
  }
  // 9:16 en inglés (la pestaña Cadenas en vertical): fotograma final del proyecto EN vertical.
  for (const idioma of ['en', 'es']) {
    const v = cadenaAProyecto(c, {formato: '9:16', idioma}).proyecto;
    trabajos.push([`public/cadenas/portadas/${id}-9x16${idioma === 'en' ? '.en' : ''}.jpg`, v, v.duracion - 1.5, 360]);
  }
}
for (const b of batallas) {
  if (!pide(b.id)) continue;
  // ES y EN con el mismo motor, momento (maniobra, 16,5 s) y encuadre: solo cambia el idioma del texto.
  for (const [f, ancho] of [['16x9', 640], ['9x16', 514]]) {
    const r = `scripts/plantillas/proyectos/${b.proyecto ?? `batalla-historica-${b.id}`}.${f}.json`;
    if (!existsSync(r)) continue;
    const p = JSON.parse(readFileSync(r, 'utf8'));
    trabajos.push([`docs/img/portadas/${b.id}-${f}.jpg`, p, 16.5, ancho, true]);
    trabajos.push([`docs/img/portadas/${b.id}-${f}.en.jpg`, proyectoEnIngles(p, tabla), 16.5, ancho, true]);
  }
}

const nav = await chromium.launch({executablePath: ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((x) => existsSync(x)),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1280, height: 800}});
pag.setDefaultTimeout(1800000);
await pag.routeWebSocket(/.*/, () => {});
const abrir = async () => {
  await pag.goto(`http://127.0.0.1:${PUERTO}/render.html`);
  await pag.waitForFunction(() => typeof window.eeFoto === 'function', null, {timeout: 300000});
};
for (const [salida, p0, t, ancho, pareja] of trabajos) {
  // Las parejas ES/EN (cadenas, batallas) se rehacen juntas para que no difieran más que en el idioma.
  if (!todas && existsSync(salida) && !pareja && !salida.startsWith('public/cadenas')) continue;
  // A media resolución, como scripts/miniaturas-escenarios.mjs (misma composición, la mitad de tiempo).
  const p = {...p0, ancho: Math.round(p0.ancho / 2), alto: Math.round(p0.alto / 2)};
  // Página nueva por pieza: el motor guarda estado por id de elemento (la leyenda «ley-4» de la versión EN salía en la
  // ES: «Assembly» en la portada española del iPhone).
  await abrir();
  const t0 = Date.now();
  const datos = await pag.evaluate(async ([p, t, ancho, anchoCss]) => {
    const img = new Image();
    img.src = await window.eeFoto(p, anchoCss, t);
    await img.decode();
    const c = document.createElement('canvas');
    c.width = ancho;
    c.height = Math.round((img.height / img.width) * ancho);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.84);
  }, [p, t, ancho, (540 * p.ancho) / p.alto]);
  writeFileSync(salida, Buffer.from(datos.split(',')[1], 'base64'));
  console.log(`✓ ${salida} · ${Math.round((Date.now() - t0) / 1000)} s`);
}
await nav.close();
