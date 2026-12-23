// Edificios de la ciudad 3D con Three.js (capa a medida de MapLibre): a escala de calle sustituye a las extrusiones
// planas de src/ciudad3d.ts, que siguen por debajo para lo lejano; el relevo es un fundido por zoom (RELEVO_EDIFICIOS,
// z 14,3–14,7: ellas se desvanecen y estos entran por tramas), igual en cada fotograma. Lee los edificios de
// las teselas de OpenMapTiles ya cargadas por MapLibre (capa building: render_height, render_min_height, hide_3d,
// colour) y construye por tesela una malla fusionada (src/edificios-geometria.ts) con:
//   · sombras reales: un sol direccional con mapa de sombras PCF suave, ajustado al encuadre (la cámara de sombra cubre
//     solo el suelo visible, encajada a la rejilla de texeles para que no tiemble al mover la cámara): los edificios se
//     sombrean entre sí y sobre la calle (un plano de sombra transparente sobre el suelo de MapLibre);
//   · hora del día (posición solar real para la latitud) y «hora dorada»; de noche, sin sol y con ventanas encendidas;
//   · fachadas procedurales en el sombreador (sin texturas): ventanas por planta con marco, vidrio que refleja el cielo
//     (Fresnel), cortinas y luz encendida o apagada, persianas, balcones de forja, impostas y cornisa, planta baja con
//     escaparates, rótulos y portales; ladrillo, muro cortina y hormigón; teja, zinc con buhardillas, pizarra y grava.
//     El dibujo se funde con su tono medio cuando el vano mide menos de unos píxeles (sin centelleo al alejarse);
//   · oclusión ambiental horneada (pie de fachada, esquinas interiores) y halo de contacto en el suelo.
// Determinista para el vídeo: todo sale del id de OSM y de la cámara del fotograma; mientras falte alguna tesela por
// construir, la capa mantiene el mapa «sucio» (MapLibre no da 'idle' y el render espera), así que ningún fotograma
// grabado sale a medias ni con detalles que aparezcan a mitad de plano. Sin EffectComposer: un solo render de Three.js.
// Datos © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap.
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {FUENTE_CIUDAD, PREFIJO_CIUDAD, RELEVO_EDIFICIOS, type ZonaOculta} from './ciudad3d';
import {fijarSolCiudad} from './sol-ciudad';
import {DEGRADADO_FACHADAS, escalaCieloCiudad, lucesCielo, panoramaFisicoZ} from './cielo-entorno';
import {elevacion, elevacionMerc, hayTerreno, versionTerreno} from './terreno-ciudad';
import {construirTesela, type AspectoEdificios, type EntradaEdificio, type EntradaTesela, type SalidaTesela} from './edificios-geometria';
import {OPTIMIZAR_3D} from './optimizar3d';
import {COMBATE, fuegoDe, MAX_GOLPES} from './dano-ciudad';
import {enRendimiento} from './fluidez';

/** Zoom a partir del cual estos edificios empiezan a sustituir a las extrusiones de MapLibre (fundido hasta RELEVO[1]). */
export const ZOOM_EDIFICIOS_3D = RELEVO_EDIFICIOS[0];

// ── Configuración (la fija construirEstilo, src/estilos.ts) ─────────────────────────
export type ConfigEdificios = {
  activo: boolean;
  noche: boolean;
  aspecto?: string;
  ocultas?: ZonaOculta[];
  /** Hora solar local (0–24). Sin ella, el sol de media tarde de SOL_POR_DEFECTO. */
  hora?: number;
  /** Sol bajo de última hora de la tarde, cálido, con sombras largas. */
  horaDorada?: boolean;
  /** Latitud aproximada (para la posición del sol a una hora); la capa la afina con la del encuadre. */
  lat?: number;
};
let config: ConfigEdificios = {activo: false, noche: false};
let version = 0;
const capas = new Set<CapaEdificios>();
export const configurarEdificios = (c: ConfigEdificios) => {
  const antes = JSON.stringify({a: config.aspecto, o: config.ocultas, n: config.noche});
  config = {...c};
  COMBATE.noche = !!c.noche; // el fuego de los impactos (src/dano-ciudad.ts) se ve distinto de noche
  // El sol que comparten árboles y vida de calle (src/sol-ciudad.ts); la capa lo afina con la latitud del encuadre.
  fijarSolCiudad(...solCiudad(c.lat ?? 45).valores);
  // La geometría depende del aspecto y de las zonas ocultas; la luz se recalcula sola en cada fotograma.
  if (antes !== JSON.stringify({a: config.aspecto, o: config.ocultas, n: config.noche})) version++;
  for (const capa of capas) capa.repintar();
};

const ASPECTOS: AspectoEdificios[] = ['paris', 'europa', 'mediterranea', 'norteamerica', 'asia', 'arido', 'tropical'];
const aspecto = (): AspectoEdificios => (ASPECTOS.includes(config.aspecto as AspectoEdificios) ? config.aspecto as AspectoEdificios : 'europa');

// ── Sol ─────────────────────────────────────────────────────────────────────────────
type Sol = {dir: THREE.Vector3; color: THREE.Color; intensidad: number; cielo: THREE.Color; suelo: THREE.Color;
  hemi: number; horizonte: THREE.Color; cenit: THREE.Color; sombra: number; dorada: number; tinteSombra: THREE.Color};

/** Posición del sol (azimut desde el norte, elevación) a una hora solar y latitud, un día de finales de mayo. */
export const posicionSolar = (lat: number, hora: number, dia = 145) => {
  const rad = Math.PI / 180;
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + dia)) / 365) * rad;
  const H = (hora - 12) * 15 * rad;
  const phi = lat * rad;
  const el = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(decl) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return {azimut: ((az / rad) + 360) % 360, elevacion: el / rad};
};

/**
 * Sol por defecto: media tarde (suroeste, 38° de altura). Con el sol fijo de las piezas (sureste, 61°) y los encuadres
 * típicos mirando al norte, el sol quedaba detrás de la cámara: las sombras caían detrás de los edificios y la ciudad se
 * veía plana. De lado y más bajo, cada fachada y cada calle tiene su sombra (como en las vistas aéreas de referencia).
 */
export const SOL_POR_DEFECTO = {azimut: 218, elevacion: 38};

/** Dirección del sol de la ciudad (azimut desde el norte y elevación, en grados), para quien quiera seguirla. */
export const solCiudad = (lat = 45) => {
  const s = solDe(lat);
  const az = (Math.atan2(s.dir.x, s.dir.y) * 180) / Math.PI;
  const r = {azimut: (az + 360) % 360, elevacion: (Math.asin(s.dir.z) * 180) / Math.PI};
  return {...r, valores: [r.azimut, r.elevacion] as [number, number]};
};

const solDe = (lat: number): Sol => {
  let az = SOL_POR_DEFECTO.azimut, el = SOL_POR_DEFECTO.elevacion, dorada = 0;
  if (config.horaDorada) {
    // La hora de la tarde en que el sol está a 14° sobre el horizonte (luz rasante y cálida, sombras de ~4 alturas).
    let h = 17;
    for (let x = 12; x < 22; x += 0.05) {
      if (posicionSolar(lat, x).elevacion < 14) {
        h = x;
        break;
      }
    }
    ({azimut: az, elevacion: el} = posicionSolar(lat, h));
    el = Math.max(el, 10);
    dorada = 1;
  } else if (config.hora !== undefined && Number.isFinite(config.hora)) {
    ({azimut: az, elevacion: el} = posicionSolar(lat, config.hora));
    el = Math.max(el, 4);
    dorada = Math.max(0, Math.min(1, (22 - el) / 16)); // la luz se calienta al bajar el sol
  }
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e));
  const k = dorada;
  // Colores del sol y del cielo de la misma atmósfera que el cielo que refleja el vidrio (src/cielo-fisico.ts, 23-12): el sol
  // a través de la atmósfera a esa elevación y la irradiancia del cielo. Las intensidades, las calibradas contra la foto aérea.
  const fis = lucesCielo(el);
  return {
    dir,
    color: fis.sol,
    intensidad: 2.75 + k * 0.6,
    cielo: fis.cielo,
    suelo: new THREE.Color('#CDC2AE').lerp(new THREE.Color('#B48C72'), k),
    // Cara en sombra ~40 % de la soleada (foto aérea del Empire State: cañones y caras norte oscuros); con 1,35 la luz
    // del cielo igualaba las caras y la ciudad parecía de estudio (revisión 12-11).
    hemi: 0.95 - k * 0.1,
    horizonte: new THREE.Color('#E9EEF2').lerp(new THREE.Color('#F6C995'), k),
    cenit: new THREE.Color('#7FA3CF').lerp(new THREE.Color('#5E6E9E'), k),
    sombra: 0.88 + k * 0.05,
    dorada: k,
    // Multiplicador de la sombra en el suelo: azulado (la luz del cielo) y algo violeta con el sol bajo.
    tinteSombra: new THREE.Color('#4F5C7E').lerp(new THREE.Color('#5A4A78'), k),
  };
};

// ── Material ────────────────────────────────────────────────────────────────────────
const uniformes = {
  /** gl.depthRange de MapLibre para las capas 3D: el mapa de sombras se escribe comprimido en ese rango. */
  uRangoProf: {value: new THREE.Vector2(0, 1)},
  uFundido: {value: 1},
  uNoche: {value: 0},
  uDorada: {value: 0},
  uCenit: {value: new THREE.Color('#7FA3CF')},
  uHorizonte: {value: new THREE.Color('#E9EEF2')},
  uSueloRef: {value: new THREE.Color('#6B6458')},
  // Cielo físico que refleja el vidrio (src/cielo-entorno.ts, panoramaFisicoZ): u = azimut / 360°, v = (altura + 90°) / 180°,
  // escalado a la luminancia del degradado con que se calibró la ciudad (escalaCieloCiudad).
  uCieloTex: {value: null as THREE.Texture | null},
  uCieloEsc: {value: 1},
  uNiebla: {value: new THREE.Color('#E8DCCB')},
  uNieblaD: {value: new THREE.Vector2(3000, 9000)},
  // Impactos de combate (src/dano-ciudad.ts): A = centro en el mundo (m) y radio (0 = sin impacto); B = edad (s), semilla, fuego.
  uGolpeA: {value: Array.from({length: MAX_GOLPES}, () => new THREE.Vector4())},
  uGolpeB: {value: Array.from({length: MAX_GOLPES}, () => new THREE.Vector4())},
};

const VERT_DECL = /* glsl */ `
attribute float aU;
attribute vec2 aAlt;
attribute float aAo;
attribute vec4 aInfo;
attribute float aDesp;
varying vec4 vFac;
varying vec4 vInfo;
varying vec3 vMundo;
varying vec3 vNMundo;
varying float vZ;
`;
const VERT_MAIN = /* glsl */ `
vFac = vec4(aU, aAlt * 0.1, aAo);
vInfo = aInfo;
vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
vNMundo = normalize(mat3(modelMatrix) * objectNormal);
// Altura sobre el pie del edificio (sin lo que lo sube al terreno o al tablero de un puente): plantas, alero, ventanas.
vZ = (modelMatrix * vec4(transformed.xy, transformed.z - aDesp, 1.0)).z;
`;

const FRAG_DECL = /* glsl */ `
varying vec4 vFac;
varying vec4 vInfo;
varying vec3 vMundo;
varying vec3 vNMundo;
varying float vZ;
uniform float uNoche;
uniform float uFundido;
uniform float uDorada;
uniform vec3 uCenit;
uniform vec3 uHorizonte;
uniform vec3 uSueloRef;
uniform sampler2D uCieloTex;
uniform float uCieloEsc;
uniform vec3 uNiebla;
uniform vec2 uNieblaD;
uniform vec4 uGolpeA[${MAX_GOLPES}];
uniform vec4 uGolpeB[${MAX_GOLPES}];

// Matriz de Bayer 4×4: fundido de entrada por tramas (relevo de las extrusiones), estable y sin ordenar transparencias.
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(floor(p), 4.0));
  const float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[i.x + i.y * 4] + 0.5) / 16.0;
}
float hs(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 1 dentro de [a, b], con borde suavizado w (antialias).
float tramo(float x, float a, float b, float w) {
  return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x);
}
// Cielo que refleja el vidrio: de día el de Bruneton con el sol de la ciudad (src/cielo-fisico.ts; azul arriba, horizonte
// cálido hacia el sol bajo, halo de Mie); de noche, el degradado del resplandor de la ciudad. Sin rama: se mezclan por uNoche.
vec3 cieloRef(vec3 d) {
  float e = clamp(d.z, -1.0, 1.0);
  vec3 noche = e >= 0.0 ? mix(uHorizonte, uCenit, pow(e, 0.6)) : mix(uHorizonte * 0.85, uSueloRef, clamp(-e * 5.0, 0.0, 1.0));
  vec2 uv = vec2(fract(atan(d.x, d.y) * 0.15915494), asin(e) * 0.31830989 + 0.5);
  vec3 dia = textureLod(uCieloTex, uv, 0.0).rgb * uCieloEsc;
  return mix(dia, noche, uNoche);
}

// Resultado del sombreado de superficie.
vec3 gAlb; float gRug; float gMet; vec3 gEmi; vec3 gNp;

// Luz de una ventana encendida de noche (cálida casi siempre, alguna fría) y su probabilidad.
vec3 luzVentana(float r, float oficina) {
  vec3 calida = vec3(1.0, 0.70, 0.40);
  vec3 fria = vec3(0.78, 0.86, 1.0);
  float esFria = step(1.0 - mix(0.18, 0.7, oficina), fract(r * 7.31));
  return mix(calida, fria, esFria) * (0.55 + 0.45 * fract(r * 13.7));
}

void fachada(int cl, vec3 V, vec3 N) {
  float u = vFac.x, z = vZ, alero = vFac.y, bajos = vFac.z;
  float fh = max(vInfo.z / 20.0, 1.0), vano = max(vInfo.w / 20.0, 0.8);
  float sem = vInfo.y;
  float du = max(fwidth(u), 1e-4), dz = max(fwidth(z), 1e-4);
  // Nivel de detalle: 1 cerca; 0 cuando el vano o la planta miden menos de ~3 px (se usa el tono medio).
  // Calidad al máximo (12-11): el vano se dibuja con su forma hasta celdas de ~2 px (antes ~3–6 px) y el detalle fino
  // hasta ~5 px; el antialias de tramo() y el promedio de abajo evitan el centelleo.
  float lod = 1.0 - smoothstep(0.25, 0.55, max(du / vano, dz / fh));
  float lodF = 1.0 - smoothstep(0.08, 0.22, max(du / vano, dz / fh)); // detalle fino (marcos, barrotes)
  // Plantas sin vanos: cuando los vanos ya no se resuelven pero las plantas sí (torres vistas de lejos), se conservan las
  // bandas de ventana/antepecho por planta, como se ven en las fotos aéreas, en vez de un tono liso.
  float lodZ = 1.0 - smoothstep(0.2, 0.5, dz / fh);
  float aaU = du / vano * 0.8 + 0.002, aaV = dz / fh * 0.8 + 0.002;
  vec3 muro = gAlb;
  vec3 R = reflect(-V, N);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);

  // Ventanas: tamaño en la celda (vano × planta) por clase.
  float ww = 0.44, sill = 0.1, wh = 0.64;
  if (cl == 2) { ww = 0.34; sill = 0.26; wh = 0.5; }
  if (cl == 3 || cl == 7) { ww = 0.4; sill = 0.27; wh = 0.53; }
  if (cl == 5) { ww = 0.9; sill = 0.3; wh = 0.46; }
  if (cl == 4) { ww = 0.96; sill = 0.24; wh = 0.7; }
  float oficina = (cl == 4 || cl == 5) ? 1.0 : 0.0;

  float cu = fract(u / vano) - 0.5;
  float bi = floor(u / vano);
  float zt = (alero - z) / fh; // plantas contadas desde el alero
  float ft = floor(zt);
  float cv = 1.0 - fract(zt);
  float zBase = bajos > 0.5 ? bajos : 0.0;
  float fb = floor((z - zBase) / fh);
  float rv = hs(vec2(bi * 1.37 + sem * 0.71, ft * 3.11 + sem));

  vec3 alb = muro;
  vec3 emi = vec3(0.0);
  float rug = 0.9;
  vec3 np = vec3(0.0);

  if (z > alero + 0.02) {
    // Por encima del alero (pretil de azotea): albardilla clara.
    alb = mix(muro, vec3(0.86, 0.84, 0.8), 0.25);
  } else if (z < bajos) {
    // ── Planta baja comercial ─────────────────────────────────────────────────────
    vec3 zocalo = cl == 2 ? mix(muro, vec3(0.55, 0.5, 0.43), 0.45) : cl == 3 ? muro * 0.8 : mix(muro, vec3(0.62, 0.6, 0.56), 0.3);
    if (cl == 4) zocalo = vec3(0.2, 0.22, 0.24);
    float rb = hs(vec2(bi * 2.17 + sem, 7.0));
    float puerta = step(rb, 0.16);
    float esc = tramo(cu, -0.42, 0.42, aaU) * tramo(z, 0.32, bajos - 1.05, dz * 0.8 + 0.01) * (1.0 - puerta);
    float por = tramo(cu, -0.22, 0.22, aaU) * tramo(z, 0.0, min(2.7, bajos - 0.9), dz * 0.8 + 0.01) * puerta;
    float rotulo = tramo(z, bajos - 0.95, bajos - 0.45, dz * 0.8 + 0.01) * tramo(cu, -0.46, 0.46, aaU) * step(0.35, rb);
    esc = mix(0.55, esc, lod); por = mix(0.06, por, lod); rotulo = mix(0.25, rotulo, lod);
    vec3 interior = mix(vec3(0.07, 0.065, 0.06), vec3(0.22, 0.17, 0.12), fract(rb * 5.3));
    vec3 rotCol = fract(rb * 3.7) < 0.3 ? vec3(0.1, 0.18, 0.14) : fract(rb * 3.7) < 0.55 ? vec3(0.08, 0.08, 0.09) :
      fract(rb * 3.7) < 0.75 ? vec3(0.45, 0.1, 0.09) : vec3(0.85, 0.82, 0.74);
    alb = zocalo;
    alb = mix(alb, rotCol, rotulo);
    alb = mix(alb, interior, esc);
    alb = mix(alb, vec3(0.16, 0.11, 0.08), por);
    rug = mix(rug, 0.15, esc);
    emi += cieloRef(R) * fres * esc * 0.55 * (1.0 - uNoche);
    // De noche, los comercios abiertos dan luz cálida.
    float abierto = step(0.3, fract(rb * 11.1));
    emi += vec3(1.0, 0.74, 0.45) * esc * mix(0.7, abierto, lod) * uNoche * 1.6;
    emi += vec3(1.0, 0.8, 0.55) * rotulo * uNoche * 0.35 * step(0.6, fract(rb * 2.9));
  } else {
    // ── Plantas ──────────────────────────────────────────────────────────────────
    float wx = tramo(cu, -ww * 0.5, ww * 0.5, aaU);
    float wy = tramo(cv, sill, sill + wh, aaV);
    float vent = wx * wy;
    float marco = tramo(cu, -ww * 0.5 - 0.055, ww * 0.5 + 0.055, aaU) * tramo(cv, sill - 0.05, sill + wh + 0.06, aaV) - vent;
    // Ladrillo: aparejo de hiladas con llagas y tono por pieza.
    if (cl == 3) {
      float fila = floor(z / 0.075);
      float bu = (u + mod(fila, 2.0) * 0.11) / 0.22;
      float junta = max(1.0 - tramo(fract(z / 0.075), 0.14, 1.0, 0.04), 1.0 - tramo(fract(bu), 0.07, 1.0, 0.04));
      float pieza = hs(vec2(floor(bu), fila));
      vec3 lad = muro * (0.88 + 0.24 * pieza);
      lad = mix(lad, vec3(0.72, 0.68, 0.62), junta * 0.55);
      float kL = 1.0 - smoothstep(0.012, 0.03, max(du, dz));
      alb = mix(muro, lad, kL);
      // Dinteles y alféizares de piedra.
      float dintel = tramo(cu, -ww * 0.5 - 0.07, ww * 0.5 + 0.07, aaU) * (tramo(cv, sill + wh, sill + wh + 0.09, aaV) + tramo(cv, sill - 0.05, sill, aaV));
      alb = mix(alb, vec3(0.8, 0.77, 0.7), dintel * lodF);
      marco *= 0.5;
    }
    // Imposta en cada forjado y cornisa bajo el alero (piedra, estuco, ladrillo).
    if (cl <= 3 || cl == 7) {
      float imposta = tramo(cv, -0.01, 0.035, aaV) * (cl == 1 ? 1.0 : 0.6);
      alb = mix(alb, muro * 1.08 + 0.03, imposta * lodF * 0.8);
      np.z += imposta * lodF * 0.5;
      float corn = tramo(z, alero - 0.6, alero + 0.1, dz + 0.01);
      alb = mix(alb, muro * 1.1 + 0.04, corn);
      np.z += corn * 0.7;
      float sombraCorn = tramo(z, alero - 0.95, alero - 0.6, dz + 0.01);
      alb *= 1.0 - sombraCorn * 0.28;
    }
    // Hormigón: bandas de antepecho; muro cortina: montantes y antepechos opacos.
    vec3 vidrioBase = mix(vec3(0.045, 0.055, 0.065), vec3(0.2, 0.17, 0.13), fract(rv * 3.3) * 0.6);
    if (cl == 4) {
      vidrioBase = muro * 0.32 + vec3(0.01, 0.015, 0.02);
      float mont = 1.0 - tramo(fract(u / 1.5) - 0.5, -0.47, 0.47, du / 1.5 + 0.003);
      alb = mix(muro * 0.55, vec3(0.62, 0.64, 0.66), 0.25);
      vent = mix(0.72, wy * (1.0 - mont), lod);
      marco = (1.0 - vent) * 0.0;
    }
    if (cl == 5) {
      float mont = 1.0 - tramo(fract(u / max(vano * 0.5, 1.2)) - 0.5, -0.47, 0.47, du + 0.004);
      vent *= 1.0 - mont * 0.8;
    }
    // Persianas venecianas (estuco): abiertas a los lados de la ventana o cerradas encima.
    float pers = 0.0, cerrada = 0.0;
    vec3 colPers = fract(sem * 0.137) < 0.55 ? vec3(0.24, 0.31, 0.22) : fract(sem * 0.137) < 0.8 ? vec3(0.35, 0.24, 0.16) : vec3(0.5, 0.48, 0.42);
    if (cl == 2) {
      cerrada = step(rv, 0.28);
      float lados = tramo(abs(cu), ww * 0.5 + 0.01, ww * 0.5 + ww * 0.47, aaU) * wy * (1.0 - cerrada);
      pers = max(lados, vent * cerrada);
      float lamas = 0.82 + 0.18 * step(0.5, fract(z / 0.07));
      colPers *= mix(1.0, lamas, lodF);
      marco *= 0.6;
    }
    // Vidrio: interior (cortinas, penumbra) + reflejo del cielo por Fresnel.
    float cort = step(0.55, fract(rv * 5.7));
    vec3 vidrio = mix(vidrioBase, vec3(0.55, 0.5, 0.42), cort * 0.35 * (1.0 - oficina));
    // Cada eje se resuelve por su cuenta: de lejos, mirando oblicuo, las columnas de ventanas (machones) o las bandas de
    // planta siguen leyéndose aunque el otro eje ya no (torres lejanas de la foto aérea del Empire State: rayas
    // verticales claras y oscuras, no un tono liso).
    float lodU = 1.0 - smoothstep(0.2, 0.5, du / vano);
    float ventLejos = cl == 4 ? mix(ww * wh, mix(0.72, 1.0, wy) * 0.85, lodZ)
      : mix(ww, wx, lodU) * mix(wh, wy, lodZ) * mix(0.95, 1.0, max(lodU, lodZ));
    float ventM = mix(ventLejos, vent, lod);
    float marcoM = mix(0.08, marco, lod) * lodF + marco * (1.0 - lodF) * 0.4 * lod;
    float persM = mix(cl == 2 ? ww * wh * 0.75 : 0.0, pers, lod);
    vec3 colMarco = cl == 4 ? vec3(0.32, 0.34, 0.36) : mix(muro, vec3(0.93, 0.92, 0.88), 0.55);
    alb = mix(alb, colMarco, marcoM);
    alb = mix(alb, vidrio, ventM * (1.0 - cerrada));
    alb = mix(alb, colPers, persM);
    rug = mix(rug, 0.08, ventM * (1.0 - cerrada));
    // Reflejo: más en el muro cortina; el reflejo del vidrio no depende de la sombra (es el cielo).
    // Cada vidrio refleja distinto (inclinación de la hoja, persiana bajada, vidrio abierto): en la foto aérea, aun de
    // lejos, la fachada es un salpicado de vanos claros y oscuros; con un reflejo igual en todos, una caja lisa.
    float kRef = (cl == 4 ? 0.8 + 0.4 * fract(rv * 9.13) : 0.6 * (0.45 + 1.1 * fract(rv * 9.13)));
    if (cl != 4) {
      float bajada = step(0.8, fract(rv * 4.37)) * (1.0 - cerrada);
      alb = mix(alb, vec3(0.78, 0.74, 0.66), ventM * bajada * 0.85);
    }
    vec3 refl = cieloRef(R);
    if (cl == 4) refl *= mix(vec3(1.0), muro * 1.25, 0.45); // el vidrio tintado tiñe lo que refleja
    // Muro cortina: más cielo cuanto más alto (refleja menos ciudad y más cielo) y Fresnel.
    float alto = cl == 4 ? smoothstep(10.0, 160.0, z) : 0.0;
    emi += refl * (cl == 4 ? 0.3 + alto * 0.2 + fres * 0.7 : 0.04 + fres * 0.85) * ventM * (1.0 - cerrada) * kRef * (1.0 - uNoche * 0.85);
    // Balcones de forja de París (2.º y último piso corridos; antepechos en los demás).
    if (cl == 1) {
      float corrido = (fb == 1.0 || ft == 0.0) ? 1.0 : 0.0;
      float banda = tramo(cv, sill - 0.01, sill + 0.24, aaV) * (corrido > 0.5 ? 1.0 : wx);
      float barrotes = mix(0.55, 0.3 + 0.7 * step(0.55, fract(u / 0.13)), lodF);
      float losa = tramo(cv, sill - 0.06, sill - 0.01, aaV) * corrido;
      alb = mix(alb, vec3(0.07, 0.07, 0.075), banda * barrotes * mix(0.35, 0.85, lod));
      alb = mix(alb, muro * 1.05, losa * lodF);
      np.z += losa * lodF * 0.6;
    }
    // Noche: ventanas encendidas al azar (semilla fija).
    // Fotos nocturnas de Manhattan, Bogotá o Dubái (a partir de las 21 h): ~15–25 % de ventanas encendidas, agrupadas por
    // oficinas o pisos (tramos de 4 vanos × 2 plantas), cálidas en viviendas y mezcla cálida/fría en oficinas.
    // Lámina 12-11 (NY noche contra la foto de Commons): con el encendido por grupos de 4 vanos × 2 plantas y el
    // «ventana a ventana» solo con celdas de ≥ 6 px, a 960×540 la ciudad salía en bloques rectangulares. En la foto se
    // ven puntos sueltos y numerosos: aquí cada ventana decide sola hasta celdas de ~2 px; por debajo, tramos de planta
    // (rayas horizontales, como las oficinas lejanas de la foto) y solo con plantas de menos de ~1,3 px, el brillo medio.
    // Oficinas: plantas enteras encendidas (limpieza, turnos) entre muchas apagadas con alguna suelta; viviendas: pisos
    // de 3 vanos con casi todo encendido entre muchas ventanas sueltas.
    float escU = du / vano, escZ = dz / fh;
    // Ventana a ventana hasta celdas de ~1 px (cada celda es un punto encendido o apagado, como el grano de las fotos);
    // tramos de planta con plantas de ≥ ~0,7 px; por debajo, brillo medio atenuado. Con la media en cuanto la celda
    // bajaba de 2 px, las torres lejanas de Dubái o Bogotá salían de noche como columnas grises encendidas (la luz
    // media repartida por todo el muro, 0,15 lineal ≈ gris 110 en pantalla).
    float lodN = 1.0 - smoothstep(0.85, 1.5, max(escU, escZ));
    float lodP = 1.0 - smoothstep(1.0, 1.8, escZ);
    // Revisión 12-11: con ventanas sueltas al azar la noche se leía como ruido de puntos blancos. En la foto se encienden
    // y apagan plantas o pisos enteros (oficinas: tramos de 16 vanos de una planta; viviendas: pisos de 3 vanos) y cada
    // tramo tiene su temperatura de color (cálida 2700 K, neutra 3500 K, fría 4500–5000 K en oficinas), sin saturar.
    float rP = hs(vec2(floor(bi / 16.0) * 0.77 + sem * 1.3, ft * 1.17 + sem));
    float rA = hs(vec2(floor(bi / 3.0) * 1.91 + sem, ft * 2.53 + sem * 0.37));
    float rB = oficina > 0.5 ? rP : rA; // el bloque al que pertenece la ventana
    float tramoOn = step(rB, oficina > 0.5 ? 0.3 : 0.3);
    float pDentro = oficina > 0.5 ? 0.92 : 0.8, pFuera = oficina > 0.5 ? 0.03 : 0.05;
    float media = 0.3 * pDentro + 0.7 * pFuera;
    float encI = step(fract(rv * 17.3), mix(pFuera, pDentro, tramoOn));
    float encT = mix(pFuera, pDentro, step(oficina > 0.5 ? rP : hs(vec2(floor(bi / 6.0) + sem, ft * 1.7)), 0.3));
    float encM = mix(mix(media * 0.45, encT, lodP), encI, lodN);
    float tc = fract(rB * 7.7 + rv * 0.15 * (1.0 - oficina));
    vec3 calida = vec3(1.0, 0.66, 0.34), neutra = vec3(1.0, 0.82, 0.58), fria = vec3(0.8, 0.88, 1.0);
    vec3 luz = tc < (oficina > 0.5 ? 0.25 : 0.55) ? calida : tc < (oficina > 0.5 ? 0.55 : 0.88) ? neutra : fria;
    luz *= 0.75 + 0.25 * fract(rB * 13.7);
    // Proporción real del vano: de lejos solo emite la superficie de ventana (no el muro), también en el muro cortina.
    float areaLuz = mix(cl == 4 ? 0.5 : ww * wh, cl == 4 ? 0.5 * wy : ventM, lod);
    // Por debajo del píxel la ventana encendida se reparte en su celda: se compensa (con tope) para que el punto siga
    // leyéndose como en la foto sin quemarse en blanco.
    float realce = mix(1.0, 1.0 / max(areaLuz, 0.3), (1.0 - lod) * lodN * 0.45);
    emi += luz * areaLuz * realce * (1.0 - cerrada * 0.85) * encM * uNoche * 1.8;
  }
  // Luz de las farolas lavando el pie de las fachadas.
  // En la foto de noche de Manhattan las farolas y los escaparates doran las primeras plantas (hasta ~5 plantas); más
  // arriba la fachada solo recibe el resplandor anaranjado del cielo de ciudad (casi negro).
  emi += vec3(1.0, 0.66, 0.34) * uNoche * (0.42 * exp(-z / 6.0) + 0.05 * (1.0 - smoothstep(6.0, 22.0, z))) * gAlb;
  gAlb = alb; gRug = rug; gEmi += emi; gNp += np;
}

// Daño de combate (src/dano-ciudad.ts): hueco con las losas de los forjados al aire, anillo de hormigón saltado, hollín que
// sube por la fachada y brasas; de noche, el incendio ilumina las fachadas de alrededor. Todo sale de la distancia al
// centro del impacto (con ruido para que el borde sea irregular) y de los segundos desde que estalló.
void dano(vec3 N) {
  float fh = max(vInfo.z / 20.0, 1.0);
  for (int i = 0; i < ${MAX_GOLPES}; i++) {
    float R = uGolpeA[i].w;
    float edad = uGolpeB[i].x;
    if (R <= 0.0 || edad < 0.0) continue;
    float sem = uGolpeB[i].y;
    float fuego = uGolpeB[i].z;
    vec3 d = vMundo - uGolpeA[i].xyz;
    float dist = length(d);
    // El frente de la explosión barre la fachada en una fracción de segundo.
    float frente = R * 2.6 * (1.0 - exp(-edad / 0.1));
    float alcanzado = 1.0 - smoothstep(frente * 0.85, frente + 0.01, dist);
    float n1 = ruido(vec2(d.x + d.y * 0.7, d.z) * (2.4 / R) + sem);
    float n2 = ruido(vec2(d.x - d.y * 0.6, d.z) * (7.5 / R) + sem * 1.7);
    // Distancia deformada: el hollín sube más que baja y el contorno del hueco queda mordido.
    float rs = length(vec3(d.xy, d.z * (d.z > 0.0 ? 0.55 : 1.0))) / R * (0.78 + 0.5 * n1 + 0.2 * n2);
    float estela = ruido(vec2((d.x + d.y) * (1.3 / R) + sem, d.z * (0.3 / R)));
    float hueco = (1.0 - smoothstep(0.36, 0.46, rs)) * alcanzado;
    float borde = (1.0 - smoothstep(0.46, 0.64, rs)) * alcanzado - hueco;
    float hollin = (1.0 - smoothstep(0.5, 1.9, rs * (1.25 - 0.5 * estela))) * alcanzado;
    gAlb = mix(gAlb, gAlb * vec3(0.17, 0.15, 0.14), hollin * 0.92);
    gRug = mix(gRug, 0.98, hollin);
    vec3 hormigon = vec3(0.5, 0.48, 0.44) * (0.55 + 0.6 * ruido(vMundo.xy * 2.6 + vMundo.z * 2.2)) * (1.0 - 0.6 * hollin);
    gAlb = mix(gAlb, hormigon, borde * 0.9);
    float losa = tramo(fract(vZ / fh), 0.0, 0.14, 0.02);
    gAlb = mix(gAlb, mix(vec3(0.012, 0.01, 0.01), vec3(0.11, 0.105, 0.1), losa), hueco);
    gRug = mix(gRug, 0.92, max(hueco, borde));
    gNp *= 1.0 - max(hueco, borde);
    // Fuego: brasas en el hueco y en el borde, y destello de la explosión.
    float llama = fuego * (0.6 + 0.4 * ruido(vec2(edad * 6.0 + sem, d.z * 0.35 + d.x * 0.25)));
    float brasa = (hueco * (0.3 + 0.7 * ruido(vMundo.xy * 1.6 + vMundo.z * 2.0 + edad * 2.5)) + borde * 0.3) * llama;
    gEmi += vec3(1.0, 0.4, 0.09) * brasa * (1.5 + 2.4 * uNoche);
    gEmi += vec3(1.0, 0.78, 0.45) * exp(-edad / 0.22) * (1.0 - smoothstep(0.0, 2.4, dist / R)) * 3.0;
    // Luz del incendio sobre lo que mira al fuego (el humo de arriba y la calle no cuentan: solo las fachadas cercanas).
    float cara = clamp(dot(N, normalize(-d + vec3(0.0, 0.0, 0.001))) * 0.7 + 0.35, 0.0, 1.0);
    gEmi += gAlb * vec3(1.0, 0.5, 0.18) * llama * exp(-dist / (R * 3.4)) * cara * (0.7 + 3.4 * uNoche);
  }
}

void superficie(vec3 V) {
  int cl = int(vInfo.x + 0.5);
  vec3 N = normalize(vNMundo);
  float z = vZ;
  float sem = vInfo.y;
  vec2 xy = vMundo.xy;
  float d = max(fwidth(xy.x), fwidth(xy.y));
  if ((cl >= 1 && cl <= 5) || cl == 7) {
    fachada(cl, V, N);
  } else if (cl == 6) {
    // Medianera: revoco liso con manchas de humedad suaves.
    float r = ruido(vec2(vFac.x * 0.35, z * 0.25) + sem);
    gAlb *= 0.9 + 0.1 * r;
    gRug = 0.95;
  } else if (cl == 10 || cl == 14) {
    // Teja (hiladas a lo largo de las curvas de nivel, canales a lo largo del faldón) o pizarra.
    float paso = cl == 10 ? 0.135 : 0.09;
    float hil = fract(z / paso);
    float col = (vFac.x) / (cl == 10 ? 0.24 : 0.3);
    float k = 1.0 - smoothstep(0.02, 0.07, d);
    float pieza = hs(vec2(floor(col), floor(z / paso)));
    float t = mix(1.0, mix(0.72, 1.06, smoothstep(0.0, 0.45, hil)) * (0.9 + 0.2 * pieza), k);
    if (cl == 10) t *= mix(1.0, 0.9 + 0.1 * sin(fract(col) * 6.2832), k);
    float manchas = ruido(xy * 0.18 + sem) * 0.6 + ruido(xy * 0.9) * 0.4;
    gAlb *= t * (0.86 + 0.26 * manchas);
    if (cl == 10) gAlb = mix(gAlb, vec3(0.38, 0.33, 0.24), smoothstep(0.62, 0.95, ruido(xy * 0.35 + 3.1)) * 0.25);
    gRug = cl == 10 ? 0.8 : 0.55;
  } else if (cl == 11) {
    // Mansarda de zinc: juntas alzadas y buhardillas alineadas con las ventanas de la fachada.
    float vano = max(vInfo.w / 20.0, 0.8);
    float u = vFac.x;
    float du = max(fwidth(u), 1e-4);
    float lod = 1.0 - smoothstep(0.16, 0.42, du / vano);
    float cu = fract(u / vano) - 0.5;
    float zr = z - vFac.y;
    float junta = 1.0 - tramo(fract(u / 0.55), 0.06, 1.0, du / 0.55 + 0.01);
    gAlb *= 1.0 - junta * 0.12 * (1.0 - smoothstep(0.03, 0.08, du));
    float buh = tramo(cu, -0.2, 0.2, du / vano + 0.005) * tramo(zr, 0.35, 2.35, fwidth(zr) + 0.01);
    float vid = tramo(cu, -0.12, 0.12, du / vano + 0.005) * tramo(zr, 0.6, 2.0, fwidth(zr) + 0.01);
    float buhM = mix(0.28, buh, lod), vidM = mix(0.13, vid, lod);
    vec3 piedra = vec3(0.86, 0.83, 0.76);
    gAlb = mix(gAlb, piedra, buhM);
    gAlb = mix(gAlb, vec3(0.06, 0.07, 0.08), vidM);
    // El frente de la buhardilla es vertical: se ilumina como una fachada.
    vec3 hz = normalize(vec3(N.xy, 0.0001));
    gNp += (hz - N) * buh * lod;
    gRug = mix(0.5, 0.15, vidM);
    vec3 R = reflect(-V, N);
    gEmi += cieloRef(R) * 0.25 * vidM * (1.0 - uNoche);
    float rv = hs(vec2(floor(u / vano), sem));
    gEmi += vec3(1.0, 0.7, 0.42) * vidM * step(0.62, rv) * uNoche * 1.5;
  } else if (cl == 12) {
    // Terrasson de zinc: bandas de chapa.
    float k = 1.0 - smoothstep(0.03, 0.1, d);
    gAlb *= mix(1.0, 0.9 + 0.1 * step(0.08, fract(xy.x / 0.6)), k) * (0.92 + 0.12 * ruido(xy * 0.3 + sem));
    gRug = 0.45;
  } else if (cl == 13) {
    // Azotea: grava o tela asfáltica con parches.
    float g = ruido(xy * 2.7) * 0.5 + ruido(xy * 0.4 + sem) * 0.5;
    gAlb *= 0.84 + 0.3 * g;
    float parche = step(0.72, ruido(floor(xy / 4.0) + sem));
    gAlb = mix(gAlb, gAlb * 0.82, parche * 0.6);
    gRug = 0.95;
  } else if (cl == 21) {
    // Toldo: a rayas en la mitad de los comercios.
    float rayas = step(0.5, fract(vFac.x / 0.45)) * step(0.5, fract(sem * 0.173));
    gAlb = mix(gAlb, vec3(0.9, 0.88, 0.82), rayas * (1.0 - smoothstep(0.08, 0.2, fwidth(vFac.x))));
    gRug = 0.9;
    gEmi += gAlb * uNoche * 0.08;
  } else if (cl == 22) {
    // Chimenea: revoco con hollín arriba y, por encima de su «alero», la hilera de cañones de barro.
    gAlb *= 0.9 + 0.1 * ruido(xy * 3.0);
    float top = vFac.y;
    gAlb *= 1.0 - 0.25 * smoothstep(top - 0.6, top, z);
    float canon = step(top, z);
    float hueco = step(0.72, fract((xy.x + xy.y) / 0.42));
    gAlb = mix(gAlb, mix(vec3(0.62, 0.33, 0.21), vec3(0.18, 0.12, 0.1), hueco), canon);
  }
  // Oclusión ambiental horneada.
  gAlb *= vFac.w;
  // Oclusión de contacto en la base de las fachadas (la calle y los vecinos tapan el cielo: ~25 % más oscuro a pie de
  // calle, se desvanece en los primeros ~6 m, como en las fotos aéreas de referencia) y suciedad que sube del suelo.
  if (cl <= 7 && abs(N.z) < 0.5) {
    float pie = 1.0 - smoothstep(0.0, 6.0, z);
    gAlb *= 1.0 - 0.25 * pie * pie;
    gAlb *= 1.0 - 0.06 * smoothstep(0.45, 0.9, ruido(vec2(vFac.x * 0.6, z * 1.4) + sem)) * (1.0 - smoothstep(0.0, 2.5, z));
  }
  dano(N);
}
`;

/**
 * Profundidad: MapLibre pinta las capas 3D con gl.depthRange(0, x), x ≈ 0,98–0,995 según cuántas capas haya. Aquí se
 * pinta todo con depthRange(0, 1) —el mapa de sombras sale entero y se compara sin sorpresas— y en el paso principal
 * cada material lleva su profundidad al rango de MapLibre en el sombreador de vértices, para que árboles, monumentos y
 * el resto de capas 3D se ocluyan bien con los edificios.
 */
const parchearProfundidad = (s: {vertexShader: string; uniforms: Record<string, unknown>}) => {
  s.uniforms.uRangoProf = uniformes.uRangoProf;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec2 uRangoProf;')
    .replace(/}\s*$/, '  gl_Position.z = (2.0 * uRangoProf.x - 1.0) * gl_Position.w + (uRangoProf.y - uRangoProf.x) * (gl_Position.z + gl_Position.w);\n}');
};

const crearMaterial = () => {
  const mat = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.9, metalness: 0});
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    parchearProfundidad(s);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += aDesp;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uFundido < 0.999 && bayer4(gl_FragCoord.xy) > uFundido) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        gAlb = diffuseColor.rgb; gRug = 0.9; gMet = 0.0; gEmi = vec3(0.0); gNp = vec3(0.0);
        superficie(normalize(vViewPosition));
        diffuseColor.rgb = gAlb;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRug;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMet;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + gNp);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmi;')
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        {
          float dist = length(vViewPosition);
          float kn = smoothstep(uNieblaD.x, uNieblaD.y, dist);
          // Bruma de distancia: de día, a lo sumo un 55 % (la foto aérea del Empire State conserva el dibujo de las torres
          // del fondo bajo la calima); de noche, la oscuridad tapa más.
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uNiebla, kn * mix(0.55, 0.85, uNoche));
        }`);
  };
  mat.customProgramCacheKey = () => 'ee-edificios-v10';
  return mat;
};

/**
 * Lo que sube cada vértice (aDesp, en unidades del objeto): al terreno o al tablero de un puente. También en el paso del
 * mapa de sombras (si no, la sombra saldría del edificio a ras de suelo).
 */
const conDesplazamiento = <M extends THREE.Material>(m: M, clave: string) => {
  const antes = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    antes?.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDesp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += aDesp;');
  };
  m.customProgramCacheKey = () => clave;
  return m;
};
/** Profundidad para el mapa de sombras (se pinta con depthRange(0, 1): sin parche de rango). */
const materialSombraEdificios = conDesplazamiento(new THREE.MeshDepthMaterial(), 'ee-edificios-sombra-v1');

/** Material de los puentes (src/ciudad-puentes.ts): piedra, acero u hormigón por vértice, con el relevo por tramas. */
const crearMaterialPuente = () => {
  const mat = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.86, metalness: 0});
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFundido = uniformes.uFundido;
    parchearProfundidad(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uFundido;
float bayerP(vec2 p) {
  ivec2 i = ivec2(mod(floor(p), 4.0));
  const float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  return (m[i.x + i.y * 4] + 0.5) / 16.0;
}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uFundido < 0.999 && bayerP(gl_FragCoord.xy) > uFundido) discard;`);
  };
  mat.customProgramCacheKey = () => 'ee-puentes-v1';
  return mat;
};

// ── Puentes y terreno: lo que pone la vida de calle (src/ciudad-vida3d.ts) ─────────────────────────────────────────
/**
 * Puentes en volumen: geometría en metros locales de la vida de calle (origen Mercator ox, oy; s unidades Mercator por
 * metro; y al norte) y, para los edificios que van encima (el Ponte Vecchio), la altura del tablero en un punto Mercator
 * (null si no hay puente debajo).
 */
export type PuentesCiudad = {geometria: THREE.BufferGeometry; marco: {ox: number; oy: number; s: number};
  sobrePuente: (mx: number, my: number) => number | null};
const puentesDe = new WeakMap<MapLibre, {datos: PuentesCiudad; version: number}>();
let versionPuentes = 0;
/** La vida de calle entrega aquí sus puentes (y los vuelve a entregar al replantar). */
export const ponerPuentesCiudad = (map: MapLibre, datos: PuentesCiudad) => {
  versionPuentes++;
  puentesDe.set(map, {datos, version: versionPuentes});
  map.triggerRepaint();
};

// ── Teselas ─────────────────────────────────────────────────────────────────────────
type Canon = {z: number; x: number; y: number; key: string};
type Entrada = {canon: Canon; grupo: THREE.Group; usado: number; version: number; triangulos: number; ms: number; edificios: number;
  ocultos: number;
  /** Edificio de cada vértice (malla y halo), cajas de los edificios y lo que sube cada uno (terreno, puente). */
  vEd: Uint32Array; haloEd: Uint32Array; refs: Float32Array; escala: number; desp: THREE.BufferAttribute; haloDesp: THREE.BufferAttribute;
  vDesp: string; detalle: Detalle};
type Detalle = EntradaTesela['detalle'];

/**
 * Nivel de detalle por distancia (src/edificios-geometria.ts): el completo (2: chimeneas, equipos de azotea, toldos) solo
 * en las teselas donde un metro mide al menos PX_METRO_DETALLE píxeles en su punto más cercano a la cámara; las demás,
 * el medio (1: mismas cubiertas, medianeras y halo, sin piezas pequeñas). A z15 con 60° la cámara está a más de 1,4 km
 * de todo y una chimenea mide menos de un píxel: toda la ciudad va en el medio. Con histéresis (vuelve al completo
 * por encima de PX_METRO_DETALLE y lo deja por debajo de PX_METRO_SIMPLE) para que dentro de un plano no oscile. Ventanas,
 * marcos, impostas y cornisas no son geometría en ningún nivel: las pinta el sombreador.
 */
const PX_METRO_DETALLE = 1.6;
const PX_METRO_SIMPLE = 1.2;

/** Lado de una tesela en metros (en su latitud central) y su esquina suroeste en coordenadas Mercator. */
const geoTesela = (c: Canon) => {
  const n = 2 ** c.z;
  const latC = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (c.y + 0.5)) / n))) * 180) / Math.PI;
  const tam = (40075016.686 * Math.cos((latC * Math.PI) / 180)) / n;
  return {tam, mx: c.x / n, my: (c.y + 1) / n, kt: 1 / n / tam};
};

type VtFeature = {type: number; id?: number; properties: Record<string, unknown>; loadGeometry: () => {x: number; y: number}[][]};
type VtLayer = {length: number; extent: number; feature: (i: number) => VtFeature};

/** Lee los edificios de la tesela de MapLibre (su índice de entidades ya descodificado). */
const leerTesela = (tile: unknown, c: Canon, tam: number): EntradaEdificio[] => {
  const fi = (tile as {latestFeatureIndex?: {rawTileData?: unknown; loadVTLayers?: () => Record<string, VtLayer>}}).latestFeatureIndex;
  if (!fi?.rawTileData || !fi.loadVTLayers) return [];
  const capa = fi.loadVTLayers()?.building;
  if (!capa) return [];
  const ext = capa.extent || 4096;
  const sal: EntradaEdificio[] = [];
  for (let i = 0; i < capa.length; i++) {
    const f = capa.feature(i);
    if (f.type !== 3) continue;
    const p = f.properties;
    if (p.hide_3d === true || p.hide_3d === 'true') continue;
    const h = Number(p.render_height ?? p.height ?? 6) || 6;
    const h0 = Number(p.render_min_height ?? p.min_height ?? 0) || 0;
    const geom = f.loadGeometry();
    let actual: EntradaEdificio | null = null;
    let signoExt = 0;
    for (const anillo of geom) {
      if (anillo.length < 4) continue;
      let A = 0;
      for (let k = 0, j = anillo.length - 1; k < anillo.length; j = k++) A += anillo[j].x * anillo[k].y - anillo[k].x * anillo[j].y;
      if (A === 0) continue;
      if (!signoExt) signoExt = Math.sign(A);
      const plano: number[] = [];
      for (const q of anillo) plano.push((q.x / ext) * tam, (1 - q.y / ext) * tam);
      if (Math.sign(A) === signoExt || !actual) {
        const id = typeof f.id === 'number' ? f.id : Math.floor(Math.abs(anillo[0].x * 7919 + anillo[0].y * 104729 + c.x * 31 + c.y));
        actual = {id, anillos: [plano], h, h0, colour: typeof p.colour === 'string' ? p.colour : undefined};
        sal.push(actual);
      } else actual.anillos.push(plano);
    }
  }
  return sal;
};

const aGeometria = (s: SalidaTesela) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3, false));
  g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(s.col, 3, true));
  g.setAttribute('aU', new THREE.BufferAttribute(s.u, 1));
  g.setAttribute('aAlt', new THREE.BufferAttribute(s.alt, 2, false));
  g.setAttribute('aAo', new THREE.BufferAttribute(s.ao, 1, true));
  g.setAttribute('aInfo', new THREE.BufferAttribute(s.info, 4, false));
  g.setIndex(new THREE.BufferAttribute(s.idx, 1));
  g.computeBoundingSphere();
  const desp = new THREE.BufferAttribute(new Float32Array(s.pos.length / 3), 1);
  g.setAttribute('aDesp', desp);
  const h = new THREE.BufferGeometry();
  h.setAttribute('position', new THREE.BufferAttribute(s.haloPos, 3));
  h.setAttribute('color', new THREE.BufferAttribute(s.haloCol, 4, true));
  h.setIndex(new THREE.BufferAttribute(s.haloIdx, 1));
  const haloDesp = new THREE.BufferAttribute(new Float32Array(s.haloPos.length / 3), 1);
  h.setAttribute('aDesp', haloDesp);
  return {g, h, desp, haloDesp};
};

// ── Capa ────────────────────────────────────────────────────────────────────────────
const MAX_TESELAS = 90;
/** Presupuesto por fotograma (ms) para leer teselas (y construirlas, si no hay workers) mientras el mapa se mueve. */
const PRESUPUESTO = 24;
/** Presupuesto por fotograma con el mapa quieto (antes 400 ms: la página se quedaba bloqueada leyendo teselas). */
const PRESUPUESTO_QUIETO = 60;

class CapaEdificios implements CustomLayerInterface {
  id = PREFIJO_CIUDAD + 'edificios3d';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.PerspectiveCamera();
  private escena = new THREE.Scene();
  private raiz = new THREE.Group();
  private material = crearMaterial();
  private matHalo = new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2});
  /** Puentes (de la vida de calle) y su versión puesta. */
  private puentes: THREE.Mesh | null = null;
  private versionPuentesPuesta = -1;
  private matPuente = crearMaterialPuente();
  /** Suelo de la sombra sobre el relieve: una rejilla que sigue el terreno (sin relieve, un plano). */
  private sueloRejilla: THREE.BufferGeometry | null = null;
  private sol = new THREE.DirectionalLight('#FFF3E2', 2.7);
  private hemi = new THREE.HemisphereLight('#D6E3F5', '#9C8F7C', 1.05);
  private planoSombra: THREE.Mesh;
  private veloSol: THREE.Mesh;
  private cache = new Map<string, Entrada>();
  private fotograma = 0;
  private origen: {lng: number; lat: number; mx: number; my: number; k: number} | null = null;
  /** Último informe (banco de pruebas, perfil). */
  informe = {teselas: 0, construidas: 0, edificios: 0, ocultos: 0, triangulos: 0, msConstruccion: 0, msFotograma: 0,
    pendientes: 0, totalConstruidas: 0, msTotal: 0, msMaxTesela: 0, sobrePuente: 0};
  private totales = {n: 0, ms: 0, max: 0};
  /** Edificios subidos al tablero de un puente (informe). */
  private sobrePuente = 0;

  constructor() {
    this.camara.matrixAutoUpdate = false;
    this.camara.matrixWorldAutoUpdate = false;
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(4096, 4096);
    this.sol.shadow.bias = -0.00025;
    this.sol.shadow.normalBias = 0.35;
    this.sol.shadow.radius = 3;
    this.sol.shadow.blurSamples = 12;
    this.sol.shadow.autoUpdate = true;
    const sc = this.sol.shadow.camera;
    sc.up.set(0, 0, 1);
    this.escena.add(this.raiz, this.sol, this.sol.target, this.hemi);
    // Sombra en el suelo por multiplicación (no por mezcla con un color): oscurece en la misma proporción el asfalto
    // oscuro de la vida de calle (src/ciudad-vida3d.ts) y la acera clara; con mezcla, sobre el asfalto no se veía.
    const matSombra = new THREE.ShadowMaterial({color: '#5A6684', opacity: 1, depthWrite: false, toneMapped: false,
      blending: THREE.MultiplyBlending, premultipliedAlpha: true});
    matSombra.onBeforeCompile = (sh) => {
      parchearProfundidad(sh);
      sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
        'gl_FragColor = vec4( mix( vec3( 1.0 ), color, opacity * ( 1.0 - getShadowMask() ) ), 1.0 );');
    };
    matSombra.customProgramCacheKey = () => 'ee-sombra-suelo-v3';
    this.planoSombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matSombra);
    // Luz cálida del sol bajo sobre el suelo de MapLibre (hora dorada): un velo que multiplica, debajo de la sombra.
    this.veloSol = new THREE.Mesh(this.planoSombra.geometry, new THREE.MeshBasicMaterial({color: '#FFFFFF', transparent: true,
      blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, toneMapped: false}));
    this.veloSol.renderOrder = 1.5;
    for (const [m, k] of [[this.veloSol.material, 'velo'], [this.matHalo, 'halo']] as [THREE.Material, string][]) {
      m.onBeforeCompile = parchearProfundidad;
      m.customProgramCacheKey = () => 'ee-edificios-' + k + '-v1';
    }
    conDesplazamiento(this.matHalo, 'ee-edificios-halo-v2');
    this.veloSol.frustumCulled = false;
    this.escena.add(this.veloSol);
    this.planoSombra.receiveShadow = true;
    this.planoSombra.renderOrder = 2;
    this.planoSombra.frustumCulled = false;
    this.escena.add(this.planoSombra);
    capas.add(this);
  }

  repintar() {
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      this.renderer.toneMappingExposure = 0.95;
      this.gl = gl;
      // Las mallas de las teselas se suben de nuevo al contexto nuevo (Three.js las vuelve a crear solo).
    }
  }

  onRemove() {
    /* La caché se conserva entre recargas del estilo (mismo contexto). */
  }

  /** Teselas de edificios en pantalla (las de MapLibre, sin repetir ni solaparse). */
  private teselasVisibles(): {canon: Canon; tile: unknown}[] {
    const tm = (this.map as unknown as {style?: {tileManagers?: Record<string, {getRenderableIds: () => string[];
      getTileByID: (id: string) => {tileID: {canonical: {z: number; x: number; y: number; key: string}}}}>}}).style?.tileManagers?.[FUENTE_CIUDAD];
    if (!tm) return [];
    const vistas = new Map<string, {canon: Canon; tile: unknown}>();
    for (const id of tm.getRenderableIds()) {
      const tile = tm.getTileByID(id);
      const c = tile?.tileID?.canonical;
      if (!c || c.z < 12) continue;
      const k = `${c.z}/${c.x}/${c.y}`;
      if (!vistas.has(k)) vistas.set(k, {canon: {z: c.z, x: c.x, y: c.y, key: k}, tile});
    }
    // Si están una tesela y alguna de sus hijas, fuera la madre (habría dos edificios en el mismo sitio).
    const lista = [...vistas.values()];
    return lista.filter(({canon: a}) => !lista.some(({canon: b}) => b.z > a.z && (b.x >> (b.z - a.z)) === a.x && (b.y >> (b.z - a.z)) === a.y));
  }

  /** Nivel de detalle que toca a una tesela con la cámara de este fotograma (ver PX_METRO_DETALLE). */
  private detalleDe(canon: Canon, actual: Detalle | undefined, cam: THREE.Vector3, total: THREE.Matrix4, ancho: number, alto: number): Detalle {
    const base: Detalle = canon.z >= 14 ? 2 : canon.z === 13 ? 1 : 0;
    if (!OPTIMIZAR_3D || base < 2) return base;
    const o = this.origen!;
    const {mx, my} = geoTesela(canon);
    const lado = 1 / 2 ** canon.z / o.k;
    const x0 = (mx - o.mx) / o.k, y0 = -(my - o.my) / o.k;
    // Punto de la tesela más cercano a la cámara (a ras de suelo o a media altura de los edificios).
    const p = new THREE.Vector3(Math.min(Math.max(cam.x, x0), x0 + lado), Math.min(Math.max(cam.y, y0), y0 + lado), Math.min(Math.max(cam.z, 0), 30));
    // Píxeles que mide un metro allí: un segmento perpendicular a la mirada, proyectado.
    const d = new THREE.Vector3(p.x - cam.x, p.y - cam.y, 0);
    if (d.lengthSq() < 1e-6) d.set(1, 0, 0);
    d.normalize();
    const a = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(total);
    const b = new THREE.Vector4(p.x - d.y, p.y + d.x, p.z, 1).applyMatrix4(total);
    if (a.w <= 0 || b.w <= 0) return 2;
    const pxm = Math.hypot((b.x / b.w - a.x / a.w) * ancho * 0.5, (b.y / b.w - a.y / a.w) * alto * 0.5);
    if (actual === 2) return pxm >= PX_METRO_SIMPLE ? 2 : 1;
    return pxm >= PX_METRO_DETALLE ? 2 : 1;
  }

  /** Lo que necesita el constructor de la malla: edificios de la tesela y monumentos que caen en ella. */
  private entrada(canon: Canon, tile: unknown, detalle: Detalle): EntradaTesela {
    const {tam} = geoTesela(canon);
    const edificios = leerTesela(tile, canon, tam);
    const n = 2 ** canon.z;
    const ocultas = (config.ocultas ?? []).map((o) => {
      const mc = MercatorCoordinate.fromLngLat({lng: o.en[0], lat: o.en[1]});
      return {x: (mc.x * n - canon.x) * tam, y: (1 - (mc.y * n - canon.y)) * tam, r: o.radio};
    }).filter((o) => o.x > -o.r - 50 && o.y > -o.r - 50 && o.x < tam + o.r + 50 && o.y < tam + o.r + 50);
    // Europa del Este (Kiev, Minsk, Moscú, Járkov, Bucarest…): cubiertas de chapa pintada verde y gris, no teja.
    const lon = ((canon.x + 0.5) / n) * 360 - 180;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (canon.y + 0.5)) / n))) * 180) / Math.PI;
    const chapaEste = aspecto() === 'europa' && lon > 22 && lon < 60 && lat > 43 && lat < 62;
    return {edificios, tam, detalle, aspecto: aspecto(), ocultas, chapaEste};
  }

  /** Malla de Three.js de una tesela construida (en el worker o aquí). */
  private montar(canon: Canon, s: SalidaTesela, v: number, detalle: Detalle) {
    const {g, h, desp, haloDesp} = aGeometria(s);
    const grupo = new THREE.Group();
    const malla = new THREE.Mesh(g, this.material);
    malla.customDepthMaterial = materialSombraEdificios;
    malla.scale.setScalar(s.escala);
    malla.castShadow = true;
    malla.receiveShadow = true;
    malla.frustumCulled = false;
    const halo = new THREE.Mesh(h, this.matHalo);
    halo.renderOrder = 1;
    halo.frustumCulled = false;
    grupo.add(malla, halo);
    const anterior = this.cache.get(canon.key);
    if (anterior) this.liberar(anterior);
    const e: Entrada = {canon, grupo, usado: this.fotograma, version: v, triangulos: s.triangulos, ms: s.ms, edificios: s.edificios,
      ocultos: s.ocultos, vEd: s.vEd, haloEd: s.haloEd, refs: s.refs, escala: s.escala, desp, haloDesp, vDesp: '', detalle};
    this.cache.set(canon.key, e);
    this.totales.n++;
    this.totales.ms += s.ms;
    this.totales.max = Math.max(this.totales.max, s.ms);
    return e;
  }

  // ── Workers ──────────────────────────────────────────────────────────────────────
  private trabajadores: {w: Worker; ocupado: number}[] | null = null;
  private sinTrabajadores = false;
  private enCurso = new Map<string, {version: number; id: number; detalle: Detalle}>();
  private siguienteId = 1;

  private pool() {
    if (this.trabajadores || this.sinTrabajadores) return this.trabajadores;
    try {
      const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
      this.trabajadores = Array.from({length: n}, () => {
        const w = new Worker(new URL('./edificios-trabajador.ts', import.meta.url), {type: 'module'});
        const t = {w, ocupado: 0};
        w.onmessage = (e: MessageEvent<{id: number; s?: SalidaTesela; error?: string}>) => {
          t.ocupado--;
          this.recibir(e.data);
        };
        w.onerror = (e) => {
          console.warn('[edificios3d] el worker falló; se construye en el hilo principal', e.message);
          this.sinTrabajadores = true;
          this.trabajadores = null;
          this.enCurso.clear();
          this.map?.triggerRepaint();
        };
        return t;
      });
    } catch {
      this.sinTrabajadores = true;
      this.trabajadores = null;
    }
    return this.trabajadores;
  }

  private recibir(r: {id: number; s?: SalidaTesela; error?: string}) {
    for (const [k, p] of this.enCurso) {
      if (p.id !== r.id) continue;
      this.enCurso.delete(k);
      if (r.s && p.version === version) {
        const [z, x, y] = k.split('/').map(Number);
        this.montar({z, x, y, key: k}, r.s, p.version, p.detalle);
      } else if (r.error) console.warn('[edificios3d] tesela', k, r.error);
      break;
    }
    this.map?.triggerRepaint();
  }

  /** Encarga una tesela al worker menos ocupado (o la construye aquí si no hay workers). */
  private encargar(canon: Canon, tile: unknown, detalle: Detalle): Entrada | null {
    const pool = this.pool();
    const ent = this.entrada(canon, tile, detalle);
    if (!pool) return this.montar(canon, construirTesela(ent), version, detalle);
    const t = pool.reduce((a, b) => (b.ocupado < a.ocupado ? b : a));
    const id = this.siguienteId++;
    t.ocupado++;
    this.enCurso.set(canon.key, {version, id, detalle});
    t.w.postMessage({id, entrada: ent});
    return null;
  }

  private liberar(e: Entrada) {
    this.raiz.remove(e.grupo);
    e.grupo.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }

  /** Matriz de MapLibre (Mercator → recorte) y metros del marco local (x este, y norte, z arriba) desde el origen. */
  private matrices(mainMatrix: ArrayLike<number>) {
    const c = this.map.getCenter();
    const mc = MercatorCoordinate.fromLngLat(c);
    // El origen se queda mientras la cámara siga a menos de 4 km: el marco no se mueve con ella.
    if (!this.origen || Math.hypot(mc.x - this.origen.mx, mc.y - this.origen.my) / this.origen.k > 4000) {
      this.origen = {lng: c.lng, lat: c.lat, mx: mc.x, my: mc.y, k: mc.meterInMercatorCoordinateUnits()};
    }
    const o = this.origen;
    const total = new THREE.Matrix4().fromArray(Array.from(mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.mx, o.my, 0))
      .multiply(new THREE.Matrix4().makeScale(o.k, -o.k, o.k));
    return total;
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    // Modo rendimiento de la vista previa (src/fluidez.ts): mapa de sombras de 2048 en vez de 4096 (la cuarta parte de texeles).
    const lado = enRendimiento(this.map) ? 2048 : 4096;
    if (this.sol.shadow.mapSize.x !== lado) {
      this.sol.shadow.mapSize.set(lado, lado);
      this.sol.shadow.map?.dispose();
      (this.sol.shadow as unknown as {map: THREE.WebGLRenderTarget | null}).map = null;
    }
    const z = this.map.getZoom();
    if (!config.activo || z < ZOOM_EDIFICIOS_3D || !this.renderer) return;
    const t0 = performance.now();
    this.fotograma++;
    const total = this.matrices(opciones.defaultProjectionData.mainMatrix);
    const o = this.origen!;

    // Cámara: proyección × traslación a su posición (la vista de Three.js queda centrada en ella: reflejos y brillos
    // especulares bien orientados), con los ejes del mundo.
    const inv = total.clone().invert();
    const c4 = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(inv);
    const cam = Math.abs(c4.w) > 1e-12 ? new THREE.Vector3(c4.x / c4.w, c4.y / c4.w, c4.z / c4.w) : new THREE.Vector3(0, 0, 1000);
    this.camara.position.copy(cam);
    this.camara.matrixWorld.makeTranslation(cam.x, cam.y, cam.z);
    this.camara.matrixWorldInverse.makeTranslation(-cam.x, -cam.y, -cam.z);
    this.camara.projectionMatrix.copy(total).multiply(this.camara.matrixWorld);
    this.camara.projectionMatrixInverse.copy(this.camara.projectionMatrix).invert();

    this.ponerGolpes(o);

    // Teselas: las que están a la vista, construidas (con presupuesto mientras se mueve el mapa).
    const visibles = this.teselasVisibles();
    let pendientes = 0;
    let gastado = 0;
    let construidas = 0;
    // Quieto, más presupuesto (el render de vídeo espera a que esté todo), pero acotado: con 400 ms un fotograma podía
    // bloquear la página leyendo teselas; ahora se reparte en varios fotogramas seguidos (la capa pide otro mientras falte).
    const presupuesto = this.map.isMoving() ? PRESUPUESTO : OPTIMIZAR_3D ? PRESUPUESTO_QUIETO : 400;
    const ancho = gl.drawingBufferWidth, alto = gl.drawingBufferHeight;
    const usar: Entrada[] = [];
    // Primero las más cercanas al centro.
    const centro = MercatorCoordinate.fromLngLat(this.map.getCenter());
    visibles.sort((a, b) => {
      const da = Math.hypot((a.canon.x + 0.5) / 2 ** a.canon.z - centro.x, (a.canon.y + 0.5) / 2 ** a.canon.z - centro.y);
      const db = Math.hypot((b.canon.x + 0.5) / 2 ** b.canon.z - centro.x, (b.canon.y + 0.5) / 2 ** b.canon.z - centro.y);
      return da - db;
    });
    for (const v of visibles) {
      let e = this.cache.get(v.canon.key);
      const detalle = this.detalleDe(v.canon, e?.detalle, cam, total, ancho, alto);
      if (!e || e.version !== version || e.detalle !== detalle) {
        const encargo = this.enCurso.get(v.canon.key);
        if (encargo && encargo.version === version && encargo.detalle === detalle) {
          pendientes++;
        } else if (gastado > presupuesto) {
          pendientes++;
        } else {
          const t = performance.now();
          const hecha = this.encargar(v.canon, v.tile, detalle);
          gastado += performance.now() - t;
          if (hecha) {
            construidas++;
            e = hecha;
          } else pendientes++;
        }
        if (!e || e.version !== version || e.detalle !== detalle) {
          if (e) {
            e.usado = this.fotograma;
            usar.push(e); // la versión anterior mientras tanto
          }
          continue;
        }
      }
      e.usado = this.fotograma;
      usar.push(e);
    }
    // Colocar cada tesela en el marco local; fuera las que no se usan.
    const enUso = new Set(usar);
    for (const e of this.cache.values()) {
      if (!enUso.has(e)) {
        if (e.grupo.parent) this.raiz.remove(e.grupo);
        continue;
      }
      const {mx, my, kt} = geoTesela(e.canon);
      e.grupo.position.set((mx - o.mx) / o.k, -(my - o.my) / o.k, 0);
      e.grupo.scale.setScalar(kt / o.k);
      if (!e.grupo.parent) this.raiz.add(e.grupo);
    }
    // Cada edificio, a su altura: el terreno (el punto más bajo de su planta) o el tablero del puente que lo lleva.
    const claveDesp = `${versionTerreno(this.map)}|${puentesDe.get(this.map)?.version ?? 0}`;
    for (const e of usar) if (e.vDesp !== claveDesp) this.desplazar(e, claveDesp);
    // Puentes de la vida de calle, en el marco local de los edificios.
    const pu = puentesDe.get(this.map);
    if (pu && pu.version !== this.versionPuentesPuesta) {
      if (this.puentes) {
        this.raiz.remove(this.puentes);
        this.puentes.geometry.dispose();
      }
      this.puentes = new THREE.Mesh(pu.datos.geometria, this.matPuente);
      this.puentes.castShadow = this.puentes.receiveShadow = true;
      this.puentes.frustumCulled = false;
      this.raiz.add(this.puentes);
      this.versionPuentesPuesta = pu.version;
    }
    if (this.puentes && pu) {
      const m = pu.datos.marco;
      this.puentes.position.set((m.ox - o.mx) / o.k, -(m.oy - o.my) / o.k, 0);
      this.puentes.scale.setScalar(m.s / o.k);
    }
    if (this.cache.size > MAX_TESELAS) {
      const viejas = [...this.cache.values()].filter((e) => !enUso.has(e)).sort((a, b) => a.usado - b.usado);
      for (const e of viejas.slice(0, this.cache.size - MAX_TESELAS)) {
        this.liberar(e);
        this.cache.delete(e.canon.key);
      }
    }

    // Luz, sombras y bruma.
    const sol = solDe(o.lat);
    {
      const {valores} = solCiudad(o.lat);
      fijarSolCiudad(...valores);
    }
    const noche = config.noche;
    uniformes.uNoche.value = noche ? 1 : 0;
    uniformes.uDorada.value = sol.dorada;
    // Cielo de noche que reflejan los vidrios: el de ciudad, con el resplandor pardo-anaranjado del alumbrado en el
    // horizonte (fotos de Manhattan, Dubái y Kiev), no un azul de luna.
    uniformes.uCenit.value.copy(noche ? new THREE.Color('#121218') : sol.cenit);
    uniformes.uHorizonte.value.copy(noche ? new THREE.Color('#3A2C24') : sol.horizonte);
    uniformes.uSueloRef.value.copy(noche ? new THREE.Color('#0B0C10') : new THREE.Color('#5F584C'));
    // De día el vidrio refleja el cielo físico del sol de la ciudad (src/cielo-entorno.ts) con la luminancia de la cúpula de
    // degradado con que se calibró (sol.cenit, sol.horizonte quedan para la noche y la prueba de antes).
    {
      const {azimut, elevacion: el} = solCiudad(o.lat);
      uniformes.uCieloTex.value = panoramaFisicoZ({azimut, elevacion: el});
      uniformes.uCieloEsc.value = escalaCieloCiudad(el, DEGRADADO_FACHADAS);
    }
    // Noche de ciudad (fotos de Manhattan, Bogotá, Dubái): el muro es casi negro con un tinte pardo del resplandor de
    // sodio/LED que sube de las calles; con el cielo azul luna (#2E3B5C × 0,5) las manzanas salían azul marino.
    this.hemi.color.copy(noche ? new THREE.Color('#2A2A31') : sol.cielo);
    this.hemi.groundColor.copy(noche ? new THREE.Color('#4A3220') : sol.suelo);
    this.hemi.intensity = noche ? 0.42 : sol.hemi;
    this.sol.color.copy(noche ? new THREE.Color('#8FA0C0') : sol.color);
    this.sol.intensity = noche ? 0.1 : sol.intensidad;
    this.sol.castShadow = !noche;
    // Bruma: la del cielo del estilo (fog-color), para que los edificios lejanos se fundan como el suelo de MapLibre.
    const niebla = (this.map.getSky() as Record<string, unknown> | undefined)?.['fog-color'];
    uniformes.uNiebla.value.set('#E8DCCB');
    if (typeof niebla === 'string') {
      try {
        uniformes.uNiebla.value.set(niebla);
      } catch { /* color no válido: el de por defecto */ }
    }
    this.ajustarSombra(sol, cam, total);
    // Relevo de las extrusiones de MapLibre (src/ciudad3d.ts, RELEVO_EDIFICIOS): entrada por tramas según el zoom.
    const [r0, r1] = RELEVO_EDIFICIOS;
    const fundido = Math.min(1, Math.max(0, (z - r0) / (r1 - r0)));
    uniformes.uFundido.value = fundido;
    (this.planoSombra.material as THREE.ShadowMaterial).opacity = (noche ? 0 : sol.sombra) * fundido;
    (this.planoSombra.material as THREE.ShadowMaterial).color.copy(sol.tinteSombra);
    this.matHalo.opacity = (noche ? 0.55 : 1) * fundido;
    const velo = this.veloSol.material as THREE.MeshBasicMaterial;
    velo.color.set('#FFFFFF').lerp(new THREE.Color('#FFE2BE'), noche ? 0 : sol.dorada * fundido);
    this.veloSol.visible = !noche && sol.dorada > 0.01;
    this.veloSol.position.copy(this.planoSombra.position).setZ(this.sueloRejilla ? -0.02 : 0.04);
    this.veloSol.scale.copy(this.planoSombra.scale);
    if (!noche && sol.dorada > 0) uniformes.uNiebla.value.lerp(new THREE.Color('#F2CDA0'), sol.dorada * 0.55);
    // De noche la bruma es la oscuridad: con la del estilo (clara) los edificios lejanos salían encendidos.
    if (noche) uniformes.uNiebla.value.set('#14110F');

    // Pintar con el contexto de MapLibre: viewport del búfer de dibujo, sin borrar.
    const rango = gl.getParameter(gl.DEPTH_RANGE) as Float32Array | null;
    if (rango) uniformes.uRangoProf.value.set(rango[0], rango[1]);
    const r = this.renderer;
    r.resetState();
    gl.depthRange(0, 1);
    r.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    r.render(this.escena, this.camara);
    r.resetState();
    if (rango) gl.depthRange(rango[0], rango[1]);

    this.informe = {teselas: usar.length, construidas, edificios: usar.reduce((a, e) => a + e.edificios, 0),
      ocultos: usar.reduce((a, e) => a + e.ocultos, 0),
      triangulos: usar.reduce((a, e) => a + e.triangulos, 0), msConstruccion: gastado, msFotograma: performance.now() - t0, pendientes,
      totalConstruidas: this.totales.n, msTotal: Math.round(this.totales.ms), msMaxTesela: Math.round(this.totales.max),
      sobrePuente: this.sobrePuente};
    if (pendientes) {
      // Faltan teselas: otro fotograma, y el mapa sigue «sucio» para que nadie dé este por terminado (el render de vídeo
      // espera a 'idle').
      (this.map as unknown as {_sourcesDirty: boolean})._sourcesDirty = true;
      this.map.triggerRepaint();
    }
  }

  /**
   * Impactos de combate (src/dano-ciudad.ts) al sombreador: los MAX_GOLPES más cercanos al centro de la vista de los que ya
   * han estallado, en el marco local de los edificios (metros). Con edad y fuego del tiempo del proyecto, no del reloj.
   */
  private ponerGolpes(o: {mx: number; my: number; k: number}) {
    const A = uniformes.uGolpeA.value, B = uniformes.uGolpeB.value;
    for (let i = 0; i < MAX_GOLPES; i++) A[i].set(0, 0, 0, 0);
    const t = COMBATE.t;
    const centro = MercatorCoordinate.fromLngLat(this.map.getCenter());
    const vivos = COMBATE.golpes.filter((g) => t - g.t0 >= 0 && t - g.t0 < 600);
    if (!vivos.length) return;
    const pos = vivos.map((g) => {
      const m = MercatorCoordinate.fromLngLat({lng: g.lng, lat: g.lat}, 0);
      return {g, x: (m.x - o.mx) / o.k, y: -(m.y - o.my) / o.k, d: Math.hypot(m.x - centro.x, m.y - centro.y)};
    }).sort((a, b) => a.d - b.d).slice(0, MAX_GOLPES);
    pos.forEach(({g, x, y}, i) => {
      const edad = t - g.t0;
      A[i].set(x, y, g.suelo + g.alto, g.radio);
      B[i].set(edad, g.semilla * 97.3, fuegoDe(edad), 0);
    });
  }

  /** Sube cada edificio de la tesela al terreno (lo más bajo de su planta) o al tablero del puente que lo lleva. */
  private desplazar(e: Entrada, clave: string) {
    const map = this.map;
    const n = 2 ** e.canon.z;
    const {tam} = geoTesela(e.canon);
    const sobre = puentesDe.get(map)?.datos.sobrePuente;
    const relieve = hayTerreno(map);
    const nb = e.refs.length / 4;
    const d = new Float32Array(nb);
    const merc = (x: number, y: number): [number, number] => [(e.canon.x + x / tam) / n, (e.canon.y + 1 - y / tam) / n];
    for (let b = 0; b < nb; b++) {
      const [x0, y0, x1, y1] = [e.refs[b * 4], e.refs[b * 4 + 1], e.refs[b * 4 + 2], e.refs[b * 4 + 3]];
      const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
      let z = 0;
      if (relieve) {
        z = Infinity;
        for (const [x, y] of [[cx, cy], [x0, y0], [x1, y0], [x1, y1], [x0, y1]]) z = Math.min(z, elevacionMerc(map, ...merc(x, y)));
      }
      if (sobre) {
        // Sobre un puente: al punto más bajo del tablero bajo su planta (no flota en las rampas de los estribos).
        const zp = sobre(...merc(cx, cy));
        if (zp !== null) {
          z = zp;
          for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
            const zq = sobre(...merc(x, y));
            if (zq !== null) z = Math.min(z, zq);
          }
          this.sobrePuente++;
        }
      }
      d[b] = z;
    }
    const a = e.desp.array as Float32Array, h = e.haloDesp.array as Float32Array;
    for (let i = 0; i < a.length; i++) a[i] = d[e.vEd[i]] / e.escala;
    for (let i = 0; i < h.length; i++) h[i] = d[e.haloEd[i]];
    e.desp.needsUpdate = true;
    e.haloDesp.needsUpdate = true;
    e.vDesp = clave;
  }

  /**
   * Cámara de sombra ajustada al suelo visible: la huella de la pantalla en el plano z = 0 (hasta 6 km de la cámara),
   * en coordenadas del sol; lado cuantizado (escalones de ~19 %) y centro encajado a la rejilla de texeles, para que la
   * sombra no tiemble ni cambie de nitidez a cada fotograma. Un plano de sombra cubre esa misma huella sobre el suelo.
   */
  private ajustarSombra(sol: Sol, cam: THREE.Vector3, total: THREE.Matrix4) {
    const inv = total.clone().invert();
    const suelo: THREE.Vector3[] = [];
    const MAX = 6000;
    // Con relieve, el suelo de referencia es el del centro de la vista.
    const relieve = hayTerreno(this.map);
    const c0 = this.map.getCenter();
    const z0s = relieve ? elevacion(this.map, c0.lng, c0.lat) : 0;
    const camSuelo = new THREE.Vector3(cam.x, cam.y, z0s);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [-1, 0], [1, 0]]) {
      const a = new THREE.Vector4(x, y, -1, 1).applyMatrix4(inv);
      const b = new THREE.Vector4(x, y, 1, 1).applyMatrix4(inv);
      const p0 = new THREE.Vector3(a.x / a.w, a.y / a.w, a.z / a.w);
      const p1 = new THREE.Vector3(b.x / b.w, b.y / b.w, b.z / b.w);
      const d = p1.clone().sub(p0);
      let p: THREE.Vector3;
      if (d.z < -1e-9 && p0.z > z0s) {
        p = p0.clone().addScaledVector(d, -(p0.z - z0s) / d.z);
      } else {
        const h = new THREE.Vector3(d.x, d.y, 0).normalize();
        p = camSuelo.clone().addScaledVector(h, MAX);
      }
      const off = p.clone().sub(camSuelo);
      if (off.length() > MAX) p = camSuelo.clone().addScaledVector(off.normalize(), MAX);
      suelo.push(p);
    }
    // Base del sol: z' = hacia el sol; x', y' perpendiculares.
    const zl = sol.dir.clone().normalize();
    const xl = new THREE.Vector3(0, 0, 1).cross(zl);
    if (xl.lengthSq() < 1e-6) xl.set(1, 0, 0);
    xl.normalize();
    const yl = zl.clone().cross(xl).normalize();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of suelo) {
      const a = p.dot(xl), b = p.dot(yl), c = p.dot(zl);
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, c);
    }
    const N = this.sol.shadow.mapSize.x;
    const lado = 2 ** (Math.ceil(Math.log2(Math.max(x1 - x0, y1 - y0, 50) * 1.04) * 4) / 4);
    const texel = lado / N;
    const cx = Math.round((x0 + x1) / 2 / texel) * texel, cy = Math.round((y0 + y1) / 2 / texel) * texel;
    // El sol se pone a 1,5 km por encima de lo más alto del suelo visible (en su dirección): caben las torres.
    const lejos = z1 + 1500;
    const centro = xl.clone().multiplyScalar(cx).addScaledVector(yl, cy);
    this.sol.position.copy(centro).addScaledVector(zl, lejos);
    this.sol.target.position.copy(centro);
    this.sol.target.updateMatrixWorld();
    this.sol.updateMatrixWorld();
    const sc = this.sol.shadow.camera;
    sc.up.copy(yl);
    sc.left = -lado / 2; sc.right = lado / 2; sc.bottom = -lado / 2; sc.top = lado / 2;
    sc.near = 1;
    sc.far = lejos - z0 + 50;
    sc.updateProjectionMatrix();
    // Desenfoque de la sombra en metros (~0,6 m): el radio PCF va en texeles.
    this.sol.shadow.radius = Math.max(1, Math.min(4, 0.6 / texel));
    this.sol.shadow.normalBias = Math.max(0.15, texel * 0.9);
    // Plano de sombra: la caja de la huella en el suelo.
    let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity;
    for (const p of suelo) {
      ax = Math.min(ax, p.x); bx = Math.max(bx, p.x); ay = Math.min(ay, p.y); by = Math.max(by, p.y);
    }
    if (relieve) {
      // Sobre el relieve: una rejilla de 48 × 48 que sigue el terreno (6 cm por encima).
      const N = 48;
      const [gx0, gy0, gw, gh] = [ax - 100, ay - 100, bx - ax + 200, by - ay + 200];
      if (!this.sueloRejilla) {
        this.sueloRejilla = new THREE.PlaneGeometry(1, 1, N, N);
        this.planoSombra.geometry = this.sueloRejilla;
        this.veloSol.geometry = this.sueloRejilla;
      }
      const pos = this.sueloRejilla.getAttribute('position') as THREE.BufferAttribute;
      const o = this.origen!;
      for (let j = 0; j <= N; j++) {
        for (let i = 0; i <= N; i++) {
          const x = gx0 + (gw * i) / N, y = gy0 + gh * (1 - j / N);
          const zz = elevacionMerc(this.map, o.mx + x * o.k, o.my - y * o.k) + 0.06;
          pos.setXYZ(j * (N + 1) + i, x, y, zz);
        }
      }
      pos.needsUpdate = true;
      this.sueloRejilla.computeBoundingSphere();
      this.planoSombra.position.set(0, 0, 0);
      this.planoSombra.scale.set(1, 1, 1);
    } else {
      if (this.sueloRejilla) {
        this.sueloRejilla.dispose();
        this.sueloRejilla = null;
        this.planoSombra.geometry = this.veloSol.geometry = new THREE.PlaneGeometry(1, 1);
      }
      this.planoSombra.position.set((ax + bx) / 2, (ay + by) / 2, 0.06);
      this.planoSombra.scale.set(bx - ax + 200, by - ay + 200, 1);
    }
    this.planoSombra.updateMatrixWorld();
    const kNiebla = this.map.getPitch() > 40 ? 1 : 0;
    const dMax = Math.max(...suelo.map((p) => p.distanceTo(cam)));
    // Bruma desde el 45 % de la distancia del suelo visible: la foto se aclara y desatura hacia el fondo.
    uniformes.uNieblaD.value.set(dMax * 0.45, dMax * (kNiebla ? 1.15 : 2));
  }
}

const porMapa = new WeakMap<MapLibre, CapaEdificios>();

/** Capa de un mapa (banco de pruebas: su informe). */
export const capaEdificios = (map: MapLibre) => porMapa.get(map) ?? null;

/**
 * Pone la capa de edificios si el estilo lleva la ciudad 3D (sin relieve 3D: ahí siguen las extrusiones, que se apoyan
 * en el terreno; construirEstilo les quita entonces el relevo). Barata: se puede llamar en cada
 * fotograma (src/capas.ts, antes que árboles y monumentos). Va justo detrás de las capas de la ciudad y antes de los
 * árboles (comparten el búfer de profundidad).
 */
export const fijarEdificios3d = (map: MapLibre) => {
  if (!config.activo || !map.getSource(FUENTE_CIUDAD)) return;
  let capa = porMapa.get(map);
  if (!capa) {
    capa = new CapaEdificios();
    porMapa.set(map, capa);
  }
  const orden = map.getLayersOrder();
  if (!map.getLayer(capa.id)) {
    const arboles = orden.indexOf(PREFIJO_CIUDAD + 'arboles');
    let i = orden.length - 1;
    while (i >= 0 && !orden[i].startsWith(PREFIJO_CIUDAD)) i--;
    map.addLayer(capa, arboles >= 0 ? orden[arboles] : orden[i + 1]);
  }
};
