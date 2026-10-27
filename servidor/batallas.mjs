// Batallas históricas con datos (public/batallas/batallas.json) y la plantilla «Batalla histórica» de 28 s: gancho con la
// época, contexto con la distancia desde la capital, despliegue con piezas de época, maniobra con flechas antiguas,
// desenlace con las cifras de las fuentes y cierre. La usan la herramienta batalla_historica del conector
// (servidor/mcp.mjs: el chat la monta por prompt, de la lista o con datos nuevos) y scripts/plantillas/casos.mjs (que
// genera los proyectos de la pestaña Historia, scripts/plantillas/proyectos/batalla-historica-<id>.<formato>.json).
// `llamar(herramienta, args)` devuelve {j} (el JSON de la respuesta); `proyecto()` el proyecto abierto.
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Las batallas del archivo (sin caché: el archivo puede crecer mientras el servidor sigue abierto). */
export const leerBatallas = () => JSON.parse(readFileSync(join(RAIZ, 'public', 'batallas', 'batallas.json'), 'utf8')).batallas;

/** Busca una batalla por id o nombre (en español o en inglés, sin tildes ni mayúsculas). */
export const buscarBatalla = (q) => {
  const n = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^(batalla de|battle of)\s+/, '').trim();
  const k = n(q);
  return leerBatallas().find((b) => [b.id, b.nombre, b.ficha?.en?.nombre].some((x) => n(x) === k)) ?? null;
};

/** Id del proyecto generado (la batalla de Cannas conserva el nombre de la plantilla original). */
export const idProyecto = (b) => b.proyecto ?? `batalla-historica-${b.id}`;

/**
 * Comprueba los datos de una batalla y devuelve la lista de problemas (vacía si vale). Campos obligatorios: nombre,
 * anio, subtitulo, campo, capital {nombre, en}, gancho, contexto, cierre, bandos, A, B, piezas, efectivos, bajas, final, fuente.
 */
export const revisarBatalla = (b) => {
  const mal = [];
  const lonlat = (x) => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite) && Math.abs(x[0]) <= 180 && Math.abs(x[1]) <= 85;
  for (const k of ['nombre', 'subtitulo', 'fuente']) if (!b?.[k]) mal.push(`falta «${k}»`);
  if (!Number.isInteger(b?.anio)) mal.push('«anio» tiene que ser un entero (a. C. en negativo)');
  if (!lonlat(b?.campo)) mal.push('«campo» tiene que ser [lon, lat]');
  if (!b?.capital?.nombre || !lonlat(b?.capital?.en)) mal.push('«capital» tiene que ser {nombre, en: [lon, lat]}');
  for (const k of ['gancho', 'contexto', 'cierre']) if (!lonlat(b?.[k]?.centro) || !Number.isFinite(b?.[k]?.zoom)) mal.push(`«${k}» tiene que ser {centro: [lon, lat], zoom}`);
  if (!lonlat(b?.contexto?.rotulo)) mal.push('«contexto.rotulo» tiene que ser [lon, lat] (donde va la distancia)');
  if (!Array.isArray(b?.bandos) || b.bandos.length < 2) mal.push('«bandos»: al menos dos entidades de la época {nombre, color, bando}');
  for (const k of ['A', 'B']) if (!b?.[k]?.color || !b?.[k]?.bando) mal.push(`«${k}» tiene que ser {color, bando}`);
  if (!Array.isArray(b?.piezas) || b.piezas.length < 4) mal.push('«piezas»: al menos cuatro piezas de época {modelo, en: [dx, dy], lado: "A"|"B", rumbo, desde}');
  for (const p of b?.piezas ?? []) if (!p.modelo || !Array.isArray(p.en) || !['A', 'B'].includes(p.lado)) { mal.push(`pieza mal formada: ${JSON.stringify(p)}`); break; }
  for (const k of ['efectivos', 'bajas']) if (!Number.isFinite(b?.[k]?.valor) || !b?.[k]?.etiqueta) mal.push(`«${k}» tiene que ser {valor, etiqueta, prefijo?, sufijo?} con la cifra de la fuente`);
  if (!b?.final?.texto) mal.push('«final» tiene que ser {texto, subtitulo}');
  return mal;
};

/** Monta la batalla en el proyecto abierto (16:9), llamada a llamada, como lo haría el chat siguiendo la receta. */
export async function montarBatalla(b, llamar) {
  await llamar('escribir_plan', {plan: b.plan ?? `${b.nombre} (28 s): gancho con la época y el título; contexto: el lugar y la ` +
    `distancia desde ${b.capital.nombre}; despliegue de los dos ejércitos con piezas de época; la maniobra con flechas antiguas; ` +
    'desenlace con las cifras de las fuentes; cierre.'});
  await llamar('nuevo_proyecto', {nombre: b.nombre, duracion: 28, fuente: b.fuente});
  const C = b.campo;
  const {j: km} = await llamar('medir', {puntos: [b.capital.en, C]});
  // El esquema se dibuja como el de Cannas (41,3° N) a la misma escala de pantalla: en Mercator un grado de latitud ocupa
  // más cuanto más al norte, así que los desplazamientos norte–sur se encogen con cos(lat).
  const k = Math.cos((C[1] * Math.PI) / 180) / Math.cos((41.296 * Math.PI) / 180);
  const d = (dx, dy) => [+(C[0] + dx).toFixed(4), +(C[1] + dy * k).toFixed(4)];
  await llamar('planos_de_camara', {planos: [
    {tipo: 'zoom_in', desde: 0, duracion: 5, centro: b.gancho.centro, zoom: b.gancho.zoom},
    {tipo: 'plano_medio', desde: 5, duracion: 4, centro: b.contexto.centro, zoom: b.contexto.zoom},
    {tipo: 'detalle', desde: 9, duracion: 5, centro: d(0, 0.004), zoom: 12.6},
    {tipo: 'detalle', desde: 14, duracion: 5, centro: d(0, 0.006), zoom: 12.4},
    {tipo: 'plano_medio', desde: 19, duracion: 5, centro: d(0, 0.004), zoom: 11.6},
    {tipo: 'zoom_out', desde: 24, duracion: 4, centro: b.cierre.centro, zoom: b.cierre.zoom},
  ]});
  // Época: los bandos pintados en los planos de contexto; en el campo de batalla, el mapa del año sin relleno (las piezas
  // de cada bando, sobre un fondo de su color, no se verían).
  const fr = b.fronteras != null ? {fronteras: b.fronteras} : {};
  await llamar('epoca', {anio: b.anio, ...fr, desde: 0, hasta: 9.2, paises: b.bandos});
  await llamar('epoca', {anio: b.anio, ...fr, desde: 9, hasta: 24.2, fundido: 0.4, paises: [], fecha: false});
  await llamar('epoca', {anio: b.anio, ...fr, desde: 24, hasta: null, fundido: 0.4, paises: b.bandos, fecha: false});
  const lado = (l) => (l === 'A' ? b.A : b.B);
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'titulo', texto: b.nombre, subtitulo: b.subtitulo, desde: 0, hasta: 4.9, lectura: 'titulo', cruza: true},
    {tipo: 'pin', en: C, texto: b.nombre.toUpperCase(), ...b.pin ?? b.A, desde: 5.05, hasta: 9},
    {tipo: 'ruta', puntos: [b.capital.en, C], color: '#F7F1E3', trazo: 5, nombre: `De ${b.capital.nombre} a ${b.nombre}`, desde: 5.05, hasta: 9},
    {tipo: 'texto', en: b.contexto.rotulo, texto: km.texto, desde: 5.3, hasta: 9},
    ...b.piezas.map((p) => ({tipo: 'modelo', modelo: p.modelo, en: d(p.en[0], p.en[1]), ...lado(p.lado), rumbo: p.rumbo ?? (p.lado === 'A' ? 180 : 0),
      tamano: p.tamano ?? 1.4, desde: p.desde ?? (p.lado === 'A' ? 9.1 : 9.3), hasta: 24})),
    {tipo: 'cifra', ...b.efectivos, desde: 9.4, hasta: 13.8, cruza: true},
    ...(b.maniobra?.rutas ?? []).map((r) => ({tipo: 'ruta', estilo: 'antigua', anchoKm: 0.12, ...lado(r.lado), nombre: r.nombre, trazo: 3,
      puntos: r.puntos.map((q) => d(q[0], q[1])), desde: r.desde ?? 14.1, hasta: 24})),
    ...(b.maniobra?.texto ? [{tipo: 'texto', texto: b.maniobra.texto, en: d(0, 0.026), desde: 14.4, hasta: 18.8}] : []),
    {tipo: 'cifra', ...b.bajas, desde: 19.2, hasta: 23.6, cruza: true},
    ...(b.notaBajas ? [{tipo: 'texto', texto: b.notaBajas, en: d(0, -0.02), desde: 19.6, hasta: 23.6}] : []),
    {tipo: 'zona', en: C, estilo: 'objetivo', radioKm: 10, ...b.pin ?? b.A, nombre: `Campo de ${b.nombre}`, desde: 24.05, hasta: 28},
    {tipo: 'titulo', ...b.final, desde: 24.2, hasta: 28, lectura: 'cta'},
  ]});
}

/**
 * 9:16 de una batalla, después de cambiar_formato: el reencuadre deja el campo tan lejos que las piezas se funden en un
 * bloque bajo las cifras. Sobre la cámara ya reencuadrada (mismos planos, cortes y curvas): más cenital de 9 a 24 s (38°
 * en vez de 55°) para que las filas no se tapen, el desenlace un poco más abajo, y la formación abierta a lo alto.
 */
export async function verticalBatalla(b, llamar, proyecto) {
  const sube = b.sube ?? 1, maniobra = b.maniobra9x16 ?? 0;
  const camara = (await proyecto()).camara;
  const gancho = (k) => k.t < 5 && b.gancho9x16;
  const contexto = (k) => k.t >= 5 && k.t < 9 && b.contexto9x16;
  const contexto0 = camara.find((k) => k.t >= 5 && k.t < 9);
  const campo = (k) => k.t >= 9 && k.t < 24;
  const escala = (lat) => Math.cos((lat * Math.PI) / 180) / Math.cos((41.296 * Math.PI) / 180);
  await llamar('poner_camara', {tomas: camara.map((k) => ({t: k.t, rumbo: k.rumbo ?? 0,
    centro: k.t >= 19 && k.t < 24 ? [k.centro[0], +(k.centro[1] + (b.desenlace9x16?.sube ?? 0) + sube * 0.012 * escala(k.centro[1])).toFixed(5)]
      : k.t >= 14 && k.t < 19 && maniobra ? [k.centro[0], +(k.centro[1] - maniobra * escala(k.centro[1])).toFixed(5)]
      : gancho(k) ? [b.gancho9x16.lon, k.centro[1]]
      : contexto(k) ? [+((b.capital.en[0] + b.campo[0]) / 2).toFixed(5), b.contexto9x16.lat ?? contexto0.centro[1]] : k.centro,
    zoom: gancho(k) && b.gancho9x16.zoom != null ? +(k.zoom + b.gancho9x16.zoom).toFixed(3)
      : contexto(k) ? +(contexto0.zoom + b.contexto9x16.zoom).toFixed(3)
      : k.t >= 19 && k.t < 24 && b.desenlace9x16?.zoom ? +(k.zoom + b.desenlace9x16.zoom).toFixed(3) : k.zoom,
    ...(contexto(k) ? {rumbo: 0} : {}), inclinacion: campo(k) ? 38 : k.inclinacion, curva: k.curva ?? 'suave',
    vuelo: Boolean(k.vuelo), corte: Boolean(k.corte), ...(k.foco != null ? {foco: k.foco} : {}),
    ...(k.apertura != null ? {apertura: k.apertura} : {}), ...(k.plano ? {plano: k.plano} : {}),
    ...(k.ritmo ? {ritmo: true} : {})}))});
  if (b.desenlace9x16?.notaEnCifra) {
    const els = (await proyecto()).elementos;
    const nota = els.find((e) => e.tipo === 'texto' && e.desde === 19.6);
    const cifra = els.find((e) => e.tipo === 'cifra' && e.desde === 19.2);
    if (nota && cifra) {
      await llamar('editar_elemento', {id: cifra.id, cambios: {etiqueta: `${cifra.etiqueta} · ${b.desenlace9x16.notaEnCifra}`, hasta: 24}});
      await llamar('borrar_elementos', {ids: [nota.id]});
    }
  }
  if (b.contexto?.rotulo9x16) {
    const r = (await proyecto()).elementos.find((e) => e.tipo === 'texto' && e.en?.[0] === b.contexto.rotulo[0] && e.en?.[1] === b.contexto.rotulo[1]);
    if (r) await llamar('editar_elemento', {id: r.id, cambios: {en: b.contexto.rotulo9x16}});
  }
  if (b.contexto9x16?.trazo != null) {
    const r = (await proyecto()).elementos.find((e) => e.tipo === 'ruta' && e.nombre === `De ${b.capital.nombre} a ${b.nombre}`);
    if (r) await llamar('editar_elemento', {id: r.id, cambios: {trazo: b.contexto9x16.trazo}});
  }
  const [fx, fy] = b.formacion9x16 ?? [1, 1.4];
  const C = b.campo;
  const mover = (q) => [+(C[0] + (q[0] - C[0]) * fx).toFixed(5), +(C[1] + (q[1] - C[1]) * fy).toFixed(5)];
  const cerca = (q) => Array.isArray(q) && Math.abs(q[0] - C[0]) < 0.1 && Math.abs(q[1] - C[1]) < 0.1;
  for (const e of (await proyecto()).elementos) {
    if (!((e.desde ?? 0) >= 9 && (e.desde ?? 0) < 24)) continue;
    if ((e.tipo === 'modelo' || (e.tipo === 'pin' && e.estilo === 'ficha')) && cerca(e.en)) await llamar('editar_elemento', {id: e.id, cambios: {en: mover(e.en)}});
    else if (e.tipo === 'ruta' && e.puntos?.every(cerca)) await llamar('editar_elemento', {id: e.id, cambios: {puntos: e.puntos.map(mover)}});
  }
}

// ── Ejércitos de época en formación (herramienta ejercito_de_epoca) ───────────────────────────────────────────────

const R = Math.PI / 180;
/** Punto a `este` y `norte` km de `en` ([lon, lat]). */
const moverKm = (en, este, norte) => [+(en[0] + este / (111.32 * Math.cos(en[1] * R))).toFixed(5), +(en[1] + norte / 110.57).toFixed(5)];
/** Rumbo (grados desde el norte, sentido horario) de `a` hacia `b`. */
export const rumboHacia = (a, b) => {
  const este = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * R), norte = b[1] - a[1];
  return (Math.atan2(este, norte) / R + 360) % 360;
};

/**
 * Formación de un ejército de época: bloques en filas, sin apilar. El frente es perpendicular al rumbo hacia el enemigo;
 * el centro va en línea, las alas a los lados del centro, la vanguardia delante y la reserva detrás. Separación entre
 * bloques en km (por defecto 1, la de las batallas de la plantilla a zoom 12,5); cada bloque mira al enemigo.
 * unidades: [{modelo, cantidad?, posicion?: centro|ala_izquierda|ala_derecha|vanguardia|retaguardia, tamano?}]
 * Devuelve los elementos «modelo» listos para anadir_elementos.
 */
export const formacionEjercito = ({centro, rumbo, unidades, separacionKm = 1, fondoKm = 0.8, color, bando, desde = 0, hasta = null, tamano = 1.4}) => {
  const b = rumbo * R;
  // Ejes: adelante (hacia el enemigo) y derecha (mirando al enemigo).
  const ad = [Math.sin(b), Math.cos(b)], de = [Math.cos(b), -Math.sin(b)];
  const en = (x, y) => moverKm(centro, x * de[0] + y * ad[0], x * de[1] + y * ad[1]);
  const grupos = {centro: [], ala_izquierda: [], ala_derecha: [], vanguardia: [], retaguardia: []};
  const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  for (const u of unidades) {
    const n = Math.max(1, Math.min(12, u.cantidad ?? 1));
    // Rótulo de cada bloque: «Legión» con 3 bloques → «Legión I», «Legión II», «Legión III».
    for (let i = 0; i < n; i++) (grupos[u.posicion ?? 'centro'] ?? grupos.centro).push({...u, rotulo: u.rotulo ? (n > 1 ? `${u.rotulo} ${ROMANOS[i]}` : u.rotulo) : null});
  }
  // Un bloque en triplex acies (lineas: 3, legión manipular) tiene más fondo: hastati, principes y triarii.
  const triplex = (u) => (u.lineas ?? 1) >= 3;
  const s0 = separacionKm;
  const paso = (l) => (l.some(triplex) ? Math.max(s0, 1.8) : s0);
  const fila = (lista, x0, y) => lista.map((u, i) => ({u, x: x0 + (i - (lista.length - 1) / 2) * paso(lista), y}));
  // Hasta 5 bloques por fila; más, en una segunda fila detrás (escalonada medio paso).
  const filas = (lista, x0, y, sentido = -1) => {
    const out = [];
    const s = paso(lista);
    for (let f = 0; f * 5 < lista.length; f++) out.push(...fila(lista.slice(f * 5, f * 5 + 5), x0 + (f % 2) * s * 0.5, y + sentido * f * fondoKm * (lista.some(triplex) ? 2 : 1)));
    return out;
  };
  const ancho = (l) => Math.max(1, Math.min(5, l.length)) * paso(l);
  const anchoCentro = ancho(grupos.centro);
  const fondoCentro = grupos.centro.some(triplex) ? 1.2 : 0;
  const sitios = [
    ...filas(grupos.centro, 0, 0),
    ...filas(grupos.ala_izquierda, -(anchoCentro / 2 + ancho(grupos.ala_izquierda) / 2 + s0 * 0.6), 0),
    ...filas(grupos.ala_derecha, anchoCentro / 2 + ancho(grupos.ala_derecha) / 2 + s0 * 0.6, 0),
    ...filas(grupos.vanguardia, 0, fondoKm * 1.2, 1),
    ...filas(grupos.retaguardia, 0, -fondoKm * 1.4 - fondoCentro - Math.floor((grupos.centro.length - 1) / 5) * fondoKm),
  ];
  const out = [];
  for (const {u, x, y} of sitios) {
    const pieza = (dx, dy, extra = {}) => ({tipo: 'modelo', modelo: u.modelo, en: en(x + dx, y + dy), rumbo: Math.round(rumbo),
      tamano: u.tamano ?? tamano, ...(color ? {color} : {}), ...(bando ? {bando} : {}), desde, hasta, ...extra});
    // Rótulo pegado al bloque: cartela de papel de la pieza de delante (va con la pieza, no se aparta como un texto suelto).
    const rot = u.rotulo ? {texto: u.rotulo, etiqueta: 'papel', nombre: u.rotulo} : {};
    if (!triplex(u)) { out.push(pieza(0, 0, rot)); continue; }
    // Triplex acies: tres líneas a 0,45 km de fondo, los principes a medio paso (quincunce): un bloque compacto y legible.
    const k = u.tamano ?? tamano;
    const nombre = u.rotulo ?? 'Legión';
    // La cartela va en los triarii (la línea de atrás): cuelga detrás del bloque sin tapar sus líneas.
    out.push(pieza(0, 0.45, {tamano: k, nombre: `${nombre} · hastati`}), pieza(0.25, 0, {tamano: k, nombre: `${nombre} · principes`}),
      pieza(0, -0.45, {tamano: k, ...rot, nombre: `${nombre} · triarii`}));
  }
  return out;
};

/**
 * Revisa que unas piezas de ejército estén en formación y no apiladas: cualquier par a ≥ `minKm` (0,7 km), cada pieza
 * mirando a su enemigo (rumbo a ±25° del rumbo hacia `enemigo[bando]`) y, si hay alas, a los dos lados del centro.
 * Devuelve la lista de problemas (vacía si vale). La usan scripts/prueba-historia.mjs y scripts/hoja-ejercito-prompt.mjs.
 */
export const revisarFormacion = (piezas, enemigo = {}, minKm = 0.7) => {
  const mal = [];
  if (piezas.length < 2) return ['menos de dos piezas'];
  const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * R), (a[1] - b[1]) * 110.57);
  for (let i = 0; i < piezas.length; i++) for (let j = i + 1; j < piezas.length; j++) {
    const bloque = (x) => String(x.nombre ?? '').split(' · ')[1] ? String(x.nombre).split(' · ')[0] : null;
    if (bloque(piezas[i]) && bloque(piezas[i]) === bloque(piezas[j])) continue; // líneas de un mismo bloque (triplex acies)
    const d = km(piezas[i].en, piezas[j].en);
    if (d < minKm) mal.push(`apiladas: ${piezas[i].icono ?? piezas[i].modelo} y ${piezas[j].icono ?? piezas[j].modelo} a ${d.toFixed(2)} km`);
  }
  for (const p of piezas) {
    const h = enemigo[p.bando];
    if (!h) continue;
    const dif = Math.abs((((p.rumbo ?? 0) - rumboHacia(p.en, h)) % 360 + 540) % 360 - 180);
    if (dif > 25) mal.push(`${p.bando}: ${p.icono ?? p.modelo} no mira al enemigo (rumbo ${p.rumbo}, desvío ${dif.toFixed(0)}°)`);
  }
  return mal;
};

// ── Lugar reconocible (scripts/batallas-lugar.py → b.lugar) ─────────────────────────────────────────────────────────
// Suelo real alrededor del campo, rótulos de ríos, costa, pueblos y colinas, plano de situación que acerca la cámara al
// campo y globo de situación mientras se ve el campo. Idempotente: quita lo que puso antes (ids «lugar-…»).

/** Color y forma de cada clase de rótulo de lugar: discretos (sin placa, letra fina), el agua en cursiva azul. */
export const ESTILO_LUGAR = {
  rio: {color: '#2F6380', cursiva: true, mayusculas: false, espaciado: 0.04},
  mar: {color: '#2F6380', cursiva: true, mayusculas: true, espaciado: 0.3},
  marisma: {color: '#2F6380', cursiva: true, mayusculas: false, espaciado: 0.04},
  pueblo: {color: '#3E362F', cursiva: false, mayusculas: false, espaciado: 0.04},
  colina: {color: '#5A4630', cursiva: true, mayusculas: false, espaciado: 0.04},
  sitio: {color: '#3E362F', cursiva: true, mayusculas: false, espaciado: 0.04},
};
/** Rótulos de lugar que se ponen: los marcados visibles por scripts/hoja-batallas-lugar.mjs (o todos si aún no se midió). */
export const rotulosDeLugar = (b) => (b.lugar?.rotulos ?? []).filter((r) => r.visible !== false);
/** Tramos del campo (los planos de 2,5 s de la plantilla) en que se mide y se pone cada rótulo de lugar. */
export const TRAMOS_LUGAR = [[9, 11.5], [11.5, 14], [14, 16.5], [16.5, 19], [19, 21.5], [21.5, 24]];
/** Texto que acompaña al pin en el plano de situación cuando el sitio es incierto. */
export const TEXTO_APROXIMADA = 'Ubicación aproximada';

/** Aplica el lugar de la batalla `b` al proyecto `p` (16:9 o 9:16, ya montado) y lo devuelve. */
export function aplicarLugar(p, b, revisar = null) {
  const L = b.lugar;
  if (!L) return p;
  p.elementos = p.elementos.filter((e) => !String(e.id).startsWith('lugar-'));
  if (L.suelo?.img && L.suelo?.limites) p.opciones = {...p.opciones, suelo: {img: L.suelo.img, limites: L.suelo.limites}};
  const vertical = p.alto > p.ancho;
  // Ventanas posibles de cada rótulo: los tramos seguidos del campo en que se ve sin pisar las piezas (medidos en
  // pantalla por scripts/hoja-batallas-lugar.mjs --medir, por formato), de ≤ 4 s (lo máximo de un rótulo: lectura.mjs).
  // Se pone la primera; si revisar_proyecto ve que pisa otro texto (la distancia, un título de fase, otro rótulo) o no se
  // lee, se prueba la siguiente y, si ninguna vale, el rótulo no va.
  const opciones = new Map();
  rotulosDeLugar(b).forEach((r, i) => {
    const tramos = r.tramos?.[vertical ? '9x16' : '16x9'] ?? (r.tramos ? [] : TRAMOS_LUGAR.map((_, k) => k));
    const ventanas = [];
    let k = 0;
    while (k < tramos.length) {
      let j = k;
      while (j + 1 < tramos.length && tramos[j + 1] === tramos[j] + 1) j++;
      for (let q = k; q <= j; q++) {
        const desde = Math.max(9.4, TRAMOS_LUGAR[tramos[q]][0]);
        ventanas.push([desde, Math.min(TRAMOS_LUGAR[tramos[j]][1] - 0.1, desde + 4)]);
      }
      k = j + 1;
    }
    if (ventanas.length) opciones.set(`lugar-${i}`, {r, ventanas, k: 0});
  });
  const nuevos = [];
  for (const [id, {r, ventanas}] of opciones) {
    nuevos.push({id, tipo: 'texto', nombre: `Lugar: ${r.es}`, lugar: r.clase, en: r.lonlat, texto: r.es,
      tamano: r.clase === 'mar' ? 15 : 16, ...ESTILO_LUGAR[r.clase] ?? ESTILO_LUGAR.pueblo, desde: ventanas[0][0], hasta: ventanas[0][1],
      fundido: 0.4, oculto: false});
  }
  // Globo de situación en una esquina mientras se ve el campo: dónde está este trozo de tierra.
  nuevos.push({id: 'lugar-globo', tipo: 'situacion', nombre: 'Situación del campo', posicion: vertical ? 'arriba-derecha' : 'abajo-izquierda',
    paises: [], color: b.pin?.color ?? b.A?.color ?? '#B3362B', desde: 9.6, hasta: 23.8, fundido: 0.5, oculto: false});
  const pin = p.elementos.find((e) => e.tipo === 'pin' && e.estilo !== 'ficha' && e.desde >= 5 && e.desde < 6);
  // «Ubicación aproximada» junto al pin: debajo, encima o a un lado (lo que no pise la distancia ni otro texto).
  const APROX = [[0, -0.22], [0, 0.3], [-0.9, -0.1], [0.9, -0.1], [0, -0.45], [0, 0.55]];
  if (L.aproximada && pin) {
    nuevos.push({id: 'lugar-aprox', tipo: 'texto', nombre: 'Ubicación aproximada', en: [pin.en[0], +(pin.en[1] - 0.22).toFixed(4)],
      texto: TEXTO_APROXIMADA, tamano: 15, color: '#3E362F', cursiva: true, mayusculas: false, espaciado: 0.04, lugar: 'sitio',
      desde: 5.4, hasta: 7.6, fundido: 0.4, oculto: false});
  }
  p.elementos.push(...nuevos);
  // Plano de situación: el contexto (5–9 s) a escala de región (zoom ≤ 6,6: Waterloo venía a 10,8, con Bruselas al lado
  // y sin región alrededor no se sabe dónde está), quieto con el pin y la distancia hasta 7,4 s; luego la cámara se
  // acerca al campo. Al abrir el plano se conserva la composición de la plantilla: el pin queda en el mismo punto de la
  // pantalla (el centro se aleja del pin en la misma proporción) y la distancia «≈ N km» también (su punto se aleja del
  // pin igual), así no la pisa el nombre del campo. En el reel, un solo movimiento (zoom) a ≤ 1,5× por segundo (§7.3).
  const k5 = p.camara.find((k) => k.t === 5);
  const k9 = p.camara.find((k) => k.t === 9);
  const kFin = p.camara.filter((k) => k.t > 5 && k.t < 9).sort((a, c) => c.t - a.t)[0];
  if (k5 && k9 && kFin && pin) {
    const SITUACION = 6.6;
    k5.plantilla ??= {zoom: k5.zoom, centro: [...k5.centro]};
    const z0 = k5.plantilla.zoom, z = Math.min(z0, SITUACION), f = 2 ** (z0 - z);
    const lejos = (q, c, k) => [+(c[0] + (q[0] - c[0]) * k).toFixed(5), +(c[1] + (q[1] - c[1]) * k).toFixed(5)];
    Object.assign(k5, {zoom: z, centro: lejos(k5.plantilla.centro, pin.en, f)});
    for (const e of p.elementos) {
      if (e.tipo !== 'texto' || e.lugar || !(e.desde >= 5 && e.desde < 6) || !Array.isArray(e.en)) continue;
      e.enPlantilla ??= [...e.en];
      e.en = lejos(e.enPlantilla, pin.en, f);
      // En 16:9 la cámara se va al campo desde 7,4 s: la distancia se despide antes de que salga del cuadro.
      e.hastaPlantilla ??= e.hasta;
      e.hasta = vertical ? e.hastaPlantilla : Math.min(e.hastaPlantilla ?? 9, 8.1);
    }
    kFin.plantilla ??= {zoom: kFin.zoom, centro: [...kFin.centro], rumbo: kFin.rumbo, inclinacion: kFin.inclinacion};
    // El paneo de la plantilla, a la nueva escala (mismo recorrido en pantalla).
    const finPaneo = {centro: lejos(kFin.plantilla.centro, pin.en, f), zoom: z, rumbo: kFin.plantilla.rumbo, inclinacion: kFin.plantilla.inclinacion};
    p.camara = p.camara.filter((k) => !(k.t > 5 && k.t < 9) || k === kFin);
    if (vertical) {
      // Reel: un solo movimiento por plano y ≤ 1,5× de zoom por segundo (§7.3–7.5): el paneo de la plantilla tal cual;
      // el acercamiento al campo es el corte de los 9 s.
      Object.assign(kFin, finPaneo);
    } else {
      p.camara.push({...JSON.parse(JSON.stringify(k5)), ...finPaneo, id: 'lugar-quieto', t: 7.6, plano: undefined, corte: false, plantilla: undefined});
      // Primero se lleva el campo al centro (sin apenas zoom) y luego se acerca: con centro y zoom a la vez el campo se
      // salía del cuadro a mitad de camino (el centro va en línea recta, el zoom crece exponencial).
      p.camara.push({...JSON.parse(JSON.stringify(k5)), id: 'lugar-centro', t: 8.3, centro: [...k9.centro], zoom: +(z + 0.8).toFixed(3),
        rumbo: k9.rumbo ?? 0, inclinacion: k9.inclinacion, plano: undefined, corte: false, plantilla: undefined});
      Object.assign(kFin, {centro: [...k9.centro], zoom: +(k9.zoom - 1.2).toFixed(3), rumbo: k9.rumbo ?? 0, inclinacion: k9.inclinacion});
    }
    p.camara = p.camara.map((k) => JSON.parse(JSON.stringify(k))).sort((a, c) => a.t - c.t);
  }
  // En el acercamiento (7,6–9 s) el mapa del año pierde el relleno de los bandos: si no, el plano acababa en un rojo
  // liso sin nada; así aparece el suelo real antes de cortar al campo.
  const epocas = p.elementos.filter((e) => e.tipo === 'epoca').sort((a, c) => a.desde - c.desde);
  if (epocas.length >= 2 && epocas[0].desde === 0 && epocas[1].desde > 7 && epocas[1].desde <= 9) {
    epocas[0].hasta = 7.6;
    epocas[1].desde = 7.4;
  }
  // Y los bandos pintados (elementos «pais» del contexto) también se apagan antes del acercamiento.
  for (const e of p.elementos) {
    if (e.tipo === 'pais' && e.desde < 5 && e.hasta != null && e.hasta > 7 && e.hasta <= 9.5) Object.assign(e, {hasta: 7.2, fundido: Math.min(e.fundido ?? 0.6, 0.6)});
  }
  // Créditos: de dónde sale el lugar (y que el sitio es aproximado).
  const extra = ['suelo ESA WorldCover 2021', 'lugares OpenStreetMap', ...(L.aproximada ? ['ubicación aproximada'] : [])];
  const partes = String(p.fuente ?? '').split(' · ').filter((x) => x && !/^(suelo ESA|lugares OpenStreetMap|ubicación aproximada)/.test(x));
  p.fuente = [...partes, ...extra].join(' · ');
  // Revisión (revisar_proyecto): ningún rótulo de lugar puede pisar otro texto ni quedar sin leerse.
  if (revisar) {
    for (let vuelta = 0; vuelta < 60; vuelta++) {
      const fallos = revisar(p);
      const malos = p.elementos.filter((e) => String(e.id).startsWith('lugar-') && e.tipo === 'texto' && fallos.some((f) => f.includes(`«${e.texto}»`)));
      if (!malos.length) break;
      const e = malos[0];
      if (e.id === 'lugar-aprox') {
        const k = (e.intento ?? 0) + 1;
        if (k >= APROX.length) { p.elementos = p.elementos.filter((x) => x !== e); continue; }
        Object.assign(e, {intento: k, en: [+(pin.en[0] + APROX[k][0]).toFixed(4), +(pin.en[1] + APROX[k][1]).toFixed(4)]});
        continue;
      }
      const o = opciones.get(e.id);
      o.k++;
      if (o.k >= o.ventanas.length) p.elementos = p.elementos.filter((x) => x !== e);
      else Object.assign(e, {desde: o.ventanas[o.k][0], hasta: o.ventanas[o.k][1]});
    }
    for (const e of p.elementos) delete e.intento;
    // Reel: abrir el plano de situación desplaza el centro del sujeto (la ruta desde la capital no se escala); se
    // corrige el centro de la cámara de 5–9 s hasta que el sujeto vuelve a su sitio (x 540, y 760; planos-cine.mjs).
    // Búsqueda sencilla (descenso por coordenadas): se prueba mover el centro de 5–9 s al este/oeste/norte/sur y se
    // queda lo que acerca el sujeto a su sitio, con pasos que se reducen a la mitad.
    const ctx = p.camara.filter((k) => k.t >= 5 && k.t < 9);
    const desvio = () => {
      const m = revisar(p).map((f) => /plano \d+ \(5–9 s\): el sujeto .* centrado en x (-?\d+), y (-?\d+)/.exec(f)).find(Boolean);
      return m ? Math.hypot(Number(m[1]) - 540, (Number(m[2]) - 760) * 0.75) : 0;
    };
    const mover = (dl, df) => { for (const k of ctx) k.centro = [+(k.centro[0] + dl).toFixed(5), +(k.centro[1] + df).toFixed(5)]; };
    let d = vertical && ctx.length ? desvio() : 0;
    for (let paso = ctx.length ? 120 * 360 / (512 * 2 ** ctx[0].zoom) : 0; d > 0 && paso > 1e-4; paso /= 2) {
      let mejor = true;
      while (mejor && d > 0) {
        mejor = false;
        for (const [a, c] of [[paso, 0], [-paso, 0], [0, paso * 0.7], [0, -paso * 0.7]]) {
          mover(a, c);
          const d2 = desvio();
          if (d2 < d) { d = d2; mejor = true; break; }
          mover(-a, -c);
        }
      }
    }
  }
  return p;
}
