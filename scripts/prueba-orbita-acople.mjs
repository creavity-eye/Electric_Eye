// Prueba: llegada a órbita y acoplamiento (CONCEPTO) de Starship (src/orbita-acople.ts, src/vista-espacial.ts,
// servidor/mcp.mjs «orbita», plantilla «carga-estacion»). Comprueba:
//  · Fases: las seis (inserción, faseo, aproximación, alineación, atraque, acoplados) en orden y todas alcanzadas;
//    hitos de la NASA (elipsoide 4 km, esfera 200 m, espera 20 m) y contacto a ~0,1 m/s.
//  · Acoplamiento sin interpenetración: distancia entre puertos ≥ 0, nunca creciente, solape de cuerpos 0 en todo el tramo
//    y 0 m exactos al acoplarse (estación y Starship depósito).
//  · Escala real: la nave mide lo mismo que la pieza del catálogo (ALTO_STARSHIP), 9 m de diámetro; física de la órbita.
//  · Conector: lanzamiento con «orbita» sin reingreso ni amerizaje, duración = SECO + tramo espacial.
//  · ES/EN: rótulos de fase, notas, marca de concepto, fuente y plantilla sin el otro idioma.
// Uso: node scripts/prueba-orbita-acople.mjs   (sin navegador ni red, ~3 s)
import {build} from 'esbuild';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {completar, opcionesOrbita} from '../servidor/mcp.mjs';
import {planMision} from '../servidor/regreso-propulsor.mjs';
import {PARECE_ESPANOL} from '../servidor/textos-en.mjs';
import {firmaIngles} from './firmas-idioma.mjs';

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
const dir = mkdtempSync(join(tmpdir(), 'prueba-orbita-'));
try {
  await build({entryPoints: [join(raiz, 'src/orbita-acople.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'o.mjs'), logLevel: 'error'});
  const O = await import(pathToFileURL(join(dir, 'o.mjs')).href);

  // Fases presentes, en orden y alcanzadas.
  ok(O.FASES_ACOPLE.join() === 'insercion,faseo,aproximacion,alineacion,atraque,acoplado', `fases: ${O.FASES_ACOPLE}`);
  const vistas = new Set();
  let prevI = 0;
  let prevD = Infinity;
  for (let i = 0; i <= 2000; i++) {
    const u = i / 2000;
    const f = O.faseAcople(u);
    vistas.add(f.fase);
    ok(f.indice >= prevI, `u=${u}: la fase retrocede`);
    prevI = f.indice;
    const {d, radial} = O.distanciaAcople(u);
    ok(d >= 0, `u=${u}: distancia negativa ${d}`);
    ok(d <= prevD + 1e-9, `u=${u}: la distancia crece (${prevD} → ${d})`);
    prevD = d;
    if (Number.isFinite(d)) for (const id of ['estacion', 'deposito']) ok(O.solapeAcople(d, O.objetivoAcople(id)) === 0, `u=${u} ${id}: interpenetración`);
    ok(Number.isFinite(radial), `u=${u}: desfase radial`);
  }
  ok(vistas.size === 6, `fases alcanzadas: ${[...vistas]}`);
  ok(O.distanciaAcople(0.999).d === 0 && O.distanciaAcople(1).d === 0, 'no acaba en contacto (0 m)');
  ok(O.distanciaAcople(O.INICIO_FASE.aproximacion + 1e-6).d <= O.ELIPSOIDE_M + 1, 'la aproximación no empieza en el elipsoide de 4 km');
  ok(Math.abs(O.distanciaAcople(O.INICIO_FASE.atraque + 1e-6).d - 20) < 0.1, 'el atraque no empieza en la espera de 20 m');
  ok(O.ESFERA_EXCLUSION_M === 200 && O.ELIPSOIDE_M === 4000 && O.VELOCIDAD_CONTACTO === 0.1, 'hitos NASA/IDSS cambiados');
  // Atraque a velocidad constante (como en la realidad), sin saltos.
  const a0 = O.INICIO_FASE.atraque, a1 = O.INICIO_FASE.acoplado;
  const pasos = [0.25, 0.5, 0.75].map((k) => O.distanciaAcople(a0 + k * (a1 - a0)).d);
  ok(Math.abs(pasos[0] - 15) < 0.2 && Math.abs(pasos[1] - 10) < 0.2 && Math.abs(pasos[2] - 5) < 0.2, `atraque no lineal: ${pasos}`);

  // Escala real: la nave de la vista espacial es la pieza del catálogo (52,1 m × 9 m).
  const nuevos = readFileSync(join(raiz, 'src/modelos-nuevos.ts'), 'utf8');
  const alto = Number(nuevos.match(/ALTO_STARSHIP = ([\d.]+)/)?.[1]);
  ok(O.STARSHIP_M.largo === alto && O.STARSHIP_M.diametro === 9, `Starship ${O.STARSHIP_M.largo} m ≠ catálogo ${alto} m`);
  ok(O.objetivoAcople('deposito').largo === alto, 'el depósito no mide lo que una Starship');
  const vista = readFileSync(join(raiz, 'src/vista-espacial.ts'), 'utf8');
  ok(!/scale\.setScalar\((?!9000)/.test(vista) && !/EXAGERACION|ESCALA_PIEZAS/.test(vista), 'la vista espacial agranda piezas');
  ok(Math.abs(O.velocidadOrbital(400) - 7.67) < 0.02, `velocidad orbital a 400 km: ${O.velocidadOrbital(400)}`);
  ok(Math.abs(O.periodoOrbital(400) - 92.6) < 0.5, `periodo a 400 km: ${O.periodoOrbital(400)}`);
  // Punto de enganche para estaciones reales.
  O.registrarObjetivoAcople({id: 'iss-prueba', nombre: 'ISS', nombre_en: 'ISS', largo: 73, radio: 55, encara: 'proa',
    trasvase: {es: 'Carga', en: 'Cargo'}, concepto: false});
  ok(O.objetivoAcople('iss-prueba').largo === 73 && O.objetivoAcople('desconocida').id === 'estacion', 'registro de objetivos');

  // ISS real (src/acople-iss.ts): puerto IDA-2 medido en el modelo oficial, mirando hacia delante (+V-bar), carga por
  // proa, sin interpenetración y textos en los dos idiomas.
  await build({entryPoints: [join(raiz, 'src/acople-iss.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'i.mjs'), logLevel: 'error'});
  const I = await import(pathToFileURL(join(dir, 'i.mjs')).href);
  const iss = I.objetivoAcople('iss');
  ok(iss.id === 'iss' && iss.encara === 'proa' && iss.puerto?.id === 'ida-2', `ISS mal registrada: ${JSON.stringify(iss.puerto)}`);
  ok(I.PUERTO_ACOPLE_ISS.dir.join() === '1,0,0' && /IDSS/.test(I.PUERTO_ACOPLE_ISS.sistema) && /Dragon/.test(I.PUERTO_ACOPLE_ISS.usan), 'IDA-2: no mira a +V-bar o no es IDSS de Dragon');
  ok(Math.abs(iss.largo - 53) < 0.5 && iss.radio > 50, `ISS ${iss.largo} × ${iss.radio} m`);
  ok(iss.aproximacion?.cierre === 0.1 && /V-bar/.test(iss.aproximacion.eje.en) && /R-bar/.test(iss.aproximacion.eje.es), 'aproximación ISS');
  ok([0, 5, 20, 220].every((d) => I.solapeAcople(d, iss) === 0), 'la nave se mete en la ISS');
  for (const t of [iss.trasvase.en, iss.puerto.en, iss.aproximacion.eje.en, iss.fuente.en]) ok(!PARECE_ESPANOL.test(t), `ISS EN con español: «${t}»`);
  for (const t of [iss.trasvase.es, iss.aproximacion.eje.es]) ok(!firmaIngles(t.replace(/IDA-2|Harmony|R-bar|V-bar/g, '')), `ISS ES con inglés: «${t}»`);

  // ES/EN de los textos de la vista.
  const en = [...Object.values(O.TEXTOS_FASE).flatMap((t) => [t.en, t.notaEn]), O.MARCA_CONCEPTO.en, O.FUENTE_ACOPLE.en,
    ...Object.values(O.ROTULOS).map((r) => r.en), ...['estacion', 'deposito'].flatMap((id) => [O.objetivoAcople(id).nombre_en, O.objetivoAcople(id).trasvase.en])];
  for (const t of en) ok(!PARECE_ESPANOL.test(t), `EN con español: «${t}»`);
  const es = [...Object.values(O.TEXTOS_FASE).flatMap((t) => [t.es, t.notaEs]), O.MARCA_CONCEPTO.es, O.FUENTE_ACOPLE.es,
    ...Object.values(O.ROTULOS).map((r) => r.es)];
  for (const t of es) ok(!firmaIngles(t.replace(/SpaceX|NASA|ISS|HLS|IDSS|Starship|SECO/g, '')), `ES con inglés: «${t}»`);
  ok(/CONCEPT/.test(O.MARCA_CONCEPTO.en) && /CONCEPTO/.test(O.MARCA_CONCEPTO.es) && /typical|típico/.test(O.MARCA_CONCEPTO.en + O.MARCA_CONCEPTO.es), 'marca de concepto');
} finally {
  rmSync(dir, {recursive: true, force: true});
}

// Conector: lanzamiento con «orbita».
for (const idioma of ['es', 'en']) {
  const ctx = {p: {camara: [], estilo: 'atlas', opciones: {idioma}}, avisos: [], creditos: [], notas: []};
  const e = await completar({tipo: 'lanzamiento', modelo: 'starship', origen: [-76.79, 8.445], desde: 0.5,
    orbita: {objetivo: 'estación', carga: 'Carga desde Necoclí'}}, ctx);
  const fases = (e.fases ?? []).map((f) => (typeof f === 'string' ? f : f.fase));
  ok(e.orbita?.objetivo === 'estacion' && e.orbita.duracion === 30, `${idioma}: orbita mal ${JSON.stringify(e.orbita)}`);
  ok(!fases.includes('reingreso') && !fases.includes('amerizaje') && fases.includes('orbita'), `${idioma}: fases ${fases}`);
  ok(Math.abs(e.duracion - (planMision().en.orbita - 0.5 + 30)) < 0.11, `${idioma}: duración ${e.duracion}`);
}
ok(opcionesOrbita('ISS')?.objetivo === 'iss' && opcionesOrbita({objetivo: 'Estación Espacial Internacional'})?.objetivo === 'iss', 'sinónimos de la ISS');
ok(opcionesOrbita('otra Starship')?.objetivo === 'deposito' && opcionesOrbita(true)?.objetivo === 'estacion' && opcionesOrbita(null) === null, 'sinónimos de objetivo');
ok(opcionesOrbita({objetivo: 'tiangong', duracion: 500}).objetivo === 'tiangong' && opcionesOrbita({duracion: 500}).duracion === 90, 'objetivo registrado o duración acotada');

// Plantilla «carga-estacion» en los dos idiomas.
const pl = JSON.parse(readFileSync(join(raiz, 'public/plantillas-chat.json'), 'utf8')).find((x) => x.id === 'carga-estacion');
ok(Boolean(pl), 'falta la plantilla carga-estacion');
if (pl) {
  for (const k of ['titulo_en', 'ejemplo_en', 'ejemplo_vertical_en']) ok(pl[k] && !PARECE_ESPANOL.test(pl[k].replace(/Necoclí, Antioquia|Necoclí/gi, '')), `plantilla ${k} con español`);
  ok(/orbita/.test(pl.receta.join(' ')) && /concepto/i.test(pl.receta.join(' ')), 'plantilla sin orbita o sin marca de concepto');
}
console.log(fallos ? `Órbita y acoplamiento: ${fallos} de ${pruebas} fallan` : `Órbita y acoplamiento: ${pruebas} comprobaciones, todo bien`);
process.exit(fallos ? 1 : 0);
