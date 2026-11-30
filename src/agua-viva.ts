// Agua viva del estilo «Hiperreal» (docs/MAPA-HIPERREAL.md, paso 2): capa WebGL propia de MapLibre (CustomLayerInterface)
// encima del mar coloreado por GEBCO (capa 'mar-profundidad', color-relief). Sin reloj interno: el tiempo es SIEMPRE el
// del vídeo (fotograma/fps) que fija fijarAgua(map, t), así el mismo fotograma da los
// mismos píxeles en el editor, en la vista previa y en el render.
//
// - Profundidad: la misma tesela GEBCO que ya subió la capa 'mar-profundidad' (tile.demTexture): sin una segunda copia.
// - Escala real: cada octava de olas mide lo que mide en metros y solo se dibuja si ocupa ≥ ~3 px (desde el espacio el mar
//   es brillo del sol, no un dibujo de olas).
// - Luz: el sol real del lugar y la hora (src/sol-mapa.ts); destellos con la estadística de Cox y Munk sobre la normal
//   de las olas que se ven y Fresnel del cielo según el ángulo de la cámara.
// - Oleaje (13-11, «mar claro»): octavas de ruido de gradiente a escala real con el espectro de un mar de viento
//   (espectroOlas), sin texturas que se repitan; color del agua por región (Sentinel-2) y fondo visible en aguas claras.
import type {CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre} from 'maplibre-gl';
import {GLSL_RECORTES, muestreadorDatos, recortesTeselas, soltarMuestreadores} from './teselas-solape';
import {alturaCamaraKm} from './perspectiva-aerea';

export const ID_AGUA = 'agua-viva';
export const FUENTE_GEBCO = 'gebco';
/** Capa que solo carga la batimetría (no pinta) en los estilos sin mar de GEBCO propio (satélite). */
export const ID_GEBCO_DATOS = 'mar-gebco-datos';
/** Mar de GEBCO por color del estilo Tierra (src/estilos.ts): de cerca no pinta, pero carga la profundidad del agua viva. */
export const ID_GEBCO_TIERRA = 'mar-gebco-tierra';
/**
 * Agua viva solo a escala de calle (satélite, 17-11): metros por píxel de pantalla en que empieza a entrar y en que está
 * entera. La foto de EOX tiene 10 m: a 6 m/px se amplía ×1,7 (aún es la foto) y a 3 m/px ×3,3 (bloques del mosaico y
 * borrón: Nuuk z17, ×16, borrón 3,35). Por metros y no por zoom: a 64° de latitud el mismo zoom es ×2,3 más cerca.
 */
export const AGUA_SOLO_CALLE: [number, number] = [6, 3];
/** Peso del agua viva a escala de calle a m metros por píxel (0 a escala de región, 1 de cerca). */
export const pesoAguaCalle = (m: number): number => {
  const [a, b] = AGUA_SOLO_CALLE;
  const x = Math.min(1, Math.max(0, (a - m) / (a - b)));
  return x * x * (3 - 2 * x);
};
/**
 * Latitudes (|°|) en que deja de haber fondo fiable para el agua a escala de calle (17-11, noche-ambar-nuuk): al norte de
 * 60° GEBCO (celda de ~450 m, sin sondeos de puerto) y Terrarium (sin SRTM) dicen «somero» donde el fiordo es hondo; en
 * Nuuk z17 el hiperreal pintaba con esa profundidad el fondo de las calas del Mediterráneo y salía un Caribe turquesa (Bing
 * aéreo del mismo encuadre: mar casi negro azulado, 2, 14, 23). Rampa de 58 a 60°.
 */
export const LAT_SIN_FONDO: [number, number] = [58, 60];
/**
 * Peso (0–1) del agua «fiel a la foto» (sin la subida de cine ni el fondo dibujado con la profundidad de GEBCO): 1 en el
 * satélite (la foto manda siempre); en el hiperreal, solo a escala de calle (pesoAguaCalle) y donde no hay fondo fiable
 * (|lat| ≥ 60°): Marsella y Urabá no cambian.
 */
export const pesoAguaFiel = (soloCalle: boolean, lat: number, m: number): number => {
  if (soloCalle) return 1;
  const [a, b] = LAT_SIN_FONDO;
  const x = Math.min(1, Math.max(0, (Math.abs(lat) - a) / (b - a)));
  return x * x * (3 - 2 * x) * pesoAguaCalle(m);
};

/**
 * Parte (0–1) de la columna de aire que queda bajo una cámara a `h` metros (escala de altura de 8,5 km): la luz de aire que
 * la foto de Sentinel-2 lleva sobre el agua (ATM_SATELITE del sombreador, medida contra fotos aéreas) solo la ve, de toda
 * la columna, esa parte.
 */
export const aireBajoCamara = (h: number): number => 1 - Math.exp(-Math.max(0, h) / 8500);
/** Luz del aire de la columna en la foto de Sentinel-2 sobre el agua (0–1 por canal; igual que en el sombreador). */
export const ATM_SATELITE: [number, number, number] = [0.031, 0.059, 0.094];

/** Sol del relieve (mismo acimut que el hillshade de los estilos) y su altura sobre el horizonte. */
export const SOL = {acimut: 315, altura: 38};

/** Octavas del oleaje (ruido de gradiente por octava, de 90 m a 0,5 m de longitud de onda, razón ~1,6). */
export const NOLAS = 12;
/**
 * Viento del oleaje (m/s y de dónde sopla, grados desde el norte). 7 m/s (fuerza 4) del noroeste: valor típico, no
 * medido para cada sitio y fecha (incertidumbre: el estado del mar real varía de calma a temporal).
 */
export const VIENTO = {u: 7, desde: 315};
const G = 9.81;
/**
 * Espectro de mar de viento (13-11, «mar claro»). Pico de Pierson–Moskowitz (ωp = 0,877·g/U → λp ≈ 41 m con 7 m/s) y,
 * por encima, el rango de saturación de Phillips: la varianza de la pendiente es la misma en cada octava. Pendiente
 * cuadrática media total de Cox y Munk (1954, mar limpio): 0,003 + 0,00512·U; el 70 % en las octavas de 0,5–90 m y el resto
 * en capilares que nunca se dibujan. Cada octava es ruido de gradiente (no periódico a la vista: su periodo, 256 celdas,
 * mide ≥ 512 px siempre que se dibuja) estirado a lo largo de la cresta (crestas cortas de mar de viento, ~2 λ), girado
 * al azar ±30° alrededor del viento y desplazado a su velocidad de fase c = √(gλ/2π). Una suma de senos dibujaba crestas
 * rectas e infinitas (rejilla de rombos, trama 0,55–0,62 medida el 13-11).
 */
export const espectroOlas = (u = VIENTO.u, desde = VIENTO.desde) => {
  let sem = 20261113;
  const azar = () => ((sem = (sem * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lp = (2 * Math.PI * G) / (0.877 * G / u) ** 2;
  const mss = 0.003 + 0.00512 * u;
  const haciaRad = ((desde + 180) * Math.PI) / 180;
  const ondas = Array.from({length: NOLAS}, (_, j) => {
    const lambda = 90 * (0.5 / 90) ** (j / (NOLAS - 1)) * (1 + 0.16 * (azar() - 0.5));
    const ang = haciaRad + (azar() - 0.5) * 1.05;
    // Marco Mercator: x este, y sur. Acimut desde el norte: este = sin, sur = −cos.
    return {dx: Math.sin(ang), dy: -Math.cos(ang), lambda, peso: Math.exp(-1.25 * (lambda / lp) ** 2),
      c: Math.sqrt((G * lambda) / (2 * Math.PI)), u0: azar() * 256, v0: azar() * 256};
  });
  const suma = ondas.reduce((a, o) => a + o.peso, 0);
  // Pendiente de una octava: a·(g_u·dir + 0,5·g_v·perp)/0,625 (desviación de la derivada del ruido: 0,625 por eje) →
  // varianza ≈ 1,25·a².
  return {mss, lp, ondas: ondas.map((o) => ({...o, a: Math.sqrt((0.7 * mss * o.peso) / suma / 1.25)}))};
};
const ESPECTRO = espectroOlas();

/**
 * Mar de fondo del océano abierto (14-11, barrido global: el Pacífico a z17 era un azul casi liso, desviación por
 * ventanas de 64 px 1,65, frente a 3,0 del Sentinel-2 real del mismo mar a 10 m/px — S2C_7LFK_20260909, junto a
 * −140°, −10°—, donde se ven crestas largas de 150–300 m). Es el oleaje que llega de tormentas lejanas (Pacífico Sur:
 * del suroeste, periodos de 11–14 s → λ = g·T²/2π ≈ 190 y 305 m) y no depende del viento local. Su pendiente es
 * mínima (~1 %); lo que lo hace visible en una foto es la modulación hidrodinámica de la rugosidad: las olas cortas son
 * más ásperas en las crestas del mar de fondo y reflejan otro cielo (función de transferencia de modulación, MTF). Se
 * dibuja como bandas de luz de crestas largas (~3 λ) ancladas al mundo y a su velocidad de fase, con la amplitud medida
 * en el Sentinel-2 (±4–5 % de luz por ventana de 64 px). Solo mar adentro (fondo ≥ 150–1000 m: más allá de la
 * plataforma, el oleaje de fondo llega sin refractar ni romper) y solo cuando la cresta mide ≥ 3–7 px. Incertidumbre:
 * dirección y altura fijas (Hs ~2 m, el valor típico del Pacífico tropical; varía de 0,5 a 5 m).
 */
export const MAR_DE_FONDO = {desde: 210, periodos: [11, 14], modulacion: 0.03};
const FONDO_ONDAS = MAR_DE_FONDO.periodos.map((T, i) => {
  const lambda = (G * T * T) / (2 * Math.PI);
  const ang = ((MAR_DE_FONDO.desde + 180 + (i ? 14 : -9)) * Math.PI) / 180;
  return {dx: Math.sin(ang), dy: -Math.cos(ang), lambda, c: Math.sqrt((G * lambda) / (2 * Math.PI)), u0: 91.7 + 61.3 * i, v0: 23.9 + 101.1 * i,
    peso: i ? 0.6 : 0.8};
});

const VERT = (prelude: string, define: string) => `#version 300 es
${prelude}
${define}
precision highp float;
in vec2 a_pos;
uniform vec2 u_dimension;
uniform vec3 u_mundo;    // origen de la tesela y su tamaño en Mercator × 1024 (variación de color a escala geográfica)
uniform vec4 u_org;      // origen del dibujo de las dos octavas (fract, en unidades de dibujo)
uniform vec2 u_esc;      // tamaño de la tesela en unidades de dibujo de cada octava
uniform vec3 u_sub;      // parte de la tesela GEBCO que cubre esta tesela (origen, tamaño): (0, 0, 1) en el pase GEBCO
out vec2 v_dem;
out vec4 v_uv;
out vec2 v_m;
out vec2 v_t;
void main() {
  gl_Position = projectTile(a_pos, a_pos);
  vec2 t = clamp(a_pos / 8192.0, 0.0, 1.0);
  v_t = t;
  // Igual que la capa color-relief de MapLibre (mismo muestreo de la tesela con borde).
  float scale = (u_dimension.x - 4.0) / u_dimension.x;
  v_dem = (u_sub.xy + t * u_sub.z) * scale + 2.0 / u_dimension;
  v_uv = vec4(u_org.xy + t * u_esc.x, u_org.zw + t * u_esc.y);
  v_m = u_mundo.xy + t * u_mundo.z;
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_dem;
in vec4 v_uv;
in vec2 v_m;
in vec2 v_t;
uniform sampler2D u_image;
// Oleaje espectral (13-11, «mar claro»): NOLAS octavas de ruido de gradiente a escala real (espectro de mar de viento,
// src/agua-viva.ts → espectroOlas), cada una con su dirección, pendiente y velocidad de fase. Sin periodo visible.
#define NOLAS ${NOLAS}
uniform vec4 u_ola[NOLAS];   // dirección (x este, y sur), amplitud de la pendiente, longitud de onda (m)
uniform vec2 u_off[NOLAS * 3]; // centro de la cámara en celdas de cada tren (3 por octava, módulo 256) + avance
uniform vec4 u_fondo[2];     // mar de fondo (MAR_DE_FONDO): dirección (x este, y sur), peso, longitud de onda (m)
uniform vec2 u_offF[2];      // centro de la cámara en celdas de cada tren del mar de fondo (módulo 256) + avance
uniform float u_modFondo;    // modulación de luz del mar de fondo (medida en Sentinel-2)
uniform vec2 u_tc;           // centro de la cámara en coordenadas de la tesela (0..1 la tesela)
uniform float u_tmo;         // metros de la tesela (todas con el coseno de la latitud del centro: sin costuras)
uniform float u_mss;         // pendiente cuadrática media total de Cox–Munk (0,003 + 0,00512·U)
uniform vec4 u_unpack;
uniform vec2 u_dimension;
uniform float u_t;
uniform float u_mezcla;    // peso de la octava gruesa (0 = fina)
uniform float u_vida;      // 0 a escala continental … 1 de cerca
uniform vec3 u_sol;
uniform vec3 u_cam;        // hacia la cámara, en el marco Mercator (x este, y sur, z arriba)
uniform vec3 u_der;
uniform vec3 u_arr;
uniform vec2 u_tanfov;
uniform vec2 u_res;
uniform float u_opacidad;
uniform float u_zoom;
uniform float u_carta;   // 1 = mar de cartografía (estilos gráficos): isobatas finas y tono de imprenta, sin olas
uniform float u_ciudad;  // 0 hasta z10 … 1 desde z11,5: solo mar hondo (la máscara GEBCO es gruesa en la orilla)
uniform float u_calidez; // 0 sol alto … 1 sol rasante y dorado (src/sol-mapa.ts)
uniform sampler2D u_costa;     // pase de costa: distancia a la orilla de OSM (src/costa-viva.ts, servidor/costa-teselas.mjs)
uniform float u_modoCosta;     // 1 = pase por teselas de costa (z ≥ 10,3): manda la orilla de OSM, no la celda de GEBCO
uniform float u_tm;            // metros de la tesela de costa
uniform sampler2D u_colorAgua; // color del agua por región (public/data/agua-color.jpg, Web Mercator)
uniform float u_hayColor;
uniform float u_orillaPlano; // 0–1: agua fiel hasta la orilla de OSM (Tierra a escala de calle: debajo no está la foto cruda)
uniform float u_aire;    // parte de la columna de aire que queda bajo la cámara (1 − e^(−h/8,5 km))
const vec3 ATM_SATELITE = vec3(0.031, 0.059, 0.094); // luz del aire de la columna en la foto de Sentinel-2 sobre el agua (aireBajoCamara)
uniform float u_fiel;    // 1 = color del agua fiel a la foto (satélite): sin la subida «de cine» del agua vista en oblicuo
uniform vec4 u_diag;     // diagnóstico (window.eeAguaDiag): x = activo, y = color de tesela
out vec4 fragColor;
${GLSL_RECORTES}

// Texturas de DATOS (profundidad, distancia a la orilla, color por región) con textureLod(…, 0): siempre el nivel 0 con
// filtro lineal, sin derivadas, mipmaps ni filtro anisótropo (16-11, render del PC con la RTX 4050 / ANGLE Direct3D 11:
// el muestreo implícito depende del estado de la textura —MapLibre recicla en su piscina las de la foto con anisotropía
// 16 y mipmaps— y de la GPU; un dato no se filtra como una imagen). Prueba: scripts/prueba-agua-gpu.mjs.
float alto(vec2 c) {
  vec4 d = textureLod(u_image, c, 0.0) * 255.0;
  d.a = -1.0;
  return dot(d, u_unpack);
}

// Ruido de valor (no periódico): rompe la rejilla de las normal maps que se repiten (crítico del 11-11, PC del usuario:
// «baldosas» claras en cuadrícula sobre el mar a z~12). Deforma el dominio y modula la fuerza a escala de varias teselas.
// Hash entero (13-11, «mar cerca»): el clásico fract(sin(x)·43758) con x ~1e5 depende de la precisión del sin de cada
// GPU (SwiftShader, móviles) y puede dejar filas y columnas correladas en la rejilla del ruido (trama); este no.
float hsh(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)));
  uint h = q.x * 0x8da6b343u ^ q.y * 0xd8163841u;
  h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16;
  return float(h >> 8) * (1.0 / 16777216.0);
}
float rn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), u.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { return 0.5 * rn(p) + 0.3 * rn(p * 2.13 + 7.1) + 0.2 * rn(p * 4.37 + 3.3); }
const mat2 GIRO = mat2(0.8, 0.6, -0.6, 0.8); // 36,87°: la segunda familia no se alinea con la rejilla
// Ruido de gradiente con derivadas (Quílez), periódico cada 256 celdas para que el origen en módulo 256 sea exacto.
vec2 gradR(vec2 i) { float a = 6.2831853 * hsh(mod(i, 256.0)); return vec2(cos(a), sin(a)); }
vec3 ruidoD(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = gradR(i), gb = gradR(i + vec2(1.0, 0.0)), gc = gradR(i + vec2(0.0, 1.0)), gd = gradR(i + vec2(1.0, 1.0));
  float va = dot(ga, f), vb = dot(gb, f - vec2(1.0, 0.0)), vc = dot(gc, f - vec2(0.0, 1.0)), vd = dot(gd, f - vec2(1.0, 1.0));
  float k = va - vb - vc + vd;
  return vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,
              ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va));
}
// Pendiente del oleaje resuelto en este píxel (d: metros desde el centro de la cámara; fp: metros por píxel). Cada octava
// entra con su tamaño real solo si mide ≥ ~5 px (fundido 3–7 px: sin aliasing ni centelleo); las más finas no se
// dibujan y su rugosidad pasa a la estadística de destellos (Cox–Munk, varRes). Octavas de larga a corta.
const float GIROS_OLA[3] = float[3](-0.6, 0.0, 0.6);
// Sus cosenos y senos, constantes (14-11: se calculaban 2 × 3 × NOLAS veces por píxel; misma imagen).
const float COS_OLA[3] = float[3](0.825335615, 1.0, 0.825335615);
const float SEN_OLA[3] = float[3](-0.564642473, 0.0, 0.564642473);
const float ESC_OLA[3] = float[3](1.12, 1.0, 0.89);
vec2 pendienteOlas(vec2 d, float fp, out float varRes) {
  vec2 s = vec2(0.0);
  varRes = 0.0;
  for (int i = 0; i < NOLAS; i++) {
    vec4 o = u_ola[i];
    // Fundido 3–7 px (13-11, «mar cerca»): con 2–4,5 px la octava que cae a 4–5 px entraba entera y a z16 el contraste
    // fino del agua (0,066) pasaba el de la ortofoto IGN (0,015–0,028; límite 0,06): una foto aérea ya promedia lo que mide
    // pocos píxeles. Su pendiente pasa a la estadística de destellos (varRes).
    // 3,5–7,5 px (14-11, coste: con 3–7 la octava de 3–3,5 px entraba con sus tres trenes y el hiperreal costaba ×2,0 la tierra
    // en SwiftShader, límite ×2 de prueba-agua-viva); esa rugosidad pasa a la estadística de destellos como las más finas.
    float w = smoothstep(3.5, 7.5, o.w / fp);
    if (w <= 0.0) break;
    // Tres trenes por octava (13-11, «mar cerca»): direcciones a −34°, 0° y +34° y longitudes ×1,12, ×1, ×0,89, cada uno en su
    // rejilla. Un solo tren por octava (celdas de λ/2 × λ) era casi de banda estrecha y dibujaba crestas casi paralelas a
    // distancia fija (Marsella z15: trama 0,27, periodo ~25 m; fotos IGN ≤ 0,18): el oleaje real tiene un espectro
    // continuo en número de onda y repartido en dirección (crestas cortas). Celdas de 0,8 λ a lo largo de la propagación.
    for (int k = 0; k < 3; k++) {
      float ca = COS_OLA[k], sa = SEN_OLA[k], fs = ESC_OLA[k];
      vec2 dir = vec2(ca * o.x - sa * o.y, sa * o.x + ca * o.y), perp = vec2(-dir.y, dir.x);
      vec2 p = vec2(dot(d, dir) / (o.w * fs * 0.8), dot(d, perp) / (o.w * fs)) + u_off[i * 3 + k];
      vec2 g = ruidoD(p).yz;
      s += (w * o.z / 0.625 * 0.57735) * (g.x * dir + 0.5 * g.y * perp);
    }
    varRes += w * o.z * o.z * 1.25;
  }
  return s;
}

// Mar de fondo (MAR_DE_FONDO): campo de luz de desviación ~1 con crestas largas (celdas de 0,8 λ a lo largo de la
// propagación y 3 λ a lo largo de la cresta), cada tren solo si su cresta mide ≥ 3–7 px.
float marDeFondo(vec2 d, float fp) {
  float s = 0.0, n = 0.0;
  for (int i = 0; i < 2; i++) {
    vec4 o = u_fondo[i];
    float w = smoothstep(3.0, 7.0, o.w / fp);
    n += o.z * o.z;
    if (w <= 0.0) continue;  // cresta de menos de 3 px: no se dibuja ni se calcula (coste del sombreador)
    vec2 dir = o.xy, perp = vec2(-dir.y, dir.x);
    vec2 p = vec2(dot(d, dir) / (o.w * 0.8), dot(d, perp) / (o.w * 3.0)) + u_offF[i];
    s += w * o.z * ruidoD(p).x / 0.18;
  }
  return s / sqrt(max(n, 1e-4));
}

void main() {
  // Derivadas ANTES de cualquier discard (16-11): tras un discard el flujo deja de ser uniforme y GLSL ES las da por
  // indefinidas; cada GPU las resuelve a su manera en los cuadros de 2×2 a medio descartar (bordes de recorte y orilla).
  float h = alto(v_dem);
  vec2 dvt = fwidth(v_t);
  float dprof = fwidth(max(-h, 0.0));
  if (recortado(v_t)) discard;   // lo pinta una tesela de más detalle (src/teselas-solape.ts)
  float mar = smoothstep(0.6, -1.6, h);
  float prof = max(-h, 0.0);
  // Pase de costa (z ≥ 10,3; 2.ª vuelta del mar, 12-11): el agua es la de OSM (distancia con signo a la orilla real) y
  // cubre desde la orilla, de un solo material: sin el borde donde empezaba el oleaje, sin huecos donde la celda de GEBCO
  // (~1,2 km) dice tierra y la foto y OSM dicen mar (t = 27 s), y sin velo aparte de la costa viva.
  float cob = 1.0;
  float dOsmMar = 0.0;
#if EE_COSTA
  if (u_modoCosta > 0.5) {
    vec4 cc = textureLod(u_costa, v_t, 0.0);
    float sd = (cc.r * 255.0 - 128.0) / 127.0;
    float dOsm = sign(sd) * sd * sd * 3000.0;
    // Mar abierto según GEBCO (14-11, render del PC t17 y t36,5–37,5: el golfo de Urabá salía en una cuadrícula de
    // recuadros claros de borde oscuro, uno por tesela de costa, solo con la GPU del usuario): donde el fondo real pasa de
    // 12–25 m el agua está a kilómetros de la orilla y ni la distancia a la costa ni la exposición de la tesela pueden
    // bajar de las de mar abierto, aunque la tesela traiga en su borde una «orilla» falsa (margen de vecinas sin datos).
    float hondoG = smoothstep(12.0, 25.0, max(-h, 0.0));
    // Solo donde OSM ya dice agua (dOsm > 0): donde dice tierra manda OSM (cabos de las calanques que la celda de GEBCO
    // da por mar; prueba-mar-claro, agua sobre tierra).
    float hondoA = hondoG * step(0.0, dOsm);
    dOsm = max(dOsm, hondoA * 2000.0);
    float pxm = max(length(dvt) * u_tm, 0.5);
    mar = smoothstep(-0.5 * pxm, 0.5 * pxm, dOsm);
    // Dársenas y canales (poca exposición al mar abierto): la foto y la costa viva (agua de puerto medida en el Vieux-Port).
    float expo = max(cc.g < 0.002 ? 1.0 : smoothstep(0.30, 0.85, cc.g), hondoA);
    // Tierra a escala de calle (u_orillaPlano, 29-11, encargo jarkov-nuuk-real): la rampa de 2–45 m deja ver la foto y la costa
    // viva junto a la orilla, pero bajo el agua de Tierra no está la foto cruda sino la suya graduada al Blue Marble (aclara
    // el agua somera) y su tinta somera cede a esta escala: en Nuuk z17 salía una franja gris azulada de ~40 m con los
    // escalones de la tesela de costa entre las rocas y el mar oscuro (el 6 % del cuadro; Bing aéreo, el agua oscura llega a
    // las rocas: 0,2 %). Ahí el agua fiel llega a la orilla de OSM (fundido de 1,5 px) también donde la exposición es baja: la
    // costa de Nuuk, abierta pero recortada, la tiene más baja que el Vieux-Port (con el corte por exposición de la costa
    // viva quedaba un halo verde azulado, el 3,3 % del cuadro; con un corte en 0,15–0,45, el 2 %, y el Vieux-Port igual).
    // Coste medido: el Vieux-Port sale azul noche (5, 7, 19; luz 0,041, G/B 0,37) frente al verde casi negro de Esri (5, 18,
    // 16; luz 0,051, G/B 1,12); antes era gris verdoso y más claro (12, 21, 26; luz 0,076, G/B 0,81) con una franja clara
    // en el muelle. El agua de puerto es la regional (agua-color.jpg), sin el tinte de dársena del modo foto.
    float o1 = mix(45.0, max(3.0, 1.5 * pxm), u_orillaPlano);
    cob = smoothstep(mix(2.0, 0.0, u_orillaPlano), o1, dOsm) * mix(smoothstep(0.35, 0.8, expo), 1.0, u_orillaPlano);
    // Fondo para el color si GEBCO dice tierra donde OSM dice mar: crece con la distancia a la orilla.
    prof = max(prof, 2.0 + min(dOsm, 3000.0) / 150.0);
    dOsmMar = dOsm;
  }
#endif
  if (mar <= 0.0) discard;
  if (u_diag.x > 0.5) {
    // Diagnóstico: tono por tesela y bandas de profundidad cada 10 m (más oscuro = más hondo).
    vec3 c = 0.5 + 0.5 * cos(6.2831 * (u_diag.y + vec3(0.0, 0.33, 0.67)));
    float banda = 0.6 + 0.4 * step(0.5, fract(prof / 20.0));
    fragColor = vec4(c * banda * (1.0 - min(prof, 80.0) / 120.0), 1.0) * mar;
    return;
  }
  // Lejos de la orilla (≥ 10–26 m de fondo, a 1–3 km de la costa incluso con la máscara gruesa de GEBCO) el agua cubre a
  // TODA escala de ciudad, sin apagarse con el zoom (12-11, crítico t = 27–28,5 s: el golfo de Urabá, de 20–35 m, volvía
  // a la foto cruda a z15,5–17, casi negra y parda tras el etalonaje: lum 0,15 frente a 0,24 de Sentinel-2). Las dársenas
  // (Vieux-Port: tierra en GEBCO) y la orilla fina siguen con la foto y src/costa-viva.ts.
  // Rampa corta (8–18 m): los factores de cobertura se multiplican (cuerpo × abierto × cerca) y con rampas largas el
  // golfo de 18–25 m quedaba al ~25 % y la foto oscura salía como una mancha casi negra en el canal (v2, 12-11).
  float lejosOrilla = smoothstep(8.0, 18.0, prof);
  // Plataforma ancha y somera (12-11, golfo de Urabá: 5–9 m de fondo a 2–5 km de Necoclí): a más de ~1,5–2 km de la tierra
  // de GEBCO (ninguna muestra en un anillo de 1,6 celdas es tierra) el agua cubre ya desde 1–3 m de fondo; junto a la
  // costa, donde la celda de ~1,2 km no casa con la orilla, sigue la rampa honda y manda el velo de src/costa-viva.ts.
  // Coste (16-11, «lo que no se ve no se calcula»; prueba-agua-viva ×2): lejosTierra solo cuenta con < 18 m de fondo (más
  // hondo, lejosOrilla, aCuerpo y abierto ya valen 1 / 0,85 / 0,9 por la profundidad) y en el pase de costa vale 1: las
  // 8 lecturas del relieve se saltan, con la misma imagen.
  float lejosTierra = 1.0;
  if (prof < 18.0 && u_modoCosta < 0.5) {
    vec2 dpx = 1.6 / u_dimension;
    float tierraCerca = max(max(max(alto(v_dem + vec2(dpx.x, 0.0)), alto(v_dem - vec2(dpx.x, 0.0))),
                                max(alto(v_dem + vec2(0.0, dpx.y)), alto(v_dem - vec2(0.0, dpx.y)))),
                            max(max(alto(v_dem + dpx * 0.7071), alto(v_dem - dpx * 0.7071)),
                                max(alto(v_dem + vec2(dpx.x, -dpx.y) * 0.7071), alto(v_dem + vec2(-dpx.x, dpx.y) * 0.7071))));
    lejosTierra = smoothstep(0.5, -1.5, tierraCerca);
  }
  lejosOrilla = max(lejosOrilla, lejosTierra * smoothstep(1.0, 3.0, prof));
  float cerca = mix(1.0, max(smoothstep(25.0, 120.0, prof), lejosOrilla), u_ciudad);
  if (u_modoCosta > 0.5) { lejosTierra = 1.0; cerca = 1.0; }

#if EE_CARTA
  if (u_carta > 0.5) {
    // Mar de atlas impreso (referentes: National Geographic / Times Atlas, láminas de batimetría): el color lo pone el
    // degradado GEBCO de debajo; aquí solo isobatas finas (200, 1000 y cada 1000 m) y un moteado de tinta muy suave,
    // ancho y NO periódico (ruido de valor girado y anclado al mundo), más el grano del papel. Ni olas ni trama.
    float lin = 0.0;
    for (int i = 0; i < 3; i++) {
      float paso = i == 0 ? 1000.0 : i == 1 ? 200.0 : 50.0;
      float f = prof / paso;
      float df = dprof / paso;   // fwidth(f), calculada antes de los discard
      float d = abs(fract(f - 0.5) - 0.5) / max(df, 1e-5);
      float peso = i == 0 ? 0.30 : i == 1 ? 0.20 * (1.0 - smoothstep(150.0, 400.0, prof)) : 0.12 * (1.0 - smoothstep(40.0, 160.0, prof));
      // Isobata que se apiña (talud muy empinado a este zoom): se apaga antes de volverse una mancha de rayas.
      peso *= 1.0 - smoothstep(0.08, 0.35, df);
      lin = max(lin, (1.0 - smoothstep(0.35, 1.1, d)) * peso * step(paso * 0.5, prof));
    }
    vec2 w0 = mix(v_uv.xy, v_uv.zw, u_mezcla);
    float mot = fbm(GIRO * w0 * 0.9 + 3.1) - 0.5;
    // Nube del papel a media escala (dos octavas giradas y a escalas no conmensurables: sin rejilla) + grano por píxel.
    float nube = fbm(mat2(0.6, -0.8, 0.8, 0.6) * w0 * 6.37 + 11.3) - 0.5;
    float grano = hsh(floor(gl_FragCoord.xy)) - 0.5;
    float tono = mot * 0.06 + nube * 0.03 + grano * 0.02;
    vec4 tinta = vec4(vec3(0.08, 0.20, 0.30) * lin, lin);
    vec4 luz = tono > 0.0 ? vec4(vec3(0.98, 0.98, 0.95) * tono, tono) : vec4(0.0, 0.0, 0.0, -tono);
    // A escala de ciudad la máscara de GEBCO (~450 m) no casa con el muelle: su borde dibujaba una franja con lóbulos
    // junto al Vieux-Port (crítico 12-11). Ahí el mar de carta es la tinta lisa del plano, como en un atlas impreso.
    fragColor = (tinta + luz * (1.0 - lin)) * mar * u_opacidad * (1.0 - u_ciudad);
    return;
  }
#endif

  // Sin cobertura (abierto = 0: la orilla fina de src/costa-viva.ts a escala de ciudad, la plataforma lejos del mar abierto,
  // escala de planeta) la capa no deja nada (mezcla premultiplicada): se descarta antes del oleaje, los destellos y los
  // ruidos del cuerpo (16-11, coste; la misma expresión que «abierto» más abajo, misma imagen).
  if (u_diag.z < 0.5) {
    float abiertoP = max(max(smoothstep(120.0, 600.0, prof), 0.35 * smoothstep(2.0, 15.0, prof)),
                         0.9 * max(smoothstep(6.0, 18.0, prof), lejosTierra * smoothstep(1.0, 3.0, prof))) * smoothstep(3.5, 5.0, u_zoom) * cerca;
    if (u_modoCosta > 0.5) abiertoP = cob;
    if (abiertoP <= 0.0 || u_opacidad <= 0.0) discard;
  }
  // Oleaje a escala real (13-11): posición en metros desde el centro de la cámara (precisión de float sin pérdida a
  // z16 aunque la tesela GEBCO mida 300 km) y tamaño del píxel en el suelo (también en perspectiva).
  vec2 dm = (v_t - u_tc) * u_tmo;
  float fp = max(length(dvt) * u_tmo * 0.7071, 0.05);
  float varRes;
  vec2 sl = pendienteOlas(dm, fp, varRes);
  // Rugosidad que no se ve como olas (más finas que ~3 px): ensancha el lóbulo de destellos. Las capilares (< 0,35 m,
  // ~30 % de la pendiente cuadrática media de Cox–Munk) nunca se dibujan.
  float s2 = max(u_mss - varRes, 0.3 * u_mss);
  vec3 N = normalize(vec3(-sl, 1.0));
  vec3 nn = vec3(sl, 0.0);
  float fuerza = 1.0;

  // Dirección a la cámara en este píxel (cámara de perspectiva de MapLibre).
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  vec3 rayo = normalize(-u_cam + u_der * ndc.x * u_tanfov.x + u_arr * ndc.y * u_tanfov.y);
  vec3 V = -rayo;
  vec3 L = u_sol;
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float nv = max(dot(N, V), 0.0);

  // Reflejo del sol con la estadística física de Cox y Munk (1954): la pendiente que NO se resuelve en pantalla da la
  // distribución gaussiana de facetas, p = exp(−tan²β/σ²)/(π σ² cos⁴β), sobre la normal de las olas que SÍ se ven: de
  // lejos una estela ancha y difusa (como el sunglint de Sentinel-2), de cerca destellos sueltos en las caras de las olas
  // que miran al punto especular. Radiancia = E·F(θ)·p / (4 cos θv) (BRDF de Cox–Munk). Solo con el sol sobre el horizonte.
  vec3 colSol = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.80, 0.55), u_calidez);
  float ct = max(nh, 1e-3);
  float tan2 = (1.0 - ct * ct) / (ct * ct);
  float pCM = exp(-tan2 / s2) / (3.14159 * s2 * ct * ct * ct * ct);
  // Base de pow ≥ 0 siempre (16-11): un producto escalar de vectores unitarios puede pasar de 1 por redondeo y pow de un
  // negativo es NaN en Direct3D (exp2·log2), no en SwiftShader; un NaN en el color sale negro o blanco tras la mezcla.
  float Fh = 0.02 + 0.98 * pow(max(1.0 - max(dot(V, H), 0.0), 0.0), 5.0);
  // A escala de calle (z ≥ 13–15) los destellos son facetas sueltas de las olas resueltas: a z16 eran el 1,9 % de los
  // píxeles (> 6 MAD) y casi todo el contraste fino (0,057; sin ellos 0,033) frente al 0,1 % de la ortofoto IGN
  // (13-11, «mar cerca»): se atenúan al 40 % ahí; la estela ancha del sol a escala de región no cambia.
  float esp = 6.0 * mix(1.0, 0.4, smoothstep(13.0, 15.0, u_zoom)) * Fh * pCM / (4.0 * max(V.z, 0.15)) * step(0.0, L.z);
  // Fresnel (Schlick, agua n = 1,33) con el cielo de la bruma de mapa.
  float F = 0.02 + 0.98 * pow(max(1.0 - nv, 0.0), 5.0);
  // Cielo reflejado con su degradado (horizonte claro, cenit más azul): la pendiente de cada ola cambia lo que refleja,
  // y eso es lo que dibuja el oleaje en una foto aérea (referentes: fotos aéreas de mar abierto, NOAA / USGS).
  vec3 R = reflect(rayo, N);
  // Hora dorada (sol rasante): el horizonte del cielo reflejado se calienta y el cenit pierde azul (src/sol-mapa.ts).
  vec3 horizonte = mix(vec3(0.80, 0.86, 0.92), vec3(0.93, 0.80, 0.64), u_calidez);
  vec3 cenit = mix(vec3(0.30, 0.45, 0.66), vec3(0.36, 0.46, 0.60), u_calidez);
  vec3 cielo = mix(horizonte, cenit, smoothstep(0.0, 0.9, R.z));
  // Relieve de las olas: la cara a la sombra del sol, un pelo más oscura (refuerza la dirección de la luz).
  float sombra = clamp(0.5 - 1.5 * dot(N.xy, normalize(L.xy + vec2(1e-4))), 0.0, 1.0) * 0.035 * (0.25 + 0.75 * u_vida);

  // Espuma de orilla: banda somera con el dibujo de las olas (no una línea), solo de cerca.
  float espumaZ = smoothstep(4.5, 7.5, u_zoom);
  float banda = 1.0 - smoothstep(1.5, 8.0, prof);
  float dibujo = smoothstep(0.15, 0.85, 0.5 + 2.5 * (sl.x * 0.7 + sl.y * 0.5));
  float espuma = banda * banda * (0.35 + 0.65 * dibujo) * espumaZ * 0.35 * (1.0 - u_modoCosta); // en el pase de costa, la espuma es de costa-viva

  // Transparencia sobre la plataforma: menos capa de luz donde el agua es somera (deja ver el fondo de debajo).
  float cubre = mix(0.55, 1.0, smoothstep(20.0, 200.0, prof));
  // Cuerpo del agua (luz que sale del mar, no reflejada): turquesa en someras → azul petróleo de mar abierto
  // (referente: foto de mar abierto, RGB medio ≈ 19,68,97; Sentinel-2 en océano 15–30, 45–70, 70–100) con variación de
  // gran escala (remolinos, plancton, viento: ~10–60 km) anclada a la geografía, que es lo que se ve de lejos en satélite.
  float gran = fbm(v_m * 26.0) - 0.5;
  float med = fbm(GIRO * v_m * 110.0 + 4.7) - 0.5;
  // Mesoescala (12-11, barrido global: Pacífico hiperreal liso al 83 % a z10–17). En Sentinel-2 / Esri el mar abierto a
  // 10–150 m por píxel no es un azul plano: remolinos y manchas de plancton de 5–40 km y vetas de viento («slicks») de
  // 1–5 km, alargadas con el viento. v_m va en Mercator × 1024 (1 unidad ≈ 39 km en el ecuador). Ruido de valor, no
  // periódico: nada de trama repetida.
  float meso = fbm(v_m * 1.3 + 2.1) - 0.5;
  vec2 vv = mat2(0.94, 0.34, -0.34, 0.94) * v_m; // vetas giradas ~20° hacia el viento del noroeste
  // Las vetas solo pesan de z7 a z14 y solo en el azul propio (con color por región, «hondo» no se usa): fuera, ni se calculan.
  float pVeta = smoothstep(7.0, 10.0, u_zoom) * (1.0 - smoothstep(12.0, 14.0, u_zoom));
#if EE_COLOR
  float veta = 0.0;  // con color por región (u_hayColor = 1) la condición de abajo es falsa
#else
  float veta = pVeta > 0.0 && u_hayColor < 0.5 ? fbm(vec2(vv.x * 6.0, vv.y * 22.0) + 8.3) - 0.5 : 0.0;
#endif
  float hondoVar = 0.32 * gran + 0.12 * med + 0.22 * meso + 0.16 * veta * pVeta;
  vec3 hondo = vec3(0.065, 0.255, 0.37) * (1.0 + hondoVar) + vec3(-0.01, 0.02, 0.0) * (gran + meso);
  // Plataforma (10–60 m, aguas costeras «caso 2» con sedimento y fitoplancton): verde azulado gris, no turquesa de
  // arrecife. Referente medido (12-11): Sentinel-2 sin nubes (EOX s2cloudless) del golfo de Urabá junto a Necoclí,
  // RGB ≈ 45, 66, 67 (lum 0,24, R/B 0,66, G/B 0,98, saturación 0,35, desviación 0,02); HLS (NASA GIBS, 05-02-2024): pluma
  // del Atrato verde parda junto a la costa (38, 64, 42). La pluma: manchas de 2–10 km más pardas cerca de la orilla.
  vec3 somero = vec3(0.16, 0.42, 0.42);
  // Rojo ≥ 28 niveles por debajo del verde y del azul en TODO el agua: el etalonaje (src/overlay.ts, aguaSomera y agua
  // oscura) protege así toda el agua por igual. Con la pluma más cálida, parte del golfo recibía la curva de la tierra y
  // parte no, y una diferencia de 0,03 de luz salía como una mancha casi negra en el canal (v3–v4, 12-11).
  vec3 plataforma = vec3(0.200, 0.360, 0.390) * (1.0 + 0.40 * gran + 0.20 * med);
  // La pluma se apaga a 45 m de fondo: más hondo no se calcula.
  float pluma = prof < 45.0 ? smoothstep(0.05, 0.30, fbm(v_m * 9.0 + 1.7) - 0.5 + 0.25) * (1.0 - smoothstep(15.0, 45.0, prof)) : 0.0;
  plataforma = mix(plataforma, vec3(0.235, 0.365, 0.345), 0.5 * pluma);
  vec3 cuerpo = mix(somero, plataforma, smoothstep(2.0, 12.0, prof));
  // Hacia el azul de mar abierto sin escalón de luz en el talud (antes, el «hondo» a 45 m daba manchas casi negras en el
  // canal del golfo, de 50–70 m): el océano hondo se aclara (AI Telly, mar abierto en hora dorada: 20, 59, 71 → lum 0,20).
  vec3 hondoClaro = hondo * 1.25 + vec3(0.02, 0.03, 0.03);
  cuerpo = mix(cuerpo, mix(hondoClaro, hondo, smoothstep(400.0, 2500.0, prof)), smoothstep(60.0, 400.0, prof));
  // Color por región (2.ª vuelta, 12-11): el de la MISMA foto (Sentinel-2 cloudless de EOX) a ~10 km por píxel, solo en
  // el mar (execution/preparar_agua_color.py). Urabá sale verde turbio (45, 67, 65; Sentinel-2 del golfo 45, 66, 67), el
  // Mediterráneo de Marsella azul (28, 36, 45), el Pacífico azul marino. Encima, la variación de gran escala y la pluma.
  vec3 quitado = vec3(0.0); // aire de la columna quitado al agua fiel (ver abajo): el oleaje no lo pierde
  if (u_hayColor > 0.5) {
    vec3 reg = textureLod(u_colorAgua, v_m / 1024.0, 0.0).rgb;
    // Transparencia del agua por su color (13-11, «mar claro»): agua clara oligotrófica = azul con poco verde (G/B ≤ 0,6:
    // Mediterráneo 9, 23, 44; Caribe) → 1; agua turbia de plataforma (G/B ≥ 0,9: Urabá 43, 65, 68; Mar del Norte costero)
    // → 0. Decide cuánto se ve el fondo y cuánto se satura el color.
    float clara = smoothstep(0.92, 0.62, reg.g / max(reg.b, 1e-3)) * smoothstep(0.75, 0.45, reg.r / max(reg.b, 1e-3));
    // Agua fiel a escala de calle (u_fiel, 23-11, encargo jarkov-nuuk-real): la foto de Sentinel-2 se toma desde la órbita y
    // trae la luz que dispersa TODA la columna de aire (Rayleigh, ∝ λ⁻⁴), que sobre un agua oscura es casi la mitad de lo que
    // se ve; la cámara a escala de calle está a cientos de metros y no la tiene. Medido en el agua de 9 sitios con foto aérea
    // (Bing y Esri en Nuuk, Marsella, Reikiavik, Tromsø y Estocolmo; mediana EOX − aérea): (8, 15, 24) niveles, en proporción
    // 0,33 : 0,62 : 1, la del cielo de Rayleigh (0,30 : 0,59 : 1). Nuuk: (9, 26, 46) → (1, 11, 22), Bing (1, 14, 23).
    // Se quita la parte de la columna que queda por ENCIMA de la cámara (u_aire = 1 − e^(−h/8,5 km) es la que queda debajo).
    vec3 reg0 = reg;
    reg = max(reg - ATM_SATELITE * u_fiel * (1.0 - u_aire), reg * 0.15);
    quitado = (reg0 - reg) * (1.0 + 0.30 * gran + 0.15 * med + 0.10 * meso);
    // La foto de satélite es luz de mediodía al nadir y apagada por la atmósfera: el agua vista en oblicuo con cielo de
    // tarde no baja tanto en el mar hondo (AI Telly, mar abierto: lum 0,20). Luz 0,15 + 0,5·L (Urabá 0,24 → 0,27;
    // Mediterráneo 0,08 → 0,19; Pacífico 0,10 → 0,20) en oblicuo, mismo tono. Saturación ×1,35 en el agua turbia (calibrado en
    // Urabá) y ×1,0 en la clara: el Mediterráneo del Sentinel-2 ya es azul intenso (sat. 0,83; ortofoto IGN 0,69).
    float lr = dot(reg, vec3(0.2126, 0.7152, 0.0722));
    reg = max(vec3(lr) + (reg - lr) * mix(1.35, 1.0, clara), 0.0);
    // Solo en oblicuo (13-11, «mar caribe»): en planta la foto ES la referencia (misma geometría que el Sentinel-2 y que
    // las ortofotos), y la subida entera sacaba el Caribe hondo a z7 claro y azul (Lab 20/5/−25 frente a EOX 12/3/−18,
    // ΔE 11; el agua sola: (26, 49, 88) = (17, 32, 57) × 1,75 × 0,88). En planta queda el 35 % de la subida: Caribe
    // ΔE ~3, Marsella luz ~0,12 como la ortofoto IGN (0,11–0,12); con la cámara a 40–60° (V.z ≤ 0,7), la subida entera.
    // Satélite (u_fiel, 17-11): la foto es la referencia también en oblicuo; Nuuk real a z17 (Bing aéreo, 45°) es un mar
    // azul noche (9, 21, 28) y con la subida entera salía (19, 55, 97).
    float subida = mix(0.35, 1.0, smoothstep(0.96, 0.70, V.z)) * (1.0 - u_fiel);
    reg *= (lr + subida * (0.15 - 0.5 * lr)) / max(lr, 1e-3);
    cuerpo = reg * (1.0 + 0.30 * gran + 0.15 * med + 0.10 * meso);
    cuerpo = mix(cuerpo, cuerpo * vec3(1.05, 1.02, 0.95), 0.2 * pluma);
    // El océano hondo, algo más oscuro que la plataforma (contraste del plano regional: prueba-perfil-luz ≥ 0,40).
    cuerpo *= mix(1.0, 0.88, smoothstep(150.0, 1500.0, prof));
    // Fondo visible en aguas someras (óptica de dos flujos: lo que sale del agua = hondo·(1 − T) + fondo·T, con
    // T = exp(−2·Kd·z) por canal). Kd del agua clara tipo Jerlov I–II: 0,33 / 0,065 / 0,035 m⁻¹ (rojo, verde, azul;
    // el rojo se apaga en 2–3 m, el azul llega a 30 m): arena a 2–8 m sale turquesa y a 15–25 m azul cian, como las calas de
    // Mallorca (PNOA) o las calanques (IGN). Agua turbia (Kd ~1 m⁻¹): el fondo desaparece en 1–2 m (Urabá sin cambio).
    // Fondo: arena clara y praderas/roca oscuras a manchas de 60–400 m ancladas al mundo (Posidonia en el Mediterráneo;
    // reparto no medido sitio a sitio: incertidumbre). La foto de debajo sigue mostrando el fondo real donde la cubre poco.
    vec3 Kd = mix(vec3(1.2, 0.95, 0.9), vec3(0.33, 0.065, 0.035), clara);
    vec3 T = exp(-2.0 * Kd * prof);
    // Donde ya no llega luz del fondo (T < 1e-12 en los tres canales: agua clara de > ~400 m, turbia de > ~15 m) la mezcla
    // no cambia ni el último bit del cuerpo: el fondo no se calcula.
    // Satélite (u_fiel): sin fondo inventado. El reparto de arena y praderas es de las calas del Mediterráneo y la
    // profundidad de GEBCO (celda de ~450 m) dice «somero» en todo el puerto de Nuuk, que es hondo y azul noche en la foto
    // real (Bing aéreo z17): salía un Caribe turquesa con manchas de Posidonia. Allí el color es el de la foto y nada más.
    // Hiperreal al norte de 60° a escala de calle (pesoAguaFiel, 17-11): lo mismo, con peso (Nuuk z17 salía un Caribe).
    if (u_fiel < 0.999 && max(max(T.r, T.g), T.b) > 1e-12) {
      float arena = smoothstep(0.38, 0.62, fbm(mod(v_m * 160.0, 512.0) + 17.3) * 0.75 + fbm(mod(v_m * 640.0, 512.0) + 5.1) * 0.25);
      vec3 fondo = mix(vec3(0.16, 0.20, 0.16), vec3(0.78, 0.76, 0.64), arena);
      cuerpo = mix(cuerpo, fondo, T * (1.0 - u_fiel));
    }
  }
  // Vetas de viento («slicks» y zarpazos, 0,2–1 km, alargadas con el viento): lo que da textura al mar a z12–16 en una
  // foto aérea cuando las olas aún no se resuelven. Ruido anclado al mundo y no periódico (sin trama).
  vec2 wsl = mat2(0.94, 0.34, -0.34, 0.94) * mod(v_m * 130.0, 512.0);
  float verSlick = smoothstep(9.5, 12.0, u_zoom);
#if EE_SLICK
  float slick = verSlick > 0.0 ? fbm(vec2(wsl.x, wsl.y * 3.5) + 3.7) - 0.5 : 0.0;  // bajo z9,5 no se ve: no se calcula
#else
  float slick = 0.0;  // zoom ≤ 9,5: verSlick = 0
#endif
  // Las vetas, el relieve del oleaje y el mar de fondo son luz reflejada que se SUMA (cielo según la pendiente): al quitar el
  // aire de la columna al agua fiel su contraste no baja con ella (Nuuk z17: el oleaje caía de 0,4 a 0,2 niveles, por debajo
  // de la foto ampliada). Se modula el cuerpo con el aire puesto y luego se quita el aire.
  vec3 cuerpoBase = max(cuerpo, vec3(1e-4)); // antes del oleaje: su modulación relativa la usa el agua con el tono de la foto
  cuerpo += quitado;
  cuerpo *= 1.0 + 0.10 * slick * verSlick;
  // Luz de la tarde sobre el cuerpo del agua: algo más cálida, como la tierra del mismo fotograma (sin pasar el rojo
  // del azul: el agua sigue azul ≥ rojo).
  cuerpo *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), u_calidez * (1.0 - u_hayColor)); // con color por región, sin viraje: ya lo calienta el etalonaje
  // En mar profundo la foto no aporta nada (azul uniforme con rayas de detector de Sentinel-2, que se leían como líneas
  // horizontales a z14): el cuerpo del agua la cubre más.
  float aCuerpo = 0.62 * smoothstep(3.0, 40.0, prof) + 0.26 * smoothstep(300.0, 2500.0, prof);
  // Escala regional (z < 11): la foto del mar somero (golfo de Urabá, 20–60 m) no aporta detalle y sí costuras de
  // teselas con otro brillo (render del PC del usuario 12-11: rectángulos oscuros sobre el golfo de t10 a t24). Desde
  // ~8 m de fondo el cuerpo del agua cubre el 80 %; la orilla (< 6 m) sigue con la foto y la costa viva.
  // Hasta z14,5 entero y hasta z16,5 en rampa (12-11, crítico de vídeo t=28: a z~12 el cuerpo cubría solo el ~40 % y
  // los rectángulos de teselas de otro brillo seguían sobre el golfo; Sentinel-2 da 10 m/px, nada que ganar a esa escala).
  // Ya sin rampa con el zoom (12-11, 3.ª vuelta): a z15,5–17 el golfo volvía a la foto oscura (ver lejosOrilla).
  float regional = 1.0;
  aCuerpo = max(aCuerpo, 0.85 * max(smoothstep(6.0, 18.0, prof), lejosTierra * smoothstep(1.0, 3.0, prof)) * regional);
  // Relieve del oleaje visto desde arriba: con la cámara casi vertical el Fresnel es ~2 % y el cielo reflejado apenas
  // cambia, así que el oleaje desaparecía en la mitad cercana del cuadro. En fotos aéreas de mar abierto (NOAA, USGS) la
  // cara de la ola que mira al sol sale más clara y la contraria más oscura: se modula el cuerpo con la pendiente hacia
  // el sol. Solo cuando las olas tienen tamaño real en pantalla (z ≥ 11; a z10 una ola de 300 px serían 45 km).
  // Mar adentro (fondo ≥ 150–1000 m, más allá de la plataforma; 14-11, barrido global): mar de viento desarrollado por
  // miles de km de fetch, sin el abrigo de la costa. Las caras que miran al lado del sol reflejan el cielo brillante que lo
  // rodea (el circunsolar es varias veces más claro que el cenit) y las otras el cielo oscuro: el relieve se lee ×3 más
  // que en la costa abrigada (Marsella z16 sigue con 0,2; ortofoto IGN de un día en calma). Calibrado con el
  // Sentinel-2 del Pacífico junto a −140°, −10° (desviación por ventanas de 64 px ≈ 3 a 10 m/px).
  float marAdentro = smoothstep(150.0, 1000.0, prof) * (1.0 - u_carta);
  float relieve = clamp(dot(nn.xy, normalize(L.xy + vec2(1e-4))) * fuerza * mix(0.2, 0.6, marAdentro), -mix(0.04, 0.1, marAdentro), mix(0.04, 0.1, marAdentro)) * smoothstep(10.5, 13.0, u_zoom);
  cuerpo *= 1.0 + relieve;
  // Mar de fondo, solo mar adentro (más allá de la plataforma; la costa y los puertos no lo reciben).
  if (marAdentro > 0.0 && u_modFondo > 0.0) cuerpo *= 1.0 + u_modFondo * marDeFondo(dm, fp) * marAdentro;  // solo mar adentro: fuera no cuesta
  cuerpo = max(cuerpo - quitado, vec3(0.0));
  // Pase de costa: 88 % junto a la orilla (deja ver el fondo y la foto de la costa) y, mar adentro (≥ 150–600 m de la
  // orilla de OSM), 97 %: allí la foto es una tesela de z14 ampliada ×4 con los bloques de 8 px del JPEG (30 px en
  // pantalla) que, al 12 %, dibujaban una trama de periodo fijo (Marsella z15: 0,275; fotos reales IGN ≤ 0,18).
  if (u_modoCosta > 0.5) aCuerpo = mix(mix(0.88, 0.97, u_orillaPlano), 0.97, smoothstep(150.0, 600.0, dOsmMar));
  // Las vetas lisas reflejan el cielo como un espejo (más claras a contraluz); las rizadas, menos.
  float cieloV = 1.0 - 0.6 * slick * verSlick;
  vec3 suma = cuerpo * aCuerpo * (1.0 - F) + colSol * esp + cielo * F * 0.8 * cubre * cieloV + vec3(0.93, 0.96, 0.97) * espuma;
  float a = clamp(aCuerpo * (1.0 - F) + sombra * cubre + F * 0.7 * cubre + espuma, 0.0, 1.0);
  // Sólo mar abierto y sólo de cerca: sobre la plataforma manda la foto, y a escala de región las olas (invisibles desde
  // cientos de km) dibujaban vetas blancas en diagonal (referente EOX, 10-11).
  // En las someras, una capa tenue de oleaje y cielo (35 %): tapa los bloques de compresión de la foto en el agua lisa
  // del golfo (crítico 11-11, PC t=0) sin esconder el fondo turbio real.
  float abierto = max(max(smoothstep(120.0, 600.0, prof), 0.35 * smoothstep(2.0, 15.0, prof)),
                      0.9 * max(smoothstep(6.0, 18.0, prof), lejosTierra * smoothstep(1.0, 3.0, prof)) * regional) * smoothstep(3.5, 5.0, u_zoom); // desde escala continental: el color del cuerpo del agua y la estela del sol se ven ya a z4–6 (crítico 12-11)
  // A escala de ciudad, solo lejos de la orilla (≥ ~25–120 m de fondo): la costa fina la pone src/costa-viva.ts.
  abierto *= cerca;
  if (u_modoCosta > 0.5) abierto = cob;
  // Tierra a escala de calle (u_orillaPlano, 29-11, juez absoluto del coordinador): el cuerpo del agua toma el TONO DE LA FOTO
  // del sitio, no el color regional (agua-color.jpg, ~10 km: en el Vieux-Port era el azul del Mediterráneo abierto y el puerto
  // salía azul noche, 5, 7, 19, G/B 0,37, frente al verde casi negro de Esri, 5, 18, 16, G/B 1,12). La foto de Tierra bajo el
  // agua lleva el tono bueno pero el doble de luz (aire de la columna y el etalonaje al Blue Marble): Nuuk (8, 29, 48) frente a
  // Bing (1, 14, 23); Vieux-Port (25, 38, 31) frente a Esri (5, 18, 16): ×0,47 en los dos. Con la mezcla (1, 1 − α) el cuerpo
  // deja pasar la foto ×0,47 (por el alfa) y conserva el relieve del oleaje como modulación relativa; cielo, sol y espuma se suman.
  // Pegado a la orilla (< 4–25 m de la de OSM) sigue el color regional: allí la foto trae la espuma y las rocas claras del
  // mosaico (Nuuk: un filete claro en escalones, franja 1,6 → 2,4 % del cuadro con la foto hasta la orilla).
  float wFoto = u_orillaPlano * smoothstep(4.0, 25.0, dOsmMar);
#if EE_ORILLA
  if (wFoto > 0.0) {
    float aBody = aCuerpo * (1.0 - F);
    float modu = clamp(dot(cuerpo, vec3(0.2126, 0.7152, 0.0722)) / dot(cuerpoBase, vec3(0.2126, 0.7152, 0.0722)), 0.5, 2.0);
    suma -= cuerpo * aBody * wFoto;
    a = clamp(a - aBody * 0.47 * modu * wFoto, 0.0, 1.0);
  }
#endif
  fragColor = vec4(suma, a) * mar * u_opacidad * abierto;
  if (u_diag.z > 0.5) fragColor = vec4(vec3(a * mar * abierto), 1.0);                        // diagnóstico: cobertura
  if (u_diag.z > 1.5) fragColor = vec4(suma / max(a, 1e-3), 1.0);                             // diagnóstico: color
  if (u_diag.z > 2.5) fragColor = vec4(0.0);                                                   // diagnóstico: sin agua (solo la foto)
}`;

/** Malla de tesela 0..8192 de 32×32 celdas (se curva bien en el globo). */
const malla = () => {
  const n = 32, v: number[] = [], i: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push((x / n) * 8192, (y / n) * 8192);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
    i.push(a, c, b, b, c, d);
  }
  return {v: new Int16Array(v), i: new Uint16Array(i)};
};

type TeselaDem = {dem?: {stride: number; getUnpackVector(): number[]; getPixels?: () => unknown; data?: unknown}; demTexture?: {texture: WebGLTexture} | null};
type TexturaMl = {texture: WebGLTexture; update(img: unknown, o: {premultiply: boolean}): void; bind(filtro: number, envoltura: number): void};
type PintorMl = {context?: unknown; emptyTexture?: object; getTileTexture?(stride: number): TexturaMl | null | undefined};
/** Sube la textura de profundidad de una tesela GEBCO con la clase Texture del propio pintor de MapLibre. */
const subirDem = (map: unknown, gl: WebGL2RenderingContext, tile: TeselaDem) => {
  const pintor = (map as {painter?: PintorMl}).painter;
  const Textura = pintor?.emptyTexture?.constructor as (new (ctx: unknown, img: unknown, formato: number, o: {premultiply: boolean}) => TexturaMl) | undefined;
  const px = tile.dem?.getPixels?.();
  if (!pintor || !Textura || !px || !tile.dem) return;
  // La subida ata la textura en la unidad ACTIVA (Texture.update de MapLibre): en una unidad de trabajo aparte, nunca en la
  // 4 (color del agua por región) ni en la 3 (costa), que el sombreador ya tiene atadas en este pase.
  gl.activeTexture(gl.TEXTURE15);
  const reciclada = pintor.getTileTexture?.(tile.dem.stride);
  if (reciclada) reciclada.update(px, {premultiply: false});
  const t = reciclada ?? new Textura(pintor.context, px, gl.RGBA, {premultiply: false});
  t.bind(gl.LINEAR, gl.CLAMP_TO_EDGE);
  tile.demTexture = t;
};
type Coord = {wrap: number; overscaledZ: number; canonical: {x: number; y: number; z: number}};
type GestorTeselas = {getVisibleCoordinates(): Coord[]; getTile(c: unknown): TeselaDem | undefined};
/** Fuente de la distancia a la orilla de OSM (la añade src/costa-viva.ts; aquí sin importarla para no crear un ciclo). */
const FUENTE_COSTA_AGUA = 'costa';
/**
 * Las mismas teselas de distancia a la orilla, solo a z10–11 (pocas, rápidas y casi siempre en caché): red bajo el pase
 * de costa. Una tesela z14 que no llegaba a tiempo dejaba un rectángulo de foto oscura (crítico 12-11, t = 27 s).
 */
const FUENTE_COSTA_BAJA = 'costa-baja';
const ID_COSTA_BAJA = 'costa-baja-datos';

/**
 * Color del agua por región (public/data/agua-color.jpg, execution/preparar_agua_color.py): la foto Sentinel-2 de EOX a
 * ~10 km por píxel solo en el mar. Se carga una vez; el render espera a que esté (colorAguaListo, src/exportar.ts).
 */
const colorAgua = (() => {
  let img: HTMLImageElement | null = null;
  let promesa: Promise<void> | null = null;
  const porContexto = new WeakMap<WebGL2RenderingContext, WebGLTexture>();
  const r = {
    listo: false,
    cargar(): Promise<void> {
      if (promesa) return promesa;
      if (typeof Image === 'undefined' || typeof document === 'undefined') return (promesa = Promise.resolve());
      promesa = new Promise<void>((ok) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => { img = i; r.listo = true; ok(); };
        i.onerror = () => { console.warn('[agua-viva] sin public/data/agua-color.jpg: color de plataforma fijo · no regional water colour'); ok(); };
        i.src = new URL('data/agua-color.jpg', document.baseURI).href;
      });
      return promesa;
    },
    tex(gl: WebGL2RenderingContext): WebGLTexture | null {
      if (!img) return null;
      let t = porContexto.get(gl);
      if (t) return t;
      t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      porContexto.set(gl, t);
      return t;
    },
  };
  return r;
})();
/** Promesa que se cumple cuando el color del agua por región está cargado (o no se pudo): el render la espera. */
export const colorAguaListo = (): Promise<void> => colorAgua.cargar();

/** Tamaño de pantalla (px CSS) de una repetición del dibujo de las olas. */
const PX_DIBUJO = 300;
/** Metros de una repetición del dibujo fino de las olas (hiperreal): crestas de ~10–120 m, mar de viento de golfo. */
const OLAS_M = 120;

export class CapaAgua implements CustomLayerInterface {
  id = ID_AGUA;
  type = 'custom' as const;
  renderingMode = '2d' as const;
  /** Tiempo del vídeo (s): solo cambia con fijarAgua. */
  t = 0;
  /** Sol del mapa (azimut desde el norte y elevación, en grados): el reflejo especular sale de aquí. */
  sol?: {azimut: number; elevacion: number};
  opacidad = 1;
  /** Mar de cartografía (estilos gráficos) en vez de agua fotorrealista. */
  carta = false;
  /** Solo a escala de calle (satélite): a escala de región el mar es la foto tal cual (pesoAguaCalle). */
  soloCalle = false;
  /** Encima del plano (Tierra): a escala de calle el agua fiel llega a la orilla de OSM (u_orillaPlano). */
  sobrePlano = false;
  private map?: MapLibre;
  private progs = new Map<string, {p: WebGLProgram; u: Record<string, WebGLUniformLocation | null>}>();
  private vbo?: WebGLBuffer;
  private ibo?: WebGLBuffer;
  private nInd = 0;

  onAdd(map: MapLibre, gl: WebGL2RenderingContext) {
    this.map = map;
    const m = malla();
    this.nInd = m.i.length;
    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    this.ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
  }

  onRemove(_map: MapLibre, gl: WebGL2RenderingContext) {
    for (const {p} of this.progs.values()) gl.deleteProgram(p);
    this.progs.clear();
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);
  }

  /**
   * Programa de la variante de proyección de MapLibre y de las ramas del sombreador que este pase usa (`variantes`: los
   * #define de EE_CARTA, EE_COLOR, EE_SLICK, EE_COSTA y EE_ORILLA; ver FRAG). 30-11, coste: en SwiftShader (la puerta, el
   * render sin tarjeta) una rama `if` de uniforme se ejecuta enmascarada aunque no la tome ningún píxel —un descarte al
   * principio del sombreador costaba lo mismo que el agua entera (5198 frente a 5245 ms/fotograma)—, así que lo que no se
   * usa en un pase se quita al compilar. Cada #define vale lo mismo que la condición del uniforme que sustituye: misma imagen.
   */
  private programa(gl: WebGL2RenderingContext, sd: CustomRenderMethodInput['shaderData'], variantes: string) {
    const clave = `${sd.variantName}|${variantes}`;
    const ya = this.progs.get(clave);
    if (ya) return ya;
    const sh = (tipo: number, src: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`agua-viva: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT(sd.vertexShaderPrelude, sd.define)));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG.replace('precision highp float;', `${variantes}\nprecision highp float;`)));
    gl.bindAttribLocation(p, 0, 'a_pos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`agua-viva: ${gl.getProgramInfoLog(p)}`);
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of ['u_projection_matrix', 'u_projection_tile_mercator_coords', 'u_projection_clipping_plane',
      'u_projection_transition', 'u_projection_fallback_matrix', 'u_dimension', 'u_org', 'u_esc', 'u_image', 'u_ola', 'u_off', 'u_fondo', 'u_offF', 'u_modFondo', 'u_tc', 'u_tmo', 'u_mss',
      'u_unpack', 'u_t', 'u_mezcla', 'u_vida', 'u_sol', 'u_cam', 'u_der', 'u_arr', 'u_tanfov', 'u_res', 'u_opacidad', 'u_zoom', 'u_ciudad', 'u_carta', 'u_mundo', 'u_diag', 'u_recortes', 'u_calidez', 'u_sub', 'u_costa', 'u_modoCosta', 'u_tm', 'u_colorAgua', 'u_hayColor', 'u_fiel', 'u_aire', 'u_orillaPlano']) {
      u[n] = gl.getUniformLocation(p, n);
    }
    const r = {p, u};
    this.progs.set(clave, r);
    return r;
  }

  render(gl: WebGL2RenderingContext, o: CustomRenderMethodInput) {
    const map = this.map;
    const gestor = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_GEBCO];
    if (!map || !gestor || this.opacidad <= 0) return;
    // Satélite: por metros por píxel del centro (el cuadro inclinado tiene más lejos su fondo, que a esta escala sigue cerca).
    const latC = map.getCenter().lat, mPx = (40075016.686 * Math.cos((latC * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
    const opacidad = this.opacidad * (this.soloCalle ? pesoAguaCalle(mPx) : 1);
    if (opacidad <= 0) return;
    const coords = gestor.getVisibleCoordinates().slice().sort((a, b) => a.overscaledZ - b.overscaledZ);
    if (!coords.length) return;
    // Ramas que usa este pase (programa): carta, color por región cargado, vetas (z > 9,5), pase de costa y agua fiel hasta la
    // orilla de OSM. Mismas cuentas que los uniformes que las deciden (u_carta, u_hayColor, verSlick, wCosta, u_orillaPlano).
    const zoomV = map.getZoom();
    const gestorCostaV = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_COSTA_AGUA];
    const wCostaV = this.carta || !gestorCostaV ? 0 : Math.min(1, Math.max(0, (zoomV - 10.3) / 0.7));
    const orillaV = this.sobrePlano ? pesoAguaCalle(mPx) : 0;
    const variantes = [`#define EE_CARTA ${this.carta ? 1 : 0}`, `#define EE_COLOR ${colorAgua.listo ? 1 : 0}`,
      `#define EE_SLICK ${Math.fround(zoomV) > 9.5 ? 1 : 0}`, `#define EE_COSTA ${wCostaV > 0 && gestorCostaV ? 1 : 0}`,
      `#define EE_ORILLA ${Math.fround(orillaV) > 0 ? 1 : 0}`].join('\n');
    const {p, u} = this.programa(gl, o.shaderData, variantes);
    gl.useProgram(p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Con prueba de profundidad: el agua (a nivel del mar) queda DETRÁS del relieve de la costa. Sin ella se pintaba encima
    // del terreno y el mar se veía como una lámina elevada con borde azul grueso (crítico del 11-11, PC del usuario).
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);

    const zoom = map.getZoom();
    const vida = Math.min(1, Math.max(0, (zoom - 2.5) / 5));
    // Octavas del dibujo en unidades Mercator (0..1 = el mundo): PX_DIBUJO px de pantalla a este zoom, entre dos potencias de 2.
    // Carta: el papel sigue anclado a la pantalla. Hiperreal: olas a escala real (OLAS_M m por repetición del dibujo fino y
    // ×2,7 el grueso, incommensurables: sin rejilla común) que se apagan cuando una repetición mide < ~70–240 px.
    const k = Math.log2(PX_DIBUJO / (512 * 2 ** zoom));
    const k0 = Math.floor(k);
    const lat = (map.getCenter().lat * Math.PI) / 180;
    const ecuador = 40075016.686 * Math.cos(lat);
    const s0 = this.carta ? 2 ** k0 : OLAS_M / ecuador, s1 = this.carta ? 2 ** (k0 + 1) : (OLAS_M * 2.7) / ecuador;
    const mezcla = this.carta ? k - k0 : 0.4;
    // Oleaje espectral: fase de cada onda en el centro de la cámara (doble precisión aquí; en el sombreador, metros
    // desde el centro), con el tiempo del vídeo.
    const cen = map.getCenter();
    const cx = (cen.lng + 180) / 360 - Math.floor((cen.lng + 180) / 360);
    const cy = (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2;
    const ola = new Float32Array(NOLAS * 4), off = new Float32Array(NOLAS * 3 * 2);
    const m256 = (v: number) => v - 256 * Math.floor(v / 256);
    for (const [i, o] of ESPECTRO.ondas.entries()) {
      ola.set([o.dx, o.dy, o.a, o.lambda], i * 4);
      // Centro de la cámara en celdas de la octava (doble precisión) y avance de la octava a su velocidad de fase.
      const X = cx * ecuador, Y = cy * ecuador;
      // Tres trenes por octava (mismos giros y escalas que GIROS_OLA / ESC_OLA del sombreador).
      for (const [k, [ang, fs]] of ([[-0.6, 1.12], [0, 1], [0.6, 0.89]] as const).entries()) {
        const dx = Math.cos(ang) * o.dx - Math.sin(ang) * o.dy, dy = Math.sin(ang) * o.dx + Math.cos(ang) * o.dy;
        const c = Math.sqrt((9.81 * o.lambda * fs) / (2 * Math.PI));
        off[(i * 3 + k) * 2] = m256(o.u0 + 37.1 * k + (X * dx + Y * dy - c * this.t) / (o.lambda * fs * 0.8));
        off[(i * 3 + k) * 2 + 1] = m256(o.v0 + 53.7 * k + (-X * dy + Y * dx) / (o.lambda * fs));
      }
    }
    gl.uniform4fv(u.u_ola, ola);
    gl.uniform2fv(u.u_off, off);
    // Mar de fondo: mismo anclaje al mundo que el oleaje (centro de la cámara en celdas, doble precisión) y avance.
    const fondo = new Float32Array(8), offF = new Float32Array(4);
    for (const [i, o] of FONDO_ONDAS.entries()) {
      fondo.set([o.dx, o.dy, o.peso, o.lambda], i * 4);
      const X = cx * ecuador, Y = cy * ecuador;
      offF[i * 2] = m256(o.u0 + (X * o.dx + Y * o.dy - o.c * this.t) / (o.lambda * 0.8));
      offF[i * 2 + 1] = m256(o.v0 + (-X * o.dy + Y * o.dx) / (o.lambda * 3));
    }
    gl.uniform4fv(u.u_fondo, fondo);
    gl.uniform2fv(u.u_offF, offF);
    gl.uniform1f(u.u_modFondo, this.carta ? 0 : MAR_DE_FONDO.modulacion);
    gl.uniform1f(u.u_mss, ESPECTRO.mss);
    // Estado para las pruebas (scripts/mar/fotos-mar.mjs): sol y rugosidad con que se pintó el último fotograma.
    (globalThis as unknown as {eeAguaEstado?: object}).eeAguaEstado = {sol: this.sol ?? null, mss: ESPECTRO.mss, lp: ESPECTRO.lp, zoom};
    // Cámara: hacia el ojo, derecha y arriba de la pantalla en el marco Mercator (x este, y sur, z arriba).
    const b = (map.getBearing() * Math.PI) / 180, pt = (map.getPitch() * Math.PI) / 180;
    const cam = [-Math.sin(b) * Math.sin(pt), Math.cos(b) * Math.sin(pt), Math.cos(pt)];
    const der = [Math.cos(b), Math.sin(b), 0];
    // arriba = der × (−cam)… escrito a mano: perpendicular a los dos, con z positiva.
    const f = [-cam[0], -cam[1], -cam[2]];
    const arr = [der[1] * f[2] - der[2] * f[1], der[2] * f[0] - der[0] * f[2], der[0] * f[1] - der[1] * f[0]];
    const ar = arr[2] < 0 ? arr.map((x) => -x) : arr;
    const can = gl.canvas as HTMLCanvasElement;
    const tanY = Math.tan(o.fov / 2), tanX = tanY * (can.width / Math.max(1, can.height));
    // Sol real del lugar, la fecha y la hora (src/sol-mapa.ts) si lo fijó fijarAgua; si no, el del relieve.
    const az = ((this.sol?.azimut ?? SOL.acimut) * Math.PI) / 180, al = ((this.sol?.elevacion ?? SOL.altura) * Math.PI) / 180;
    // Acimut desde el norte en el sentido de las agujas; en Mercator el norte es −y.
    const sol = [Math.sin(az) * Math.cos(al), -Math.cos(az) * Math.cos(al), Math.sin(al)];

    gl.uniform1f(u.u_t, this.t);
    gl.uniform1f(u.u_mezcla, mezcla);
    gl.uniform1f(u.u_vida, vida);
    gl.uniform3fv(u.u_sol, sol);
    gl.uniform3fv(u.u_cam, cam);
    gl.uniform3fv(u.u_der, der);
    gl.uniform3fv(u.u_arr, ar);
    gl.uniform2f(u.u_tanfov, tanX, tanY);
    gl.uniform2f(u.u_res, can.width, can.height);
    // A escala de ciudad la máscara de GEBCO (~450 m) es más gruesa que la orilla de la foto: se funde a 0 entre z 10 y
    // 11,5, como el velo del mar (src/estilos.ts, VELO_MAR_ZOOM).
    // Mar hondo sí sigue de cerca (crítico 12-11: sin él, el mar abierto a z14–17 era un azul liso o una trama repetida).
    gl.uniform1f(u.u_opacidad, opacidad);
    gl.uniform1f(u.u_carta, this.carta ? 1 : 0);
    gl.uniform1f(u.u_ciudad, Math.min(1, Math.max(0, (zoom - 10) / 1.5)));
    gl.uniform1f(u.u_zoom, zoom);
    // Calidez de la luz (como solMapa: 0 con el sol a ≥ 40°, 1 a ≤ 10°).
    gl.uniform1f(u.u_calidez, Math.min(1, Math.max(0, (40 - (this.sol?.elevacion ?? SOL.altura)) / 30)));
    gl.uniform1i(u.u_image, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo!);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.SHORT, false, 4, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo!);

    // Pase de costa (z ≥ 10,3–11, solo hiperreal): por teselas de la distancia a la orilla de OSM (fuente de costa-viva),
    // con la profundidad de la tesela GEBCO que la contiene. Fundido con el pase GEBCO entre z 10,3 y 11.
    const gestorCosta = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_COSTA_AGUA];
    const wCosta = this.carta || !gestorCosta ? 0 : Math.min(1, Math.max(0, (zoom - 10.3) / 0.7));
    gl.uniform1f(u.u_hayColor, colorAgua.listo ? 1 : 0);
    gl.uniform1f(u.u_fiel, pesoAguaFiel(this.soloCalle, latC, mPx));
    gl.uniform1f(u.u_orillaPlano, this.sobrePlano ? pesoAguaCalle(mPx) : 0);
    const tr = (map as unknown as {transform?: {height?: number}}).transform;
    gl.uniform1f(u.u_aire, aireBajoCamara(alturaCamaraKm(zoom, map.getPitch(), latC, tr?.height ?? map.getCanvas().clientHeight) * 1000));
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, colorAgua.tex(gl));
    gl.uniform1i(u.u_colorAgua, 4);
    gl.uniform1i(u.u_costa, 3);
    // Muestreadores de datos en las unidades 0 (profundidad), 3 (costa) y 4 (color por región): el estado de las texturas
    // de MapLibre no se toca (src/teselas-solape.ts, muestreadorDatos) y se sueltan al final del pase.
    gl.bindSampler(0, muestreadorDatos(gl));
    gl.bindSampler(3, muestreadorDatos(gl));
    gl.bindSampler(4, muestreadorDatos(gl, true));

    let unpack: number[] | null = null;
    const fr = (v: number) => v - Math.floor(v);
    const demDe = (c: Coord) => {
      const tile = gestor.getTile(c);
      // La textura de profundidad la sube MapLibre solo al DIBUJAR 'mar-profundidad' o 'mar-relieve', y las dos se apagan
      // desde z10,5–11,5 (opacidad 0): si falta, se sube aquí con las mismas piezas de MapLibre (Texture del pintor).
      if (tile?.dem && !tile.demTexture) subirDem(map, gl, tile);
      const tex = tile?.demTexture?.texture;
      if (!tile?.dem || !tex) return null;
      if (!unpack) {
        unpack = tile.dem.getUnpackVector();
        gl.uniform4fv(u.u_unpack, unpack);
      }
      return {tex, stride: tile.dem.stride};
    };
    const dibujar = (c: Coord, dem: {tex: WebGLTexture; stride: number}, sub: [number, number, number]) => {
      const {x, y, z} = c.canonical;
      const n = 2 ** z;
      // Origen del dibujo en doble precisión (fract): sin pérdida de detalle a zoom alto.
      const ox = (x / n + c.wrap), oy = y / n;
      gl.uniform4f(u.u_org, fr(ox / s0), fr(oy / s0), fr(ox / s1), fr(oy / s1));
      gl.uniform2f(u.u_esc, 1 / n / s0, 1 / n / s1);
      gl.uniform3f(u.u_mundo, (x / n) * 1024, (y / n) * 1024, 1024 / n);
      gl.uniform2f(u.u_tc, (cx - (x / n + c.wrap)) * n, (cy - y / n) * n);
      gl.uniform1f(u.u_tmo, ecuador / n);
      gl.uniform3f(u.u_sub, ...sub);
      gl.uniform2f(u.u_dimension, dem.stride, dem.stride);
      const pd = o.getProjectionData({tileID: {wrap: c.wrap, canonical: {x, y, z}}, applyGlobeMatrix: true}) as unknown as {
        mainMatrix: Float32Array; tileMercatorCoords: number[]; clippingPlane: number[]; projectionTransition: number; fallbackMatrix: Float32Array};
      gl.uniformMatrix4fv(u.u_projection_matrix, false, pd.mainMatrix);
      gl.uniform4f(u.u_projection_tile_mercator_coords, ...(pd.tileMercatorCoords as [number, number, number, number]));
      gl.uniform4f(u.u_projection_clipping_plane, ...(pd.clippingPlane as [number, number, number, number]));
      gl.uniform1f(u.u_projection_transition, pd.projectionTransition);
      gl.uniformMatrix4fv(u.u_projection_fallback_matrix, false, pd.fallbackMatrix);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dem.tex);
      // Filtro lineal (el del muestreador de la unidad 0): Terrarium con B = 0 es lineal en R y G, así que interpolar los
      // bytes es interpolar la altura.
      gl.drawElements(gl.TRIANGLES, this.nInd, gl.UNSIGNED_SHORT, 0);
    };

    const diag = (globalThis as unknown as {eeAguaDiag?: {activo?: boolean; teselas?: unknown[]; modo?: number}}).eeAguaDiag;
    if (diag) diag.teselas = [];
    // Teselas de costa que se van a dibujar (con su textura y su tesela GEBCO).
    const gestorBaja = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_COSTA_BAJA];
    const costaDibujable: {c: Coord; g: GestorTeselas}[] = [];
    if (wCosta > 0 && gestorCosta) {
      const finas = gestorCosta.getVisibleCoordinates().map((c) => ({c, g: gestorCosta}));
      // Red z10–11: solo donde ninguna tesela fina es ella misma o su antepasada (si no, se pintaría dos veces).
      const bajas = (gestorBaja?.getVisibleCoordinates() ?? []).filter((b) => !finas.some(({c}) => {
        const k = b.canonical.z - c.canonical.z;
        return k >= 0 && c.wrap === b.wrap && b.canonical.x >> k === c.canonical.x && b.canonical.y >> k === c.canonical.y;
      })).map((c) => ({c, g: gestorBaja!}));
      for (const t of [...bajas, ...finas]) if ((t.g.getTile(t.c) as {texture?: {texture: WebGLTexture} | null} | undefined)?.texture?.texture) costaDibujable.push(t);
    }
    // Pase GEBCO: siempre, también debajo del de costa (12-11, crítico t17: una tesela de costa que no llegó a tiempo
    // dejaba un rectángulo de foto oscura). Pero NO bajo una tesela de costa ya cargada con el pase de costa entero
    // (13-11, «mar cerca», calanques de Marsella: la celda de GEBCO de ~450 m decía mar sobre el cabo de Morgiou y la
    // pintaba de agua azul en escalones aunque OSM y la foto dicen tierra): allí manda la orilla de OSM, también en tierra.
    {
      gl.uniform1f(u.u_modoCosta, 0);
      gl.uniform1f(u.u_opacidad, opacidad);
      const tapan = wCosta >= 0.999 ? costaDibujable.map((t) => t.c) : [];
      const recortesTodos = recortesTeselas([...coords, ...tapan]);
      const recortes = new Map(coords.map((c) => [c, recortesTodos.get(c)!]));
      for (const [ci, c] of coords.entries()) {
        gl.uniform4f(u.u_diag, diag?.activo ? 1 : 0, ci * 0.37, diag?.modo ?? 0, 0);
        gl.uniform4fv(u.u_recortes, recortes.get(c)!);
        const dem = demDe(c);
        if (diag) diag.teselas!.push({oz: c.overscaledZ, ...c.canonical, wrap: c.wrap, dem: !!dem});
        if (dem) dibujar(c, dem, [0, 0, 1]);
      }
    }
    // Pase de costa.
    if (wCosta > 0 && gestorCosta) {
      gl.uniform1f(u.u_modoCosta, 1);
      gl.uniform1f(u.u_opacidad, opacidad * wCosta);
      const todas = [...costaDibujable].sort((a, b) => a.c.overscaledZ - b.c.overscaledZ);
      const recortes = recortesTeselas(todas.map((t) => t.c));
      for (const [ci, {c, g: gC}] of todas.entries()) {
        const texC = (gC.getTile(c) as {texture?: {texture: WebGLTexture} | null} | undefined)?.texture?.texture;
        if (!texC) continue;
        // La tesela GEBCO (z ≤ 7) que la contiene.
        const {x, y, z} = c.canonical;
        let g: Coord | undefined;
        for (const q of coords) {
          const k = z - q.canonical.z;
          if (k < 0 || q.wrap !== c.wrap || x >> k !== q.canonical.x || y >> k !== q.canonical.y) continue;
          if (!g || q.canonical.z > g.canonical.z) g = q;
        }
        const dem = g && demDe(g);
        if (!g || !dem) continue;
        const k = z - g.canonical.z, n = 2 ** k;
        gl.uniform4f(u.u_diag, diag?.activo ? 1 : 0, ci * 0.37, diag?.modo ?? 0, 0);
        gl.uniform4fv(u.u_recortes, recortes.get(c)!);
        const filaLat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)));
        gl.uniform1f(u.u_tm, (40075016.686 * Math.cos(filaLat)) / 2 ** z);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, texC);   // filtro y borde: los del muestreador de la unidad 3
        if (diag) diag.teselas!.push({costa: true, oz: c.overscaledZ, ...c.canonical, gebco: g.canonical});
        dibujar(c, dem, [x / n - g.canonical.x, y / n - g.canonical.y, 1 / n]);
      }
    }
    soltarMuestreadores(gl, [0, 3, 4]);
    gl.disableVertexAttribArray(0);
  }
}

const capas = new WeakMap<MapLibre, CapaAgua>();

/**
 * Pone (o quita) el agua viva y le da el tiempo del vídeo. Se llama en cada pasada de capas (src/capas.ts) con el t del
 * fotograma: el agua no avanza sola. `antes`: id de la capa por debajo de la cual va (la primera de anotación).
 */
export const fijarAgua = (map: MapLibre, activa: boolean, t: number, sol?: {azimut: number; elevacion: number}, carta = false,
  soloCalle = false, sobrePlano = false): void => {
  const hay = !!map.getLayer(ID_AGUA);
  // Tierra (23-11): su GEBCO por color ('mar-gebco-tierra', a opacidad 0 desde z11,5) sigue cargando la profundidad de cerca.
  const base = ['mar-relieve', 'mar-profundidad', 'mar-atlas-continuo', ID_GEBCO_DATOS, ID_GEBCO_TIERRA].filter((id) => map.getLayer(id));
  if (!activa || !map.getSource(FUENTE_GEBCO) || !base.length) {
    if (hay) map.removeLayer(ID_AGUA);
    return;
  }
  let capa = capas.get(map);
  if (!capa) {
    capa = new CapaAgua();
    capas.set(map, capa);
    // Color del agua por región: al llegar, se repinta (y el render lo espera en src/exportar.ts).
    if (!carta) void colorAgua.cargar().then(() => map.triggerRepaint());
  }
  // Red de distancia a la orilla a z10–11 para el pase de costa (solo agua fotográfica).
  if (!carta && !map.getSource(FUENTE_COSTA_BAJA)) {
    map.addSource(FUENTE_COSTA_BAJA, {type: 'raster', tiles: [new URL('costa/', document.baseURI).href + '{z}/{x}/{y}.png'],
      tileSize: 256, minzoom: 10, maxzoom: 11});
  }
  if (!carta && map.getSource(FUENTE_COSTA_BAJA) && !map.getLayer(ID_COSTA_BAJA)) {
    const primera = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    map.addLayer({id: ID_COSTA_BAJA, type: 'raster', source: FUENTE_COSTA_BAJA, minzoom: 10, paint: {'raster-opacity': 0}}, primera);
  }
  if (!hay) {
    // Justo encima del relieve del fondo marino (o del color del mar si no hay relieve).
    const orden = map.getStyle().layers.map((l) => l.id);
    // Carta: también encima del agua de OSM del plano de ciudad (si no, a z14–17 el mar volvía a ser un color plano). Y el agua
    // fiel de Tierra a escala de calle (sobrePlano, 23-11): su plano pinta el mar de OSM en el azul del estilo.
    const bajo = carta || sobrePlano ? [...base, 'plano-agua', 'plano-agua-seca'] : base;
    const i = Math.max(...bajo.map((id) => orden.indexOf(id)));
    map.addLayer(capa, orden[i + 1]);
  }
  const cambiaSol = !!sol && (capa.sol?.azimut !== sol.azimut || capa.sol?.elevacion !== sol.elevacion);
  if (sol) capa.sol = {azimut: sol.azimut, elevacion: sol.elevacion};
  const cambiaModo = capa.carta !== carta || capa.sobrePlano !== sobrePlano;
  if (hay && cambiaModo) {
    // Cambio de estilo en caliente: se recoloca (la carta va por encima del agua del plano).
    map.removeLayer(ID_AGUA);
    capa.carta = carta;
    capa.sobrePlano = sobrePlano;
    return fijarAgua(map, activa, t, sol, carta, soloCalle, sobrePlano);
  }
  capa.carta = carta;
  capa.sobrePlano = sobrePlano;
  const cambiaCalle = capa.soloCalle !== soloCalle;
  capa.soloCalle = soloCalle;
  if (capa.t !== t || cambiaSol || cambiaModo || cambiaCalle) {
    capa.t = t;
    map.triggerRepaint();
  }
};
