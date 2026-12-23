// Formatos de salida (1080p, 4K, reel vertical…), zonas seguras de las apps verticales, reencuadre de los planos al
// cambiar de formato y plan de exportación (bitrate, nivel del códec, memoria y tiempo) para 4K/60.
// Módulo puro (sin DOM): lo usan el editor, el motor de render (exportar.ts) y se replica en servidor/mcp.mjs
// (cambiar_formato); scripts/prueba-formatos.mjs comprueba que las dos copias dan lo mismo.

export type FormatoSalida = {id: string; etiqueta: string; ancho: number; alto: number};

/** Formatos del selector del editor y de la herramienta cambiar_formato. */
export const FORMATOS: FormatoSalida[] = [
  {id: '16:9', etiqueta: '16:9 · 1080p', ancho: 1920, alto: 1080},
  {id: '4K', etiqueta: '16:9 · 4K', ancho: 3840, alto: 2160},
  {id: '9:16', etiqueta: '9:16 · Reel', ancho: 1080, alto: 1920},
  {id: '9:16-4K', etiqueta: '9:16 · Reel 4K', ancho: 2160, alto: 3840},
  {id: '4:5', etiqueta: '4:5 · Feed', ancho: 1080, alto: 1350},
  {id: '1:1', etiqueta: '1:1', ancho: 1080, alto: 1080},
  {id: '4:3', etiqueta: '4:3 · Inserto', ancho: 1440, alto: 1080},
];

// ── Zonas seguras del vídeo vertical ──────────────────────────────────────────────

/** Márgenes en px sobre un cuadro de 1080×1920 (se escalan con el ancho; ver MARGEN_VERTICAL en overlay.ts). */
export type ZonaSegura = {
  id: string; etiqueta: string; arriba: number; abajo: number; derecha: number; izquierda: number;
  /** De dónde salen las cifras, con fecha de consulta. */
  fuente: string;
  /** true solo si las cifras están leídas de una página oficial de la plataforma. */
  verificado: boolean;
};

const FECHA = '17-10-2026';

/**
 * Zonas seguras disponibles. Estado real de las fuentes (consultado el 17-10-2026):
 * - Meta (Instagram/Facebook Reels): la página oficial «About text overlays and the safe zone for ads in Stories and
 *   Reels» (Meta Business Help Center, facebook.com/business/help/980593475366490) NO da cifras: dice que en 9:16 hay que
 *   dejar libres los bordes (arriba, abajo y lados), que Ads Manager lo muestra con la «Safe zone guardrail» y que con
 *   avisos legales en Reels hay que dejar libre el 40 % de abajo. Las cifras 14 % arriba / 35 % abajo / 6 % a los lados
 *   las atribuyen a la Ads Guide de Meta varias guías de terceros (inro.social, adnova.ai, billo.app), que discrepan en
 *   el borde de abajo (20–35 %): no se han podido leer en una página oficial desde aquí.
 * - TikTok: ads.tiktok.com/help es una aplicación que no sirve el texto sin navegador, y las guías de terceros dan
 *   cifras distintas (arriba 160–254 px, abajo 440–707 px, derecha 120–242 px sobre 1080×1920). No hay cifra oficial
 *   verificada; «universal» toma el máximo de lo publicado para no quedarse corto.
 * - YouTube Shorts: no se encontró cifra oficial.
 * Por eso el valor por defecto es el criterio propio del repo (el que ya usaban todas las piezas verticales).
 */
export const ZONAS_SEGURAS: ZonaSegura[] = [
  {id: 'estandar', etiqueta: 'Estándar (Electric Eye)', arriba: 220, abajo: 380, derecha: 140, izquierda: 40, verificado: false,
    fuente: 'Criterio propio de Electric Eye (overlay.ts), medido sobre capturas de Reels/TikTok; no es una cifra oficial.'},
  {id: 'meta-reels', etiqueta: 'Instagram / Facebook Reels', arriba: 269, abajo: 672, derecha: 65, izquierda: 65, verificado: false,
    fuente: `Meta Ads Guide según guías de terceros (14 % arriba, 35 % abajo, 6 % lados de 1080×1920); la página oficial de Meta ` +
      `Business Help Center (consultada ${FECHA}) confirma la regla de bordes libres pero no da cifras.`},
  {id: 'universal', etiqueta: 'Universal (todas las redes)', arriba: 269, abajo: 672, derecha: 242, izquierda: 122, verificado: false,
    fuente: `Máximo de las cifras publicadas por terceros para Meta y TikTok (consultadas ${FECHA}); ninguna es oficial verificada.`},
];

export const zonaSeguraDe = (id?: string | null) => ZONAS_SEGURAS.find((z) => z.id === id) ?? ZONAS_SEGURAS[0];

// ── Letra legible en el móvil ─────────────────────────────────────────────────────

/**
 * ¿Formato que se ve en un móvil a pantalla completa? Vertical (9:16), 4:5 y 1:1: el cuadro entero mide lo que el ancho
 * del teléfono, así que la letra pensada para una tele de 16:9 sale diminuta (leyenda de Irán 9:16 a 16 px, 18-10).
 */
export const esFormatoMovil = (ancho: number, alto: number) => ancho / alto <= 1.001;
/**
 * Tamaño mínimo de letra (px de cuerpo sobre 1080 de ancho) en los formatos de móvil (encargo del 18-10: leyenda
 * ~28 px y rótulos ~40 px en 1080×1920). Lo usan el overlay (leyendas, fuente, títulos) y los rótulos del mapa (capas.ts).
 */
export const LETRA_MOVIL = {leyenda: 28, rotulo: 40, fuente: 24};

// ── Reencuadre de los planos al cambiar de formato ────────────────────────────────

const ALTO_REF = 540; // = ALTO_REFERENCIA de camara.ts
const anchoRef = (a: number, h: number) => (ALTO_REF * a) / h;
const esPar = (a: number, h: number, a2: number, h2: number) => Math.abs(a / h - 16 / 9) < 0.01 && Math.abs(a2 / h2 - 9 / 16) < 0.01;

/**
 * Cambio de zoom que se aplica a TODOS los planos al pasar de un formato a otro. Regla: la mitad del cambio de ancho
 * del encuadre (en niveles de zoom): ni se mantiene el ancho (el protagonista saldría minúsculo en vertical) ni el
 * alto (se cortaría por los lados); un término medio. Para 16:9 ↔ 9:16 es ∓0,8 (valor histórico de cambiarFormato y
 * de la herramienta cambiar_formato; la fórmula daría ∓0,83). Mismo aspecto (1080p ↔ 4K): 0.
 */
export const deltaZoomFormato = (a: number, h: number, a2: number, h2: number) => {
  if (Math.abs(a / h - a2 / h2) < 0.005) return 0;
  if (esPar(a, h, a2, h2)) return -0.8;
  if (esPar(a2, h2, a, h)) return 0.8;
  return +(0.5 * Math.log2(anchoRef(a2, h2) / anchoRef(a, h))).toFixed(2);
};

// ── Plan de exportación: 4K / 60 fps con control de memoria y tiempo ─────────────

export type PlanExportacion = {
  /** Códec AVC con nivel suficiente para el tamaño y los fps (el 5.1 no llega a 4K/60). */
  avc: string;
  /** Bits por segundo del vídeo (null: el predeterminado de la librería, para 1080p). */
  bitrate: number;
  /** Supermuestreo recomendado como tope (2 = el mapa a doble resolución). */
  ssMax: 1 | 2;
  /** MB de lienzo en memoria (mapa supermuestreado + lienzos de composición y de desenfoque). */
  memoriaLienzosMB: number;
  /** MB que ocupará el archivo (el vídeo se guarda entero en memoria hasta cerrar). */
  archivoMB: number;
  avisos: string[];
};

/** Nivel AVC (Annex A de H.264): macrobloques por fotograma y por segundo. */
const nivelAvc = (a: number, h: number, fps: number) => {
  const mb = Math.ceil(a / 16) * Math.ceil(h / 16);
  const mbs = mb * fps;
  // [código hex del nivel, MaxFS, MaxMBPS]
  const niveles: [string, number, number][] = [['28', 8192, 245760], ['2a', 8192, 522240], ['32', 22080, 589824], ['33', 36864, 983040],
    ['34', 36864, 2073600], ['3c', 139264, 4177920], ['3d', 139264, 8355840]];
  const n = niveles.find(([, fs, ms]) => mb <= fs && mbs <= ms) ?? niveles.at(-1)!;
  return `avc1.6400${n[0]}`;
};

/** Bitrate de máster (bit/s) para px píxeles a fps: 0,35 bpp por fotograma, entre 20 y 100 Mbps. */
export const bitrateMaestro = (px: number, fps: number) => Math.round(Math.min(100e6, Math.max(20e6, px * fps * 0.35)));

/**
 * Plan para un proyecto. `memoriaMB`: memoria que se le deja al render (por defecto 3000 MB, prudente para Chrome con
 * una pestaña oculta). El bitrate se fija siempre a mano (bitrateMaestro) y, si los lienzos no caben, el supermuestreo
 * baja a ×1.
 */
export const planExportacion = (p: {ancho: number; alto: number; fps: number; duracion: number; opciones?: {desenfoqueMovimiento?: boolean}},
  memoriaMB = 3000): PlanExportacion => {
  const px = p.ancho * p.alto;
  const mpx = px / 1e6;
  const avisos: string[] = [];
  // Bitrate de máster, SIEMPRE fijado (orden del usuario 12-11: calidad al techo): 0,35 bits por píxel y fotograma, nunca
  // bajo 20 Mbps ni sobre 100 Mbps. La «muy alta» de la librería daba ~11,6 Mbps en 1080p/30: el follaje, el humo y el
  // mar de un plano aéreo salían con bloques y bandas antes de que la plataforma recodificara. 1080×1920/30 ≈ 21,8 Mbps,
  // 4K/30 ≈ 87 Mbps, 4K/60 = 100 Mbps. Copia en servidor/render.mjs (ssMaxMemoria).
  const bitrate = bitrateMaestro(px, p.fps);
  const archivoMB = Math.round((bitrate * p.duracion) / 8 / 1e6);
  // Lienzos: mapa a ss× por lado + lienzo de composición + acumulador del desenfoque (si lo hay) + lienzo de revisión.
  // El mapa pesa ×3 (color con antialias, profundidad/stencil y copia por preserveDrawingBuffer); el resto, RGBA.
  // Con desenfoque de movimiento (src/obturador.ts): el acumulador en coma flotante (16 bytes por píxel) y una lectura más.
  const lienzos = (ss: number) => mpx * ss * ss * 12 + mpx * 4 * (p.opciones?.desenfoqueMovimiento ? 7 : 2);
  let ssMax: 1 | 2 = 2;
  if (lienzos(2) + archivoMB > memoriaMB) {
    ssMax = 1;
    avisos.push(`Supermuestreo ×2 desactivado: los lienzos (~${Math.round(lienzos(2))} MB) más el archivo (~${archivoMB} MB) no caben en ${memoriaMB} MB.`);
  }
  const memoriaLienzosMB = Math.round(lienzos(ssMax));
  if (memoriaLienzosMB + archivoMB > memoriaMB) {
    avisos.push(`Aun sin supermuestreo hacen falta ~${memoriaLienzosMB + archivoMB} MB (lienzos ${memoriaLienzosMB} + archivo ${archivoMB}): ` +
      'acorta la pieza, baja a 30 fps o exporta en 1080p.');
  }
  if (px > 1920 * 1080 && p.fps > 30) avisos.push('4K a más de 30 fps: unas 4 veces los píxeles y el doble de fotogramas que 1080p/30 (≈ 8× el tiempo).');
  return {avc: nivelAvc(p.ancho, p.alto, p.fps), bitrate, ssMax, memoriaLienzosMB, archivoMB, avisos};
};
