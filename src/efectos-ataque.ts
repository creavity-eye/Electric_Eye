// Efectos de ataque en 3D: estelas de misil con su penacho de escape y humo que se abre y se desvanece, arcos balísticos
// con altura real sobre el mapa, trayectorias de crucero a ras de suelo, impacto (destello, bola de fuego, onda de
// choque y huella), intercepción (estallido y chispas), el lanzamiento de Starship (penacho de 33 motores, nube de
// escape en la base, ascenso con estela y separación en caliente) y la defensa de la Cúpula de Hierro.
//
// Todo es función del tiempo t del proyecto (segundos), no del reloj: el mismo fotograma sale igual en la vista previa
// y en el render (como las estelas de los buques, src/estelas.ts). Cada efecto devuelve un grupo de Three.js y una
// función actualizar(t).
//
// Lenguaje de color (coherente con los bloques del atlas, que solo tiñen la traza en el suelo):
// - Ataque (cohete, misil balístico o de crucero): núcleo blanco cálido → naranja; humo pardo cálido.
// - Defensa (interceptor): núcleo blanco → cian frío; humo blanco limpio.
// - Impacto: destello blanco amarillento, fuego naranja, onda de choque crema, huella parda.
// - Intercepción: destello blanco con filo cian y chispas naranjas (los restos del atacante).
// - Traza en el suelo (proyección del vuelo): discontinua, en el color del bloque del que dispara.
import * as THREE from 'three';
import {LLAMA_FRAG, LLAMA_VERT} from './llama-incandescente';
import {declararSuelo, SUAVE_GLSL, suavizarParticulas} from './particulas-suaves';
import {ESCALA_PIEZAS} from './escala-estado';
import {POS_SOL} from './estelas';
import {ALTO_MESA, ALTO_STARSHIP, ALTO_SUPER_HEAVY, lanzadorCupula, MOTORES_SUPER_HEAVY, pilaStarship, radarCupula, tamir,
  torreLanzamiento} from './modelos-nuevos';

export const PALETA_ATAQUE = {
  // nucleo: el fuego de la tobera; brillo: el resplandor; linea: el trazo que queda (saturado, se lee sobre el beis).
  ataque: {nucleo: '#FFD98A', brillo: '#FF5A0A', linea: '#E8460A', humo: '#8F857C'},
  defensa: {nucleo: '#F4FEFF', brillo: '#22C4FF', linea: '#0A9FE0', humo: '#E2E7EA'},
  impacto: {destello: '#FFF4D6', fuego: '#FF5A14', anillo: '#F2560F', huella: '#2E2620'},
  bloques: {comunista: '#9E1B32', occidente: '#1F4B8E', adversario: '#E29D64', bloque: '#DD2736'},
} as const;

/**
 * Píxeles por unidad de mundo a distancia 1 (lo que mide una partícula). Lo fija quien pinta, una vez por fotograma:
 * con una cámara de perspectiva, alto_px / 2 · proyección[1][1]. Es compartido por todas las partículas.
 */
export const FOCO_PARTICULAS = {value: 800};
export const fijarFoco = (camara: THREE.Camera, altoPx: number) => {
  FOCO_PARTICULAS.value = (altoPx / 2) * camara.projectionMatrix.elements[5];
};

/** Tamaño del búfer de dibujo en píxeles (rótulos y partículas en cuadros, que se abren en espacio de recorte). */
export const RESOLUCION = {value: new THREE.Vector2(1920, 1080)};

export type Efecto = {grupo: THREE.Group; actualizar: (t: number) => void; liberar: () => void};

/**
 * Proyección del fotograma (de mundo a recorte), para medir cuántos metros mide un píxel donde está cada efecto: así
 * la cabeza del misil mide 26–44 px y los estallidos se leen a cualquier zoom. La fija quien pinta antes de
 * actualizar (src/capa-ataques.ts); sin ella (activa = false) todo va a escala de mundo, como en el banco de pruebas.
 * `seguir`: la cámara de seguimiento mira a un vehículo a su altitud (primer plano): sin mínimos en píxeles que lo
 * agranden, para que el vehículo esté justo donde la cámara lo busca.
 */
export const PANTALLA = {matriz: new THREE.Matrix4(), activa: false, seguir: false};
const _v4 = new THREE.Vector4();
/** Unidades locales de `grupo` por píxel en el punto p (local), o 0 sin PANTALLA. */
export const unidadesPorPx = (grupo: THREE.Object3D, p: THREE.Vector3) => {
  if (!PANTALLA.activa) return 0;
  grupo.updateWorldMatrix(true, false);
  _v4.set(p.x, p.y, p.z, 1).applyMatrix4(grupo.matrixWorld).applyMatrix4(PANTALLA.matriz);
  return _v4.w > 0 ? _v4.w / FOCO_PARTICULAS.value : 0;
};

/**
 * Misiles en vuelo del fotograma, en pantalla (22-12, juez de entrega en cartas: el crítico buscaba «el cohete» por color
 * —claro o naranja saturado— y en el atlas encontraba el papel crema y el relleno naranja de Irán, no el misil). Cada vuelo
 * que pinta con PANTALLA activa deja aquí la caja de su cabeza y el arco hasta ella (fracciones del cuadro, y hacia abajo);
 * src/capa-ataques.ts lo anota como sujeto (src/reel.ts, anotarSujeto con traza) y execution/critico_video.py mide en ese
 * trazo si se separa del fondo (ΔE). Lo vacía quien pinta al empezar cada fotograma.
 */
export type MisilEnPantalla = {nombre: 'misil' | 'interceptor'; caja: [number, number, number, number]; traza: [number, number][]};
export const MISILES_PANTALLA: MisilEnPantalla[] = [];
const _pp = new THREE.Vector4();
/** Punto local de `grupo` en fracciones del cuadro (x a la derecha, y hacia abajo), o null si cae detrás de la cámara. */
const enPantalla = (grupo: THREE.Object3D, p: THREE.Vector3): [number, number] | null => {
  _pp.set(p.x, p.y, p.z, 1).applyMatrix4(grupo.matrixWorld).applyMatrix4(PANTALLA.matriz);
  if (!(_pp.w > 0)) return null;
  return [(_pp.x / _pp.w + 1) / 2, (1 - _pp.y / _pp.w) / 2];
};

// ── Utilidades ──────────────────────────────────────────────────────────────────

export const lin = (hex: string) => new THREE.Color(hex);
/** El mismo tono, más saturado y algo más oscuro: los colores de bloque pastel se perdían sobre el beis del atlas. */
const intenso = (hex: string) => {
  const hsl = {h: 0, s: 0, l: 0};
  new THREE.Color(hex).getHSL(hsl);
  return '#' + new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.25 + 0.1), hsl.l * 0.8).getHexString();
};
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const suave = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Azar reproducible por índice (el mismo fotograma, las mismas partículas). */
export const azar = (i: number, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const texturas = new Map<string, THREE.Texture>();
export const lienzo = (clave: string, n: number, dibujar: (c: CanvasRenderingContext2D, n: number) => void) => {
  let t = texturas.get(clave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = n;
    dibujar(cv.getContext('2d')!, n);
    t = new THREE.CanvasTexture(cv);
    texturas.set(clave, t);
  }
  return t;
};

/** Halo blanco de caída suave (destellos, brillo de toberas). */
export const texHalo = () => lienzo('halo', 128, (c, n) => {
  const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, n, n);
});

/** Bocanada de humo: borde irregular y luz cocida desde arriba a la izquierda (el sol del atlas). */
export const texBocanada = () => lienzo('bocanada', 128, (c, n) => {
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const r = n * (0.12 + 0.06 * azar(k, 3));
    const x = n / 2 + Math.cos(a) * n * 0.17;
    const y = n / 2 + Math.sin(a) * n * 0.17;
    const g = c.createRadialGradient(x, y, 0, x, y, r * 1.6);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
  }
  const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n * 0.42);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, n, n);
  // Luz: el alfa queda; el color se oscurece hacia abajo a la derecha (en RGB, que el sombreador multiplica).
  const d = c.getImageData(0, 0, n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    const k = 0.72 + 0.28 * clamp01(1 - ((x + y) / (2 * n) - 0.25) * 1.4);
    d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(255 * k);
  }
  c.putImageData(d, 0, 0);
});

/** Destello en estrella: núcleo y cuatro rayos finos (la cabeza del misil, que brilla como en las fotos). */
const texEstrella = () => lienzo('estrella', 128, (c, n) => {
  const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n * 0.22);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, n, n);
  for (const [w, h] of [[n, 3], [3, n]]) {
    const r = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,0.9)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r;
    c.fillRect((n - w) / 2, (n - h) / 2, w, h);
  }
});

/** Anillo (onda de choque vista de frente en el aire). */
export const texAnillo = () => lienzo('anillo', 128, (c, n) => {
  const g = c.createRadialGradient(n / 2, n / 2, n * 0.3, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, n, n);
});

/** Disco de los 33 Raptor encendidos vistos desde abajo (blanco azulado en la boca, halo naranja). */
export const texMotores = () => lienzo('motores-33', 256, (c, n) => {
  c.clearRect(0, 0, n, n);
  const k = n / 2 / 4.6;
  for (const [x, y] of MOTORES_SUPER_HEAVY) {
    const px = n / 2 + x * k;
    const py = n / 2 + y * k;
    const g = c.createRadialGradient(px, py, 0, px, py, 0.95 * k);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,236,200,0.95)');
    g.addColorStop(1, 'rgba(255,150,60,0)');
    c.fillStyle = g;
    c.fillRect(px - k, py - k, 2 * k, 2 * k);
  }
});

// ── Sombreadores ────────────────────────────────────────────────────────────────

/**
 * Ruido 3D de valor con fBm (4 octavas) para el humo: deshilacha los bordes, varía la densidad y hace evolucionar los grumos
 * con el tiempo del proyecto (determinista: depende solo de la semilla de la bocanada y del segundo). Sin texturas.
 */
export const RUIDO_GLSL = /* glsl */ `
float eeH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float eeVn(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eeH3(i), eeH3(i + vec3(1, 0, 0)), f.x), mix(eeH3(i + vec3(0, 1, 0)), eeH3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(eeH3(i + vec3(0, 0, 1)), eeH3(i + vec3(1, 0, 1)), f.x), mix(eeH3(i + vec3(0, 1, 1)), eeH3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float eeFbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int k = 0; k < 4; k++) { s += a * eeVn(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s / 0.9375;
}`;

/**
 * Densidad de una bocanada en q ∈ [−1, 1]² (la misma para particulas() y las bocanadas de src/mision-starship.ts): volumen
 * blando erosionado por ruido 3D deformado (bordes deshilachados, grumos tipo coliflor), sin el disco de textura.
 * Coste (16-11, «lo que no se ve no se calcula»): cada eeDens son 10 ruidos 3D y una bocanada con relieve pide cuatro por
 * píxel. Como eeVn y eeFbm dan [0, 1), d ≤ clamp(base + 0,8) y, sabida la primera fBm f1, d ≤ clamp(base + (0,65 f1 − 0,15)·1,6)
 * (base = 1,5 (1 − |q|²) − 0,3): donde esa cota ya no llega al umbral se devuelve 0 sin calcular el resto. Es exacto: solo
 * se salta lo que de todos modos daba 0 (eeDens) o caía bajo el umbral de descarte del que llama (eeDensHasta); el valor
 * devuelto en lo demás es la misma expresión de siempre (prueba-llama-natural: fotogramas iguales y coste).
 */
export const DENS_GLSL = /* glsl */ `
float eeDensHasta(vec2 q, float z, float umbral) {
  float base = (1.0 - dot(q, q)) * 1.5 - 0.3;
  if (base + 0.8 < umbral - 1e-4) return 0.0;
  vec2 w = (vec2(eeVn(vec3(q * 1.2, z)), eeVn(vec3(q * 1.2 + 5.2, z + 1.3))) - 0.5) * 0.45;
  // Ruido «hinchado» (1 − |2n − 1| invertido): lóbulos redondeados unidos por valles, no fibras.
  float n = eeFbm(vec3((q + w) * 1.35, z));
  if (base + (0.65 * n - 0.15) * 1.6 < umbral - 1e-4) return 0.0;
  float b = 1.0 - abs(2.0 * eeFbm(vec3((q - w) * 2.6, z + 4.0)) - 1.0);
  n = mix(n, b, 0.35);
  return clamp((1.0 - dot(q, q)) * 1.5 + (n - 0.5) * 1.6 - 0.3, 0.0, 1.0);
}
float eeDens(vec2 q, float z) { return eeDensHasta(q, z, 0.0); }`;

/** Segundo del proyecto para el ruido del humo y de las estelas (lo fija cada efecto en actualizar). */
export const TIEMPO_PARTICULAS = {value: 0};

const ESTELA_VERT = /* glsl */ `
attribute vec3 aRadial;
attribute float aU;
uniform float uCabeza;
uniform float uDur;
uniform float uExtra;
uniform float uR0;
uniform float uCrece;
uniform vec3 uViento;
uniform float uFoco;
uniform float uMinPx;
varying float vEdad;
varying vec3 vN;
varying vec3 vV;
varying vec3 vNw;
varying float vU;
uniform float uT;
uniform float uGrumos;
${RUIDO_GLSL}
void main() {
  vU = aU;
  // Edad del humo en este punto: segundos desde que pasó la cabeza (el tiempo del vuelo va de 0 a 1 en uDur s).
  float edad = (uCabeza - aU) * uDur + uExtra;
  vEdad = edad;
  float e = max(edad, 0.0);
  float r = uR0 + uCrece * sqrt(e);
  // Radio mínimo en píxeles: a escala de mapa la estela se quedaba en una raya de medio píxel.
  vec4 centro = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  r = max(r, uMinPx * max(centro.w, 0.0) / uFoco);
  // Turbulencia: el tubo ondula y se hincha a trozos (cizalla del viento), más cuanto más viejo; nunca una manguera lisa.
  float w = smoothstep(0.0, 3.0, e) * min(uGrumos, 1.0);
  vec3 sem = vec3(aU * uDur * 0.9, e * 0.12 + uT * 0.05, 0.0);
  float hincha = 1.0 + w * 0.55 * (eeFbm(sem + aRadial * 0.8) - 0.5) * 2.0;
  vec3 ondula = (vec3(eeVn(sem * 1.3 + 3.1), eeVn(sem * 1.3 + 7.7), eeVn(sem * 0.7 + 11.3)) - 0.5) * r * 1.4 * w;
  vec3 p = position + aRadial * r * hincha + ondula + uViento * e;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * aRadial);
  vV = normalize(-mv.xyz);
  vNw = aRadial;
  gl_Position = projectionMatrix * mv;
}`;

const ESTELA_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uColorViejo;
uniform float uOp;
uniform float uVida;
uniform float uEntrada;
uniform float uBorde;
uniform float uLuz;
uniform float uLuzPropia;
varying float vEdad;
varying vec3 vN;
varying vec3 vV;
varying vec3 vNw;
varying float vU;
uniform float uDur;
uniform float uT;
uniform float uGrumos;
${RUIDO_GLSL}
void main() {
  if (vEdad < 0.0) discard;
  float a = uOp * exp(-vEdad / uVida) * smoothstep(0.0, uEntrada, vEdad + 0.0001);
  // Densidad variable: grumos a lo largo y alrededor del tubo que se deshacen con la edad (huecos y bordes deshilachados).
  if (uGrumos > 0.0) {
    float n = eeFbm(vec3(vU * uDur * 1.6, vNw.x * 1.7 + vNw.z, vNw.y * 1.7 + vEdad * 0.08 + uT * 0.03));
    float umbral = mix(0.18, 0.5, smoothstep(0.0, uVida, vEdad));
    a *= mix(1.0, smoothstep(umbral, umbral + 0.35, n) * 1.35, uGrumos);
  }
  // Borde blando: el tubo se ve como humo (más denso en el centro de la vista), no como una manguera.
  float f = abs(dot(normalize(vN), normalize(vV)));
  a *= pow(f, uBorde);
  vec3 col = mix(uColor, uColorViejo, 1.0 - exp(-vEdad / (uVida * 0.6)));
  // Luz del sol del atlas (sureste, alto) sobre el humo, muy atenuada.
  float sol = max(dot(normalize(vNw), normalize(vec3(0.39, -0.39, 1.0))), 0.0);
  col *= mix(1.0, 0.78 + 0.32 * sol, uLuz);
  // Luz propia (rastro de fuego): color premultiplicado y opacidad algo menor, se suma al fondo tapándolo casi del todo
  // y conserva su tono también sobre la tierra clara del atlas (la mezcla aditiva pura lo quemaba a blanco).
  // El paso a sRGB se hace antes de premultiplicar: después, los bordes tenues salían aclarados (discos duros).
  vec3 srgb = linearToOutputTexel(vec4(col, 1.0)).rgb;
  gl_FragColor = uLuzPropia > 0.5 ? vec4(srgb * a, a * 0.8) : vec4(srgb, a);
  #ifdef EMISION_MARCA
  // Pase de marca (src/luz-piezas3d.ts, solo con luz propia: fuego, bola de explosión): emisión clara → alfa 250 (MIN).
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * dot(srgb, vec3(0.2126, 0.7152, 0.0722)) >= 0.2 ? 250.0 / 255.0 : 1.0);
  #endif
}`;

const PART_VERT = /* glsl */ `
attribute float aTam;
attribute vec4 aColor;
attribute float aSemilla;
attribute vec3 aBrillo;
varying vec3 vBr;
varying float vSem;
uniform float uFoco;
uniform float uVolumen;
uniform vec4 uSol;
uniform vec2 uRes;
uniform vec4 uFuego;
varying vec4 vC;
varying vec3 vSol;
varying vec4 vFuego;
${SUAVE_GLSL}
#ifdef SUAVE
// Partículas suaves (src/particulas-suaves.ts): el centro del cuadro y sus dos medios lados deshechos de la proyección (el
// punto del cuadro es lineal en ellos, en coordenadas homogéneas) y el radio en el marco del objeto.
varying vec4 vSuaveH0;
varying vec4 vSuaveHx;
varying vec4 vSuaveHy;
varying float vSuaveR;
#endif
void main() {
  vC = aColor;
  vBr = aBrillo;
  vSem = aSemilla;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Luz de la propia llama (bola de fuego en uFuego.xyz, en el espacio del objeto; w = intensidad × radio): dirección en la
  // vista y caída con la distancia (inversa del cuadrado suavizada al radio de la llama).
  vFuego = vec4(0.0);
  if (uFuego.w > 0.0) {
    vec3 dF = (modelViewMatrix * vec4(uFuego.xyz, 1.0)).xyz - mv.xyz;
    float dl = length(dF);
    vFuego = vec4(dl > 0.0001 ? normalize(dF) : vec3(0.0, 0.0, 1.0), uFuego.w * uFuego.w / (uFuego.w * uFuego.w + dl * dl));
  }
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aColor.a <= 0.002 ? 0.0 : aTam * uFoco / max(gl_Position.w, 0.0001);
  #ifdef SUAVE
  vec2 medio = gl_PointSize / uRes * gl_Position.w;
  vSuaveH0 = uSuaveInv * gl_Position;
  vSuaveHx = uSuaveInv * vec4(medio.x, 0.0, 0.0, 0.0);
  vSuaveHy = uSuaveInv * vec4(0.0, medio.y, 0.0, 0.0);
  vSuaveR = gl_PointSize > 0.0 ? length((vSuaveH0 + vSuaveHx).xyz / (vSuaveH0 + vSuaveHx).w - vSuaveH0.xyz / vSuaveH0.w) : 0.0;
  #endif
  vSol = vec3(0.0, 0.0, 1.0);
  if (uVolumen > 0.5 && gl_PointSize > 0.0) {
    // El sol en el espacio de la pantalla: se proyecta medio diámetro de la bocanada hacia él; lo que se desplaza en píxeles
    // respecto al radio en píxeles es la componente en el plano, y si se acerca a la cámara (w menor), le da de frente.
    vec4 c1 = projectionMatrix * (mv + modelViewMatrix * vec4(uSol.xyz * aTam * 0.5, 0.0));
    vec2 d = (c1.xy / c1.w - gl_Position.xy / gl_Position.w) * uRes * 0.5 / max(gl_PointSize * 0.5, 0.001);
    float l = min(length(d), 1.0);
    vec2 xy = length(d) > 0.0001 ? normalize(d) * l : vec2(0.0);
    vSol = vec3(xy, sqrt(max(0.0, 1.0 - l * l)) * (c1.w < gl_Position.w ? 1.0 : -1.0));
  }
}`;

const PART_FRAG = /* glsl */ `
uniform sampler2D uMapa;
uniform float uLuzPropia;
uniform float uVolumen;
uniform vec4 uSol;
uniform vec3 uFuegoColor;
uniform float uFuegoI;
varying vec4 vC;
varying vec3 vSol;
varying vec4 vFuego;
varying vec3 vBr;
varying float vSem;
uniform float uT;
${RUIDO_GLSL}
// Densidad de la bocanada (DENS_GLSL): grumos pequeños tipo coliflor como en las explosiones de referencia, docs:
// referencias/videos/us-space-force, 120–127 s.
${DENS_GLSL}
${SUAVE_GLSL}
#ifdef SUAVE
varying vec4 vSuaveH0;
varying vec4 vSuaveHx;
varying vec4 vSuaveHy;
varying float vSuaveR;
#endif
void main() {
  // Partículas suaves (src/particulas-suaves.ts): el punto del cuadro en 3D y su distancia al suelo, a la mesa o a la
  // fachada de detrás; antes que el ruido (donde da 0 no se calcula nada).
  float suave = 1.0;
  #ifdef SUAVE
  vec2 qs = gl_PointCoord * 2.0 - 1.0;
  vec4 hs = vSuaveH0 + qs.x * vSuaveHx - qs.y * vSuaveHy;
  suave = eeSuave(hs.xyz / hs.w, vSuaveR);
  if (suave <= 0.0) discard;
  #endif
  // Erosión junto a la superficie: los grumos de la bocanada se comen antes que su núcleo (borde de nube, no de regla).
  float ero = (1.0 - suave) * EE_EROSION;
  vec4 t = texture2D(uMapa, gl_PointCoord);
  float a = vC.a * max(t.a - ero, 0.0) * suave;
  vec3 c = vC.rgb * t.rgb;
  if (uVolumen > 0.5) {
    // Sombreado propio de cada bocanada (humo con volumen): normal de una esfera blanda más el relieve de los grumos de la
    // textura (gradiente de su alfa), luz de medio Lambert desde el sol de la escena; la cara en sombra, algo azulada (cielo).
    vec2 q0 = gl_PointCoord * 2.0 - 1.0;
    q0.y = -q0.y;
    // Cada bocanada gira a su modo (semilla) y el ruido evoluciona despacio: nada de discos repetidos.
    float ang = vSem * 6.2832 + uT * (vSem - 0.5) * 0.25;
    mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 q = rot * q0;
    float z = vSem * 37.0 + uT * 0.11;
    float d = eeDensHasta(q, z, 0.002 + ero);
    float de = d - ero;
    if (de <= 0.002) discard;
    // Relieve de los grumos (gradiente de la densidad) y autosombreado: densidad acumulada hacia el sol.
    vec2 ls = rot * vSol.xy;
    float e = 0.12;
    float gx = eeDens(q + vec2(e, 0.0), z) - d;
    float gy = eeDens(q + vec2(0.0, e), z) - d;
    vec3 n = normalize(vec3(q * 0.8 - vec2(gx, gy) * 2.2, sqrt(max(0.0, 1.0 - dot(q, q))) + 0.35));
    n.xy = n.xy * rot;
    float sombra = exp(-3.0 * eeDens(q + ls * 0.4, z));
    float dif = clamp((dot(n, normalize(vSol)) + 0.3) / 1.3, 0.0, 1.0) * mix(1.0, sombra, 0.75);
    vec3 luz = mix(vec3(0.22, 0.25, 0.32), vec3(2.6, 2.4, 2.05), pow(dif, 1.25));
    t = vec4(1.0, 1.0, 1.0, de);
    a = vC.a * de * suave;
    // Dispersión hacia delante (Henyey-Greenstein, g = 0,6): con el sol detrás del humo, el borde fino se enciende (filo
    // plateado de las fotos); el núcleo denso no, porque la luz no lo atraviesa.
    vec3 sl = normalize(vSol);
    float g = 0.6, cosT = -sl.z;
    float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5) * 0.08;
    luz += vec3(1.9, 1.7, 1.4) * hg * (1.0 - t.a) * 1.6;
    c = mix(vC.rgb * 0.86, vC.rgb * luz, uSol.w);
    // Luz de la llama: la cara del humo que mira al fuego se tiñe de naranja (R/B alto), con el mismo relieve de grumos.
    if (vFuego.w > 0.0) {
      vec3 fl = vFuego.xyz;
      float dF = clamp((dot(n, fl) + 0.45) / 1.45, 0.0, 1.0);
      c += vC.rgb * uFuegoColor * (uFuegoI * vFuego.w * (0.25 + 0.75 * dF));
    }
    // Luz de la llama calculada con la sombra de la nube (src/luz-nube.ts): suma, más en el núcleo denso; lo que pasa de
    // 1 va hacia el blanco conservando el tono (el núcleo encendido de las fotos), no recortado canal a canal.
    if (vBr.r > 0.0) {
      c += vBr * (0.6 + 0.4 * clamp(d * 1.5, 0.0, 1.0));
      float mc = max(c.r, max(c.g, c.b));
      if (mc > 1.0) c = mix(c / mc, vec3(1.0), clamp((mc - 1.0) / (mc + 1.5), 0.0, 1.0));
    }
    // Densidad de Beer-Lambert: el núcleo se cierra (humo espeso, opaco) y el borde queda ralo, sin el halo lechoso.
    a = 1.0 - exp(-a * 2.4);
  }
  vec3 srgb = linearToOutputTexel(vec4(c, 1.0)).rgb;
  gl_FragColor = uLuzPropia > 0.5 ? vec4(srgb * a, a * 0.8) : vec4(srgb, a);
  #ifdef EMISION_MARCA
  // Pase de marca (src/luz-piezas3d.ts, solo con luz propia: fuego, bola de explosión): emisión clara → alfa 250 (MIN).
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * dot(srgb, vec3(0.2126, 0.7152, 0.0722)) >= 0.2 ? 250.0 / 255.0 : 1.0);
  #endif
}`;

// ── Piezas de efecto ────────────────────────────────────────────────────────────

/**
 * Mezcla de «luz propia»: el sombreador da el color ya multiplicado por su alfa y una opacidad menor que ese peso, de
 * modo que suma luz y sólo tapa un poco el fondo. Se lee igual de día (naranja sobre beis) que de noche (resplandor).
 */
export const MEZCLA_LUZ = {blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendEquation: THREE.AddEquation} as const;

/**
 * Tubo de estela a lo largo de una trayectoria f(u), u ∈ [0, 1] = tiempo de vuelo normalizado (no longitud de arco):
 * así la edad del humo de cada tramo sale exacta aunque la velocidad cambie (lenta en el apogeo de un arco balístico).
 * Los marcos se transportan en paralelo (sin giros bruscos cuando la trayectoria pasa por la vertical).
 */
const geoEstela = (f: (u: number) => THREE.Vector3, n = 180, lados = 9) => {
  const pos: number[] = [];
  const rad: number[] = [];
  const us: number[] = [];
  const idx: number[] = [];
  let normal: THREE.Vector3 | null = null;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const c = f(u);
    const tg = f(Math.min(1, u + 0.5 / n)).sub(f(Math.max(0, u - 0.5 / n))).normalize();
    if (!normal) {
      const ref = Math.abs(tg.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      normal = new THREE.Vector3().crossVectors(tg, ref).normalize();
    } else {
      normal.addScaledVector(tg, -normal.dot(tg)).normalize();
    }
    const bin = new THREE.Vector3().crossVectors(tg, normal).normalize();
    for (let k = 0; k < lados; k++) {
      const a = (k / lados) * Math.PI * 2;
      const r = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
      pos.push(c.x, c.y, c.z);
      rad.push(r.x, r.y, r.z);
      us.push(u);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < lados; k++) {
    const a = i * lados + k;
    const b = i * lados + ((k + 1) % lados);
    const c = a + lados;
    const d = b + lados;
    idx.push(a, b, d, a, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aRadial', new THREE.Float32BufferAttribute(rad, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(rad, 3));
  geo.setAttribute('aU', new THREE.Float32BufferAttribute(us, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  if (geo.boundingSphere) geo.boundingSphere.radius *= 4; // el humo se abre y deriva
  return geo;
};

export type OpcionesEstela = {
  color: string; colorViejo?: string; op: number; r0: number; crece: number; vida: number; entrada?: number;
  aditiva?: boolean; borde?: number; luz?: number; viento?: THREE.Vector3; dur: number;
  /** Radio mínimo en píxeles de pantalla. */
  minPx?: number;
  /** Grumos de ruido en la densidad (0 = tubo liso; por defecto 1 en el humo y 0,4 en el fuego). */
  grumos?: number;
};
const matEstela = (o: OpcionesEstela) => new THREE.ShaderMaterial({
  vertexShader: ESTELA_VERT, fragmentShader: ESTELA_FRAG, transparent: true, depthWrite: false,
  ...(o.aditiva ? MEZCLA_LUZ : {blending: THREE.NormalBlending}),
  uniforms: {uLuzPropia: {value: o.aditiva ? 1 : 0},
    uCabeza: {value: 0}, uDur: {value: o.dur}, uExtra: {value: 0}, uR0: {value: o.r0}, uCrece: {value: o.crece},
    uViento: {value: o.viento ?? new THREE.Vector3()}, uColor: {value: lin(o.color)},
    uColorViejo: {value: lin(o.colorViejo ?? o.color)}, uOp: {value: o.op}, uVida: {value: o.vida},
    uEntrada: {value: o.entrada ?? 0.0001}, uBorde: {value: o.borde ?? 1.2}, uLuz: {value: o.luz ?? 0},
    uFoco: FOCO_PARTICULAS, uMinPx: {value: o.minPx ?? 0}, uT: TIEMPO_PARTICULAS, uGrumos: {value: o.grumos ?? (o.aditiva ? 0.4 : 1)},
  },
});

/** Tubo de estela listo para añadir (src/efectos-lanzamiento.ts): trayectoria f(u) en tiempo de vuelo normalizado. */
export const trazaEstela = (f: (u: number) => THREE.Vector3, o: OpcionesEstela) => {
  const m = new THREE.Mesh(geoEstela(f, 240, 12), matEstela(o));
  m.frustumCulled = false;
  return m;
};

/** Sistema de partículas calculado en la CPU (pocos cientos): cada una es función de su índice y del tiempo. */
type Particula = {p: THREE.Vector3; tam: number; c: THREE.Color; a: number; g?: THREE.Color};
/**
 * Sol de las bocanadas de humo y polvo (sombreado propio): dirección hacia el sol en el marco local (x este, y norte, z arriba)
 * y en w la fuerza del sombreado (1 de día, menos de noche). Lo fija quien pinta (src/capa-ataques.ts) con el sol de la escena.
 */
const _sol0 = POS_SOL.clone().normalize();
export const SOL_PARTICULAS = {value: new THREE.Vector4(_sol0.x, _sol0.y, _sol0.z, 1)};

/**
 * Sistema de partículas. `volumen`: cada bocanada se sombrea como un volumen (cara al sol clara, la otra oscura); por defecto,
 * las de humo (textura de bocanada) que no son luz propia.
 */
export const particulas = (n: number, textura: THREE.Texture, luz: boolean, volumen = !luz && textura === texBocanada()) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aTam', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
  geo.setAttribute('aSemilla', new THREE.Float32BufferAttribute(Float32Array.from({length: n}, (_, i) => azar(i, 77)), 1));
  // Luz que suma cada bocanada (la llama, con la sombra de la nube: src/luz-nube.ts); 0 si su efecto no la calcula.
  geo.setAttribute('aBrillo', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  const mat = new THREE.ShaderMaterial({
    vertexShader: PART_VERT, fragmentShader: PART_FRAG, transparent: true, depthWrite: false,
    ...(luz ? MEZCLA_LUZ : {blending: THREE.NormalBlending}),
    uniforms: {uFoco: FOCO_PARTICULAS, uMapa: {value: textura}, uLuzPropia: {value: luz ? 1 : 0}, uVolumen: {value: volumen ? 1 : 0},
      uSol: SOL_PARTICULAS, uRes: RESOLUCION, uFuego: {value: new THREE.Vector4()}, uFuegoColor: {value: new THREE.Color('#FF8A3A')},
      uFuegoI: {value: 0}, uT: TIEMPO_PARTICULAS},
  });
  const puntos = new THREE.Points(geo, mat);
  // Se funde con el suelo, la mesa o las fachadas que declare su efecto (src/particulas-suaves.ts).
  suavizarParticulas(puntos, mat);
  /** Ilumina el humo con la llama: centro (espacio del objeto), radio de alcance e intensidad (0 apaga). */
  const fuego = (centro: THREE.Vector3 | null, radio: number, intensidad: number) => {
    const u = mat.uniforms;
    if (centro) u.uFuego.value.set(centro.x, centro.y, centro.z, intensidad > 0 ? radio : 0);
    else u.uFuego.value.w = 0;
    u.uFuegoI.value = Math.max(0, intensidad);
  };
  puntos.frustumCulled = false;
  const q: Particula = {p: new THREE.Vector3(), tam: 0, c: new THREE.Color(), a: 0};
  let todas: Required<Particula>[] | null = null;
  /**
   * Rellena las partículas. `luz`, tras rellenarlas todas: la luz de la nube entera (src/luz-nube.ts), que puede cambiar
   * c y escribe en g la luz que suma cada una.
   */
  const fijar = (f: (i: number, q: Particula) => void, luz?: (P: Required<Particula>[]) => void) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const tam = geo.attributes.aTam as THREE.BufferAttribute;
    const col = geo.attributes.aColor as THREE.BufferAttribute;
    const bri = geo.attributes.aBrillo as THREE.BufferAttribute;
    if (luz) {
      todas ??= Array.from({length: n}, () => ({p: new THREE.Vector3(), tam: 0, c: new THREE.Color(), a: 0, g: new THREE.Color()}));
      for (let i = 0; i < n; i++) {
        const x = todas[i];
        x.a = 0;
        x.tam = 0;
        x.g.setRGB(0, 0, 0);
        f(i, x);
      }
      luz(todas);
    }
    for (let i = 0; i < n; i++) {
      const x = todas && luz ? todas[i] : q;
      if (!luz) {
        q.a = 0;
        q.tam = 0;
        f(i, q);
      }
      pos.setXYZ(i, x.p.x, x.p.y, x.p.z);
      tam.setX(i, x.tam);
      col.setXYZW(i, x.c.r, x.c.g, x.c.b, clamp01(x.a));
      if (luz) bri.setXYZ(i, x.g!.r, x.g!.g, x.g!.b);
    }
    pos.needsUpdate = tam.needsUpdate = col.needsUpdate = true;
    if (luz) bri.needsUpdate = true;
  };
  return {puntos, fijar, fuego};
};

/**
 * Destello: una sola partícula de luz propia (halo o anillo) que mira siempre a la cámara. fijar(posición en el marco
 * de su grupo, diámetro en unidades de mundo, opacidad). Con luz = false se mezcla normal (tiñe el fondo claro).
 */
export const destello = (color: string, textura: THREE.Texture = texHalo(), sinProfundidad = false, luz = true) => {
  const p = particulas(1, textura, luz);
  // Pegado al suelo, el halo se cortaba en recta contra el plano del mapa: sin prueba de profundidad es luz encima.
  if (sinProfundidad) (p.puntos.material as THREE.Material).depthTest = false;
  const c = lin(color);
  const en = new THREE.Vector3();
  let tam = 0;
  let op = 0;
  const fijar = (pos: THREE.Vector3 | null, diametro: number, opacidad: number) => {
    if (pos) en.copy(pos);
    tam = diametro;
    op = opacidad;
    p.fijar((_, q) => {
      q.p.copy(en);
      q.tam = tam;
      q.c.copy(c);
      q.a = op;
    });
  };
  return {obj: p.puntos, fijar};
};

/** Penacho de escape: dos conos aditivos (núcleo blanco corto y llama naranja larga), de z = 0 a z = −1. */
export const penacho = (caliente: string, tibio: string, diamantes = 0.35) => {
  const g = new THREE.Group();
  const capas: THREE.ShaderMaterial[] = [];
  for (const [rBoca, rFin, largo, op] of [[1, 2.4, 1, 0.75], [0.7, 1.1, 0.45, 1.0]] as const) {
    const geo = new THREE.CylinderGeometry(rBoca, rFin, 1, 24, 40, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    // Llama incandescente con turbulencia (src/llama-incandescente.ts): borde deshilachado, color por temperatura y
    // parpadeo de banda ancha; el núcleo casi recto, la llama exterior en jirones.
    const nucleo = largo < 1;
    const m = new THREE.ShaderMaterial({
      vertexShader: LLAMA_VERT, fragmentShader: LLAMA_FRAG, transparent: true, depthWrite: false,
      ...MEZCLA_LUZ, side: THREE.DoubleSide, defines: {LLAMA_VISTA: ''},
      uniforms: {uT: {value: 0}, uOp: {value: op}, uDiamantes: {value: nucleo ? diamantes : 0}, uCaida: {value: nucleo ? 2.4 : 1.9},
        uEntrada: {value: 0.04}, uRuga: {value: nucleo ? 0.4 : 1.0}, uOjo: {value: new THREE.Vector3()},
        uCaliente: {value: lin(nucleo ? '#FFFFFF' : caliente)}, uTibio: {value: lin(nucleo ? caliente : tibio)},
        uFrio: {value: lin(tibio).lerp(lin('#B8340E'), nucleo ? 0.2 : 0.5)}},
    });
    m.userData.op = op;
    const o = new THREE.Mesh(geo, m);
    o.scale.z = largo;
    o.userData.largo = largo;
    o.frustumCulled = false;
    g.add(o);
    capas.push(m);
  }
  /** r: radio en la tobera; largo: del penacho; ancho: factor de apertura; op: intensidad. */
  const fijar = (t: number, r: number, largo: number, ancho: number, op: number) => {
    g.visible = op > 0.01;
    g.children.forEach((o, k) => {
      o.scale.set(r * (k ? 1 : ancho), r * (k ? 1 : ancho), largo * (o.userData.largo as number));
      const m = capas[k];
      m.uniforms.uT.value = t;
      m.uniforms.uOp.value = (m.userData.op as number) * op;
    });
  };
  return {grupo: g, fijar};
};

/**
 * Cinta plana en el suelo (traza discontinua del vuelo), revelada hasta la cabeza. Ancho en mundo con un mínimo de
 * 4,4 px (el sombreador abre la cinta hacia los lados: aLado es la normal en el suelo).
 */
const TRAZA_VERT = /* glsl */ `
attribute float aU;
attribute vec3 aLado;
uniform float uAncho;
uniform float uFoco;
uniform float uMinPx;
varying float vU;
void main() {
  vU = aU;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  float medio = max(uAncho * 0.5, uMinPx * max(c.w, 0.0) / uFoco);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aLado * medio, 1.0);
}`;
const TRAZA_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uCabeza;
uniform float uOp;
uniform float uPaso;
varying float vU;
void main() {
  if (vU > uCabeza) discard;
  if (fract(vU * uPaso) > 0.55) discard;
  gl_FragColor = vec4(uColor, uOp);
  #include <colorspace_fragment>
}`;
const trazaSuelo = (f: (u: number) => THREE.Vector3, ancho: number, color: string, largo: number) => {
  const n = 200;
  const pos: number[] = [];
  const lado: number[] = [];
  const us: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = f(u).setZ(0);
    const b = f(Math.min(1, u + 1 / n)).setZ(0);
    if (i === n) b.copy(a).add(a.clone().sub(f(u - 1 / n).setZ(0)));
    const d = b.sub(a).normalize();
    pos.push(a.x, a.y, 0, a.x, a.y, 0);
    lado.push(-d.y, d.x, 0, d.y, -d.x, 0);
    us.push(u, u);
    if (i < n) idx.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aLado', new THREE.Float32BufferAttribute(lado, 3));
  geo.setAttribute('aU', new THREE.Float32BufferAttribute(us, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    vertexShader: TRAZA_VERT, fragmentShader: TRAZA_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {uColor: {value: lin(color)}, uCabeza: {value: 0}, uOp: {value: 0.95}, uPaso: {value: largo / (ancho * 7)},
      uAncho: {value: ancho}, uFoco: FOCO_PARTICULAS, uMinPx: {value: 2.2}},
  });
  const o = new THREE.Mesh(geo, mat);
  o.position.z = ancho * 0.05;
  o.renderOrder = -2;
  o.frustumCulled = false;
  return o;
};

// ── Trayectorias ────────────────────────────────────────────────────────────────

/**
 * Arco balístico: avance horizontal uniforme y altura parabólica en el tiempo (la cabeza frena en el apogeo y cae
 * acelerando), con la altura del apogeo dada.
 */
export const trayectoriaBalistica = (desde: THREE.Vector3, hasta: THREE.Vector3, apogeo: number) => (u: number) =>
  new THREE.Vector3().lerpVectors(desde, hasta, u).setZ(desde.z + (hasta.z - desde.z) * u + 4 * apogeo * u * (1 - u));

/**
 * Misil de crucero: a ras de suelo (altura constante y baja) por los puntos de paso, con subida tras el lanzamiento y,
 * al final, el «pop-up» (sube y pica sobre el blanco). Velocidad constante (longitud de arco).
 */
export const trayectoriaCrucero = (puntos: THREE.Vector3[], altura: number, popUp = altura * 3) => {
  const curva = new THREE.CatmullRomCurve3(puntos.map((p) => p.clone().setZ(0)), false, 'centripetal');
  return (u: number) => {
    const p = curva.getPointAt(clamp01(u));
    const subida = suave(0, 0.06, u);
    const pico = Math.sin(Math.PI * clamp01((u - 0.88) / 0.12)) * popUp * (u < 0.97 ? 1 : 0.6);
    const picado = u > 0.95 ? 1 - suave(0.95, 1, u) : 1;
    p.z = (altura * subida + pico) * picado;
    return p;
  };
};

/**
 * Interceptor: sale de la boca hacia `dir` (casi vertical) y curva hasta el punto de encuentro, al que llega desde
 * abajo (Bézier cúbica). Acelera en la fase de empuje: avance s = u^1,35.
 */
export const trayectoriaInterceptor = (boca: THREE.Vector3, dir: THREE.Vector3, encuentro: THREE.Vector3) => {
  const d = boca.distanceTo(encuentro);
  const p1 = boca.clone().addScaledVector(dir.clone().normalize(), d * 0.5);
  const horiz = encuentro.clone().sub(boca).setZ(0);
  const p2 = encuentro.clone().addScaledVector(horiz, -0.18).add(new THREE.Vector3(0, 0, -d * 0.22));
  const c = new THREE.CubicBezierCurve3(boca.clone(), p1, p2, encuentro.clone());
  return (u: number) => c.getPointAt(Math.pow(clamp01(u), 1.35));
};

// ── Misil en vuelo ──────────────────────────────────────────────────────────────

export type OpcionesVuelo = {
  trayectoria: (u: number) => THREE.Vector3;
  inicio: number;
  duracion: number;
  /** 'ataque' (cohete, balístico, crucero) o 'defensa' (interceptor). */
  papel: 'ataque' | 'defensa';
  /** Largo del misil en unidades de mundo (el resto del efecto escala con él). */
  escala: number;
  /** Largo real del proyectil (m, su ficha). Con él, el modelo se dibuja a escala real (docs/ESCALA-REAL.md) y solo el
   * rastro, el resplandor y la estrella de la cabeza (el «icono» del misil) conservan su tamaño legible en pantalla. */
  largoReal?: number;
  /** Fracción del vuelo a la que se corta (intercepción). 1 = llega al final. */
  fin?: number;
  /** Modelo de la cabeza (morro hacia +y). Por defecto, un cohete genérico. */
  modelo?: THREE.Object3D;
  /** Color del bloque que dispara: pinta la traza discontinua en el suelo. */
  bloque?: string;
  /** Cuánto dura el humo (s). */
  vidaHumo?: number;
  viento?: THREE.Vector3;
  /** Opacidad de la línea fina del arco completo (0 = sin ella). */
  arco?: number;
};

/** Cohete genérico (Grad/Qassam o misil balístico simplificado): cuerpo claro, ojiva oscura, cuatro aletas. */
const coheteGenerico = () => {
  const g = new THREE.Group();
  const cuerpo = new THREE.LatheGeometry([[0, 0.05], [0.05, 0.06], [0.8, 0.06], [0.93, 0.035], [1, 0.002]]
    .map(([y, r]) => new THREE.Vector2(r, y)), 10);
  g.add(new THREE.Mesh(cuerpo, new THREE.MeshStandardMaterial({color: '#B9B3A6', roughness: 0.7, flatShading: true})));
  for (let k = 0; k < 4; k++) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.14, 0.09), new THREE.MeshStandardMaterial({color: '#6B665C'}));
    a.position.set(Math.cos((k * Math.PI) / 2) * 0.09, 0.07, Math.sin((k * Math.PI) / 2) * 0.09);
    a.rotation.y = -(k * Math.PI) / 2;
    g.add(a);
  }
  return g;
};

/** Cohete genérico (Grad/Qassam simplificado): 3 m, estimado (Qassam-2 ≈ 1,8–2,3 m; Grad 9M22 2,87 m; ±50 %). */
export const LARGO_COHETE_GENERICO = 3;
/** Interceptor Tamir: ≈ 3 m de largo y 160 mm de diámetro (Rafael; Wikipedia «Iron Dome»), estimado ±10 %. */
export const LARGO_TAMIR = 3;

export const vueloMisil = (o: OpcionesVuelo): Efecto => {
  const grupo = new THREE.Group();
  const pal = o.papel === 'ataque' ? PALETA_ATAQUE.ataque : PALETA_ATAQUE.defensa;
  const e = o.escala;
  const fin = o.fin ?? 1;
  const f = o.trayectoria;
  const geo = geoEstela(f, 200, 9);
  // Humo: se abre con la raíz de la edad y deriva con el viento; se borra en ~vida s.
  const vida = o.vidaHumo ?? (o.papel === 'ataque' ? 6 : 4.5);
  const humo = new THREE.Mesh(geo, matEstela({color: o.papel === 'ataque' ? '#F4EEE4' : '#F7FBFD', colorViejo: pal.humo,
    op: o.papel === 'ataque' ? 0.95 : 0.9, r0: e * 0.09, crece: e * 0.42, vida, entrada: 0.15, borde: 1.3, luz: 1,
    viento: o.viento, dur: o.duracion, minPx: 7}));
  // Rastro caliente: luz propia, del blanco de la tobera al color del papel (el «trazo de fuego» de las fotos
  // nocturnas). Es lo que distingue a simple vista el atacante (naranja) del interceptor (cian). Todos los anchos
  // tienen un mínimo en píxeles de pantalla (radio): a escala de país el mundo se quedaba en rayas de medio píxel.
  // Núcleo de ≥ 4 px, resplandor de luz de ~20 px junto a la cabeza.
  const fuego = new THREE.Mesh(geo, matEstela({color: pal.nucleo, colorViejo: pal.brillo, op: 1, r0: e * 0.03,
    crece: e * 0.02, vida: o.papel === 'ataque' ? 1.8 : 1.4, aditiva: true, borde: 0.4, dur: o.duracion, minPx: 2.2}));
  const resplandor = new THREE.Mesh(geo, matEstela({color: pal.brillo, op: 0.8, r0: e * 0.09, crece: e * 0.03,
    vida: o.papel === 'ataque' ? 2.4 : 2, aditiva: true, borde: 1.6, dur: o.duracion, minPx: 10}));
  // Arco: trazo persistente y saturado del color del papel (≥ 3,6 px), para que la trayectoria entera se lea en el
  // mapa, con un halo blando de color (~13 px) que se va apagando en unos segundos.
  const opArco = o.arco ?? 0.95;
  const arco = new THREE.Mesh(geo, matEstela({color: pal.linea, op: opArco, r0: e * 0.018, crece: 0,
    vida: 1e6, borde: 0, dur: o.duracion, minPx: 1.8, grumos: 0}));
  const aura = new THREE.Mesh(geo, matEstela({color: pal.brillo, op: 0.32 * opArco, r0: e * 0.06, crece: 0,
    vida: o.papel === 'ataque' ? 7 : 5, borde: 1.3, dur: o.duracion, minPx: 6.5, grumos: 0}));
  arco.visible = aura.visible = opArco > 0;
  for (const m of [aura, arco, humo, resplandor, fuego]) {
    m.frustumCulled = false;
    grupo.add(m);
  }
  const cabeza = new THREE.Group();
  const modelo = o.modelo ?? coheteGenerico();
  // Largo real del proyectil (m): el pedido, el que trae el modelo (ficha del catálogo, Tamir) o el del cohete genérico.
  const largoReal = o.largoReal ?? (modelo.userData.largoReal as number | undefined) ?? (o.modelo ? undefined : LARGO_COHETE_GENERICO);
  const escalaModelo = modelo.scale.clone();
  modelo.scale.multiplyScalar(e);
  cabeza.add(modelo);
  const llama = penacho(pal.nucleo, pal.brillo, 0.2);
  llama.grupo.rotation.x = -Math.PI / 2; // el penacho (eje −z) pasa a −y: la cola, en el marco del misil
  cabeza.add(llama.grupo);
  // Cabeza: mancha de color (mezcla normal, se ve sobre el beis), halo de luz y destello en estrella.
  const tinte = destello(pal.brillo, texHalo(), false, false);
  const halo = destello(pal.brillo);
  const estrella = destello(pal.nucleo, texEstrella());
  cabeza.add(tinte.obj, halo.obj, estrella.obj);
  grupo.add(cabeza);
  const traza = o.bloque ? trazaSuelo(f, e * 0.1, intenso(o.bloque), f(0).distanceTo(f(1))) : null;
  if (traza) grupo.add(traza);
  // Sombra de la cabeza en el suelo (lee la altura del vuelo).
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: texHalo(), color: '#000000',
    transparent: true, opacity: 0.45, depthWrite: false}));
  if (o.bloque) grupo.add(sombra);
  const q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const u = (t - o.inicio) / o.duracion;
    grupo.visible = u > 0;
    if (u <= 0) return;
    const uc = Math.min(u, fin);
    const extra = Math.max(0, (u - fin) * o.duracion);
    for (const m of [aura, arco, humo, resplandor, fuego]) {
      const un = (m.material as THREE.ShaderMaterial).uniforms;
      un.uCabeza.value = uc;
      un.uExtra.value = extra;
    }
    // El arco se borra en unos segundos tras el final del vuelo.
    (arco.material as THREE.ShaderMaterial).uniforms.uOp.value = opArco * Math.exp(-extra / 5);
    const vuela = u < fin;
    cabeza.visible = vuela;
    if (traza) (traza.material as THREE.ShaderMaterial).uniforms.uCabeza.value = uc;
    if (traza) (traza.material as THREE.ShaderMaterial).uniforms.uOp.value = 0.95 * Math.exp(-extra / 6);
    sombra.visible = vuela;
    if (!vuela) return;
    const p = f(uc);
    const tg = f(Math.min(1, uc + 0.004)).sub(f(Math.max(0, uc - 0.004))).normalize();
    cabeza.position.copy(p);
    cabeza.quaternion.copy(q.setFromUnitVectors(Y, tg));
    // Tamaño en pantalla: el misil mide 30–42 px a cualquier zoom (con PANTALLA); si no, su largo de mundo.
    const upx = unidadesPorPx(grupo, p);
    const L = upx > 0 ? Math.min(Math.max(e, 30 * upx), 42 * upx) : e;
    // Escala real: el cuerpo mide lo que su ficha; la llama, a su medida. El halo y la estrella siguen siendo el icono.
    const Lm = largoReal !== undefined && !ESCALA_PIEZAS.noAEscala ? largoReal : L;
    modelo.scale.copy(escalaModelo).multiplyScalar(Lm);
    const parpadeo = 0.85 + 0.15 * Math.sin(t * 57) * Math.sin(t * 31);
    llama.fijar(t, Lm * 0.07, Lm * 0.9 * parpadeo, 1, 1);
    tinte.fijar(new THREE.Vector3(0, -L * 0.1, 0), L * 1.9, 0.6);
    halo.fijar(new THREE.Vector3(0, -L * 0.05, 0), L * 2 * parpadeo, 1);
    estrella.fijar(new THREE.Vector3(0, -L * 0.02, 0), L * 2.2 * (0.9 + 0.1 * parpadeo), 1);
    // Sombra de la cabeza: bajo ella en el suelo (20–32 px), más grande y tenue cuanto más alto vuela.
    const us = unidadesPorPx(grupo, new THREE.Vector3(p.x, p.y, 0));
    const alto = us > 0 ? p.z / us : p.z / (e * 0.05); // altura en píxeles (aprox.)
    const base = us > 0 ? Math.max(e * 0.5, Math.min(20 + alto * 0.04, 32) * us) : e * 0.5;
    sombra.position.set(p.x, p.y, base * 0.04);
    sombra.scale.set(base, base, 1);
    (sombra.material as THREE.MeshBasicMaterial).opacity = Math.max(0.32, 0.55 / (1 + alto / 400));
    // En pantalla (MISILES_PANTALLA): la cabeza (el icono de 30–42 px) y el arco que ya ha dibujado hasta ella.
    if (PANTALLA.activa) {
      const traza: [number, number][] = [];
      for (let i = 0; i <= 32; i++) {
        const q = enPantalla(grupo, f((uc * i) / 32));
        if (q) traza.push(q);
      }
      const c = enPantalla(grupo, p);
      if (c && traza.length >= 2) {
        const rx = 21 / RESOLUCION.value.x, ry = 21 / RESOLUCION.value.y;
        MISILES_PANTALLA.push({nombre: o.papel === 'ataque' ? 'misil' : 'interceptor', caja: [c[0] - rx, c[1] - ry, c[0] + rx, c[1] + ry], traza});
      }
    }
  };
  return {grupo, actualizar, liberar: () => liberar(grupo)};
};

// ── Impacto ─────────────────────────────────────────────────────────────────────

/**
 * Impacto en el suelo: destello (0,1 s), bola de fuego que crece y se apaga (0,8 s), onda de choque en el suelo que se
 * abre y se desvanece (1,2 s), chispas y cascotes en parábola, columna de humo que sube y huella oscura que se queda.
 * `escala` = radio final de la onda de choque.
 */
/** Presupuesto de partículas de cada impacto (la prueba de partículas lo comprueba). */
export const N_HUMO_IMPACTO = 90;
/** Bocanadas del humo de la intercepción: un volumen lleno (no una cáscara de bolas) que se expande y deriva. */
export const N_HUMO_INTERCEPCION = 80;
export const N_POLVO_IMPACTO = 36;
export const N_CASCOTES_IMPACTO = 30;

/**
 * Radio de la onda de un impacto en pantalla: al menos 60 px (se lee en un plano de país, zoom 4–6) y como mucho
 * IMPACTO_MAX_PX (23-12, reel «ataque» 9:16 t10–14: la cabeza de un Kheibar Shekan sobre Tel Aviv salía con su radio de mundo,
 * largo del misil × 1,5 = 108 km, y su hongo de humo negro subía ~150 km, 400 px de un cuadro de 1080: tapaba las
 * intercepciones del plano y se leía como su humo. Una cabeza de ~500 kg levanta una columna de pocos km; con el mínimo de
 * lectura ya se lee como impacto). Prueba: scripts/prueba-particulas.mjs.
 */
export const IMPACTO_MIN_PX = 60;
export const IMPACTO_MAX_PX = 90;

export const impacto = (en: THREE.Vector3, inicio: number, escala0: number): Efecto => {
  const grupo = new THREE.Group();
  // Radio de la onda: el de mundo, entre IMPACTO_MIN_PX y IMPACTO_MAX_PX en pantalla.
  let escala = escala0;
  grupo.position.copy(en);
  // El suelo bajo el impacto (z = 0 del grupo): el humo y el polvo se funden con él (src/particulas-suaves.ts).
  declararSuelo(grupo, 0);
  const pal = PALETA_ATAQUE.impacto;
  const luz = destello(pal.destello, texHalo(), true);
  // Mancha de color bajo el destello (mezcla normal): sin ella el blanco se perdía sobre la tierra clara.
  const tinte = destello(pal.fuego, texHalo(), true, false);
  grupo.add(tinte.obj, luz.obj);
  // Huella: mancha parda en el suelo.
  const huella = new THREE.Mesh(new THREE.CircleGeometry(escala * 0.35, 32), new THREE.MeshBasicMaterial({map: texHalo(),
    color: pal.huella, transparent: true, opacity: 0, depthWrite: false}));
  huella.position.z = escala * 0.004;
  grupo.add(huella);
  // Onda de choque: anillo plano con filo nítido por fuera y degradado por dentro.
  const onda = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uOp; varying vec2 vP;
      void main(){ float r = length(vP); float a = uOp * smoothstep(0.82, 0.985, r) * (1.0 - smoothstep(0.985, 1.0, r));
      gl_FragColor = vec4(uColor, a);
      #include <colorspace_fragment>
      }`,
    uniforms: {uColor: {value: lin(pal.anillo)}, uOp: {value: 0}},
  }));
  onda.position.z = escala * 0.006;
  grupo.add(onda);
  // Bola de fuego (partículas aditivas) y humo (bocanadas).
  const fuego = particulas(40, texHalo(), true);
  // Humo: la bola de fuego se convierte en humo negro que sube en hongo (empuje térmico) y deriva con el viento; onda de
  // polvo pardo a ras de suelo; cascotes oscuros en parábola (gravedad real, 9,8 m/s² escalada al radio).
  const humo = particulas(N_HUMO_IMPACTO, texBocanada(), false);
  const polvo = particulas(N_POLVO_IMPACTO, texBocanada(), false);
  const cascotes = particulas(N_CASCOTES_IMPACTO, texHalo(), false);
  const chispas = particulas(50, texHalo(), true);
  grupo.add(polvo.puntos, humo.puntos, cascotes.puntos, fuego.puntos, chispas.puntos);
  (fuego.puntos.material as THREE.Material).depthTest = false;
  fuego.puntos.renderOrder = 2;
  luz.obj.renderOrder = 3;
  const cFuego = lin(pal.fuego);
  const cCaliente = lin(pal.destello);
  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const s = t - inicio;
    grupo.visible = s > 0;
    if (s <= 0) return;
    const upp = unidadesPorPx(grupo, new THREE.Vector3());
    escala = upp > 0 ? Math.min(Math.max(escala0, IMPACTO_MIN_PX * upp), IMPACTO_MAX_PX * upp) : escala0;
    huella.scale.setScalar(escala / escala0);
    const a = (s < 0.04 ? s / 0.04 : Math.exp(-(s - 0.04) / 0.18));
    tinte.fijar(new THREE.Vector3(0, 0, escala * 0.08), escala * (0.9 + 0.6 * clamp01(s / 0.3)),
      0.75 * (s < 0.04 ? s / 0.04 : Math.exp(-(s - 0.04) / 0.6)));
    luz.fijar(new THREE.Vector3(0, 0, escala * 0.12), escala * (0.8 + 0.6 * clamp01(s / 0.15)), a);
    const ro = escala * (1 - Math.exp(-s / 0.32));
    onda.scale.set(ro, ro, 1);
    (onda.material as THREE.ShaderMaterial).uniforms.uOp.value = 0.95 * (1 - suave(0.2, 1.6, s));
    (huella.material as THREE.MeshBasicMaterial).opacity = 0.55 * suave(0.05, 0.6, s);
    fuego.fijar((i, q) => {
      const v = escala * (0.08 + 0.18 * azar(i, 1));
      const az = azar(i, 2) * Math.PI * 2;
      const el = azar(i, 3) * 1.2;
      const d = v * (1 - Math.exp(-s / 0.25));
      q.p.set(Math.cos(az) * Math.cos(el) * d, Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d + escala * 0.06 + s * escala * 0.08);
      q.tam = escala * (0.12 + 0.12 * azar(i, 4)) * (0.6 + suave(0, 0.3, s));
      q.c.copy(cCaliente).lerp(cFuego, suave(0.05, 0.4, s));
      q.a = 0.9 * Math.exp(-s / (0.35 + 0.25 * azar(i, 5)));
    });
    // La bola de fuego y las brasas iluminan su propio humo (naranja por debajo), que se apaga con la llama.
    humo.fuego(new THREE.Vector3(0, 0, escala * 0.1), escala * 0.45, 3.2 * Math.max(a, 0.35 * Math.exp(-s / 2.5)));
    polvo.fuego(new THREE.Vector3(0, 0, escala * 0.1), escala * 0.6, 1.6 * a);
    humo.fijar((i, q) => {
      // Nacen dentro de la bola de fuego (0,1–0,7 s): las primeras, todavía incandescentes, pasan de naranja a negro.
      const nace = 0.1 + azar(i, 1) * 0.6;
      const e = s - nace;
      if (e <= 0) return;
      const az = azar(i, 2) * Math.PI * 2;
      // Hongo: el tallo sube y la cabeza se abre (más radio arriba); la cabeza se frena (τ = 2,2 s) y se ensancha.
      const cabeza = azar(i, 3) > 0.35;
      const sube = escala * (cabeza ? 0.9 + 0.5 * azar(i, 4) : 0.25 + 0.55 * azar(i, 4)) * (1 - Math.exp(-e / 2.2));
      const rr = escala * (cabeza ? 0.18 + 0.32 * Math.sqrt(azar(i, 5)) * suave(0, 3, e) : 0.08 + 0.06 * azar(i, 5)) * (1 + e * 0.12);
      // Deriva con el viento (más arriba, más deriva) y remolinos lentos que deshacen la forma.
      const deriva = escala * 0.045 * e * (0.5 + sube / escala);
      const remolino = escala * 0.05 * Math.sin(e * 0.9 + azar(i, 6) * 6.28);
      q.p.set(Math.cos(az) * rr + deriva + remolino, Math.sin(az) * rr + remolino * 0.6, escala * 0.06 + sube);
      q.tam = escala * (0.24 + 0.07 * e) * (0.7 + 0.6 * azar(i, 7));
      // Lineal: casi negro (0,03) al nacer; gris pardo (0,16) al enfriarse y diluirse; la llama tiñe las jóvenes.
      const g = (0.045 + 0.14 * suave(0.5, 9, e)) * (0.8 + 0.4 * azar(i, 8));
      q.c.setRGB(g * 1.05, g, g * 0.92).lerp(cFuego, 0.85 * Math.exp(-e / 0.18));
      q.a = 0.7 * suave(0, 0.2, e) * Math.exp(-e / 6);
    });
    polvo.fijar((i, q) => {
      // Onda de polvo: sale con la onda de choque (v ≈ escala / 0,35 s), se frena por arrastre y se asienta.
      const e = s - 0.03 - 0.12 * azar(i, 1);
      if (e <= 0) return;
      const az = (i + azar(i, 2) * 0.7) / N_POLVO_IMPACTO * Math.PI * 2;
      const rr = escala * (0.15 + (0.75 + 0.4 * azar(i, 3)) * (1 - Math.exp(-e / 0.5)));
      q.p.set(Math.cos(az) * rr + escala * 0.03 * e, Math.sin(az) * rr, escala * (0.03 + 0.05 * azar(i, 4) + 0.02 * e));
      q.tam = escala * (0.3 + 0.1 * e) * (0.7 + 0.6 * azar(i, 5));
      const g = 0.32 + 0.1 * azar(i, 6);
      q.c.setRGB(g, g * 0.88, g * 0.7);
      q.a = 0.38 * suave(0, 0.15, e) * Math.exp(-e / 3.5);
    });
    cascotes.fijar((i, q) => {
      const az = azar(i, 11) * Math.PI * 2;
      const el = 0.4 + azar(i, 12) * 1.0;
      const v = escala * (0.9 + 1.3 * azar(i, 13));
      const gr = escala * 3;
      const vz = Math.sin(el) * v;
      const tSuelo = (2 * vz) / gr;
      const tt = Math.min(s, tSuelo);
      q.p.set(Math.cos(az) * Math.cos(el) * v * tt, Math.sin(az) * Math.cos(el) * v * tt, Math.max(0, vz * tt - 0.5 * gr * tt * tt));
      q.tam = escala * (0.025 + 0.025 * azar(i, 14));
      const g = 0.05 + 0.06 * azar(i, 15);
      q.c.setRGB(g, g * 0.95, g * 0.9);
      q.a = 0.95 * (1 - suave(4, 8, s));
    });
    chispas.fijar((i, q) => {
      const az = azar(i, 7) * Math.PI * 2;
      const el = 0.3 + azar(i, 8) * 1.1;
      const v = escala * (0.6 + 0.9 * azar(i, 9));
      const g = escala * 2.2;
      q.p.set(Math.cos(az) * Math.cos(el) * v * s, Math.sin(az) * Math.cos(el) * v * s,
        Math.max(0, Math.sin(el) * v * s - 0.5 * g * s * s));
      q.tam = escala * 0.035;
      q.c.copy(cCaliente).lerp(cFuego, suave(0, 0.5, s));
      q.a = Math.exp(-s / 0.45) * (q.p.z > 0 || s < 0.05 ? 1 : 0);
    });
  };
  return {grupo, actualizar, liberar: () => liberar(grupo)};
};

// ── Intercepción ────────────────────────────────────────────────────────────────

/** Restos de una intercepción que caen dejando su hilo de humo, y muestras de humo de cada hilo. */
export const N_RESTOS_INTERCEPCION = 7;
export const MUESTRAS_RESTO = 9;

/**
 * Caída de un resto de la intercepción (posición local respecto al estallido en s segundos): sale despedido hacia fuera,
 * frena en el aire y cae a su velocidad límite; toca el suelo (z = −sobre) a los ~3,5–5 s de vídeo (comprimido: de 5–10 km
 * tarda ~1 min) y se queda en él. Sin hilo que suba: una intercepción no tiene columna desde el suelo.
 */
export const caidaResto = (i: number, s: number, escala: number, sobre: number, out = new THREE.Vector3()) => {
  const az = (i + 0.35 * azar(i, 21)) / N_RESTOS_INTERCEPCION * Math.PI * 2;
  const h = escala * (0.35 + 0.4 * azar(i, 22)) * (1 - Math.exp(-s / 0.45));
  const tCae = 3.5 + 1.5 * azar(i, 23);
  // Sube un poco al estallar (≤ 0,15 escala) y cae acelerando hasta su velocidad límite (curva suave, sin rebote).
  const k = Math.min(1, s / tCae);
  const z = escala * 0.15 * Math.sin(Math.min(1, s / 0.5) * Math.PI / 2) * (1 - k) - sobre * k * k * (3 - 2 * k) * 0.98;
  return out.set(Math.cos(az) * h + s * escala * 0.05, Math.sin(az) * h, z);
};

/**
 * Intercepción en el aire: destello blanco con filo cian, anillo que se abre (0,4 s), esfera de chispas (blancas que
 * pasan a naranja: los restos del cohete), una bocanada compacta de humo que se queda flotando a la altura del encuentro y
 * los restos que caen hacia el suelo dejando hilos finos de humo (la «medusa» de las fotos de la Cúpula de Hierro).
 * Referentes (referencias/intercepciones/FUENTES.md): sobre Tel Aviv, 24-7-2014, cada intercepción es una bola de humo
 * claro y compacta (aspecto ancho/alto 0,8–1,0, sin columna desde el suelo). `escala` = radio del estallido; `suelo` = z
 * del suelo bajo el estallido (unidades de mundo; por defecto 0).
 */
export const intercepcion = (en: THREE.Vector3, inicio: number, escala0: number, suelo = 0): Efecto => {
  const grupo = new THREE.Group();
  // Radio del estallido: el de mundo, con un mínimo de 36 px.
  let escala = escala0;
  grupo.position.copy(en);
  // El suelo bajo el estallido: los hilos de humo de los restos que caen se funden con él (src/particulas-suaves.ts).
  declararSuelo(grupo, Math.min(0, suelo - en.z));
  const pal = PALETA_ATAQUE;
  const luz = destello(pal.defensa.nucleo);
  const filo = destello(pal.defensa.brillo);
  const anillo = destello(pal.defensa.brillo, texAnillo());
  // Anillo y mancha de color con mezcla normal: el cian se lee también sobre el beis (la luz sola se perdía).
  const anilloColor = destello(pal.defensa.linea, texAnillo(), false, false);
  const tinte = destello(pal.defensa.brillo, texHalo(), false, false);
  grupo.add(tinte.obj, anilloColor.obj, filo.obj, luz.obj, anillo.obj);
  const humo = particulas(N_HUMO_INTERCEPCION, texBocanada(), false);
  const chispas = particulas(90, texHalo(), true);
  const cascotes = particulas(N_RESTOS_INTERCEPCION * 2, texHalo(), true);
  const hilos = particulas(N_RESTOS_INTERCEPCION * MUESTRAS_RESTO, texBocanada(), false);
  grupo.add(hilos.puntos, humo.puntos, chispas.puntos, cascotes.puntos);
  const pResto = new THREE.Vector3();
  const blanco = lin('#FFFFFF');
  const naranja = lin(pal.ataque.brillo);
  const cian = lin(pal.defensa.brillo);
  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const s = t - inicio;
    grupo.visible = s > 0;
    if (s <= 0) return;
    escala = Math.max(escala0, 36 * unidadesPorPx(grupo, new THREE.Vector3()));
    const a = s < 0.03 ? s / 0.03 : Math.exp(-(s - 0.03) / 0.2);
    tinte.fijar(null, escala * 1.6, 0.5 * (s < 0.03 ? s / 0.03 : Math.exp(-(s - 0.03) / 0.5)));
    luz.fijar(null, escala * (0.8 + 0.4 * clamp01(s / 0.12)), a);
    filo.fijar(null, escala * 2, 0.7 * Math.exp(-s / 0.35));
    const ra = escala * 3 * (1 - Math.exp(-s / 0.22));
    anilloColor.fijar(null, ra, 0.8 * (1 - suave(0.1, 0.9, s)));
    anillo.fijar(null, ra, 1 - suave(0.05, 0.7, s));
    chispas.fijar((i, q) => {
      // Esfera de Fibonacci: reparto uniforme sin grumos.
      const k = (i + 0.5) / 90;
      const el = Math.asin(1 - 2 * k);
      const az = i * 2.39996;
      const v = escala * (1.6 + 1.4 * azar(i, 1));
      const d = v * (1 - Math.exp(-s / 0.35)) * 0.35;
      q.p.set(Math.cos(az) * Math.cos(el) * d, Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d - escala * 0.9 * s * s);
      q.tam = escala * (0.07 + 0.05 * azar(i, 2));
      q.c.copy(blanco).lerp(i % 3 ? naranja : cian, suave(0.05, 0.5, s));
      q.a = Math.exp(-s / (0.5 + 0.4 * azar(i, 3)));
    });
    // Altura del estallido sobre el suelo (unidades locales): los restos no la pasan.
    const sobre = Math.max(0, en.z - suelo);
    cascotes.fijar((i, q) => {
      // Dos por hilo: la cabeza encendida de cada resto, que se apaga antes de tocar el suelo.
      const r = i % N_RESTOS_INTERCEPCION;
      const ss = Math.max(0, s - 0.06 * Math.floor(i / N_RESTOS_INTERCEPCION));
      q.p.copy(caidaResto(r, ss, escala, sobre, pResto));
      q.tam = escala * (i < N_RESTOS_INTERCEPCION ? 0.09 : 0.06);
      q.c.copy(naranja);
      q.a = 0.9 * Math.exp(-s / 1.3) * suave(0.1, 0.3, s);
    });
    hilos.fijar((i, q) => {
      // Hilo de humo de cada resto: muestras de su camino dejadas cada 0,16 s, que se ensanchan y se aclaran al quedarse atrás.
      const r = Math.floor(i / MUESTRAS_RESTO);
      const j = i % MUESTRAS_RESTO;
      const ts = s - j * 0.16 - 0.08 * azar(r, 24);
      if (ts <= 0.15) return;
      const edad = s - ts;
      q.p.copy(caidaResto(r, ts, escala, sobre, pResto));
      q.p.x += edad * escala * 0.04;
      q.tam = escala * (0.07 + 0.05 * edad) * (0.8 + 0.4 * azar(i, 25));
      const g = 0.3 + 0.2 * suave(0, 3, edad);
      q.c.setRGB(g * 1.03, g, g * 0.96);
      // El hilo nace con el resto encendido y se deshace (τ ≈ 2 s); en el suelo, nada que suba.
      q.a = 0.42 * suave(0, 0.25, edad) * Math.exp(-edad / 2.2) * (1 - suave(4, 6, s));
    });
    // El destello ilumina la bocanada desde dentro (naranja en la cara que lo mira) y se apaga con él.
    humo.fuego(new THREE.Vector3(), escala * 0.8, 3 * a + 0.6 * Math.exp(-s / 0.8));
    humo.fijar((i, q) => {
      const e = s - 0.08 - azar(i, 1) * 0.2;
      if (e <= 0) return;
      const k = (i + 0.5) / N_HUMO_INTERCEPCION;
      const el = Math.asin(1 - 2 * k);
      const az = i * 2.39996;
      // Relleno del volumen (raíz cúbica) y expansión que sigue lenta tras el estallido (la nube no se queda quieta).
      const d = escala * (0.55 * (1 - Math.exp(-e / 0.5)) + 0.05 * e) * Math.cbrt(0.15 + 0.85 * azar(i, 2));
      q.p.set(Math.cos(az) * Math.cos(el) * d + e * escala * 0.1, Math.sin(az) * Math.cos(el) * d + e * escala * 0.03,
        Math.sin(el) * d - e * escala * 0.05);
      q.tam = escala * (0.34 + 0.12 * e) * (0.75 + 0.5 * azar(i, 4));
      // Humo de propulsante y explosivo: gris medio al nacer, claro al diluirse (las bolas de humo de las fotos de día son
      // casi blancas, referencias/intercepciones); sin bajar a la cota del suelo: se queda flotando y deriva.
      const g = (0.22 + 0.3 * suave(0.2, 5, e)) * (0.85 + 0.3 * azar(i, 3));
      q.c.setRGB(g * 1.04, g, g * 0.94);
      q.a = 0.6 * suave(0, 0.2, e) * Math.exp(-e / 5);
    });
  };
  return {grupo, actualizar, liberar: () => liberar(grupo)};
};

// ── Lanzamiento de Starship ─────────────────────────────────────────────────────

export type OpcionesLanzamiento = {
  /** Centro de la plataforma (unidades de mundo). */
  en: THREE.Vector3;
  /** Unidades de mundo por metro. */
  escala: number;
  /** Segundo del encendido. */
  inicio: number;
  /** Con la torre y la mesa de lanzamiento. */
  torre?: boolean;
  /** Separación en caliente (s tras el despegue). Sin ella, no se separa. */
  separacion?: number | null;
  /** Rumbo del ascenso (grados, 0 = norte, horario). Por defecto, al este (el golfo, desde Starbase). */
  rumbo?: number;
};

/** Cronología del lanzamiento (segundos desde el encendido). Comprimida para vídeo: ver el informe. */
export const LANZAMIENTO = {despegue: 2.2, separacion: 24, fin: 40};

/**
 * Lanzamiento de Starship: encendido (resplandor de los 33 motores y del suelo, la nube de escape empieza a salir por
 * debajo de la mesa), despegue (penacho largo con diamantes de choque, la nube rueda por el suelo), ascenso con giro
 * de cabeceo y estela de humo, y separación en caliente (destello en el anillo; la nave enciende sus 6 motores y el
 * propulsor gira para volver). Trayectoria estilizada: altitud 5 t² m y alcance 0,1 t^3,2 m (t desde el despegue).
 *
 * Lectura a escala de mapa (con PANTALLA activa): aun exagerado ×35, en un plano de región el cohete medía 15–20 px,
 * el penacho 1–2 px de ancho, la estela una raya de medio píxel y la nube un puñado de motas. Ahora cada parte tiene
 * un mínimo en píxeles: el cohete y la torre ≥ 46 px de alto, la columna de escape ≥ 7 px de ancho y ≥ 80 px de largo
 * al despegar, la nube de lanzamiento ≥ 75 px de radio con bocanadas de ≥ 22 px, la estela de humo ≥ 9 px de ancho
 * (con el núcleo de fuego ≥ 3 px) y el resplandor del suelo ≥ 60 px. En primer plano (sin PANTALLA) nada cambia.
 */
export const lanzamientoStarship = (o: OpcionesLanzamiento): Efecto => {
  const grupo = new THREE.Group();
  grupo.position.copy(o.en);
  declararSuelo(grupo, 0);
  grupo.rotation.z = -(((o.rumbo ?? 90) - 90) * Math.PI) / 180;
  const k = o.escala;
  const local = new THREE.Group(); // en metros
  local.scale.setScalar(k);
  grupo.add(local);
  const sep = o.separacion === undefined ? LANZAMIENTO.separacion : o.separacion;
  let torre: THREE.Object3D | null = null;
  if (o.torre !== false) {
    torre = torreLanzamiento();
    torre.rotation.z = Math.PI; // al oeste del cohete: el cohete sube hacia el mar
    local.add(torre);
  }
  const pila = pilaStarship();
  const booster = pila.userData.booster as THREE.Group;
  const nave = pila.userData.nave as THREE.Group;
  local.add(pila);
  /** Factor de lectura del cohete y la torre (≥ 1): lo fija actualizar() según los metros por píxel. */
  let fp = 1;
  const base = ALTO_MESA;
  /** Posición de la base del propulsor (m) τ s después del despegue (la mesa sube con el factor de lectura). */
  const tray = (tau: number) => {
    const t = Math.max(0, tau);
    return new THREE.Vector3(0.1 * Math.pow(t, 3.2), 0, base * fp + 5 * t * t);
  };
  const vel = (tau: number) => {
    const t = Math.max(0.05, tau);
    return new THREE.Vector3(0.32 * Math.pow(t, 2.2), 0, 10 * t).normalize();
  };
  // Penachos: el del propulsor (33 motores, 9 m de boca) y el de la nave (6 motores).
  const pBooster = penacho('#FFF6DE', '#FF9A3C', 0.5);
  const pNave = penacho('#FFF8E6', '#FFB25C', 0.3);
  const pVuelta = penacho('#FFF6DE', '#FF9A3C', 0.3);
  booster.add(pBooster.grupo);
  nave.add(pNave.grupo);
  booster.add(pVuelta.grupo);
  // La columna de escape se pinta después de la nube (luz encima del humo): si no, a escala de mapa la tapaba entera.
  for (const p of [pBooster, pNave, pVuelta]) p.grupo.traverse((o) => (o.renderOrder = 3));
  // Disco de los 33 motores encendidos y halo bajo la base.
  const disco = new THREE.Mesh(new THREE.CircleGeometry(4.6, 40).rotateX(Math.PI), new THREE.MeshBasicMaterial({map: texMotores(),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
  disco.position.z = -0.05;
  booster.add(disco);
  const haloBase = destello('#FFC37A');
  booster.add(haloBase.obj);
  const haloNave = destello('#FFD9A0');
  nave.add(haloNave.obj);
  const haloSep = destello('#FFB25C');
  local.add(haloSep.obj);
  // Resplandor del suelo bajo la mesa.
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(90, 40), new THREE.MeshBasicMaterial({map: texHalo(), color: lin('#FF9A4A'),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false}));
  suelo.position.z = 0.8;
  local.add(suelo);
  // Estela de ascenso: tubo por la trayectoria (u = τ / fin).
  const fin = LANZAMIENTO.fin;
  const offNave = (tau: number) => (sep == null ? 0 : suave(sep, sep + 1.2, tau)) * ALTO_SUPER_HEAVY;
  const trayEstela = (u: number) => {
    const tau = u * fin;
    return tray(tau).addScaledVector(vel(tau), offNave(tau));
  };
  const geo = geoEstela(trayEstela, 260, 12);
  // Humo algo gris y con la parte vieja más oscura: el blanco puro se perdía sobre la tierra clara del atlas. El mínimo
  // en píxeles del sombreador sale en unidades del grupo del efecto: el tubo vive en el marco local (×k), se divide.
  const estelaHumo = new THREE.Mesh(geo, matEstela({color: '#F7F4EE', colorViejo: '#C4BDB3', op: 0.8, r0: 7, crece: 7, vida: 28,
    entrada: 0.4, borde: 1.1, luz: 1, viento: new THREE.Vector3(-1.2, 0.8, 0), dur: fin, minPx: 6 / k}));
  estelaHumo.renderOrder = 1;
  const estelaFuego = new THREE.Mesh(geo, matEstela({color: '#FFE2A8', colorViejo: '#FF8A3D', op: 0.8, r0: 4, crece: 3, vida: 0.6,
    aditiva: true, borde: 0.8, dur: fin, minPx: 1.5 / k}));
  for (const m of [estelaHumo, estelaFuego]) {
    m.frustumCulled = false;
    local.add(m);
  }
  // Nube de escape en la base: 640 bocanadas que salen de debajo de la mesa y ruedan por el suelo.
  const N = 640;
  const nube = particulas(N, texBocanada(), false);
  local.add(nube.puntos);
  const naranja = lin('#FFB070');
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  // Alabeo: las losetas (barlovento) miran al suroeste, de modo que en un 3/4 se ven acero y losetas a la vez.
  const alabeo = new THREE.Quaternion().setFromAxisAngle(Z, -0.8);
  const actualizar = (t: number) => {
    TIEMPO_PARTICULAS.value = t;
    const s = t - o.inicio; // desde el encendido
    grupo.visible = true;
    // Metros (del marco local, sin exagerar) por píxel en la plataforma; 0 sin PANTALLA (primer plano: sin mínimos).
    const mpp = unidadesPorPx(grupo, new THREE.Vector3()) / k;
    fp = mpp > 0 ? THREE.MathUtils.clamp((46 * mpp) / (ALTO_SUPER_HEAVY + ALTO_STARSHIP), 1, 8) : 1;
    booster.scale.setScalar(fp);
    nave.scale.setScalar(fp);
    if (torre) torre.scale.setScalar(fp);
    // Mismo factor de lectura que pila, torre y mesa (aprendizaje 11-11: escalas de lectura compartidas): con uno propio
    // la nube crecía más que la torre y la tapaba (crítico 11-11, t=4).
    const fNube = fp;
    const tau = s - LANZAMIENTO.despegue; // desde el despegue
    const empuje = suave(0, 1.2, s); // los motores suben a pleno empuje en ~1 s
    const separado = sep != null && tau >= sep;
    // Pila o etapas.
    const pB = tray(tau);
    const dB = vel(tau);
    if (!separado) {
      pila.position.copy(pB).setZ(pB.z);
      pila.quaternion.copy(q.setFromUnitVectors(Z, tau > 0 ? dB : Z)).multiply(alabeo);
      booster.position.set(0, 0, 0);
      booster.quaternion.identity();
      nave.position.set(0, 0, ALTO_SUPER_HEAVY * fp);
      nave.quaternion.identity();
    } else {
      const ds = tau - sep;
      // La nave sigue la trayectoria nominal; el propulsor sigue por inercia, frena y gira 180° para volver.
      pila.position.set(0, 0, 0);
      pila.quaternion.identity();
      const pN = tray(tau).addScaledVector(dB, ALTO_SUPER_HEAVY * fp);
      nave.position.copy(pN);
      nave.quaternion.copy(q.setFromUnitVectors(Z, dB)).multiply(alabeo);
      const p0 = tray(sep);
      const d0 = vel(sep);
      const v0 = tray(sep + 0.5).sub(tray(sep - 0.5)).length();
      booster.position.copy(p0).addScaledVector(d0, v0 * ds * 0.55 - 6 * ds * ds).add(new THREE.Vector3(0, 0, -2 * ds * ds));
      const giro = suave(0.4, 4, ds) * Math.PI;
      booster.quaternion.copy(q.setFromUnitVectors(Z, d0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -giro));
    }
    // Penacho del propulsor: corto al encender, largo al despegar; se abre con la altura (menos presión fuera).
    const alt = Math.max(0, pB.z - base * fp);
    const apertura = 1 + Math.min(2.2, alt / 900);
    const enciende = separado ? 0 : empuje;
    const parp = 0.94 + 0.06 * Math.sin(t * 47) * Math.sin(t * 29);
    // Columna de escape: en el marco del propulsor (escalado por fp), con ≥ 3,5 px de radio y ≥ 80 px de largo.
    const rMin = (3.5 * mpp) / fp;
    const largoMin = ((14 + 66 * suave(0.5, 3.5, s)) * mpp) / fp;
    pBooster.fijar(t, Math.max(4.3, rMin), Math.max((30 + 150 * suave(0.5, 3.5, s) + Math.min(120, alt * 0.05)) * parp, largoMin), apertura,
      enciende);
    (disco.material as THREE.MeshBasicMaterial).opacity = enciende;
    haloBase.fijar(new THREE.Vector3(0, 0, -6), Math.max(40 * k, 34 * mpp * k) * parp, 0.7 * enciende);
    // Encendido de vuelta del propulsor (boostback), ya girado.
    const ds = separado ? tau - (sep as number) : -1;
    const vuelta = separado ? suave(3.2, 4.2, ds) : 0;
    pVuelta.fijar(t, 3.2, 70 * parp, 1.6, vuelta);
    // Nave: enciende al separarse (separación en caliente: un instante antes de soltar).
    const enNave = sep != null ? suave(sep - 0.6, sep, tau) : 0;
    pNave.fijar(t, Math.max(3.6, rMin * 0.8), Math.max((40 + 60 * suave(sep ?? 0, (sep ?? 0) + 2, tau)) * parp, (40 * mpp) / fp),
      1.4 + Math.min(1.5, alt / 1500), enNave);
    haloNave.fijar(new THREE.Vector3(0, 0, -5), Math.max(30 * k, 26 * mpp * k), 0.7 * enNave);
    // Destello del anillo caliente al separarse.
    if (sep != null) {
      const dsep = tau - sep + 0.6;
      const a = dsep < 0 ? 0 : dsep < 0.2 ? dsep / 0.2 : Math.exp(-(dsep - 0.2) / 1.2);
      // Entre las dos etapas: en la base de la nave (que, separada, va en el marco local).
      const en = separado ? nave.position.clone().addScaledVector(vel(tau), -8) : tray(tau).addScaledVector(vel(tau), ALTO_SUPER_HEAVY);
      haloSep.fijar(en, Math.max(50 + 40 * clamp01(dsep), 40 * mpp) * k, a);
    } else haloSep.fijar(null, 0, 0);
    // Resplandor del suelo: fuerte con el cohete en la mesa, se apaga al subir.
    suelo.scale.setScalar(Math.max(1, (60 * mpp) / 90));
    (suelo.material as THREE.MeshBasicMaterial).opacity = 0.55 * empuje * Math.exp(-alt / (250 * fp));
    suelo.visible = s > 0;
    // Estela.
    for (const m of [estelaHumo, estelaFuego]) {
      const un = (m.material as THREE.ShaderMaterial).uniforms;
      un.uCabeza.value = clamp01(tau / fin);
      un.uExtra.value = Math.max(0, tau - fin);
      m.visible = tau > 0.3;
    }
    (estelaFuego.material as THREE.ShaderMaterial).uniforms.uOp.value = separado ? 0.5 : 0.8;
    // Nube: nace mientras el chorro toca el suelo (hasta ~ 6 s después del despegue).
    // El chorro que golpea el deflector ilumina la nube desde la base (luz direccional por bocanada, con su relieve):
    // la cara que mira a la mesa, naranja; se apaga al subir el cohete (≈ 150 m) y al separarse.
    nube.fuego(new THREE.Vector3(0, 0, 8), 90 * fNube, 3.4 * enciende * parp * Math.exp(-alt / (150 * fp)));
    nube.fijar((i, p) => {
      // Sistema de agua a escala real (crítico 11-11, t=4: la nube era una bola blanca que tapaba pila y torre). Referentes:
      // retransmisiones de SpaceX (Starbase, vuelos 5–9) y LC-39A: el escape + agua sale a ras de suelo, ~55 % en un chorro
      // lateral por el foso (+y local, perpendicular a torre y rumbo de ascenso) que se alarga 300–400 m, y el resto en lenguas
      // radiales bajas entre las patas de la mesa; el vapor RUEDA (el frente se levanta en rodillo) pero en los primeros
      // segundos no pasa de ~40–60 m de alto: la pila de 121 m y la torre de 146 m siguen leyéndose por encima.
      const nace = 0.25 + Math.pow(azar(i, 1), 1.3) * (LANZAMIENTO.despegue + 6);
      const e = s - nace;
      if (e <= 0) return;
      const foso = azar(i, 11) < 0.55;
      const az = foso ? Math.PI / 2 + (azar(i, 2) - 0.5) * (0.35 + 0.5 * clamp01(e / 8))
        : (Math.floor(azar(i, 12) * 6) + 0.5 + (azar(i, 2) - 0.5) * 0.7) * (Math.PI / 3);
      const rMax = foso ? 110 + 280 * Math.pow(azar(i, 3), 0.6) : 50 + 130 * Math.pow(azar(i, 3), 0.8);
      const tauR = foso ? 2 + 2.5 * azar(i, 4) : 2.5 + 3 * azar(i, 4);
      const r = (14 + rMax * (1 - Math.exp(-e / tauR))) * fNube;
      const frente = suave(0.45, 1, r / ((14 + rMax) * fNube));
      const sube = ((0.5 + 1.4 * azar(i, 5)) * e * (0.25 + 0.9 * frente) + 6 * Math.pow(azar(i, 6), 2) * (1 - Math.exp(-e / 4))) * fNube;
      pos.set(Math.cos(az) * r, Math.sin(az) * r, 3 + sube + 3 * azar(i, 7) * fNube);
      // Viento: la nube se rasga y se tumba a sotavento (cizalla que crece con la altura y la edad), no lóbulos redondos.
      const ciz = 1 + 0.25 * sube / Math.max(1, fNube);
      pos.x -= (0.8 + 1.6 * azar(i, 13)) * e * ciz;
      pos.y += (0.6 + 1.2 * azar(i, 14)) * e * ciz;
      p.p.copy(pos);
      p.tam = Math.max(Math.min(30, 6 + 2.5 * e + 8 * azar(i, 8)) * fNube, (5 + 3 * azar(i, 8)) * mpp) * k;
      const g = 0.7 + 0.12 * azar(i, 9); // vapor con polvo y sombra propia: gris crema, nunca blanco puro bajo el sol
      p.c.setRGB(g, g * 0.97, g * 0.9);
      const tinte = enciende * Math.exp(-r / (60 * fNube)) * Math.exp(-alt / (150 * fp));
      p.c.lerp(naranja, 0.35 * tinte);
      // Junto a la mesa, más tenue: la base de la pila y las patas se ven a través del vapor.
      const cerca = suave(20 * fNube, 55 * fNube, r);
      p.a = 0.78 * suave(0, 0.4, e) * Math.exp(-e / 40) * (0.35 + 0.65 * cerca) * (0.45 + 0.55 * azar(i, 15)); // bordes rasgados
    });
  };
  return {grupo, actualizar, liberar: () => liberar(grupo)};
};

// ── Cúpula de Hierro ────────────────────────────────────────────────────────────

export type Amenaza = {
  /** Punto de lanzamiento y blanco del cohete (unidades de mundo, z = 0). */
  desde: THREE.Vector3; hasta: THREE.Vector3;
  /** Apogeo y duración del vuelo. */
  apogeo: number; inicio: number; duracion: number;
  /** Fracción del vuelo en que se intercepta; null = no se intercepta (cae en descampado: la batería no la ataca). */
  intercepta: number | null;
};

export type OpcionesCupula = {
  /** Posición de la batería (centro del despliegue). */
  en: THREE.Vector3;
  /** Unidades de mundo por metro para las piezas de la batería (exageradas para que se lean en el mapa). */
  escalaPiezas: number;
  /** Largo del cohete y del interceptor en el mapa (también exagerado). */
  escalaMisil: number;
  amenazas: Amenaza[];
  /** Duración del vuelo del interceptor (s). */
  vueloInterceptor?: number;
  /** Bloque del atacante (traza en el suelo). */
  bloque?: string;
  /** Factor de separación entre las piezas de la batería (por defecto, escalaPiezas). */
  separacion?: number;
};

/**
 * Cúpula de Hierro: tres lanzadores de 20 Tamir y el radar EL/M-2084, cohetes entrantes en arco balístico y, para cada
 * amenaza que cae sobre zona habitada, un Tamir que sale en curva y se encuentra con ella (estallido). Las que caen en
 * descampado no se interceptan e impactan (así funciona el sistema: sólo ataca lo que amenaza).
 */
export const cupulaDeHierro = (o: OpcionesCupula): Efecto => {
  const grupo = new THREE.Group();
  const efectos: Efecto[] = [];
  // Escala real (docs/ESCALA-REAL.md): lanzadores y radar a 1 unidad por metro; «destacados» solo con piezasNoAEscala.
  const ke = ESCALA_PIEZAS.noAEscala ? o.escalaPiezas : 1;
  const lanzadores: {boca: THREE.Vector3; dir: THREE.Vector3}[] = [];
  const despliegue: [number, number, number][] = [[-70, 30, 20], [50, 60, -15], [10, -60, 5]];
  for (const [x, y, rumbo] of despliegue) {
    const l = lanzadorCupula();
    const sep = o.separacion ?? ke;
    l.position.set(o.en.x + x * sep, o.en.y + y * sep, o.en.z);
    l.scale.setScalar(ke);
    l.rotation.z = (rumbo * Math.PI) / 180;
    grupo.add(l);
    l.updateMatrixWorld(true);
    const boca = (l.userData.boca as THREE.Vector3).clone().applyMatrix4(l.matrixWorld);
    const dir = (l.userData.dir as THREE.Vector3).clone().applyQuaternion(l.quaternion);
    lanzadores.push({boca, dir});
  }
  const radar = radarCupula();
  radar.position.set(o.en.x - 20 * (o.separacion ?? ke), o.en.y - 130 * (o.separacion ?? ke), o.en.z);
  radar.scale.setScalar(ke);
  radar.rotation.z = Math.PI * 0.85;
  grupo.add(radar);
  const vi = o.vueloInterceptor ?? 2.4;
  o.amenazas.forEach((a, i) => {
    const tr = trayectoriaBalistica(a.desde, a.hasta, a.apogeo);
    efectos.push(vueloMisil({trayectoria: tr, inicio: a.inicio, duracion: a.duracion, papel: 'ataque', escala: o.escalaMisil,
      fin: a.intercepta ?? 1, bloque: o.bloque, vidaHumo: 5, largoReal: LARGO_COHETE_GENERICO}));
    if (a.intercepta == null) {
      efectos.push(impacto(a.hasta, a.inicio + a.duracion, o.escalaMisil * 4));
      return;
    }
    const tEnc = a.inicio + a.intercepta * a.duracion;
    const pEnc = tr(a.intercepta);
    const l = lanzadores[i % lanzadores.length];
    const t = tamir();
    efectos.push(vueloMisil({trayectoria: trayectoriaInterceptor(l.boca, l.dir, pEnc), inicio: tEnc - vi, duracion: vi,
      papel: 'defensa', escala: o.escalaMisil * 0.8, modelo: wrap(t, 1 / 3), vidaHumo: 4, largoReal: LARGO_TAMIR}));
    efectos.push(intercepcion(pEnc, tEnc, o.escalaMisil * 1.3, a.hasta.z));
  });
  for (const e of efectos) grupo.add(e.grupo);
  return {grupo, actualizar: (t: number) => efectos.forEach((e) => e.actualizar(t)), liberar: () => liberar(grupo)};
};

/** Tamir de largo 1 (morro hacia +y), para la cabeza de un vuelo de interceptor. */
export const modeloTamir = () => wrap(tamir(), 1 / 3);

/** Envuelve un modelo en metros para que mida 1 (el vuelo lo escala a su largo de mapa). */
const wrap = (o: THREE.Object3D, k: number) => {
  const g = new THREE.Group();
  o.scale.setScalar(k);
  g.userData.largoReal = 1 / k;
  // El Tamir tiene la tobera en y = 0: la cola queda en la cabeza de la estela, como el cohete genérico.
  g.add(o);
  return g;
};

/** Libera en la GPU geometrías y materiales del efecto (las texturas compartidas se quedan en su caché). */
export const liberar = (o: THREE.Object3D) => {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of mats) mt.dispose();
  });
};
