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
  // Y nunca dos textos de pantalla a la vez en el mismo hueco (el segundo entra cuando sale el primero).
  const sep = separarPantalla({...p, elementos});
  for (const c of sep.cambios) cambios.push({id: null, texto: c.texto, antes: c.antes.flat(), despues: c.despues.flat()});
  return {elementos: sep.elementos, cambios};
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
    // Ningún texto se adelanta a un plano anterior al suyo (vida por guion: cada texto es de lo que enseña su plano). El
    // 19-10, «Alcance: 4–70 km» y «Gana el PPE» salían a mitad del vídeo, y «≈ 480 km de la costa» en el gancho, antes de
    // que entrase la flota que mide.
    const entradas = [...(e.en ? [propio, desde] : [desde, propio]), ...(sig ? [r2(sig.desde + 0.05)] : []),
      ...ctx.tramos.filter((x) => x.hasta > desde - 6 && x.desde < hasta + 6).map((x) => r2(x.desde + 0.05))]
      .filter((d) => d >= pIn.desde - 1e-6);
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

// ── Textos de pantalla que se pisan ─────────────────────────────────────────────────────────────────────────────────
// Dos títulos (título, subtítulo, aviso, cierre, llamada) en el mismo hueco del overlay, o dos cifras, a la vez se pintan
// uno encima del otro y no se lee ninguno (caso real, 19-10: «El hielo se abre; Rusia vigila» y «Síguenos para el
// próximo mapa» juntos en el cierre del reel del Ártico). El segundo entra cuando el primero ha salido.
// En vertical (reel) la caja de cifra se pinta en la misma franja de arriba que el título (src/overlay.ts): comparten
// hueco y tampoco pueden coincidir (caso real, 19-10: «Dos sismos en nueve horas» encima de «+ 50 000 muertos»).
const huecoDe = (e, p) => (e.tipo === 'titulo' ? `titulo:${e.posicion ?? 'arriba'}`
  : e.tipo === 'cifra' ? ((p?.alto ?? 0) > (p?.ancho ?? 0) ? 'titulo:arriba' : `cifra:${e.posicion ?? ''}`) : null);
/** Lo que necesita en pantalla: su lectura mínima más sus dos fundidos. */
const enPantallaMin = (e, p) => {
  const q = textoDeLectura(e, p);
  return q ? necesitaLeer(q) + 2 * (e.fundido ?? FUNDIDO_LECTURA) : 0;
};

/** Pares de textos de pantalla del mismo hueco que coinciden en el tiempo: [{a, b, desde, hasta, mensaje}]. */
export const revisarSolapesPantalla = (p) => {
  const dur = p.duracion ?? 60;
  const els = (p.elementos ?? []).filter((e) => !e.oculto && huecoDe(e, p) && textoDeLectura(e, p));
  const out = [];
  for (let i = 0; i < els.length; i++) {
    for (let j = i + 1; j < els.length; j++) {
      const [a, b] = [els[i], els[j]];
      if (huecoDe(a, p) !== huecoDe(b, p)) continue;
      const d = Math.max(a.desde ?? 0, b.desde ?? 0), h = Math.min(a.hasta ?? dur, b.hasta ?? dur);
      if (h - d <= 0.05) continue;
      const ta = textoDeLectura(a, p).texto, tb = textoDeLectura(b, p).texto;
      out.push({a: a.id ?? null, b: b.id ?? null, desde: r2(d), hasta: r2(h), mensaje: `«${ta}» y «${tb}» están a la vez en el ` +
        `mismo hueco de pantalla (${r2(d)}–${r2(h)} s): se pisan y no se lee ninguno. El segundo entra cuando sale el primero ` +
        '(recortar_vidas lo hace solo, respetando la lectura de los dos).'});
    }
  }
  return out;
};

/**
 * Corrección: en cada hueco, por orden de entrada, cada texto entra cuando sale el anterior. Si no le queda su lectura
 * antes del final, el anterior se acorta hasta su mínimo y, si aún no cabe, los dos se adelantan. Devuelve {elementos, cambios}.
 */
export const separarPantalla = (p) => {
  const dur = p.duracion ?? 60;
  const elementos = (p.elementos ?? []).map((e) => ({...e}));
  const cambios = [];
  const grupos = new Map();
  for (const e of elementos) {
    if (e.oculto || !huecoDe(e, p) || !textoDeLectura(e, p)) continue;
    const k = huecoDe(e, p);
    grupos.set(k, [...(grupos.get(k) ?? []), e]);
  }
  for (const lista of grupos.values()) {
    lista.sort((x, y) => (x.desde ?? 0) - (y.desde ?? 0));
    for (let i = 1; i < lista.length; i++) {
      const a = lista[i - 1], b = lista[i];
      const finA = a.hasta ?? dur;
      if (finA - (b.desde ?? 0) <= 0.05) continue;
      const antes = [[a.desde, a.hasta], [b.desde, b.hasta]];
      const nA = enPantallaMin(a, p), nB = enPantallaMin(b, p);
      const largoB = Math.max(nB, (b.hasta ?? dur) - (b.desde ?? 0));
      const a0 = {...a}, b0h = b.hasta;
      // a sale como pronto a su mínimo y b entra entonces; si con los cortes (el motor recorta al corte) alguno no se
      // lee, los dos se adelantan de 0,1 en 0,1 s (hasta 8 s) hasta que se leen los dos.
      const ctx = {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
      const lee = (x) => tiempoLegible(x, p, ctx).legible >= necesitaLeer(textoDeLectura(x, p)) - 0.05;
      for (let k = 0; k <= 80; k++) {
        // a no se adelanta a la salida del texto anterior del hueco (ya separado): si no, vuelven a pisarse (Taiwán 90 s,
        // 20-10: el título del gancho y la primera cartela, al separar la segunda).
        const previo = i >= 2 ? (lista[i - 2].hasta ?? dur) : 0;
        const ad = r2(Math.max(0, previo, Math.min(a0.desde ?? 0, (a0.desde ?? 0) - k * 0.1)));
        const ah = r2(Math.max(ad + nA, Math.min(finA - k * 0.1, dur - nB)));
        // Lo que llegaba al final (la llamada del cierre) sigue llegando: el vídeo no acaba mudo.
        const bd = ah, bh = r2((b0h ?? dur) >= dur - 1e-6 ? dur : Math.min(dur, bd + largoB));
        Object.assign(a, {desde: ad, hasta: ah});
        Object.assign(b, {desde: bd, hasta: bh});
        if (bh - bd >= nB - 1e-6 && lee(a) && lee(b)) break;
      }
      // Lo que ahora sigue tras un corte lo hace con la misma función (REELS-CINE §6.4.3: «cruza»).
      for (const x of [a, b]) {
        const pl = ctx.tramos.find((t) => x.desde >= t.desde - 1e-6 && x.desde < t.hasta - 1e-6);
        if (pl && (x.hasta ?? dur) > pl.hasta + 0.5 + 1e-6 && pl.hasta < dur - 1e-6) x.cruza = true;
      }
      if (b.hasta === dur && b.hasta != null && antes[1][1] == null) b.hasta = null;
      cambios.push({texto: `${textoDeLectura(a, p).texto} / ${textoDeLectura(b, p).texto}`, antes, despues: [[a.desde, a.hasta], [b.desde, b.hasta]]});
    }
  }
  return {elementos, cambios};
};
