// Reencuadre de la cámara al cambiar de formato (16:9 ↔ 9:16, 4:5, 1:1…) y comprobación de lo que queda fuera de cuadro.
//
// Una sola copia, en JavaScript sin dependencias, para todos: el editor (src/proyecto.ts → cambiarFormato, botones
// ▭ Horizontal / ▯ Reel y selector de formato), la herramienta MCP cambiar_formato y el revisor (servidor/mcp.mjs) y el
// generador de la galería (scripts/escenarios/generar.mjs). Los tipos para TypeScript están en reencuadre.d.mts.
//
// Encargo del 18-10 (reel de Irán 9:16): restar 0,8 de zoom a todos los planos dejaba el encuadre del horizontal
// recortado por el centro: lo que el plano contaba (bases, flota, rutas) caía fuera o en el borde. Ahora cada plano se
// reencuadra con lo que se veía en el formato de origen: se toman los puntos de sus piezas (pins, zonas, textos, rutas,
// columnas, ataques) que estaban en cuadro, y se buscan el centro y el zoom (lo más cerrado posible, nunca más que el
// original) que los meten en la zona útil del formato nuevo (en vertical, la zona segura de la app y la franja nítida).
// El mismo desplazamiento y cambio de zoom se aplica a todas las tomas del plano: el movimiento (acercamiento, giro,
// paneo) se conserva.
//
// Modelo de la cámara: el de MapLibre con perspectiva (campo vertical 32,4°, src/camara.ts), en el encuadre de
// referencia de 540 px de alto (ALTO_REFERENCIA): mismo modelo que el revisor (enPantalla).

const ALTO = 540;
const CAMPO = 32.4;
const D = (0.5 * ALTO) / Math.tan((CAMPO * Math.PI) / 360);
const rad = (g) => (g * Math.PI) / 180;

/** Coordenadas de mundo (0–1) de Web Mercator. */
export const aMerc = ([lon, lat]) => [(lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) / Math.PI) / 2];
export const deMerc = ([x, y]) => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];

/** Ancho del encuadre de referencia (px) de un formato: 960 en 16:9, 303,75 en 9:16. */
export const anchoRef = (ancho, alto) => (ALTO * ancho) / alto;

/**
 * Centro óptico del reel (docs/REELS-ESPECIFICACION.md §2 y §7.1): en 9:16 el sujeto va en y = 760 de 1920, el centro de
 * la franja B (mapa y rótulos), no en el centro del cuadro (960), que cae sobre la leyenda fija. La cámara lo hace con un
 * desplazamiento de lente (padding de MapLibre, src/camara.ts → ponerVista): el centro de cada toma se pinta en y = 760 y
 * la perspectiva sale de ahí. En los demás formatos, el centro del cuadro.
 */
export const CENTRO_OPTICO_REEL = 760 / 1920;
export const esFormatoReel = (ancho, alto) => alto > ancho * 1.5;
/** Fracción del alto en la que cae el centro de la toma (0,5 salvo en el reel). */
export const fraccionCentroOptico = (ancho, alto) => (esFormatoReel(ancho, alto) ? CENTRO_OPTICO_REEL : 0.5);
/** Desplazamiento (px del encuadre de referencia, y hacia abajo) del centro óptico respecto al centro del cuadro: −56,25 en 9:16. */
export const desfaseOptico = (ancho, alto) => (fraccionCentroOptico(ancho, alto) - 0.5) * ALTO;

/**
 * Dónde cae `en` con la vista v (px desde el centro óptico del cuadro de referencia, y hacia abajo; con `dy`, el desfase
 * del centro óptico, desde el centro del cuadro) y la escala de la perspectiva; null si queda detrás del horizonte.
 */
export const proyectar = (v, en, desfase = 0) => {
  const mundo = 512 * 2 ** v.zoom;
  const [x0, y0] = aMerc(v.centro);
  const [x1, y1] = aMerc(en);
  // El mapa repite el mundo a lo ancho: un punto se ve en la copia más cercana al centro (una vista centrada en el
  // Pacífico enseña California a la derecha de Japón; sin esto el revisor la daba por fuera del cuadro).
  const ddx = x1 - x0 - Math.round(x1 - x0);
  const dx = ddx * mundo, dy = (y1 - y0) * mundo;
  const r = -rad(v.rumbo ?? 0);
  const gx = dx * Math.cos(r) - dy * Math.sin(r);
  const gy = dx * Math.sin(r) + dy * Math.cos(r);
  const inc = rad(v.inclinacion ?? 55);
  const fondo = D - gy * Math.sin(inc);
  if (fondo <= 0.2 * D) return null;
  const k = D / fondo;
  return {x: gx * k, y: gy * Math.cos(inc) * k + desfase, k};
};

/** Desplaza el centro de la vista para que lo que está en (sx, sy) de la pantalla pase al centro (aprox. lineal). */
const moverCentro = (v, sx, sy) => {
  const mundo = 512 * 2 ** v.zoom;
  const inc = rad(v.inclinacion ?? 55);
  const gx = sx, gy = sy / Math.max(0.2, Math.cos(inc));
  const r = rad(v.rumbo ?? 0);
  const dx = gx * Math.cos(r) - gy * Math.sin(r);
  const dy = gx * Math.sin(r) + gy * Math.cos(r);
  const [x0, y0] = aMerc(v.centro);
  return deMerc([x0 + dx / mundo, y0 + dy / mundo]);
};

/** Zona del sujeto en el reel (px de 1080×1920): franja B y 85 % de los 840 px útiles. */
export const REEL_ZONA = {y0: 470, y1: 1050, medioAncho: 357};

/** Zona segura por defecto (px sobre 1080 de ancho; la «estándar» de src/formatos.ts). */
export const ZONA_ESTANDAR = {arriba: 220, abajo: 380, derecha: 140, izquierda: 40};

/**
 * Zona útil para el foco de un plano, en px desde el centro del cuadro de referencia: [x0, y0, x1, y1]. En vertical, la
 * zona segura de la app (arriba la cabecera, abajo el pie de texto, a la derecha los botones) y la franja nítida de la
 * lente del atlas (del 18 al 80 % del alto); en horizontal, el cuadro con un margen. `margen` (fracción del ancho)
 * deja sitio a las piezas y sus rótulos.
 */
export const zonaUtil = (ancho, alto, zona = ZONA_ESTANDAR, margen = 0.05) => {
  const W = anchoRef(ancho, alto), H = ALTO;
  const m = margen * W;
  if (esFormatoReel(ancho, alto)) {
    // Reel (§2, §5.1 y §7.1): las piezas en la franja B (y 470–1050) y el sujeto en como mucho el 85 % del ancho útil
    // (714 de 840 px, centrado en x = 540). La franja es simétrica respecto al centro óptico (y = 760).
    const u = W / 1080;
    const [x0, x1, y0, y1] = [540 - REEL_ZONA.medioAncho, 540 + REEL_ZONA.medioAncho, REEL_ZONA.y0, REEL_ZONA.y1];
    return [(x0 - 540) * u + m, (y0 - 960) * u + m * 0.5, (x1 - 540) * u - m, (y1 - 960) * u - m * 0.5];
  }
  if (alto > ancho) {
    const u = W / 1080;
    return [-W / 2 + Math.max(zona.izquierda ?? 40, 40) * u + m, -H / 2 + Math.max(zona.arriba * u, 0.18 * H),
      W / 2 - zona.derecha * u - m, H / 2 - Math.max(zona.abajo * u, 0.2 * H)];
  }
  return [-W / 2 + m, -H / 2 + 0.13 * H, W / 2 - m, H / 2 - 0.13 * H];
};

/** Tomas de la cámara agrupadas en planos (una toma con `corte` empieza plano; como planosDe de src/camara.ts). */
export const planosDe = (camara) => {
  const planos = [];
  for (const k of [...(camara ?? [])].sort((a, b) => a.t - b.t)) {
    if (!planos.length || k.corte) planos.push([k]);
    else planos[planos.length - 1].push(k);
  }
  return planos;
};

/** Vista del plano en el segundo t (interpolación lineal entre sus tomas; antes de la primera o tras la última, la del borde). */
export const vistaEnPlano = (pl, t) => {
  if (t <= pl[0].t) return pl[0];
  for (let i = 1; i < pl.length; i++) {
    if (t <= pl[i].t) {
      const a = pl[i - 1], b = pl[i];
      const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
      const m = (x, y) => x + (y - x) * f;
      return {t, centro: [m(a.centro[0], b.centro[0]), m(a.centro[1], b.centro[1])], zoom: m(a.zoom, b.zoom),
        rumbo: m(a.rumbo ?? 0, b.rumbo ?? 0), inclinacion: m(a.inclinacion ?? 55, b.inclinacion ?? 55)};
    }
  }
  return pl[pl.length - 1];
};

/**
 * Plano con el globo terráqueo a la vista (opción globo y zoom < 3): la proyección plana de este módulo no vale ahí
 * (el mundo es una esfera); esos planos no se reencuadran ni se revisan.
 */
const esGlobo = (p, pl) => Boolean(p.opciones?.globo) && pl.some((k) => k.zoom < 3);

/** Elementos que no están en el mapa (paneles del overlay) o que no tienen un punto propio. */
const SIN_PUNTO = new Set(['titulo', 'fecha', 'leyenda', 'cifra', 'grafico', 'situacion', 'capa', 'epoca', 'foco', 'apagon', 'recorte', 'territorio', 'frente', 'detalle']);

/**
 * Puntos [lon, lat] de un elemento que el plano tiene que enseñar (una zona, su borde; una ruta, sus vértices). Un país
 * resaltado cuenta por el punto de su nombre (`lugarPais(iso)`, si se da): su nombre tiene que leerse en el plano.
 */
export const puntosDe = (e, lugarPais = null) => {
  if (!e || e.oculto || SIN_PUNTO.has(e.tipo)) return [];
  if (e.tipo === 'pais') {
    const q = lugarPais?.(e.iso ?? e.pais);
    return Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]) ? [q] : [];
  }
  const pts = [];
  const ok = (q) => Array.isArray(q) && q.length >= 2 && Number.isFinite(q[0]) && Number.isFinite(q[1]);
  if (ok(e.en)) {
    pts.push(e.en);
    if (e.tipo === 'zona' && e.radioKm > 0) {
      const dLat = e.radioKm / 111.32, dLon = e.radioKm / (111.32 * Math.max(0.1, Math.cos(rad(e.en[1]))));
      pts.push([e.en[0] + dLon, e.en[1]], [e.en[0] - dLon, e.en[1]], [e.en[0], e.en[1] + dLat], [e.en[0], e.en[1] - dLat]);
    }
  }
  if (Array.isArray(e.puntos)) {
    const v = e.puntos.filter(ok);
    const paso = Math.max(1, Math.ceil(v.length / 24));
    // Los vértices de en medio de una línea van marcados: cuentan menos que sus extremos (focoDePlanos).
    v.forEach((q, i) => { if (i % paso === 0 || i === v.length - 1) pts.push(i === 0 || i === v.length - 1 ? q : Object.assign([...q], {interior: true})); });
  }
  for (const c of ['origen', 'destino']) if (ok(e[c])) pts.push(e[c]);
  if (Array.isArray(e.paso)) for (const q of e.paso) if (ok(q)) pts.push(q);
  return pts;
};

const activo = (e, t0, t1) => (e.desde ?? 0) < t1 && (e.hasta == null || e.hasta > t0);

/**
 * Puntos de foco de cada plano en el formato (ancho × alto) de la cámara dada, en sus momentos (inicio, mitad, final).
 * Protagonistas: las piezas que entran en el plano (su `desde` cae en él): cuentan si están en cuadro (de una línea, los
 * extremos; sus vértices de en medio, solo en el 60 % central). Contexto: las que vienen de planos anteriores (un país,
 * una base que sigue ahí): solo si estaban en la mitad central del cuadro. Así el vertical enseña lo que el plano
 * cuenta sin abrirse para meter todo lo que el horizontal, tres veces más ancho, tenía en los bordes.
 * Devuelve [{t0, t1, pl, momentos:[{t, pts}]}].
 */
export const focoDePlanos = (p, camara = p.camara, ancho = p.ancho, alto = p.alto, lugarPais = null) => {
  const planos = planosDe(camara);
  const W = anchoRef(ancho, alto);
  const dy = desfaseOptico(ancho, alto);
  const dur = p.duracion ?? 60;
  return planos.map((pl, i) => {
    const t0 = pl[0].t, t1 = i + 1 < planos.length ? planos[i + 1][0].t : Math.max(t0 + 0.1, dur);
    const tiempos = [t0 + 0.05 * (t1 - t0), (t0 + t1) / 2, t1 - 0.05 * (t1 - t0)];
    const momentos = tiempos.map((t) => {
      const v = vistaEnPlano(pl, t);
      const pts = [];
      for (const e of p.elementos ?? []) {
        if (!activo(e, t0, t1)) continue;
        const protagonista = (e.desde ?? 0) >= t0 - 0.3;
        for (const q of puntosDe(e, lugarPais)) {
          const s = proyectar(v, q, dy);
          if (!s) continue;
          const [mx, my] = !protagonista ? [0.25 * W, 0.4 * ALTO] : q.interior ? [0.3 * W, 0.5 * ALTO] : [0.5 * W, 0.5 * ALTO];
          // `pieza`: lo que el motor no puede mover (una ficha, una diana, el extremo de una ruta); un texto sí lo mueve
          // él solo para que quepa (capas.ts, encajarRotulos) y el nombre de un país lo pone el mapa.
          const pieza = !['texto', 'pais'].includes(e.tipo) && !q.interior;
          if (Math.abs(s.x) <= mx && Math.abs(s.y) <= my) pts.push({en: [q[0], q[1]], id: e.id, pieza});
        }
      }
      return {t, pts};
    });
    return {t0, t1, pl, momentos};
  });
};

/**
 * Caja en pantalla (px desde el centro del cuadro; `dy`, el desfase del centro óptico) de unos puntos con la vista v;
 * null si alguno queda detrás del horizonte.
 */
export const cajaPts = (v, pts, dy = 0) => {
  let c = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of pts) {
    const s = proyectar(v, q.en ?? q, dy);
    if (!s) return null;
    c = [Math.min(c[0], s.x), Math.min(c[1], s.y), Math.max(c[2], s.x), Math.max(c[3], s.y)];
  }
  return c;
};
export const cabe = (c, z) => c && c[0] >= z[0] - 0.5 && c[1] >= z[1] - 0.5 && c[2] <= z[2] + 0.5 && c[3] <= z[3] + 0.5;

/** Centra unos puntos en la zona útil con la vista v (mismo zoom, rumbo e inclinación): devuelve el centro nuevo. */
export const centrar = (v, pts, zona, dy = 0) => {
  let centro = v.centro;
  for (let i = 0; i < 8; i++) {
    const c = cajaPts({...v, centro}, pts, dy);
    if (!c) return centro;
    const sx = (c[0] + c[2]) / 2 - (zona[0] + zona[2]) / 2;
    const sy = (c[1] + c[3]) / 2 - (zona[1] + zona[3]) / 2;
    if (Math.hypot(sx, sy) < 0.5) break;
    centro = moverCentro({...v, centro}, sx, sy);
  }
  return centro;
};

const DELTA_MAX = 2.5; // lo más que se abre un plano al reencuadrar (niveles de zoom)

/**
 * Reencuadra la cámara de p (en su formato actual) para el formato ancho × alto. No toca p: devuelve
 * {camara, planos: [{t0, dz, movido, puntos, cabe}]}. `inclinacion(k)` (opcional) da la inclinación nueva de cada toma
 * (el editor sube 4° en vertical en el atlas). `zona`: la zona segura del proyecto (px sobre 1080 de ancho).
 * Planos sin piezas en cuadro (solo países, un título): se aplica `deltaSinFoco` (la regla de deltaZoomFormato).
 */
export const reencuadrar = (p, ancho, alto, {zona = ZONA_ESTANDAR, inclinacion = null, deltaSinFoco = 0, lugarPais = null, base = null,
  soloSiHaceFalta = false} = {}) => {
  const focos = focoDePlanos(p, p.camara, p.ancho, p.alto, lugarPais);
  // `base`: cámara ya hecha para el formato nuevo con los mismos planos (la de la galería, con su rumbo de vertical): se
  // reencuadra esa en vez de la de p, partiendo de su zoom. Si los planos no casan, se ignora.
  const planosBase = base && planosDe(base).length === focos.length ? planosDe(base) : null;
  // Nunca más cerrado que el original más la mitad del cambio general (en 16:9 → 9:16, −0,4): con un foco pequeño
  // (dos bases juntas) el plano no se queda sin contexto alrededor.
  const dzMax = planosBase ? 0 : Math.min(0, deltaSinFoco / 2);
  // `soloSiHaceFalta`: piezas fuera de zona por plano con la cámara de partida en el formato nuevo.
  let malos = null;
  if (soloSiHaceFalta) {
    malos = new Map();
    const camaraNueva = planosBase ? base : p.camara;
    for (const x of fueraDeZona({...p, ancho, alto, camara: camaraNueva}, zona)) malos.set(x.plano, [...(malos.get(x.plano) ?? []), x]);
  }
  // Retoque de una cámara ya hecha (soloSiHaceFalta): basta la zona útil justa, sin el margen de sitio para las piezas.
  const util = zonaUtil(ancho, alto, zona, soloSiHaceFalta ? 0.01 : 0.05);
  const dy = desfaseOptico(ancho, alto);
  const camara = [];
  const informe = [];
  for (const [n, {t0, pl: plOrigen, momentos}] of focos.entries()) {
    const pl = planosBase ? planosBase[n] : plOrigen;
    const nuevas = pl.map((k) => ({...k, ...(inclinacion ? {inclinacion: inclinacion(k)} : {})}));
    if (malos?.has(n)) for (const m of momentos) m.pts.push(...malos.get(n).map((x) => ({en: x.en, id: x.id, pieza: true})));
    const todos = momentos.flatMap((m) => m.pts);
    if (!todos.length || pl.some((k) => k.seguir) || esGlobo(p, pl)) {
      // Sin foco (o cámara que sigue a un vehículo): solo el cambio de zoom general.
      if (!planosBase) for (const k of nuevas) k.zoom = Math.max(0, +(k.zoom + deltaSinFoco).toFixed(3));
      camara.push(...nuevas);
      informe.push({t0, dz: planosBase ? 0 : deltaSinFoco, movido: 0, puntos: 0, cabe: true});
      continue;
    }
    // `soloSiHaceFalta` (galería, con su cámara de vertical hecha a mano): si el foco ya cabe, el plano no se toca.
    // Solo los planos en los que el revisor (fueraDeZona) ve una pieza fuera de la zona útil; esas piezas entran en el foco.
    if (malos && !malos.has(n)) {
      camara.push(...nuevas);
      informe.push({t0, dz: 0, movido: 0, puntos: new Set(todos.map((q) => q.id)).size, cabe: true});
      continue;
    }
    // Vista media del plano (con las inclinaciones nuevas) y, a partir del zoom original, se abre de 0,05 en 0,05
    // hasta que todo el foco cabe centrado en la zona útil.
    const vm = vistaEnPlano(nuevas, momentos[1].t);
    let dz = dzMax;
    let centro = vm.centro;
    let ok = false;
    for (; dz >= -DELTA_MAX - 1e-9; dz -= 0.05) {
      const v = {...vm, zoom: vm.zoom + dz};
      centro = centrar(v, todos, util, dy);
      if (cabe(cajaPts({...v, centro}, todos, dy), util)) {
        ok = true;
        break;
      }
    }
    dz = Math.max(dz, -DELTA_MAX);
    // El mismo desplazamiento (en Mercator) y el mismo cambio de zoom para todas las tomas del plano; después se
    // comprueba en cada momento con lo que se veía en ese momento y, si algo se sale, se abre un poco más.
    const [mx0, my0] = aMerc(vm.centro);
    const [mx1, my1] = aMerc(centro);
    const aplicar = (dzz) => nuevas.map((k, i) => {
      const [x, y] = aMerc(pl[i].centro);
      return {...k, zoom: Math.max(0, +(pl[i].zoom + dzz).toFixed(3)), centro: deMerc([x + mx1 - mx0, y + my1 - my0]).map((c) => +c.toFixed(5))};
    });
    let tomas = aplicar(dz);
    const cabeEnTodos = (ts) => momentos.every((m) => !m.pts.length || cabe(cajaPts(vistaEnPlano(ts, m.t), m.pts, dy), util));
    while (!cabeEnTodos(tomas) && dz > -DELTA_MAX) {
      dz = Math.max(-DELTA_MAX, dz - 0.05);
      tomas = aplicar(dz);
    }
    camara.push(...tomas);
    const desplaz = proyectar({...vm, zoom: vm.zoom + dz}, centro);
    informe.push({t0, dz: +dz.toFixed(2), movido: desplaz ? Math.round(Math.hypot(desplaz.x, desplaz.y)) : 0,
      puntos: new Set(todos.map((q) => q.id)).size, cabe: ok && cabeEnTodos(tomas)});
  }
  // Cortes: si el reencuadre deja dos planos seguidos casi iguales (menos de 0,5 de zoom y de 15° de rumbo, cuando antes
  // cambiaban más), el corte se vería como un salto. El plano de después se abre lo que falte: abrir nunca saca el foco.
  const nuevos = planosDe(camara);
  const viejos = planosDe(planosBase ? base : p.camara);
  for (let i = 1; i < nuevos.length && i < viejos.length; i++) {
    const cambio = (a, b) => ({z: Math.abs(b.zoom - a.zoom), r: Math.abs((((b.rumbo ?? 0) - (a.rumbo ?? 0)) % 360 + 540) % 360 - 180)});
    const antes = cambio(viejos[i - 1].at(-1), viejos[i][0]);
    const ahora = cambio(nuevos[i - 1].at(-1), nuevos[i][0]);
    if (ahora.r >= 15 || ahora.z >= 0.5 || (antes.z < 0.5 && antes.r < 15)) continue;
    const dz = nuevos[i - 1].at(-1).zoom - 0.5 - nuevos[i][0].zoom;
    if (dz >= 0) continue;
    for (const k of nuevos[i]) k.zoom = Math.max(0, +(k.zoom + dz).toFixed(3));
    const inf = informe[i];
    if (inf) inf.dz = +(inf.dz + dz).toFixed(2);
  }
  return {camara, planos: informe};
};

/**
 * Piezas fuera del cuadro útil (revisor): en cada plano, las piezas activas cuyo punto cae fuera de la zona útil del
 * formato de p mientras la pieza ya está en pantalla, pero dentro del cuadro o pegadas a él (asoman, cortadas, o bajo
 * la interfaz de la app). Las que quedan lejos del cuadro (la cámara está en otra parte, a propósito) no cuentan.
 * Devuelve [{id, nombre, t, donde}] (una por pieza y plano).
 */
export const fueraDeZona = (p, zona = ZONA_ESTANDAR) => {
  const W = anchoRef(p.ancho, p.alto);
  const util = zonaUtil(p.ancho, p.alto, zona, 0);
  const dy = desfaseOptico(p.ancho, p.alto);
  const res = [];
  const planos = planosDe(p.camara);
  const dur = p.duracion ?? 60;
  planos.forEach((pl, i) => {
    const t0 = pl[0].t, t1 = i + 1 < planos.length ? planos[i + 1][0].t : Math.max(t0 + 0.1, dur);
    if (pl.some((k) => k.seguir) || esGlobo(p, pl)) return;
    for (const e of p.elementos ?? []) {
      if (e.oculto || !['pin', 'zona', 'columna'].includes(e.tipo) || !Array.isArray(e.en)) continue;
      const a = Math.max(t0, e.desde ?? 0), b = Math.min(t1, e.hasta ?? dur);
      if (b - a < 0.6) continue;
      const ts = [a + 0.3, (a + b) / 2, b - 0.3];
      // Una pieza que entra en este plano es lo que el plano cuenta: al entrar y a mitad de plano tiene que estar en la
      // zona útil, esté donde esté. Una que viene de antes (una base, una zona que sigue ahí) solo cuenta si se queda
      // todo el plano asomando por el borde o bajo la interfaz: salir de cuadro mientras la cámara se mueve es normal.
      const estrena = (e.desde ?? 0) >= t0 - 0.3;
      const estados = ts.map((t) => {
        const s = proyectar(vistaEnPlano(pl, t), e.en, dy);
        if (!s) return {t, estado: 'lejos'};
        const fueraZona = s.x < util[0] || s.x > util[2] || s.y < util[1] || s.y > util[3];
        if (!fueraZona) return {t, estado: 'dentro'};
        const lejos = Math.abs(s.x) > W / 2 + 0.15 * W || Math.abs(s.y) > ALTO / 2 + 0.1 * ALTO;
        const fueraCuadro = Math.abs(s.x) > W / 2 || Math.abs(s.y) > ALTO / 2;
        const reel = esFormatoReel(p.ancho, p.alto);
        const donde = fueraCuadro ? 'fuera del cuadro'
          : s.x > util[2] && p.alto > p.ancho ? (reel ? 'fuera de la franja del sujeto (derecha, junto a los botones de la app)' : 'bajo los botones de la app (derecha)')
            : s.x < util[0] && reel ? 'fuera de la franja del sujeto (izquierda)'
              : s.y > util[3] ? (reel ? 'bajo la franja del mapa (sobre la leyenda fija o el pie de la app)' : p.alto > p.ancho ? 'bajo el pie de texto de la app (abajo)' : 'en el borde de abajo')
                : s.y < util[1] ? (reel ? 'sobre la franja del mapa (en la cabecera de fecha y título)' : p.alto > p.ancho ? 'bajo la cabecera de la app (arriba)' : 'en el borde de arriba') : 'pegada al borde';
        return {t, estado: lejos ? 'lejos' : 'borde', donde};
      });
      const malos = estrena ? estados.slice(0, 2).filter((x) => x.estado !== 'dentro')
        : estados.every((x) => x.estado === 'borde') ? estados : [];
      const peor = malos.length ? {t: +malos[0].t.toFixed(1), donde: malos[0].donde ?? 'fuera del cuadro'} : null;
      if (peor) res.push({id: e.id, nombre: e.nombre ?? e.texto ?? e.tipo, plano: i, en: e.en, ...peor});
    }
  });
  return res;
};
