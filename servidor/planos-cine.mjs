// Motor de cámara cinematográfica: biblioteca de planos con nombre y reglas de cámara del reel 9:16.
//
// Una sola copia, en JavaScript sin dependencias, para todos: el director (servidor/direccion.mjs → planos_de_camara del
// conector MCP y del chat), el editor (src/main.ts, inspector de la toma: «Plano de cine»), el cambio de formato
// (src/proyecto.ts → cambiarFormato y la herramienta cambiar_formato), el generador de la galería
// (scripts/escenarios/generar.mjs) y el revisor (servidor/mcp.mjs → revisarProyecto). Tipos en planos-cine.d.mts.
//
// Planos (docs/REELS-ESPECIFICACION.md §7; parámetros de lenguaje de cine en docs/REELS-CINE.md cuando exista):
//   plano_general  sitúa el lugar entero y se acerca despacio (un movimiento: zoom).
//   plano_medio    más cerca (+1 nivel) con un travelling lateral (un movimiento: paneo).
//   detalle        muy cerca (+2 niveles) con un acercamiento lento (zoom).
//   cenital        en planta (0° de inclinación), acercamiento lento (zoom) o giro (movimiento: 'giro').
//   orbita         gira alrededor del sujeto sin acercarse (giro).
//   zoom_in        acercamiento marcado hacia el sujeto, a la velocidad máxima de la especificación como mucho (zoom).
//   zoom_out       alejamiento marcado desde el sujeto (zoom).
//   rack_focus     cámara quieta y cambio de foco (profundidad de campo): la franja nítida pasa del fondo al sujeto.
//
// Reglas del reel (§7): sujeto centrado en y = 760 de 1920 y x = 540 (centro óptico: src/camara.ts lo pinta ahí con un
// desplazamiento de lente), ocupando como mucho el 85 % del ancho útil; un solo movimiento por plano; curva ease-in-out
// cúbica ('suave') en todo movimiento; zoom ≤ 1,5× por segundo y paneo ≤ 270 px/s (25 % del ancho) en el pico; planos
// de 2,5–4 s (2–4,5 tolerado); inclinación ≤ 55° en el atlas (los rótulos de la franja B no se deforman).
import {aMerc, anchoRef as anchoRefDe, cabe, cajaPts, centrar, deMerc, desfaseOptico, esFormatoReel, fraccionCentroOptico, fueraDeZona,
  planosDe, proyectar, puntosDe, vistaEnPlano, zonaUtil} from './reencuadre.mjs';

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = (g) => (g * Math.PI) / 180;
const normAng = (a) => {
  const r = ((((a + 180) % 360) + 360) % 360) - 180;
  return r === -180 ? 180 : r;
};

/** Reglas de cámara del reel (§7 y §8, px de un cuadro de 1080×1920). */
export const REEL = {
  centroX: 540,
  centroY: 760,
  toleranciaX: 60, // §8 #14
  toleranciaY: 80,
  zoomMaxSeg: Math.log2(1.5), // §7.3: 1,5× por segundo = 0,585 niveles/s (pico)
  paneoMaxSeg: 270, // §7.4: 25 % del ancho por segundo (pico)
  giroMaxSeg: 8, // [D] sin cifra en la especificación: más rápido marea en un móvil
  duracionMin: 2, // §7.6 y §8 #10
  duracionMax: 4.5,
  duracionIdeal: 3,
  inclinacionMax: 55, // §7.9
  inclinacionMinAtlas: 50, // por debajo el atlas parece un mapa plano (salvo el plano cenital, en planta a propósito)
  // Cuánto movimiento cuenta como «un movimiento» (por plano): por debajo es ruido de redondeo.
  umbral: {zoom: 0.05, paneo: 30, giro: 3, inclinacion: 1.5, foco: 0.04},
  // Ritmos mínimos para que el movimiento se vea en un plano de 3 s [D].
  minimo: {zoom: 0.06, paneo: 40, giro: 2},
  gancho: 2, // §7.7: título y cambio visual antes de 2 s
};

/**
 * Plano con el globo terráqueo a la vista (opción globo y zoom < 3): la proyección plana del revisor no vale ahí (como
 * esGlobo de reencuadre.mjs): no se centra ni se encaja nada; solo se le dan las reglas de movimiento.
 */
const esGlobo = (p, pl) => Boolean(p.opciones?.globo) && pl.some((k) => k.zoom < 3);

/** Pico de velocidad de cada curva respecto a su media (como PICO de direccion.mjs). */
const PICO = {lineal: 1, crucero: 1.25, suave: 1.5, entrada: 3, salida: 3};
/** Media máxima para que el pico de una curva 'suave' no pase del límite. */
const mediaMax = (pico) => pico / PICO.suave;

/**
 * Biblioteca de planos con nombre: lo que enseña cada uno y su único movimiento. Parámetros del reel según la tabla de
 * docs/REELS-CINE.md §3 (criterio [C] de esa guía, por debajo de los límites de la especificación): `desfaseZoom` es el
 * zoom relativo Z de la guía en niveles respecto al plano general (Z 1,25 → log2 1,25 = 0,32), `empuje` el factor de
 * escala del movimiento en todo el plano (1,08 = empuje del 8 %) y `duracion` la del reel por defecto.
 * Desviación consciente: la guía pide 0–20° de inclinación en el plano general y 15–35° en el medio; en el atlas se queda
 * en 50–55° (por debajo el relieve se ve como un mapa plano, ver CAMARA.inclinacionMinAtlas); el plano cenital sí va a 0°.
 */
export const PLANOS_CINE = {
  plano_general: {nombre: 'Plano general', movimiento: 'zoom', desfaseZoom: 0, empuje: 1.08, duracion: 3.5,
    que: 'Sitúa: el lugar entero y un empuje lento (8 %).'},
  plano_medio: {nombre: 'Plano medio', movimiento: 'paneo', desfaseZoom: Math.log2(1.25), duracion: 3,
    que: 'Más cerca (×1,25), con una panorámica corta que acompaña (≤ 150 px/s).'},
  detalle: {nombre: 'Detalle', movimiento: 'zoom', desfaseZoom: Math.log2(1.8), empuje: 2.4 / 1.8, duracion: 3,
    que: 'Muy cerca (×1,8): una base, un estrecho, una ciudad; empuje del 33 %.'},
  cenital: {nombre: 'Cenital', movimiento: 'zoom', desfaseZoom: 0, empuje: 1.2, duracion: 3.5,
    que: 'En planta (0°), geometría pura: frentes, áreas, rutas; empuje del 20 % o giro (movimiento: "giro").'},
  orbita: {nombre: 'Órbita', movimiento: 'giro', desfaseZoom: Math.log2(1.25), duracion: 4,
    que: 'Gira alrededor del sujeto sin acercarse (≈ 20–25° en el plano, ≤ 8°/s); una por reel.'},
  zoom_in: {nombre: 'Zoom in', movimiento: 'zoom', desfaseZoom: 0, empuje: 1.6, duracion: 3.5,
    que: 'Del contexto al foco (×1,6 en el plano, ≤ 1,3× por segundo).'},
  zoom_out: {nombre: 'Zoom out', movimiento: 'zoom', desfaseZoom: Math.log2(1.8), empuje: 1 / 1.8, duracion: 3.5,
    que: 'Del lugar al sistema: revela la escala (de ×1,8 a ×1).'},
  rack_focus: {nombre: 'Cambio de foco', movimiento: 'foco', desfaseZoom: Math.log2(1.3), duracion: 3,
    que: 'Cámara quieta; la franja nítida pasa del fondo al sujeto entre el 40 y el 70 % del plano.'},
};
export const TIPOS_CINE = Object.keys(PLANOS_CINE);

/** Ritmos por defecto de cada formato: el reel, más vivo; el horizontal, el de CaspianReport. */
const RITMO = {
  // Apertura 1,4: con el desenfoque 0,6 del atlas da σ ≈ 8 px en 1920 de alto fuera de la franja (REELS-CINE §3: «A: 0 → 8»).
  reel: {duracion: 3, zoomLento: 0.08, zoomFuerte: 0.33, paneo: 70, giro: 5, apertura: 1.4},
  horizontal: {duracion: 5, zoomLento: 0.045, zoomFuerte: 0.15, paneo: 0.038 * 1080, giro: 1.2, apertura: 2.2},
};

/** Foco con nombre → fracción del alto del cuadro (0 arriba, 1 abajo) donde cae la franja nítida. */
export const focoDe = (f, ancho, alto) => {
  if (typeof f === 'number' && Number.isFinite(f)) return limitar(f, 0.05, 0.95);
  const centro = fraccionCentroOptico(ancho, alto);
  if (f === 'fondo' || f === 'lejos') return 0.18;
  if (f === 'primer_plano' || f === 'cerca') return 0.78;
  return centro; // 'sujeto' y por defecto: el centro óptico
};

/**
 * Centro y zoom que encuadran unos puntos (el sujeto) ocupando `ocupa` del ancho útil (0,55–0,85 en el reel; §7.1).
 * Aproximación en planta (a la altura del centro óptico la escala de la perspectiva es 1).
 */
export const encuadrarSujeto = (puntos, {ancho = 1080, alto = 1920, ocupa = 0.7, inclinacion = 55} = {}) => {
  const ms = puntos.map(aMerc);
  const xs = ms.map((m) => m[0]), ys = ms.map((m) => m[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const centro = deMerc([(x0 + x1) / 2, (y0 + y1) / 2]).map(r5);
  const W = anchoRefDe(ancho, alto);
  const reel = esFormatoReel(ancho, alto);
  const anchoUtil = reel ? (840 / 1080) * W : 0.8 * W;
  const altoUtil = reel ? (580 / 1920) * 540 : 0.7 * 540;
  const zw = x1 > x0 ? Math.log2((ocupa * anchoUtil) / ((x1 - x0) * 512)) : 99;
  const zh = y1 > y0 ? Math.log2((0.9 * altoUtil) / ((y1 - y0) * 512 * Math.cos(rad(inclinacion)))) : 99;
  const zoom = Math.min(zw, zh);
  return {centro, zoom: zoom < 90 ? r3(limitar(zoom, 0.5, 16)) : null};
};

const toma = (t, centro, zoom, rumbo, inclinacion, curva = 'suave', extra = {}) => ({t: r2(t), centro: centro.map(r5), zoom: r3(zoom),
  rumbo: r2(normAng(rumbo)), inclinacion: r1(inclinacion), curva, vuelo: false, ...extra});

/** Mueve un punto `px` px de pantalla (del encuadre de referencia) en la dirección `dir` (grados del mapa) a zoom z. */
const desplazar = (c, px, dir, z) => {
  const [x, y] = aMerc(c);
  const k = 512 * 2 ** z;
  return deMerc([x + (Math.sin(rad(dir)) * px) / k, y - (Math.cos(rad(dir)) * px) / k]);
};

/**
 * Convierte un plano con nombre en tomas de cámara. pl: {tipo, desde, duracion, centro | lugar | sujeto, zoom, rumbo,
 * inclinacion, y según el tipo: zoom_final | factor (zoom_in/out), velocidad (orbita °/s; plano_medio px/s de 1080),
 * direccion (plano_medio, grados del mapa), movimiento ('zoom' | 'giro', cenital), foco_inicio / foco_final ('fondo',
 * 'sujeto', 'primer_plano' o 0–1) y apertura (rack_focus)}. ctx: {resolverLugar, atlas, vertical, anchoRef, ancho, alto}.
 * Devuelve {d, kfs, notas}. La primera toma lleva `plano: tipo` (el editor y el revisor lo leen).
 */
export const generarPlanoCine = (pl, ctx = {}) => {
  const def = PLANOS_CINE[pl.tipo];
  if (!def) throw new Error(`Plano de cine desconocido: ${pl.tipo} (${TIPOS_CINE.join(', ')}).`);
  const [ancho, alto] = ctx.ancho && ctx.alto ? [ctx.ancho, ctx.alto] : ctx.vertical ? [1080, 1920] : [1920, 1080];
  const reel = esFormatoReel(ancho, alto);
  const R = reel ? RITMO.reel : RITMO.horizontal;
  const W = ctx.anchoRef ?? anchoRefDe(ancho, alto);
  const notas = [];
  const t0 = pl.desde ?? 0;
  const d = Math.max(0.5, pl.duracion ?? (reel ? def.duracion : R.duracion));
  if (reel && (d < REEL.duracionMin || d > REEL.duracionMax)) {
    notas.push(`${pl.tipo} en ${t0} s: ${d} s de plano; en el reel van de 2,5 a 4 s (§7.6). Pártelo o acórtalo.`);
  }
  const lugar = (q) => ctx.resolverLugar(q);
  let centro = pl.centro ?? (pl.lugar ? lugar(pl.lugar).centro : null);
  let zBase = pl.zoom ?? null;
  const incPorDefecto = reel ? REEL.inclinacionMax : 58;
  let inc = pl.tipo === 'cenital' ? (pl.inclinacion ?? 0) : (pl.inclinacion ?? incPorDefecto);
  if (pl.tipo !== 'cenital') {
    if (reel && inc > REEL.inclinacionMax) {
      notas.push(`${pl.tipo} en ${t0} s: inclinación ${inc}° → ${REEL.inclinacionMax}° (en el reel, como mucho 55°: §7.9).`);
      inc = REEL.inclinacionMax;
    }
    if (ctx.atlas !== false && inc < REEL.inclinacionMinAtlas) inc = REEL.inclinacionMinAtlas;
  }
  if (Array.isArray(pl.sujeto) && pl.sujeto.length) {
    const pts = pl.sujeto.map((q) => (Array.isArray(q) ? q : lugar(q).centro));
    const e = encuadrarSujeto(pts, {ancho, alto, ocupa: pl.ocupa ?? 0.7, inclinacion: inc});
    centro ??= e.centro;
    if (zBase == null && e.zoom != null) zBase = e.zoom;
  }
  if (!centro) throw new Error(`El plano "${pl.tipo}" necesita lugar, centro o sujeto.`);
  if (zBase == null) zBase = (pl.lugar ? lugar(pl.lugar).zoom : 5) + def.desfaseZoom;
  const rumbo = normAng(pl.rumbo ?? 0);
  const extra = {plano: pl.tipo};
  const fin = t0 + d;
  // Velocidad media máxima con la curva ease-in-out (pico 1,5× la media).
  const zoomMedioMax = mediaMax(REEL.zoomMaxSeg);
  const paneoMedioMax = mediaMax(REEL.paneoMaxSeg);
  const limitarZoom = (dz) => {
    const max = zoomMedioMax * d * 0.995; // margen para el redondeo de las tomas
    if (Math.abs(dz) > max + 1e-9) {
      notas.push(`${pl.tipo} en ${t0} s: ${r2(Math.abs(dz))} niveles en ${d} s pasan de 1,5× por segundo (§7.3); lo dejo en ${r2(max)}.`);
      return Math.sign(dz) * max;
    }
    return dz;
  };
  let kfs;
  const mov = pl.tipo === 'cenital' && pl.movimiento === 'giro' ? 'giro' : def.movimiento;
  if (pl.tipo === 'rack_focus') {
    const fa = focoDe(pl.foco_inicio ?? 'fondo', ancho, alto);
    const fb = focoDe(pl.foco_final ?? 'sujeto', ancho, alto);
    const apertura = limitar(pl.apertura ?? R.apertura, 1, 4);
    // El cruce de foco va del 40 al 70 % del plano (REELS-CINE §3): se ve dónde estaba la nitidez y adónde llega.
    kfs = [toma(t0, centro, zBase, rumbo, inc, 'suave', {...extra, foco: r3(fa), apertura}),
      toma(t0 + 0.4 * d, centro, zBase, rumbo, inc, 'suave', {foco: r3(fa), apertura}),
      toma(t0 + 0.7 * d, centro, zBase, rumbo, inc, 'suave', {foco: r3(fb), apertura}),
      toma(fin, centro, zBase, rumbo, inc, 'suave', {foco: r3(fb), apertura})];
  } else if (mov === 'zoom') {
    const fuerte = pl.tipo === 'zoom_in' || pl.tipo === 'zoom_out';
    const signo = pl.tipo === 'zoom_out' ? -1 : 1;
    let dz = pl.zoom_final != null ? pl.zoom_final - zBase : pl.factor ? signo * Math.log2(Math.abs(pl.factor))
      : reel && def.empuje ? Math.log2(def.empuje) : signo * (fuerte ? R.zoomFuerte : R.zoomLento) * d;
    dz = limitarZoom(dz);
    const zIni = zBase; // el zoom del plano es el de partida (en zoom_out, el del detalle del que sale)
    kfs = [toma(t0, centro, zIni, rumbo, inc, 'suave', extra), toma(fin, centro, zIni + dz, rumbo, inc, 'suave')];
  } else if (mov === 'paneo') {
    // Travelling: el sujeto queda centrado a mitad del plano (de −recorrido/2 a +recorrido/2).
    const vel = Math.min(Math.abs(pl.velocidad ?? R.paneo), paneoMedioMax);
    if (pl.velocidad && Math.abs(pl.velocidad) > paneoMedioMax) notas.push(`${pl.tipo} en ${t0} s: paneo de ${pl.velocidad} px/s → ${r1(paneoMedioMax)} (pico ≤ 270 px/s, §7.4).`);
    const dir = pl.direccion ?? rumbo + 90;
    const px = (vel * d * W) / 1080; // px del encuadre de referencia
    kfs = [toma(t0, desplazar(centro, -px / 2, dir, zBase), zBase, rumbo, inc, 'suave', extra),
      toma(fin, desplazar(centro, px / 2, dir, zBase), zBase, rumbo, inc, 'suave')];
  } else {
    let vel = pl.velocidad ?? R.giro;
    if (Math.abs(vel) > REEL.giroMaxSeg / PICO.suave) {
      notas.push(`${pl.tipo} en ${t0} s: giro de ${Math.abs(vel)}°/s → ${r1(REEL.giroMaxSeg / PICO.suave)} (pico ≤ ${REEL.giroMaxSeg}°/s).`);
      vel = Math.sign(vel) * (REEL.giroMaxSeg / PICO.suave);
    }
    // Tramos de 60° como mucho: el editor interpola el rumbo por el camino corto.
    const pasos = Math.max(1, Math.ceil(Math.abs(vel * d) / 60));
    kfs = [];
    for (let k = 0; k <= pasos; k++) kfs.push(toma(t0 + (d * k) / pasos, centro, zBase, rumbo + vel * (d * k) / pasos, inc, 'suave', k ? {} : extra));
  }
  return {d, kfs, notas};
};

// ── Medida de los planos (revisor y adaptador) ─────────────────────────────────────────────────────────────────

/** Distancia en px de 1080 entre dos centros a zoom z en un formato de ancho de referencia W. */
const paneoPx = (a, b, z, W) => {
  const [ax, ay] = aMerc(a);
  const [bx, by] = aMerc(b);
  let dx = bx - ax;
  if (Math.abs(dx) > 0.5) dx -= Math.sign(dx);
  return Math.hypot(dx, by - ay) * 512 * 2 ** z * (1080 / W);
};

/** Fin de cada plano: el corte siguiente o el final de la pieza. */
const finesDe = (planos, duracion) => planos.map((pl, i) => (i + 1 < planos.length ? planos[i + 1][0].t : Math.max(pl[pl.length - 1].t, duracion)));

/**
 * Movimientos de un plano: cuánto cambian zoom, centro (paneo, px de 1080), rumbo, inclinación y foco de la primera a la
 * última toma, y los picos de velocidad (la media de cada tramo por el pico de su curva).
 */
export const medirPlano = (pl, W) => {
  const a = pl[0], b = pl[pl.length - 1];
  const zMax = Math.max(...pl.map((k) => k.zoom));
  const total = {
    zoom: b.zoom - a.zoom,
    paneo: paneoPx(a.centro, b.centro, zMax, W),
    giro: normAng((b.rumbo ?? 0) - (a.rumbo ?? 0)),
    inclinacion: (b.inclinacion ?? 0) - (a.inclinacion ?? 0),
    foco: (b.foco ?? a.foco ?? 0.5) - (a.foco ?? 0.5),
  };
  const pico = {zoom: 0, paneo: 0, giro: 0};
  let recorrido = {zoom: 0, paneo: 0, giro: 0, inclinacion: 0, foco: 0};
  for (let i = 1; i < pl.length; i++) {
    const p = pl[i - 1], q = pl[i];
    const dt = Math.max(0.01, q.t - p.t);
    const k = PICO[q.curva] ?? PICO.suave;
    const dz = Math.abs(q.zoom - p.zoom);
    const dc = paneoPx(p.centro, q.centro, Math.max(p.zoom, q.zoom), W);
    const dr = Math.abs(normAng((q.rumbo ?? 0) - (p.rumbo ?? 0)));
    if (!q.vuelo) {
      pico.zoom = Math.max(pico.zoom, (dz / dt) * k);
      pico.paneo = Math.max(pico.paneo, (dc / dt) * k);
      pico.giro = Math.max(pico.giro, (dr / dt) * k);
    }
    recorrido = {zoom: recorrido.zoom + dz, paneo: recorrido.paneo + dc, giro: recorrido.giro + dr,
      inclinacion: recorrido.inclinacion + Math.abs((q.inclinacion ?? 0) - (p.inclinacion ?? 0)),
      foco: recorrido.foco + Math.abs((q.foco ?? p.foco ?? 0.5) - (p.foco ?? 0.5))};
  }
  const U = REEL.umbral;
  const movimientos = [];
  if (recorrido.zoom > U.zoom) movimientos.push('zoom');
  if (recorrido.paneo > U.paneo) movimientos.push('paneo');
  if (recorrido.giro > U.giro) movimientos.push('giro');
  if (recorrido.inclinacion > U.inclinacion) movimientos.push('inclinación');
  if (recorrido.foco > U.foco) movimientos.push('foco');
  return {total, recorrido, pico, movimientos};
};

/** Movimiento dominante de un plano (para reducirlo a uno): el que más se ve, normalizado por lo que ya se nota. */
const dominante = (m) => {
  const n = {zoom: Math.abs(m.recorrido.zoom) / 0.25, paneo: m.recorrido.paneo / 80, giro: m.recorrido.giro / 6};
  const [mejor, v] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return v < 0.2 ? 'zoom' : mejor;
};

/**
 * Puntos del sujeto de un plano [t0, t1) en el proyecto p (con su propia cámara y formato): las piezas y textos que entran
 * en el plano (su `desde` cae en él: lo que el plano cuenta) y que se ven en el cuadro (con un margen del 15 %) en algún
 * momento del plano. Vacío si el plano no estrena ninguna pieza (entonces el sujeto es el centro de la cámara).
 */
export const sujetoDePlano = (p, t0, t1, lugarPais = null, camara = p.camara, vivas = false) => {
  const W = anchoRefDe(p.ancho, p.alto);
  const dy = desfaseOptico(p.ancho, p.alto);
  const planos = planosDe(camara);
  const vistaEn = (t) => {
    let pl = planos[0];
    for (const q of planos) if (q[0].t <= t + 1e-6) pl = q;
    return pl ? vistaEnPlano(pl, t) : null;
  };
  const ts = [t0 + 0.15 * (t1 - t0), (t0 + t1) / 2, t1 - 0.15 * (t1 - t0)];
  const pts = [];
  for (const e of p.elementos ?? []) {
    // Un país resaltado no es el sujeto por el punto de su nombre (el de Rusia cae en Siberia, el de China en Sichuan:
    // centrarlos abría el plano tres niveles): sin piezas, el sujeto es el centro de la cámara, que ya va en y = 760.
    if (e.oculto || ['leyenda', 'titulo', 'fecha', 'epoca', 'pais'].includes(e.tipo)) continue;
    // Una pieza que vuelve porque un rótulo la nombra (vida-guion.mjs, objetosConSuRotulo) no es lo que el plano encuadra.
    if (e.vuelve) continue;
    // Rótulos de lugar (ríos, pueblos, colinas: servidor/batallas.mjs, aplicarLugar) son el mapa, no el sujeto del plano.
    if (e.tipo === 'texto' && e.lugar) continue;
    const desde = e.desde ?? 0;
    // vivas: también las piezas que siguen de un plano anterior (un corte de ritmo sobre la misma flota).
    if ((!vivas && desde < t0 - 0.3) || desde >= t1 - 0.3 || (vivas && e.hasta != null && e.hasta <= t0 + 0.3)) continue;
    for (const q of puntosDe(e, lugarPais)) {
      const visto = ts.some((t) => {
        if (t < desde) return false;
        const v = vistaEn(t);
        const s = v && proyectar(v, q, dy);
        return s && Math.abs(s.x) <= 0.5 * W * 1.15 && Math.abs(s.y) <= 0.5 * 540 * 1.15;
      });
      if (visto) pts.push({en: [q[0], q[1]], id: e.id, ...(e.tipo === 'texto' ? {texto: true} : {})});
    }
  }
  return pts;
};

/** Centro de la caja del sujeto en px de 1080×1920 a mitad del plano (null si no hay sujeto o queda detrás del horizonte). */
export const centroDelSujeto = (p, pl, t0, t1, pts) => {
  if (!pts.length) return null;
  const W = anchoRefDe(p.ancho, p.alto);
  const c = cajaPts(vistaEnPlano(pl, (t0 + t1) / 2), pts, desfaseOptico(p.ancho, p.alto));
  if (!c) return null;
  const k = 1080 / W;
  return {x: 540 + ((c[0] + c[2]) / 2) * k, y: 960 + ((c[1] + c[3]) / 2) * k, ancho: (c[2] - c[0]) * k, alto: (c[3] - c[1]) * k};
};

/**
 * Zona de interés de un plano del reel: los nombres de los países resaltados (≥ 3, una región: unas elecciones, una
 * alianza) que se ven a mitad del plano. Devuelve {n, y, alto, abajo} en px de 1080×1920 (null si no hay región).
 * Elecciones europeas 9:16 (20-10): el sujeto (un rótulo) iba en y 760 pero Europa quedaba arriba y media pantalla
 * era norte de África: el encuadre de la zona de interés tiene que ir centrado en vertical, no solo su rótulo.
 */
export const regionDePlano = (p, pl, t0, t1, lugarPais = null) => {
  if (!lugarPais) return null;
  const W = anchoRefDe(p.ancho, p.alto), dy = desfaseOptico(p.ancho, p.alto), k = 1080 / W;
  const v = vistaEnPlano(pl, (t0 + t1) / 2);
  const ys = [];
  const vistos = new Set();
  // Zona resaltada con su forma (lugarPais.zona, si el que llama la sabe: países de hoy y entidades de una época): se
  // mide lo que ocupa en cuadro, no solo el punto del nombre. Con ella cuenta cualquier zona (un imperio solo), no solo
  // ≥ 3 países (docs/APRENDIZAJES.md, regla 12; épocas 9:16, 20-10: el Imperio aqueménida arriba y medio cuadro vacío).
  const zona = typeof lugarPais.zona === 'function' ? lugarPais.zona : null;
  let conForma = 0;
  let altoForma = 0;
  // Centroide de área de lo que se ve de las zonas con forma (puntos de rejilla con peso): dónde se concentra la zona.
  let masaY = 0, masaP = 0, geoX = 0, geoY = 0;
  for (const e of p.elementos ?? []) {
    if (e.tipo !== 'pais' || e.oculto || (e.epoca != null && !zona)) continue;
    if (!((e.desde ?? 0) < t1 - 0.3 && (e.hasta == null || e.hasta > t0 + 0.3))) continue;
    const iso = e.iso ?? e.pais;
    const clave = `${iso}|${e.epoca ?? ''}`;
    if (vistos.has(clave)) continue;
    const forma = zona?.(iso, e);
    const yy = [];
    if (forma?.length) {
      for (const q of forma) {
        const s = proyectar(v, q, dy);
        if (s && Math.abs(s.x) <= W / 2 && Math.abs(s.y * k) <= 960) {
          yy.push(960 + s.y * k);
          if (q.peso) { masaY += q.peso * (960 + s.y * k); masaP += q.peso; geoX += q.peso * q[0]; geoY += q.peso * q[1]; }
        }
      }
      // Un país de hoy casi fuera de cuadro (o muy pequeño) sin forma visible sigue contando por el punto de su nombre.
      if (yy.length < 2 && e.epoca != null) continue;
    }
    if (forma?.length && yy.length >= 2) {
      vistos.add(clave);
      conForma++;
      altoForma = Math.max(altoForma, Math.max(...yy) - Math.min(...yy));
      ys.push(...yy);
      continue;
    }
    if (e.epoca != null) continue;
    const q = lugarPais(iso);
    const s = Array.isArray(q) && proyectar(v, q, dy);
    if (!s || Math.abs(s.x) > W / 2 || Math.abs(s.y) > 270) continue;
    vistos.add(clave);
    ys.push(960 + s.y * k);
  }
  // Una zona con forma cuenta si ocupa algo de verdad (≥ 300 px de alto en cuadro); sin forma, ≥ 3 países, como antes.
  if (vistos.size < 3 && !(conForma && altoForma >= 300)) return null;
  const [a, b] = [Math.min(...ys), Math.max(...ys)];
  const masa = masaP > 0 ? {y: masaY / masaP, punto: [geoX / masaP, geoY / masaP]} : null;
  return {n: vistos.size, y: (a + b) / 2, alto: b - a, abajo: b, forma: conForma > 0, masa};
};

/**
 * ¿La región es contexto de las piezas del plano? Sí si estrena piezas o si siguen en cuadro las de un plano anterior
 * (Ormuz 9:16, 24-10: un corte de ritmo sobre la flota; centrar Arabia Saudí la sacaba de la zona útil).
 */
export const regionEsContexto = (p, pl, t0, t1, lugarPais) => sujetoDePlano(p, t0, t1, lugarPais, p.camara, true).length > 0;

/**
 * Aviso de encuadre de la región (null si cumple): su centro en y 760 ± 180 y, si es una franja estrecha (< 200 px de
 * alto), que no acabe por encima de y 900 (la mitad de abajo sería relleno: mar o tierra que no cuenta nada).
 */
export const avisoRegion = (r, conSujeto = false) => {
  if (!r) return null;
  const nombre = `la zona de interés (${r.n} ${r.n === 1 ? 'zona resaltada' : 'zonas resaltadas'})`;
  // Con forma, dónde se concentra (centroide de área), aunque la zona llene el cuadro de arriba abajo: China arriba con
  // Hainán abajo medía de extremo a extremo 1160 px y pasaba con media pantalla de mar (mar-china-meridional, plano 1).
  if (!conSujeto && r.masa && Math.abs(r.masa.y - REEL.centroY) > 180) {
    return `${nombre} se concentra en y ${Math.round(r.masa.y)} (centroide de área); va en y 760 ± 180`;
  }
  if (r.alto > 0.6 * 1920) return null;
  // Con un sujeto propio (lo que estrena el plano, ya centrado en y 760 por la regla #14) la región es contexto: solo se
  // exige que no sea una franja estrecha con relleno debajo.
  if (!conSujeto && Math.abs(r.y - REEL.centroY) > 180) return `la zona de interés (${r.n} ${r.n === 1 ? 'zona resaltada' : 'zonas resaltadas'}) va centrada en y ${Math.round(r.y)}; va en y 760 ± 180`;
  // Zona con forma (una época): acaba por encima de la línea del sujeto (y 760 + 40): todo lo de debajo, hasta la leyenda,
  // queda vacío aunque la zona sea alta (el Imperio aqueménida arriba; épocas 9:16, 20-10).
  if (!conSujeto && r.forma && r.abajo < REEL.centroY + 40 && r.alto < 1000) {
    return `la zona de interés (${r.n} ${r.n === 1 ? 'zona resaltada' : 'zonas resaltadas'}) acaba en y ${Math.round(r.abajo)} y la mitad de abajo del cuadro es relleno`;
  }
  if (r.abajo < 900 && r.alto < 200) {
    return `la zona de interés (${r.n} ${r.n === 1 ? 'zona resaltada' : 'zonas resaltadas'}) es una franja estrecha (y ${Math.round(r.y - r.alto / 2)}–${Math.round(r.abajo)}) y la mitad de abajo del cuadro es relleno`;
  }
  return null;
};

/**
 * Acerca (más zoom, mismo centro: el sujeto sigue en y 760) los planos del reel cuya región de países resaltados no
 * cumple avisoRegion, hasta que cumple sin sacar piezas de la zona útil ni descentrar el sujeto. Si ningún acercamiento
 * (hasta +1,6 niveles) cumple, el plano se queda como estaba. Modifica pv.camara y devuelve cuántos planos acercó.
 */
export const acercarRegiones = (pv, lugarPais) => {
  if (!lugarPais || !esFormatoReel(pv.ancho, pv.alto)) return 0;
  const dur = pv.duracion ?? 60;
  let acercados = 0;
  planosDe(pv.camara).forEach((pl, i, todos) => {
    if (pl.some((k) => k.seguir) || esGlobo(pv, pl)) return;
    const fin = i + 1 < todos.length ? todos[i + 1][0].t : Math.max(pl[pl.length - 1].t, dur);
    const conSujeto = regionEsContexto(pv, pl, pl[0].t, fin, lugarPais);
    if (!avisoRegion(regionDePlano(pv, pl, pl[0].t, fin, lugarPais), conSujeto)) return;
    const original = pl.map((q) => q.zoom);
    const centros = pl.map((q) => q.centro);
    const fueraAntes = fueraDeZona(pv).filter((x) => x.plano === i).length;
    // Plano sin sujeto propio (un gráfico, un título): la cámara se mueve en vertical para centrar la región en y 760.
    // Se repite unas veces: al moverse entra en cuadro más forma de la zona (un país grande) y su centro cambia.
    const sinSujeto = !sujetoDePlano(pv, pl[0].t, fin, lugarPais).length;
    const W = anchoRefDe(pv.ancho, pv.alto), dyo = desfaseOptico(pv.ancho, pv.alto), k = 1080 / W;
    const recentrar = () => {
      for (let it = 0; it < 6; it++) {
        const rg = regionDePlano(pv, pl, pl[0].t, fin, lugarPais);
        if (!avisoRegion(rg, conSujeto)) return true;
        const vm = vistaEnPlano(pl, (pl[0].t + fin) / 2);
        // Si la zona está bien de extremos pero se concentra lejos de y 760, se centra su centroide de área.
        if (rg?.masa && Math.abs(rg.masa.y - REEL.centroY) > 180) {
          const cm = cajaPts(vm, [rg.masa.punto], dyo);
          if (!cm) return false;
          const nuevo = centrar(vm, [rg.masa.punto], [cm[0] - 1e-9, dyo - 1e-9, cm[0] + 1e-9, dyo + 1e-9], dyo);
          const [mx0, my0] = aMerc(vm.centro), [mx1, my1] = aMerc(nuevo);
          pl.forEach((q) => { const [x, y] = aMerc(q.centro); q.centro = deMerc([x + mx1 - mx0, y + my1 - my0]).map(r5); });
          continue;
        }
        // Con forma (lugarPais.zona), lo que la zona ocupa en cuadro; sin ella, el punto del nombre (regionDePlano).
        const pts = (pv.elementos ?? []).filter((e) => e.tipo === 'pais' && !e.oculto && (e.epoca == null || lugarPais.zona) &&
          (e.desde ?? 0) < fin - 0.3 && (e.hasta == null || e.hasta > pl[0].t + 0.3)).flatMap((e) => {
          const forma = lugarPais.zona?.(e.iso ?? e.pais, e);
          const vis = (forma ?? []).filter((q) => { const s = proyectar(vm, q, dyo); return s && Math.abs(s.x) <= W / 2 && Math.abs(s.y * k) <= 960; });
          if (vis.length >= 2 || (forma?.length && e.epoca != null)) return vis;
          if (e.epoca != null) return [];
          const q = lugarPais(e.iso ?? e.pais);
          const s = Array.isArray(q) && proyectar(vm, q, dyo);
          return s && Math.abs(s.x) <= W / 2 && Math.abs(s.y) <= 270 ? [q] : [];
        });
        const c = cajaPts(vm, pts, dyo);
        if (!c) return false;
        const cx = (c[0] + c[2]) / 2;
        const nuevo = centrar(vm, pts, [cx - 1e-9, dyo - 1e-9, cx + 1e-9, dyo + 1e-9], dyo);
        const [mx0, my0] = aMerc(vm.centro), [mx1, my1] = aMerc(nuevo);
        pl.forEach((q) => { const [x, y] = aMerc(q.centro); q.centro = deMerc([x + mx1 - mx0, y + my1 - my0]).map(r5); });
      }
      return !avisoRegion(regionDePlano(pv, pl, pl[0].t, fin, lugarPais), conSujeto);
    };
    if (sinSujeto) {
      if (recentrar() && fueraDeZona(pv).filter((x) => x.plano === i).length <= fueraAntes) {
        acercados++;
        return;
      }
      pl.forEach((q, j) => { q.centro = centros[j]; });
    }
    for (let dz = 0.1; dz <= 1.6 + 1e-9; dz += 0.1) {
      pl.forEach((q, j) => { q.zoom = r3(original[j] + dz); q.centro = centros[j]; });
      // Sin sujeto, el acercamiento se combina con el recentrado (la zona arriba de un país grande no baja solo con zoom).
      if (avisoRegion(regionDePlano(pv, pl, pl[0].t, fin, lugarPais), conSujeto) && !(sinSujeto && recentrar())) continue;
      const pts = sujetoDePlano(pv, pl[0].t, fin, lugarPais);
      const c = centroDelSujeto(pv, pl, pl[0].t, fin, pts);
      if (c && (Math.abs(c.y - REEL.centroY) > REEL.toleranciaY || Math.abs(c.x - REEL.centroX) > REEL.toleranciaX)) continue;
      if (fueraDeZona(pv).filter((x) => x.plano === i).length > fueraAntes) continue;
      acercados++;
      return;
    }
    pl.forEach((q, j) => { q.zoom = original[j]; q.centro = centros[j]; });
  });
  return acercados;
};

// ── Revisor del reel (§7 y §8 #10–#14) ───────────────────────────────────────────────────────────────────────

/**
 * Avisos de cámara de un proyecto 9:16 según la especificación del reel. opciones: {lugarPais}. Lista vacía si el
 * proyecto no es un reel. Cada aviso dice el plano, lo medido, el umbral y cómo arreglarlo.
 */
export const avisosReel = (p, {lugarPais = null} = {}) => {
  if (!esFormatoReel(p.ancho, p.alto) || !(p.camara ?? []).length) return [];
  const avisos = [];
  const W = anchoRefDe(p.ancho, p.alto);
  const planos = planosDe(p.camara);
  const fines = finesDe(planos, p.duracion ?? 0);
  const atlas = (p.estilo ?? 'atlas') === 'atlas';
  planos.forEach((pl, i) => {
    const t0 = pl[0].t, t1 = fines[i];
    const tramo = `Reel, plano ${i + 1} (${r2(t0)}–${r2(t1)} s)`;
    if (pl.some((k) => k.seguir)) return; // cámara de seguimiento: la mueve el vehículo
    const d = t1 - t0;
    const ultimo = i === planos.length - 1;
    if (d < REEL.duracionMin - 0.05 || (d > REEL.duracionMax + 0.05 && !(ultimo && d <= REEL.duracionMax + 1.5))) {
      avisos.push(`${tramo}: dura ${r1(d)} s; en el reel van de 2,5 a 4 s (aviso fuera de 2–4,5; §7.6). Pártelo con un corte o júntalo con el vecino.`);
    }
    const m = medirPlano(pl, W);
    if (m.movimientos.length > 1 && i > 0) {
      avisos.push(`${tramo}: ${m.movimientos.length} movimientos a la vez (${m.movimientos.join(' + ')}); el reel pide uno por plano ` +
        '(§7.5). Usa un plano con nombre (plano_general, plano_medio, detalle, cenital, orbita, zoom_in, zoom_out, rack_focus).');
    }
    if (m.pico.zoom > REEL.zoomMaxSeg + 0.01) {
      avisos.push(`${tramo}: el zoom llega a ${r2(2 ** m.pico.zoom)}× por segundo (máx. 1,5×; §7.3). Alarga el plano o acerca menos.`);
    }
    if (m.pico.paneo > REEL.paneoMaxSeg + 1) {
      avisos.push(`${tramo}: el paneo llega a ${Math.round(m.pico.paneo)} px/s (máx. 270 px/s, el 25 % del ancho; §7.4). Corta al sitio nuevo o recorre menos.`);
    }
    if (m.pico.giro > REEL.giroMaxSeg + 0.05) {
      avisos.push(`${tramo}: gira a ${r1(m.pico.giro)}°/s (máx. ${REEL.giroMaxSeg}°/s en el reel).`);
    }
    const rectas = pl.slice(1).filter((k) => k.curva !== 'suave' && !k.vuelo);
    if (rectas.length && pl[0].plano !== 'seguir_ruta') {
      avisos.push(`${tramo}: curva «${rectas[0].curva}»; en el reel todo movimiento va con ease-in-out cúbica (curva "suave", §7.3).`);
    }
    if (atlas && pl[0].plano !== 'cenital') {
      const alta = pl.find((k) => (k.inclinacion ?? 0) > REEL.inclinacionMax + 0.05);
      if (alta) avisos.push(`${tramo}: inclinación ${alta.inclinacion}°; en el reel, como mucho ${REEL.inclinacionMax}° para no deformar los rótulos (§7.9).`);
    }
    const pts = esGlobo(p, pl) ? [] : sujetoDePlano(p, t0, t1, lugarPais);
    const reg = esGlobo(p, pl) ? null : avisoRegion(regionDePlano(p, pl, t0, t1, lugarPais), pts.length > 0 || regionEsContexto(p, pl, t0, t1, lugarPais));
    if (reg) avisos.push(`${tramo}: encuadre desplazado: ${reg}. Acércate a la zona (más zoom) o centra la cámara en ella; cambiar_formato lo hace solo.`);
    const c = centroDelSujeto(p, pl, t0, t1, pts);
    if (c && (Math.abs(c.y - REEL.centroY) > REEL.toleranciaY || Math.abs(c.x - REEL.centroX) > REEL.toleranciaX)) {
      avisos.push(`${tramo}: el sujeto (${[...new Set(pts.map((q) => q.id))].length} pieza(s)) está centrado en x ${Math.round(c.x)}, ` +
        `y ${Math.round(c.y)}; va en x 540 ± 60, y 760 ± 80 (§7.1 y §8 #14). Mueve la cámara del plano o usa cambiar_formato, que lo centra solo.`);
    }
  });
  // §7.7: gancho. Título visible y cambio visual antes de 2 s.
  const titulo = (p.elementos ?? []).some((e) => !e.oculto && (e.tipo === 'titulo' || e.tipo === 'esquema') && (e.desde ?? 0) <= REEL.gancho);
  if (!titulo) avisos.push('Reel: ningún título en los 2 primeros segundos (gancho, §7.7). Pon el título desde el segundo 0.');
  const m0 = medirPlano(planos[0], W);
  if (!m0.movimientos.length && planos.length > 1 && planos[1][0].t > REEL.gancho) {
    avisos.push('Reel: el primer plano no se mueve y no hay corte antes de 2 s (gancho, §7.7): empieza con un zoom o un paneo.');
  }
  return avisos;
};

// ── Adaptador: cualquier cámara → reglas del reel ──────────────────────────────────────────────────────────────

const etiquetaPor = (mov, dz, dur) => (mov === 'paneo' ? 'plano_medio' : mov === 'giro' ? 'orbita'
  : dz < 0 ? 'zoom_out' : Math.abs(dz) / Math.max(0.1, dur) > 0.15 ? 'zoom_in' : 'plano_general');

/**
 * Pasa una cámara 9:16 a las reglas del reel (§7): planos de 2,5–4 s (los más largos se parten con un corte que gira
 * ±20° el rumbo), un solo movimiento por plano (el dominante: zoom, paneo o giro) con curva ease-in-out y velocidad
 * dentro de los límites, inclinación ≤ 55° y el sujeto de cada plano (lo que estrena) centrado en x 540, y 760 y dentro de
 * la franja B. `fuente`: el proyecto del que sale el foco de cada plano (el 16:9 de la galería, o el mismo proyecto antes
 * de cambiar de formato); `camara`: la cámara ya en 9:16. Los planos con nombre (k.plano) conservan su movimiento.
 * Devuelve {camara, notas}.
 */
export const adaptarCamaraReel = (fuente, camara, {ancho = 1080, alto = 1920, lugarPais = null, duracion = null, elementos = null,
  estilo = null, opciones = null} = {}) => {
  const W = anchoRefDe(ancho, alto);
  const dy = desfaseOptico(ancho, alto);
  const util = zonaUtil(ancho, alto, undefined, 0.03);
  const dur = duracion ?? fuente.duracion ?? 60;
  const atlas = (estilo ?? fuente.estilo ?? 'atlas') === 'atlas';
  const planos = planosDe(camara);
  const fines = finesDe(planos, dur);
  const notas = [];
  const salida = [];
  let partidos = 0, reducidos = 0;
  let signo = 1;
  const proyectoV = {ancho, alto, duracion: dur, estilo: estilo ?? fuente.estilo, opciones: opciones ?? fuente.opciones ?? {},
    elementos: elementos ?? fuente.elementos ?? []};
  planos.forEach((pl, i) => {
    const t0 = pl[0].t, t1 = fines[i];
    const ultimo = i === planos.length - 1;
    // Seguimiento y órbita del choque (cámara de juego, ya encuadrada para el aspecto): tal cual.
    if (pl.some((k) => k.seguir || k.plano === 'orbita_choque')) {
      salida.push(...pl.map((k) => ({...k})));
      return;
    }
    const a = vistaEnPlano(pl, t0), b = vistaEnPlano(pl, t1);
    const m = medirPlano(pl, W);
    const nombre = pl[0].plano && pl[0].plano !== 'seguir_ruta' ? pl[0].plano : null;
    const mov = nombre === 'rack_focus' ? 'foco' : nombre ? (PLANOS_CINE[nombre]?.movimiento ?? dominante(m)) : dominante(m);
    if (!nombre && m.movimientos.length > 1) reducidos++;
    const d = t1 - t0;
    const cortes = cortesDeRitmo(t0, t1, ultimo, proyectoV.elementos);
    const n = cortes.length - 1;
    if (n > 1) partidos++;
    const incPlano = (k) => {
      const v = k.inclinacion ?? REEL.inclinacionMax;
      if (nombre === 'cenital' || !atlas) return Math.min(v, REEL.inclinacionMax);
      return limitar(v, REEL.inclinacionMinAtlas, REEL.inclinacionMax);
    };
    // Ritmo del movimiento dominante (por segundo), dentro de lo que se ve y de los límites.
    const rZoom = (() => {
      const r = (b.zoom - a.zoom) / Math.max(0.1, d);
      const s = Math.sign(r) || 1;
      return s * limitar(Math.abs(r), REEL.minimo.zoom, mediaMax(REEL.zoomMaxSeg));
    })();
    const vPaneo = limitar(paneoPx(a.centro, b.centro, Math.max(a.zoom, b.zoom), W) / Math.max(0.1, d), REEL.minimo.paneo, mediaMax(REEL.paneoMaxSeg));
    const rGiro = (() => {
      const r = normAng((b.rumbo ?? 0) - (a.rumbo ?? 0)) / Math.max(0.1, d);
      const s = Math.sign(r) || 1;
      return s * limitar(Math.abs(r), REEL.minimo.giro, mediaMax(REEL.giroMaxSeg));
    })();
    const [ax, ay] = aMerc(a.centro), [bx, by] = aMerc(b.centro);
    const mid = vistaEnPlano(pl, (t0 + t1) / 2);
    let herencia = null; // desplazamiento del sujeto del primer trozo, para los trozos sin estreno
    for (let k = 0; k < n; k++) {
      const s0 = cortes[k].t, s1 = cortes[k + 1].t;
      // La última toma de un plano va 0,01 s antes del corte (como montarPlanos); la del último plano, en el final: sin
      // deriva (que sumaría zoom y giro, dos movimientos).
      const s1e = k < n - 1 || !ultimo ? s1 - 0.01 : s1;
      const f0 = (s0 - t0) / d, f1 = (s1 - t0) / d;
      // Corte dentro de un plano largo: el mismo sujeto con el rumbo girado ±20° (dentro de la horquilla de 15–45° que pide
      // el revisor de cortes). Juez de calidad (19-10, docs/diagnosticos/juez-reels.md): se probó el corte por escala
      // (×1,41 más abierto); se lee mejor, pero la colocación de los rótulos de la galería está afinada para estos encuadres
      // y descolocaba 13 rótulos (revisión de la galería). Queda como propuesta.
      const giroCorte = k > 0 ? signo * 20 : 0;
      let tomas;
      if (nombre && n === 1) {
        // Plano con nombre que ya cumple la duración: se conserva su movimiento (solo curva, inclinación y centrado).
        tomas = pl.map((q, j) => ({...q, curva: j ? 'suave' : q.curva, inclinacion: incPlano(q)}));
      } else if (mov === 'foco') {
        tomas = pl.filter((q) => q.t >= s0 - 1e-6 && q.t <= s1 + 1e-6).map((q) => ({...q, inclinacion: incPlano(q)}));
        if (!tomas.length) tomas = [{...pl[0], t: s0}];
      } else {
        const base = {rumbo: mid.rumbo ?? 0, inclinacion: incPlano(pl[0]), zoom: mid.zoom, centro: mid.centro};
        const vIni = {...base}, vFin = {...base};
        if (mov === 'zoom') {
          const z0 = a.zoom + rZoom * (s0 - t0);
          vIni.zoom = z0;
          vFin.zoom = z0 + rZoom * (s1e - s0);
          vIni.centro = vFin.centro = b.centro; // un acercamiento va hacia su destino
          // Cierre: el último plano se ABRE (zoom_out, «del lugar al sistema», REELS-CINE §4 bloque 6). Juez de calidad
          // (19-10): los reels acababan con el mismo empuje lento que el resto y con solo 3 tipos de plano.
          if (ultimo && k === n - 1 && (!nombre || n > 1) && vFin.zoom > vIni.zoom) [vIni.zoom, vFin.zoom] = [vFin.zoom, vIni.zoom];
        } else if (mov === 'paneo') {
          const dist = Math.hypot(bx - ax, by - ay) || 1e-12;
          const k1080 = (512 * 2 ** base.zoom * 1080) / W; // px de 1080 por unidad de mundo
          const largo = Math.min(dist, (vPaneo * d) / k1080);
          const [ux, uy] = [(bx - ax) / dist, (by - ay) / dist];
          const [mx, my] = aMerc(mid.centro);
          const en = (f) => deMerc([mx + ux * largo * (f - 0.5), my + uy * largo * (f - 0.5)]);
          vIni.centro = en(f0);
          vFin.centro = en(f0 + (f1 - f0) * ((s1e - s0) / (s1 - s0)));
          vIni.rumbo = vFin.rumbo = a.rumbo ?? 0;
        } else if (ultimo && n > 1 && k === n - 1) {
          // Cierre tras una órbita partida: el último trozo no gira más, se abre (zoom_out de 0,4 niveles, ver arriba).
          vIni.rumbo = vFin.rumbo = (a.rumbo ?? 0) + rGiro * (s0 - t0);
          vIni.zoom = base.zoom + 0.4;
          vFin.zoom = base.zoom;
        } else {
          const r0 = (a.rumbo ?? 0) + rGiro * (s0 - t0);
          vIni.rumbo = r0;
          vFin.rumbo = r0 + rGiro * (s1e - s0);
        }
        vIni.rumbo += giroCorte;
        vFin.rumbo += giroCorte;
        tomas = [toma(s0, vIni.centro, vIni.zoom, vIni.rumbo, vIni.inclinacion, 'suave',
          {plano: etiquetaPor(vFin.zoom !== vIni.zoom && mov !== 'paneo' ? 'zoom' : mov, vFin.zoom !== vIni.zoom ? (vFin.zoom - vIni.zoom) / Math.max(0.1, s1e - s0) : rZoom, d)}),
          toma(s1e, vFin.centro, vFin.zoom, vFin.rumbo, vFin.inclinacion, 'suave')];
        // Rumbo dentro de ±60° (la luz del relieve del atlas): si el corte lo saca, el giro va al otro lado.
        if (atlas && tomas.some((q) => Math.abs(normAng(q.rumbo)) > 60)) {
          const extra = k > 0 ? -2 * giroCorte : 0;
          for (const q of tomas) q.rumbo = r2(limitar(normAng(q.rumbo + extra), -60, 60));
        }
        if (k > 0) signo = -signo;
      }
      if (k === 0 && pl[0].corte) tomas[0].corte = true;
      if (k > 0) {
        tomas[0].corte = true;
        // Corte de ritmo (§7.6): parte un plano largo sin que entre nada nuevo; el sujeto sigue en cuadro.
        if (!cortes[k].estreno) tomas[0].ritmo = true;
      }
      // Centrado del sujeto: lo que estrena este trozo de plano (visto en la fuente), en x 540, y 760, dentro de la franja.
      // Las piezas del 9:16 (con sus retoques de vertical) vistas con la cámara de la fuente: lo que el plano cuenta.
      const pts = esGlobo(proyectoV, tomas) ? [] : sujetoDePlano({...fuente, elementos: proyectoV.elementos}, s0, s1, lugarPais);
      if (pts.length) herencia = encajar(tomas, pts, util, dy);
      else if (herencia) aplicarDesplazamiento(tomas, herencia);
      salida.push(...tomas);
    }
  });
  // Cortes que el centrado ha dejado casi iguales (menos de 15° y 0,5 de zoom): el de después gira 20° más.
  const pls = planosDe(salida);
  const arreglarCortes = () => {
    for (let i = 1; i < pls.length; i++) {
      const x = pls[i - 1][pls[i - 1].length - 1], y = pls[i][0];
      if (x.seguir || y.seguir) continue;
      const dr = Math.abs(normAng(y.rumbo - x.rumbo)), dz = Math.abs(y.zoom - x.zoom);
      const dc = paneoPx(x.centro, y.centro, Math.max(x.zoom, y.zoom), W) / 1080;
      if (dr >= 15 || dz >= 0.5 || dc >= 0.5) continue;
      const s = Math.abs(normAng(y.rumbo + 20)) <= 60 ? 20 : -20;
      for (const q of pls[i]) q.rumbo = r2(normAng(q.rumbo + s));
    }
  };
  arreglarCortes();
  // Segunda pasada con el sujeto visto en el propio 9:16 (lo que mide el revisor): recentrar lo que haya quedado fuera
  // de tolerancia o de la franja (piezas que el 9:16, más alto, enseña y el 16:9 no; un giro de corte).
  let recentrados = 0;
  for (let pasada = 0; pasada < 3; pasada++) {
    if (pasada) arreglarCortes();
    const pv = {...proyectoV, camara: salida};
    // Lo que el revisor (fueraDeZona) ve fuera de la zona útil en cada plano: también tiene que caber.
    const fuera = new Map();
    for (const x of fueraDeZona(pv)) fuera.set(x.plano, [...(fuera.get(x.plano) ?? []), {en: x.en, id: x.id}]);
    pls.forEach((pl, i) => {
      if (pl.some((k) => k.seguir) || esGlobo(pv, pl)) return;
      const fin = i + 1 < pls.length ? pls[i + 1][0].t : Math.max(pl[pl.length - 1].t, dur);
      const pts = sujetoDePlano(pv, pl[0].t, fin, lugarPais);
      const extra = [...asomanEnPlano(pv, pl, pl[0].t, fin, util, dy), ...(fuera.get(i) ?? [])];
      const c = centroDelSujeto(pv, pl, pl[0].t, fin, pts);
      if (!c && !extra.length) return;
      const centrado = !c || (Math.abs(c.y - REEL.centroY) <= REEL.toleranciaY * 0.6 && Math.abs(c.x - REEL.centroX) <= REEL.toleranciaX * 0.6);
      const t0 = pl[0].t, t1 = pl[pl.length - 1].t;
      const W0 = (540 * 1080) / 1920;
      const pz = pts.filter((q) => !q.texto), tx = pts.filter((q) => q.texto);
      const dentro = [t0, (t0 + t1) / 2, t1].every((t) => (!pz.length || cabe(cajaPts(vistaEnPlano(pl, t), pz, dy), util)) &&
        (!tx.length || cabe(cajaPts(vistaEnPlano(pl, t), tx, dy), zonaTexto(util, W0))));
      if (centrado && dentro && !extra.length) return;
      if (pts.length) encajar(pl, pts, util, dy, extra);
      else abrirHasta(pl, extra, util, dy);
      recentrados++;
    });
  }
  arreglarCortes();
  // Región encuadrada (avisoRegion): un plano con ≥ 3 países resaltados en cuadro y la zona arriba o en una franja con
  // media pantalla de relleno debajo se acerca (zoom, mismo centro: el sujeto sigue en y 760) hasta que cumple, sin
  // sacar piezas de la zona útil ni descentrar el sujeto. Si no hay acercamiento que cumpla, se deja como estaba.
  const acercados = acercarRegiones({...proyectoV, camara: salida}, lugarPais);
  // Variedad (REELS-CINE §10.3: al menos 4–5 tipos de plano): un reel sin órbita convierte un trozo de ritmo de empuje
  // en una órbita suave (12° en el plano, ≤ 5°/s, zoom fijo al de su arranque, el más abierto: el sujeto sigue cabiendo).
  // Juez de calidad (19-10): Guerra Fría 1945, Ucrania 1945 y Vietnam 1956 solo tenían 3 tipos.
  const plsF = planosDe(salida);
  if (!plsF.some((pl) => pl[0].plano === 'orbita')) {
    const cand = plsF.filter((pl, i) => i > 0 && i < plsF.length - 1 && pl[0].ritmo && pl[0].plano === 'plano_general' && pl.length === 2 &&
      !pl.some((k) => k.seguir));
    const pl = cand[Math.floor(cand.length / 2)];
    if (pl) {
      const s = Math.abs(normAng(pl[0].rumbo + 12)) <= 60 ? 12 : -12;
      pl[0].plano = 'orbita';
      pl[1].zoom = pl[0].zoom;
      pl[1].rumbo = r2(normAng(pl[0].rumbo + s));
      notas.push(`Reel: un trozo de ritmo (${pl[0].t} s) pasa a órbita suave para variar los planos.`);
    }
  }
  if (partidos) notas.push(`Reel: ${partidos} plano(s) de más de 4,5 s partidos en planos de 2,5–4 s (§7.6), con un giro de ±20° en cada corte.`);
  if (reducidos) notas.push(`Reel: ${reducidos} plano(s) con varios movimientos a la vez reducidos a uno (§7.5).`);
  if (acercados) notas.push(`Reel: ${acercados} plano(s) acercados para centrar la zona de interés (países resaltados) en vertical.`);
  if (recentrados) notas.push(`Reel: ${recentrados} plano(s) recentrados con el sujeto visto en vertical.`);
  return {camara: salida.sort((x, y) => x.t - y.t), notas};
};

/**
 * Dónde partir un plano [t0, t1] del reel: [{t, estreno}] con sus extremos. Hasta 4,5 s (6 el último, que sostiene el
 * cierre), entero. Si no, en trozos de 2–4,5 s, cortando a ser posible cuando entra una pieza nueva (el corte la
 * estrena); si no hay ninguna a mano, en el punto medio (corte de ritmo: mismo sujeto, otro ángulo).
 */
const cortesDeRitmo = (t0, t1, ultimo, elementos) => {
  const d = t1 - t0;
  const extremos = [{t: t0, estreno: true}, {t: t1, estreno: true}];
  // Menos de 5 s no da para dos planos de 2,5 s (los de menos no se leen; evaluarDireccion avisa).
  if (d <= REEL.duracionMax + (ultimo ? 1.5 : 0) + 1e-6 || d < 2 * 2.5) return extremos;
  const n = Math.ceil(d / 4);
  const entradas = [...new Set((elementos ?? []).filter((e) => !e.oculto && !['leyenda', 'epoca'].includes(e.tipo))
    .map((e) => r2(e.desde ?? 0)))].sort((a, b) => a - b);
  const res = [extremos[0]];
  for (let k = 1; k < n; k++) {
    const ideal = t0 + (k * d) / n;
    const previo = res[res.length - 1].t;
    // Que el trozo de antes y lo que queda después quepan en 2–4,5 s.
    const ok = (t) => t - previo >= 2.5 && t - previo <= REEL.duracionMax && t1 - t >= 2.5 &&
      (t1 - t) / Math.max(1, n - k) <= REEL.duracionMax;
    // La pieza entra 0–0,6 s después del corte: el corte la estrena.
    const cand = entradas.map((x) => Math.max(previo + 0.01, x - 0.2)).filter((t) => ok(t) && Math.abs(t - ideal) <= 1.2)
      .sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal));
    res.push(cand.length ? {t: r2(cand[0]), estreno: true} : {t: r2(ideal), estreno: false});
  }
  res.push(extremos[1]);
  return res;
};

/**
 * Piezas y textos activos a mitad del plano [t0, t1] que están en el cuadro pero fuera de la zona útil (asoman por el
 * borde, bajo la cabecera, la leyenda o los botones): lo que el revisor señala (fueraDeZona, textos bajo la leyenda).
 */
const asomanEnPlano = (pv, pl, t0, t1, util, dy) => {
  const W = anchoRefDe(pv.ancho, pv.alto);
  const res = [];
  for (const e of pv.elementos ?? []) {
    // Solo piezas: un texto lo mete en la franja el motor de rótulos (src/capas.ts, hasta 120 px desde su punto).
    if (e.oculto || !['pin', 'zona', 'columna'].includes(e.tipo) || !Array.isArray(e.en)) continue;
    const z = util;
    // Asoma si en todos los momentos en que está activa queda en el cuadro pero fuera de la zona (como fueraDeZona para
    // lo que viene de antes): una pieza que la cámara deja atrás a propósito no obliga a abrir el plano.
    const estados = [0.25, 0.5, 0.75].map((f) => t0 + f * (t1 - t0))
      .filter((t) => (e.desde ?? 0) <= t && (e.hasta == null || e.hasta >= t))
      .map((t) => {
        const s = proyectar(vistaEnPlano(pl, t), e.en, dy);
        if (!s) return false;
        const enCuadro = Math.abs(s.x) <= W / 2 && Math.abs(s.y) <= 270;
        return enCuadro && !(s.x >= z[0] && s.x <= z[2] && s.y >= z[1] && s.y <= z[3]);
      });
    const asoma = estados.length > 0 && estados.every(Boolean);
    if (asoma) res.push({en: e.en, id: e.id, texto: e.tipo === 'texto'});
  }
  return res;
};

/**
 * Zona del punto de un texto: la franja B menos medio alto de su caja (rótulo de 44 px con 16 de relleno: 38 px), para
 * que la caja entera quepa sin que el motor de rótulos tenga que moverla (src/capas.ts, encajarRotulos).
 */
const zonaTexto = (util, W) => {
  const m = (45 * W) / 1080;
  return [util[0], util[1] + m, util[2], util[3] - m];
};

/** Plano sin sujeto propio con piezas que asoman: se abre (con el mismo centro) hasta que caben. */
const abrirHasta = (tomas, pts, util, dy) => {
  const W = (540 * 1080) / 1920;
  const t0 = tomas[0].t, t1 = tomas[tomas.length - 1].t;
  const caben = (dz) => [t0, (t0 + t1) / 2, t1].every((t) => {
    const v0 = vistaEnPlano(tomas, t);
    const v = {...v0, zoom: v0.zoom + dz};
    return pts.every((q) => cabe(cajaPts(v, [q], dy), q.texto ? zonaTexto(util, W) : util));
  });
  let dz = 0;
  while (dz > -1.5 && !caben(dz)) dz -= 0.05;
  aplicarDesplazamiento(tomas, {dx: 0, dy: 0, dz: r3(dz)});
};

/** Desplazamiento (Mercator) y cambio de zoom que se aplican por igual a todas las tomas de un plano. */
const aplicarDesplazamiento = (tomas, {dx, dy: dym, dz}) => {
  for (const q of tomas) {
    const [x, y] = aMerc(q.centro);
    q.centro = deMerc([x + dx, y + dym]).map(r5);
    q.zoom = r3(Math.max(0, q.zoom + dz));
  }
};

/**
 * Centra el sujeto (pts) en el centro óptico y lo mete en la zona útil en todos los momentos del plano, abriendo el
 * zoom si hace falta (nunca cerrándolo). `extra`: piezas que vienen de antes y asoman por el borde o bajo la interfaz a
 * mitad del plano: también tienen que caber (pero no cuentan para el centro). Modifica las tomas y devuelve el
 * desplazamiento aplicado.
 */
const encajar = (tomas, pts, util, dy, extra = []) => {
  const t0 = tomas[0].t, t1 = tomas[tomas.length - 1].t;
  const vm = vistaEnPlano(tomas, (t0 + t1) / 2);
  // El sujeto, al centro óptico (no al centro de la zona, que es el mismo en el reel: la franja B es simétrica).
  const destino = [-1e-9, -1e-9, 1e-9, 1e-9].map((v, j) => v + (j % 2 ? dy : 0));
  let dz = 0;
  let centro = centrar(vm, pts, destino, dy);
  const prueba = (dzz, c) => {
    const [mx0, my0] = aMerc(vm.centro), [mx1, my1] = aMerc(c);
    const ts = tomas.map((q) => {
      const [x, y] = aMerc(q.centro);
      return {...q, zoom: q.zoom + dzz, centro: deMerc([x + mx1 - mx0, y + my1 - my0])};
    });
    const W = (540 * 1080) / 1920;
    // Las piezas, en la franja; los textos, con sitio para su caja (zonaTexto): un rótulo pegado al borde de abajo no
    // cabía entre su punto, la leyenda y la banda de botones y el motor lo descartaba (Sebastopol en Ucrania 1945).
    const todos = [...pts, ...extra];
    const piezas = todos.filter((q) => !q.texto), textos = todos.filter((q) => q.texto);
    const zt = zonaTexto(util, W);
    return [t0, (t0 + t1) / 2, t1].every((t) => {
      const v = vistaEnPlano(ts, t);
      return (!piezas.length || cabe(cajaPts(v, piezas, dy), util)) && (!textos.length || cabe(cajaPts(v, textos, dy), zt));
    });
  };
  while (!prueba(dz, centro) && dz > -2.5) {
    dz -= 0.05;
    centro = centrar({...vm, zoom: vm.zoom + dz}, pts, destino, dy);
  }
  const [mx0, my0] = aMerc(vm.centro), [mx1, my1] = aMerc(centro);
  const desp = {dx: mx1 - mx0, dy: my1 - my0, dz: r3(dz)};
  aplicarDesplazamiento(tomas, desp);
  return desp;
};
