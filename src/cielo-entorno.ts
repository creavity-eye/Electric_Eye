// Cielo físico como entorno (IBL) de las capas 3D: el panorama de src/cielo-fisico.ts filtrado con PMREM, uno por renderer
// y por posición del sol (cuantizada a 1° en azimut y 0,5° en elevación: un cambio de sol de más de 1° rehace el entorno,
// y la misma clave sale venga de donde venga, así el render por tramos da la misma imagen).
//
// Lo usan las piezas del catálogo sobre el mapa (src/modelos3d.ts), los monumentos (src/hitos3d.ts), la capa de ataques
// (src/capa-ataques.ts) y el vidrio de las fachadas (src/ciudad-edificios3d.ts, con la textura del panorama sin filtrar).
// La sala de estudio (RoomEnvironment) queda solo para las miniaturas del catálogo y el registro de infografía.
import * as THREE from 'three';
import {type DispersionSuelo, type LuzCielo, type RGB, ALBEDO_SUELO, cieloLimpio, claveSol, dispersionDeMedias, luzCielo, panoramaCielo} from './cielo-fisico.ts';

const RUTA = '/espacio/atmosfera/suelo.bin';
let dispersion: DispersionSuelo | null = null;
let carga: Promise<void> | null = null;
/** Carga la capa del suelo de la dispersión de Bruneton (256 KB). Sin ella el cielo es uniforme (misma luz y color). */
export const precargarCieloFisico = (): Promise<void> => (carga ??= fetch(RUTA)
  .then((r) => {
    if (!r.ok) throw new Error(`${RUTA}: ${r.status}`);
    return r.arrayBuffer();
  })
  .then((b) => { dispersion = dispersionDeMedias(new Uint16Array(b)); })
  .catch((e) => {
    console.warn('[cielo-fisico] sin la dispersión del suelo: cielo uniforme', e);
    carga = null; // un fallo no se guarda para siempre (aprendizaje 12-11): se reintenta en la siguiente petición
  }));
export const cieloFisicoListo = () => dispersion !== null;

/**
 * Panorama equirectangular en la convención de Three.js (u = atan(z, x) / 2π + 0,5, v = asin(y) / π + 0,5 en las
 * coordenadas del mundo), que en las capas del mapa son x este, y norte, z arriba: la dirección del texel es la del mundo.
 */
const direccionThree = (u: number, v: number): RGB => {
  const th = (u - 0.5) * 2 * Math.PI, la = (v - 0.5) * Math.PI;
  return [Math.cos(th) * Math.cos(la), Math.sin(la), Math.sin(th) * Math.cos(la)];
};
/** Panorama con el «arriba» en z (src/ciudad-edificios3d.ts lo muestrea con su propia cuenta: u = azimut, v = altura). */
const direccionZ = (u: number, v: number): RGB => {
  const az = u * 2 * Math.PI, alt = (v - 0.5) * Math.PI;
  return [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];
};

const aMedias = (f: Float32Array) => {
  const h = new Uint16Array(f.length);
  for (let i = 0; i < f.length; i++) h[i] = THREE.DataUtils.toHalfFloat(f[i]);
  return h;
};
const texturaPanorama = (datos: Float32Array, ancho: number, alto: number) => {
  const t = new THREE.DataTexture(aMedias(datos), ancho, alto, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};

export type SolCielo = {azimut: number; elevacion: number; albedo?: RGB};
const claveDe = (s: SolCielo) => {
  const q = claveSol(s.azimut, s.elevacion), a = s.albedo ?? ALBEDO_SUELO;
  return {...q, clave: `${q.clave}|${a.map((v) => v.toFixed(2)).join(',')}|${dispersion ? 'b' : 'u'}${cieloLimpio() ? 'l' : ''}`};
};

type Cache = Map<string, THREE.Texture>;
const entornos = new WeakMap<THREE.WebGLRenderer, Cache>();
/** Cuántos entornos guarda cada renderer (el sol de un vídeo cambia despacio: el actual y el anterior bastan). */
const MAX_ENTORNOS = 3;

/**
 * Entorno PMREM del cielo físico para un renderer y un sol. Llamar con el contexto en manos de Three.js (dentro de render,
 * no en onAdd). Devuelve la textura de la caché si la clave del sol no cambió.
 */
export const entornoFisico = (renderer: THREE.WebGLRenderer, s: SolCielo): THREE.Texture => {
  const {az, el, clave} = claveDe(s);
  let cache = entornos.get(renderer);
  if (!cache) entornos.set(renderer, cache = new Map());
  const hecho = cache.get(clave);
  if (hecho) {
    cache.delete(clave); cache.set(clave, hecho); // el último usado al final
    return hecho;
  }
  const ancho = 256, alto = 128;
  const datos = panoramaCielo(dispersion, az, el, s.albedo ?? ALBEDO_SUELO, ancho, alto, direccionThree);
  const eq = texturaPanorama(datos, ancho, alto);
  eq.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromEquirectangular(eq).texture;
  pmrem.dispose();
  eq.dispose();
  t.userData.cieloFisico = clave;
  cache.set(clave, t);
  while (cache.size > MAX_ENTORNOS) {
    const [k, v] = cache.entries().next().value!;
    cache.delete(k);
    v.dispose();
  }
  return t;
};

const panoramasZ = new Map<string, THREE.DataTexture>();
/**
 * Panorama sin filtrar con el «arriba» en z (u = azimut desde el norte / 360°, v = (altura + 90°) / 180°), para los
 * sombreadores propios que reflejan el cielo (vidrio de las fachadas). Compartido entre renderers (es una DataTexture).
 */
export const panoramaFisicoZ = (s: SolCielo): THREE.DataTexture => {
  const {az, el, clave} = claveDe(s);
  let t = panoramasZ.get(clave);
  if (!t) {
    t = texturaPanorama(panoramaCielo(dispersion, az, el, s.albedo ?? ALBEDO_SUELO, 128, 64, direccionZ), 128, 64);
    panoramasZ.set(clave, t);
    while (panoramasZ.size > MAX_ENTORNOS) {
      const [k, v] = panoramasZ.entries().next().value!;
      panoramasZ.delete(k);
      v.dispose();
    }
  }
  return t;
};

/** Luz del sol, del cielo y del suelo como colores de Three.js (lineales) para la elevación dada. */
export const lucesCielo = (elevacion: number, albedo: RGB = ALBEDO_SUELO) => {
  const l: LuzCielo = luzCielo(elevacion, albedo);
  // Color con su canal mayor a 1 (un color de Three.js se guarda y se compara en [0, 1]) y la luminancia en la intensidad.
  const c = (v: RGB, i: number): [THREE.Color, number] => {
    const m = Math.max(v[0], v[1], v[2], 1e-9);
    return [new THREE.Color().setRGB(v[0] / m, v[1] / m, v[2] / m, THREE.LinearSRGBColorSpace), i * m];
  };
  const [sol, intSol] = c(l.sol, l.intSol), [cielo, intCielo] = c(l.cielo, l.intCielo), [suelo, intSuelo] = c(l.suelo, l.intSuelo);
  return {sol, intSol, cielo, intCielo, suelo, intSuelo, noche: l.noche};
};

// ── Escala de la ciudad ───────────────────────────────────────────────────────────────────────────
/** Luminancia media (sobre la esfera, por ángulo sólido) de un panorama con el «arriba» en z. */
const mediaEsfera = (f: (d: RGB) => number[], n = 48) => {
  let s = 0, w = 0;
  for (let j = 0; j < n / 2; j++) for (let i = 0; i < n; i++) {
    const d = direccionZ((i + 0.5) / n, (j + 0.5) / (n / 2)), p = Math.sqrt(1 - d[2] * d[2]), c = f(d);
    s += (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * p;
    w += p;
  }
  return s / w;
};
/** Cúpula de degradado de antes de la ciudad (cenit, horizonte, suelo en sRGB; mezcla del suelo bajo el horizonte). */
export type DegradadoViejo = {cenit: string; horizonte: string; suelo: string; caida: number; kSuelo: number};
export const DEGRADADO_HITOS: DegradadoViejo = {cenit: '#6E95C8', horizonte: '#DCE4EA', suelo: '#6B6152', caida: 0.8, kSuelo: 4};
export const DEGRADADO_FACHADAS: DegradadoViejo = {cenit: '#7FA3CF', horizonte: '#E9EEF2', suelo: '#5F584C', caida: 0.85, kSuelo: 5};
const escalas = new Map<string, number>();
/**
 * Factor que deja la luminancia media del cielo físico igual a la de la cúpula de degradado con que se calibró la ciudad
 * (el reflejo del vidrio y el relleno de los monumentos frente a la foto aérea del Empire State, 12-11): cambia el color y
 * la forma del cielo (azul arriba, horizonte cálido hacia el sol bajo, halo), no cuánto refleja una fachada.
 */
export const escalaCieloCiudad = (elevacion: number, viejo: DegradadoViejo = DEGRADADO_HITOS) => {
  const {el, clave} = claveDe({azimut: 0, elevacion});
  const k = `${clave}|${viejo.cenit}`;
  let e = escalas.get(k);
  if (e === undefined) {
    const lin = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
    const C = lin(viejo.cenit), Hz = lin(viejo.horizonte), G = lin(viejo.suelo);
    const viejoEn = (d: RGB) => {
      if (d[2] >= 0) { const t = Math.pow(Math.min(1, d[2]), 0.6); return Hz.map((h, i) => h + (C[i] - h) * t); }
      const t = Math.min(1, -d[2] * viejo.kSuelo);
      return Hz.map((h, i) => h * viejo.caida + (G[i] - h * viejo.caida) * t);
    };
    const n = 48, pano = panoramaCielo(dispersion, 0, el, ALBEDO_SUELO, n, n / 2, direccionZ);
    let j0 = 0;
    const nuevo = mediaEsfera(() => { const o = j0 * 4; j0++; return [pano[o], pano[o + 1], pano[o + 2]]; }, n);
    e = mediaEsfera(viejoEn, n) / Math.max(nuevo, 1e-9);
    if (dispersion) escalas.set(k, e);
  }
  return e;
};
