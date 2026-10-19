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
import {anchoRef, desfaseOptico, esFormatoReel, planosDe, proyectar, vistaEnPlano} from './reencuadre.mjs';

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
  if (esFormatoReel(ancho, alto)) {
    // Reel: el motor de rótulos (src/capas.ts, zonaUtilRotulos) solo los pone en la franja B de la caja segura
    // (x 120–960, y 470–1050 sobre 1080 × 1920, src/reel.ts); fuera, los descarta.
    const u = W / 1080;
    return q.x >= (120 - 540) * u && q.x <= (960 - 540) * u && q.y >= (470 - 960) * u && q.y <= (1050 - 960) * u;
  }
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
  // Sin sus fundidos reales (los del elemento; 0,2 s si no lleva): como el juez de reels (scripts/juez-reel.mjs), que
  // midió el «T-90M» y el «HIMARS» de frente-ucrania con el texto entero en pantalla.
  const f = e.fundido ?? FUNDIDO_LECTURA;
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
export const revisarLegibilidad = (p) => cortos(p).map(({e: _e, ...x}) => x);
const cortos = (p) => {
  const ctx = {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  const out = [];
  for (const {e, q} of legibles(p)) {
    const nec = necesitaLeer(q);
    const t = tiempoLegible(e, p, ctx);
    if (t.legible >= nec - 0.05) continue;
    const cita = q.texto.length > 50 ? `${q.texto.slice(0, 47)}…` : q.texto;
    out.push({e, elemento: e.id ?? null, texto: q.texto, tipo: q.tipo, legible: t.legible, necesita: nec, mensaje:
      `«${cita}» se lee ${t.legible} s de los ${nec} s que necesita (en pantalla ${r2(e.desde ?? 0)}–${r2(e.hasta ?? p.duracion ?? 60)} s, ` +
      `pintado ${t.vida[0]}–${t.vida[1]} s: los cortes de cámara y el cuadro le quitan el resto). Adelanta su entrada al ` +
      'inicio del plano, alárgalo hasta el siguiente corte o pásalo al plano donde se ve (ajustar_lectura lo hace solo).'});
  }
  return out;
};

/**
 * Corrección automática: para cada texto que no se deja leer prueba, en orden, (1) alargarlo lo justo (hasta el corte
 * siguiente o, si es un texto de pantalla, siguiendo tras el corte con «cruza»), (2) adelantar su entrada al inicio de
 * su plano, (3) entrar con el plano siguiente, (4) los planos de alrededor, donde se vea. Se queda con la primera que
 * basta, con la salida más corta. `aceptar(x, elementos)`: el revisor del que llama (p. ej. que revisarProyecto no dé más
 * fallos que antes); si rechaza, se prueba la entrada siguiente. Devuelve {elementos, cambios}.
 */
export const ajustarLectura = (p, {aceptar = null} = {}) => {
  const dur = p.duracion ?? 60;
  const ctx = {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  const malos = new Set(cortos(p).map((x) => x.e));
  const cambios = [];
  // Los cambios se acumulan: cada texto se ajusta viendo los ya ajustados.
  const actuales = [...(p.elementos ?? [])];
  const elementos = actuales.map((e, i) => {
    if (!malos.has(e)) return e;
    const x = ajustar(e);
    actuales[i] = x;
    return x;
  });
  return {elementos, cambios};
  function ajustar(e) {
    const q = textoDeLectura(e, p);
    const nec = necesitaLeer(q);
    const desde = e.desde ?? 0, hasta = e.hasta ?? dur;
    const enT = (t) => ctx.tramos.find((x) => t >= x.desde - 1e-6 && t < x.hasta - 1e-6) ?? ctx.tramos.at(-1);
    const pIn = enT(desde);
    const sig = ctx.tramos.find((x) => x.plano === pIn.plano + 1);
    // Entradas posibles, en orden de preferencia: la suya (solo se alarga), el inicio de su plano, el plano siguiente y
    // los planos de alrededor. Para cada una, la salida más corta que basta (en pasos de 0,1 s), sin pasar del máximo de
    // su tipo (revisarLectura: «sobra») ni del final del vídeo.
    const tope = lecturaDe(q.tipo, q.texto).max;
    // Un rótulo del mapa nombra lo que enseña SU plano: antes que estirarlo al plano siguiente (otro encuadre, donde
    // choca o se sale: «Leopard 2» en frente-ucrania 9:16), se adelanta al inicio del suyo.
    const propio = r2(pIn.desde + 0.05);
    const entradas = [...(e.en ? [propio, desde] : [desde, propio]), ...(sig ? [r2(sig.desde + 0.05)] : []),
      ...ctx.tramos.filter((x) => x.hasta > desde - 6 && x.desde < hasta + 6).map((x) => r2(x.desde + 0.05))];
    // Primero con sus fundidos; si no cabe, con fundidos cortos (0,2 s): un texto largo cuyo mínimo roza el máximo de su
    // tipo no se lee entero con fundidos de 0,6 s sin pasarse del máximo.
    for (const fd of [...new Set([e.fundido, FUNDIDO_LECTURA])]) {
      for (const d of [...new Set(entradas)]) {
        const fin = Math.min(dur, tope == null ? d + 8 : d + tope + 2 * FUNDIDO_LECTURA);
        for (let h = r2(Math.max(d + nec, d === desde ? hasta : 0)); h <= fin + 1e-6; h = r2(h + 0.1)) {
          const x = {...e, desde: d, hasta: h, ...(fd !== e.fundido ? {fundido: fd} : {})};
          if (tiempoLegible(x, p, ctx).legible < nec - 0.05) continue;
          // Un texto de pantalla que ahora sigue tras el corte lo hace con la misma función (REELS-CINE §6.4.3: «cruza»).
          const pl = enT(d);
          if (!x.en && h > pl.hasta + 0.5 + 1e-6 && pl.hasta < dur - 1e-6) x.cruza = true;
          // La primera salida que basta para esta entrada; si el revisor la rechaza (pisa a otro texto, cae fuera de la
          // franja nítida, deja un plano sin estreno…), se prueba la entrada siguiente.
          if (aceptar && !aceptar(x, actuales.map((y) => (y === e ? x : y)))) break;
          cambios.push({id: e.id, texto: q.texto, antes: [desde, e.hasta ?? null], despues: [d, h]});
          return x;
        }
      }
    }
    return e;
  }
};

/**
 * `aceptar` para ajustarLectura con un revisor (p. ej. revisarProyecto de servidor/mcp.mjs): vale un cambio que no trae
 * ningún fallo nuevo. El listón sube con cada cambio aceptado.
 */
export const sinFallosNuevos = (revisar, p) => {
  let antes = new Set(revisar(p));
  return (_x, elementos) => {
    const ahora = revisar({...p, elementos});
    if (!ahora.every((f) => antes.has(f) || /^Lectura: «.*» se lee /.test(f))) return false;
    antes = new Set(ahora);
    return true;
  };
};
