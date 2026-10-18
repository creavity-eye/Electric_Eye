// Modo reel (9:16): rejilla fija de docs/REELS-ESPECIFICACION.md sobre 1080×1920 y la leyenda única en su hueco fijo.
// Todas las medidas están en px de un cuadro de 1080 de ancho; se escalan con s = w / 1080.

/** Rejilla de la especificación (§2 y §3), px sobre 1080×1920. */
export const REJILLA = {
  /** Caja segura de texto. */
  caja: {x0: 120, y0: 290, x1: 960, y1: 1248},
  /** Banda de botones de la app (a esa altura el borde útil derecho es x = 888). */
  botones: {x0: 888, y0: 840, y1: 1248},
  /** Franja A, cabecera (fecha + título). */
  cabecera: {y0: 290, y1: 470},
  /** Franja B, mapa y rótulos. */
  mapa: {y0: 470, y1: 1050},
  /** Franja C, hueco FIJO de la leyenda. */
  leyenda: {x: 120, y: 1060, w: 760, h: 140},
  /** Franja D, fuente. */
  fuente: {y0: 1206, y1: 1248},
} as const;

/** Tamaños de letra de la especificación (§4), px sobre 1080 de ancho. */
export const LETRA_REEL = {fecha: 40, titulo: 72, interTitulo: 80, rotulo: 44, rotuloMin: 40, leyenda: 36, leyendaMin: 34, fuente: 30} as const;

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
export type CajaTexto = {tipo: 'fecha' | 'titulo' | 'leyenda' | 'fuente' | 'rotulo' | 'cartela'; texto: string; caja: [number, number, number, number]; px: number; recortado?: boolean};
export const textosFotograma: CajaTexto[] = [];
export const anotarTexto = (c: CajaTexto) => { textosFotograma.push(c); };

const INTER = '"Inter", "Helvetica Neue", Arial, sans-serif';

/**
 * Leyenda única del reel: siempre en el mismo rectángulo (x 120, y 1060, 760×140), aunque cambie su contenido.
 * Hasta 3 entradas: una por fila si caben a 36 px (34 como mínimo); si no, en dos columnas. Una entrada que no cabe
 * entera se descarta (nunca se corta).
 */
export const pintarLeyendaReel = (ctx: CanvasRenderingContext2D, w: number, entradas: EntradaReel[], op: number) => {
  const vistas = entradas.filter((e) => e.op > 0.01);
  if (!vistas.length || op <= 0) return;
  const s = w / 1080;
  const [x0, y0, x1, y1] = cajaLeyendaReel(w);
  const pad = 20 * s;
  const muestra = 36 * s;
  const sep = 14 * s;
  ctx.save();
  ctx.letterSpacing = `${1 * s}px`;
  // Cuántas filas y columnas: con 1 o 2 entradas, una por fila; con 3, dos columnas (2 + 1).
  const altoUtil = y1 - y0 - pad * 2;
  const anchoUtil = x1 - x0 - pad * 2;
  const lista = vistas.slice(0, 3);
  const columnas = lista.length > 2 ? 2 : 1;
  const filas = Math.ceil(lista.length / columnas);
  const anchoCol = (anchoUtil - (columnas - 1) * sep * 2) / columnas;
  const anchoTexto = anchoCol - muestra - sep;
  // Letra: 36 px, o 34 si alguna no cabe; la que siga sin caber se descarta.
  let tam: number = LETRA_REEL.leyenda;
  const mide = (tx: string, t: number) => { ctx.font = `600 ${Math.round(t * s)}px ${INTER}`; return ctx.measureText(tx).width; };
  if (lista.some((e) => mide(e.texto, tam) > anchoTexto)) tam = LETRA_REEL.leyendaMin;
  const caben = lista.filter((e) => mide(e.texto, tam) <= anchoTexto);
  ctx.globalAlpha = op;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 16 * s);
  ctx.fill();
  anotarTexto({tipo: 'leyenda', texto: caben.map((e) => e.texto).join(' | '), caja: [x0, y0, x1, y1], px: tam});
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
(globalThis as unknown as {eeTextosReel?: () => CajaTexto[]}).eeTextosReel = () => textosFotograma.map((x) => ({...x}));
