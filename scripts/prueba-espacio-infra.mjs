#!/usr/bin/env node
// Prueba de la infraestructura espacial (docs/INFRAESTRUCTURA-ESPACIAL.md). Sin navegador:
//  1. public/datos/espacio/infraestructura.json está al día con sus fuentes (se regenera y se compara).
//  2. Coordenadas válidas (lon/lat en rango, no 0,0, en el país que toca a grandes rasgos) y con fuente; cada cohete
//     citado existe; estados conocidos; lo no confirmado lo dice.
//  3. Textos ES/EN completos y sin mezclar idiomas.
//  4. Escala: cada cohete con modelo mide en 3D su alto y su diámetro de la fuente (±2 %); su ficha del catálogo
//     (servidor/catalogo3d.json) también; la tabla de tramos no se deforma más de un 10 %.
// Con navegador (si se pasa un puerto): scripts/prueba-espacio-infra-panel.mjs.
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {generarInfra} from './espacio/generar-infra.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fallos = [];
const mal = (m) => fallos.push(m);

// 1. Al día
const ll2 = JSON.parse(readFileSync(join(RAIZ, 'scripts/espacio/ll2-instantanea.json'), 'utf8'));
const datos = JSON.parse(readFileSync(join(RAIZ, 'public/datos/espacio/infraestructura.json'), 'utf8'));
const nuevo = generarInfra(ll2);
if (JSON.stringify(nuevo.puertos) !== JSON.stringify(datos.puertos) || JSON.stringify(nuevo.cohetes) !== JSON.stringify(datos.cohetes)
  || JSON.stringify(nuevo.guerraFria) !== JSON.stringify(datos.guerraFria)) mal('infraestructura.json no está al día: node scripts/espacio/generar-infra.mjs');

// 2. Coordenadas y referencias
// Cajas grandes por nación (lon0, lat0, lon1, lat1): una coordenada fuera es un error de signo o de orden lon/lat.
const CAJAS = {USA: [[-180, 5, -60, 72], [160, 5, 180, 20]], CHN: [[73, 15, 135, 54]], RUS: [[27, 41, 180, 78]], SUN: [[20, 35, 180, 78]],
  JPN: [[122, 24, 146, 46]], KOR: [[124, 33, 131, 39]], PRK: [[124, 37, 131, 43]], EUR: [[-60, 0, -50, 10]], IND: [[68, 6, 98, 36]], IRN: [[44, 25, 64, 40]],
  ISR: [[34, 29, 36, 34]], NZL: [[166, -48, 179, -34]], AUS: [[112, -44, 154, -10]], NOR: [[4, 57, 32, 72]], SWE: [[10, 55, 25, 70]], GBR: [[-9, 49, 2, 61]],
  BRA: [[-74, -34, -34, 6]], OMN: [[51, 16, 60, 27]]};
const dentro = (pais, [lon, lat], territorio) => (territorio ? true : (CAJAS[pais] ?? []).some(([a, b, c, d]) => lon >= a && lon <= c && lat >= b && lat <= d));
const claves = new Set(datos.cohetes.map((c) => c.clave));
const coordOk = (en) => Array.isArray(en) && en.length === 2 && Math.abs(en[0]) <= 180 && Math.abs(en[1]) <= 90 && !(en[0] === 0 && en[1] === 0);
let nPads = 0;
for (const p of datos.puertos) {
  if (!datos.naciones[p.pais]) mal(`${p.id}: nación ${p.pais} sin nombre`);
  if (!p.fuente?.es || !p.fuente?.en) mal(`${p.id}: sin fuente`);
  for (const x of p.plataformas) {
    nPads++;
    if (!coordOk(x.en)) mal(`${x.id}: coordenada inválida ${x.en}`);
    if (!dentro(p.pais, x.en, p.territorio) && p.id !== 'aire' && p.id !== 'alcantara') mal(`${x.id}: ${x.en} fuera de ${p.pais}`);
    if (!datos.estados[x.estado]) mal(`${x.id}: estado ${x.estado} desconocido`);
    if (!x.confirmado && !(x.nota?.es && /sin confirmar|sin fecha|sin lanzamiento|sin uso/i.test(x.nota.es))) mal(`${x.id}: no confirmada y la nota no lo dice`);
    for (const c of x.cohetes) if (!claves.has(c)) mal(`${x.id}: cohete ${c} sin ficha`);
  }
}
for (const s of datos.guerraFria) {
  if (!coordOk(s.en)) mal(`${s.id}: coordenada inválida`);
  if (!dentro(s.pais, s.en) && !['gf-kwajalein', 'gf-johnston', 'gf-duga'].includes(s.id)) mal(`${s.id}: ${s.en} fuera de ${s.pais}`);
  if (!s.fuente?.es || !/Wikidata Q\d+|Launch Library 2/.test(s.fuente.es)) mal(`${s.id}: sin fuente de coordenadas`);
  if (!Array.isArray(s.anos) || !(s.anos[0] >= 1940 && s.anos[0] <= 1991)) mal(`${s.id}: años fuera de la Guerra Fría`);
  for (const c of s.cohetes) if (!claves.has(c)) mal(`${s.id}: cohete ${c} sin ficha`);
  if (!['confirmado', 'corregido', 'parcial', 'sin-verificar'].includes(s.verificacion?.estado)) mal(`${s.id}: años sin estado de verificación`);
  else if (s.verificacion.estado !== 'sin-verificar' && !/^https:\/\//.test(s.verificacion.url ?? '')) mal(`${s.id}: años verificados sin URL de la fuente`);
}
for (const c of datos.cohetes) {
  if (!c.fuentes?.length) mal(`${c.clave}: sin fuente`);
  if (c.modelo && !(c.alto > 0 && c.diametro > 0)) mal(`${c.clave}: modelo sin alto y diámetro con fuente`);
  if (!c.modelo && !c.motivo) mal(`${c.clave}: sin modelo y sin motivo`);
}
const paisesPedidos = ['USA', 'CHN', 'RUS', 'JPN', 'KOR', 'PRK', 'EUR', 'IND', 'IRN', 'ISR', 'NZL'];
for (const pa of paisesPedidos) if (!datos.puertos.some((p) => p.pais === pa)) mal(`Falta ${pa} en los puertos actuales`);
for (const pa of ['USA', 'SUN']) if (datos.guerraFria.filter((s) => s.pais === pa).length < 8) mal(`Guerra Fría: pocos sitios de ${pa}`);

// 3. Idiomas
const ES = /[áéíóúñ¿¡]|\b(de|del|la|las|los|y|con|sin|en construcción|plataforma|lanzamiento|cohete|según)\b/;
const EN = /\b(the|and|of|with|without|launch|pad|site|rocket|according|under construction|first)\b/;
const pares = [];
const recoger = (o, ruta) => {
  if (!o || typeof o !== 'object') return;
  if (typeof o.es === 'string' && typeof o.en === 'string') pares.push([ruta, o.es, o.en]);
  for (const [k, v] of Object.entries(o)) if (typeof v === 'object') recoger(v, `${ruta}.${k}`);
};
recoger(datos, 'datos');
// Nombres propios con tilde o con palabras que se repiten en ambos idiomas.
const PROPIOS = /Alcântara|Andøya|Jiuquan|Jrúnichev|Koroliov|Angará|Protón|Semnán|Jomeini|Palmajim|Vostochni|Tatíshchevo|Sary Shagán|Tsiklón|Sohae|Naro/g;
const sinCitas = (t) => t.replace(/«[^»]*»|"[^"]*"|The Space Devs|ll\.thespacedevs\.com/g, '');
for (const [ruta, es0, en0] of pares) {
  const es = sinCitas(es0), en = sinCitas(en0);
  if (!es.trim() || !en.trim()) mal(`${ruta}: texto vacío`);
  const enLimpio = en.replace(PROPIOS, '');
  if (ES.test(enLimpio) && !/Sistema|Centro de Lanzamiento/.test(en)) mal(`${ruta}: inglés con español: «${en}»`);
  if (EN.test(es.replace(PROPIOS, '').replace(/Launch Library 2|Rocket Lab|Space One|Andøya Space|Rocket Factory|Launch Complex|Launch Area|Launch Pad|Spaceport|Space Force|Space Launch System/g, ''))) mal(`${ruta}: español con inglés: «${es}»`);
}

// 4. Escala
const dir = mkdtempSync(join(tmpdir(), 'ee-infra-'));
try {
  const archivo = join(dir, 'c.mjs');
  await build({stdin: {contents: "export * from './src/espacio-infra/cohetes3d.ts'; export * as THREE from 'three';", resolveDir: RAIZ, loader: 'ts'},
    bundle: true, format: 'esm', platform: 'neutral', outfile: archivo, logLevel: 'error', mainFields: ['module', 'main'], absWorkingDir: RAIZ});
  globalThis.document ??= {createElement: () => ({getContext: () => null, width: 0, height: 0})};
  const m = await import(pathToFileURL(archivo).href);
  const {THREE} = m;
  const catalogo = JSON.parse(readFileSync(join(RAIZ, 'servidor/catalogo3d.json'), 'utf8')).piezas;
  for (const c of m.COHETES_CON_FORMA) {
    const g = m.construirCohete(c);
    g.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(g);
    const alto = caja.max.z - caja.min.z;
    const cuerpo = new THREE.Box3();
    g.traverse((o) => { if (o.userData?.cuerpo) cuerpo.union(new THREE.Box3().setFromObject(o)); });
    const diam = Math.max(cuerpo.max.x - cuerpo.min.x, cuerpo.max.y - cuerpo.min.y);
    const f = m.factorTramos(c);
    if (Math.abs(alto / c.alto - 1) > 0.02) mal(`${c.clave}: alto ${alto.toFixed(2)} m ≠ ${c.alto} m (fuente)`);
    if (Math.abs(diam / c.diametro - 1) > 0.02) mal(`${c.clave}: diámetro ${diam.toFixed(2)} m ≠ ${c.diametro} m (fuente)`);
    if (f < 0.9 || f > 1.1) mal(`${c.clave}: tramos deformados (×${f.toFixed(3)})`);
    const p = catalogo.find((x) => x.clave === `cohete-${c.clave}`);
    if (!p) mal(`${c.clave}: falta en servidor/catalogo3d.json`);
    else if (Math.abs(p.metros[2] / c.alto - 1) > 0.02) mal(`${c.clave}: ficha del catálogo ${p.metros[2]} m ≠ ${c.alto} m`);
    // Normalizado (catálogo): la dimensión mayor es 1 → metros de la ficha.
    const n = m.PIEZAS_INFRA()[`cohete-${c.clave}`].crear();
    n.updateMatrixWorld(true);
    const cn = new THREE.Box3().setFromObject(n);
    if (Math.abs((cn.max.z - cn.min.z) * Math.max(...p.metros) / c.alto - 1) > 0.02) mal(`${c.clave}: la pieza normalizada no da el alto`);
  }
  for (const c of datos.cohetes.filter((x) => x.modelo && x.pieza && !x.pieza.startsWith('cohete-'))) {
    const p = catalogo.find((x) => x.clave === c.pieza);
    if (!p) mal(`${c.clave}: pieza ${c.pieza} no existe`);
    else if (Math.abs(p.metros[2] / c.alto - 1) > 0.02 && Math.abs(p.metros[0] / c.alto - 1) > 0.02) mal(`${c.clave}: pieza ${c.pieza} mide ${p.metros} y la fuente ${c.alto} m`);
  }
  console.log(`${m.COHETES_CON_FORMA.length} cohetes medidos en 3D (alto y diámetro ±2 %).`);
} finally {
  rmSync(dir, {recursive: true, force: true});
}

// 5. Proyectos (panel y MCP): «Simular lanzamiento», «Ver en el mapa» y sitios de la Guerra Fría, en 16:9 y 9:16, ES y EN,
// sin avisos del revisor de la casa (lectura, planos del reel, cuadro, vida) y sin textos del otro idioma.
{
  const {revisarProyecto} = await import('../servidor/mcp.mjs');
  const q = await import('../servidor/espacio-infra-proyecto.mjs');
  let n = 0;
  const textos = (p) => p.elementos.flatMap((e) => [e.texto, e.subtitulo, e.tipo === 'texto' || e.tipo === 'titulo' ? e.nombre : null]).filter(Boolean);
  for (const formato of ['16:9', '9:16']) for (const idioma of ['es', 'en']) {
    const proyectos = [
      ...datos.puertos.flatMap((p) => [[`${p.id} lanzamiento`, q.proyectoLanzamiento(datos, p, p.plataformas[0], {idioma, formato}).proyecto],
        [`${p.id} mapa`, q.proyectoPuerto(datos, p, {idioma, formato}).proyecto]]),
      ...datos.guerraFria.map((s) => [s.id, q.proyectoSitioGuerraFria(datos, s, {idioma, formato}).proyecto]),
    ];
    for (const [nombre, p] of proyectos) {
      n++;
      for (const x of revisarProyecto(p)) mal(`${nombre} ${formato} ${idioma}: ${x.slice(0, 160)}`);
      const [w, h] = formato === '9:16' ? [1080, 1920] : [1920, 1080];
      if (p.ancho !== w || p.alto !== h || p.opciones.idioma !== idioma) mal(`${nombre} ${formato} ${idioma}: formato o idioma del proyecto`);
      for (const t of textos(p)) {
        const limpio = sinCitas(t).replace(PROPIOS, '').replace(/Launch Library 2|LL2|Space One|Rocket Lab/g, '');
        if (idioma === 'en' ? ES.test(limpio) : EN.test(limpio)) mal(`${nombre} ${formato} ${idioma}: texto del otro idioma «${t}»`);
      }
    }
  }
  // Lanzamiento con otro cohete: el elemento lleva el vehículo con pieza, la plataforma real y no es «sitio hipotético».
  const k = datos.puertos.find((p) => p.id === 'kourou');
  const lz = q.proyectoLanzamiento(datos, k, k.plataformas[0], {}).proyecto.elementos.find((e) => e.modo === 'lanzamiento');
  if (lz?.vehiculo !== 'ariane-6' || lz.sitio?.hipotetico !== false) mal('Kourou: el lanzamiento no lleva Ariane 6 desde la plataforma real');
  console.log(`${n} proyectos revisados sin avisos (16:9 y 9:16, ES y EN).`);
}

console.log(`${datos.puertos.length} puertos, ${nPads} plataformas, ${datos.cohetes.length} cohetes, ${datos.guerraFria.length} sitios de la Guerra Fría; ${pares.length} textos ES/EN.`);
if (fallos.length) {
  console.log(`FALLOS (${fallos.length}):\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log('Infraestructura espacial: TODO BIEN');
process.exit(0); // servidor/mcp.mjs deja abierta la entrada estándar del MCP
