import {AIRE_MAR_ORBITA, MAR_TOPE_ORBITA, TINTE_AIRE_ORBITA} from './orbita-acople.ts';
// Composición del mapa en la GPU, en un solo contexto WebGL2 (12-11, render rápido).
// Antes, componerMapa (src/overlay.ts) encadenaba sobre el lienzo 2D del cuadro: profundidad de campo con `ctx.filter =
// blur()` en 1–3 capas, bruma y perspectiva aérea con degradados, niveles leyendo y reescribiendo los píxeles del cuadro
// entero, etalonajes y película en la GPU pero subiendo y bajando el cuadro entero cada uno, halation con otro
// lectura de píxeles y otro blur() a pantalla completa, y la lente. Perfil a 1920×1080 en SwiftShader: profundidad ~1400 ms,
// película ~900 ms, etalonaje 200–300 ms por fotograma.
// Ahora el cuadro sube UNA vez a una textura, todas las etapas corren en sombreadores sobre texturas RGBA8 (8 bits entre
// etapas, como el lienzo 2D, para que la imagen sea la misma) y baja UNA vez. Lo único que sale a la CPU son las
// muestras pequeñas que miden el cuadro (192×108, 160×90, 320×180), las mismas de antes y en el mismo punto del proceso.
// Misma cuenta que la ruta clásica (?renderClasico=1), comprobada píxel a píxel por scripts/prueba-render-rapido.mjs.

import {brumaMar17, G_EMISION, GLSL_ARENA} from './lente-mapa';

export type Paradas = [number, number][];
export type PlanComposicion = {
  /** Profundidad de campo: niveles desenfocados de la copia nítida, cada uno con su máscara por alto (paradas en 0–1). */
  dof?: {niveles: {sigma: number; paradas: Paradas}[]; /** Ruta simple: fuera del cuadro es transparente (si no, se repite el borde). */ bordeTransparente: boolean};
  /** Bruma de ciudad: degradado normal en [0, alto) px. */
  bruma?: {color: [number, number, number]; alto: number; paradas: Paradas};
  /** Perspectiva aérea: degradado en pantalla (screen) sobre todo el alto. */
  perspectiva?: {color: [number, number, number]; paradas: Paradas};
  /** La perspectiva va después de la película (estilos de foto; src/perspectiva-aerea.ts, perspectivaTrasPelicula). */
  perspectivaTras?: boolean;
  /** Niveles de cámara (Satélite, Tierra): tabla medida en el cuadro hasta aquí. */
  niveles?: (src: CanvasImageSource, w: number, h: number) => Uint8ClampedArray | null;
  hiper?: {lut: Uint8Array; aire: number; fotograma: number; amp: number};
  foto?: (src: CanvasImageSource, w: number, h: number) => {curva: Float32Array; fR: number; fB: number; luz: number[]; aguaAire: number; desierto?: number};
  sepia?: number;
  pelicula?: {aireMar?: number; brumaMar?: number[]; cromaTierra?: number; luzLum?: number; luts: (src: CanvasImageSource, w: number, h: number) => {lR: Uint8ClampedArray; lG: Uint8ClampedArray; lB: Uint8ClampedArray; lN: Uint8ClampedArray; desierto?: number};
    mascara?: CanvasImageSource; halation: number};
  lente?: {vineta: number; grano: number; fotograma: number; tesela: HTMLCanvasElement};
  /** Perfil: mide cada paso (espera a la GPU con una lectura de 1 px). */
  medir?: <T>(clave: string, f: () => T) => T;
};

const E = {dof: 1, bruma: 2, persp: 4, niveles: 8, hiper: 16, foto: 32, sepia: 64, peli: 128, halo: 256, vineta: 512, grano: 1024};
const MAXP = 32;
/** Alfa de un color CSS tal como lo guarda el lienzo 2D: 8 bits. */
const a8 = (a: number) => Math.round(Math.min(1, Math.max(0, a)) * 255) / 255;

const VS = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const PIXEL = `
uniform ivec2 tam;
uniform bool voltear;
ivec2 pixel() { ivec2 q = ivec2(gl_FragCoord.xy); return voltear ? ivec2(q.x, tam.y - 1 - q.y) : q; }
`;

// Desenfoque gaussiano separable (núcleo de radio ⌈3σ⌉, como el blur() del lienzo). Trabaja en alfa premultiplicado.
// `transp`: fuera de la imagen cuenta como transparente (el blur() del lienzo sobre una capa de su tamaño); si no, se
// repite el borde (la copia nítida ampliada de la lente del atlas). `premul`: la entrada viene sin premultiplicar.
// `paso` > 1: primero reduce la entrada promediando bloques paso×paso (σ grandes a menor resolución, como Skia en la GPU).
const FS_BLUR = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D img; uniform ivec2 tamIn; uniform ivec2 dir; uniform float sigma; uniform int radio;
uniform bool transp; uniform bool premul; uniform int paso;
${PIXEL}
out vec4 o;
vec4 leer(ivec2 q) {
  if (paso > 1) {
    vec4 s = vec4(0.0);
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      if (i >= paso || j >= paso) continue;
      ivec2 r = q * paso + ivec2(i, j);
      if (transp && (r.x < 0 || r.y < 0 || r.x >= tamIn.x || r.y >= tamIn.y)) continue;
      vec4 t = texelFetch(img, clamp(r, ivec2(0), tamIn - 1), 0);
      s += premul ? vec4(t.rgb * t.a, t.a) : t;
    }
    return s / float(paso * paso);
  }
  if (transp && (q.x < 0 || q.y < 0 || q.x >= tamIn.x || q.y >= tamIn.y)) return vec4(0.0);
  vec4 t = texelFetch(img, clamp(q, ivec2(0), tamIn - 1), 0);
  return premul ? vec4(t.rgb * t.a, t.a) : t;
}
void main() {
  ivec2 p = pixel();
  vec4 s = vec4(0.0); float n = 0.0;
  for (int k = -64; k <= 64; k++) {
    if (k < -radio || k > radio) continue;
    float w = exp(-float(k * k) / (2.0 * sigma * sigma));
    ivec2 q = p + dir * k;
    if (paso > 1 && transp) {
      ivec2 lim = (tamIn + paso - 1) / paso;
      if (q.x < 0 || q.y < 0 || q.x >= lim.x || q.y >= lim.y) { n += w; continue; }
      q = clamp(q, ivec2(0), lim - 1);
    } else if (paso > 1) {
      q = clamp(q, ivec2(0), (tamIn + paso - 1) / paso - 1);
    }
    s += w * leer(q); n += w;
  }
  o = s / n;
}`;

// Reducción del halation: el cuadro (tras la película) a 1/6 con bilineal, umbral 0,78 y tinte rojo-ámbar.
const FS_HALO = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D img;
${PIXEL}
out vec4 o;
void main() {
  ivec2 p = pixel();
  vec3 c = floor(texture(img, (vec2(p) + 0.5) / vec2(tam)).rgb * 255.0 + 0.5);
  float L = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255.0;
  float e = L > 0.78 ? min(1.0, (L - 0.78) / 0.17) : 0.0;
  o = vec4(floor(vec3(255.0, 92.0, 38.0) * e + 0.5) / 255.0, 1.0);
}`;

// Todas las etapas por píxel, en el orden de componerMapa. Cada pase corre un tramo seguido de etapas (máscara `etapas`);
// entre etapas se redondea a 8 bits como hacía el lienzo 2D.
const FS_UBER = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D img, bl0, bl1, bl2, lutNiv, lutHip, curvaFoto, lutPeli, mascara, halo, grano, paradas;
uniform int parN[5]; // filas de «paradas»: 0–2 niveles de la profundidad de campo, 3 bruma, 4 perspectiva
uniform int etapas;
${PIXEL}
uniform int nNiv;
uniform vec3 brumaCol; uniform float brumaAlto;
uniform vec3 perspCol;
uniform int perspTras;
uniform float aire; uniform int fot; uniform float amp;
uniform vec2 fRB; uniform vec3 luzF; uniform float aguaAire; uniform float desiertoF; uniform float aireMar; uniform float cromaT; uniform float desierto; uniform float luzLum; uniform float brumaMar[17];
float brumaFila(float y) { float x = clamp(y, 0., 1.) * 16.; int i = int(min(15., floor(x))); return mix(brumaMar[i], brumaMar[i + 1], x - float(i)); }
uniform float sepia1, sepia2;
uniform float hayMascara;
uniform float halation;
uniform float vineta, radio0, radio1;
uniform float granoA; uniform int granoK; uniform ivec2 granoO;
// exacto: 8 bits entre etapas y tablas por escalones, como el lienzo 2D (la prueba de imagen idéntica). Si no (vídeo
// final): todo en coma flotante, tablas interpoladas y tramado (dither) triangular de ±1 nivel al bajar a 8 bits, sin
// bandas en cielos, mar y degradados. final: este pase escribe el lienzo de salida.
uniform bool exacto; uniform bool final_;
out vec4 o;
vec3 q8(vec3 c) { return exacto ? floor(clamp(c, 0.0, 1.0) * 255.0 + 0.5) / 255.0 : clamp(c, 0.0, 1.0); }
vec3 a255(vec3 c) { return exacto ? floor(c * 255.0 + 0.5) : c * 255.0; }
${GLSL_ARENA}
// Tabla de 256 (canal ch de una textura RGBA 256×1) leída con el valor v en 0–1: escalón exacto o interpolada.
float tabla(sampler2D t, float v, int ch) {
  if (exacto) return texelFetch(t, ivec2(int(clamp(v, 0.0, 1.0) * 255.0 + 0.5), 0), 0)[ch];
  float x = clamp(v, 0.0, 1.0) * 255.0; int i = int(floor(x)); int j = min(255, i + 1);
  return mix(texelFetch(t, ivec2(i, 0), 0)[ch], texelFetch(t, ivec2(j, 0), 0)[ch], x - float(i));
}
float grad(float t, int fila) {
  // Degradado lineal por paradas (como el del lienzo: antes de la primera y tras la última, su valor).
  int n = parN[fila];
  vec2 q0 = texelFetch(paradas, ivec2(0, fila), 0).rg;
  if (t <= q0.x) return q0.y;
  for (int i = 1; i < ${MAXP}; i++) {
    if (i >= n) break;
    vec2 q1 = texelFetch(paradas, ivec2(i, fila), 0).rg;
    if (t <= q1.x) return q1.x - q0.x < 1e-6 ? q1.y : q0.y + (q1.y - q0.y) * (t - q0.x) / (q1.x - q0.x);
    q0 = q1;
  }
  return q0.y;
}
uint hashU(int x, int y, int f) {
  uint n = uint(x) * 374761393u + uint(y) * 668265263u + uint(f) * 1103515245u;
  n = (n ^ (n >> 13u)) * 1274126177u;
  return n ^ (n >> 16u);
}
float ruido(int x, int y, int f) { return float(hashU(x, y, f) & 65535u) / 32767.5 - 1.0; }
vec3 px255(ivec2 q) { return a255(texelFetch(img, q, 0).rgb); }
float Lp(float x, int c) { return tabla(lutPeli, x, c); }
float hombroE(float x) { float y = x < .06 ? .018 + pow(x / .06, 1.6) * (.06 - .018) : x; return y > .7 ? .7 + .3 * (1. - exp(-(y - .7) / .3)) : y; }
float sl(float b, float s) {
  if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}
void main() {
  ivec2 p = pixel();
  vec4 t0 = texelFetch(img, p, 0);
  vec3 c = t0.rgb; float alfa = t0.a;
  vec2 uv = (vec2(p) + 0.5) / vec2(tam);
  float y = float(p.y) + 0.5;
  if ((etapas & ${E.dof}) != 0) {
    for (int i = 0; i < 3; i++) {
      if (i >= nNiv) break;
      float m = grad(y / float(tam.y), i);
      vec4 b = i == 0 ? texture(bl0, uv) : i == 1 ? texture(bl1, uv) : texture(bl2, uv);
      b = exacto ? floor(b * m * 255.0 + 0.5) / 255.0 : b * m; // la capa enmascarada (en exacto, 8 bits premultiplicados)
      vec3 dp = c * alfa;
      float a2 = b.a + alfa * (1.0 - b.a);
      vec3 op = b.rgb + dp * (1.0 - b.a);
      c = a2 > 0.0 ? q8(op / a2) : vec3(0.0); alfa = a2;
    }
  }
  if ((etapas & ${E.bruma}) != 0 && y < brumaAlto) {
    float a = grad(y / brumaAlto, 3);
    c = q8(c + (brumaCol - c) * a);
  }
  if ((etapas & ${E.persp}) != 0 && perspTras == 0) {
    float a = grad(y / float(tam.y), 4);
    c = q8(c + a * perspCol * (1.0 - c));
  }
  if ((etapas & ${E.niveles}) != 0) {
    c = vec3(tabla(lutNiv, c.r, 0), tabla(lutNiv, c.g, 0), tabla(lutNiv, c.b, 0));
  }
  if ((etapas & ${E.hiper}) != 0) {
    // Etalonaje hiperreal (misma cuenta que FRAG_ETAL de src/overlay.ts).
    vec3 k = a255(c);
    vec2 pxf = vec2(p);
    float lej = aire > 0.0 ? aire * pow(max(0.0, 1.0 - pxf.y / (float(tam.y) * 0.42)), 1.8) : 0.0;
    float mezcla = 0.24 * lej;
    if (mezcla > 0.0) {
      float l = dot(k, vec3(0.2126, 0.7152, 0.0722));
      k += (vec3(l) - k) * (0.25 * lej);
      k += (vec3(214.0, 225.0, 234.0) - k) * mezcla;
    }
    float mx = max(k.r, max(k.g, k.b)); float mn = min(k.r, min(k.g, k.b));
    float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
    float l0 = dot(k, vec3(0.2126, 0.7152, 0.0722));
    k = clamp(vec3(l0) + (k - vec3(l0)) * (1.08 - 0.5 * sat), 0.0, 255.0);
    vec2 ctr = vec2(float(tam.x) * 0.5, float(tam.y) * 0.47);
    float d = length((pxf - ctr) / (vec2(tam) * 0.5)) * 0.7071;
    float qv = clamp((d - 0.3) / 0.8, 0.0, 1.0);
    float v = 1.0 - 0.26 * qv * qv * qv * (qv * (qv * 6.0 - 15.0) + 10.0);
    if (exacto) {
      vec3 fi = floor(k);
      k = vec3(texelFetch(lutHip, ivec2(int(fi.r), 0), 0).r, texelFetch(lutHip, ivec2(int(fi.g), 0), 0).g,
        texelFetch(lutHip, ivec2(int(fi.b), 0), 0).b) * 255.0 * v;
    } else {
      k = vec3(tabla(lutHip, k.r / 255.0, 0), tabla(lutHip, k.g / 255.0, 1), tabla(lutHip, k.b / 255.0, 2)) * 255.0 * v;
    }
    float l = dot(k, vec3(0.2126, 0.7152, 0.0722)) / 255.0;
    k += ruido(p.x, p.y, fot) * amp * (0.45 + 2.2 * l * (1.0 - l));
    c = q8(k / 255.0);
  }
  if ((etapas & ${E.foto}) != 0) {
    // Etalonaje de foto (misma cuenta que FRAG_FOTO de src/overlay.ts). Siempre es la primera etapa de su pase: los
    // vecinos del suavizado del agua se leen de la textura de entrada.
    vec3 k = a255(c);
    float r0 = k.r, g0 = k.g, b0 = k.b;
    if (!(r0 > 140.0 && r0 > 2.2 * g0 && r0 > 2.2 * b0)) {
      float L0 = (0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0) / 255.0;
      float agua = (L0 < 0.36 && b0 >= r0 && b0 >= 0.9 * g0) ? min(1.0, (0.36 - L0) / 0.08) * min(1.0, (b0 - 0.9 * g0 + 2.0) / 6.0) : 0.0;
      // Agua somera clara (aguaSomera de src/overlay.ts).
      if (b0 >= r0 + 12.0 && g0 >= r0 + 12.0 && L0 < 0.6) agua = max(agua, min(1.0, (min(b0, g0) - r0 - 12.0) / 16.0) * min(1.0, (0.6 - L0) / 0.1));
      if (agua > 0.0 && p.x > 0 && p.y > 0 && p.x < tam.x - 1 && p.y < tam.y - 1) {
        vec3 s = vec3(0.0);
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) s += px255(p + ivec2(dx, dy));
        r0 += (s.r / 9.0 - r0) * agua; g0 += (s.g / 9.0 - g0) * agua; b0 += (s.b / 9.0 - b0) * agua;
      }
      float gr = g0 / max(1.0, r0), rb = r0 / max(1.0, b0);
      float wa = clamp((1.02 - gr) / 0.1, 0.0, 1.0) * clamp((rb - 1.15) / 0.2, 0.0, 1.0) * clamp((L0 - 0.3) / 0.15, 0.0, 1.0);
      if (wa > 0.0 && g0 > 0.87 * r0) g0 -= (g0 - 0.87 * r0) * wa * 0.75;
      float r = r0 * mix(fRB.x, 1.0 / 255.0, agua), g = g0 / 255.0, b = b0 * mix(fRB.y, 1.0 / 255.0, agua); // el agua sin viraje (etalonajeFoto)
      float L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      float L2;
      if (exacto) L2 = texelFetch(curvaFoto, ivec2(int(min(1023.0, floor(L * 1023.0 + 0.5))), 0), 0).r;
      else {
        float x = clamp(L, 0.0, 1.0) * 1023.0; int i = int(floor(x));
        L2 = mix(texelFetch(curvaFoto, ivec2(i, 0), 0).r, texelFetch(curvaFoto, ivec2(min(1023, i + 1), 0), 0).r, x - float(i));
      }
      L2 = L2 + (L - L2) * 0.93 * agua;
      float kk = L > 1e-4 ? L2 / L : 0.0;
      float wl = L2 > 0.35 ? min(1.0, (L2 - 0.35) / 0.15) * max(0.0, min(1.0, (0.82 - L2) / 0.2)) : 0.0;
      bool calido = r0 > 1.25 * b0 + 4.0;
      float neu = L2 > 0.55 ? min(1.0, (L2 - 0.55) / 0.15) * (calido ? 0.08 : 0.35) : 0.0;
      float ws = L2 < 0.3 ? (0.3 - L2) / 0.3 : 0.0;
      float tt = 255.0 * L2;
      vec3 C0 = vec3(r, g, b) * kk * 255.0;
      vec3 C = C0 + (vec3(tt) - C0) * neu + tt * (luzF * wl + vec3(-0.03, -0.005, 0.04) * ws);
      // Croma alta de agua y verdes (cromaFoto de src/overlay.ts).
      float cmx = max(C.r, max(C.g, C.b)), cmn = min(C.r, min(C.g, C.b));
      if (cmx > 0.0) {
        float cq = clamp(((cmx - cmn) / cmx - 0.3) / 0.45, 0.0, 1.0);
        float cl = 0.2126 * C.r + 0.7152 * C.g + 0.0722 * C.b;
        float caW = clamp((C.b - max(C.r, 0.9 * C.g)) / 8.0, 0.0, 1.0);
        float ck = 1.0 - 0.5 * cq * cq * (3.0 - 2.0 * cq) * clamp((max(C.g, C.b) - C.r) / 8.0, 0.0, 1.0) * (1.0 - (1.0 - aguaAire) * caW);
        // Croma y tono ocre de la tierra (cromaTierra, pesoTierra y OCRE_TIERRA = 0 de src/overlay.ts).
        float cs = (cmx - cmn) / cmx;
        float cw = clamp((C.r - C.b) / 8.0, 0.0, 1.0) * clamp((C.g / max(1.0, C.r) - 0.5) / 0.15, 0.0, 1.0) * clamp((0.85 - cl / 255.0) / 0.12, 0.0, 1.0)
          * (1.0 - clamp((C.r - 170.0) / 30.0, 0.0, 1.0) * clamp((cs - 0.4) / 0.15, 0.0, 1.0));
        // Arena desnuda de un desierto fuera de la compresión (cromaTierra con arena = desiertoFoto × arenaDesnuda de la entrada).
        float car = desiertoF > 0.0 ? desiertoF * arenaDesnuda(k) : 0.0;
        if (cs > 0.16) ck *= 1.0 - cw * (1.0 - car) * (1.0 - (0.16 + (cs - 0.16) * 0.45) / cs);
        C = vec3(cl) + (C - vec3(cl)) * ck;
        float ct = 0.0 * cw * max(0.0, C.g - C.r);
        C = vec3(C.r + ct, C.g - 0.297 * ct, C.b);
      }
      c = q8(clamp(min(C, vec3(232.0)), 0.0, 255.0) / 255.0);
    }
  }
  if ((etapas & ${E.sepia}) != 0) {
    c = q8(c + sepia1 * vec3(46.0, 34.0, 22.0) / 255.0 * (1.0 - c));
    vec3 s2 = vec3(255.0, 231.0, 196.0) / 255.0; float a = sepia2;
    c = q8(c * (1.0 - a) + a * vec3(sl(c.r, s2.r), sl(c.g, s2.g), sl(c.b, s2.b)));
  }
  if ((etapas & ${E.peli}) != 0) {
    // Película (misma cuenta que FS de src/lente-mapa.ts).
    vec3 c0 = a255(c);
    float r = Lp(c.r, 0), g = Lp(c.g, 1), b = Lp(c.b, 2);
    float p3 = hayMascara * clamp((1. - texture(mascara, uv).a) * 255. * 1.5 - .2, 0., 1.);
    if (p3 > 0.) { r += (Lp(c.r, 3) - r) * p3; g += (Lp(c.g, 3) - g) * p3; b += (Lp(c.b, 3) - b) * p3; }
    if (p3 < 1. && c0.b >= c0.r && c0.r + c0.g + c0.b < 330.) {
      float a = min(.85, (c0.b - c0.r + 4.) / 24.);
      r += (Lp(c.r, 3) - r) * a; b += (Lp(c.b, 3) - b) * a;
    }
    if (luzLum > 0. && p3 < 1.) { // curva por luminancia (curvaLuminancia de src/lente-mapa.ts)
      float Yi = dot(c, vec3(.2126, .7152, .0722)), Yo = .2126 * r + .7152 * g + .0722 * b;
      vec3 cl = c * (Yo / max(Yi, 1e-4)); float ml = max(cl.r, max(cl.g, cl.b));
      if (ml > 1.) cl = vec3(Yo) + (cl - vec3(Yo)) * (1. - Yo) / max(ml - Yo, 1e-4);
      float wl = luzLum * (1. - p3);
      r += (cl.r - r) * wl; g += (cl.g - g) * wl; b += (cl.b - b) * wl;
    }
    float Y = .2126 * r + .7152 * g + .0722 * b;
    { // croma de la tierra tras el calor (tierraPelicula de src/lente-mapa.ts)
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
    Y = .2126 * r + .7152 * g + .0722 * b;
    { // blancos fílmicos (emisionFilmica de src/lente-mapa.ts): la emisión marcada (alfa 250) llega al blanco
      float e = hayMascara * clamp((252.5 - texture(mascara, uv).a * 255.) / 2., 0., 1.);
      if (e > 0.) {
        float tl = clamp((dot(c, vec3(.2126, .7152, .0722)) - .5) / .35, 0., 1.), we = tl * tl * (3. - 2. * tl);
        float ke = 1. + (${G_EMISION.toFixed(2)} - 1.) * we;
        vec3 em = vec3(hombroE(c.r * ke), hombroE(c.g * ke), hombroE(c.b * ke));
        r += (em.r - r) * e * we; g += (em.g - g) * e * we; b += (em.b - b) * e * we;
        Y = .2126 * r + .7152 * g + .0722 * b;
        alfa += (1. - alfa) * e;
      }
    }
    if (Y > 200. / 255.) { float a = min(.5, (Y - 200. / 255.) / (110. / 255.)); r += (Y - r) * a; g += (Y - g) * a; b += (Y - b) * a; }
    c = q8(vec3(r, g, b));
  }
  if ((etapas & ${E.halo}) != 0) {
    vec3 h = texture(halo, uv).rgb * halation;
    c = q8(c + h * (1.0 - c));
  }
  if ((etapas & ${E.persp}) != 0 && perspTras == 1) {
    float a = grad(y / float(tam.y), 4);
    c = q8(c + a * perspCol * (1.0 - c));
  }
  if ((etapas & ${E.vineta}) != 0) {
    float d = length(vec2(p) + 0.5 - vec2(tam) * 0.5);
    float a = vineta * clamp((d - radio0) / (radio1 - radio0), 0.0, 1.0);
    c = q8(c * (1.0 - a * (1.0 - vec3(8.0, 10.0, 14.0) / 255.0)));
  }
  if ((etapas & ${E.grano}) != 0) {
    int lado = 256 * granoK;
    ivec2 l = ((p + granoO * granoK) % lado + lado) % lado / granoK;
    float g = texelFetch(grano, l, 0).r;
    vec3 ov = vec3(c.r <= 0.5 ? 2.0 * c.r * g : 1.0 - 2.0 * (1.0 - c.r) * (1.0 - g),
      c.g <= 0.5 ? 2.0 * c.g * g : 1.0 - 2.0 * (1.0 - c.g) * (1.0 - g),
      c.b <= 0.5 ? 2.0 * c.b * g : 1.0 - 2.0 * (1.0 - c.b) * (1.0 - g));
    c = q8(c + (ov - c) * granoA);
  }
  if (final_ && !exacto) {
    // Tramado triangular (TPDF) de ±1 nivel, fijo en el cuadro (no hierve entre fotogramas): sin bandas al bajar a 8 bits.
    uint hh = hashU(p.x, p.y, 7919);
    float d = (float(hh & 1023u) + float((hh >> 10u) & 1023u)) / 1023.0 - 1.0;
    c = clamp(c + d / 255.0, 0.0, 1.0);
  }
  o = vec4(c, alfa);
}`;

type Prog = {p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null};
type Fmt = 'rgba8' | 'rgba16f' | 'r32f';
type Tex = {t: WebGLTexture; fb: WebGLFramebuffer | null; w: number; h: number; fmt?: Fmt};
type Gl = {c: HTMLCanvasElement; gl: WebGL2RenderingContext; blur: Prog; halo: Prog; uber: Prog;
  texs: Map<string, Tex>; teselaSubida: HTMLCanvasElement | null; flotante: boolean};
let est: Gl | null | false = null;

const preparar = (): Gl | false => {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', {premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, alpha: true,
      powerPreference: 'high-performance'});
    if (!gl) return false;
    const sh = (t: number, s: string) => {
      const x = gl.createShader(t)!;
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'sombreador');
      return x;
    };
    const prog = (fs: string): Prog => {
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'programa');
      const cache = new Map<string, WebGLUniformLocation | null>();
      return {p, u: (n) => {
        if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n));
        return cache.get(n)!;
      }};
    };
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    // Texturas intermedias en media precisión (16 bits) si la tarjeta puede dibujar en ellas: sin escalones entre etapas.
    const flotante = Boolean(gl.getExtension('EXT_color_buffer_float'));
    return {c, gl, blur: prog(FS_BLUR), halo: prog(FS_HALO), uber: prog(FS_UBER), texs: new Map(), teselaSubida: null, flotante};
  } catch (e) {
    console.warn('[compositor-gl] sin WebGL2: composición clásica', e);
    return false;
  }
};

/** Textura de trabajo con su framebuffer (se reutiliza entre fotogramas; se rehace si cambia el tamaño). */
const textura = (g: Gl, clave: string, w: number, h: number, fmt: Fmt = 'rgba8', conFb = true): Tex => {
  const {gl} = g;
  let x = g.texs.get(clave);
  if (x && x.w === w && x.h === h && (x.fmt ?? 'rgba8') === fmt) return x;
  if (x) { gl.deleteTexture(x.t); if (x.fb) gl.deleteFramebuffer(x.fb); }
  const t = gl.createTexture()!;
  // Unidad 15, solo para crear y subir: atar en la unidad activa cambiaba la textura de entrada del pase y la textura de
  // destino quedaba atada a la vez (bucle de realimentación: GL_INVALID_OPERATION y vuelta a la ruta clásica).
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(gl.TEXTURE_2D, t);
  const filtro = fmt === 'r32f' ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (fmt === 'rgba8') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  else if (fmt === 'rgba16f') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, null);
  let fb: WebGLFramebuffer | null = null;
  if (conFb) {
    fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  x = {t, fb, w, h, fmt};
  g.texs.set(clave, x);
  return x;
};

const ligar = (gl: WebGL2RenderingContext, unidad: number, t: WebGLTexture) => {
  gl.activeTexture(gl.TEXTURE0 + unidad);
  gl.bindTexture(gl.TEXTURE_2D, t);
};

const subirTabla = (g: Gl, clave: string, datos: Uint8Array) => {
  const {gl} = g;
  const x = textura(g, clave, datos.length / 4, 1, 'rgba8', false);
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(gl.TEXTURE_2D, x.t);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, datos.length / 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, datos);
  return x.t;
};

/** Dibuja un pase a `destino` (null: el lienzo, volteado para que se vea con la y hacia abajo). */
const pase = (g: Gl, prog: Prog, destino: Tex | null, w: number, h: number) => {
  const {gl} = g;
  gl.bindFramebuffer(gl.FRAMEBUFFER, destino?.fb ?? null);
  gl.viewport(0, 0, w, h);
  gl.uniform2i(prog.u('tam'), w, h);
  gl.uniform1i(prog.u('voltear'), destino ? 0 : 1);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
};

/** Copia una textura al lienzo WebGL (volteada), para medirla con drawImage como antes se medía el lienzo 2D. */
const alLienzo = (g: Gl, x: Tex) => {
  const {gl, uber} = g;
  gl.useProgram(uber.p);
  ligar(gl, 0, x.t);
  gl.uniform1i(uber.u('etapas'), 0);
  gl.uniform1i(uber.u('final_'), 0);
  pase(g, uber, null, x.w, x.h);
  return g.c;
};

const desenfocar = (g: Gl, src: Tex, clave: string, sigma: number, transp: boolean) => {
  const {gl, blur} = g;
  // Como Skia en la GPU: con σ grande se trabaja a menor resolución (la varianza del bloque y del bilineal se descuenta).
  const paso = sigma > 8 ? 4 : sigma > 4 ? 2 : 1;
  const s = paso === 1 ? sigma : Math.sqrt(Math.max(0.25, sigma * sigma - (paso * paso - 1) / 12 - (paso * paso) / 6)) / paso;
  const w = Math.ceil(src.w / paso), h = Math.ceil(src.h / paso);
  const fmt: Fmt = g.flotante && !exactoPedido() ? 'rgba16f' : 'rgba8';
  const a = textura(g, clave + ':h', w, h, fmt);
  const b = textura(g, clave, w, h, fmt);
  gl.useProgram(blur.p);
  gl.uniform1i(blur.u('img'), 0);
  gl.uniform1f(blur.u('sigma'), s);
  gl.uniform1i(blur.u('radio'), Math.min(64, Math.ceil(3 * s)));
  gl.uniform1i(blur.u('transp'), transp ? 1 : 0);
  ligar(gl, 0, src.t);
  gl.uniform2i(blur.u('tamIn'), src.w, src.h);
  gl.uniform1i(blur.u('premul'), 1);
  gl.uniform1i(blur.u('paso'), paso);
  gl.uniform2i(blur.u('dir'), 1, 0);
  pase(g, blur, a, w, h);
  ligar(gl, 0, a.t);
  gl.uniform2i(blur.u('tamIn'), w, h);
  gl.uniform1i(blur.u('premul'), 0);
  gl.uniform1i(blur.u('paso'), 1);
  gl.uniform2i(blur.u('dir'), 0, 1);
  pase(g, blur, b, w, h);
  return b;
};

/**
 * Compone sobre ctx (que ya tiene el mapa dibujado) todo el plan en la GPU. Devuelve false si no hay WebGL2 o algo falla
 * (componerMapa sigue entonces por la ruta clásica, que da la misma imagen).
 */
export const componerGL = (ctx: CanvasRenderingContext2D, w: number, h: number, plan: PlanComposicion): boolean => {
  if (est === false) return false;
  est ??= preparar();
  if (!est) return false;
  const g = est;
  const {gl, uber} = g;
  const medir = plan.medir ?? (<T>(_c: string, f: () => T) => f());
  const espera = () => { if (plan.medir) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
  try {
    if (g.c.width !== w || g.c.height !== h) { g.c.width = w; g.c.height = h; }
    const src = textura(g, 'src', w, h);
    medir('cm.gl.subir', () => {
      ligar(gl, 0, src.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      espera();
    });
    // Desenfoques de la profundidad de campo (uno por σ distinta).
    const blurs: Tex[] = [];
    const dof = plan.dof && plan.dof.niveles.length ? plan.dof : null;
    if (dof) medir('cm.gl.profundidad', () => {
      const porSigma = new Map<number, Tex>();
      dof.niveles.slice(0, 3).forEach((n, i) => {
        let b = porSigma.get(n.sigma);
        if (!b) {
          b = desenfocar(g, src, 'dof' + i, n.sigma, dof.bordeTransparente);
          porSigma.set(n.sigma, b);
        }
        blurs.push(b);
      });
      espera();
    });
    // Tablas fijas.
    const exacto = exactoPedido();
    const fmtPase: Fmt = g.flotante && !exacto ? 'rgba16f' : 'rgba8';
    gl.useProgram(uber.p);
    gl.uniform1i(uber.u('exacto'), exacto ? 1 : 0);
    ['img', 'bl0', 'bl1', 'bl2', 'lutNiv', 'lutHip', 'curvaFoto', 'lutPeli', 'mascara', 'halo', 'grano', 'paradas']
      .forEach((n, i) => gl.uniform1i(uber.u(n), i));
    const vacio = textura(g, 'vacio', 1, 1, 'rgba8', false).t;
    for (let i = 1; i <= 10; i++) ligar(gl, i, vacio);
    blurs.forEach((b, i) => ligar(gl, 1 + i, b.t));
    {
      // Paradas de los degradados en una textura RG32F (5 filas): sin límite de uniformes.
      const filas: (Paradas | undefined)[] = [...[0, 1, 2].map((i) => dof?.niveles[i]?.paradas), plan.bruma?.paradas, plan.perspectiva?.paradas];
      const datos = new Float32Array(MAXP * 5 * 2);
      const ns = new Int32Array(5);
      filas.forEach((f, fila) => {
        const q = (f ?? []).slice(0, MAXP);
        ns[fila] = q.length;
        q.forEach(([y, a], i) => { datos[(fila * MAXP + i) * 2] = y; datos[(fila * MAXP + i) * 2 + 1] = a8(a); });
      });
      let tp = g.texs.get('paradas');
      if (!tp) {
        const t = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE15);
        gl.bindTexture(gl.TEXTURE_2D, t);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        tp = {t, fb: null, w: MAXP, h: 5};
        g.texs.set('paradas', tp);
      }
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, tp.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, MAXP, 5, 0, gl.RG, gl.FLOAT, datos);
      ligar(gl, 11, tp.t);
      gl.uniform1iv(uber.u('parN'), ns);
      if (dof) gl.uniform1i(uber.u('nNiv'), Math.min(3, dof.niveles.length));
    }
    if (plan.bruma) {
      gl.uniform3f(uber.u('brumaCol'), ...(plan.bruma.color.map((v) => v / 255) as [number, number, number]));
      gl.uniform1f(uber.u('brumaAlto'), plan.bruma.alto);
    }
    if (plan.perspectiva) {
      gl.uniform3f(uber.u('perspCol'), ...(plan.perspectiva.color.map((v) => v / 255) as [number, number, number]));
    }
    gl.uniform1i(uber.u('perspTras'), plan.perspectivaTras ? 1 : 0);
    if (plan.hiper) {
      ligar(gl, 5, subirTabla(g, 'lutHip', plan.hiper.lut));
      gl.uniform1f(uber.u('aire'), plan.hiper.aire);
      gl.uniform1i(uber.u('fot'), Math.round(plan.hiper.fotograma) | 0);
      gl.uniform1f(uber.u('amp'), plan.hiper.amp);
    }
    // Alfas de los colores CSS en 8 bits, como los guarda el lienzo (rgba(…, 0,48) → 122/255).
    if (plan.sepia) { gl.uniform1f(uber.u('sepia1'), a8(0.8 * plan.sepia)); gl.uniform1f(uber.u('sepia2'), a8(0.35 * plan.sepia)); }
    const lente = plan.lente;
    if (lente) {
      const r = Math.hypot(w, h) / 2;
      gl.uniform1f(uber.u('vineta'), a8(lente.vineta));
      gl.uniform1f(uber.u('radio0'), r * 0.45);
      gl.uniform1f(uber.u('radio1'), r * 1.02);
      if (lente.grano > 0) {
        const tg = textura(g, 'grano', 256, 256, 'rgba8', false);
        if (g.teselaSubida !== lente.tesela) {
          gl.activeTexture(gl.TEXTURE15);
          gl.bindTexture(gl.TEXTURE_2D, tg.t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, lente.tesela);
          g.teselaSubida = lente.tesela;
        }
        ligar(gl, 10, tg.t);
        gl.uniform1f(uber.u('granoA'), Math.min(1, lente.grano * 4));
        gl.uniform1i(uber.u('granoK'), Math.max(1, Math.round(h / 1080)));
        gl.uniform2i(uber.u('granoO'), (lente.fotograma * 97) % 256, (lente.fotograma * 61) % 256);
      }
    }

    // Etapas en orden, partidas en pases donde hay que medir el cuadro (niveles, foto, película) o leer vecinos (foto).
    let actual = src;
    let pendiente = 0;
    let ping = 0;
    const correr = (clave: string, final = false) => {
      if (!pendiente && !final) return;
      gl.useProgram(uber.p);
      ligar(gl, 0, actual.t);
      gl.uniform1i(uber.u('etapas'), pendiente);
      gl.uniform1i(uber.u('final_'), final ? 1 : 0);
      const dest = final ? null : textura(g, ping++ % 2 ? 'pB' : 'pA', w, h, fmtPase);
      medir(clave, () => { pase(g, uber, dest, w, h); espera(); });
      if (dest) actual = dest;
      pendiente = 0;
    };
    if (dof) pendiente |= E.dof;
    if (plan.bruma) pendiente |= E.bruma;
    if (plan.perspectiva && !plan.perspectivaTras) pendiente |= E.persp;
    if (plan.niveles) {
      correr('cm.gl.base');
      const tabla = medir('cm.gl.medirNiveles', () => plan.niveles!(alLienzo(g, actual), w, h));
      if (tabla) {
        const d = new Uint8Array(256 * 4);
        for (let i = 0; i < 256; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = tabla[i], d[i * 4 + 3] = 255;
        ligar(gl, 4, subirTabla(g, 'lutNiv', d));
        pendiente |= E.niveles;
      }
    }
    if (plan.hiper) pendiente |= E.hiper;
    if (plan.foto) {
      correr('cm.gl.base');
      const f = medir('cm.gl.medirFoto', () => plan.foto!(alLienzo(g, actual), w, h));
      const cv = textura(g, 'curvaFoto', f.curva.length, 1, 'r32f', false);
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, cv.t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, f.curva.length, 1, gl.RED, gl.FLOAT, f.curva);
      ligar(gl, 6, cv.t);
      gl.useProgram(uber.p);
      gl.uniform2f(uber.u('fRB'), f.fR, f.fB);
      gl.uniform3f(uber.u('luzF'), f.luz[0], f.luz[1], f.luz[2]);
      gl.uniform1f(uber.u('aguaAire'), f.aguaAire);
      gl.uniform1f(uber.u('desiertoF'), f.desierto ?? 0);
      pendiente |= E.foto;
    }
    if (plan.sepia) pendiente |= E.sepia;
    const peli = plan.pelicula;
    if (peli) {
      correr('cm.gl.etalonaje');
      const l = medir('cm.gl.medirPelicula', () => peli.luts(alLienzo(g, actual), w, h));
      const d = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) d.set([l.lR[i], l.lG[i], l.lB[i], l.lN[i]], i * 4);
      ligar(gl, 7, subirTabla(g, 'lutPeli', d));
      if (peli.mascara) {
        const m = textura(g, 'mascara', 1, 1, 'rgba8', false);
        gl.activeTexture(gl.TEXTURE15);
        gl.bindTexture(gl.TEXTURE_2D, m.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, peli.mascara as TexImageSource);
        ligar(gl, 8, m.t);
      }
      gl.useProgram(uber.p);
      gl.uniform1f(uber.u('hayMascara'), peli.mascara ? 1 : 0);
      gl.uniform1f(uber.u('aireMar'), peli.aireMar ?? 0);
      gl.uniform1f(uber.u('cromaT'), peli.cromaTierra ?? 1);
      gl.uniform1f(uber.u('desierto'), l.desierto ?? 0);
      gl.uniform1f(uber.u('luzLum'), peli.luzLum ?? 0);
      gl.uniform1fv(uber.u('brumaMar'), brumaMar17(peli.brumaMar));
      pendiente |= E.peli;
      if (peli.halation > 0) {
        correr('cm.gl.pelicula');
        medir('cm.gl.halation', () => {
          // Reducción a 1/6 con umbral y desenfoque a esa resolución: σ en px del cuadro, descontando la varianza del
          // bilineal al ampliar (tienda de 6 px, varianza 6²/6).
          const hw = Math.max(2, Math.round(w / 6)), hh = Math.max(2, Math.round(h / 6));
          const red = textura(g, 'haloRed', hw, hh);
          gl.useProgram(g.halo.p);
          gl.uniform1i(g.halo.u('img'), 0);
          ligar(gl, 0, actual.t);
          pase(g, g.halo, red, hw, hh);
          const R = Math.max(1, Math.round(h * 0.009));
          const F = w / hw;
          const s = Math.sqrt(Math.max(0.25 * F * F, R * R - (F * F) / 6));
          const b = desenfocarBajo(g, red, s / F);
          ligar(gl, 9, b.t);
          espera();
        });
        gl.useProgram(uber.p);
        gl.uniform1f(uber.u('halation'), Math.min(1, peli.halation));
        pendiente |= E.halo;
      }
    }
    if (plan.perspectiva && plan.perspectivaTras) pendiente |= E.persp;
    if (lente) pendiente |= E.vineta | (lente.grano > 0 ? E.grano : 0);
    correr('cm.gl.final', true);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('error de WebGL');
    medir('cm.gl.bajar', () => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.globalAlpha = 1;
      ctx.filter = 'none';
      ctx.drawImage(g.c, 0, 0, w, h, 0, 0, w, h);
      ctx.restore();
    });
    return true;
  } catch (e) {
    console.warn('[compositor-gl] fallo: composición clásica', String((e as Error)?.stack ?? e));
    est = false;
    return false;
  }
};

/** Desenfoque del halation a baja resolución (fuera, transparente: como el blur() del lienzo sobre la capa ampliada). */
const desenfocarBajo = (g: Gl, src: Tex, sigma: number) => {
  const {gl, blur} = g;
  const a = textura(g, 'halo:h', src.w, src.h);
  const b = textura(g, 'halo', src.w, src.h);
  gl.useProgram(blur.p);
  gl.uniform1i(blur.u('img'), 0);
  gl.uniform1f(blur.u('sigma'), sigma);
  gl.uniform1i(blur.u('radio'), Math.min(64, Math.ceil(3 * sigma)));
  gl.uniform1i(blur.u('transp'), 1);
  gl.uniform1i(blur.u('paso'), 1);
  gl.uniform1i(blur.u('premul'), 0);
  gl.uniform2i(blur.u('tamIn'), src.w, src.h);
  ligar(gl, 0, src.t);
  gl.uniform2i(blur.u('dir'), 1, 0);
  pase(g, blur, a, src.w, src.h);
  ligar(gl, 0, a.t);
  gl.uniform2i(blur.u('dir'), 0, 1);
  pase(g, blur, b, src.w, src.h);
  return b;
};

/**
 * Modo exacto (solo la prueba de imagen idéntica, globalThis.eeCompositorExacto): 8 bits entre etapas y tablas por
 * escalones, como la ruta clásica. El vídeo va en coma flotante, con tablas interpoladas y tramado al final.
 */
const exactoPedido = () => (globalThis as unknown as {eeCompositorExacto?: boolean}).eeCompositorExacto === true;

/** Pruebas: el compositor está activo (WebGL2 disponible y sin fallos). */
export const compositorGLActivo = () => est !== false;

/** El compositor de la GPU va solo si se pide (?compositorGL=1 o globalThis.eeCompositorGL = true): aún experimental. */
export const compositorGLPedido = () => (globalThis as unknown as {eeCompositorGL?: boolean}).eeCompositorGL === true ||
  (typeof location !== 'undefined' && new URLSearchParams(location.search).get('compositorGL') === '1');
