// Prueba: misión de Starship desde CUALQUIER sitio (servidor/rumbo-lanzamiento.mjs, servidor/mcp.mjs, src/placa-mision.ts).
// Rumbo real en Starbase, Cabo Cañaveral (sitios reales), Tokio y Necoclí (costa: sale al mar, hacia el este si se puede)
// y Madrid (interior: aviso y rumbo más seguro); «sitio hipotético» en la fuente; textos EN sin español; la placa de
// telemetría nunca tapa la pieza ni la línea de fuentes.
// Uso: node scripts/prueba-lanzamiento-sitios.mjs   (sin navegador ni red, ~5 s)
import {build} from 'esbuild';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {completar, revisarProyecto} from '../servidor/mcp.mjs';
import {destinoGC} from '../servidor/rumbo-lanzamiento.mjs';
import {mensajesEnIngles} from '../servidor/mensajes-en.mjs';
import {PARECE_ESPANOL} from '../servidor/textos-en.mjs';

// Sin red: el DEM Terrarium solo se lee de la caché (servidor/sitio-tierra.mjs, prepararCotas).
process.env.EE_SIN_RED = '1';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
let pruebas = 0;
const ok = (c, msg) => {
  pruebas++;
  if (!c) {
    fallos++;
    console.log(`  ✗ ${msg}`);
  }
};
const SITIOS = [
  {n: 'Starbase', en: [-97.157, 25.997], real: true, rumbo: [95, 99]},
  {n: 'Cabo Cañaveral', en: [-80.604, 28.608], real: true, rumbo: [85, 95]},
  {n: 'Tokio', en: [139.77, 35.62], este: true},
  {n: 'Necoclí', en: [-76.79, 8.445], mar: true},
  {n: 'Madrid', en: [-3.70, 40.42], interior: true},
];
for (const idioma of ['es', 'en']) {
  for (const s of SITIOS) {
    const ctx = {p: {camara: [], estilo: 'atlas', opciones: {idioma}}, avisos: [], creditos: [], notas: []};
    const e = await completar({tipo: 'lanzamiento', modelo: 'starship', origen: s.en}, ctx);
    const r = e.sitio?.rumbo;
    ok(Number.isFinite(r), `${s.n}: sin rumbo elegido`);
    ok(Boolean(e.sitio?.hipotetico) === !s.real, `${s.n}: real/hipotético mal (${JSON.stringify(e.sitio)})`);
    if (s.rumbo) ok(r >= s.rumbo[0] && r <= s.rumbo[1], `${s.n}: rumbo ${r}° fuera de ${s.rumbo.join('–')}°`);
    if (s.este) ok(Math.sin((r * Math.PI) / 180) > 0.5, `${s.n}: rumbo ${r}° no aprovecha la rotación (este)`);
    if (s.mar || s.este) ok(!e.sitio.interior, `${s.n}: costero marcado como interior`);
    if (s.interior) ok(e.sitio.interior && ctx.avisos.some((a) => /hipot|hypothetical/i.test(a)), `${s.n}: interior sin aviso`);
    // El destino guardado da ese rumbo (la misión lo lee de origen → destino)
    // (desde el origen guardado: un sitio hipotético pegado al agua se mueve tierra adentro, servidor/sitio-tierra.mjs).
    const d = destinoGC(e.origen, r, 150);
    ok(Math.hypot(d[0] - e.destino[0], d[1] - e.destino[1]) < 1e-3, `${s.n}: destino no sigue el rumbo`);
    if (idioma === 'en') {
      const txt = [...ctx.notas, ...ctx.avisos].join(' ').replace(/«[^»]*»|Starbase \([^)]*\)|Cabo Cañaveral \([^)]*\)/g, '');
      ok(!PARECE_ESPANOL.test(txt), `${s.n}: notas EN con español: ${txt}`);
      ok(e.nombre === 'Starship mission', `${s.n}: nombre EN «${e.nombre}»`);
    }
    // Revisor: un sitio hipotético exige «sitio hipotético» en la fuente; uno real no.
    const p = {duracion: 66, opciones: {idioma}, fuente: 'SpaceX', elementos: [e], camara: [{t: 0, seguir: 'starship', centro: [0, 0], zoom: 12.3, rumbo: 0, inclinacion: 45}]};
    const fs = JSON.stringify(revisarProyecto(p));
    ok(/plataforma real de Starship/.test(fs) === !s.real, `${s.n}: aviso de sitio hipotético ${s.real ? 'de más' : 'que falta'}`);
    if (!s.real) {
      ok(!/plataforma real de Starship/.test(JSON.stringify(revisarProyecto({...p, fuente: 'SpaceX; sitio hipotético'}))), `${s.n}: con «sitio hipotético» sigue el aviso`);
      const m = JSON.parse(fs.match(/"(«[^»]*»: sale de un sitio(?:[^"\\]|\\.)*)"/)?.[0] ?? '""');
      ok(m && !PARECE_ESPANOL.test(mensajesEnIngles(m).replace(/«[^»]*»|configurar_estilo\(\{fuente\}\)/g, '')), `${s.n}: aviso sin inglés`);
    }
  }
}

// Placa de telemetría: fuera de la caja de la pieza, dentro del cuadro y bajo la línea de fuentes, en 16:9 y 9:16.
const dir = mkdtempSync(join(tmpdir(), 'prueba-placa-'));
try {
  await build({entryPoints: [join(raiz, 'src/placa-mision.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'p.mjs'), logLevel: 'error'});
  const {sitioPlaca} = await import(pathToFileURL(join(dir, 'p.mjs')).href);
  for (const [nombre, rx, ry] of [['16:9', 960, 540], ['9:16', 540, 960]]) {
    const marco = {rx, ry, m: 24, suelo: -ry + 0.32 * ry, techo: ry - 0.34 * ry, hueco: 26};
    const W = 360, H = 70;
    // Cajas: pila en el centro, pila ancha que llena casi el ancho (9:16), pieza arriba (despegue a 6 s) y abajo.
    for (const caja of [{x0: -40, x1: 40, y0: -300, y1: 300}, {x0: -rx + 60, x1: rx - 60, y0: -200, y1: 250},
      {x0: -30, x1: 30, y0: 200, y1: ry - 30}, {x0: -30, x1: 30, y0: -ry + 40, y1: -ry + 300}]) {
      const [x, y] = sitioPlaca(caja, W, H, marco);
      const dentro = x >= -rx + 24 - 1 && x + W <= rx - 24 + 1 && y >= marco.suelo - 1 && y + H <= marco.techo + 1;
      const libre = x + W <= caja.x0 || x >= caja.x1 || y + H <= caja.y0 || y >= caja.y1;
      ok(dentro, `${nombre}: placa fuera del cuadro o sobre la línea de fuentes (${x}, ${y}) con ${JSON.stringify(caja)}`);
      // Si cabe en algún sitio libre, no la tapa (la caja ancha de 9:16 sí deja sitio arriba o abajo).
      ok(libre, `${nombre}: la placa tapa la pieza ${JSON.stringify(caja)} → (${x}, ${y})`);
    }
  }
} finally {
  rmSync(dir, {recursive: true, force: true});
}
console.log(fallos ? `Lanzamiento desde cualquier sitio: ${fallos} de ${pruebas} fallan` : `Lanzamiento desde cualquier sitio: ${pruebas} comprobaciones, todo bien`);
process.exit(fallos ? 1 : 0);
