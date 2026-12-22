import {AIRE_MAR_ORBITA, MAR_TOPE_ORBITA, TINTE_AIRE_ORBITA} from './orbita-acople.ts';
// Acabado de lente 2D del mapa, aparte de src/lente-cine.ts para no arrastrar Three.js al compositor del mapa.
// ── Acabado de lente para el mapa (2D, todos los estilos) ─────────────────────────────────────────────────────────
// Lo pinta componerMapa (src/overlay.ts) sobre el fotograma del mapa ya compuesto. Graduado por estilo: los de foto
// (satélite, realista, hiperreal, noche…) llevan viñeta de objetivo y grano de película; los gráficos (atlas, minimal,
// calles, grabado, coberturas, videojuego) solo una viñeta de luz muy suave, sin grano ni viraje: luz y profundidad,
// nunca «filtro de foto» sobre un dibujo.
export type AcabadoMapa = {vineta: number; grano: number};
const GRAFICOS = new Set(['atlas', 'minimal', 'calles', 'grabado', 'coberturas', 'videojuego', 'geopolitico', 'hipsometrico']);
export const acabadoMapaDe = (estilo: string | undefined): AcabadoMapa =>
  !estilo || GRAFICOS.has(estilo) ? {vineta: 0.12, grano: 0} : estilo === 'noche' || estilo === 'luces' || estilo === 'noche-dramatica'
    ? {vineta: 0.24, grano: 0.014} : {vineta: 0.18, grano: 0.012};

let teselaGrano: HTMLCanvasElement | null = null;
/** Tesela de grano 256² fija (semilla determinista): gris medio ± ruido de media cero, para fundir en «overlay». */
export const granoTesela = () => {
  if (teselaGrano) return teselaGrano;
  const c = (teselaGrano = document.createElement('canvas'));
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const img = x.createImageData(256, 256);
  let s = 1234567;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + ((r() + r() + r()) / 3 - 0.5) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
};

/** Viñeta de objetivo y grano de película sobre el mapa. `fotograma` desplaza el grano (determinista, distinto por cuadro). */
export const acabadoLenteMapa = (ctx: CanvasRenderingContext2D, w: number, h: number, a: AcabadoMapa, fotograma: number) => {
  ctx.save();
  if (a.vineta > 0) {
    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r * 1.02);
    g.addColorStop(0, 'rgba(8,10,14,0)');
    g.addColorStop(1, `rgba(8,10,14,${a.vineta})`);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (a.grano > 0) {
    const t = granoTesela();
    const k = Math.max(1, Math.round(h / 1080)); // un grano ≈ 1 px a 1080p
    const ox = ((fotograma * 97) % 256), oy = ((fotograma * 61) % 256);
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = Math.min(1, a.grano * 4);
    ctx.imageSmoothingEnabled = false;
    for (let y = -oy * k; y < h; y += 256 * k) for (let x = -ox * k; x < w; x += 256 * k) ctx.drawImage(t, x, y, 256 * k, 256 * k);
  }
  ctx.restore();
};

// ── Película: curva fílmica tipo AgX, hora dorada medida y halation (directives/estilo-cine-realista.md, reglas 1–3) ──
// Solo en los estilos de foto: los gráficos (atlas, minimal…) nunca reciben viraje ni curva (registro infografía, regla 15).
// Referente medido (AiTelly, execution/medir_estilo_video.py): hora dorada R/B 1,25–1,6, contraste 0,45–0,70. Tres pasos
// sobre el cuadro ya compuesto, deterministas y por tablas de 256 entradas (1080p ≈ 10 ms en CPU):
//  1. Balance de hora dorada: solo con sol bajo (calidez ≥ 0,8 ⇔ elevación ≤ 16°), ganancias R/B hacia
//     1,0 + 0,52·k (k = 0 a 16°, 1 a 10°) medidas en una miniatura; nunca más de +22 % en rojo ni −20 % en azul.
//  2. Curva fílmica por canal (pie y hombro de negativo, como AgX): negros que no se aplastan (pie 0,018), hombro desde
//     0,70 hacia 0,95 que redondea las luces en vez de recortarlas, y las luces muy altas pierden saturación (el blanco del
//     sol no se vuelve naranja chillón).
//  3. Halation: lo que pasa de 0,78 se desenfoca (radio ≈ 0,9 % del alto) y vuelve en rojo-ámbar con «screen», como la luz
//     que rebota en la base de la película alrededor de reflejos y llamas.
export type PeliculaMapa = {calidez: number; halation: number;
  /**
   * Parte de la compresión de croma de la tierra (tierraPelicula) que se aplica (1 o sin él: entera). 0 en los estilos de
   * noche (17-11): allí lo cálido y claro es LUZ emitida, no tierra al sol, y la compresión volvía beige el sodio (barrido de
   * Nueva York en noche dramática: R/B de lo encendido 1,21 y ámbar 3 % con la tesela a R/B ~1,9; ISS035-E-8056: 1,78 y 65 %).
   */
  cromaTierra?: number;
  /**
   * Curva por LUMINANCIA (0–1, sin él 0): 1 en «noche dramática» (17-11, noche-ambar-nuuk; «luces» y «noche» quedan como
   * estaban: su calibración es otra foto). La curva por canal comprime
   * más el canal alto: con el hombro desde 0,70, el sodio claro (rojo alto, azul bajo) perdía el rojo y salía crema
   * (Nueva York de noche dramática: lo encendido R/B 1,63 → 1,47, ámbar 57 → 31 %; ISS035-E-8056: 1,78 / 65 %). En una foto
   * de noche lo claro es luz emitida y la cámara la deja de su color: se aplica la luminancia que da la curva con la
   * cromaticidad de entrada (si un canal pasa de 1, se desatura hacia la luminancia, sin cambiarla).
   */
  luzLum?: number;
  /**
   * Hombro de la noche (hombroNoche: desde 0,85, 1,0 → 0,945) en vez del de la tierra (desde 0,70, 1,0 → 0,875) en toda la
   * tabla: 1 en «noche dramática» (23-11, encargo noche-luz-iss). Con el de la tierra los focos y edificios blancos topaban
   * en 0,86 sobre 2–3 px y se leían como discos planos (meseta de las manchas blancas 0,70 frente a 0,49 de ISS035, cuyos
   * picos llegan a 0,96); de noche todo lo claro es luz emitida y no hay tierra al sol que proteger.
   */
  emiteLuz?: number;
  /**
   * Escena de desierto que midió el etalonaje de foto (hiperreal) sobre la foto ANTES de su curva (desiertoFoto de
   * src/curva-foto.ts, 22-12, encargo sahara-croma): la película usa la mayor de las dos. En el hiperreal de Tamanrasset a z14
   * la curva hunde el casco y, ya etalonada, la muestra de la película solo da un 53 % de arena (la foto que entra, un 93 %).
   */
  desiertoEscena?: number;
  /** Aire de la órbita sobre el agua (0 o sin él: nada; 1: entero); en la subida del mapa a la órbita (src/overlay.ts, aireMarOrbita). */
  aireMar?: number;
  /** Fuerza (0–1) de la perspectiva aérea en 17 filas (0 arriba, 1 abajo; degradadoPerspectiva): ese aire ya está pintado y el de la órbita no se suma encima. */
  brumaMar?: number[]};
const SIN_BRUMA: readonly number[] = new Array(17).fill(0);
/** Las 17 fuerzas de la perspectiva aérea por fila (ceros si no hay). */
export const brumaMar17 = (b?: readonly number[]) => (b && b.length === 17 ? b : SIN_BRUMA) as number[];
/** El agua vista desde la órbita (mismo cálculo que FS): aire de la columna en modo pantalla y tope de saturación, en 0–255. */
export const aguaOrbita = (R: number, G: number, B: number, aireMar: number, bruma = 0): [number, number, number] => {
  // El aire que ya pone la perspectiva aérea en esa fila (lo lejano, arriba) no se cuenta dos veces.
  const a = Math.max(0, AIRE_MAR_ORBITA * aireMar - bruma);
  const v = [R, G, B].map((c, i) => 255 - (255 - c) * (1 - (TINTE_AIRE_ORBITA[i] / 255) * a));
  return topeSaturacion(v[0], v[1], v[2], 1 - (1 - MAR_TOPE_ORBITA) * aireMar);
};
/** Tope de saturación por píxel ((máx − mín)/máx ≤ s) hacia la luminancia (la misma cuenta que topeSaturacion de src/espacio/tierra-real.ts). */
export const topeSaturacion = (R: number, G: number, B: number, s: number): [number, number, number] => {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const den = (mx - mn) - s * (mx - Y);
  if (mx <= 1e-5 || mx - mn <= s * mx || den <= 1e-6) return [R, G, B];
  const k = Math.min(1, Math.max(0, (s * Y) / den));
  return [Y + (R - Y) * k, Y + (G - Y) * k, Y + (B - Y) * k];
};
export const ESTILOS_GRAFICOS = GRAFICOS;
export const peliculaDe = (estilo: string | undefined, calidez: number): PeliculaMapa | null =>
  !estilo || GRAFICOS.has(estilo) ? null : estilo === 'noche' || estilo === 'luces' || estilo === 'noche-dramatica'
    ? {calidez, halation: 0.32, cromaTierra: 0, ...(estilo === 'noche-dramatica' ? {luzLum: 1, emiteLuz: 1} : {})} : {calidez, halation: 0.2};

/**
 * Curva por luminancia (luzLum): color de entrada (0–1) y la salida de la curva por canal → la luminancia de esa salida con
 * la cromaticidad de la entrada; si un canal pasa de 1, se desatura hacia esa luminancia. Misma cuenta en FS y compositor-gl.
 */
export const curvaLuminancia = (ri: number, gi: number, bi: number, ro: number, go: number, bo: number): [number, number, number] => {
  const Yi = 0.2126 * ri + 0.7152 * gi + 0.0722 * bi, Yo = 0.2126 * ro + 0.7152 * go + 0.0722 * bo;
  const k = Yo / Math.max(Yi, 1e-4);
  let r = ri * k, g = gi * k, b = bi * k;
  const mx = Math.max(r, g, b);
  if (mx > 1) { const q = (1 - Yo) / Math.max(mx - Yo, 1e-4); r = Yo + (r - Yo) * q; g = Yo + (g - Yo) * q; b = Yo + (b - Yo) * q; }
  return [r, g, b];
};

/** Curva fílmica por canal (0–1 → 0–1): pie suave, lineal en los medios, hombro exponencial hasta 0,95. */
export const curvaFilmica = (x: number) => {
  const pie = 0.018, h0 = 0.7, techo = 0.95;
  let y = x < 0.06 ? pie + (x / 0.06) ** 1.6 * (0.06 - pie) : x;
  if (y > h0) y = h0 + (techo - h0) * (1 - Math.exp(-(y - h0) / (techo - h0)));
  return y;
};

/**
 * Blancos fílmicos (13-11): el hombro de curvaFilmica lleva el 1,0 a 0,875 (≤ 223/255) para que la tierra, el agua y el cielo
 * no se quemen, pero así NINGUNA luz llegaba a blanco: el núcleo de las llamas medía 0,00 (execution/medir_llama.py; en
 * los referentes del IFT-5 con la tobera a la vista, 0,61–0,99) aunque el sombreador lo produjera. En una película o un
 * sensor una fuente que EMITE está muchos pasos por encima del blanco difuso: el hombro la comprime, pero llega a 1,0.
 * Las fuentes marcadas (alfa ALFA_EMISION, src/luz-piezas3d.ts) suben su exposición hasta ×G_EMISION según su luminancia
 * (desde 0,5, entera a 0,85: lo tenue de la llama sigue la curva de siempre, sin borde) y pasan por un hombro con techo
 * 1,0; lo demás no cambia. Misma cuenta en el sombreador (FS), en src/compositor-gl.ts y en la ruta de CPU.
 */
export const G_EMISION = 2.2;
/** Peso de emisión (0–1) a partir del alfa 0–255 de la máscara (ALFA_EMISION = 250 → 1, ≥ 252,5 → 0); igual en los sombreadores. */
export const pesoEmision = (A: number) => Math.min(1, Math.max(0, (252.5 - A) / 2));
/** Hombro de la emisión: pie y medios como curvaFilmica, hombro desde 0,70 con techo 1,0 (asintótico: 2,0 → 0,996). */
export const hombroEmision = (x: number) => {
  let y = x < 0.06 ? 0.018 + (x / 0.06) ** 1.6 * (0.06 - 0.018) : x;
  if (y > 0.7) y = 0.7 + 0.3 * (1 - Math.exp(-(y - 0.7) / 0.3));
  return y;
};
/**
 * Hombro de la noche (emiteLuz, 23-11): pie y medios como curvaFilmica y un hombro corto desde 0,85 (1,0 → 0,945). Con el de
 * la tierra (desde 0,70, 1,0 → 0,875) todo lo que pasaba de 0,9 en la tesela caía en 0,84–0,87 y cada foco blanco era un
 * disco plano; con el de la emisión entera (×2,2) la mitad clara de la ciudad se quemaba (cuantil 90 0,93 frente a 0,73).
 */
export const hombroNoche = (x: number) => {
  let y = x < 0.06 ? 0.018 + (x / 0.06) ** 1.6 * (0.06 - 0.018) : x;
  if (y > 0.85) y = 0.85 + 0.15 * (1 - Math.exp(-(y - 0.85) / 0.15));
  return y;
};
/** Emisión filmada de un píxel (0–1, color antes de la película): color con la exposición de la fuente y su peso w (0–1). */
export const emisionFilmica = (r: number, g: number, b: number): {rgb: [number, number, number]; w: number} => {
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const t = Math.min(1, Math.max(0, (L - 0.5) / 0.35)), w = t * t * (3 - 2 * t);
  const k = 1 + (G_EMISION - 1) * w;
  return {rgb: [hombroEmision(r * k), hombroEmision(g * k), hombroEmision(b * k)], w};
};

/**
 * Croma de la tierra DESPUÉS del calor (12-11, 2.ª vuelta del «quemado»): las ganancias de hora dorada suben la saturación
 * de la tierra (índice QUEMADO 1,15–1,37 con la tierra a R/B 1,4). Con el calor ya puesto, por encima de saturación 0,2 se
 * comprime ×0,45 hacia la luminancia del píxel, solo en la tierra (rojo ≥ azul), sin las llamas (rojo > 170/255 y
 * saturación > 0,4) ni las luces > 0,85. Valores 0–1. Misma cuenta en el sombreador (FS) y en src/compositor-gl.ts.
 */
export const SAT_TIERRA_PELI = 0.2, PEND_TIERRA_PELI = 0.5;
/**
 * Arena desnuda (22-12, encargo sahara-ocre; juez absoluto del coordinador): la compresión de tierraPelicula se calibró con
 * los amarillo-verdes ácidos de Urabá frente a AI Telly, pero también caía sobre el ocre de la arena del Sahara: en la
 * ventana del cazador (Tamanrasset, Satélite z14 a 45°) la saturación bajaba de 0,311 a 0,250 (Esri del mismo encuadre
 * 0,339) y la dispersión de color entre bloques σ(a*, b*) de 1,70 a 1,10 (Esri 4,1); quitando la película entera
 * (EE_GLOBAL_OPC), la cuenta de esta función explicaba los dos saltos exactos (emulada sobre el fotograma sin película:
 * 0,250 y 1,08). La arena real de 25 desiertos del Sahara y Arabia frente a su foto (calibracion-revelado.json → quemado)
 * va de saturación 0,30 a 0,56 (mediana 0,41), G/R 0,80–0,95 (mediana 0,86) y luz 0,42–0,66: la compresión la llevaba
 * por debajo de su foto en los 25. Peso 0–1 sobre el color de ENTRADA (0–255, antes de las ganancias de la hora dorada):
 * cálido (R/B desde 1,20, entero a 1,30), ocre (G/R entero hasta 0,95 y nada desde 1,00: los amarillo-verdes siguen;
 * desde 0,80, nada bajo 0,74: tejas y suelos rojos siguen) y no oscuro (luz desde 0,22, entera a 0,28: la sombra de la
 * arena y del adobe de un casco sigue siendo arena; con 0,28–0,36 y R/B 1,25–1,40 la ventana se quedaba en 0,296). En rampas: la CPU y la
 * GPU caen al mismo lado. Misma cuenta en FS, en src/compositor-gl.ts y en la ruta de CPU.
 */
export const arenaDesnuda = (R: number, G: number, B: number) => {
  const L = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255, gr = G / Math.max(1, R), rb = R / Math.max(1, B);
  return Math.min(1, Math.max(0, (rb - 1.2) / 0.1)) * Math.min(1, Math.max(0, (1 - gr) / 0.05))
    * Math.min(1, Math.max(0, (gr - 0.74) / 0.06)) * Math.min(1, Math.max(0, (L - 0.22) / 0.06));
};
/**
 * Escena de desierto (0–1) a partir de la parte de la tierra de la muestra que es arena desnuda (media de arenaDesnuda):
 * la arena solo sale de la compresión cuando el cuadro ES un desierto. En los paisajes donde se calibró la compresión
 * (Urabá, Necoclí: 0–1 %) y en Marsella, Járkov y Nuuk el ocre suelto (garriga, barbecho, roca parda) sigue como estaba:
 * medido en el barrido del 22-12, Marsella llega al 46 % en Tierra a z10 (con el corte en el 45 % cambiaba) y Tamanrasset
 * en Satélite da 75–98 %. Nada hasta el 55 %, entera desde el 70 %.
 */
export const desiertoDe = (fArena: number) => Math.min(1, Math.max(0, (fArena - 0.55) / 0.15));
/**
 * Parte de la tierra de la muestra RGBA `md` (MW×MH) que es arena desnuda (media de arenaDesnuda) y cuántos píxeles de tierra
 * cuenta: el 55 % de abajo (arriba, en un plano inclinado, está el aire lejano) sin el agua oscura (< 0,32 con azul ≥ rojo y
 * ≥ 0,9·verde). La de la película (lutsPelicula) y la del etalonaje de foto (desiertoFoto de src/curva-foto.ts).
 */
export const arenaDeMuestra = (md: ArrayLike<number>, MW: number, MH: number) => {
  let f = 0, n = 0;
  for (let i = MW * Math.round(MH * 0.45) * 4; i < MW * MH * 4; i += 4) {
    if (0.2126 * md[i] + 0.7152 * md[i + 1] + 0.0722 * md[i + 2] < 0.32 * 255 && md[i + 2] >= md[i] && md[i + 2] >= 0.9 * md[i + 1]) continue;
    f += arenaDesnuda(md[i], md[i + 1], md[i + 2]); n++;
  }
  return {fArena: f / Math.max(1, n), n};
};
/** GLSL de arenaDesnuda (c en 0–255). */
export const GLSL_ARENA = `float arenaDesnuda(vec3 c) {
  float L = (.2126 * c.r + .7152 * c.g + .0722 * c.b) / 255., gr = c.g / max(1., c.r), rb = c.r / max(1., c.b);
  return clamp((rb - 1.2) / .1, 0., 1.) * clamp((1. - gr) / .05, 0., 1.) * clamp((gr - .74) / .06, 0., 1.) * clamp((L - .22) / .06, 0., 1.);
}`;
/** `arena`: peso de arenaDesnuda del color de entrada (0: la compresión entera). */
export const tierraPelicula = (r: number, g: number, b: number, arena = 0): [number, number, number] => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const sx = mx > 0 ? (mx - mn) / mx : 0;
  if (sx <= SAT_TIERRA_PELI) return [r, g, b];
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const w = Math.min(1, Math.max(0, (r - b) * 255 / 8)) * (1 - Math.min(1, Math.max(0, (r * 255 - 170) / 30)) * Math.min(1, Math.max(0, (sx - 0.4) / 0.15)))
    * Math.min(1, Math.max(0, (0.85 - Y) / 0.12)) * (1 - arena);
  // Los amarillo-verdes más que los ocres (QUEMADO mide su croma: 0,13 frente a 0,08 de AI Telly; el ocre lleva el R/B).
  const pend = PEND_TIERRA_PELI - 0.12 * Math.min(1, Math.max(0, (g / Math.max(1e-3, r) - 0.75) / 0.2));
  const k = 1 - w * (1 - (SAT_TIERRA_PELI + (sx - SAT_TIERRA_PELI) * pend) / sx);
  return [Y + (r - Y) * k, Y + (g - Y) * k, Y + (b - Y) * k];
};
/**
 * Reparto del calor de la hora dorada (13-11, 3.ª vuelta): para un cambio q de R/B, el azul baja q^−0,8 (hasta ×0,62) y el
 * rojo sube solo q^0,2 (hasta ×1,08). Con el rojo arriba (×1,3) el verde perdía frente al rojo y la selva salía parda; quitando
 * azul el verde se queda verde oliva cálido (la luz del sol bajo pierde azul por dispersión, no gana verde-rojo).
 */
export const gananciasAzul = (q: number): [number, number] =>
  [Math.min(1.08, Math.max(1, q ** 0.2)), Math.min(1, Math.max(0.62, q ** -0.8))];
/** Ganancia del azul según su nivel: lo más hondo pierde la mitad (sombras algo más frías: luz del cielo), desde 0,4 entera. */
export const azulNivel = (x: number, gB: number) => {
  const t = Math.min(1, Math.max(0, (x - 0.05) / 0.35)), w = 0.5 + 0.5 * t * t * (3 - 2 * t);
  return 1 + (gB - 1) * w;
};
/** Ganancias R y B hacia la hora dorada a partir de las medias del cuadro (exportado para la prueba numérica). */
export const gananciasHoraDorada = (mediaR: number, mediaB: number, calidez: number, calor = 0.52, base = 1) => {
  const k = Math.min(1, Math.max(0, (calidez - 0.8) / 0.2));
  if (k <= 0) return {gR: 1, gB: 1, objetivo: mediaR / Math.max(1e-3, mediaB), k: 0};
  // Cuadro entero: 1,0 + 0,52·k, algo por encima de 1,45 (el agua protegida baja la media); solo tierra: 1,2 + 0,2·k (lutsPelicula).
  const objetivo = base + calor * k;
  const q = Math.sqrt(objetivo / Math.max(0.2, mediaR / Math.max(1e-3, mediaB)));
  return {gR: Math.min(1.22, Math.max(1, q)), gB: Math.min(1, Math.max(0.8, 1 / q)), objetivo, k};
};

// Misma película en la GPU (WebGL2): leer 1920×1080 con getImageData costaba ~1,6 s por fotograma en SwiftShader
// (prueba-agua-viva: hiperreal ×2,0 frente a tierra). Mismas curvas (LUT 256×1), misma protección del agua y del blanco.
let glPeli: {c: HTMLCanvasElement; gl: WebGL2RenderingContext; tx: WebGLTexture; lut: WebGLTexture; mx: WebGLTexture; uM: WebGLUniformLocation | null; uT: WebGLUniformLocation | null; uB: WebGLUniformLocation | null; uC: WebGLUniformLocation | null; uL: WebGLUniformLocation | null; uD: WebGLUniformLocation | null} | null | false = null;
const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D img, lut, mascara; uniform float hayMascara, aireMar, cromaT, luzLum, desierto; uniform float brumaMar[17]; out vec4 o;
float brumaFila(float y) { float x = clamp(y, 0., 1.) * 16.; int i = int(min(15., floor(x))); return mix(brumaMar[i], brumaMar[i + 1], x - float(i)); }
float L(float x, int c){ return texelFetch(lut, ivec2(int(x*255.+.5),0), 0)[c]; }
${GLSL_ARENA}
float hombroE(float x){ float y = x < .06 ? .018 + pow(x / .06, 1.6) * (.06 - .018) : x; return y > .7 ? .7 + .3 * (1. - exp(-(y - .7) / .3)) : y; }
void main(){
  vec4 t = texture(img, uv); vec3 c0 = floor(t.rgb*255.+.5);
  float r = L(t.r,0), g = L(t.g,1), b = L(t.b,2);
  // Piezas 3D (alfa 254 en el lienzo del mapa, src/luz-piezas3d.ts): curva neutra, sin viraje; su calor es el del sol 3D.
  float p3 = hayMascara * clamp((1. - texture(mascara, uv).a) * 255. * 1.5 - .2, 0., 1.);
  if (p3 > 0.) { r += (L(t.r,3) - r) * p3; g += (L(t.g,3) - g) * p3; b += (L(t.b,3) - b) * p3; }
  if (p3 < 1. && c0.b >= c0.r && c0.r + c0.g + c0.b < 330.) {
    float a = min(.85, (c0.b - c0.r + 4.) / 24.);
    r += (L(t.r,3) - r) * a; b += (L(t.b,3) - b) * a;
  }
  if (luzLum > 0. && p3 < 1.) { // curva por luminancia (curvaLuminancia en TS): la luz de noche conserva su color
    float Yi = dot(t.rgb, vec3(.2126, .7152, .0722)), Yo = .2126*r + .7152*g + .0722*b;
    vec3 cl = t.rgb * (Yo / max(Yi, 1e-4)); float ml = max(cl.r, max(cl.g, cl.b));
    if (ml > 1.) cl = vec3(Yo) + (cl - vec3(Yo)) * (1. - Yo) / max(ml - Yo, 1e-4);
    float wl = luzLum * (1. - p3);
    r += (cl.r - r) * wl; g += (cl.g - g) * wl; b += (cl.b - b) * wl;
  }
  float Y = .2126*r + .7152*g + .0722*b;
  { // croma de la tierra tras el calor (tierraPelicula en TS); las piezas 3D no
    float mx = max(r, max(g, b)), sx = mx > 0. ? (mx - min(r, min(g, b))) / mx : 0.;
    if (sx > .2) {
      float w = cromaT * (1. - p3) * clamp((r - b) * 255. / 8., 0., 1.) * (1. - clamp((r * 255. - 170.) / 30., 0., 1.) * clamp((sx - .4) / .15, 0., 1.)) * clamp((.85 - Y) / .12, 0., 1.) * (1. - desierto * arenaDesnuda(c0));
      float pend = .5 - .12 * clamp((g / max(1e-3, r) - .75) / .2, 0., 1.);
      float k = 1. - w * (1. - (.2 + (sx - .2) * pend) / sx);
      r = Y + (r - Y) * k; g = Y + (g - Y) * k; b = Y + (b - Y) * k;
    }
  }
  // Agua vista desde la órbita en la subida del mapa (aireMar > 0; src/overlay.ts aireMarOrbita): el aire de la columna en
  // modo pantalla (AIRE_MAR_ORBITA del tinte del aire) y un tope de saturación por píxel hacia su luminancia, como el de la
  // Tierra 3D que releva al mapa (MAR_TOPE_ORBITA; topeSaturacion de src/espacio/tierra-real.ts). Tras la curva.
  if (aireMar > 0. && p3 < 1. && c0.b >= c0.r && c0.r + c0.g + c0.b < 330.) {
    vec3 C = vec3(r, g, b), A = vec3(${TINTE_AIRE_ORBITA.map((v) => (v / 255).toFixed(4)).join(', ')}) * max(0., ${AIRE_MAR_ORBITA.toFixed(3)} * aireMar - brumaFila(uv.y));
    vec3 V = 1. - (1. - C) * (1. - A);
    float s = 1. - ${(1 - MAR_TOPE_ORBITA).toFixed(3)} * aireMar;
    float mx = max(V.r, max(V.g, V.b)), mn = min(V.r, min(V.g, V.b)), Yt = .2126*V.r + .7152*V.g + .0722*V.b, den = (mx - mn) - s * (mx - Yt);
    if (mx > 1e-5 && mx - mn > s * mx && den > 1e-6) V = vec3(Yt) + (V - vec3(Yt)) * clamp(s * Yt / den, 0., 1.);
    C = mix(C, V, (1. - p3) * min(1., (c0.b - c0.r + 4.) / 24.) * clamp((c0.b - .9 * c0.g + 2.) / 6., 0., 1.));
    r = C.r; g = C.g; b = C.b;
  }
  Y = .2126*r + .7152*g + .0722*b;
  // Blancos fílmicos (emisionFilmica en TS): lo marcado como emisión (alfa 250) llega al blanco con su hombro.
  float e = hayMascara * clamp((252.5 - texture(mascara, uv).a * 255.) / 2., 0., 1.);
  if (e > 0.) {
    float tl = clamp((dot(t.rgb, vec3(.2126, .7152, .0722)) - .5) / .35, 0., 1.), we = tl * tl * (3. - 2. * tl);
    float ke = 1. + (${G_EMISION.toFixed(2)} - 1.) * we;
    vec3 em = vec3(hombroE(t.r * ke), hombroE(t.g * ke), hombroE(t.b * ke));
    r += (em.r - r) * e * we; g += (em.g - g) * e * we; b += (em.b - b) * e * we;
    Y = .2126*r + .7152*g + .0722*b;
  }
  if (Y > 200./255.) { float a = min(.5, (Y - 200./255.) / (110./255.)); r += (Y-r)*a; g += (Y-g)*a; b += (Y-b)*a; }
  o = vec4(r, g, b, t.a + (1. - t.a) * e);
}`;
const peliculaGPU = (ctx: CanvasRenderingContext2D, w: number, h: number, lR: Uint8ClampedArray, lG: Uint8ClampedArray,
  lB: Uint8ClampedArray, lN: Uint8ClampedArray, mascara?: CanvasImageSource, aireMar = 0, brumaMar: readonly number[] = SIN_BRUMA, cromaT = 1, luzLum = 0, desierto = 0): boolean => {
  if (glPeli === false) return false;
  if (!glPeli) {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', {premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
    if (!gl) { glPeli = false; return false; }
    const sh = (t: number, src: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, src); gl.compileShader(x); return x; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { glPeli = false; return false; }
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = (u: number, filtro: number) => {
      const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const tx = tex(0, gl.NEAREST), lut = tex(1, gl.NEAREST), mx = tex(2, gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(pr, 'img'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'lut'), 1);
    gl.uniform1i(gl.getUniformLocation(pr, 'mascara'), 2);
    glPeli = {c, gl, tx, lut, mx, uM: gl.getUniformLocation(pr, 'hayMascara'), uT: gl.getUniformLocation(pr, 'aireMar'), uB: gl.getUniformLocation(pr, 'brumaMar'), uC: gl.getUniformLocation(pr, 'cromaT'), uL: gl.getUniformLocation(pr, 'luzLum'), uD: gl.getUniformLocation(pr, 'desierto')};
  }
  const {c, gl, tx, lut, mx, uM, uT, uB, uC, uL, uD} = glPeli;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  gl.viewport(0, 0, w, h);
  const tabla = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) { tabla[i * 4] = lR[i]; tabla[i * 4 + 1] = lG[i]; tabla[i * 4 + 2] = lB[i]; tabla[i * 4 + 3] = lN[i]; }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lut);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, tabla);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mx);
  if (mascara) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mascara as TexImageSource);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.uniform1f(uM, mascara ? 1 : 0);
  gl.uniform1f(uT, aireMar);
  gl.uniform1fv(uB, brumaMar17(brumaMar));
  gl.uniform1f(uC, cromaT);
  gl.uniform1f(uL, luzLum);
  gl.uniform1f(uD, desierto);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (gl.getError() !== gl.NO_ERROR) { glPeli = false; return false; }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'copy'; ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.drawImage(c, 0, 0, w, h, 0, 0, w, h);
  ctx.restore();
  return true;
};

let muestraPeli: HTMLCanvasElement | null = null;
/** Tablas de la película (R, G, B y la neutra del agua y de las piezas 3D) medidas en `src` (w×h). */
export const lutsPelicula = (src: CanvasImageSource, w: number, h: number, p: PeliculaMapa) => {
  const MW = 160, MH = 90;
  muestraPeli ??= Object.assign(document.createElement('canvas'), {width: MW, height: MH});
  const mc = muestraPeli.getContext('2d', {willReadFrequently: true})!;
  mc.drawImage(src, 0, 0, w, h, 0, 0, MW, MH);
  const md = mc.getImageData(0, 0, MW, MH).data;
  // Hora dorada medida en la TIERRA y DESPUÉS de la curva (12-11, «quemado… amarillo ácido»). Con el golfo de Urabá en
  // medio cuadro la media del cuadro entero quedaba fría y las ganancias se iban al tope (+22 % de rojo, −20 % de azul):
  // las luces de la tierra salían a R/B 1,6 (AI Telly, planos aéreos de paisaje: 1,24–1,48, mediana 1,31). Medida solo en
  // la tierra pero ANTES de la curva, el hombro fílmico (que comprime más el rojo alto que el azul) y la bruma de después
  // dejaban la tierra en R/B 1,11–1,14 (prueba-cine-pelicula ≥ 1,25). Ahora se buscan las ganancias (bisección) que llevan
  // la tierra de la muestra, ya con la curva, a 1,3 + 0,12·k. Tierra = todo menos el agua (oscura, < 0,32, con azul ≥ rojo
  // y ≥ 0,9·verde: la definición del etalonaje y de naturalidad_foto.py; quitando también lo claro azulado la muestra salía
  // 0,13 más cálida que la imagen y las ganancias se quedaban cortas). Con menos de un 15 % de tierra, el cuadro entero como antes.
  let sr = 0, sb = 0;
  const tR: number[] = [], tG: number[] = [], tB: number[] = [], tA: number[] = [], md0: number[] = [];
  // Solo por debajo del 45 % del alto: arriba, en un plano inclinado, está el aire lejano (bruma), no el color de la tierra
  // (la misma franja que mide prueba-cine-pelicula; con la bruma clara en la muestra la tierra se quedaba en R/B 1,16).
  for (let i = 0; i < md.length; i += 4) {
    sr += md[i]; sb += md[i + 2];
    if ((i >> 2) >= MW * Math.round(MH * 0.45) && !(0.2126 * md[i] + 0.7152 * md[i + 1] + 0.0722 * md[i + 2] < 0.32 * 255 && md[i + 2] >= md[i] && md[i + 2] >= 0.9 * md[i + 1])) {
      tR.push(md[i] / 255); tG.push(md[i + 1] / 255); tB.push(md[i + 2] / 255); md0.push(md[i], md[i + 1], md[i + 2]);
      // Lo que la película protege como agua (azul ≥ rojo y oscuro: también las sombras hondas del dosel, que así quedan
      // frías, como con la luz del cielo) no se calienta: se cuenta igual que lo hará la película.
      tA.push(md[i + 2] >= md[i] && md[i] + md[i + 1] + md[i + 2] < 330 ? Math.min(0.85, (md[i + 2] - md[i] + 4) / 24) : 0);
    }
  }
  const tierra = tR.length >= 0.15 * 0.55 * (md.length / 4);
  // Escena de desierto (22-12): la parte de la tierra de la muestra que es arena desnuda (arenaDesnuda, color de entrada); o
  // la que midió el etalonaje de foto sobre la foto antes de su curva (desiertoEscena), si es mayor.
  const {fArena} = arenaDeMuestra(md, MW, MH);
  const desierto = Math.max(tierra ? desiertoDe(fArena) : 0, p.desiertoEscena ?? 0);
  let {gR, gB, k} = gananciasHoraDorada(sr, sb, p.calidez);
  // Sol rasante: sombras largas y más hondas (referente: contraste 0,45–0,70): +14 % de contraste alrededor de 0,3.
  const ct = (x: number) => Math.max(0, 0.3 + (x - 0.3) * (1 + 0.14 * k));
  if (tierra && k > 0) {
    const objetivo = 1.26 + 0.08 * k; // 1,3 + 0,12·k hasta el 13-11: más calor quitaba el verde (G/R de la selva)
    const rb = (q: number) => {
      const [a, c] = gananciasAzul(q);
      let r = 0, b = 0;
      for (let j = 0; j < tR.length; j++) {
        const rN = curvaFilmica(ct(tR[j])), bN = curvaFilmica(ct(tB[j]));
        const [rr, , bb] = tierraPelicula(curvaFilmica(ct(Math.min(1.3, tR[j] * a))) * (1 - tA[j]) + rN * tA[j], curvaFilmica(ct(tG[j])),
          curvaFilmica(ct(tB[j] * azulNivel(tB[j], c))) * (1 - tA[j]) + bN * tA[j], desierto * arenaDesnuda(md0[j * 3], md0[j * 3 + 1], md0[j * 3 + 2]));
        r += rr; b += bb;
      }
      return r / Math.max(1e-6, b);
    };
    let lo = 1, hi = 1.9;
    if (rb(lo) >= objetivo) hi = 1;
    else for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (rb(m) < objetivo) lo = m; else hi = m; }
    [gR, gB] = gananciasAzul(hi);
  }
  (globalThis as unknown as {eePelicula?: unknown}).eePelicula = {gR, gB, k, tierra, n: tR.length, fArena, desierto}; // diagnóstico
  const lN = new Uint8ClampedArray(256); // misma curva sin viraje: para el agua
  const lR = new Uint8ClampedArray(256), lG = new Uint8ClampedArray(256), lB = new Uint8ClampedArray(256);
  const curvaF = p.emiteLuz ? hombroNoche : curvaFilmica;
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    // Misma ganancia en todo el canal (12-11): un viraje partido por el nivel del canal (calor solo desde 0,25–0,55) dejaba
    // sin calor la vegetación, cuyo azul está en 0,1–0,2: la tierra se quedaba en R/B 1,03–1,10 (prueba-cine-pelicula ≥ 1,25;
    // en AI Telly la tierra en sombra sigue cálida, R/B 1,1–1,6). Lo ácido lo frena cromaTierra (src/overlay.ts) y las
    // ganancias medidas en la tierra, no un viraje partido.
    lR[i] = Math.round(255 * curvaF(ct(Math.min(1.3, x * gR))));
    lG[i] = Math.round(255 * curvaF(ct(x)));
    lN[i] = lG[i];
    lB[i] = Math.round(255 * curvaF(ct(x * azulNivel(x, gB))));
  }
  return {lR, lG, lB, lN, desierto};
};
let halo: HTMLCanvasElement | null = null;
/**
 * `mascara3d`: el lienzo del mapa (MapLibre) con las piezas 3D marcadas en el alfa (src/luz-piezas3d.ts); allí la película
 * aplica solo la curva neutra (sin viraje dorado): el acero sigue gris y su calor viene del sol 3D.
 */
export const peliculaMapa = (ctx: CanvasRenderingContext2D, w: number, h: number, p: PeliculaMapa, mascara3d?: CanvasImageSource) => {
  const g = globalThis as unknown as {eeDepurarMascara3d?: (c: CanvasImageSource) => void};
  if (mascara3d && g.eeDepurarMascara3d) g.eeDepurarMascara3d(mascara3d); // pruebas: scripts/prueba-dorada-piezas3d.mjs
  const {lR, lG, lB, lN, desierto} = lutsPelicula(ctx.canvas, w, h, p);
  const aireMar = p.aireMar ?? 0, brumaMar = brumaMar17(p.brumaMar);
  const cromaT = p.cromaTierra ?? 1, luzLum = p.luzLum ?? 0;
  if (!peliculaGPU(ctx, w, h, lR, lG, lB, lN, mascara3d, aireMar, brumaMar, cromaT, luzLum, desierto)) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let ma: Uint8ClampedArray | null = null;
    if (mascara3d) {
      const mc2 = Object.assign(document.createElement('canvas'), {width: w, height: h}).getContext('2d', {willReadFrequently: true})!;
      mc2.globalCompositeOperation = 'copy';
      mc2.drawImage(mascara3d, 0, 0, w, h);
      ma = mc2.getImageData(0, 0, w, h).data;
    }
    for (let i = 0; i < d.length; i += 4) {
      const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
      let r = lR[r0], g = lG[g0], b = lB[b0];
      if (ma && ma[i + 3] < 255 && ma[i + 3] >= 250) { r = lN[r0]; g = lN[g0]; b = lN[b0]; }
      // Agua (azul ≥ rojo, oscura): el mar no se vuelve barro; a la hora dorada sigue azul (revisión de la lámina 11-11).
      if (b0 >= r0 && r0 + g0 + b0 < 330) {
        const a = Math.min(0.85, (b0 - r0 + 4) / 24);
        r += (lN[r0] - r) * a; b += (lN[b0] - b) * a;
      }
      const p3 = ma && ma[i + 3] < 255 && ma[i + 3] >= 250 ? 1 : 0;
      if (luzLum > 0 && !p3) { // curva por luminancia (misma cuenta que FS): la luz de noche conserva su color
        const [rl, gl2, bl] = curvaLuminancia(r0 / 255, g0 / 255, b0 / 255, r / 255, g / 255, b / 255);
        r += (255 * rl - r) * luzLum; g += (255 * gl2 - g) * luzLum; b += (255 * bl - b) * luzLum;
      }
      if (!(ma && ma[i + 3] < 255 && ma[i + 3] >= 250) && cromaT > 0) {
        const [rt, gt, bt] = tierraPelicula(r / 255, g / 255, b / 255, desierto * arenaDesnuda(r0, g0, b0)).map((v) => v * 255);
        r += (rt - r) * cromaT; g += (gt - g) * cromaT; b += (bt - b) * cromaT;
      }
      // Agua vista desde la órbita en la subida del mapa (mismo cálculo que FS).
      if (aireMar > 0 && b0 >= r0 && r0 + g0 + b0 < 330 && !(ma && ma[i + 3] < 255 && ma[i + 3] >= 250)) {
        // Solo agua (azul ≥ 0,9·verde, como el agua del etalonaje de foto): las sombras de la selva no.
        const wa = Math.min(1, (b0 - r0 + 4) / 24) * Math.min(1, Math.max(0, (b0 - 0.9 * g0 + 2) / 6));
        const yf = Math.min(16, (Math.floor(i / 4 / w) / Math.max(1, h - 1)) * 16), k0 = Math.min(15, Math.floor(yf));
        const [rt, gt, bt] = aguaOrbita(r, g, b, aireMar, brumaMar[k0] + (brumaMar[k0 + 1] - brumaMar[k0]) * (yf - k0));
        r += (rt - r) * wa; g += (gt - g) * wa; b += (bt - b) * wa;
      }
      const e = ma ? pesoEmision(ma[i + 3]) : 0;
      if (e > 0) { // blancos fílmicos: la emisión llega al blanco (mismo cálculo que FS)
        const {rgb, w} = emisionFilmica(r0 / 255, g0 / 255, b0 / 255);
        r += (255 * rgb[0] - r) * e * w; g += (255 * rgb[1] - g) * e * w; b += (255 * rgb[2] - b) * e * w;
        d[i + 3] += (255 - d[i + 3]) * e;
      }
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (L > 200) { // luces muy altas: desaturar hacia el blanco cálido del hombro (AgX)
        const a = Math.min(0.5, (L - 200) / 110);
        r += (L - r) * a; g += (L - g) * a; b += (L - b) * a;
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    ctx.putImageData(img, 0, 0);
  }
  if (p.halation > 0) {
    // Halation a 1/6 de resolución: umbral 0,78, desenfoque y tinte rojo-ámbar.
    const hw = Math.max(2, Math.round(w / 6)), hh = Math.max(2, Math.round(h / 6));
    halo ??= document.createElement('canvas');
    if (halo.width !== hw || halo.height !== hh) { halo.width = hw; halo.height = hh; }
    const hc = halo.getContext('2d', {willReadFrequently: true})!;
    hc.filter = 'none';
    hc.clearRect(0, 0, hw, hh);
    hc.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, hw, hh);
    const hd = hc.getImageData(0, 0, hw, hh);
    const q = hd.data;
    let hay = 0;
    for (let i = 0; i < q.length; i += 4) {
      const L = (0.2126 * q[i] + 0.7152 * q[i + 1] + 0.0722 * q[i + 2]) / 255;
      const e = L > 0.78 ? Math.min(1, (L - 0.78) / 0.17) : 0;
      if (e > 0) hay++;
      q[i] = 255 * e; q[i + 1] = 92 * e; q[i + 2] = 38 * e; q[i + 3] = 255;
    }
    if (hay > 0) {
      hc.putImageData(hd, 0, 0);
      ctx.save();
      ctx.filter = `blur(${Math.max(1, Math.round(h * 0.009))}px)`;
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(1, p.halation);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(halo, 0, 0, hw, hh, 0, 0, w, h);
      ctx.restore();
    }
  }
};
