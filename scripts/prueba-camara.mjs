// Pruebas de la cámara (src/camara.ts) en node, sin navegador: curva 'crucero', deriva tras la última toma, cortes
// (planos separados, sin interpolar a través) y límite de inclinación; y la migración del etalonaje del atlas
// (src/proyecto.ts). Compila los módulos reales con esbuild.
// Uso: node scripts/prueba-camara.mjs
import {build} from 'esbuild';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'prueba-camara-'));
const salida = join(dir, 'camara.mjs');
await build({entryPoints: [join(raiz, 'src/camara.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salida,
  external: ['maplibre-gl'], logLevel: 'error', nodePaths: [join(raiz, 'node_modules')]});
// maplibre-gl se resuelve desde el proyecto (su .mjs carga en node).
writeFileSync(salida, (await import('node:fs')).readFileSync(salida, 'utf8')
  .replace(/from ["']maplibre-gl["']/g, `from ${JSON.stringify(pathToFileURL(join(raiz, 'node_modules/maplibre-gl/dist/maplibre-gl.mjs')).href)}`));
const cam = await import(pathToFileURL(salida).href);
const salidaProyecto = join(dir, 'proyecto.mjs');
await build({entryPoints: [join(raiz, 'src/proyecto.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salidaProyecto, logLevel: 'error'});
const proyecto = await import(pathToFileURL(salidaProyecto).href);
const {vistaEn, planosDe, cortesDe, planoEn, derivaTras, INCLINACION_MAXIMA, CAMPO_VERTICAL} = cam;

let fallos = 0;
let pruebas = 0;
const ok = (cond, msg) => {
  pruebas++;
  if (!cond) {
    fallos++;
    console.log('  FALLA:', msg);
  }
};
const cerca = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const kf = (t, lon, lat, zoom, rumbo, inc, curva = 'lineal', extra = {}) =>
  ({id: `k${t}`, t, centro: [lon, lat], zoom, rumbo, inclinacion: inc, curva, vuelo: false, ...extra});
const A = 960;

console.log('1. Curva crucero: ritmo fijo con rampas del 20 %');
{
  const kfs = [kf(0, 50, 30, 5, 0, 58), kf(10, 50, 30, 6, 0, 58, 'crucero')];
  const z = (t) => vistaEn(kfs, t, A).zoom;
  ok(cerca(z(0), 5) && cerca(z(10), 6), 'empieza y acaba en las tomas');
  const v = (t, h = 1e-4) => (z(t + h) - z(t - h)) / (2 * h);
  ok(cerca(v(3), 0.125, 1e-6) && cerca(v(5), 0.125, 1e-6) && cerca(v(7.9), 0.125, 1e-6), `velocidad constante 1,25×media en el centro (${v(5).toFixed(5)})`);
  ok(cerca(v(2), 0.125, 1e-3) && cerca(v(8), 0.125, 1e-3), 'la rampa empalma en velocidad al 20 % y al 80 %');
  ok(v(0.0001) < 0.001 && v(9.9999) < 0.001, 'arranca y frena desde cero');
  let mono = true;
  for (let t = 0; t < 10; t += 0.05) if (z(t + 0.05) < z(t) - 1e-12) mono = false;
  ok(mono, 'monótona');
  // Pasos iguales entre fotogramas (como las tripletas medidas en la referencia: ±2 %)
  const pasos = [3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7].map((t) => z(t + 0.5) - z(t));
  const var_ = (Math.max(...pasos) - Math.min(...pasos)) / Math.min(...pasos);
  ok(var_ < 0.02, `pasos iguales dentro del plano (variación ${(100 * var_).toFixed(2)} %)`);
}

console.log('2. Deriva tras la última toma');
{
  const kfs = [kf(0, 50, 30, 5, 10, 58), kf(4, 51, 30, 5.2, 10, 58, 'suave')];
  const ult = vistaEn(kfs, 4, A);
  ok(cerca(derivaTras(1.5), 0.75) && cerca((derivaTras(1.5 + 1e-6) - derivaTras(1.5 - 1e-6)) / 2e-6, 1, 1e-6), 'la rampa empalma en valor y velocidad a 1,5 s');
  const d = (t) => vistaEn(kfs, t, A);
  ok(cerca(d(4.000001).zoom, ult.zoom, 1e-9), 'sin salto al pasar la última toma');
  ok(cerca(d(10).zoom - ult.zoom, 0.03 * (6 - 0.75), 1e-9), `zoom +0,03·s (${(d(10).zoom - ult.zoom).toFixed(4)})`);
  ok(cerca(d(10).rumbo - ult.rumbo, -0.6 * (6 - 0.75), 1e-9), `rumbo −0,6·s (${(d(10).rumbo - ult.rumbo).toFixed(4)})`);
  const vz = (d(9 + 1e-3).zoom - d(9 - 1e-3).zoom) / 2e-3;
  const vr = (d(9 + 1e-3).rumbo - d(9 - 1e-3).rumbo) / 2e-3;
  ok(cerca(vz, 0.03, 1e-6) && cerca(vr, -0.6, 1e-6), `velocidad de crucero de la deriva: ${vz.toFixed(4)} niveles/s, ${vr.toFixed(3)} °/s`);
  ok(cerca(d(10).inclinacion, 58, 1e-9) && cerca(d(10).centro[0], ult.centro[0], 1e-9) && cerca(d(10).centro[1], ult.centro[1], 1e-9), 'la deriva no mueve el centro ni la inclinación');
}

console.log('3. Cortes: planos separados, sin interpolar a través');
{
  const kfs = [
    kf(0, 47, 29, 7.0, -10, 58), kf(4, 48, 29.5, 7.2, -13, 58, 'crucero'),
    kf(5, 56, 27, 5.6, 20, 55, 'crucero', {corte: true}), kf(9.5, 56.6, 27.2, 5.8, 16, 55, 'lineal'),
    kf(12, 104, 15, 5.5, -8, 60, 'suave', {corte: true}), kf(14, 104.5, 15.2, 5.6, -9, 60, 'suave'), kf(16, 105, 15, 5.7, -10, 60, 'suave'),
  ];
  ok(JSON.stringify(planosDe(kfs).map((p) => p.map((k) => k.t))) === '[[0,4],[5,9.5],[12,14,16]]', 'tres planos');
  ok(JSON.stringify(cortesDe(kfs)) === '[5,12]', 'cortes en 5 y 12 s');
  ok(planoEn([5, 12], 4.99) === 0 && planoEn([5, 12], 5) === 1 && planoEn([5, 12], 11.99) === 1 && planoEn([5, 12], 12) === 2, 'plano en cada segundo');
  const antes = vistaEn(kfs, 4.999, A);
  const enCorte = vistaEn(kfs, 5, A);
  ok(Math.abs(antes.centro[0] - 48) < 0.01 && cerca(antes.zoom, 7.2 + 0.03 * derivaTras(0.999), 1e-9), 'antes del corte: deriva desde la última toma del plano 1');
  ok(cerca(enCorte.centro[0], 56, 1e-9) && cerca(enCorte.zoom, 5.6, 1e-9) && cerca(enCorte.rumbo, 20, 1e-9), 'en el corte: salta a la toma del corte');
  // Entre 4 y 5 no viaja hacia la toma del corte (antes interpolaba 8° de longitud en 1 s).
  ok(Math.abs(vistaEn(kfs, 4.5, A).centro[0] - 48) < 1e-6, 'entre la última toma y el corte no viaja hacia el plano siguiente');
  // Dentro de un plano 'lineal' tras un corte (la curva es la de la toma de destino): velocidad constante desde el primer fotograma.
  const z = (t) => vistaEn(kfs, t, A).zoom;
  ok(cerca(z(5.1) - z(5.0), z(7.1) - z(7.0), 1e-9), 'lineal tras el corte: arranca ya en movimiento');
  // El tramo suave del plano 3 es igual que si el plano estuviera solo (las tomas de otros planos no influyen).
  const solo = kfs.slice(4).map((k) => ({...k, corte: false}));
  let igual = true;
  for (let t = 12; t <= 16; t += 0.25) {
    const a = vistaEn(kfs, t, A);
    const b = vistaEn(solo, t, A);
    if (!cerca(a.zoom, b.zoom, 1e-12) || !cerca(a.centro[0], b.centro[0], 1e-12) || !cerca(a.rumbo, b.rumbo, 1e-9)) igual = false;
  }
  ok(igual, 'el plano 3 no depende de los anteriores (tangentes sin cruzar el corte)');
  ok(cerca(vistaEn(kfs, 12.0001, A).zoom, 5.5, 1e-6), 'la toma del corte es el arranque del plano');
}

console.log('4. Sin cortes: igual que antes dentro de las tomas');
{
  const kfs = [kf(0, 50.5, 27.5, 3.9, 0, 58, 'suave'), kf(5, 53.8, 27.2, 4.8, -4, 58, 'suave'), kf(14, 55.6, 26.4, 5.7, -10, 58, 'suave')];
  const v5 = vistaEn(kfs, 5, A);
  ok(cerca(v5.zoom, 4.8, 1e-9) && cerca(v5.centro[0], 53.8, 1e-9), 'pasa por la toma intermedia');
  const v = (t) => (vistaEn(kfs, t + 1e-4, A).zoom - vistaEn(kfs, t - 1e-4, A).zoom) / 2e-4;
  ok(v(5) > 0.05, `la toma intermedia no para la cámara (${v(5).toFixed(3)} niveles/s)`);
}

console.log('5. Inclinación y objetivo');
{
  ok(cerca(CAMPO_VERTICAL, 32.4) && INCLINACION_MAXIMA + CAMPO_VERTICAL / 2 < 85, `sin horizonte: máx ${INCLINACION_MAXIMA}° + ${CAMPO_VERTICAL / 2}° < 85°`);
  const v = vistaEn([kf(0, 50, 30, 5, 0, 80)], 0, A);
  ok(cerca(v.inclinacion, INCLINACION_MAXIMA), `80° se limita a ${INCLINACION_MAXIMA}°`);
  ok(cerca(vistaEn([kf(0, 50, 30, 5, 0, 58)], 3, A).inclinacion, 58), '58° se respeta');
  ok(vistaEn([], 0, A) === null, 'sin tomas, null');
}

console.log('6. Proyecto: atlas sin etalonaje y migración de los guardados');
{
  const {normalizar, proyectoNuevo, OPCIONES_DE_ESTILO} = proyecto;
  ok(OPCIONES_DE_ESTILO.atlas.etalonaje === 0 && OPCIONES_DE_ESTILO.atlas.grano === 0, 'el atlas trae etalonaje 0 y sin grano');
  const viejo = {...proyectoNuevo(), estilo: 'atlas', opciones: {...proyectoNuevo().opciones, etalonaje: 0.5}};
  delete viejo.esquema;
  ok(normalizar(viejo).opciones.etalonaje === 0, 'un atlas guardado con etalonaje 0,5 se carga con 0');
  const nuevo = normalizar(viejo);
  nuevo.opciones.etalonaje = 0.3; // el usuario lo sube a mano después
  ok(normalizar(JSON.parse(JSON.stringify(nuevo))).opciones.etalonaje === 0.3, 'tras migrar, un etalonaje puesto a mano se respeta');
  const doc = {...viejo, estilo: 'documental'};
  ok(normalizar(doc).opciones.etalonaje === 0.5, 'los demás estilos no se tocan');
  ok(proyectoNuevo().fuente === 'Natural Earth · AWS Terrain Tiles', 'línea de fuente corta por defecto');
}

console.log('7. Capas temáticas: proyectos sin ellas y capas a medio escribir');
{
  const {normalizar, proyectoNuevo} = proyecto;
  const viejo = JSON.parse(JSON.stringify(proyectoNuevo()));
  viejo.elementos = [{id: 'p', tipo: 'pais', nombre: 'Irán', iso: 'IRN', color: '#E29D64', opacidad: 1, borde: true, pulso: false,
    desde: 0, hasta: null, fundido: 0.6}];
  const n = normalizar(viejo);
  ok(n.elementos.length === 1 && n.elementos[0].tipo === 'pais', 'un proyecto sin capas temáticas se carga igual');
  const conCapas = normalizar({...viejo, elementos: [{tipo: 'capa', capa: 'rios'}, {tipo: 'capa'}, {tipo: 'capa', capa: 'ciudades', color: 'rojo', opacidad: 3}]});
  const capas = conCapas.elementos.filter((e) => e.tipo === 'capa');
  ok(capas.length === 2, 'una capa sin id de catálogo se descarta');
  const [r, c] = capas;
  ok(r.id && r.nombre === 'rios' && r.desde === 0 && r.hasta === null && r.revela === 2 && r.direccion === 90 && r.color === '' &&
    r.opacidad === 0.85 && r.fundido === 0.6, 'a una capa le faltan campos: se completan');
  ok(c.color === '' && c.opacidad === 1, 'color que no es hex: el de su forma; opacidad entre 0 y 1');
  const otra = normalizar(JSON.parse(JSON.stringify(conCapas)));
  ok(JSON.stringify(otra.elementos) === JSON.stringify(conCapas.elementos), 'normalizar dos veces no cambia nada');
}

console.log('8. Proyectos a medio escribir: nada de NaN');
{
  const {normalizar, proyectoNuevo} = proyecto;
  const p = {...JSON.parse(JSON.stringify(proyectoNuevo())), duracion: 'diez',
    camara: [{centro: [50, 27], zoom: 5}, {t: 3}, {t: 4, centro: [51, 27], curva: 'rara', inclinacion: null}],
    elementos: [
      {tipo: 'pais', iso: 'IRN'},
      {tipo: 'pin', en: [50, 27], desde: 2, hasta: 1},
      {tipo: 'ruta', puntos: [[50, 27], [51, 28], 'x']},
      {tipo: 'ruta', puntos: [[50, 27]]},
      {tipo: 'zona'},
      {tipo: 'inventado', en: [0, 0]},
      {tipo: 'territorio', iso: 'IRQ', avance: 'mucho', fundido: -1},
    ]};
  const n = normalizar(p);
  const hayNaN = (o) => Object.values(o).some((v) => (typeof v === 'number' && !Number.isFinite(v)) || v === undefined);
  ok(n.duracion === 10, 'una duración que no es número vuelve a la de por defecto');
  ok(n.camara.length === 2 && n.camara.every((k) => k.id && Number.isFinite(k.t) && Number.isFinite(k.rumbo) && Number.isFinite(k.inclinacion) && k.curva),
    'tomas: se completan id, t, rumbo, inclinación y curva; la que no tiene centro se descarta');
  ok(n.camara[1].curva === 'suave' && n.camara[1].inclinacion === 58, 'curva desconocida → suave; sin inclinación en el atlas → 58°');
  ok(n.elementos.map((e) => e.tipo).join() === 'pais,pin,ruta,territorio', 'se descartan los elementos sin punto, línea o tipo conocido');
  ok(n.elementos.every((e) => !hayNaN(e) && Number.isFinite(e.desde) && Number.isFinite(e.fundido)), 'ningún campo NaN ni undefined');
  ok(n.elementos[1].hasta === null, '«Desaparece» antes de «Aparece»: se ignora (el elemento se ve)');
  ok(n.elementos[2].puntos.length === 2 && n.elementos[3].avance === 3 && n.elementos[3].fundido === 0, 'puntos inválidos fuera; avance por defecto; fundido ≥ 0');
  ok(JSON.stringify(normalizar(JSON.parse(JSON.stringify(n)))) === JSON.stringify(n), 'normalizar dos veces no cambia nada');
}

console.log('9. Deriva acotada y en el sentido del giro del plano');
{
  const giraDerecha = [kf(0, 50, 30, 5, 0, 58), kf(4, 51, 30, 5.2, 10, 58, 'suave')];
  const ult = vistaEn(giraDerecha, 4, A);
  ok(vistaEn(giraDerecha, 8, A).rumbo > ult.rumbo, 'si el plano gira a la derecha, la deriva sigue a la derecha');
  const quieta = [kf(0, 50, 30, 5, 10, 58), kf(4, 51, 30, 5.2, 10, 58, 'suave')];
  const lejos = vistaEn(quieta, 600, A);
  const u = vistaEn(quieta, 4, A);
  ok(lejos.zoom - u.zoom <= 0.27 + 1e-9 && u.rumbo - lejos.rumbo <= 5.4 + 1e-9, `tope: zoom +${(lejos.zoom - u.zoom).toFixed(3)}, giro ${(lejos.rumbo - u.rumbo).toFixed(2)}°`);
  ok(cerca((derivaTras(6.75 + 1e-6) - derivaTras(6.75 - 1e-6)) / 2e-6, 1, 1e-5), 'el freno empalma en velocidad');
}

console.log(`\n${pruebas - fallos}/${pruebas} pruebas superadas`);
process.exit(fallos ? 1 : 0);
