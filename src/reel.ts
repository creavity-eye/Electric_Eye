// Modo reel (9:16): rejilla fija de docs/REELS-ESPECIFICACION.md sobre 1080×1920 y la leyenda viva (solo lo que se ve).
// Todas las medidas están en px de un cuadro de 1080 de ancho; se escalan con s = w / 1080.

/** Rejilla de la especificación (§2 y §3), px sobre 1080×1920. */
export const REJILLA = {
  /** Caja segura de texto. */
  caja: {x0: 120, y0: 290, x1: 960, y1: 1248},
  /** Banda de botones de la app (a esa altura el borde útil derecho es x = 780): plantilla oficial de TikTok (TopView, fase
   * in-feed, 720×1280 ×1,5): 80+120 px a la derecha desde 720 px sobre el borde inferior. Ver docs/REELS-ESPECIFICACION.md. */
  botones: {x0: 780, y0: 840, y1: 1248},
  /** Franja A, cabecera (fecha + título). */
  cabecera: {y0: 290, y1: 470},
  /** Franja B, mapa y rótulos. */
  mapa: {y0: 470, y1: 1050},
  /** Franja C, zona de la leyenda viva (pastillas apiladas desde abajo; solo ocupan lo que muestran). */
  leyenda: {x: 120, y: 1054, w: 660, h: 182},
  /** Fuente: una línea pequeña arriba a la izquierda, sobre la cabecera (y 248–276, con aire hasta la fecha); la franja D queda libre. */
  fuente: {y0: 248, y1: 276},
} as const;

/** Tamaños de letra de la especificación (§4), px sobre 1080 de ancho. */
export const LETRA_REEL = {fecha: 40, titulo: 72, subtitulo: 44, interTitulo: 80, rotulo: 44, rotuloMin: 40, leyenda: 36, leyendaMin: 34, fuente: 22} as const;

/** Máximo de textos de mapa a la vez (rótulos + cartelas), sin fecha, título, leyenda ni fuente (§6). */
export const MAX_TEXTOS_MAPA = 4;

export const esReel = (w: number, h: number) => h > w * 1.5;

/** Zona máxima de la leyenda viva en px del lienzo. */
export const cajaLeyendaReel = (w: number): [number, number, number, number] => {
  const s = w / 1080;
  const L = REJILLA.leyenda;
  return [L.x * s, L.y * s, (L.x + L.w) * s, (L.y + L.h) * s];
};

/** Una entrada de la leyenda única: muestra de color y texto. */
const lab = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
  const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const X = t((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = t(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const Z = t((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
/** Distancia ΔE (CIE76, Lab) entre dos colores #RRGGBB, o Infinity. */
export const distanciaColor = (a: string, b: string) => {
  const x = lab(a), y = lab(b);
  return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : Infinity;
};
/**
 * ¿Misma familia de color? ΔE < 60 y matiz a menos de 20°, con croma ≥ 15 en los dos; grises y cremas solo con su color
 * casi exacto (ΔE < 8). Mismo criterio que servidor/bandos-leyenda.mjs (allí está explicado con ejemplos).
 */
export const mismaFamilia = (a: string, b: string) => {
  const x = lab(a), y = lab(b);
  if (!x || !y) return Boolean(a) && String(a).trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  const de = Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  if (Math.hypot(x[1], x[2]) < 15 || Math.hypot(y[1], y[2]) < 15) return de < 8;
  const dh = Math.abs(((Math.atan2(x[2], x[1]) - Math.atan2(y[2], y[1])) * 180 / Math.PI + 540) % 360 - 180);
  return de < 60 && dh < 20;
};

/** `ids`: elementos del proyecto que producen la entrada; su presencia en el encuadre decide si se pinta (overlay.ts). */
/** `cubre`: la entrada es de una capa que tapa todo el mapa (la época de la capa histórica): siempre en cuadro. */
/** `fija`: fila de una leyenda que el autor escribió en el proyecto (`entradas`), no derivada por el motor. Cumple el tope
 * de textos del reel (TEXTOS_REEL_MAX) como las demás: cede su sitio cuando ya se leyó (23-12). */
export type EntradaReel = {texto: string; color: string; op: number; tipo?: 'caja' | 'linea'; ids?: string[]; cubre?: boolean; fija?: boolean};

/**
 * Registro de las cajas de texto pintadas en el fotograma (px del lienzo): lo leen la comprobación automática
 * (window.eeTextosReel en render.ts) y el revisor. Se vacía al empezar cada fotograma.
 */
export type CajaTexto = {tipo: 'fecha' | 'titulo' | 'leyenda' | 'fuente' | 'rotulo' | 'cartela' | 'cifra' | 'placa'; texto: string; caja: [number, number, number, number]; px: number; recortado?: boolean;
  /** Leyenda en dos líneas (ajusteLeyenda). */
  lineas?: number;
  /** Fecha con la línea de fuente en su franja de encima: un solo bloque (overlay.ts, pintarFuenteReel). */
  membrete?: boolean;
  /** Membrete: cuerpo (px de 1080) de la línea de fuente. */
  pxFuente?: number;
  /** Leyenda: ancho (px de 1080) de su línea más larga, para comprobar que cabe entera en su pastilla. */
  anchoTexto?: number;
  /** Rótulos: px (de 1080) entre el centro de la caja y su punto en el mapa (el juez mide si queda lejos de su ficha). */
  desvio?: number};
export const textosFotograma: CajaTexto[] = [];
/** Rótulos del mapa colocados en el último fotograma (capas.ts, encajarRotulos), ya en px de 1080 de ancho. */
export const rotulosFotograma: CajaTexto[] = [];
/** Anota una caja pintada en un lienzo de ancho w: se guarda en px de un cuadro de 1080 de ancho. */
export const anotarTexto = (c: CajaTexto, w: number, lista = textosFotograma) => {
  const k = 1080 / w;
  lista.push({...c, caja: c.caja.map((v) => +(v * k).toFixed(1)) as CajaTexto['caja']});
};

/**
 * Zonas seguras (crítico del 11-11, «Starship desde Necoclí», 1:02: el titular «EL PROPULSOR VUELVE SOLO…» tapaba el bloque
 * «6/6 · ACOPLADOS» de la vista espacial y la marca «CONCEPTO»). Cada capa de texto RESERVA su caja (px del lienzo) en el
 * fotograma antes de pintar; la siguiente pide sitio con colocarEnZonaSegura: si pisa una reserva se desplaza en vertical
 * (primero hacia abajo, luego hacia arriba) dentro del área segura; si no cabe, no se pinta (la de más prioridad manda).
 * Se vacía al empezar cada fotograma (overlay.ts, pintarOverlay). Prueba: scripts/prueba-zonas-seguras.mjs.
 */
export type Caja = [number, number, number, number];
export type Reserva = {capa: string; caja: Caja; prioridad: number};
export const zonasFotograma: Reserva[] = [];
export const solapan = (a: Caja, b: Caja, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
export const reservarZona = (capa: string, caja: Caja, prioridad = 1) => { zonasFotograma.push({capa, caja: [...caja] as Caja, prioridad}); };
/** Área segura de un cuadro (px): 16:9 con 3 % a los lados y 4 % arriba/abajo; 9:16 deja la interfaz de la app (14 % / 22 %). */
export const areaSegura = (w: number, h: number): Caja => (h > w ? [w * 0.05, h * 0.14, w * 0.95, h * 0.78] : [w * 0.03, h * 0.04, w * 0.97, h * 0.96]);
/**
 * Busca sitio para `caja` sin pisar las reservas de otras capas (con `margen` px de aire). Devuelve la caja final (ya
 * reservada) o null si no cabe en el área segura: entonces la capa no se pinta.
 */
/**
 * Sitio ya elegido de cada texto fijo (título, cifra), por su clave: mientras siga en pantalla sin cortes de tiempo
 * (fotogramas seguidos, ≤ 1,5 s entre uno y otro) se queda donde entró si allí sigue libre. 13-11: la cifra «28 000 km/h»
 * del 9:16 subía 188 px en t 41→42 al irse el título «PASO 4» que tenía encima (juez de entrega, TEXTO-SALTO).
 */
const anclasTexto = new Map<string, {caja: Caja; t: number; w: number; h: number}>();
/**
 * Cajas en pantalla (px del lienzo) del SUJETO del fotograma t que ningún texto debe tapar (14-11, queja del usuario, reel
 * 9:16 en inglés, t3,3: la cifra «397 ft · Starship height» caía pegada al título y encima del cohete y la torre, y el
 * crítico daba «TODO BIEN»): el vehículo y la torre, no la mesa, la losa, el vapor ni las nubes, que ocupan medio cuadro y
 * se pueden tapar sin perder la lectura.
 */
// Los misiles (src/capa-ataques.ts) no apartan los títulos: cruzan el cuadro en menos de un segundo y el título se ancla
// a su plano; esquivando la cabeza del misil al entrar, «PASO 2» del reel de ataque 9:16 subía a y 268, fuera de la caja de
// la rejilla (scripts/prueba-cine-graficos.mjs). Que un texto no tape el trazo lo juzga el crítico (TEXTO sobre sujetos).
export const sujetosQueNoSeTapan = (t: number, w: number, h: number): Caja[] => sujetosEn(t)
  .filter((s) => !/nube|vapor|mesa|losa|penacho|^misil|^interceptor/i.test(s.nombre))
  .map((s) => [s.caja[0] * w, s.caja[1] * h, s.caja[2] * w, s.caja[3] * h] as Caja);

export const colocarEnZonaSegura = (capa: string, caja: Caja, w: number, h: number,
  {prioridad = 1, margen = 8, clave, t, sujetos = []}: {prioridad?: number; margen?: number; clave?: string; t?: number; sujetos?: Caja[]} = {}): Caja | null => {
  const [x0, y0, x1, y1] = areaSegura(w, h);
  const otras = zonasFotograma.filter((z) => z.capa !== capa);
  const libre = (c: Caja) => !otras.some((z) => solapan(c, z.caja, margen)) && !sujetos.some((s) => solapan(c, s, margen));
  const mover = (dy: number, dx = 0): Caja => [caja[0] + dx, caja[1] + dy, caja[2] + dx, caja[3] + dy];
  if (clave != null && t != null) {
    const a = anclasTexto.get(clave);
    const fija: Caja | null = a && a.w === w && a.h === h && t >= a.t - 1e-6 && t - a.t <= 1.5 ? [a.caja[0], a.caja[1], a.caja[0] + (caja[2] - caja[0]), a.caja[1] + (caja[3] - caja[1])] : null;
    const sitio = fija && libre(fija) ? fija : colocarEnZonaSegura(capa, caja, w, h, {prioridad, margen, sujetos});
    if (fija && sitio === fija) reservarZona(capa, fija, prioridad);
    if (sitio) anclasTexto.set(clave, {caja: sitio, t, w, h});
    else anclasTexto.delete(clave);
    return sitio;
  }
  let mejor: Caja | null = libre(caja) ? caja : null;
  if (!mejor) {
    // Candidatos: justo debajo o justo encima de cada reserva (y de cada sujeto) que choca, el más cercano al sitio pedido.
    const cand: number[] = [0];
    for (const z of [...otras.map((o) => o.caja), ...sujetos]) { cand.push(z[3] + margen - caja[1], z[1] - margen - caja[3]); }
    cand.sort((a, b) => Math.abs(a) - Math.abs(b));
    const dentro = (c: Caja) => c[0] >= x0 - 1 && c[2] <= x1 + 1 && c[1] >= y0 - 1 && c[3] <= y1 + 1;
    for (const dy of cand) {
      const c = mover(dy);
      if (dentro(c) && libre(c)) { mejor = c; break; }
    }
    // Sin hueco en vertical (9:16: título arriba, sujeto en medio, placa abajo): a un lado del sujeto, a la izquierda o
    // a la derecha, lo más cerca posible de la altura pedida.
    if (!mejor && sujetos.length) {
      const dxs: number[] = [];
      for (const s of sujetos) dxs.push(s[0] - margen - caja[2], s[2] + margen - caja[0]);
      dxs.push(x0 - caja[0], x1 - caja[2]);
      dxs.sort((a, b) => Math.abs(a) - Math.abs(b));
      buscar: for (const dy of cand) for (const dx of dxs) {
        const c = mover(dy, dx);
        if (dentro(c) && libre(c)) { mejor = c; break buscar; }
      }
    }
  }
  if (mejor) reservarZona(capa, mejor, prioridad);
  return mejor;
};

/**
 * Sitio para la etiqueta de un marcador que se mueve con la escena (vista espacial: «ISS · 50 km» junto a su marcador
 * de radio r en (x, y)). Prueba encima, debajo, a la derecha y a la izquierda del marcador, en ese orden, y se queda con
 * el primero que no pisa ninguna reserva del fotograma (títulos, HUD) y cabe en el área segura; lo reserva y lo devuelve.
 * Si el marcador queda bajo un título (ninguno de los cuatro cabe), la etiqueta baja o sube lo justo para salir de él
 * (colocarEnZonaSegura); si ni así cabe devuelve null (la etiqueta no se pinta; el marcador sí). Se llama DESPUÉS de los títulos, para
 * que el título no salte siguiendo al marcador (12-11: «STEP 5/6» pisaba «ISS · 50 km» hacia t = 48 s, 16:9 y 9:16).
 * Prueba: scripts/prueba-encuadre-orbita.mjs.
 */
export const sitioEtiquetaMarcador = (capa: string, x: number, y: number, r: number, ancho: number, alto: number, w: number, h: number,
  {margen = 8, hueco = 12} = {}): Caja | null => {
  const [ax0, ay0, ax1, ay1] = areaSegura(w, h);
  const xc = Math.min(Math.max(x - ancho / 2, ax0), ax1 - ancho);
  const cand: Caja[] = [
    [xc, y - r - hueco - alto, xc + ancho, y - r - hueco],
    [xc, y + r + hueco, xc + ancho, y + r + hueco + alto],
    [x + r + hueco, y - alto / 2, x + r + hueco + ancho, y + alto / 2],
    [x - r - hueco - ancho, y - alto / 2, x - r - hueco, y + alto / 2],
  ];
  const otras = zonasFotograma.filter((z) => z.capa !== capa);
  const dentro = (c: Caja) => c[0] >= ax0 - 1 && c[2] <= ax1 + 1 && c[1] >= ay0 - 1 && c[3] <= ay1 + 1;
  const sitio = cand.find((c) => dentro(c) && !otras.some((z) => solapan(c, z.caja, margen))) ?? null;
  if (sitio) { reservarZona(capa, sitio, 2); return sitio; }
  return colocarEnZonaSegura(capa, cand[1], w, h, {prioridad: 2, margen});
};

// Con extensión: scripts/prueba-critico-starship.mjs carga este módulo en node, sin Vite (12-11).
import {CREMA, FILO, tinta} from './lenguaje-grafico.ts';
import {vidaEnPlanos, visibilidad} from './geo.ts';

const INTER = '"Inter", "Helvetica Neue", Arial, sans-serif';

/** Segundos que una entrada de la leyenda tarda en leerse (servidor/lectura.mjs, tipo «leyenda»: 0,5 s + palabras / 3,5, mínimo 2 s). */
export const lecturaLeyenda = (texto: string) => {
  const palabras = Math.max(1, String(texto).split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length);
  return Math.max(2, 0.5 + palabras / 3.5);
};

/** Reglas de la leyenda viva (docs/REELS-ESPECIFICACION.md §3). */
export const LEYENDA_VIVA = {
  /** Entrada y salida, s. */
  entra: 0.34, sale: 0.28,
  /** Lo que debe seguir sin verse una entrada antes de irse (evita parpadeos por un fotograma), s. */
  rebote: 0.25,
  /** Tiempo mínimo en pantalla: el de lectura, nunca por debajo de 1,2 s. */
  minimo: 1.2,
  /** Nada nuevo en los últimos 0,8 s de un plano (y nunca si no da tiempo a leerla antes del corte). */
  finPlano: 0.8,
  /** Pastillas a la vez (además de los 4 textos de mapa). */
  maximo: 3,
  /** Pastilla: alto, separación y fondo de la pila (px de 1080). */
  alto: 54, hueco: 10, base: 1236, x: 120, xMax: 780,
} as const;

/**
 * Cómo cabe el texto de una pastilla de la leyenda viva (23-12, hojas de los reels de la galería: «Instalaciones atacadas
 * (jun. 20» de iran y «China: piezas del cerco (esquen» de bloqueo-taiwan salían cortados por el tope de x 780). Ningún
 * texto se recorta: primero se aprieta el cuerpo (36 → 34 px, el mínimo legible de comprobar-reel) y el espaciado; si aun
 * así no cabe, va en dos líneas de 34 px (la pastilla ocupa dos huecos de la pila). `medir(texto, px, espaciado)` da el
 * ancho en px de 1080 con la letra de la leyenda (Inter 600). Es una función pura y sin cierres (la prueba
 * scripts/prueba-leyenda-cabe.mjs la lleva al navegador con su toString y mide con la letra real).
 */
export const ajusteLeyenda = (texto: string, medir: (texto: string, px: number, espaciado: number) => number,
  hueco = 780 - 120 - (16 * 2 + 26 + 14)) => {
  const pasos: [number, number][] = [[36, 0.6], [35, 0.6], [34, 0.6], [34, 0.3], [34, 0]];
  for (const [px, esp] of pasos) {
    const ancho = medir(texto, px, esp);
    if (ancho <= hueco) return {px, espaciado: esp, lineas: [texto], ancho};
  }
  // Dos líneas: el corte entre palabras que deja la línea más larga más corta (y la de arriba no más corta que la de abajo
  // si da igual), a 34 px con el espaciado más apretado que quepa.
  const palabras = texto.split(/\s+/).filter(Boolean);
  let mejor: {px: number; espaciado: number; lineas: string[]; ancho: number} | null = null;
  for (const esp of [0.3, 0]) {
    for (let i = 1; i < palabras.length; i++) {
      const a = palabras.slice(0, i).join(' '), b = palabras.slice(i).join(' ');
      const ancho = Math.max(medir(a, 34, esp), medir(b, 34, esp));
      if (!mejor || ancho < mejor.ancho - 0.5) mejor = {px: 34, espaciado: esp, lineas: [a, b], ancho};
    }
    if (mejor && mejor.ancho <= hueco) return mejor;
  }
  return mejor ?? {px: 34, espaciado: 0, lineas: [texto], ancho: medir(texto, 34, 0)};
};
/** Medidor del ajuste con el lienzo (px de 1080: el lienzo se mide a su escala y se divide). */
export const medidorLeyenda = (ctx: CanvasRenderingContext2D, w: number) => (texto: string, px: number, espaciado: number) => {
  const s = w / 1080;
  ctx.save();
  ctx.font = `600 ${Math.round(px * s)}px ${INTER}`;
  ctx.letterSpacing = `${espaciado * s}px`;
  const a = ctx.measureText(texto).width / s;
  ctx.restore();
  return a;
};

/** Candidata a la leyenda en un fotograma: `relevante` = lo que explica se ve ahora en el encuadre. */
/** `lineas`: 2 si el texto solo cabe en dos líneas (ajusteLeyenda): la pastilla ocupa dos huecos de la pila. */
export type CandidataLeyenda = EntradaReel & {relevante: boolean; area: number; lineas?: number;
  /** Segundo en que entró lo más nuevo que explica (el último elemento suyo en aparecer): lo nuevo del plano pasa primero. */
  reciente?: number};
/** `ranura`: hueco de la pila (0 = el de abajo) donde entró y en el que se queda hasta salir. `previa`: entró al rehacer la
 * leyenda tras un salto (se da por ya leída). `cedida`: salió para dejar sitio (tope de textos); no vuelve hasta terminar de salir. */
type Viva = {texto: string; color: string; tipo?: 'caja' | 'linea'; tIn: number; tOut: number | null; visto: number; orden: number; ranura: number; lineas: number; previa?: boolean; cedida?: boolean; fija?: boolean};
/** `dadas`: entradas que ya estuvieron en pantalla en este vídeo (su información ya se dio). */
const viva = {t: -1, items: new Map<string, Viva>(), n: 0, clave: '', dadas: new Set<string>(), salidas: new Map<string, number>()};

/**
 * Bloques de texto a la vez en un reel (23-12, juez de entrega del reel «ataque» 9:16 t10–11: «PASO 2», el rótulo «Cúpula de
 * Hierro», la fuente y las pastillas «Israel» e «Irán», 5 bloques en una pantalla de móvil). Es el tope TEXTOS_MAX del crítico
 * (execution/critico_video.py). La leyenda viva que deriva el motor (bandos y países en pantalla) cede: solo enseña las
 * pastillas que caben junto a los demás textos del fotograma (textosNoLeyendaProximos) y, si una entrada nueva no cabe, sale
 * la que lleva más tiempo leída (su información ya se dio). Las filas de una leyenda que el autor puso en el proyecto
 * (`fija`) cumplen el mismo tope una vez leídas (23-12: exentas, iran 9:16 daba 7 bloques); lo que trae el plano de nuevo
 * (`reciente`, el último elemento de la entrada en aparecer) entra primero. Prueba: scripts/prueba-placas-texto.mjs (densidad del reel).
 */
export const TEXTOS_REEL_MAX = 4;
/**
 * Bloques de texto del fotograma del reel que no son la leyenda viva: la línea de fuente, los títulos (también los de paso y
 * el cierre), las cifras y los rótulos del guion (textos y pines con nombre) en pantalla en t, con su vida recortada a los
 * planos (`cortes`). Se cuenta del proyecto, no de lo pintado: en 9:16 los rótulos con guía se pintan después de la leyenda.
 */
export const textosNoLeyenda = (p: {fuente?: string; elementos: {tipo: string; oculto?: boolean; desde: number; hasta: number | null; fundido: number; texto?: string}[]},
  t: number, cortes: number[]) => {
  // La fuente y la fecha de arriba a la izquierda son un membrete (un bloque, overlay.ts pintarFuenteReel); una fecha sin
  // fuente también es un bloque (antes no se contaba y el crítico sí la contaba).
  let cabecera = Boolean(p.fuente);
  let n = 0;
  for (const e of p.elementos) {
    if (e.oculto) continue;
    if (e.tipo === 'fecha' && !cabecera && visibilidad(t, e.desde, e.hasta, e.fundido) > 0) cabecera = true;
    const conTexto = e.tipo === 'titulo' || e.tipo === 'cifra' || ((e.tipo === 'texto' || e.tipo === 'pin') && Boolean(e.texto?.trim()));
    if (conTexto && visibilidad(t, ...vidaEnPlanos(e, cortes), e.fundido) > 0) n++;
  }
  return n + (cabecera ? 1 : 0);
};
/**
 * Lo mismo, lo más alto en los próximos `ventana` s: una pastilla que entra ahora debe caber mientras se lee (si no, entraba
 * en el hueco de un corte, 0,1 s antes del título del plano nuevo, y salía en cuanto este aparecía).
 */
export const textosNoLeyendaProximos = (p: Parameters<typeof textosNoLeyenda>[0], t: number, cortes: number[], ventana: number = LEYENDA_VIVA.minimo) => {
  let n = 0;
  for (let s = 0; s <= ventana + 1e-6; s += 0.1) n = Math.max(n, textosNoLeyenda(p, t + s, cortes));
  return n;
};
/** Pastillas de la leyenda viva que caben con `otros` bloques de texto en el fotograma (0 si no cabe ninguna). */
export const pastillasQueCaben = (otros: number) => Math.max(0, Math.min(LEYENDA_VIVA.maximo, TEXTOS_REEL_MAX - otros));

/**
 * Estado de la leyenda viva en el segundo t. El render va fotograma a fotograma: el estado avanza con t y se recalcula
 * desde cero si t salta atrás o más de 0,6 s (el editor al arrastrar): entonces lo relevante se da por ya presente,
 * sin animación. Todo es función de t (sin temporizadores).
 */
/** Un paso de tiempo mayor que este (s) es saltar en la línea de tiempo: la leyenda viva se rehace desde cero. */
export const SALTO_LEYENDA = 0.6;
/**
 * `clave`: de qué vídeo es (id, formato e idioma). La leyenda viva es estado del módulo: sin ella, un proyecto heredaba las
 * pastillas del anterior si su primer instante caía a < 0,6 s del último dibujado (cazador rápido, 22-12: «Irán» de
 * plantilla-ataque-9x16 en sitio-cairo-9x16-en). Un Renderizador nuevo del MISMO vídeo (las tandas del crítico) la conserva.
 */
export const avanzarLeyenda = (t: number, cand: CandidataLeyenda[], cortes: number[], clave = '', maximo: number = LEYENDA_VIVA.maximo) => {
  const V = LEYENDA_VIVA;
  const tope = Math.max(0, Math.min(V.maximo, maximo));
  const salto = t < viva.t - 1e-4 || t - viva.t > SALTO_LEYENDA || clave !== viva.clave;
  viva.clave = clave;
  if (salto) { viva.items.clear(); viva.n = 0; viva.dadas.clear(); viva.salidas.clear(); }
  viva.t = t;
  const corte = cortes.find((c) => c > t + 1e-6) ?? Infinity;
  const vivos = () => [...viva.items.values()].filter((x) => x.tOut == null);
  const leidaYa = (x: Viva) => x.previa || t - x.tIn >= Math.max(V.minimo, lecturaLeyenda(x.texto));
  /** La viva que lleva más tiempo leída (la primera en ceder su sitio), o nada si ninguna terminó de leerse. */
  // Las filas del autor (`fija`) también ceden una vez leídas (23-12: con ellas fuera del tope, iran 9:16 llegaba a 7 bloques
  // en t21–24 y t35–36); lo que el plano trae de nuevo (`reciente`) pasa primero, así la fila que explica lo que entra
  // («Israel, EE. UU. y sus bases» con su flecha en t29) desplaza a la que ya se leyó («Instalaciones atacadas»).
  const masLeida = () => vivos().filter((x) => leidaYa(x)).sort((a, b) => a.tIn - b.tIn)[0];
  // Las que entran en el mismo fotograma lo hacen escalonadas (0,12 s), de abajo arriba.
  // Las que ya terminaron de salir dejan su hueco antes de que entren las nuevas (si no, una entrada que esperaba el hueco de
  // la que cedió perdía un paso, y a los pasos de 0,5 s del crítico ya no le daba tiempo a leerse antes del corte).
  for (const it of [...viva.items.values()]) if (it.tOut != null && t - it.tOut > V.sale) viva.items.delete(it.texto);
  let escalon = 0;
  // Lo que aún no se dio pasa primero (con el tope de textos, la que cedió su sitio a una nueva no se lo vuelve a quitar).
  // Lo que entró a menos de 1 s de diferencia es lo mismo de nuevo: entre ellas pasa la que más se ve (iran 9:16 t33: la
  // flota de EE. UU. entra a 32,5 s y el misil iraní a 32,6; la fila de la flota, con el doble de área, va primero).
  const porReciente = (xs: CandidataLeyenda[]) => {
    const o = xs.map((c, i) => ({c, i})).sort((a, b) => (b.c.reciente ?? 0) - (a.c.reciente ?? 0) || a.i - b.i);
    const grupos: (typeof o)[] = [];
    for (const x of o) {
      const g = grupos.at(-1);
      if (g && (g[0].c.reciente ?? 0) - (x.c.reciente ?? 0) < 1) g.push(x);
      else grupos.push([x]);
    }
    return grupos.flatMap((g) => g.sort((a, b) => (b.c.area ?? 0) - (a.c.area ?? 0) || a.i - b.i)).map((x) => x.c);
  };
  // Las que ya se dieron vuelven, si hay sitio, por lo que más se ve (iran 9:16 t32: tras el corte de 31 s, la fila de la
  // flota, el 20 % del cuadro, antes que la de Irán, que el relleno repetido en el corte hacía «nueva»).
  const porArea = (xs: CandidataLeyenda[]) => xs.map((c, i) => ({c, i})).sort((a, b) => (b.c.area ?? 0) - (a.c.area ?? 0) || a.i - b.i).map((x) => x.c);
  const orden = [...porReciente(cand.filter((c) => !viva.dadas.has(c.texto))), ...porArea(cand.filter((c) => viva.dadas.has(c.texto)))];
  for (const c of orden) {
    const it = viva.items.get(c.texto);
    if (c.relevante) {
      if (it && it.tOut == null) { it.visto = t; it.color = c.color; continue; }
      if (it?.cedida) continue;
      // Entra solo si da tiempo a leerla antes del corte y queda hueco (una que sale deja el sitio al terminar).
      const lee = Math.max(V.minimo, lecturaLeyenda(c.texto));
      if (!salto && corte - t < Math.max(V.finPlano, lee)) continue;
      // Sin sitio (tope de textos del fotograma): una entrada que aún no se dio desplaza a la que lleva más tiempo leída;
      // una que ya se dio espera (no se turnan dos que ya se leyeron).
      const lin = Math.max(1, Math.min(2, c.lineas ?? 1));
      if (vivos().length >= tope) {
        // Una que ya se dio vuelve a desplazar si el plano trae algo suyo nuevo desde que salió (23-12, iran 9:16 t32: la
        // fila «Israel, EE. UU. y sus bases» salió en el corte de 31 s con su flecha y la flota entra a los 32 s).
        const nueva = !viva.dadas.has(c.texto) || (c.reciente ?? -Infinity) > (viva.salidas.get(c.texto) ?? Infinity);
        const cede = !salto && nueva ? masLeida() : undefined;
        if (cede) { Object.assign(cede, {tOut: t, cedida: true}); viva.salidas.set(cede.texto, t); }
        continue;
      }
      if (it) viva.items.delete(c.texto);
      // El hueco libre más bajo de la pila (22-12): las demás no se mueven. Si los libres quedan por encima de la zona (una
      // que sale aún ocupa el suyo), espera a que termine de salir.
      const ocupadas = new Set([...viva.items.values()].flatMap((x) => Array.from({length: x.lineas}, (_, k) => x.ranura + k)));
      let ranura = 0;
      while (Array.from({length: lin}, (_, k) => ranura + k).some((r) => ocupadas.has(r))) ranura++;
      // Una de dos líneas ocupa dos huecos de la zona (como mucho V.maximo) y cuenta como un bloque de texto.
      if (ranura + lin - 1 >= Math.min(V.maximo, tope + lin - 1)) continue;
      viva.items.set(c.texto, {texto: c.texto, color: c.color, tipo: c.tipo, tIn: salto ? t - 1 : t + 0.12 * escalon++, tOut: null, visto: t, orden: viva.n++, ranura, lineas: lin,
        ...(salto ? {previa: true} : {}), ...(c.fija ? {fija: true} : {})});
      viva.dadas.add(c.texto);
    }
  }
  // Si el tope baja (entra un título o un rótulo), salen las que ya se leyeron, de la más antigua a la más nueva.
  for (let n = vivos().length; n > tope; n--) {
    const cede = masLeida();
    if (!cede) break;
    Object.assign(cede, {tOut: t, cedida: true});
    viva.salidas.set(cede.texto, t);
  }
  for (const it of viva.items.values()) {
    if (it.tOut != null) { if (t - it.tOut > V.sale) viva.items.delete(it.texto); continue; }
    const sigue = cand.some((c) => c.texto === it.texto && c.relevante);
    const leida = t - it.tIn >= Math.max(V.minimo, lecturaLeyenda(it.texto));
    // En un corte, lo que ya no se ve sale aunque no haya pasado el rebote.
    const cortado = cortes.some((c) => c > it.visto && c <= t);
    if (!sigue && leida && (t - it.visto >= V.rebote || cortado)) { it.tOut = t; viva.salidas.set(it.texto, t); }
  }
  return [...viva.items.values()].sort((a, b) => a.orden - b.orden);
};

/**
 * Paso máximo entre dos fotogramas dibujados por capturarVarios (s). Lo que guarda estado de un fotograma al siguiente
 * (la leyenda viva del reel, src/reel.ts avanzarLeyenda: un salto de más de 0,6 s es «saltar en la línea de tiempo» y la
 * rehace desde cero) veía a 1 fps un vídeo distinto del que ve el espectador (22-12, juez del reel de ataque 9:16 t11 → t12:
 * la pila de la leyenda se rehacía cada segundo y «Israel» bajaba 64 px aunque en el vídeo se quede en su hueco).
 */
export const PASO_CONTINUO = 0.5;
/**
 * Hueco máximo (s) que capturarVarios rellena con intermedios: el muestreo del crítico (1 fps) y sus tandas. Más allá son
 * fotogramas sueltos de una prueba (t 0, 4 y 32) y se dibujan como siempre, saltando: rellenar 28 s serían 56 fotogramas.
 */
export const HUECO_CONTINUO = 1.5;

/**
 * Instantes intermedios que se dibujan (sin guardar) entre `antes` y `t` para que el paso no pase de PASO_CONTINUO. Con
 * `previo` (1/fps del vídeo) el último es el fotograma de justo antes de `t`, como en el vídeo: lo que una capa decide con
 * el fotograma anterior (los rótulos del mapa que se apartan de las tarjetas y títulos, src/capas.ts) usa así un cuadro
 * casi igual al de `t` (con el intermedio a mitad de camino, una tarjeta que entraba en esos 0,5 s tapaba nombres del mapa:
 * prueba-video-idiomas, «SUECIA bajo la tarjeta»).
 */
export const pasosIntermedios = (antes: number, t: number, paso = PASO_CONTINUO, previo = 0): number[] => {
  if (!(t > antes) || t - antes > HUECO_CONTINUO + 1e-6) return [];
  const fin = previo > 0 && t - previo > antes + 1e-6 ? t - previo : t;
  const n = Math.ceil((fin - antes) / paso - 1e-9);
  const out = Array.from({length: Math.max(0, n - 1)}, (_, i) => +(antes + ((i + 1) * (fin - antes)) / n).toFixed(6));
  if (fin < t) out.push(+fin.toFixed(6));
  return out;
};

/** Fondo (y, px del cuadro) de la pastilla de la leyenda viva en su hueco: solo depende del hueco, nunca de las demás. */
export const yRanuraLeyenda = (ranura: number, s: number) => (LEYENDA_VIVA.base - ranura * (LEYENDA_VIVA.alto + LEYENDA_VIVA.hueco)) * s;

const sat = (x: number) => Math.max(0, Math.min(1, x));
const suave = (x: number) => { const k = sat(x); return k * k * (3 - 2 * k); };
const salida = (x: number) => 1 - Math.pow(1 - sat(x), 3);
const rebota = (x: number) => { const k = sat(x); const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

/**
 * Leyenda viva del reel: una pastilla por entrada, al ancho de su texto, apiladas desde abajo a la izquierda (x 120,
 * fondo en y 1236; nunca pasan de x 780 ni suben de y 1054, fuera de la franja del mapa). Entrada con intención: la
 * muestra de color salta primero (con un pequeño rebote), la pastilla se despliega desde ella y el texto entra
 * deslizándose; al salir, se repliega en la muestra. Cada pastilla se queda en el hueco donde entró (`ranura`, el libre
 * más bajo): las demás NO se recolocan al salir una (22-12, juez de entrega del reel de ataque en 9:16, t11 → t12: al
 * irse «Irán» la pastilla «Israel» bajaba 64 px en 0,28 s; vista a 1 fps, un texto quieto que salta). Devuelve la caja.
 */
export const pintarLeyendaReel = (ctx: CanvasRenderingContext2D, w: number, t: number, items: ReturnType<typeof avanzarLeyenda>) => {
  if (!items.length) return null;
  const V = LEYENDA_VIVA;
  const s = w / 1080;
  const alto = V.alto * s;
  const medir = medidorLeyenda(ctx, w);
  ctx.save();
  ctx.textBaseline = 'middle';
  let caja: [number, number, number, number] | null = null;
  for (const it of items) {
    const kIn = (t - it.tIn) / V.entra;
    const kOut = it.tOut == null ? 0 : (t - it.tOut) / V.sale;
    // Presencia: la pastilla entra y sale en su hueco (ni empuja ni cede sitio a las demás).
    const peso = suave(kIn * 1.4) * (1 - suave(kOut));
    if (peso <= 0.001) continue;
    // Cuerpo, espaciado y líneas que caben (ajusteLeyenda): nunca se recorta el texto.
    const aj = ajusteLeyenda(it.texto, medir);
    const lineas = it.lineas >= 2 && aj.lineas.length === 2 ? aj.lineas : [it.texto];
    const px = lineas.length === 2 ? aj.px : (aj.lineas.length === 1 ? aj.px : 34);
    const esp = lineas.length === 2 || aj.lineas.length === 1 ? aj.espaciado : 0;
    ctx.font = `600 ${Math.round(px * s)}px ${INTER}`;
    ctx.letterSpacing = `${esp * s}px`;
    const y = yRanuraLeyenda(it.ranura, s);
    const muestraA = it.tOut == null ? rebota(kIn / 0.55) : 1 - suave((kOut - 0.45) / 0.55);
    // Al salir, el texto se va antes de que la pastilla se repliegue (si no, se veía cortado por ella: «Israel, EE. UU. y
    // sus base» en iran t37); al entrar, la pastilla se despliega y el texto asoma detrás de su borde.
    const despliegue = it.tOut == null ? salida((kIn - 0.25) / 0.75) : 1 - suave((kOut - 0.3) / 0.6);
    const texto = it.tOut == null ? suave((kIn - 0.4) / 0.6) : 1 - suave(kOut / 0.3);
    const pad = 16 * s;
    const lado = 26 * s;
    const sep = 14 * s;
    const anchoTexto = Math.max(...lineas.map((l) => ctx.measureText(l).width));
    const anchoMax = anchoTexto + pad * 2 + lado + sep;
    const altoP = lineas.length === 2 ? alto * 2 + V.hueco * s : alto;
    const x0 = V.x * s;
    const y1 = y;
    const y0 = y1 - altoP;
    const cy = (y0 + y1) / 2;
    const ancho = alto + (anchoMax - alto) * despliegue;
    // Placa: tinta del estilo con filete claro y sombra corta (se lee sobre mar, papel o relieve).
    ctx.save();
    ctx.globalAlpha = Math.min(1, muestraA) * 0.9;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 16 * s;
    ctx.shadowOffsetY = 4 * s;
    ctx.fillStyle = tinta(0.84);
    ctx.beginPath();
    ctx.roundRect(x0, y0, ancho, altoP, alto / 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = FILO;
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
    ctx.restore();
    const mx = x0 + pad + lado / 2;
    ctx.save();
    ctx.translate(mx, cy);
    ctx.scale(Math.max(0, muestraA), Math.max(0, muestraA));
    ctx.fillStyle = it.color;
    ctx.beginPath();
    if (it.tipo === 'linea') ctx.roundRect(-lado / 2, -4 * s, lado, 8 * s, 4 * s);
    else ctx.roundRect(-lado / 2, -lado / 2, lado, lado, 7 * s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(243,236,224,0.55)';
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();
    ctx.restore();
    if (texto > 0.01) {
      ctx.save();
      ctx.beginPath();
      // El texto asoma por detrás de la muestra (nunca la pisa) y la pastilla lo recorta mientras se despliega; desplegada,
      // el recorte queda a medio relleno del borde y el texto entero dentro (antes se comía sus 2 últimos px).
      const xt = mx + lado / 2 + sep * 0.5;
      ctx.rect(xt, y0, Math.max(0, x0 + ancho - pad / 2 - xt), altoP);
      ctx.clip();
      ctx.globalAlpha = texto;
      ctx.fillStyle = CREMA;
      const inter = px * 1.12 * s;
      lineas.forEach((l, i) => ctx.fillText(l, mx + lado / 2 + sep - (1 - texto) * 18 * s, cy + 1.5 * s + (i - (lineas.length - 1) / 2) * inter));
      ctx.restore();
    }
    if (texto > 0.5 && despliegue > 0.98) {
      anotarTexto({tipo: 'leyenda', texto: it.texto, caja: [x0, y0, x0 + anchoMax, y1], px, anchoTexto: +((anchoTexto * 1080) / w).toFixed(1),
        ...(lineas.length === 2 ? {lineas: 2} : {})}, w);
    }
    caja = caja ? [x0, Math.min(caja[1], y0), Math.max(caja[2], x0 + ancho), Math.max(caja[3], y1)] : [x0, y0, x0 + ancho, y1];
  }
  ctx.restore();
  return caja;
};

/**
 * Placas de texto que pinta OTRA capa antes que el overlay (WebGL: la telemetría y los hitos de la misión de Starship,
 * src/mision-starship.ts). 13-11, reel Necoclí → ISS en 9:16, t 14–17 s: «PASO 2 / SEPARACIÓN EN CALIENTE» caía encima
 * de «STARSHIP · ASCENSO … km» y el crítico no lo vio porque esas placas no salían en las cajas del fotograma. Ahora:
 *  1. cada placa se anota aquí (texto y caja en fracciones del cuadro, y hacia abajo) con el segundo de vídeo en que se
 *     colocó, y eeTextosReel las devuelve como tipo «placa» (el crítico mide sus solapes con títulos, cifras y paneles);
 *  2. la capa coloca su placa esquivando los textos del overlay (obstaculosTexto): títulos de paso, cifras, paneles del
 *     HUD, fuente. El overlay se pinta DESPUÉS del mapa, así que la capa usa las reservas del último overlay pintado; si
 *     eran de otro instante (primer fotograma, salto) y la placa acaba pisando un texto, el exportador vuelve a dibujar el
 *     mapa con las reservas de este fotograma (exportar.ts, placasPisanTexto).
 * Prueba: scripts/prueba-placas-texto.mjs.
 */
export type PlacaCapa = {texto: string; caja: Caja; t: number};
export const placasCapas = new Map<object, PlacaCapa>();
/** Último overlay pintado: segundo de vídeo, tamaño del lienzo y cajas de texto reservadas (fracciones, y hacia abajo). */
export const ultimoOverlay = {t: NaN, w: 1080, h: 1920, cajas: [] as Caja[]};
/** Anota (o borra, con caja null) la placa `clave` de una capa, colocada en el segundo de vídeo t. */
export const anotarPlaca = (clave: object, texto: string, caja: Caja | null, t: number) => {
  if (!caja || !texto.trim()) placasCapas.delete(clave);
  else placasCapas.set(clave, {texto, caja: [...caja] as Caja, t});
};
/** Placas vivas en el segundo t (las de otro instante son de una capa que ya no se dibuja). */
export const placasEn = (t: number) => [...placasCapas.values()].filter((p) => Math.abs(p.t - t) < 1e-3);
/** Cajas de texto que una placa de otra capa debe esquivar (fracciones del cuadro, y hacia abajo), del último overlay. */
export const obstaculosTexto = (): Caja[] => ultimoOverlay.cajas;
/** Cierra el fotograma del overlay: guarda sus reservas y cajas de texto (sin las placas de las capas) en fracciones. */
export const cerrarOverlay = (t: number, w: number, h: number) => {
  const k = w / 1080;
  const cajas: Caja[] = [];
  for (const z of zonasFotograma) cajas.push([z.caja[0] / w, z.caja[1] / h, z.caja[2] / w, z.caja[3] / h]);
  for (const c of textosFotograma) cajas.push([(c.caja[0] * k) / w, (c.caja[1] * k) / h, (c.caja[2] * k) / w, (c.caja[3] * k) / h]);
  Object.assign(ultimoOverlay, {t, w, h, cajas});
};
/** ¿Alguna placa viva de una capa pisa un texto de este fotograma? (px de margen en el lienzo). */
export const placasPisanTexto = (t: number, margen = 2) => {
  const {w, h, cajas} = ultimoOverlay;
  return placasEn(t).some((p) => cajas.some((c) => solapan([p.caja[0] * w, p.caja[1] * h, p.caja[2] * w, p.caja[3] * h], [c[0] * w, c[1] * h, c[2] * w, c[3] * h], -margen)));
};

/**
 * Sujetos 3D en pantalla (13-11, juez de entrega del reel Necoclí → ISS, 16:9 t35,5: PUEBLO-CREMA alta por la mesa de
 * lanzamiento envuelta en el vapor del encendido de aterrizaje, que el juez tomó por el casco del pueblo porque no sabía
 * dónde estaban el cohete, la torre ni su vapor). Cada capa que pinta vehículos o su infraestructura (src/mision-starship.ts)
 * anota aquí, por fotograma, la caja en pantalla de cada pieza (fracciones del cuadro, y hacia abajo) con el segundo de
 * vídeo; eeSujetosReel las devuelve en px de un cuadro de 1080 de ancho, como las de texto, y el crítico las guarda en
 * fotos.json → `sujetos` (tipo «vehiculo»). Van APARTE de las de texto: los textos se cuentan, se cruzan entre sí y se
 * siguen en el tiempo (TEXTO, TEXTO-SALTO); un cohete no es un bloque de texto. Prueba: scripts/prueba-pueblo-real.mjs.
 */
export type SujetoCapa = {nombre: string; caja: Caja; t: number; traza?: [number, number][]};
export const sujetosCapas = new Map<object, SujetoCapa>();
/**
 * Anota (o borra, con caja null) la caja en pantalla del sujeto `clave` en el segundo de vídeo t. `traza`: la línea que
 * dibuja el sujeto en pantalla (fracciones del cuadro), p. ej. el arco de un misil hasta su cabeza (22-12, juez de cartas:
 * el crítico mide en ella si el trazo se separa del fondo, execution/critico_video.py contraste_trazas).
 */
export const anotarSujeto = (clave: object, nombre: string, caja: Caja | null, t: number, traza?: [number, number][]) => {
  if (!caja || !(caja[2] > caja[0] && caja[3] > caja[1])) sujetosCapas.delete(clave);
  else sujetosCapas.set(clave, {nombre, caja: [...caja] as Caja, t, ...(traza?.length ? {traza: traza.map(([x, y]) => [x, y] as [number, number])} : {})});
};
/** Sujetos vivos en el segundo t (los de otro instante son de una capa que ya no se dibuja). */
export const sujetosEn = (t: number) => [...sujetosCapas.values()].filter((p) => Math.abs(p.t - t) < 1e-3);
export type CajaSujeto = {tipo: 'vehiculo'; texto: string; caja: [number, number, number, number]; traza?: [number, number][]};
(globalThis as unknown as {eeSujetosReel?: () => CajaSujeto[]}).eeSujetosReel = () => {
  const {t, w, h} = ultimoOverlay;
  const k = 1080 / w;
  return sujetosEn(t).map((p) => ({tipo: 'vehiculo', texto: p.nombre,
    caja: [p.caja[0] * w * k, p.caja[1] * h * k, p.caja[2] * w * k, p.caja[3] * h * k].map((v) => +v.toFixed(1)) as CajaSujeto['caja'],
    ...(p.traza ? {traza: p.traza.map(([x, y]) => [+(x * w * k).toFixed(1), +(y * h * k).toFixed(1)] as [number, number])} : {})}));
};

// Para la comprobación automática (scripts/comprobar-reel.mjs) y el crítico de vídeo: las cajas de texto del último
// fotograma pintado, con las placas de las capas WebGL (tipo «placa»), en px de un cuadro de 1080 de ancho.
(globalThis as unknown as {eeTextosReel?: () => CajaTexto[]}).eeTextosReel = () => {
  const {t, w, h} = ultimoOverlay;
  const k = 1080 / w;
  const placas: CajaTexto[] = placasEn(t).map((p) => ({tipo: 'placa', texto: p.texto, px: 20,
    caja: [p.caja[0] * w * k, p.caja[1] * h * k, p.caja[2] * w * k, p.caja[3] * h * k].map((v) => +v.toFixed(1)) as CajaTexto['caja']}));
  return [...textosFotograma, ...rotulosFotograma, ...placas].map((x) => ({...x}));
};
