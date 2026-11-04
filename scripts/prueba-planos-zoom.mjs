// Prueba: ningún plan que genera el sistema llega al render con un plano de más de 2 niveles de zoom del suelo
// (src/planos-zoom.ts, partirPlanosAmplios, que el editor aplica a todo proyecto del chat, MCP, plantillas y galería), y
// la misión de Starship sin textos en español en un vídeo en inglés (src/mision-starship.ts, servidor/mcp.mjs).
// Caso real: «Starship desde Necoclí» (03-11): plano 7 de zoom 7,6 a 10,7 con la cámara de seguimiento del propulsor, y
// «STARSHIP · ENCENDIDO» / «Misión Starship» en el vídeo EN.
// Uso: node scripts/prueba-planos-zoom.mjs   (sin navegador; compila los módulos reales con esbuild, < 5 s)
import {build} from 'esbuild';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {montarPlanos} from '../servidor/direccion.mjs';
import {PARECE_ESPANOL, proyectoEnIngles, textosEnEspanol} from '../servidor/textos-en.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'prueba-planos-zoom-'));
let fallos = 0;
let pruebas = 0;
const ok = (c, msg) => {
  pruebas++;
  if (!c) {
    fallos++;
    console.log(`  ✗ ${msg}`);
  }
};
try {
  const salida = join(dir, 'pz.mjs');
  // Punto de entrada con lo que hace falta: el módulo y el registro del seguimiento (camara.ts).
  writeFileSync(join(dir, 'entrada.ts'), `export * from ${JSON.stringify(join(raiz, 'src/planos-zoom.ts'))};\n` +
    `export {registrarSeguimiento, planosDe} from ${JSON.stringify(join(raiz, 'src/camara.ts'))};\n`);
  await build({entryPoints: [join(dir, 'entrada.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salida,
    external: ['maplibre-gl'], logLevel: 'error', nodePaths: [join(raiz, 'node_modules')]});
  writeFileSync(salida, readFileSync(salida, 'utf8').replace(/from ["']maplibre-gl["']/g,
    `from ${JSON.stringify(pathToFileURL(join(raiz, 'node_modules/maplibre-gl/dist/maplibre-gl.mjs')).href)}`));
  const {partirPlanosAmplios, planosAmplios, registrarSeguimiento, planosDe, MAX_NIVELES_PLANO} = await import(pathToFileURL(salida).href);
  const ANCHO = 960;
  const kf = (t, zoom, extra = {}) => ({id: `k${t}`, t, centro: [-76.79, 8.51], zoom, rumbo: 0, inclinacion: 58, curva: 'lineal', vuelo: false, ...extra});
  const proyecto = (camara, duracion, elementos = []) => ({camara, duracion, fps: 30, elementos});
  const comprobar = (nombre, p) => {
    const antes = planosAmplios(p, ANCHO).length;
    const hechos = partirPlanosAmplios(p, ANCHO);
    if (process.env.DEPURAR && antes) console.log(`  · ${nombre}: ${antes} planos amplios → ${hechos.length} cortes`);
    const quedan = planosAmplios(p, ANCHO);
    ok(quedan.length === 0, `${nombre}: siguen ${quedan.length} planos de más de ${MAX_NIVELES_PLANO} niveles ` +
      `(${quedan.map((x) => `${x.zMin.toFixed(1)}→${x.zMax.toFixed(1)}`).join(', ')})`);
    ok(antes === 0 || hechos.length > 0, `${nombre}: tenía planos amplios y no añadió cortes`);
    // Cortes de plano mínimo legible y sin tomas duplicadas en el mismo fotograma.
    const nuevas = p.camara.filter((k) => String(k.id).startsWith('corte-zoom-'));
    ok(nuevas.every((k) => !p.camara.some((o) => o !== k && Math.abs(o.t - k.t) < 0.5 / 30)), `${nombre}: una toma nueva cae en el fotograma de otra`);
    return {antes, hechos};
  };

  // 1. Toma a mano: un solo plano de zoom 5 a 10 en 10 s.
  const a = comprobar('acercamiento de 5 niveles', proyecto([kf(0, 5), kf(10, 10)], 10));
  ok(a.antes === 1 && a.hechos.length >= 2, `acercamiento de 5 niveles: ${a.hechos.length} cortes (se esperaban ≥ 2)`);

  // 2. Cámara de seguimiento: el zoom de las tomas no cambia, el del suelo sí (el propulsor baja de 60 km a la torre).
  registrarSeguimiento((_o, _id, _els, t) => ({centro: [-76.79, 8.51], elevacion: Math.max(0, 60000 * (1 - t / 6))}));
  const s = comprobar('seguimiento del propulsor (Necoclí, plano 7)',
    proyecto([kf(0, 4), kf(25, 11.8, {corte: true, seguir: 'propulsor'}), kf(31, 11.9, {seguir: 'propulsor'})].map((k) =>
      k.t >= 25 ? k : k), 31, [{tipo: 'ataque', modo: 'lanzamiento', id: 'l'}]));
  ok(s.antes === 0 || s.hechos.every((h) => h.segundo >= 25), 'seguimiento: el corte cae fuera del plano amplio');
  // Las tomas nuevas del seguimiento siguen al vehículo.
  registrarSeguimiento((_o, _id, _els, t) => ({centro: [-76.79, 8.51], elevacion: 60000 * Math.max(0, 1 - Math.max(0, t - 25) / 6) ** 2}));
  const ps = proyecto([kf(0, 6), kf(25, 11.8, {corte: true, seguir: 'propulsor'}), kf(31, 11.9, {seguir: 'propulsor'})], 31,
    [{tipo: 'ataque', modo: 'lanzamiento', id: 'l'}]);
  const r2 = comprobar('seguimiento que baja 60 km en 6 s', ps);
  ok(r2.antes === 1, `seguimiento que baja 60 km en 6 s: debía detectarse como amplio (${r2.antes})`);
  ok(planosDe(ps.camara).filter((pl) => pl[0].t >= 25).every((pl) => pl[0].seguir === 'propulsor'),
    'seguimiento: un plano nuevo tras el corte automático ya no sigue al propulsor');
  registrarSeguimiento(() => null);

  // 3. Planes que monta el director (planos_de_camara): acercar de país a ciudad, establecer largo, órbita y deriva.
  const LUGARES = {colombia: {centro: [-73.1, 4.6], zoom: 4.6}, 'necoclí': {centro: [-76.79, 8.43], zoom: 11}, 'urabá': {centro: [-76.6, 8.2], zoom: 8}};
  const ctx = {resolverLugar: (q) => LUGARES[String(q).toLowerCase()] ?? (() => { throw new Error(q); })(), atlas: true, vertical: false, anchoRef: 960};
  for (const [nombre, planos] of [
    ['de Colombia a Necoclí', [{tipo: 'establecer', lugar: 'Colombia', duracion: 6}, {tipo: 'acercar', hasta_lugar: 'Necoclí', duracion: 8, encadenar: true}]],
    ['zoom_in largo', [{tipo: 'acercar', lugar: 'Colombia', hasta_lugar: 'Necoclí', duracion: 12}, {tipo: 'orbita', lugar: 'Urabá'}, {tipo: 'deriva'}]],
  ]) {
    const m = montarPlanos(planos, ctx);
    const dur = Math.max(...m.kfs.map((k) => k.t)) + 1;
    const r = comprobar(`director: ${nombre}`, proyecto(m.kfs.map((k, i) => ({id: `d${i}`, curva: 'suave', vuelo: false, ...k})), dur));
    // El director (servidor/direccion.mjs, partirZoomAmplio) ya los entrega partidos: el editor no tiene nada que arreglar.
    ok(r.antes === 0, `director: ${nombre} sale con ${r.antes} planos de más de 2 niveles`);
  }

  // 4. Proyectos de la galería (plantillas): ninguno sale del editor con un plano amplio.
  const indice = JSON.parse(readFileSync(join(raiz, 'public/escenarios/indice.json'), 'utf8'));
  const lista = (Array.isArray(indice) ? indice : indice.escenarios ?? []).flatMap((x) => Object.values(x.proyectos ?? {}).map((r) => String(r).replace(/^escenarios\//, '')));
  let vistos = 0;
  for (const f of lista.slice(0, 80)) {
    let p;
    try { p = JSON.parse(readFileSync(join(raiz, 'public/escenarios', f), 'utf8')); } catch { continue; }
    if (!Array.isArray(p.camara) || !p.camara.length) continue;
    vistos++;
    comprobar(`galería ${f}`, {...p, fps: p.fps ?? 30, elementos: p.elementos ?? []});
  }
  ok(vistos > 0 || lista.length === 0, 'galería: no se pudo leer ningún proyecto');

  // 5. Misión de Starship en inglés: cada rótulo que se pinta tiene traducción y no queda español.
  const mision = readFileSync(join(raiz, 'src/mision-starship.ts'), 'utf8');
  const tabla = Object.fromEntries([...mision.matchAll(/'([^'\n]+)': '([^'\n]+)'/g)].filter((m) => /TEXTOS_MISION_EN/.test(mision.slice(0, m.index)) &&
    m.index < mision.indexOf('const rotuloMision')).map((m) => [m[1], m[2]]));
  const usados = new Set([...mision.matchAll(/(?:fase|faseB) = [^;]+;/gs)].flatMap((m) => [...m[0].matchAll(/'([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ -]+)'/g)].map((x) => x[1])));
  for (const m of mision.matchAll(/nombre: (?:captura \? )?'([^']+)'(?: : '([^']+)')?/g)) [m[1], m[2]].filter(Boolean).forEach((x) => usados.add(x));
  ok(usados.size >= 15, `misión: solo encontré ${usados.size} rótulos (¿cambió el código?)`);
  for (const x of usados) {
    ok(tabla[x] != null, `misión: «${x}» sin traducción en TEXTOS_MISION_EN`);
    if (tabla[x] != null) ok(!PARECE_ESPANOL.test(tabla[x]), `misión: «${tabla[x]}» parece español`);
  }
  ok(/fijarIdiomaMision\(p\.opciones\?\.idioma\)/.test(readFileSync(join(raiz, 'src/capas.ts'), 'utf8')), 'capas.ts no fija el idioma de la misión');
  ok(/'Starship mission'/.test(readFileSync(join(raiz, 'servidor/mcp.mjs'), 'utf8')), 'mcp.mjs: el nombre del lanzamiento no sale en inglés');
  const pEn = proyectoEnIngles({opciones: {}, elementos: [{tipo: 'ataque', modo: 'lanzamiento', nombre: 'Misión Starship'},
    {tipo: 'texto', texto: 'Misión de Starship'}]});
  const quedan = textosEnEspanol(pEn);
  ok(!quedan.length, `proyecto EN de Starship con español: ${quedan.map((x) => x.texto).join(', ')}`);

  // 6. El cohete es protagonista: el revisor (revisar_proyecto) pide el despegue en primer plano, en ES y en EN.
  const {revisarProyecto} = await import('../servidor/mcp.mjs');
  const {mensajesEnIngles} = await import('../servidor/mensajes-en.mjs');
  const lanz = {id: 'l', tipo: 'ataque', modo: 'lanzamiento', nombre: 'Misión Starship', origen: [-76.79, 8.445], destino: [-75, 13], desde: 0.5, duracion: 60};
  const lejos = JSON.stringify(revisarProyecto({duracion: 66, opciones: {}, elementos: [lanz],
    camara: [{t: 0, centro: [-76.8, 8.5], zoom: 9, rumbo: 0, inclinacion: 58}]}));
  ok(/protagonista/.test(lejos), 'revisor: un despegue visto a zoom 9 no se marca');
  const msg = JSON.parse(lejos.match(/"(«Misión Starship»: el cohete es el protagonista(?:[^"\\]|\\.)*)"/)?.[0] ?? '""');
  ok(msg && !PARECE_ESPANOL.test(mensajesEnIngles(msg).replace(/«[^»]*»|planos_de_camara|seguir_vehiculo|objetivo/g, '')), 'revisor: el aviso del protagonista no tiene inglés');
  const cerca = JSON.stringify(revisarProyecto({duracion: 66, opciones: {}, elementos: [lanz],
    camara: [{t: 0, seguir: 'starship', centro: [0, 0], zoom: 12.3, rumbo: 0, inclinacion: 60}]}));
  ok(!/protagonista/.test(cerca), 'revisor: un despegue con la cámara de seguimiento se marca igual');
} finally {
  rmSync(dir, {recursive: true, force: true});
}
console.log(fallos ? `Planos de zoom y textos EN: ${fallos} de ${pruebas} fallan` : `Planos de zoom y textos EN: ${pruebas} comprobaciones, todo bien`);
process.exit(fallos ? 1 : 0);
