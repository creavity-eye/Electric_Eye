// Monta los tres reels de muestra de 90 s (Irán, Taiwán, Ucrania) con la plantilla de reel narrativo
// (servidor/plantilla-reel.mjs) y los guiones de scripts/reel-maestro/guiones.mjs, y los revisa con el mismo revisor que
// el conector (revisarProyecto). Del escenario de la galería salen el estilo, las opciones, los países, la leyenda, las
// zonas, rutas, frentes y piezas (sin sus textos, títulos ni cifras: los pone la plantilla); la cámara son los 27 planos
// de cine de la plantilla (montarPlanos → generarPlanoCine) con las reglas del reel (adaptarCamaraReel).
// Escribe scripts/reel-maestro/proyectos/<reel>.9x16.json. Uso: node scripts/reel-maestro/reels.mjs [iran|taiwan|ucrania]
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {plantillaReel} from '../../servidor/plantilla-reel.mjs';
import {montarPlanos} from '../../servidor/direccion.mjs';
import {GUIONES} from './guiones.mjs';
import {proyectoEnIngles} from '../../servidor/textos-en.mjs';
import {normalizar, recortarVidas} from '../../servidor/vida-guion.mjs';
import {ajustarLectura, separarRotulosPisados, sinFallosNuevos} from '../../servidor/legibilidad.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const {completar, revisarProyecto, puntoPais} = await import('../../servidor/mcp.mjs');
const cine = await import('../../servidor/planos-cine.mjs').catch(() => null);
const SALIDA = join(RAIZ, 'scripts/reel-maestro/proyectos');
mkdirSync(SALIDA, {recursive: true});
const uid = () => randomUUID().slice(0, 8);

/** Decorado fijo del escenario: países, territorios, frentes, leyenda y capas, todo el reel (la leyenda, tras el gancho). */
const FIJO = new Set(['pais', 'territorio', 'leyenda', 'frente', 'capa']);
// `sinCapas: [t0, t1]` en el guion: las capas temáticas se apagan en ese tramo (las rutas marítimas al este de Okinawa
// cruzaban el plano como una franja blanca de flechas sin relación con lo que cuenta: juez de reels, 19-10).
const decorado = (base, sinCapas = null) => base.elementos.filter((e) => FIJO.has(e.tipo)).flatMap((e) => {
  const x = {...e, desde: e.tipo === 'leyenda' ? 3 : 0, hasta: null};
  if (e.tipo !== 'capa' || !sinCapas) return [x];
  return [{...x, hasta: sinCapas[0]}, {...x, id: uid(), desde: sinCapas[1]}];
});
/**
 * Piezas del escenario que cada paso pide (`piezas`, índices de sus elementos): entran con su plano y se quedan hasta el
 * final de su bloque (las fichas y las que llevan rótulo propio, solo su paso: si no, se pisan con los rótulos de después).
 */
const piezas = (base, tramos) => tramos.flatMap((t) => (t.piezas ?? []).map((x) => {
  // Una pieza es un índice o {i, ...cambios} (p. ej. otra traza para una ruta del escenario).
  // `soloPaso: true`: la pieza vive solo su paso (una maniobra tras otra, sin acumularse: más de 5 piezas a la vez
  // recargan el plano, evaluarDireccion).
  const [i, {soloPaso = false, ...cambios}] = typeof x === 'number' ? [x, {}] : [x.i, (({i: _i, ...r}) => r)(x)];
  const e = {...base.elementos[i], ...cambios};
  if (!base.elementos[i]) throw new Error(`Pieza ${i} inexistente en el escenario`);
  const finBloque = Math.max(...tramos.filter((x) => x.bloque === t.bloque).map((x) => x.hasta));
  const hasta = soloPaso || String(e.texto ?? '').trim() || e.tipo === 'pin' ? t.hasta : finBloque;
  return {...e, id: uid(), desde: Math.round((t.desde + 0.1) * 100) / 100, hasta};
}));
/** Punto de una pieza (para centrar el plano en lo que estrena). */
const puntoDe = (e) => e.en ?? e.centro ?? (e.puntos ? e.puntos[Math.floor(e.puntos.length / 2)] : null);

/**
 * Monta un reel de 90 s con un guion (formato de scripts/reel-maestro/guiones.mjs) y lo revisa. Lo usan este script y la
 * prueba scripts/prueba-reel-90.mjs. Devuelve {p, r, notas, avisos, revision}.
 */
export const montarReel = async (g) => {
  const base = JSON.parse(readFileSync(join(RAIZ, `public/escenarios/${g.base}.9x16.json`), 'utf8'));
  const r = plantillaReel(g);
  // El sujeto del plano es lo que estrena: sus piezas y rótulos. Si hay, el plano se centra en ellos (§7.1).
  for (const pl of r.planos) {
    const t = r.tramos.find((x) => pl.desde >= x.desde - 1e-6 && pl.desde < x.hasta - 1e-6);
    const paso = [g.pasos[pl.bloque]].flat()[t.paso];
    const deP = (paso.piezas ?? []).map((x) => puntoDe(base.elementos[typeof x === 'number' ? x : x.i])).filter(Boolean);
    const pts = deP.length ? deP : (paso.rotulos ?? []).map((x) => x.en).filter(Boolean);
    if (pts.length) pl.centro = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length];
  }
  const p = {...base, id: undefined, nombre: g.nombre, duracion: r.duracion, fps: 30, camara: [], elementos: [...decorado(base, g.sinCapas), ...piezas(base, r.tramos)]};
  // `fuente` del guion: la línea entera, ya corta (≤ 2 líneas a 30 px); si no, la del escenario más las del guion.
  p.fuente = g.fuente ?? [base.fuente, ...r.fuentes.filter((f) => !String(base.fuente ?? '').includes(f))].filter(Boolean).join(' · ');
  delete p.id;
  if (r.opciones) Object.assign(p, {estilo: r.estilo, opciones: {...p.opciones, ...r.opciones}});
  // Cámara: los planos de la plantilla con el motor de planos de cine.
  const ctx = {atlas: (p.estilo ?? 'atlas') === 'atlas', vertical: true, anchoRef: 540, ancho: p.ancho, alto: p.alto};
  const m = montarPlanos(r.planos.map(({n: _n, bloque: _b, ...x}) => x), ctx, {inicio: 0});
  p.camara = m.kfs.map((k) => ({id: uid(), ...k})).sort((a, b) => a.t - b.t);
  const notas = [...m.notas];
  // Textos de la plantilla, completados como los del conector (tamaños del reel, tiempos de lectura ya puestos).
  const c = {p, avisos: [], creditos: [], notas: []};
  for (const e of r.elementos) {
    if (e.tipo === 'fecha') p.elementos.push({id: uid(), nombre: 'Fecha', fundido: 0.4, oculto: false, ...e});
    else p.elementos.push(...[await completar(e, c)].flat());
  }
  // Reel en inglés (guion con idioma 'en'): todo texto de pantalla al inglés, también lo que viene del escenario base
  // (leyenda, fuente, notas de las cifras) y los nombres del mapa (opciones.idioma).
  if (g.idioma === 'en') proyectoEnIngles(p);
  // Reglas de cámara del reel con los textos ya puestos: el centrado del sujeto (§7.1) cuenta también los rótulos, como
  // el revisor (antes se centraba sin ellos y 1 plano por reel quedaba fuera de x 540 ± 60 / y 760 ± 80).
  if (cine?.adaptarCamaraReel) {
    // Con lugarPais (punto y forma de cada país resaltado): la regla 12 (zona de interés centrada) se corrige aquí.
    const a = cine.adaptarCamaraReel(p, p.camara, {ancho: p.ancho, alto: p.alto, duracion: p.duracion, lugarPais: puntoPais});
    p.camara = a.camara.map((k) => ({...k, id: uid()}));
    notas.push(...a.notas);
  }
  // Vida por guion (docs/APRENDIZAJES.md, regla 1): el decorado del escenario (países, capas) ya no se queda los 90 s; vive
  // en los pasos cuya narración lo nombra. Solo el protagonista que declara el guion (`protagonistas`) sigue toda la pieza.
  // Después, la lectura real de cada texto con los cortes de esta cámara (regla 3).
  p.narracion = r.narracion;
  const prot = new Set((g.protagonistas ?? []).map(normalizar));
  for (const e of p.elementos) if ([e.iso, e.nombre].some((k) => k && prot.has(normalizar(k)))) e.fijo = true;
  const vidas = recortarVidas(p, {nuevoId: () => uid()});
  p.elementos = vidas.elementos;
  // Con las vidas recortadas cambia lo resaltado en cada plano: se vuelve a encuadrar (regla 12), como la galería.
  if (cine?.adaptarCamaraReel && vidas.cambios.length) {
    p.camara = cine.adaptarCamaraReel(p, p.camara, {ancho: p.ancho, alto: p.alto, duracion: p.duracion, lugarPais: puntoPais}).camara.map((k) => ({...k, id: uid()}));
  }
  const lect = ajustarLectura(p, {aceptar: sinFallosNuevos(revisarProyecto, p)});
  p.elementos = lect.elementos;
  // Cortar un cruce inseguro (regla 25) cambia lo que sigue en cuadro en el plano siguiente: la zona resaltada vuelve a
  // ser el sujeto y se reencuadra (regla 12), como corregirVidas del conector; con la cámara nueva, otra pasada de lectura.
  if (cine?.acercarRegiones && lect.cambios.some((c) => c.cruce)) {
    const camara = structuredClone(p.camara);
    if (cine.acercarRegiones({...p, camara}, puntoPais)) {
      p.camara = camara;
      const l2 = ajustarLectura(p, {aceptar: sinFallosNuevos(revisarProyecto, p)});
      p.elementos = l2.elementos;
      lect.cambios.push(...l2.cambios);
    }
  }
  // Rótulos que se pisan con otro (revisor): se separan en el tiempo; luego otra pasada de lectura por si alguno quedó corto.
  const pis = separarRotulosPisados(p, revisarProyecto);
  if (pis.cambios.length) {
    p.elementos = pis.elementos;
    p.elementos = ajustarLectura(p, {aceptar: sinFallosNuevos(revisarProyecto, p)}).elementos;
    for (const c of pis.cambios) notas.push(`solape: «${c.texto}» ${c.antes.join('–')} → ${c.despues ? c.despues.join('–') : 'retirado'}`);
  }
  for (const c of vidas.cambios) notas.push(`vida: «${c.nombre}» ${c.antes.join('–')} → ${c.despues.map((x) => x.join('–')).join(', ')}`);
  for (const c of lect.cambios) notas.push(`lectura: «${c.texto}» ${c.antes.join('–')} → ${c.despues.join('–')}`);
  const revision = revisarProyecto(p);
  return {p, r, notas, avisos: c.avisos, revision};
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let fallos = 0;
  for (const clave of process.argv[2] ? [process.argv[2]] : Object.keys(GUIONES)) {
    const g = GUIONES[clave];
    const {p, r, notas, avisos, revision} = await montarReel(g);
    const f = join(SALIDA, `${clave}.9x16.json`);
    writeFileSync(f, `${JSON.stringify(p, null, 1)}\n`);
    console.log(`\n== ${g.nombre}: ${r.planos.length} planos, ${p.camara.length} tomas, ${r.elementos.length} textos → ${f}`);
    for (const x of r.guion) console.log(`  ${x}`);
    if (r.avisos.length || r.revision.length) console.log(`  plantilla: ${[...r.avisos, ...r.revision].join('\n  ')}`);
    if (notas.length) console.log(`  notas: ${notas.length}\n    ${notas.filter((x) => /^(vida|lectura):/.test(x)).join('\n    ')}`);
    if (avisos.length) console.log(`  avisos al completar: ${avisos.join(' | ')}`);
    console.log(revision.length ? `  REVISIÓN (${revision.length}):\n    ${revision.join('\n    ')}` : '  revisión: sin fallos');
    fallos += revision.length;
  }
  process.exit(fallos ? 1 : 0);
}
