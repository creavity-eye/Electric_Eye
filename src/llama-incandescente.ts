// Llama incandescente de cohete (queja del usuario 13-11: «las llamas, el fuego, todavía no está hecho; esa clase de luz
// incandescente todavía no está armada; todo muy cuadrado»). Lo medido con execution/medir_llama.py sobre fotos y vídeo
// de los vuelos IFT-3 e IFT-5 (referencias/llamas/FUENTES.md) frente a nuestros conos:
//  · borde: el real se deshilacha en jirones que cambian cada fotograma (temblor 0,03–0,15 del ancho, 1−IoU entre
//    fotogramas 0,05–0,2); el cono de malla tenía la silueta de su malla (bordes rectos) y un parpadeo de senos regulares.
//  · color: núcleo casi blanco saturado junto a la tobera → amarillo → naranja → rojo transparente; lo manda la
//    temperatura del gas (que baja con la mezcla turbulenta), no solo la distancia a la tobera.
//  · luz: la llama es una fuente de luz que tiñe lo que tiene cerca (humo, torre, cohete) y parpadea con ella.
// Aquí van los trozos GLSL compartidos (ruido 3D, fBm con deformación de dominio, rampa de cuerpo negro) y los
// sombreadores de llama para conos de z = 0 (tobera) a z = −1 (cola); los usan src/mision-starship.ts (Starship y
// cualquier cohete de la misión) y src/efectos-ataque.ts (penacho: misiles y lanzamientos genéricos).
import * as THREE from 'three';

/** Ruido de valor 3D suave (C2) y fBm deformado: sin direcciones preferidas ni periodo visible. */
export const GLSL_TURBULENCIA = /* glsl */ `
float llHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float llRuido(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(llHash(i), llHash(i + vec3(1, 0, 0)), u.x), mix(llHash(i + vec3(0, 1, 0)), llHash(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(llHash(i + vec3(0, 0, 1)), llHash(i + vec3(1, 0, 1)), u.x), mix(llHash(i + vec3(0, 1, 1)), llHash(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float llFbm(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) {
    s += a * llRuido(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / 0.9375;
}
/** Turbulencia de la llama: fBm con el dominio deformado por otro fBm (jirones, no manchas redondas). */
float llTurbulencia(vec3 p) {
  vec3 q = vec3(llFbm(p), llFbm(p + vec3(5.2, 1.3, 2.8)), 0.0);
  return llFbm(p + 1.6 * q);
}
/** Color de cuerpo negro (lineal, normalizado a su máximo) para T en kelvin, ajuste de la curva de Planck en sRGB. */
vec3 llCuerpoNegro(float T) {
  float t = clamp(T, 1000.0, 12000.0) / 100.0;
  float r = t <= 66.0 ? 1.0 : clamp(1.292936 * pow(t - 60.0, -0.1332047), 0.0, 1.0);
  float g = t <= 66.0 ? clamp(0.3900816 * log(t) - 0.6318414, 0.0, 1.0) : clamp(1.1298909 * pow(t - 60.0, -0.0755148), 0.0, 1.0);
  float b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432068 * log(t - 10.0) - 1.1962541, 0.0, 1.0));
  vec3 c = vec3(r, g, b);
  return c * c; // de sRGB aproximado a lineal (gamma 2)
}
`;

/**
 * Cono de llama (z = 0 en la tobera, z = −1 al final), instanciable. La silueta se deforma con la turbulencia (el borde
 * sale de la malla), y pasa al fragmento la dirección alrededor del eje para que el ruido no tenga costura.
 */
export const LLAMA_VERT = /* glsl */ `
uniform vec3 uOjo;
uniform float uT;
uniform float uRuga;
varying float vY;
varying float vF;
varying vec3 vDir;
${GLSL_TURBULENCIA}
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 nr = normal;
  float y = clamp(-position.z, 0.0, 1.0);
  vec2 d = normalize(position.xy + vec2(1e-5, 0.0));
  // Jirones: el radio de cada punto de la superficie sube y baja con la turbulencia que baja por la llama (más en la cola;
  // junto a la tobera el chorro es casi recto, como en las fotos).
  float n = llFbm(vec3(d * 1.7, y * 5.0 - uT * 2.4));
  p.xy *= 1.0 + uRuga * (0.10 + 0.55 * y) * (n - 0.5) * 2.0;
  vDir = vec3(d, 0.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  nr = mat3(instanceMatrix) * normal;
  vDir = vec3(d, float(gl_InstanceID) * 7.31);
  #endif
  vY = y;
  #ifdef LLAMA_VISTA
  // Sin ojo en coordenadas locales (penacho de misiles y cohetes genéricos): la cara a la vista en el marco de la cámara.
  vec4 mv = modelViewMatrix * p;
  vF = abs(dot(normalize(normalMatrix * nr), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
  #else
  vF = abs(dot(normalize(nr), normalize(uOjo - p.xyz)));
  gl_Position = projectionMatrix * modelViewMatrix * p;
  #endif
}`;

/**
 * Fragmento de la llama. Uniformes (los mismos que la llama anterior, compatibles):
 *  uCaliente/uTibio/uFrio: paleta de la llama de ese motor (núcleo, cuerpo, borde) — la temperatura elige el tono.
 *  uCaida: cómo se enfría a lo largo; uDiamantes: diamantes de choque (sólo con presión ambiente alta: al nivel del mar);
 *  uEntrada: tramo en que la llama nace de la tobera; uRuga: cuánto se deshilacha (0 = chorro liso del vacío).
 */
export const LLAMA_FRAG = /* glsl */ `
uniform float uT;
uniform float uOp;
uniform float uDiamantes;
uniform float uCaida;
uniform float uEntrada;
uniform float uRuga;
uniform vec3 uCaliente;
uniform vec3 uTibio;
uniform vec3 uFrio;
varying float vY;
varying float vF;
varying vec3 vDir;
${GLSL_TURBULENCIA}
void main() {
  float y = clamp(vY, 0.0, 1.0);
  float rug = uRuga * (0.35 + 0.65 * y);
  // Lo que no se ve no se calcula (16-11, coste del despegue): sin cuerpo (borde ≤ 0,18) la llama no deja nada (color 0 y
  // alfa 0 con la mezcla de luz; alfa 1 con MIN en el pase de marca). Como los ruidos dan [0, 1), borde ≤ vF + 0,685·rug sin
  // calcularlos y ≤ vF + (n − 0,5)·1,15·rug + 0,11·rug sabida la turbulencia: el descarte es exacto (misma imagen).
  if (uOp == 0.0 || vF + 0.685 * rug < 0.18 - 1e-4) discard;
  vec3 dom = vec3(vDir.xy * 1.9 + vDir.z, y * 6.5 - uT * 3.1);
  // Remolinos que bajan por la llama y cambian de forma con el tiempo (tercer eje del ruido = tiempo).
  float n = llTurbulencia(dom + vec3(0.0, 0.0, 0.0) + vec3(uT * 0.37, -uT * 0.21, 0.0));
  if (vF + (n - 0.5) * 1.15 * rug + 0.11 * rug < 0.18 - 1e-4) discard;
  // La cola acabada (cola = 0) tampoco deja nada.
  if (y >= 1.0) discard;
  float nf = llRuido(vec3(vDir.xy * 6.0, y * 22.0 - uT * 9.0)); // grano fino del borde
  // Borde deshilachado: el «centro» de la vista (vF ≈ 1) arde; hacia la silueta se come con ruido, más en la cola.
  float borde = vF + (n - 0.5) * 1.15 * rug + (nf - 0.5) * 0.22 * rug;
  float cuerpo = smoothstep(0.18, 0.5, borde);
  // La cola no acaba en una tapa: se apaga en lenguas de largo distinto.
  float cola = 1.0 - smoothstep(0.5 + 0.28 * (n - 0.5) * 2.0 * uRuga, 1.0, y);
  // Calor: alto junto a la tobera y en el eje, baja con la mezcla turbulenta (manchas frías que se desprenden).
  // Parpadeo de banda ancha (no un seno): el calor entero sube y baja con un ruido del tiempo, así el tramo blanco
  // (saturado) también crece y mengua, como en el vídeo del IFT-5 (CV del flujo 0,02–0,04 con el núcleo saturado).
  float parp = 0.8 + 0.4 * llRuido(vec3(uT * 13.0, vDir.z, 3.7));
  float calor = parp * exp(-uCaida * y) * mix(0.45, 1.0, smoothstep(0.2, 0.95, vF)) * (0.62 + 0.76 * n);
  // Diamantes de choque: anillos en el núcleo, deformados por la turbulencia (no rayas perfectas).
  calor += uDiamantes * 0.6 * pow(abs(sin(y * 30.0 + (n - 0.5) * 1.8)), 12.0) * (1.0 - smoothstep(0.0, 0.4, y)) * vF * vF;
  // Temperatura → tono: frío (rojo anaranjado) → cuerpo (amarillo) → núcleo casi blanco, con el cuerpo negro debajo.
  vec3 col = mix(uFrio, uTibio, smoothstep(0.12, 0.45, calor));
  col = mix(col, uCaliente, smoothstep(0.5, 0.9, calor));
  vec3 cn = llCuerpoNegro(mix(1500.0, 6500.0, clamp(calor, 0.0, 1.0)));
  col = mix(col, col * cn / max(max(cn.r, cn.g), 1e-3), 0.25);
  // Incandescente: el núcleo pasa de 1 (satura a blanco como en las fotos), el borde frío casi no emite.
  float emite = 0.25 + 2.4 * calor * calor;

  float a = uOp * cuerpo * cola * smoothstep(0.0, uEntrada, y + 0.01) * min(1.0, 0.35 + calor);
  vec3 luz = col * emite;
  // Opaca sólo donde arde claro (sobre el humo blanco la llama sigue naranja); las capas tenues apenas tapan el fondo.
  float lum = dot(min(luz, vec3(1.0)), vec3(0.3, 0.55, 0.15));
  gl_FragColor = vec4(linearToOutputTexel(vec4(luz, 1.0)).rgb * a, min(1.0, a * mix(0.25, 1.0, smoothstep(0.15, 0.75, lum))));
  #ifdef EMISION_MARCA
  // Pase de marca (src/luz-piezas3d.ts): donde la llama emite (a·lum ≥ 0,2: el borde de la marca cae donde la rampa de
  // luminancia de la película aún no sube, así el blanco no sale como una mancha recortada), alfa ALFA_EMISION (250/255) con mezcla MIN; la película
  // del mapa la lleva al blanco con un hombro que llega a 1,0 (emisionFilmica). El resto deja el alfa como estaba.
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * lum >= 0.2 ? 250.0 / 255.0 : 1.0);
  #endif
}`;

/** Ruido de valor 1D suave (el mismo carácter que el del sombreador) para el parpadeo de la luz de la llama en la CPU. */
const h1 = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const ruidoParpadeo = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  return h1(i) * (1 - u) + h1(i + 1) * u;
};
/** Parpadeo de banda ancha de una llama (0,8–1,2): suma de dos octavas de ruido del tiempo, sin periodo. */
export const parpadeoLlama = (t: number, semilla = 0) => 0.8 + 0.27 * ruidoParpadeo(t * 13 + semilla) + 0.13 * ruidoParpadeo(t * 31 + semilla * 3.1);

/**
 * Luz de la llama: una luz puntual cálida (≈ 1900 K, el naranja de la llama en las fotos) que ilumina el humo, la nube,
 * la torre, la mesa y el propio cohete y parpadea con ella. Sin caída física por unidades del mapa (las unidades de mundo
 * son diminutas): ventana suave hasta `alcance`.
 */
export const luzLlama = (color = '#FFB070') => {
  const luz = new THREE.PointLight(color, 0, 1, 0);
  luz.castShadow = false;
  // Siempre «visible» (con intensidad 0 al apagarse): encender o apagar una luz cambia el número de luces de la escena y
  // obliga a recompilar todos los materiales iluminados.
  const fijar = (pos: THREE.Vector3 | null, alcance: number, intensidad: number) => {
    luz.intensity = 0;
    if (!pos || intensidad <= 0.005 || alcance <= 0) return;
    luz.position.copy(pos);
    luz.distance = alcance;
    luz.intensity = intensidad;
  };
  return {luz, fijar};
};

let brillo: THREE.DataTexture | null = null;
/**
 * Resplandor de una fuente incandescente vista por una cámara (dispersión en la óptica y en la bruma): núcleo gaussiano
 * más una cola de ley de potencia (≈ 1/r³), sin las rodillas del degradado lineal de texHalo. Medido en los referentes:
 * el exceso de luz cae al 50 % a 0,15–0,45 anchos de llama y al 10 % a 0,3–2,4 anchos (execution/medir_llama.py, halo).
 */
export const texBrilloLlama = () => {
  if (brillo) return brillo;
  const n = 128;
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.hypot((i + 0.5) / n - 0.5, (j + 0.5) / n - 0.5) * 2;
    const v = (0.55 * Math.exp(-((r / 0.09) ** 2)) + 0.45 / (1 + (r / 0.1) ** 3)) * (1 - Math.min(1, r) ** 2) ** 2;
    const o = (j * n + i) * 4;
    d[o] = d[o + 1] = d[o + 2] = 255;
    d[o + 3] = Math.min(255, Math.round(v * 255));
  }
  brillo = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  brillo.magFilter = brillo.minFilter = THREE.LinearFilter;
  brillo.needsUpdate = true;
  return brillo;
};
