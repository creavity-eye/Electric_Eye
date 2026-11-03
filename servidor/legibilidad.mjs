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

/** Vista de la cámara en el segundo t (null si no hay cámara). */
const vistaEn = (pls, t) => {
  if (!pls.length) return null;
  const pl = [...pls].reverse().find((q) => q[0].t <= t + 1e-6) ?? pls[0];
  return vistaEnPlano(pl, t);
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

/**
 * ¿Está el punto `en` en el encuadre seguro en el segundo t? En cuadro (enCuadro: en el reel, la franja B) y, en el atlas
 * con profundidad de campo, dentro de la franja nítida (la misma que el revisor, servidor/mcp.mjs: del −30 % al +34 % del
 * alto alrededor del centro óptico).
 */
export const enEncuadreSeguro = (p, pls, en, t) => {
  if (!en || !pls.length) return true;
  const pl = [...pls].reverse().find((q) => q[0].t <= t + 1e-6) ?? pls[0];
  const v = vistaEnPlano(pl, t);
  if (p.opciones?.globo && v.zoom < 3) return true;
  const ancho = p.ancho ?? 1920, alto = p.alto ?? 1080;
  const W = anchoRef(ancho, alto);
  const dy = desfaseOptico(ancho, alto);
  const q = proyectar(v, en, dy);
  if (!q) return false;
  // Franja desenfocada (lente del atlas): fuera de la franja nítida no se lee.
  if (p.estilo === 'atlas' && (p.opciones?.desenfoque ?? 0.6) > 0.2 && (q.y - dy > 0.34 * ALTO || q.y - dy < -0.3 * ALTO)) return false;
  if (esFormatoReel(ancho, alto)) {
    // Reel: columna útil x 120–960 y franja B (y 470–1050 de 1920) más los 120 px que el motor de rótulos sube un rótulo
    // para meterlo en ella (src/capas.ts, encajarRotulos); por debajo de 1050 está la leyenda.
    const u = W / 1080;
    return q.x >= (120 - 540) * u && q.x <= (960 - 540) * u && q.y >= (350 - 960) * u && q.y <= (1050 - 960) * u;
  }
  const mx = 0.04 * W, my = 0.04 * ALTO;
  return Math.abs(q.x) <= W / 2 - mx && q.y >= -ALTO / 2 + my && q.y <= ALTO / 2 - my;
};

/** Piezas del mapa con punto que se cortan al cambiar de plano (rótulos, pins y columnas). */
const DE_MAPA = new Set(['texto', 'pin', 'columna']);
/** Fracción mínima de su tramo en un plano siguiente en la que el punto tiene que seguir en el encuadre seguro. */
export const CRUCE_SEGURO = 0.8;

/**
 * Primer corte de cámara en el que un elemento del mapa que cruza de plano deja de estar en el encuadre seguro: el
 * segundo del corte, o null si puede seguir (o no cruza). Regla general de los cruces (docs/APRENDIZAJES.md, regla 25):
 * un rótulo que se alarga para dar tiempo a leerlo solo pasa al plano siguiente si su punto queda allí dentro del cuadro
 * útil y fuera de la franja desenfocada; si no, se corta con el cambio de plano («Kinmen» y «Matsu» en el reel de Taiwán
 * acababan fuera del cuadro del plano siguiente; «Cierre del norte», en la franja desenfocada).
 */
export const cruceInseguro = (e, p, ctx = null) => {
  // Solo en el reel (9:16): en 16:9 el cuadro es ancho y las cadenas de valor ya encajan sus fichas por plano.
  if (!e || e.oculto || !DE_MAPA.has(e.tipo) || !Array.isArray(e.en) || !esFormatoReel(p.ancho ?? 1920, p.alto ?? 1080)) return null;
  const c = ctx ?? {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  if (!c.pls.length || c.tramos.length < 2) return null;
  const dur = p.duracion ?? 60;
  const desde = e.desde ?? 0, hasta = e.hasta ?? dur;
  const f = e.fundido ?? FUNDIDO_LECTURA;
  const propio = c.tramos.find((x) => desde >= x.desde - 1e-6 && desde < x.hasta - 1e-6) ?? c.tramos[0];
  for (const tr of c.tramos) {
    if (tr.desde < propio.hasta - 1e-6 || tr.desde >= hasta - f - 1e-6) continue;
    const a = tr.desde, b = Math.min(hasta, tr.hasta);
    let n = 0, bien = 0;
    for (let t = a + 0.02; t <= b + 1e-9; t += PASO_LEGIBLE) { n++; if (enEncuadreSeguro(p, c.pls, e.en, t)) bien++; }
    if (n && bien < CRUCE_SEGURO * n) return r2(tr.desde);
  }
  return null;
};

/** Corta en el cambio de plano todo cruce inseguro (cruceInseguro). Devuelve {elementos, cambios}. */
export const cortarCrucesInseguros = (p, ctx = null) => {
  const c = ctx ?? {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  const cambios = [];
  const elementos = (p.elementos ?? []).map((e) => {
    const corte = cruceInseguro(e, p, c);
    if (corte == null) return e;
    cambios.push({id: e.id ?? null, texto: textoDeLectura(e, p)?.texto ?? e.texto ?? e.nombre ?? e.tipo, antes: [e.desde ?? 0, e.hasta ?? null],
      despues: [e.desde ?? 0, corte], cruce: true});
    return {...e, hasta: corte};
  });
  return {elementos, cambios};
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
  const ctx = {tramos: tramosDePlanos(p), pls: planosDe(p.camara)};
  // Antes de nada, los cruces de plano que dejan el punto fuera del encuadre seguro se cortan en el corte (regla 25);
  // lo que entonces no se deja leer se ajusta abajo (sin volver a cruzar mal).
  const cruces = cortarCrucesInseguros(p, ctx);
  p = {...p, elementos: cruces.elementos};
  if (cruces.cambios.length) aceptar?.rebase?.(cruces.elementos);
  const dur = p.duracion ?? 60;
  const malos = new Set([...cortos(p).map((x) => x.e), ...solapesTitulo(p).map((x) => x.rotulo)]);
  const cambios = [...cruces.cambios];
  // Los cambios se acumulan: cada texto se ajusta viendo los ya ajustados.
  const actuales = [...(p.elementos ?? [])];
  const elementos = actuales.map((e, i) => {
    if (!malos.has(e)) return e;
    const x = ajustar(e);
    actuales[i] = x;
    return x;
  });
  // Y nunca dos textos de pantalla a la vez en el mismo hueco (el segundo entra cuando sale el primero).
  const sep = separarPantalla({...p, elementos: separarTituloMapa({...p, elementos}).elementos});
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
    // Un rótulo del mapa no entra mientras un título de pantalla tapa su sitio (iPhone EN 16:9, 27-10: «TSMC · Taiwan»
    // adelantado al inicio del plano 0 quedaba bajo «THE IPHONE SUPPLY CHAIN»): también puede entrar cuando sale el título.
    const trasTitulo = e.en ? actuales.filter((y) => y.tipo === 'titulo' && !y.oculto && y.hasta != null && y.hasta > desde - 6 &&
      y.hasta < hasta + 6).map((y) => r2(y.hasta + 0.05)) : [];
    const entradas = [...(e.en ? [propio, desde] : [desde, propio]), ...trasTitulo, r2(pIn.desde), ...(sig ? [r2(sig.desde + 0.05)] : []),
      ...ctx.tramos.filter((x) => x.hasta > desde - 6 && x.desde < hasta + 6).map((x) => r2(x.desde + 0.05))]
      .filter((d) => d >= pIn.desde - 1e-6);
    // Primero con sus fundidos; si no cabe, con fundidos cortos (0,2 s): un texto largo cuyo mínimo roza el máximo de su
    // tipo no se lee entero con fundidos de 0,6 s sin pasarse del máximo.
    // Y, para la regla de los 3 s en planos de 3 s del reel, con fundidos mínimos (0,05 s) y entrando justo con el corte.
    for (const fd of [...new Set([e.fundido, FUNDIDO_LECTURA, 0.05])]) {
      for (const d of [...new Set(entradas)]) {
        const fin = Math.min(dur, tope == null ? d + 8 : d + tope + 2 * FUNDIDO_LECTURA);
        for (let h = r2(Math.max(d + nec + 2 * FUNDIDO_LECTURA, d === desde ? hasta : 0)); h <= fin + 1e-6; h = r2(h + 0.1)) {
          const x = {...e, desde: d, hasta: h, ...(fd !== e.fundido ? {fundido: fd} : {})};
          // Un cruce al plano siguiente con el punto fuera del encuadre seguro no vale (alargar más tampoco).
          if (cruceInseguro(x, p, ctx) != null) break;
          if (tiempoLegible(x, p, ctx).legible < nec - 0.05) continue;
          // Nunca bajo un título de pantalla: esta entrada no vale (se prueba la siguiente).
          if (x.en && solapesTitulo({...p, elementos: actuales.map((y) => (y === e ? x : y))}, x).length) break;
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
    // Último recurso (regla de los 3 s): un rótulo del mapa que no se deja leer 3 s en ningún sitio sin pisar a otro
    // texto se retira; un destello ilegible o pisado es peor que no ponerlo.
    if (e.en && ['texto', 'pin', 'columna'].includes(e.tipo) &&
      (!aceptar || aceptar({...e, oculto: true}, actuales.map((y) => (y === e ? {...e, oculto: true} : y))))) {
      cambios.push({id: e.id, texto: q.texto, antes: [desde, e.hasta ?? null], despues: null, retirado: true});
      return {...e, oculto: true};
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
  const aceptar = (_x, elementos) => {
    const ahora = revisar({...p, elementos});
    if (!ahora.every((f) => antes.has(f) || /^Lectura: «.*» (se lee |\(.*\) dura menos )/.test(f))) return false;
    antes = new Set(ahora);
    return true;
  };
  // Nuevo listón tras un cambio que no se somete a examen (el corte de los cruces inseguros de ajustarLectura).
  aceptar.rebase = (elementos) => { antes = new Set(revisar({...p, elementos})); };
  return aceptar;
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

// ── Títulos de pantalla encima de rótulos del mapa ──────────────────────────────────────────────────────────────────
// La caja del título (src/overlay.ts, pintarTitulo y pintarTituloReel) es opaca: un rótulo o la etiqueta de un pin que
// cae debajo se pinta pisado por el título y ninguno de los dos se lee (caso real, 27-10: la cadena del iPhone en inglés
// 16:9 abría con «THE IPHONE SUPPLY CHAIN / Made in Asia, designed in California» encima de «TSMC · Taiwan / Samsung
// Electronics…»). Se mide sin render, con la misma cámara que el revisor (servidor/reencuadre.mjs), en px del encuadre de
// referencia (alto 540, origen en el centro del cuadro, y hacia abajo).

/** Ancho aproximado (px) de un texto de `n` letras a `tam` px con `esp` px de espaciado entre letras. */
const anchoTexto = (texto, tam, esp = 0, mayus = false) => String(texto ?? '').length * (tam * (mayus ? 0.64 : 0.52) + esp);

/** Caja [x0, y0, x1, y1] de un título de pantalla (lo que pinta src/overlay.ts), o null si no lleva texto. */
export const cajaTitulo = (e, p) => {
  if (e.tipo !== 'titulo' || !String(e.texto ?? '').trim()) return null;
  const ancho = p.ancho ?? 1920, alto = p.alto ?? 1080;
  const W = anchoRef(ancho, alto), k = ALTO / alto;
  if (esFormatoReel(ancho, alto)) {
    // pintarTituloReel: caja segura x 120–960; arriba en y 372 (bajo la fecha); 72 px (44 el subtítulo), hasta 2 líneas.
    const s = W / 1080;
    const tam = e.lectura === 'subtitulo' ? 44 : 72;
    const maxA = 840 - 44;
    const a = anchoTexto(e.texto, tam, 2, true);
    const lineas = Math.min(2, Math.max(1, Math.ceil(a / maxA)));
    const anchoCaja = Math.min(maxA, a) + 44 + (e.subtitulo ? 0 : 0);
    const altoCaja = (tam * 80 / 72) * lineas + (e.subtitulo ? 56 : 0) + 26.4;
    const y0 = 372 - 960;
    return [-anchoCaja / 2 * s, y0 * s, anchoCaja / 2 * s, (y0 + altoCaja) * s];
  }
  // pintarTitulo: 74 px (92 en vertical) sobre el lado corto de 1080, subtítulo 28 (36), relleno 26; ≤ 88 % del ancho.
  const u = Math.min(ancho, alto) / 1080;
  const vertical = alto > ancho;
  let tam = (vertical ? 92 : 74) * u, tamSub = (vertical ? 36 : 28) * u;
  const pad = 26 * u;
  let aT = anchoTexto(e.texto, tam, 3 * u, true), aS = e.subtitulo ? anchoTexto(e.subtitulo, tamSub) : 0;
  const f = Math.min(1, (ancho * 0.88 - pad * 2) / Math.max(1, aT, aS));
  tam *= f; tamSub *= f; aT *= f; aS *= f;
  const anchoCaja = Math.max(aT, aS) + pad * 2;
  const altoCaja = tam * 1.15 + (e.subtitulo ? tamSub * 1.6 : 0) + pad * 1.4;
  const y = e.posicion === 'arriba' ? alto * (vertical ? 0.15 : 0.08)
    : e.posicion === 'abajo' ? alto * (vertical ? 0.76 : 0.92) - altoCaja : (alto - altoCaja) / 2;
  // A px de referencia, con el origen en el centro del cuadro.
  return [(-anchoCaja / 2) * k, (y - alto / 2) * k, (anchoCaja / 2) * k, (y + altoCaja - alto / 2) * k];
};

/** Texto de mapa que se lee (rótulo, etiqueta de pin, columna con texto) y su caja relativa a su punto, o null. */
const cajaMapa = (e, p) => {
  if (!Array.isArray(e.en) || !['texto', 'pin', 'columna'].includes(e.tipo)) return null;
  const q = textoDeLectura(e, p);
  if (!q) return null;
  const tam = e.tipo === 'texto' ? Math.max(16, e.tamano ?? 18) : 15;
  const lineas = String(q.texto).split(/\n| \/ /);
  const ancho = Math.min(14 * tam, Math.max(...lineas.map((l) => l.length)) * tam * 0.62) + 12;
  const alto = Math.max(1, Math.ceil((String(q.texto).length * tam * 0.62) / (14 * tam))) * tam * 1.25 + 8;
  // La etiqueta del pin va encima o debajo de su punto según el estilo: caja que cubre los dos lados.
  const arriba = e.tipo === 'pin' ? alto + tam * 1.6 : alto / 2, abajo = e.tipo === 'pin' ? alto + tam * 0.6 : alto / 2;
  return {texto: q.texto, caja: [-ancho / 2, -arriba, ancho / 2, abajo]};
};

/**
 * Títulos de pantalla que pisan un rótulo del mapa: [{titulo, rotulo, t, mensaje}] (`titulo` y `rotulo`, los elementos).
 * Con `solo`, solo los pares en los que está ese elemento.
 */
const solapesTitulo = (p, solo = null) => {
  const dur = p.duracion ?? 60;
  const els = (p.elementos ?? []).filter((e) => !e.oculto);
  const titulos = els.filter((e) => cajaTitulo(e, p));
  if (!titulos.length) return [];
  const pls = planosDe(p.camara);
  if (!pls.length) return [];
  const cortes = tramosDePlanos(p).slice(1).map((x) => x.desde);
  const mapas = els.filter((e) => cajaMapa(e, p));
  const ancho = p.ancho ?? 1920, alto = p.alto ?? 1080;
  const out = [];
  for (const ti of titulos) {
    const ct = cajaTitulo(ti, p);
    const [td, th] = vidaEnPlanos(ti, cortes, dur);
    const ft = (ti.fundido ?? FUNDIDO_LECTURA) / 2;
    for (const m of mapas) {
      if (solo && solo !== ti && solo !== m) continue;
      const [md, mh] = vidaEnPlanos(m, cortes, dur);
      const fm = (m.fundido ?? FUNDIDO_LECTURA) / 2;
      const a = Math.max(td + ft, md + fm), b = Math.min(th - ft, mh - fm);
      if (b <= a) continue;
      const cm = cajaMapa(m, p);
      for (let t = a; t <= b + 1e-9; t += 0.25) {
        const v = vistaEn(pls, t);
        if (!v) break;
        if (p.opciones?.globo && v.zoom < 3) break;
        const q = proyectar(v, m.en, desfaseOptico(ancho, alto));
        if (!q) continue;
        const [x0, y0, x1, y1] = [q.x + cm.caja[0], q.y + cm.caja[1], q.x + cm.caja[2], q.y + cm.caja[3]];
        if (x1 <= ct[0] || x0 >= ct[2] || y1 <= ct[1] || y0 >= ct[3]) continue;
        const tt = r2(t);
        out.push({titulo: ti, rotulo: m, t: tt, mensaje: `el título «${ti.texto}» tapa «${cm.texto}» hacia el segundo ${tt}: dos ` +
          'textos no se pisan nunca. Haz que el rótulo entre cuando sale el título o muévelo fuera de su caja (ajustar_lectura lo hace solo).'});
        break;
      }
    }
  }
  return out;
};

/** Títulos de pantalla encima de rótulos del mapa: [{titulo, rotulo, t, mensaje}] con los ids. Fallo duro del revisor. */
export const revisarSolapesTitulo = (p) => solapesTitulo(p).map((x) => ({...x, titulo: x.titulo.id ?? null, rotulo: x.rotulo.id ?? null}));

/**
 * Corrección: cada rótulo que un título pisa entra cuando sale el título (y dura al menos lo que tenía, o su lectura);
 * si así no se lee antes de su final, el título sale antes (sin bajar de su propia lectura). Devuelve {elementos, cambios}.
 */
export const separarTituloMapa = (p) => {
  const dur = p.duracion ?? 60;
  let elementos = (p.elementos ?? []).map((e) => ({...e}));
  const cambios = [];
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    const s = solapesTitulo({...p, elementos})[0];
    if (!s) break;
    const {titulo: ti, rotulo: m} = s;
    const q = textoDeLectura(m, p);
    const nec = necesitaLeer(q) + 2 * (m.fundido ?? FUNDIDO_LECTURA);
    const antes = [m.desde, m.hasta];
    const largo = Math.max(nec, (m.hasta ?? dur) - (m.desde ?? 0));
    const d = r2((ti.hasta ?? dur) + 0.05);
    if (d + nec <= dur + 1e-6) {
      Object.assign(m, {desde: d, hasta: m.hasta == null ? null : r2(Math.min(dur, d + largo))});
    } else {
      // Sin sitio tras el título: el rótulo se queda y el título se apaga (no hay forma de que no se pisen).
      ti.oculto = true;
    }
    cambios.push({id: m.id, texto: q.texto, antes, despues: [m.desde, m.hasta]});
  }
  return {elementos, cambios};
};

/**
 * Rótulos del mapa que el revisor da por pisados (««A» y «B» se pisan en pantalla hacia el segundo T»): se separan en el
 * tiempo. Se prueba, en orden, que el primero salga cuando entra el segundo, que el segundo entre cuando sale el primero
 * y, si nada vale, retirar el que no es pieza (un rótulo pisado no se lee). Vale el cambio que quita el solape sin traer
 * otro fallo (salvo de lectura, que se ajusta después). `revisar`: revisarProyecto del conector. Devuelve {elementos, cambios}.
 */
export const separarRotulosPisados = (p, revisar) => {
  let els = [...(p.elementos ?? [])];
  const cambios = [];
  const lectura = (f) => /^Lectura: /.test(f);
  for (let vuelta = 0; vuelta < 12; vuelta++) {
    const antes = revisar({...p, elementos: els});
    const m = antes.map((f) => f.match(/^«(.+)» y «(.+)» se pisan en pantalla hacia el segundo ([\d.]+)/)).find(Boolean);
    if (!m) break;
    const [, a, b, ts] = m, t = Number(ts);
    const vivo = (n) => els.findIndex((e) => !e.oculto && (e.texto ?? e.nombre) === n && (e.desde ?? 0) <= t + 0.5 && (e.hasta ?? 1e9) >= t - 0.5);
    const ia = vivo(a), ib = vivo(b);
    if (ia < 0 || ib < 0) break;
    const [i1, i2] = (els[ia].desde ?? 0) <= (els[ib].desde ?? 0) ? [ia, ib] : [ib, ia];
    const e1 = els[i1], e2 = els[i2];
    const d2 = e2.hasta - e2.desde;
    const pruebas = [
      [i1, {...e1, hasta: r2(e2.desde - 0.05)}],
      [i2, {...e2, desde: r2(e1.hasta + 0.05), hasta: r2(e1.hasta + 0.05 + d2)}],
      ...[[i2, e2], [i1, e1]].filter(([, e]) => e.tipo === 'texto').map(([i, e]) => [i, {...e, oculto: true}]),
    ].filter(([, x]) => x.oculto || x.hasta > x.desde + 1);
    const base = new Set(antes);
    let hecho = false;
    for (const [i, x] of pruebas) {
      const prueba = els.map((y, k) => (k === i ? x : y));
      const ahora = revisar({...p, elementos: prueba});
      const sinLectura = (xs) => xs.filter((f) => !lectura(f)).length;
      if (sinLectura(ahora) >= sinLectura(antes) || !ahora.every((f) => base.has(f) || lectura(f))) continue;
      cambios.push({texto: x.texto ?? x.nombre, antes: [els[i].desde, els[i].hasta], despues: x.oculto ? null : [x.desde, x.hasta]});
      els = prueba;
      hecho = true;
      break;
    }
    if (!hecho) break;
  }
  return {elementos: els, cambios};
};
