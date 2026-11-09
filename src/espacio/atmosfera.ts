// Atmósfera física de Bruneton para el globo (docs/MAPA-HIPERREAL.md, rama mapa-hiperreal-globo).
//
// Modelo: E. Bruneton y F. Neyret, «Precomputed Atmospheric Scattering» (2008), en la versión GLSL de
// @takram/three-atmosphere 0.19.1 (MIT; solo sus funciones de shader, sin su material ni postprocessing). Las tablas
// (transmitancia 256×64, dispersión combinada 256×128×32, irradiancia 64×16, Float16 RGBA) vienen precalculadas del
// paquete (public/espacio/atmosfera/, ver LEEME.txt): las mismas en la vista previa y en el render, sin cálculo en la
// GPU que pudiera variar entre máquinas. Todo es función de la cámara y de la dirección del Sol de la fecha: el mismo
// fotograma da el mismo cuadro (determinista).
//
// Unidades: la librería trabaja en km con el suelo a 6360 km; la escena, en km con la Tierra de RADIO_TIERRA. Los
// shaders escalan las posiciones por K_ATM = 6360 / RADIO_TIERRA.
import * as THREE from 'three';
import {common, definitions, runtime} from '@takram/three-atmosphere/shaders/bruneton';
import {RADIO_TIERRA} from './datos';

export const SUELO_KM = 6360;
export const TECHO_KM = 6420;
export const K_ATM = SUELO_KM / RADIO_TIERRA;

const RUTA = '/espacio/atmosfera/';
const T_ANCHO = 256, T_ALTO = 64, I_ANCHO = 64, I_ALTO = 16;
const S_NU = 8, S_MU_S = 32, S_MU = 128, S_R = 32;

export type TablasAtmosfera = {transmitancia: THREE.DataTexture; dispersion: THREE.Data3DTexture; irradiancia: THREE.DataTexture};

const media = (buf: ArrayBuffer) => new Uint16Array(buf);
const ajustar = <T extends THREE.Texture>(t: T) => {
  t.type = THREE.HalfFloatType;
  t.format = THREE.RGBAFormat;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};

/** Carga las tres tablas (≈ 8,5 MB, una sola vez). */
export const cargarTablas = async (): Promise<TablasAtmosfera> => {
  const traer = (n: string) => fetch(RUTA + n).then((r) => {
    if (!r.ok) throw new Error(`${RUTA}${n}: ${r.status}`);
    return r.arrayBuffer();
  });
  const [t, s, i] = await Promise.all([traer('transmittance.bin'), traer('scattering.bin'), traer('irradiance.bin')]);
  const transmitancia = ajustar(new THREE.DataTexture(media(t), T_ANCHO, T_ALTO, THREE.RGBAFormat, THREE.HalfFloatType));
  const dispersion = ajustar(new THREE.Data3DTexture(media(s), S_NU * S_MU_S, S_MU, S_R));
  dispersion.wrapR = THREE.ClampToEdgeWrapping;
  const irradiancia = ajustar(new THREE.DataTexture(media(i), I_ANCHO, I_ALTO, THREE.RGBAFormat, THREE.HalfFloatType));
  return {transmitancia, dispersion, irradiancia};
};

// Parámetros de la Tierra (AtmosphereParameters.DEFAULT de la librería, en km).
const capa = (width: number, exp_term: number, exp_scale: number, linear_term: number, constant_term: number) => ({width, exp_term, exp_scale, linear_term, constant_term});
const LUM = new THREE.Vector3(0.2126, 0.7152, 0.0722);
const SOL_A_LUM = new THREE.Vector3(98242.786222, 69954.398112, 66475.012354);
const CIELO_A_LUM = new THREE.Vector3(114974.916437, 71305.954816, 65310.548555);
const lumSol = LUM.dot(SOL_A_LUM);

/** Uniformes de la atmósfera para un ShaderMaterial (se mezclan con los del material). */
export const uniformesAtmosfera = (tablas: TablasAtmosfera | null) => ({
  ATMOSPHERE: {value: {
    solar_irradiance: new THREE.Vector3(1.474, 1.8504, 1.91198),
    sun_angular_radius: 0.004675,
    bottom_radius: SUELO_KM,
    top_radius: TECHO_KM,
    rayleigh_density: {layers: [capa(0, 0, 0, 0, 0), capa(0, 1, -0.125, 0, 0)]},
    rayleigh_scattering: new THREE.Vector3(0.005802, 0.013558, 0.0331),
    mie_density: {layers: [capa(0, 0, 0, 0, 0), capa(0, 1, -0.833333, 0, 0)]},
    mie_scattering: new THREE.Vector3(0.003996, 0.003996, 0.003996),
    mie_extinction: new THREE.Vector3(0.00444, 0.00444, 0.00444),
    mie_phase_function_g: 0.8,
    absorption_density: {layers: [capa(25, 0, 0, 1 / 15, -2 / 3), capa(0, 0, 0, -1 / 15, 8 / 3)]},
    absorption_extinction: new THREE.Vector3(0.00065, 0.001881, 0.000085),
    ground_albedo: new THREE.Color().setScalar(0.1),
    mu_s_min: Math.cos((120 * Math.PI) / 180),
  }},
  SUN_SPECTRAL_RADIANCE_TO_LUMINANCE: {value: SOL_A_LUM.clone().divideScalar(lumSol)},
  SKY_SPECTRAL_RADIANCE_TO_LUMINANCE: {value: CIELO_A_LUM.clone().divideScalar(lumSol)},
  transmittance_texture: {value: tablas?.transmitancia ?? null},
  scattering_texture: {value: tablas?.dispersion ?? null},
  single_mie_scattering_texture: {value: tablas?.dispersion ?? null},
  irradiance_texture: {value: tablas?.irradiancia ?? null},
  hayAtm: {value: tablas ? 1 : 0},
  kAtm: {value: K_ATM},
  /** Exposición: luminancia relativa a la del Sol; ×2,6 deja el mar de día en azul profundo y las nubes sin quemar (Blue Marble). */
  exposicion: {value: 2.6},
});

/** Cabecera GLSL: defines de tamaño, uniformes y las funciones de Bruneton (antes del main del shader). */
export const GLSL_ATMOSFERA = /* glsl */ `
  #define TRANSMITTANCE_TEXTURE_WIDTH ${T_ANCHO}
  #define TRANSMITTANCE_TEXTURE_HEIGHT ${T_ALTO}
  #define SCATTERING_TEXTURE_R_SIZE ${S_R}
  #define SCATTERING_TEXTURE_MU_SIZE ${S_MU}
  #define SCATTERING_TEXTURE_MU_S_SIZE ${S_MU_S}
  #define SCATTERING_TEXTURE_NU_SIZE ${S_NU}
  #define IRRADIANCE_TEXTURE_WIDTH ${I_ANCHO}
  #define IRRADIANCE_TEXTURE_HEIGHT ${I_ALTO}
  #define METER_TO_LENGTH_UNIT 0.001
  #define COMBINED_SCATTERING_TEXTURES
  precision highp sampler3D;
  ${definitions}
  uniform AtmosphereParameters ATMOSPHERE;
  uniform vec3 SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;
  uniform vec3 SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;
  uniform sampler2D transmittance_texture;
  uniform sampler3D scattering_texture;
  uniform sampler2D irradiance_texture;
  uniform sampler3D single_mie_scattering_texture;
  ${common}
  ${runtime}
  uniform float hayAtm; uniform float kAtm; uniform float exposicion;
  // Tono: exponencial suave (sin quemar el limbo ni el brillo del mar), igual en la vista previa y en el render.
  // Tono por luminancia (conserva el matiz: sin limbos rosas ni brillos naranjas al saturar) con un hombro que
  // blanquea un poco lo muy brillante, como una cámara.
  vec3 tonoAtm(vec3 L) {
    // Balance de blancos de luz de día: la luz directa del Sol fuera del aire queda neutra (cámara en «sol»).
    vec3 x = L * exposicion * vec3(0.90, 1.02, 1.06);
    float Y = max(dot(x, vec3(0.2126, 0.7152, 0.0722)), 1e-6);
    float Yt = 1.0 - exp(-Y);
    vec3 c = x * (Yt / Y);
    c = mix(c, vec3(Yt), smoothstep(0.75, 1.0, Yt) * 0.6);
    // Limbo sin violeta: en los tonos de cielo (azul > verde) el rojo no puede superar al verde. El aire visto de canto
    // es azul claro (fotos ISS/EPIC); el morado salía de la mezcla Rayleigh+Mie al pasar a RGB.
    float cielo = smoothstep(0.0, 0.08, c.b - c.g);
    c.r = mix(c.r, min(c.r, c.g * 0.82), cielo);
    return c;
  }
`;
