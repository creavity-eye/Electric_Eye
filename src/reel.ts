// Modo reel (9:16): rejilla fija de docs/REELS-ESPECIFICACION.md sobre 1080×1920 y la leyenda única en su hueco fijo.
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
  /** Franja C, hueco FIJO de la leyenda. */
  leyenda: {x: 120, y: 1060, w: 660, h: 140},
  /** Fuente: una línea pequeña arriba a la izquierda, sobre la cabecera (y 258–286); la franja D queda libre. */
  fuente: {y0: 258, y1: 286},
} as const;

/** Tamaños de letra de la especificación (§4), px sobre 1080 de ancho. */
export const LETRA_REEL = {fecha: 40, titulo: 72, subtitulo: 44, interTitulo: 80, rotulo: 44, rotuloMin: 40, leyenda: 36, leyendaMin: 34, fuente: 22} as const;

/** Máximo de textos de mapa a la vez (rótulos + cartelas), sin fecha, título, leyenda ni fuente (§6). */
export const MAX_TEXTOS_MAPA = 4;

export const esReel = (w: number, h: number) => h > w * 1.5;

/** Hueco fijo de la leyenda en px del lienzo. */
export const cajaLeyendaReel = (w: number): [number, number, number, number] => {
  const s = w / 1080;
  const L = REJILLA.leyenda;
  return [L.x * s, L.y * s, (L.x + L.w) * s, (L.y + L.h) * s];
};

/** Una entrada de la leyenda única: muestra de color y texto. */
export type EntradaReel = {texto: string; color: string; op: number; tipo?: 'caja' | 'linea'};

/**
 * Registro de las cajas de texto pintadas en el fotograma (px del lienzo): lo leen la comprobación automática
 * (window.eeTextosReel en render.ts) y el revisor. Se vacía al empezar cada fotograma.
 */
export type CajaTexto = {tipo: 'fecha' | 'titulo' | 'leyenda' | 'fuente' | 'rotulo' | 'cartela'; texto: string; caja: [number, number, number, number]; px: number; recortado?: boolean;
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

const INTER = '"Inter", "Helvetica Neue", Arial, sans-serif';

/**
 * Leyenda única del reel: siempre en el mismo rectángulo (x 120, y 1060, 660×140; acaba en x 780, fuera de la banda de botones), aunque cambie su contenido.
 * Hasta 4 entradas: una por fila si caben a 36 px (34 como mínimo); si no, en dos columnas. Una entrada que no cabe
 * entera se descarta (nunca se corta).
 */
export const pintarLeyendaReel = (ctx: CanvasRenderingContext2D, w: number, entradas: EntradaReel[], op: number) => {
  const vistas = entradas.filter((e) => e.op > 0.01);
  if (!vistas.length || op <= 0) return;
  const s = w / 1080;
  const [x0, y0, x1, y1] = cajaLeyendaReel(w);
  const muestra = 36 * s;
  const sep = 14 * s;
  ctx.save();
  ctx.letterSpacing = `${1 * s}px`;
  // Hasta 4 (rejilla 2×2): con 3, la leyenda de Ucrania perdía «Ocupado por Rusia» (desviación de la especificación, §3).
  const lista = vistas.slice(0, 4);
  const mide = (tx: string, t: number) => { ctx.font = `600 ${Math.round(t * s)}px ${INTER}`; return ctx.measureText(tx).width; };
  // Disposición: 1 o 2 entradas, una por fila (36 px). Con 3, dos columnas si caben; si no, tres filas a 34 px con
  // menos relleno. Una entrada que ni así cabe entera se descarta (nunca se corta).
  // Dos columnas de ancho ajustado al texto: la izquierda tan ancha como su entrada más larga, la derecha con el resto.
  const prueba = (columnas: number, pad: number, tam: number) => {
    const util = x1 - x0 - pad * 2;
    if (columnas === 1) return {columnas, pad, tam, anchoCol: util, caben: lista.filter((e) => mide(e.texto, tam) <= util - muestra - sep)};
    const izq = Math.max(...lista.filter((_, i) => i % 2 === 0).map((e) => mide(e.texto, tam))) + muestra + sep;
    const anchoCol = Math.min(izq, util / 2 + 120 * s);
    const der = util - anchoCol - sep * 2;
    return {columnas, pad, tam, anchoCol, caben: lista.filter((e, i) => mide(e.texto, tam) <= (i % 2 ? der : anchoCol) - muestra - sep)};
  };
  const opciones = lista.length <= 2
    ? [prueba(1, 20 * s, LETRA_REEL.leyenda), prueba(1, 20 * s, LETRA_REEL.leyendaMin)]
    : lista.length === 3
      ? [prueba(2, 20 * s, LETRA_REEL.leyenda), prueba(2, 20 * s, LETRA_REEL.leyendaMin), prueba(1, 14 * s, LETRA_REEL.leyendaMin)]
      : [prueba(2, 20 * s, LETRA_REEL.leyenda), prueba(2, 20 * s, LETRA_REEL.leyendaMin)];
  const elegida = opciones.find((o) => o.caben.length === lista.length) ?? opciones[opciones.length - 1];
  const {columnas, pad, tam, anchoCol, caben} = elegida;
  if (!caben.length) { ctx.restore(); return; }
  const filas = Math.ceil(caben.length / columnas);
  const altoUtil = y1 - y0 - pad * 2;
  ctx.globalAlpha = op;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 16 * s);
  ctx.fill();
  anotarTexto({tipo: 'leyenda', texto: caben.map((e) => e.texto).join(' | '), caja: [x0, y0, x1, y1], px: tam}, w);
  const altoFila = altoUtil / Math.max(1, filas);
  ctx.font = `600 ${Math.round(tam * s)}px ${INTER}`;
  ctx.textBaseline = 'middle';
  caben.forEach((e, i) => {
    const c = columnas === 2 ? i % 2 : 0;
    const f = columnas === 2 ? Math.floor(i / 2) : i;
    const x = x0 + pad + c * (anchoCol + sep * 2);
    const cy = y0 + pad + altoFila * f + altoFila / 2;
    ctx.globalAlpha = op * e.op;
    ctx.fillStyle = e.color;
    ctx.beginPath();
    if (e.tipo === 'linea') ctx.roundRect(x, cy - 5 * s, muestra, 10 * s, 5 * s);
    else ctx.roundRect(x, cy - muestra / 2, muestra, muestra, 6 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(243,236,224,0.95)';
    ctx.fillText(e.texto, x + muestra + sep, cy + 1 * s);
  });
  ctx.restore();
};

// Para la comprobación automática (scripts/comprobar-reel.mjs): las cajas de texto del último fotograma pintado.
(globalThis as unknown as {eeTextosReel?: () => CajaTexto[]}).eeTextosReel = () => [...textosFotograma, ...rotulosFotograma].map((x) => ({...x}));
