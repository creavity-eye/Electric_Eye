// Desenfoque de movimiento real (three-movimiento, 23-12; plan docs/plan/three-brutal.md, tarea 3).
//
// Antes (src/exportar.ts): 3 subfotogramas fijos promediados en un lienzo 2D de 8 bits con globalAlpha = 1/(k+1). En un
// barrido rápido eran 3 copias separadas (no una estela) y cada paso redondeaba a 8 bits (bandas). Ahora:
//   · obturador de 180° (medio fotograma, la convención del cine y del vídeo a 24–30 fps; medido en un barrido de una cámara
//     de la NASA en Kennedy: 0,514 = 185°, execution/medir_obturacion.py, referencias/movimiento/FUENTES.md);
//   · N subfotogramas por fotograma, el necesario para que dos muestras seguidas queden a ≤ PASO_MAX_PX en pantalla
//     (tope N_MAX, mínimo 1: un fotograma quieto cuesta lo de siempre). La velocidad en pantalla sale de PREDECIRLA en los
//     dos extremos del obturador (cámara del mapa, vista espacial, vehículos y rotores: registrarMovimiento), nunca del
//     fotograma anterior: las piezas del render en paralelo (servidor/tramos.mjs) dan lo mismo que el vídeo de un tirón;
//   · acumulación en coma flotante (Float32) y UNA sola conversión a 8 bits al final;
//   · con N > 1, desplazamiento subpíxel de Halton (2, 3) solo en las capas Three.js (src/camara-capa3d.ts, situarCamara):
//     celosía, cables y antenas sin dientes. Nunca en el mapa: la foto a fracción de píxel se ablanda (aprendizaje 23-11).
// Todo lo de este módulo es puro (sin DOM) para que scripts/prueba-movimiento.mjs lo pruebe en node.

/** Ángulo del obturador (grados): 180° = medio fotograma de exposición. */
export const OBTURADOR_GRADOS = 180;
/** Distancia máxima en pantalla (px de salida) entre dos subfotogramas seguidos: por debajo, la estela es continua. */
export const PASO_MAX_PX = 1.5;
/** Tope de subfotogramas por fotograma (coste). */
export const N_MAX = 16;

/** Segundos de exposición de un fotograma. */
export const exposicion = (fps: number, grados = OBTURADOR_GRADOS) => (grados / 360) / Math.max(1, fps);

/**
 * Subfotogramas necesarios para un desplazamiento en pantalla de `px` durante la exposición: con N muestras en el centro de
 * N tramos iguales (regla del punto medio, un obturador de caja), dos seguidas quedan a px / N.
 */
export const subfotogramas = (px: number, nMax = N_MAX, paso = PASO_MAX_PX) => {
  if (!Number.isFinite(px) || px <= paso) return 1;
  // Impar: la muestra central cae justo en t y es el fotograma que ya se dibujó para predecir (src/exportar.ts); así el
  // plan sale del estado del propio instante t y nunca del fotograma anterior. Con el tope par, el impar de debajo.
  const n = Math.max(1, Math.min(nMax, Math.ceil(px / paso - 1e-9)));
  const impar = n % 2 ? n : n + 1;
  return impar <= nMax ? impar : nMax % 2 ? nMax : nMax - 1;
};

/** Instantes de las N muestras de un fotograma centrado en t (regla del punto medio, dentro del plano [desde, hasta]). */
export const instantesObturador = (t: number, n: number, fps: number, desde = -Infinity, hasta = Infinity, grados = OBTURADOR_GRADOS) => {
  const e = exposicion(fps, grados);
  return Array.from({length: n}, (_, k) => Math.min(hasta, Math.max(desde, n === 1 ? t : t + ((k + 0.5) / n - 0.5) * e)));
};

/** Secuencia de Halton (radical inverso en base b) del índice i ≥ 1: [0, 1). */
export const halton = (i: number, b: number) => {
  let f = 1, r = 0;
  for (let k = i; k > 0; k = Math.floor(k / b)) {
    f /= b;
    r += f * (k % b);
  }
  return r;
};

/**
 * Desplazamiento subpíxel de la muestra k de n (px de salida, en [−0,5, 0,5)²): Halton (2, 3) centrado. Con n = 1, cero (el
 * fotograma sin desenfoque no se toca). La primera muestra no es (0, 0): todas cubren el píxel por igual.
 */
export const jitterMuestra = (k: number, n: number): [number, number] => (n <= 1 ? [0, 0] : [halton(k + 1, 2) - 0.5, halton(k + 1, 3) - 0.5]);
/**
 * Subpíxel de cada una de las n muestras (n impar) cuando la central (índice (n − 1)/2) ya se dibujó sin desplazar: la central
 * en (0, 0) y las demás con Halton 1…n − 1 centrado.
 */
export const jitterConCentro = (n: number): [number, number][] => {
  const c = (n - 1) / 2;
  let j = 0;
  return Array.from({length: n}, (_, k) => (k === c ? [0, 0] as [number, number] : jitterMuestra(j++, n)));
};

/**
 * Acumulador en coma flotante de n vistas RGBA de 8 bits. `sumar` suma una vista (sin redondear) y `resolver` divide y
 * redondea UNA vez (error ≤ 0,5 niveles frente a la media exacta, sea cual sea n; el lienzo 2D con globalAlpha redondeaba
 * en cada paso).
 */
export const acumulador = (largo: number) => {
  const suma = new Float32Array(largo);
  // Mínimo y máximo de la luz de cada píxel entre las vistas (para saber qué se mueve: ver `resolver`, relleno).
  const pxs = largo >> 2;
  const lMin = new Uint8Array(pxs).fill(255), lMax = new Uint8Array(pxs);
  let n = 0;
  return {
    sumar(px: ArrayLike<number>) {
      for (let i = 0; i < largo; i++) suma[i] += px[i];
      for (let j = 0, i = 0; j < pxs; j++, i += 4) {
        const l = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
        if (l < lMin[j]) lMin[j] = l;
        if (l > lMax[j]) lMax[j] = l;
      }
      n++;
    },
    get vistas() { return n; },
    reiniciar() {
      suma.fill(0);
      lMin.fill(255);
      lMax.fill(0);
      n = 0;
    },
    /**
     * Media redondeada a 8 bits (en `destino` si se da, p. ej. los datos de un ImageData). Con `paso` (px de pantalla entre
     * dos vistas seguidas) mayor que PASO_MAX_PX —el tope N_MAX no llegó a una estela continua: 101 px con 15 vistas son 15
     * copias a 6,7 px, una trama fina sobre la estela—, lo que se mueve (la luz del píxel cambia ≥ 4 niveles entre vistas)
     * rellena el hueco entre copias con una gaussiana de σ = paso/√12 (la desviación de la caja de un paso que representa
     * cada vista); lo quieto (la torre en el centro de un acercamiento) queda nítido, y lo que en la media conserva un borde
     * fuerte (un texto translúcido sobre un mapa que se mueve cambia de luz aunque él no se mueva; las fuentes del pie no
     * anotan su caja) o cae en `quietas` (cajas de texto en px) no se toca.
     */
    resolver(destino?: Uint8ClampedArray, ancho = 0, paso = 0, quietas: [number, number, number, number][] = []) {
      const out = destino ?? new Uint8ClampedArray(largo);
      const k = 1 / Math.max(1, n);
      if (!(paso > PASO_MAX_PX) || !(ancho > 0) || n < 2) {
        for (let i = 0; i < largo; i++) out[i] = Math.round(suma[i] * k);
        return out;
      }
      const media = new Float32Array(largo);
      for (let i = 0; i < largo; i++) media[i] = suma[i] * k;
      const alto = largo / 4 / ancho;
      const borrosa = desenfoqueGauss(media, ancho, alto, paso / Math.sqrt(12));
      const quieto = new Uint8Array(pxs);
      for (const [x0, y0, x1, y1] of quietas) {
        for (let y = Math.max(0, Math.floor(y0) - 2); y < Math.min(alto, Math.ceil(y1) + 2); y++)
          quieto.fill(1, y * ancho + Math.max(0, Math.floor(x0) - 2), y * ancho + Math.min(ancho, Math.ceil(x1) + 2));
      }
      // Lo nítido en la media es lo que no se mueve (o se mueve menos que un paso): un texto o una línea fija sobre un fondo
      // que se mueve conserva un borde de ≥ 20 niveles por píxel (un texto claro al 75 % sobre tierra clara), mientras que
      // cada copia de un borde que se mueve pesa 1/N (la orilla, ~150 niveles, da 10 con 15 vistas).
      // Se protege con 2 px de margen (el halo del texto).
      for (let y = 1; y < alto - 1; y++) {
        for (let x = 1; x < ancho - 1; x++) {
          const j = y * ancho + x, i = j * 4;
          const l = (q: number) => media[q] * 0.3 + media[q + 1] * 0.59 + media[q + 2] * 0.11;
          const g = Math.max(Math.abs(l(i + 4) - l(i - 4)), Math.abs(l(i + ancho * 4) - l(i - ancho * 4))) / 2;
          if (g >= 20) for (let dy = -2; dy <= 2; dy++) quieto.fill(1, j + dy * ancho - 2, j + dy * ancho + 3);
        }
      }
      for (let j = 0, i = 0; j < pxs; j++, i += 4) {
        const r = quieto[j] ? 0 : lMax[j] - lMin[j];
        const m = r <= 4 ? 0 : r >= 16 ? 1 : ((r - 4) / 12) ** 2 * (3 - 2 * ((r - 4) / 12));
        for (let c = 0; c < 4; c++) out[i + c] = Math.round(media[i + c] + m * (borrosa[i + c] - media[i + c]));
      }
      return out;
    },
  };
};

/** Gaussiana separable (σ en px) de una imagen RGBA en coma flotante; borde repetido. */
export const desenfoqueGauss = (img: Float32Array, ancho: number, alto: number, sigma: number) => {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const w = Array.from({length: 2 * r + 1}, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sw = w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) w[i] /= sw;
  const tmp = new Float32Array(img.length), out = new Float32Array(img.length);
  for (let y = 0; y < alto; y++) {
    const f = y * ancho;
    for (let x = 0; x < ancho; x++) {
      let a0 = 0, a1 = 0, a2 = 0, a3 = 0;
      for (let t = -r; t <= r; t++) {
        const xx = x + t < 0 ? 0 : x + t >= ancho ? ancho - 1 : x + t;
        const q = (f + xx) * 4, ww = w[t + r];
        a0 += img[q] * ww; a1 += img[q + 1] * ww; a2 += img[q + 2] * ww; a3 += img[q + 3] * ww;
      }
      const o = (f + x) * 4;
      tmp[o] = a0; tmp[o + 1] = a1; tmp[o + 2] = a2; tmp[o + 3] = a3;
    }
  }
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let a0 = 0, a1 = 0, a2 = 0, a3 = 0;
      for (let t = -r; t <= r; t++) {
        const yy = y + t < 0 ? 0 : y + t >= alto ? alto - 1 : y + t;
        const q = (yy * ancho + x) * 4, ww = w[t + r];
        a0 += tmp[q] * ww; a1 += tmp[q + 1] * ww; a2 += tmp[q + 2] * ww; a3 += tmp[q + 3] * ww;
      }
      const o = (y * ancho + x) * 4;
      out[o] = a0; out[o + 1] = a1; out[o + 2] = a2; out[o + 3] = a3;
    }
  }
  return out;
};

/**
 * Lo que el lienzo 2D hacía antes (src/exportar.ts hasta el 23-12): drawImage con globalAlpha = 1/(k+1) sobre lo ya
 * acumulado, redondeando a 8 bits en cada paso (alfa del lienzo cuantizado a 1/255 como en Skia). Solo para medir el error
 * (scripts/prueba-movimiento.mjs, malo conocido).
 */
export const acumulacionAntigua = (vistas: ArrayLike<number>[]) => {
  const largo = vistas[0].length;
  const out = new Float64Array(largo);
  vistas.forEach((v, k) => {
    const a = Math.round(255 / (k + 1)) / 255;
    for (let i = 0; i < largo; i++) out[i] = Math.round(v[i] * a + out[i] * (1 - a));
  });
  return out;
};

// ── Predicción del movimiento en pantalla ─────────────────────────────────────────────────────────────────────────────
/**
 * Contexto de la predicción: los dos extremos del obturador y, si hay mapa, su proyección (mercator → recorte, la
 * `mainMatrix` de MapLibre que reciben las capas a medida) en cada extremo. `ancho`/`alto`: px de salida del vídeo.
 */
export type ContextoMovimiento = {t: number; t0: number; t1: number; ancho: number; alto: number;
  M0: ArrayLike<number> | null; M1: ArrayLike<number> | null};
/** Una fuente de movimiento devuelve el mayor desplazamiento en pantalla (px de salida) entre t0 y t1, o 0. */
export type FuenteMovimiento = (c: ContextoMovimiento) => number;

const fuentes = new Map<object, {nombre: string; fn: FuenteMovimiento; t: number}>();
/**
 * Registra (o quita, con fn null) la predicción de movimiento de una capa para el fotograma t (la capa la vuelve a
 * registrar en cada dibujo: una que deja de dibujarse deja de contar, como los sujetos de src/reel.ts).
 */
export const registrarMovimiento = (clave: object, nombre: string, fn: FuenteMovimiento | null, t: number) => {
  if (!fn) fuentes.delete(clave);
  else fuentes.set(clave, {nombre, fn, t});
};
/** Fuentes registradas en el segundo t (±0,6 s: las del fotograma central o de una vista del obturador anterior). */
export const fuentesMovimiento = (t: number) => [...fuentes.values()].filter((f) => Math.abs(f.t - t) < 0.6);

/** Proyecta un punto mercator (x, y, z) con una matriz de columnas (16) a px de salida; null si queda detrás de la cámara. */
export const proyectarMercator = (M: ArrayLike<number>, x: number, y: number, z: number, ancho: number, alto: number): [number, number] | null => {
  const cx = M[0] * x + M[4] * y + M[8] * z + M[12];
  const cy = M[1] * x + M[5] * y + M[9] * z + M[13];
  const cw = M[3] * x + M[7] * y + M[11] * z + M[15];
  if (!(cw > 1e-12)) return null;
  return [((cx / cw + 1) / 2) * ancho, ((1 - cy / cw) / 2) * alto];
};

/**
 * Mayor desplazamiento en pantalla de una lista de pares (posición en t0, posición en t1), contando solo los que caen
 * dentro del cuadro (con un margen del 10 %) en alguno de los dos extremos.
 */
export const mayorDesplazamiento = (pares: [[number, number] | null, [number, number] | null][], ancho: number, alto: number) => {
  let d = 0;
  const dentro = (p: [number, number]) => p[0] > -0.1 * ancho && p[0] < 1.1 * ancho && p[1] > -0.1 * alto && p[1] < 1.1 * alto;
  for (const [a, b] of pares) {
    if (!a || !b || !(dentro(a) || dentro(b))) continue;
    const m = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (Number.isFinite(m)) d = Math.max(d, m);
  }
  return d;
};

/**
 * Plan del fotograma: desplazamiento previsto (el mayor de todas las fuentes) y subfotogramas. `extra`: desplazamientos ya
 * medidos fuera del registro (la cámara del mapa, la vista espacial).
 */
export const planObturador = (c: ContextoMovimiento, extra: {nombre: string; px: number}[] = [], nMax = N_MAX) => {
  const partes = [...extra];
  for (const f of fuentesMovimiento(c.t)) {
    let px = 0;
    try { px = f.fn(c); } catch { px = 0; }
    partes.push({nombre: f.nombre, px: Number.isFinite(px) ? px : 0});
  }
  const px = partes.reduce((m, p) => Math.max(m, p.px), 0);
  return {px, n: subfotogramas(px, nMax), partes};
};

/** Desplazamiento NDC del subpíxel en curso para las capas Three.js (src/camara-capa3d.ts lo suma a la proyección). */
export const JITTER_3D = {x: 0, y: 0};

/** Con desenfoque de movimiento en el render (src/exportar.ts lo enciende mientras graba): rotores a su velocidad real. */
export const OBTURADOR_ACTIVO = {si: false};
/**
 * Velocidad de punta de pala de un rotor real (m/s): UH-60A, 258 rpm con R = 8,18 m → 221 m/s (Leishman, «Principles of
 * Helicopter Aerodynamics», 2.ª ed., 2006, datos del UH-60A; los rotores principales y de cola de helicóptero y las hélices
 * van a 200–230 m/s por el límite de compresibilidad de la punta). Incertidumbre: ±10 % según la aeronave.
 */
export const PUNTA_PALA_MS = 220;
/**
 * Velocidad de giro (rad/s) de un rotor marcado con userData.rotor = {vel, R}. Sin obturador, la de siempre (lenta a
 * propósito: a 30 fps sin estela un rotor real parece quieto o al revés). Con obturador, la real (PUNTA_PALA_MS / R): la
 * estela de la exposición de 180° es la del vídeo real (scripts/prueba-movimiento.mjs, referencias/movimiento/FUENTES.md).
 */
export const velocidadRotor = (r: {vel: number; R?: number}) =>
  OBTURADOR_ACTIVO.si && r.R && r.R > 0 ? Math.sign(r.vel || 1) * (PUNTA_PALA_MS / r.R) : r.vel;
