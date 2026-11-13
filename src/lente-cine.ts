// Lente de cine para las escenas 3D (plano de detalle, espacio y cualquier escena Three.js con su propio renderer):
// oclusión ambiental (GTAO), profundidad de campo dirigida al sujeto, bloom físico en lo que de verdad brilla (llamas,
// explosiones, sol: solo lo que pasa de 1,0 en HDR lineal, antes del tone mapping), y el acabado de película en un único
// paso: etalonaje en dos temperaturas (luces cálidas, sombras frías; directives/estilo-cine-realista.md regla 2),
// aberración cromática mínima en los bordes, viñeta suave y grano fino de película.
//
// Determinismo: el grano depende solo del tiempo del proyecto (sin azar ni reloj), así que el mismo
// fotograma sale igual en la vista previa, en el vídeo y en dos exportaciones seguidas. El desenfoque de movimiento lo pone
// la exportación (src/exportar.ts, subfotogramas promediados en el tiempo de obturación de 180°).
//
// Coste (estimado, GPU de sobremesa, 1080p): GTAO a media resolución ~1,5 ms, bokeh ~1 ms, bloom 5 niveles ~1,5 ms,
// acabado ~0,3 ms: muy por debajo de los 3 s por fotograma de exportación. A 4K, ×4.
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js';
import {BokehPass} from 'three/examples/jsm/postprocessing/BokehPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';

export type PerfilLente = {
  /** Oclusión ambiental (0 = apagada). */
  ao: number;
  /** Bloom: fuerza, radio y umbral en luminancia HDR lineal (1,0 = blanco del tone mapping). */
  bloom: number; bloomRadio: number; bloomUmbral: number;
  /** Profundidad de campo: apertura (0 = todo nítido) y desenfoque máximo. */
  apertura: number; dofMax: number;
  /** Grano (amplitud en 0–1), viñeta (oscurecimiento en la esquina), aberración (px a 1080p en la esquina). */
  grano: number; vineta: number; aberracion: number;
  /** Etalonaje: calentar las luces y enfriar las sombras (0 = neutro). */
  dosTemperaturas: number;
};

/** Perfiles por tipo de plano (directives/estilo-cine-realista.md). */
export const PERFILES_LENTE: Record<'tierra' | 'detalle' | 'orbita' | 'termico' | 'estudio', PerfilLente> = {
  // Exterior con sol bajo: combates, bases, ciudades. AO marcada, bloom solo en llamas y sol, grano visible pero fino.
  tierra: {ao: 0, bloom: 0.3, bloomRadio: 0.35, bloomUmbral: 2.2, apertura: 0.3, dofMax: 0.003, grano: 0.01, vineta: 0.22, aberracion: 0.9, dosTemperaturas: 0.55},
  // Plano de detalle de la pieza (85–100 mm, f/2): fondo desenfocado, sujeto nítido.
  detalle: {ao: 0, bloom: 0.3, bloomRadio: 0.35, bloomUmbral: 2.2, apertura: 0.5, dofMax: 0.004, grano: 0.01, vineta: 0.22, aberracion: 0.8, dosTemperaturas: 0.5},
  // Órbita: sol duro, nada de AO (no hay suelo), bloom del sol y de la atmósfera, viñeta mínima.
  orbita: {ao: 0, bloom: 0.45, bloomRadio: 0.5, bloomUmbral: 1.8, apertura: 0, dofMax: 0, grano: 0.008, vineta: 0.18, aberracion: 0.6, dosTemperaturas: 0.25},
  // Cámara térmica: sensor, sin etalonaje ni bokeh; el grano del sensor lo pinta su HUD.
  termico: {ao: 0, bloom: 0.25, bloomRadio: 0.3, bloomUmbral: 1.2, apertura: 0, dofMax: 0, grano: 0, vineta: 0.12, aberracion: 0, dosTemperaturas: 0},
  // Estudio de rayos X / holograma: registro infografía (regla 15), sin grano ni viraje de color.
  estudio: {ao: 0, bloom: 0.45, bloomRadio: 0.4, bloomUmbral: 0.9, apertura: 0, dofMax: 0, grano: 0, vineta: 0.15, aberracion: 0, dosTemperaturas: 0},
};

/** Acabado de película: etalonaje en dos temperaturas, aberración, viñeta y grano (sobre la imagen ya en sRGB). */
export const ACABADO_PELICULA = {
  name: 'AcabadoPelicula',
  uniforms: {
    tDiffuse: {value: null as THREE.Texture | null},
    uRes: {value: new THREE.Vector2(1920, 1080)},
    uSemilla: {value: 0},
    uGrano: {value: 0.03},
    uVineta: {value: 0.25},
    uAberracion: {value: 0.8},
    uTemp: {value: 0.5},
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uSemilla, uGrano, uVineta, uAberracion, uTemp;
varying vec2 vUv;
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c * vec2(uRes.x / uRes.y, 1.0), c * vec2(uRes.x / uRes.y, 1.0));
  // Aberración cromática lateral: crece con r², en píxeles relativos a 1080p (casi nula en el centro).
  vec2 dA = c * r2 * uAberracion * 2.0 / 1080.0;
  vec3 col;
  col.r = texture2D(tDiffuse, vUv + dA).r;
  col.g = texture2D(tDiffuse, vUv).g;
  col.b = texture2D(tDiffuse, vUv - dA).b;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // Dos temperaturas: las luces hacia el ámbar, las sombras hacia el azul petróleo, sin tocar el medio tono (curva en
  // campana) ni saturar las luces casi blancas (se protegen con 1 − l⁴).
  float sombra = 1.0 - smoothstep(0.05, 0.45, l);
  float luz = smoothstep(0.45, 0.85, l) * (1.0 - l * l * l * l);
  col += uTemp * (luz * vec3(0.045, 0.012, -0.05) + sombra * vec3(-0.018, 0.0, 0.03) * (0.3 + l));
  // Curva en S muy suave (toe/shoulder de negativo), conserva negro y blanco.
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.12 * uTemp);
  // Viñeta suave (cos⁴ del objetivo, aplanada).
  col *= 1.0 - uVineta * smoothstep(0.15, 0.95, r2 * 1.6);
  // Grano de película: ruido gaussiano aproximado (suma de tres), mayor en los medios tonos, a resolución de píxel y
  // distinto en cada fotograma (semilla = tiempo del proyecto, determinista).
  vec2 px = floor(vUv * uRes);
  float n = (hash(px + uSemilla * 37.0) + hash(px * 1.7 + uSemilla * 71.0) + hash(px * 0.6 + uSemilla * 13.0)) / 3.0 - 0.5;
  col += n * uGrano * 2.4 * (0.35 + 4.0 * l * (1.0 - l));
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
};

/**
 * Película final en GPU: la MISMA curva fílmica por canal que el mapa (curvaFilmica de src/lente-mapa.ts: pie 0,018,
 * hombro 0,70 → 0,95, luces muy altas desaturadas) y halation rojo-ámbar (umbral 0,78, radio ≈ 0,9 % del alto, 12 tomas en
 * dos anillos), para que el reel 3D y el mapa casen en el mismo montaje. uGR/uGB: balance de hora dorada (1 = neutro).
 */
export const PELICULA_GPU = {
  name: 'PeliculaGPU',
  uniforms: {tDiffuse: {value: null as THREE.Texture | null}, uRes: {value: new THREE.Vector2(1920, 1080)}, uHalation: {value: 0.2},
    uGR: {value: 1}, uGB: {value: 1}},
  vertexShader: ACABADO_PELICULA.vertexShader,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uHalation, uGR, uGB;
varying vec2 vUv;
float filmica(float x) {
  float y = x < 0.06 ? 0.018 + pow(x / 0.06, 1.6) * (0.06 - 0.018) : x;
  if (y > 0.7) y = 0.7 + 0.25 * (1.0 - exp(-(y - 0.7) / 0.25));
  return y;
}
float hombroE(float x) { float y = x < .06 ? .018 + pow(x / .06, 1.6) * (.06 - .018) : x; return y > .7 ? .7 + .3 * (1. - exp(-(y - .7) / .3)) : y; }
float exceso(vec2 uv) { vec3 c = texture2D(tDiffuse, uv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return clamp((l - 0.78) / 0.17, 0.0, 1.0); }
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  vec3 y = vec3(filmica(min(1.3, c.r * uGR)), filmica(c.g), filmica(c.b * uGB));
  // Blancos fílmicos (emisionFilmica de src/lente-mapa.ts): aquí la escena ya viene del tone mapping ACES (OutputPass), que
  // solo lleva cerca del blanco lo que está muy por encima del blanco difuso (sol, llamas, destellos especulares): esas
  // luces no pasan por el techo 0,875 de la curva, sino por el hombro de la emisión, que llega a 1,0.
  float wE = smoothstep(0.93, 0.99, dot(c, vec3(0.2126, 0.7152, 0.0722)));
  if (wE > 0.0) y = mix(y, vec3(hombroE(c.r * 2.2), hombroE(c.g * 2.2), hombroE(c.b * 2.2)), wE);
  float L = dot(y, vec3(0.2126, 0.7152, 0.0722));
  if (L > 200.0 / 255.0) y = mix(y, vec3(L), min(0.5, (L * 255.0 - 200.0) / 110.0));
  if (uHalation > 0.0) {
    float r = 0.009 * uRes.y;
    float h = 0.0;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5236;
      float k = i < 6 ? 0.5 : 1.0;
      h += exceso(vUv + vec2(cos(a), sin(a)) * r * k / uRes);
    }
    h /= 12.0;
    vec3 tinte = vec3(1.0, 0.36, 0.15) * h * uHalation;
    y = 1.0 - (1.0 - y) * (1.0 - tinte);
  }
  gl_FragColor = vec4(clamp(y, 0.0, 1.0), 1.0);
}`,
};

export type LenteCine = {
  composer: EffectComposer;
  /** Pinta un fotograma: `t` es el tiempo del proyecto (grano determinista); `foco` la distancia al sujeto en unidades. */
  pintar: (t: number, foco: number) => void;
  fijarPerfil: (p: PerfilLente) => void;
  /** Qué efectos están activos en este momento (lo leen las pruebas por window.eeLenteCine). */
  estado: () => Record<string, number | boolean>;
  liberar: () => void;
};

/**
 * Monta la lente sobre un renderer, una escena y una cámara. El renderer conserva su tone mapping (el OutputPass lo aplica
 * al final, tras el bloom en HDR) y su espacio de color.
 */
export const crearLenteCine = (renderer: THREE.WebGLRenderer, escena: THREE.Scene, camara: THREE.PerspectiveCamera,
  perfil: PerfilLente = PERFILES_LENTE.tierra): LenteCine => {
  const tam = renderer.getSize(new THREE.Vector2());
  const w = Math.max(2, tam.x), h = Math.max(2, tam.y);
  const objetivo = new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, samples: 4});
  const composer = new EffectComposer(renderer, objetivo);
  composer.setPixelRatio(1);
  const render = new RenderPass(escena, camara);
  const gtao = new GTAOPass(escena, camara, w, h);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 1;
  gtao.updateGtaoMaterial({radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 16});
  gtao.updatePdMaterial({lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16});
  const bokeh = new BokehPass(escena, camara, {focus: 10, aperture: 0.001, maxblur: 0.008});
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), perfil.bloom, perfil.bloomRadio, perfil.bloomUmbral);
  const salida = new OutputPass();
  const acabado = new ShaderPass(ACABADO_PELICULA);
  composer.addPass(render);
  composer.addPass(gtao);
  composer.addPass(bloom);
  composer.addPass(bokeh);
  composer.addPass(salida);
  // El acabado de película en GPU queda montado pero apagado: en la revisión (docs/img/salto-visual/) apagaba el halo del
  // sol y agrisaba el cielo. El grano y la viñeta los pone el acabado 2D común (src/lente-mapa.ts) sobre el cuadro final.
  composer.addPass(acabado);
  acabado.enabled = false;
  // Película (misma curva y halation que el mapa): activa salvo en los registros de sensor e infografía (térmico, estudio).
  const pelicula = new ShaderPass(PELICULA_GPU);
  composer.addPass(pelicula);
  let actual = perfil;
  let foco = 10;
  const fijarPerfil = (p: PerfilLente) => {
    actual = p;
    gtao.enabled = p.ao > 0;
    gtao.blendIntensity = p.ao;
    bloom.enabled = p.bloom > 0;
    bloom.strength = p.bloom;
    bloom.radius = p.bloomRadio;
    bloom.threshold = p.bloomUmbral;
    bokeh.enabled = p.apertura > 0 && p.dofMax > 0;
    const u = acabado.uniforms;
    u.uGrano.value = p.grano;
    u.uVineta.value = p.vineta;
    u.uAberracion.value = p.aberracion;
    u.uTemp.value = p.dosTemperaturas;
    pelicula.enabled = p.dosTemperaturas > 0;
    pelicula.uniforms.uHalation.value = p === PERFILES_LENTE.orbita ? 0.12 : 0.2;
  };
  fijarPerfil(perfil);
  const pintar = (t: number, distanciaFoco: number) => {
    const t2 = renderer.getSize(new THREE.Vector2());
    if (t2.x !== composer.renderTarget1.width || t2.y !== composer.renderTarget1.height) composer.setSize(t2.x, t2.y);
    foco = Math.max(0.01, distanciaFoco);
    if (bokeh.enabled) {
      const u = (bokeh.uniforms as Record<string, THREE.IUniform>);
      u.focus.value = foco;
      // Apertura en unidades de la escena: el círculo de confusión es el mismo para una pieza de 3 m que para una de 300 m.
      u.aperture.value = actual.apertura * 0.0006 / Math.max(0.05, foco / 10);
      u.maxblur.value = actual.dofMax;
    }
    // Diagnóstico: window.eeLenteSin = ['gtao', 'bloom', 'bokeh', 'acabado'] apaga pasos sueltos (comparación por efecto).
    const sin = (globalThis as unknown as {eeLenteSin?: string[]}).eeLenteSin ?? [];
    if (sin.includes('gtao')) gtao.enabled = false;
    if (sin.includes('bloom')) bloom.enabled = false;
    if (sin.includes('bokeh')) bokeh.enabled = false;
    acabado.uniforms.uRes.value.set(t2.x, t2.y);
    pelicula.uniforms.uRes.value.set(t2.x, t2.y);
    if (sin.includes('pelicula')) pelicula.enabled = false;
    acabado.uniforms.uSemilla.value = Math.round(t * 600) % 9973 / 97.0;
    composer.render();
  };
  const estado = () => ({ao: gtao.enabled, bloom: bloom.enabled, dof: bokeh.enabled, grano: actual.grano, vineta: actual.vineta,
    aberracion: actual.aberracion, dosTemperaturas: actual.dosTemperaturas, pelicula: pelicula.enabled, foco});
  const liberar = () => {
    composer.dispose();
    gtao.dispose();
    bloom.dispose();
    objetivo.dispose();
  };
  return {composer, pintar, fijarPerfil, estado, liberar};
};
