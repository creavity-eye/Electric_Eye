// Legibilidad real de cada texto: el tiempo que se puede LEER, no el que dice su desde/hasta. Tres cosas lo recortan
// sin que el proyecto lo diga (caso real, 19-10: el rótulo «T-90M» de frente-ucrania 9:16 se leía ~1,7 s de 2,1 s):
//   1. El motor recorta la vida a los cortes (vidaEnPlanos de src/geo.ts: un texto que acaba ≤ 1 s después de un corte
//      se apaga antes del corte; uno que entra ≤ 1 s antes de un corte espera al corte).
//   2. Un trozo de menos de 0,5 s en un plano (lo que asoma antes de un corte) no da tiempo a fijar la vista.
//   3. Un rótulo del mapa que la cámara deja fuera del cuadro (o en el borde) no se lee.
// revisarLegibilidad lo mide (sin render: misma proyección que el revisor, servidor/reencuadre.mjs) y ajustarLectura lo
// corrige en general: alarga hasta el siguiente corte, adelanta la entrada al inicio de su plano o la pasa al plano
// siguiente, y si nada basta, lo deja en el plano donde mejor se ve con su tiempo de lectura entero.
// Lo usan el revisor (servidor/mcp.mjs), la plantilla de reel, el chat (paso de revisión) y scripts/comprobar-vidas.mjs
// (bloqueante en scripts/noche/verificar.mjs).
import {FUNDIDO_LECTURA, lecturaDe, textoDeLectura, tramosDePlanos} from './lectura.mjs';
import {anchoRef, desfaseOptico, planosDe, proyectar, vistaEnPlano} from './reencuadre.mjs';

const r2 = (v) => Math.round(v * 100) / 100;
const ALTO = 540;
/** Paso de muestreo (s) del tiempo legible. */
export const PASO_LEGIBLE = 0.05;
/** Trozo mínimo (s) de un texto en un plano para que cuente como leído. */
export const TRAMO_MIN = 0.5;

/** Vida tal como la pinta el motor (src/geo.ts → vidaEnPlanos): recortada o retrasada al corte de cámara. */
export const vidaEnPlanos = (e, cortes, dur) => {
  let desde = e.desde ?? 0, hasta = e.hasta ?? null;
  const f = Math.max(0.0001, e.fundido ?? 0.4);
  for (const c of cortes) {
    if (hasta != null && desde < c - f && hasta + f > c && hasta - c <= 1) hasta = c - f;
    if (desde < c && c - desde <= 1 && (hasta == null || hasta > c + 1)) desde = c;
  }
  return [desde, hasta ?? dur];
};

/** ¿Se ve el punto `en` en el segundo t? (dentro del cuadro con un margen del 4 %; null si no hay cámara: siempre). */
const enCuadro = (p, pls, en, t) => {
  if (!en || !pls.length) return true;
  const pl = [...pls].reverse().find((q) => q[0].t <= t + 1e-6) ?? pls[0];
  const v = vistaEnPlano(pl, t);
  // Globo terráqueo: la proyección plana no vale; no se juzga.
  if (p.opciones?.globo && v.zoom < 3) return true;
  const ancho = p.ancho ?? 1920, alto = p.alto ?? 1080;
  const W = anchoRef(ancho, alto);
  const q = proyectar(v, en, desfaseOptico(ancho, alto));
  if (!q) return false;
  const mx = 0.04 * W, my = 0.04 * ALTO;
  return Math.abs(q.x) <= W / 2 - mx && q.y >= -ALTO / 2 + my && q.y <= ALTO / 2 - my;
};

/** Textos que se juzgan: todo lo que se lee salvo la leyenda y la fecha (referencia fija, revisarLectura ya las mide). */
const legibles = (p) => (p.elementos ?? []).flatMap((e) => {
  if (e.oculto) return [];
  const q = textoDeLectura(e, p);
  if (!q || q.tipo === 'leyenda' || q.tipo === 'fecha') return [];
  return [{e, q}];
});

/**
 * Tiempo legible de un elemento: lo que está pintado (vida del motor, sin los fundidos) y en cuadro, sumando sus trozos
 * de ≥ 0,5 s en cada plano; `plano`, el plano donde más se ve.
 */
export const tiempoLegible = (e, p, ctx = null) => {
  const dur = p.duracion ?? 60;
  const c = ctx ?? {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  const cortes = c.tramos.slice(1).map((x) => x.desde);
  const [vd, vh] = vidaEnPlanos(e, cortes, dur);
  // Fundidos como en revisarLectura (2 × 0,2 s): el texto a medio fundir ya se lee.
  const f = FUNDIDO_LECTURA;
  const t0 = vd + f, t1 = Math.min(dur, vh) - f;
  if (t1 <= t0) return {legible: 0, vida: [r2(vd), r2(vh)], plano: null};
  const mapa = (e.tipo === 'texto' || e.tipo === 'pin' || e.tipo === 'columna') && Array.isArray(e.en);
  // Suma de los tramos en cuadro de cada plano; un trozo de menos de 0,5 s (lo que asoma antes de un corte o al salir
  // del cuadro) no da tiempo a fijar la vista y no cuenta.
  let total = 0, mejor = 0, plano = null;
  const sumar = (d, pl) => { if (d >= TRAMO_MIN - 1e-9) total += d; if (d > mejor) { mejor = d; plano = pl; } };
  for (const tr of c.tramos) {
    const a = Math.max(t0, tr.desde), b = Math.min(t1, tr.hasta);
    if (b <= a) continue;
    if (!mapa) { sumar(b - a, tr.plano); continue; }
    let racha = 0;
    for (let t = a; t <= b + 1e-9; t += PASO_LEGIBLE) {
      if (enCuadro(p, c.pls, e.en, t)) racha += PASO_LEGIBLE;
      else { sumar(racha, tr.plano); racha = 0; }
    }
    sumar(Math.min(racha, b - a), tr.plano);
  }
  return {legible: r2(total), vida: [r2(vd), r2(vh)], plano};
};

/** Lo que necesita un texto para leerse: el mínimo de lectura de servidor/lectura.mjs (el mismo que revisarLectura). */
export const necesitaLeer = (q) => r2(lecturaDe(q.tipo, q.texto).min);

/**
 * Textos que no se dejan leer: [{elemento, texto, tipo, legible, necesita, mensaje}]. Distinto de revisarLectura (que
 * mira desde/hasta): aquí cuentan los cortes de cámara y el cuadro.
 */
export const revisarLegibilidad = (p) => {
  const ctx = {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  const out = [];
  for (const {e, q} of legibles(p)) {
    const nec = necesitaLeer(q);
    const t = tiempoLegible(e, p, ctx);
    if (t.legible >= nec - 0.05) continue;
    const cita = q.texto.length > 50 ? `${q.texto.slice(0, 47)}…` : q.texto;
    out.push({elemento: e.id ?? null, texto: q.texto, tipo: q.tipo, legible: t.legible, necesita: nec, mensaje:
      `«${cita}» se lee ${t.legible} s de los ${nec} s que necesita (en pantalla ${r2(e.desde ?? 0)}–${r2(e.hasta ?? p.duracion ?? 60)} s, ` +
      `pintado ${t.vida[0]}–${t.vida[1]} s: los cortes de cámara y el cuadro le quitan el resto). Adelanta su entrada al ` +
      'inicio del plano, alárgalo hasta el siguiente corte o pásalo al plano donde se ve (ajustar_lectura lo hace solo).'});
  }
  return out;
};

/**
 * Corrección automática: para cada texto que no se deja leer prueba, en orden, (1) alargar hasta el siguiente corte,
 * (2) adelantar la entrada al inicio de su plano (+0,2 s), (3) las dos, (4) entrar con el plano siguiente y quedarse lo
 * que se lee, (5) el plano donde mejor se ve, entero. Se queda con la primera que basta. Devuelve {elementos, cambios}.
 */
export const ajustarLectura = (p) => {
  const dur = p.duracion ?? 60;
  const ctx = {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  const malos = new Set(revisarLegibilidad(p).map((x) => x.elemento));
  const cambios = [];
  const elementos = (p.elementos ?? []).map((e) => {
    if (!malos.has(e.id)) return e;
    const q = textoDeLectura(e, p);
    const nec = necesitaLeer(q);
    const f = FUNDIDO_LECTURA;
    const desde = e.desde ?? 0, hasta = e.hasta ?? dur;
    const enT = (t) => ctx.tramos.find((x) => t >= x.desde - 1e-6 && t < x.hasta - 1e-6) ?? ctx.tramos.at(-1);
    const pIn = enT(desde), pOut = enT(Math.max(desde, hasta - 1e-3));
    const sig = ctx.tramos.find((x) => x.plano === pIn.plano + 1);
    const largo = (d) => r2(Math.min(dur, d + nec + 2 * f + 0.1));
    const candidatos = [
      {desde, hasta: r2(pOut.hasta)},
      {desde: r2(pIn.desde + 0.2), hasta},
      {desde: r2(pIn.desde + 0.2), hasta: r2(Math.max(hasta, pIn.hasta))},
      ...(sig ? [{desde: r2(sig.desde), hasta: r2(Math.max(largo(sig.desde), Math.min(hasta, sig.hasta)))}] : []),
      ...ctx.tramos.filter((x) => x.hasta > desde - 6 && x.desde < hasta + 6)
        .map((x) => ({desde: r2(x.desde + 0.2), hasta: r2(x.hasta)})),
    ];
    // Sin pasar del máximo de su tipo (revisarLectura: «sobra»).
    const tope = lecturaDe(q.tipo, q.texto).max;
    for (const c0 of candidatos) {
      const c = tope == null ? c0 : {...c0, hasta: r2(Math.min(c0.hasta, c0.desde + tope + 2 * f))};
      if (c.hasta <= c.desde) continue;
      const x = {...e, desde: c.desde, hasta: c.hasta};
      if (tiempoLegible(x, p, ctx).legible >= nec - 0.05) {
        cambios.push({id: e.id, texto: q.texto, antes: [desde, e.hasta ?? null], despues: [c.desde, c.hasta]});
        return x;
      }
    }
    return e;
  });
  return {elementos, cambios};
};
