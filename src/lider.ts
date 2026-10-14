// Líderes al estilo CaspianReport, con las medidas sacadas de los fotogramas de referencia (f_0124, f_0126, f_0145,
// f_0161, f_0231–f_0237, f_0243–f_0245, f_0201, f_0116):
//
//  · FICHA: hexágono de vértice arriba, blanco marfil, de pie sobre el mapa. Dentro, el retrato en una sola tinta azul
//    marino (estarcido: sombras macizas, medios tonos en trama de líneas, contornos), cortado en recto por abajo, una
//    raya de base, el rótulo (cargo o apellido) en palo seco condensado extranegrita y macizo, sin cortes de
//    plantilla («US PRESIDENT» f_0143, «SADDAM» f_0158), y una estrella con dos alas.
//  · EMBLEMA: la misma ficha blanca con un pictograma azul marino y un rótulo pequeño, sin retrato («U.S. ARMY»
//    f_0049, «NAVY» f_0050, «DEFENSE BUDGET» f_0145).
//  · MEDALLÓN: retrato recortado y virado a marrón anaranjado, delante de un doble anillo naranja con marcas, sobre
//    negro con trama de puntos.
//
// El retrato se prepara una vez en el editor (cara y silueta con MediaPipe Tasks Vision, Apache-2.0; si no carga, con
// una plantilla de busto) y la cara de la ficha se guarda como imagen del elemento: el render no necesita modelos.

import {URL_SERVIDOR} from './puente';

// ── Medidas (en unidades del radio R del hexágono, y desde su centro, y hacia abajo) ─────────────────────────────

export const FICHA_LIDER = {
  tinta: '#0B2F48', // mediana de la tinta medida en f_0231 (píxeles oscuros): #092E47 / #0B2F48
  papel: '#FCFEF5', // blanco de la ficha medido: #FDFFF5 (con el etalonaje del vídeo)
  filo: 'rgba(18,26,30,0.92)', // filo oscuro de ~1 px a 960 px de ancho (≈0,008 R)
  grosorFilo: 0.008,
  // Radio del hexágono / lado del lienzo: 0,4525 = el de las fichas 3D (cilindro de radio 0,5 y cara de 1,105).
  radioLienzo: 0.4525,
  arte: {x0: -0.55, x1: 0.55, y0: -0.8, y1: 0.345}, // bloque del retrato (cabeza medida de −0,63 a −0,74 R)
  raya: {y0: 0.357, y1: 0.39}, // raya de base bajo el retrato, separada por un hilo blanco
  nombre: {base: 0.62, alto: 0.215, ancho: 1.18, ensanche: 1.05}, // altura de mayúscula 0,21–0,23 R
  estrella: {y: 0.745, r: 0.086},
  alas: {y0: 0.68, y1: 0.722, dentro: 0.117, fuera: 0.36, bisel: 0.054},
  cara: {y: -0.26, ancho: 0.4}, // centro y ancho de la caja de la cara (detector) dentro del bloque
  tope: 0.67, // la cabeza no sube por encima de −0,67 R (medido: −0,63 a −0,66 R)
  zoomMax: 1.3, // ampliación máxima para retratos muy cerrados (lo que falte abajo se completa con la última fila)
};

export const MEDALLON = {
  fondo: '#060604', punto: '#282320', puntoCentro: '#8B674D', paso: 15 / 540, radioPunto: 2 / 540,
  anillo: '#C0875A', // pico medido en el trazo fino: #A3744F (línea de ~2 px atenuada); etiqueta: #8C4D1B / #C0916C
  centro: [0.5, 309.2 / 540] as const, r1: 191.6 / 540, r2: 201.8 / 540, grosor: 1.9 / 540,
  marcas: 50, marcaDentro: [187 / 540, 190 / 540] as const, marcaFuera: [204 / 540, 208 / 540] as const,
  placa: {fondo: '#8C4D1B', borde: '#C0916C', texto: '#F7E0C4'},
  // Virado medido en el traje y la cara del retrato (f_0245, f_0201): sombras → luces.
  virado: ['#110B08', '#643F20', '#7A5D46', '#A47866', '#C7BDB9', '#E4E8EC'],
};

// ── Fuentes (OFL, en public/fuentes) ────────────────────────────────────────────────────────────────────────

/** Rótulo de las fichas de líder y de emblema: Oswald (OFL), maciza, sin cortes de plantilla. */
const letra = (px: number, peso = 700) => `${peso} ${px}px Oswald, "Arial Narrow", sans-serif`;

let fuentes: Promise<void> | null = null;
export const cargarFuentesLider = () => {
  if (fuentes || typeof FontFace === 'undefined') return fuentes ?? Promise.resolve();
  const base = new URL('fuentes/', document.baseURI).href;
  const caras = [new FontFace('Oswald', `url(${base}Oswald.ttf)`, {weight: '200 700'})];
  fuentes = Promise.all(caras.map(async (f) => {
    try {
      document.fonts.add(await f.load());
    } catch {
      /* sin la fuente: se usa la siguiente de la lista */
    }
  })).then(() => undefined);
  return fuentes;
};

// ── Análisis del retrato: dónde está la cara y qué es persona ───────────────────────────────────────────────────

export type Caja = {x: number; y: number; w: number; h: number};
export type Analisis = {
  cara: Caja;
  mascara: HTMLCanvasElement | null;
  /** Primera fila (px de la foto) con pelo o cabeza: para que la cabeza quepa en el hexágono. */
  tope: number;
  metodo: 'mediapipe' | 'plantilla';
};

/** Primera fila de la máscara con cabeza, dentro de la columna de la cara. */
const topeCabeza = (m: HTMLCanvasElement, cara: Caja) => {
  const x0 = Math.max(0, Math.round(cara.x));
  const w = Math.max(1, Math.min(m.width - x0, Math.round(cara.w)));
  const d = m.getContext('2d', {willReadFrequently: true})!.getImageData(x0, 0, w, m.height).data;
  for (let y = 0; y < m.height; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) n++;
    if (n > w * 0.05) return y;
  }
  return Math.max(0, cara.y - cara.h * 0.45);
};

const MP_VERSION = '1.0.1';
const MP_BASES = ['vendor/mediapipe/', `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/`];
const MODELOS = {
  cara: ['modelos/mediapipe/blaze_face_short_range.tflite',
    'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'],
  persona: ['modelos/mediapipe/selfie_segmenter.tflite',
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite'],
};

const existe = async (url: string) => {
  try {
    const r = await fetch(url, {method: 'HEAD'});
    // El servidor de desarrollo responde index.html a lo que no existe: eso no cuenta.
    return r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
};
const primero = async (urls: string[]) => {
  for (const u of urls) {
    const abs = new URL(u, document.baseURI).href;
    if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(abs) || abs.startsWith(location.origin)) {
      if (await existe(abs)) return abs;
    } else return abs;
  }
  return null;
};

/** mediapipe: false para no descargar nada (se usa la plantilla de busto). */
export const opcionesLider = {mediapipe: true};

type Detectores = {cara: any; persona: any};
let detectores: Promise<Detectores | null> | null = null;
/** MediaPipe Tasks Vision: primero la copia local (public/vendor/mediapipe), si no, la CDN con la versión fijada. */
const cargarDetectores = () => {
  detectores ??= (async () => {
    try {
      const base = await primero(MP_BASES.map((b) => `${b}vision_bundle.mjs`));
      if (!base) return null;
      const mp: any = await import(/* @vite-ignore */ base);
      const fileset = await mp.FilesetResolver.forVisionTasks(base.replace(/vision_bundle\.mjs$/, 'wasm'));
      const [mCara, mPersona] = await Promise.all([primero(MODELOS.cara), primero(MODELOS.persona)]);
      const cara = await mp.FaceDetector.createFromOptions(fileset, {
        baseOptions: {modelAssetPath: mCara, delegate: 'CPU'}, runningMode: 'IMAGE', minDetectionConfidence: 0.45});
      const persona = await mp.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {modelAssetPath: mPersona, delegate: 'CPU'}, runningMode: 'IMAGE',
        outputConfidenceMasks: true, outputCategoryMask: false});
      return {cara, persona};
    } catch (e) {
      console.warn('[lider] MediaPipe no disponible, uso la plantilla de busto', e);
      return null;
    }
  })();
  return detectores;
};

const lienzo = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const dim = (img: CanvasImageSource) => {
  const i = img as HTMLImageElement & HTMLCanvasElement;
  return {w: i.naturalWidth || i.width, h: i.naturalHeight || i.height};
};

/** Cara por color de piel (YCbCr) en la mitad superior: respaldo cuando no hay detector. */
const caraPorPiel = (img: CanvasImageSource): Caja => {
  const {w, h} = dim(img);
  const k = 160 / Math.max(w, h);
  const cw = Math.round(w * k);
  const ch = Math.round(h * k);
  const c = lienzo(cw, ch).getContext('2d', {willReadFrequently: true})!;
  c.drawImage(img, 0, 0, cw, ch);
  const d = c.getImageData(0, 0, cw, ch).data;
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  for (let y = 0; y < ch * 0.75; y++) for (let x = 0; x < cw; x++) {
    const i = (y * cw + x) * 4;
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    // Peso mayor en el centro: el retrato oficial pone la cara ahí.
    const centro = 1 - Math.abs(x / cw - 0.5) * 1.4;
    if (cr > 135 && cr < 173 && cb > 77 && cb < 127 && centro > 0) {
      n += centro;
      sx += x * centro;
      sy += y * centro;
      sxx += x * x * centro;
    }
  }
  if (n < cw * ch * 0.01) return {x: w * 0.35, y: h * 0.18, w: w * 0.3, h: w * 0.3};
  const mx = sx / n;
  const my = sy / n;
  const ancho = Math.min(cw * 0.6, Math.max(cw * 0.15, Math.sqrt(Math.max(1, sxx / n - mx * mx)) * 3.2));
  return {x: (mx - ancho / 2) / k, y: (my - ancho * 0.55) / k, w: ancho / k, h: ancho / k};
};

/** Silueta de busto (cabeza, cuello y hombros) a partir de la cara: respaldo sin segmentador. */
const bustoPlantilla = (img: CanvasImageSource, cara: Caja, holgura = 1) => {
  const {w, h} = dim(img);
  const m = lienzo(w, h);
  const c = m.getContext('2d')!;
  const cx = cara.x + cara.w / 2;
  const cy = cara.y + cara.h / 2;
  c.filter = `blur(${Math.max(1, cara.w * 0.03)}px)`;
  c.fillStyle = '#fff';
  c.beginPath();
  c.ellipse(cx, cy - cara.h * 0.12 * holgura, cara.w * 0.66 * holgura, cara.h * 0.86 * holgura, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(cx - cara.w * 0.34, cy, cara.w * 0.68, cara.h * 1.0);
  c.beginPath();
  const hombro = cy + cara.h * 1.05;
  const k = holgura;
  c.moveTo(cx - cara.w * 0.55 * k, hombro - cara.h * 0.12 * k);
  c.quadraticCurveTo(cx - cara.w * 1.55 * k, hombro - (k - 1) * cara.h, cx - cara.w * 1.75 * k, hombro + cara.h * (0.9 - (k - 1)));
  c.lineTo(cx - cara.w * 2.2 * k, h + 10);
  c.lineTo(cx + cara.w * 2.2 * k, h + 10);
  c.lineTo(cx + cara.w * 1.75 * k, hombro + cara.h * (0.9 - (k - 1)));
  c.quadraticCurveTo(cx + cara.w * 1.55 * k, hombro - (k - 1) * cara.h, cx + cara.w * 0.55 * k, hombro - cara.h * 0.12 * k);
  c.closePath();
  c.fill();
  return m;
};

/** Quita manchas sueltas de la máscara: solo lo conectado con la cara y dentro de un busto holgado. */
const limpiarMascara = (m: HTMLCanvasElement, img: CanvasImageSource, cara: Caja) => {
  const {w, h} = dim(img);
  const c = m.getContext('2d', {willReadFrequently: true})!;
  // Límite holgado solo a la altura de la cabeza (fuera de ella, nada); bajo la barbilla manda el segmentador.
  const lim = bustoPlantilla(img, cara, 1.25);
  const cl = lim.getContext('2d')!;
  cl.fillStyle = '#fff';
  cl.fillRect(0, cara.y + cara.h * 1.05, w, h);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(lim, 0, 0);
  const k = Math.min(1, 192 / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * k));
  const sh = Math.max(1, Math.round(h * k));
  const t = lienzo(sw, sh);
  const ct = t.getContext('2d', {willReadFrequently: true})!;
  ct.drawImage(m, 0, 0, sw, sh);
  const a = ct.getImageData(0, 0, sw, sh).data;
  const x0 = Math.min(sw - 1, Math.max(0, Math.round((cara.x + cara.w / 2) * k)));
  const y0 = Math.min(sh - 1, Math.max(0, Math.round((cara.y + cara.h / 2) * k)));
  if (a[(y0 * sw + x0) * 4 + 3] > 127) {
    let vis = new Uint8Array(sw * sh);
    const pila = [y0 * sw + x0];
    vis[pila[0]] = 1;
    while (pila.length) {
      const q = pila.pop()!;
      const x = q % sw;
      for (const v of [x > 0 ? q - 1 : -1, x < sw - 1 ? q + 1 : -1, q - sw, q + sw]) {
        if (v >= 0 && v < sw * sh && !vis[v] && a[v * 4 + 3] > 127) {
          vis[v] = 1;
          pila.push(v);
        }
      }
    }
    for (let it = 0; it < 2; it++) {
      const d = Uint8Array.from(vis);
      for (let q = 0; q < sw * sh; q++) if (vis[q]) for (const v of [q - 1, q + 1, q - sw, q + sw]) if (v >= 0 && v < sw * sh) d[v] = 1;
      vis = d;
    }
    const keep = ct.createImageData(sw, sh);
    for (let q = 0; q < sw * sh; q++) keep.data[q * 4 + 3] = vis[q] ? 255 : 0;
    ct.putImageData(keep, 0, 0);
    c.filter = `blur(${(1 / k).toFixed(1)}px)`;
    c.drawImage(t, 0, 0, w, h);
    c.filter = 'none';
  }
  c.globalCompositeOperation = 'source-over';
  return m;
};

/** Cara (la más grande) y máscara de persona. */
export const analizarRetrato = async (img: HTMLImageElement | HTMLCanvasElement): Promise<Analisis> => {
  const det = opcionesLider.mediapipe ? await cargarDetectores() : null;
  const {w, h} = dim(img);
  if (det) {
    try {
      const caras = det.cara.detect(img).detections as {boundingBox: {originX: number; originY: number; width: number; height: number}}[];
      const mayor = caras.map((d) => d.boundingBox).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const res = det.persona.segment(img);
      const mk = res.confidenceMasks[0];
      const datos = mk.getAsFloat32Array() as Float32Array;
      const m = lienzo(mk.width, mk.height);
      const c = m.getContext('2d')!;
      const id = c.createImageData(mk.width, mk.height);
      for (let i = 0; i < datos.length; i++) {
        const v = Math.round(Math.min(1, Math.max(0, (datos[i] - 0.25) / 0.5)) * 255);
        id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255;
        id.data[i * 4 + 3] = v;
      }
      c.putImageData(id, 0, 0);
      res.close?.();
      const cara = mayor ? {x: mayor.originX, y: mayor.originY, w: mayor.width, h: mayor.height} : caraPorPiel(img);
      // La máscara se devuelve al tamaño de la foto.
      const mascara = lienzo(w, h);
      mascara.getContext('2d')!.drawImage(m, 0, 0, w, h);
      limpiarMascara(mascara, img, cara);
      return {cara, mascara, tope: topeCabeza(mascara, cara), metodo: 'mediapipe'};
    } catch (e) {
      console.warn('[lider] fallo de MediaPipe con esta foto', e);
    }
  }
  const cara = caraPorPiel(img);
  const mascara = bustoPlantilla(img, cara);
  return {cara, mascara, tope: topeCabeza(mascara, cara), metodo: 'plantilla'};
};

/** Dibuja la imagen y, si no llega abajo, prolonga su última fila los pocos píxeles que falten. */
const dibujarExtendido = (c: CanvasRenderingContext2D, src: CanvasImageSource, x: number, y: number, w: number, h: number,
  _W: number, H: number) => {
  const {w: sw, h: sh} = dim(src);
  c.drawImage(src, x, y, w, h);
  const abajo = y + h;
  if (abajo < H) c.drawImage(src, 0, sh - 1, sw, 1, x, abajo - 1, w, H - abajo + 2);
};

// ── Filtros sobre mapas de grises (Float32Array) ───────────────────────────────────────────────────────────────

const cajaH = (src: Float32Array, dst: Float32Array, w: number, h: number, r: number) => {
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let s = src[o] * (r + 1);
    for (let x = 1; x <= r; x++) s += src[o + Math.min(w - 1, x)];
    for (let x = 0; x < w; x++) {
      dst[o + x] = s * k;
      s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
    }
  }
};
const cajaV = (src: Float32Array, dst: Float32Array, w: number, h: number, r: number) => {
  const k = 1 / (2 * r + 1);
  for (let x = 0; x < w; x++) {
    let s = src[x] * (r + 1);
    for (let y = 1; y <= r; y++) s += src[Math.min(h - 1, y) * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = s * k;
      s += src[Math.min(h - 1, y + r + 1) * w + x] - src[Math.max(0, y - r) * w + x];
    }
  }
};
/** Desenfoque gaussiano aproximado con tres pasadas de caja. */
const gauss = (src: Float32Array, w: number, h: number, sigma: number) => {
  const out = Float32Array.from(src);
  if (sigma < 0.3) return out;
  const tmp = new Float32Array(src.length);
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  for (let i = 0; i < n; i++) {
    const r = ((i < m ? wl : wl + 2) - 1) / 2;
    cajaH(out, tmp, w, h, r);
    cajaV(tmp, out, w, h, r);
  }
  return out;
};
const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// ── Retrato en tinta (estarcido) ──────────────────────────────────────────────────────────────────────────────

export type OpcionesEstarcido = {
  /** Radio del hexágono de la ficha en px (el bloque del retrato mide 1,1 R × 1,145 R). */
  R?: number;
  tinta?: string;
  /** Umbral de sombras macizas y de luces (0–1 sobre el gris normalizado). */
  oscuro?: number;
  claro?: number;
  /** Periodo de la trama de líneas (px) y ángulo (grados). */
  trama?: number;
  angulo?: number;
  /** Ampliación extra de la cara (1 = como la referencia). */
  zoom?: number;
};

/** El retrato del bloque de la ficha, en una tinta y fondo transparente. */
export const arteEstarcido = (img: HTMLImageElement | HTMLCanvasElement, an: Analisis, op: OpcionesEstarcido = {}) => {
  const R = op.R ?? 1024 * FICHA_LIDER.radioLienzo;
  const A = FICHA_LIDER.arte;
  const AW = Math.round((A.x1 - A.x0) * R);
  const AH = Math.round((A.y1 - A.y0) * R);
  const {w: iw, h: ih} = dim(img);
  // Encaje: la cara a 0,40 R de ancho con su centro a −0,26 R (la referencia). Los retratos oficiales suelen cortar
  // a la altura del pecho; si la foto no llega a la raya de base, se amplía hasta que la persona ocupe del tope de la
  // cabeza (−0,67 R) a la base (+0,345 R), con un máximo de 1,3×; si aún falta, se prolonga la última fila.
  const fcx = an.cara.x + an.cara.w / 2;
  const fcy = an.cara.y + an.cara.h / 2;
  const k0 = ((FICHA_LIDER.cara.ancho * R) / an.cara.w) * (op.zoom ?? 1);
  let k = k0;
  let c = FICHA_LIDER.cara.y * R;
  if (c + (ih - fcy) * k0 < A.y1 * R) {
    k = Math.min(FICHA_LIDER.zoomMax * k0, Math.max(k0, ((A.y1 + FICHA_LIDER.tope) * R) / Math.max(1, ih - an.tope)));
    c = A.y1 * R - (ih - fcy) * k;
    const arriba = c - (fcy - an.tope) * k;
    if (arriba < -FICHA_LIDER.tope * R) c += -FICHA_LIDER.tope * R - arriba;
  }
  const ox = AW / 2 - fcx * k;
  const oy = c - A.y0 * R - fcy * k;

  // Foto y máscara llevadas al bloque.
  const foto = lienzo(AW, AH);
  const cf = foto.getContext('2d', {willReadFrequently: true})!;
  cf.fillStyle = '#808080';
  cf.fillRect(0, 0, AW, AH);
  cf.imageSmoothingQuality = 'high';
  dibujarExtendido(cf, img, ox, oy, iw * k, ih * k, AW, AH);
  const masc = lienzo(AW, AH);
  const cm = masc.getContext('2d', {willReadFrequently: true})!;
  if (an.mascara) dibujarExtendido(cm, an.mascara, ox, oy, iw * k, ih * k, AW, AH);
  else cm.fillRect(ox, oy, iw * k, ih * k);
  const px = cf.getImageData(0, 0, AW, AH).data;
  const pm = cm.getImageData(0, 0, AW, AH).data;
  const n = AW * AH;
  const L = new Float32Array(n);
  let M = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
    M[i] = pm[i * 4 + 3] / 255;
  }
  M = gauss(M, AW, AH, R * 0.003);

  // Normalización por percentiles dentro de la persona: el mismo resultado con fotos claras u oscuras.
  const hist = new Float64Array(256);
  let tot = 0;
  for (let i = 0; i < n; i++) if (M[i] > 0.5) {
    hist[Math.min(255, Math.floor(L[i] * 255))]++;
    tot++;
  }
  const pct = (p: number) => {
    let s = 0;
    for (let b = 0; b < 256; b++) if ((s += hist[b]) >= p * tot) return b / 255;
    return 1;
  };
  const lo = pct(0.03);
  const hi = Math.max(lo + 0.1, pct(0.97));
  for (let i = 0; i < n; i++) L[i] = Math.min(1, Math.max(0, (L[i] - lo) / (hi - lo)));
  // Contraste local (los rasgos mandan sobre la iluminación general) y suavizado del grano de la foto.
  const base = gauss(L, AW, AH, R * 0.05);
  const fino = gauss(L, AW, AH, R * 0.0025);
  const Lc = new Float32Array(n);
  for (let i = 0; i < n; i++) Lc[i] = Math.min(1, Math.max(0, fino[i] + 0.85 * (fino[i] - base[i])));
  // Contornos: diferencia de gaussianas (línea en el lado oscuro de cada borde).
  const g1 = gauss(Lc, AW, AH, R * 0.004);
  const g2 = gauss(Lc, AW, AH, R * 0.0064);

  // Contorno de la silueta (pelo blanco o piel clara contra el papel): línea fina en el borde de la máscara.
  // Se parte de la máscara suavizada (el borde del segmentador tiembla en el pelo) para que la línea sea continua.
  const Ms = gauss(M, AW, AH, R * 0.008);
  const Mb = new Float32Array(n);
  for (let i = 0; i < n; i++) Mb[i] = Ms[i] > 0.4 ? 1 : 0;
  const borde = gauss(Mb, AW, AH, Math.max(0.8, R * 0.0026));

  const tOsc = op.oscuro ?? 0.24;
  const tClaro = op.claro ?? 0.56;
  const P = op.trama ?? Math.max(3, R * 0.014);
  // Las líneas de la trama se curvan con el modelado (fase según el gris suavizado): parecen grabado, no rejilla.
  const forma = gauss(Lc, AW, AH, R * 0.02);
  const ang = ((op.angulo ?? -32) * Math.PI) / 180;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  let tinta = new Float32Array(n);
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    const i = y * AW + x;
    const linea = borde[i] > 0.2 && borde[i] < 0.6; // contorno de la silueta: siempre entero
    if (M[i] < 0.02 && !linea) continue;
    const v = Lc[i];
    let t = 0;
    if (v < tOsc) t = 1;
    else if (v < tClaro) {
      const f = (tClaro - v) / (tClaro - tOsc); // 0 en las luces, 1 en las sombras
      const u = (x * ca + y * sa) / P + forma[i] * 2.2;
      const tri = Math.abs(u - Math.floor(u) - 0.5) * 2; // 0 en el centro de la línea
      t = tri < f * 0.8 ? 1 : 0;
    }
    if (g1[i] - g2[i] < -0.022) t = 1;
    tinta[i] = linea ? 1 : t * Math.min(1, M[i] * 1.6);
  }
  // Bordes nítidos pero sin dientes: suavizado y umbral con transición corta (aspecto de vector).
  tinta = gauss(tinta, AW, AH, Math.max(0.6, R * 0.002));

  const out = lienzo(AW, AH);
  const co = out.getContext('2d')!;
  const [r, g, b] = rgb(op.tinta ?? FICHA_LIDER.tinta);
  const capa = co.createImageData(AW, AH);
  for (let i = 0; i < n; i++) {
    capa.data[i * 4] = r;
    capa.data[i * 4 + 1] = g;
    capa.data[i * 4 + 2] = b;
    capa.data[i * 4 + 3] = Math.round(suave(0.36, 0.64, tinta[i]) * 255);
  }
  co.putImageData(capa, 0, 0);
  return out;
};

// ── La ficha (cara del hexágono) ─────────────────────────────────────────────────────────────────────────────

const hexagono = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2; // vértice arriba
    c[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  c.closePath();
};
const estrella = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 5;
    const rr = i % 2 ? r * 0.382 : r;
    c[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  c.closePath();
};

const PARTICULAS = new Set(['bin', 'al', 'el', 'de', 'del', 'la', 'van', 'von', 'da', 'di', 'du', 'ibn', 'bint', 'le']);
/** Rótulo de la ficha: el apellido en mayúsculas, con su partícula ("Mohammed bin Salman" → "BIN SALMAN"). */
export const rotuloDe = (nombre: string) => {
  const p = nombre.replace(/\(.*?\)/g, '').trim().split(/\s+/);
  if (p.length < 2) return nombre.toUpperCase();
  let i = p.length - 1;
  while (i > 1 && PARTICULAS.has(p[i - 1].toLowerCase())) i--;
  return p.slice(i).join(' ').toLocaleUpperCase('es');
};

/**
 * Cara completa de la ficha de líder: hexágono de vértice arriba en un lienzo de S×S px (transparente fuera).
 * `arte` es el bloque del retrato (arteEstarcido) hecho con el mismo R o cualquier otro: se escala.
 */
export const dibujarFichaLider = (arte: CanvasImageSource | null, rotulo: string,
  op: {S?: number; radio?: number; tinta?: string; papel?: string} = {}) => {
  const F = FICHA_LIDER;
  const S = op.S ?? 1024;
  const R = S * (op.radio ?? F.radioLienzo);
  const cx = S / 2;
  const cy = S / 2;
  const tinta = op.tinta ?? F.tinta;
  const cv = lienzo(S, S);
  const c = cv.getContext('2d')!;
  hexagono(c, cx, cy, R);
  c.fillStyle = op.papel ?? F.papel;
  c.fill();
  if (arte) {
    c.save();
    hexagono(c, cx, cy, R * 0.94);
    c.clip();
    c.drawImage(arte, cx + F.arte.x0 * R, cy + F.arte.y0 * R, (F.arte.x1 - F.arte.x0) * R, (F.arte.y1 - F.arte.y0) * R);
    c.restore();
  }
  c.fillStyle = tinta;
  // Raya de base (bajo un hilo blanco).
  c.fillRect(cx + F.arte.x0 * R, cy + F.raya.y0 * R, (F.arte.x1 - F.arte.x0) * R, (F.raya.y1 - F.raya.y0) * R);
  // Rótulo (cargo o apellido) en Oswald 700, ajustado al ancho.
  const texto = rotulo.toLocaleUpperCase('es');
  c.font = letra(100);
  const asc = c.measureText('H').actualBoundingBoxAscent || 70;
  let tam = (F.nombre.alto * R * 100) / asc;
  c.font = letra(tam);
  let ancho = c.measureText(texto).width;
  // La letra de la referencia es un poco más ancha que Oswald: se ensancha un 5 % (y se estrecha si no cabe).
  let sx = F.nombre.ensanche;
  const max = F.nombre.ancho * R;
  if (ancho * sx > max) {
    sx = Math.max(0.78, max / ancho);
    if (ancho * sx > max) {
      tam *= max / (ancho * sx);
      c.font = letra(tam);
      ancho = c.measureText(texto).width;
    }
  }
  c.save();
  c.translate(cx, cy + F.nombre.base * R);
  c.scale(sx, 1);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText(texto, 0, 0);
  // Un poco más de cuerpo: la letra de la referencia es más gruesa que Oswald 700.
  c.strokeStyle = tinta;
  c.lineWidth = R * 0.008;
  c.lineJoin = 'round';
  c.strokeText(texto, 0, 0);
  c.restore();
  // Estrella con alas.
  estrella(c, cx, cy + F.estrella.y * R, F.estrella.r * R);
  c.fill();
  const A = F.alas;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(cx + s * A.dentro * R, cy + A.y0 * R);
    c.lineTo(cx + s * A.fuera * R, cy + A.y0 * R);
    c.lineTo(cx + s * (A.fuera - A.bisel) * R, cy + A.y1 * R);
    c.lineTo(cx + s * A.dentro * R, cy + A.y1 * R);
    c.closePath();
    c.fill();
  }
  // Filo oscuro del cartón.
  hexagono(c, cx, cy, R - (F.grosorFilo * R) / 2);
  c.strokeStyle = F.filo;
  c.lineWidth = Math.max(1.5, F.grosorFilo * R);
  c.lineJoin = 'miter';
  c.stroke();
  return cv;
};

/**
 * Cara de una ficha de emblema: hexágono blanco de vértice arriba en un lienzo de S×S, una estrella arriba, el
 * pictograma (Path2D en una caja de 100×100, con su caja de tinta) en el centro y el rótulo pequeño abajo, todo en la
 * tinta azul marino de las fichas de líder (f_0049, f_0050). Medidas en unidades del radio R del hexágono.
 */
export const dibujarFichaEmblema = (pictograma: Path2D | null, caja: {x0: number; y0: number; x1: number; y1: number} | null,
  rotulo: string, op: {S?: number; radio?: number; tinta?: string; papel?: string} = {}) => {
  const F = FICHA_LIDER;
  const S = op.S ?? 512;
  const R = S * (op.radio ?? F.radioLienzo);
  const cx = S / 2;
  const cy = S / 2;
  const tinta = op.tinta ?? F.tinta;
  const cv = lienzo(S, S);
  const c = cv.getContext('2d')!;
  hexagono(c, cx, cy, R);
  c.fillStyle = op.papel ?? F.papel;
  c.fill();
  c.fillStyle = tinta;
  // Estrella pequeña arriba (U.S. ARMY lleva una sola; el resto, con alas cortas).
  estrella(c, cx, cy - 0.72 * R, 0.075 * R);
  c.fill();
  const texto = rotulo.trim().toLocaleUpperCase('es');
  // Pictograma grande, como en f_0050 (≈60 % del alto): cabe en x ±0,62 R e y −0,62…+0,44 R (más abajo sin rótulo).
  if (pictograma && caja) {
    const y0 = -0.62 * R;
    const y1 = (texto ? 0.44 : 0.62) * R;
    const w = caja.x1 - caja.x0;
    const h = caja.y1 - caja.y0;
    const k = Math.min((1.24 * R) / w, (y1 - y0) / h);
    c.save();
    c.translate(cx - ((caja.x0 + caja.x1) / 2) * k, cy + (y0 + y1) / 2 - ((caja.y0 + caja.y1) / 2) * k);
    c.scale(k, k);
    c.fill(pictograma);
    c.restore();
  }
  if (texto) {
    // Rótulo pequeño: palo seco condensado, espaciado, altura de mayúscula ≈0,09 R, ajustado al ancho del hexágono.
    c.font = letra(100, 600);
    const asc = c.measureText('H').actualBoundingBoxAscent || 70;
    let tam = (0.09 * R * 100) / asc;
    const espacio = 0.14;
    c.font = letra(tam, 600);
    const anchoDe = () => c.measureText(texto).width + texto.length * espacio * tam;
    const max = 1.2 * R;
    if (anchoDe() > max) {
      tam *= max / anchoDe();
      c.font = letra(tam, 600);
    }
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    let x = cx - anchoDe() / 2 + (espacio * tam) / 2;
    for (const ch of texto) {
      c.fillText(ch, x, cy + 0.64 * R);
      x += c.measureText(ch).width + espacio * tam;
    }
  }
  // Filo oscuro del cartón, como el de la ficha de líder.
  hexagono(c, cx, cy, R - (F.grosorFilo * R) / 2);
  c.strokeStyle = F.filo;
  c.lineWidth = Math.max(1.5, F.grosorFilo * R);
  c.lineJoin = 'miter';
  c.stroke();
  return cv;
};

/** Todo en uno: foto (data URL o URL) + nombre → data URL PNG de la cara de la ficha, lista para ElemPin.imagen. */
export const crearFichaLider = async (foto: string, nombre: string, op: OpcionesEstarcido & {S?: number; rotulo?: string} = {}) => {
  await cargarFuentesLider();
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = foto;
  await img.decode();
  const an = await analizarRetrato(img);
  const S = op.S ?? 1024;
  const arte = arteEstarcido(img, an, {...op, R: S * FICHA_LIDER.radioLienzo});
  return {dataUrl: dibujarFichaLider(arte, op.rotulo ?? rotuloDe(nombre), {S, tinta: op.tinta}).toDataURL('image/png'), metodo: an.metodo};
};

export type RetratoServidor = {
  ok: boolean; error?: string; dataUrl: string; nombre: string; licencia: string; autor: string | null; fuente: string;
  atribucion: string; libre: boolean; qid: string; cargo?: string; pais?: string;
};

/** Pide la foto al servidor local (servidor/retratos.mjs) y devuelve la cara de la ficha y el crédito de la foto. */
export const fichaLiderDesdeWikimedia = async (
  q: {nombre?: string; qid?: string; pais?: string; cargo?: 'jefe-estado' | 'jefe-gobierno'},
  op: OpcionesEstarcido & {S?: number; rotulo?: string} = {},
) => {
  const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
  const r = (await (await fetch(`${URL_SERVIDOR}/retrato?${p}`)).json()) as RetratoServidor;
  if (!r.ok) throw new Error(r.error ?? 'No se pudo obtener el retrato');
  const ficha = await crearFichaLider(r.dataUrl, r.nombre, op);
  return {...ficha, retrato: r};
};

// ── Medallón (retrato recortado, virado y con anillo naranja) ─────────────────────────────────────────────────

/** Retrato recortado (alfa = persona) y virado al marrón anaranjado de la referencia. */
export const retratoVirado = (img: HTMLImageElement | HTMLCanvasElement, an: Analisis, mezcla = 0.78) => {
  const {w, h} = dim(img);
  const cv = lienzo(w, h);
  const c = cv.getContext('2d', {willReadFrequently: true})!;
  c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, w, h);
  const m = an.mascara?.getContext('2d', {willReadFrequently: true})!.getImageData(0, 0, w, h).data;
  const paradas = MEDALLON.virado.map(rgb);
  const mapa = (v: number) => {
    const x = Math.min(0.9999, Math.max(0, v)) * (paradas.length - 1);
    const i = Math.floor(x);
    const f = x - i;
    return paradas[i].map((a, j) => a + (paradas[i + 1][j] - a) * f);
  };
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const l = (0.299 * d.data[p] + 0.587 * d.data[p + 1] + 0.114 * d.data[p + 2]) / 255;
    const t = mapa(l);
    for (let j = 0; j < 3; j++) d.data[p + j] = Math.round(d.data[p + j] * (1 - mezcla) + t[j] * mezcla);
    if (m) d.data[p + 3] = m[p + 3];
  }
  c.putImageData(d, 0, 0);
  return cv;
};

export type Medallon = {
  /** Retrato recortado y virado (retratoVirado) con la caja de la cara en sus píxeles. */
  retrato: CanvasImageSource;
  cara: Caja;
  rotulo?: string;
  cargo?: string;
  /** Progreso de la entrada (0–1) y segundos desde que empieza el plano (empuje lento de cámara). */
  t?: number;
  segundos?: number;
};

const fundidos = new WeakMap<object, HTMLCanvasElement>();
/** Copia del retrato con el último 22 % fundido a transparente (se calcula una vez). */
const fundidoAbajo = (src: CanvasImageSource) => {
  let f = fundidos.get(src as object);
  if (f) return f;
  const {w, h} = dim(src);
  f = lienzo(w, h);
  const c = f.getContext('2d')!;
  c.drawImage(src, 0, 0);
  const g = c.createLinearGradient(0, h * 0.78, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  fundidos.set(src as object, f);
  return f;
};

/** Composición a pantalla completa: fondo de puntos, doble anillo con marcas, retrato y placas. */
export const dibujarMedallon = (c: CanvasRenderingContext2D, W: number, H: number, m: Medallon) => {
  const D = MEDALLON;
  const t = m.t ?? 1;
  const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const empuje = 1 + 0.012 * (m.segundos ?? 0);
  const [ccx, ccy] = [D.centro[0] * W, D.centro[1] * H];
  c.save();
  c.fillStyle = D.fondo;
  c.fillRect(0, 0, W, H);
  // Trama de puntos: más clara y cálida cerca del centro del anillo.
  const paso = D.paso * H;
  const [a0, a1] = [rgb(D.punto), rgb(D.puntoCentro)];
  for (let y = paso / 2; y < H; y += paso) for (let x = paso / 2; x < W; x += paso) {
    const f = Math.max(0, 1 - Math.hypot(x - ccx, y - ccy) / (D.r2 * H * 1.15)) ** 1.5 * 0.55;
    c.fillStyle = `rgb(${a0.map((v, j) => Math.round(v + (a1[j] - v) * f)).join(',')})`;
    c.beginPath();
    c.arc(x, y, D.radioPunto * H, 0, Math.PI * 2);
    c.fill();
  }
  c.translate(ccx, ccy);
  c.scale(empuje, empuje);
  // Anillos que se trazan al entrar y marcas que giran muy despacio.
  c.strokeStyle = D.anillo;
  c.fillStyle = D.anillo;
  c.lineWidth = D.grosor * H;
  for (const [r, sentido] of [[D.r1, 1], [D.r2, -1]] as const) {
    c.beginPath();
    c.arc(0, 0, r * H, -Math.PI / 2, -Math.PI / 2 + sentido * Math.PI * 2 * e, sentido < 0);
    c.stroke();
  }
  const giro = (m.segundos ?? 0) * 0.02;
  for (let i = 0; i < D.marcas * e; i++) {
    const a = giro + (i / D.marcas) * Math.PI * 2;
    for (const [r0, r1] of [D.marcaDentro, D.marcaFuera]) {
      c.save();
      c.rotate(a);
      c.fillRect(r0 * H, -D.grosor * H * 0.7, (r1 - r0) * H, D.grosor * H * 1.4);
      c.restore();
    }
  }
  // Retrato: la cara (caja del detector) a 0,2 H de ancho, centrada a 0,40 H y entrando desde abajo; el cuerpo
  // llega hasta el borde inferior del cuadro, como en la referencia.
  const {w: rw, h: rh} = dim(m.retrato);
  const k = (0.2 * H) / m.cara.w;
  const fx = (m.cara.x + m.cara.w / 2) * k;
  const fy = (m.cara.y + m.cara.h / 2) * k;
  const x0 = -fx;
  const y0 = -fy - 0.17 * H + (1 - e) * 0.08 * H;
  c.globalAlpha = e;
  // Si la foto acaba antes que el cuadro (retrato oficial cortado al pecho), su borde inferior se funde con el fondo.
  const fondo = (H - ccy) / empuje;
  c.drawImage(y0 + rh * k < fondo ? fundidoAbajo(m.retrato) : m.retrato, x0, y0, rw * k, rh * k);
  c.globalAlpha = 1;
  c.restore();
  // Placas (como "WAR OBJECTIVES"): nombre y cargo.
  const placa = (texto: string, y: number, alto: number) => {
    c.font = `500 ${alto * 0.46}px Oswald, "Arial Narrow", sans-serif`;
    const ancho = c.measureText(texto).width + alto * 1.4;
    c.fillStyle = D.placa.fondo;
    c.strokeStyle = D.placa.borde;
    c.lineWidth = Math.max(1, H * 0.0019);
    c.fillRect(W / 2 - ancho / 2, y, ancho, alto);
    c.strokeRect(W / 2 - ancho / 2, y, ancho, alto);
    c.fillStyle = D.placa.texto;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(texto, W / 2, y + alto / 2 + alto * 0.03);
  };
  c.save();
  c.globalAlpha = suave(0.4, 1, t);
  if (m.rotulo) placa(m.rotulo.toLocaleUpperCase('es'), 0.635 * H, 0.078 * H);
  if (m.cargo) placa(m.cargo.toLocaleUpperCase('es'), 0.735 * H, 0.056 * H);
  c.restore();
};
