// Escena espacial: la cámara sale del mapa, sube al globo y sigue al espacio (órbitas, Tierra-Luna, Tierra-Marte) sin
// cortes. Tierra, Luna, Marte y Sol a escala real de tamaño y distancia, en la posición de su fecha (efemerides.ts);
// estrellas reales (Yale Bright Star Catalogue, 9096 estrellas hasta magnitud ~6,5) en su sitio del cielo; halo de
// atmósfera y terminador día/noche con la luz del Sol de esa fecha.
//
// Se pinta en un WebGL propio y se compone en la capa 2D (src/overlay.ts), como el plano de detalle: la vista previa y
// el render dan el mismo fotograma (todo es función del tiempo del proyecto). Las órbitas, los rótulos y la leyenda se
// pintan en 2D encima, con la oclusión de la Tierra y la Luna calculada a mano (líneas gruesas y legibles en 4K).
//
// Empalme con el mapa: la primera parada ('mapa') pone la cámara sobre el mismo punto, con la misma escala en metros
// por píxel que la cámara del proyecto (zoom de referencia sobre 540 px de alto y el mismo campo vertical, 32,4°) y el
// norte arriba girado con el rumbo; el fundido de entrada cae sobre dos imágenes que casan.
import * as THREE from 'three';
import {CAMPO_VERTICAL, ALTO_REFERENCIA, anchoReferencia, vistaEn} from '../camara';
import type {Proyecto} from '../proyecto';
import {fraccionCentroOptico} from '../../servidor/reencuadre.mjs';
import {
  ALTURA_APARCAMIENTO, cifra, DIAS_TRANSFERENCIA_LUNA, DIAS_TRANSFERENCIA_MARTE, hohmann, type Idioma, MU_SOL, MU_TIERRA, NOMBRES_CUERPO,
  ORBITAS, type IdOrbita, type ParadaEspacio, periodo, posicionOrbital, RADIO_LUNA, RADIO_MARTE, RADIO_SOL, RADIO_TIERRA, RADIO_TIERRA_ECUATORIAL,
  SEMIEJE_MARTE_UA, trazaOrbita, tx, UA, type ElementosOrbitales,
} from './datos';
import {efemerides, puntoSuperficie, tierraHelio, type Efemerides, type V3} from './efemerides';
import type {CamposEspacio, ObjetoOrbital} from './tipos';
import {normalizarEspacio} from './normalizar';
import {pesoCapa, type IdCapa} from './capas';
import {cargarTablas, GLSL_ATMOSFERA, SUELO_KM, TECHO_KM, type TablasAtmosfera, uniformesAtmosfera} from './atmosfera';
import {alCargarSatelites, anilloTeme, aplicar, cargarGrupo, CLASES, DESTACADOS, FUENTE_TLE, grupoCargado, GRUPOS, IDS_GRUPO, matrizTemeAEqj,
  posicionesGrupo, teme, type ClaseSat, type IdGrupo, type Mat3} from './satelites';
export {ESPACIO_POR_DEFECTO, normalizarEspacio} from './normalizar';

type Elem = CamposEspacio & {id: string; desde: number; hasta: number | null; fundido: number; oculto?: boolean};

// ── Vectores ───────────────────────────────────────────────────────────────────
const sum = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const res = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const esc = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lon = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const uni = (a: V3): V3 => esc(a, 1 / (lon(a) || 1));
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a: V3, b: V3, s: number): V3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
const slerp = (a: V3, b: V3, s: number): V3 => {
  const c = Math.max(-1, Math.min(1, dot(a, b)));
  const ang = Math.acos(c);
  if (ang < 1e-5) return uni(lerp3(a, b, s));
  if (Math.PI - ang < 1e-3) return uni(lerp3(a, b, s)); // opuestos: el lerp pasa por un eje cualquiera
  const k = Math.sin(ang);
  return uni(sum(esc(a, Math.sin((1 - s) * ang) / k), esc(b, Math.sin(s * ang) / k)));
};
const suave = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Duración natural del viaje (s): pausas en cada parada y tramos entre ellas. */
export const duracionViaje = (e: Pick<CamposEspacio, 'viaje' | 'tramo' | 'pausa'>) =>
  e.viaje.length * e.pausa + Math.max(0, e.viaje.length - 1) * e.tramo;

/** Tramo del viaje en el segundo `local` (desde el inicio del elemento): paradas a y b y avance 0–1 entre ellas. */
export const tramoEn = (e: Pick<CamposEspacio, 'viaje' | 'tramo' | 'pausa'>, local: number) => {
  const n = e.viaje.length;
  let x = Math.max(0, local);
  for (let i = 0; i < n; i++) {
    if (x < e.pausa || i === n - 1) return {a: i, b: i, s: 0};
    x -= e.pausa;
    if (x < e.tramo) return {a: i, b: i + 1, s: x / e.tramo};
    x -= e.tramo;
  }
  return {a: n - 1, b: n - 1, s: 0};
};

// ── Cámara ─────────────────────────────────────────────────────────────────────

export type PoseCamara = {pos: V3; objetivo: V3; arriba: V3};
const TAN_V = Math.tan((CAMPO_VERTICAL * Math.PI) / 360);

/** Inicio del viaje (punto y zoom de referencia del mapa). */
const origenDe = (p: Proyecto | null, e: Elem) => {
  if (e.origen && e.zoomOrigen != null) return {centro: e.origen, zoom: e.zoomOrigen, rumbo: 0};
  const v = p ? vistaEn(p.camara, e.desde, anchoReferencia(p.ancho, p.alto)) : null;
  return {centro: e.origen ?? v?.centro ?? [0, 20], zoom: e.zoomOrigen ?? v?.zoom ?? 2.5, rumbo: v?.rumbo ?? 0};
};

/** Altura (km) de una cámara cenital con el campo vertical del editor que da la escala del mapa a ese zoom. */
export const alturaDeZoom = (zoom: number, lat: number) => {
  const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  return (ALTO_REFERENCIA * mpp) / 2 / TAN_V / 1000;
};

type Contexto = {ef: Efemerides; ef0: Efemerides; origen: {centro: [number, number]; zoom: number; rumbo: number}; aspecto: number};

/** Pose de la cámara en una parada (km, EQJ, Tierra en el origen). */
export const poseParada = (parada: ParadaEspacio, c: Contexto): PoseCamara => {
  const {ef, ef0, origen, aspecto} = c;
  const [lo, la] = origen.centro;
  const P = puntoSuperficie(ef.tierra, lo, la, 1);
  const z = ef.tierra.z;
  let norte = res(z, esc(P, dot(z, P)));
  if (lon(norte) < 1e-6) norte = ef.tierra.x;
  norte = uni(norte);
  // Rumbo del mapa: el norte gira en pantalla.
  const r = (-origen.rumbo * Math.PI) / 180;
  const este = cruz(norte, P);
  const arribaMapa = uni(sum(esc(norte, Math.cos(r)), esc(este, Math.sin(r))));
  const tMin = Math.min(TAN_V, TAN_V * aspecto);
  /** Distancia a la que una esfera de radio `R` ocupa la fracción `f` del lado menor. */
  const encuadre = (R: number, f: number) => R / Math.sin(Math.atan(f * tMin));
  if (parada === 'mapa') {
    const h = alturaDeZoom(origen.zoom, la);
    return {pos: esc(P, RADIO_TIERRA + h), objetivo: esc(P, RADIO_TIERRA), arriba: arribaMapa};
  }
  if (parada === 'globo') return {pos: esc(P, encuadre(RADIO_TIERRA, 0.72)), objetivo: [0, 0, 0], arriba: arribaMapa};
  const P0 = puntoSuperficie(ef0.tierra, lo, la, 1);
  if (parada === 'orbitas') {
    const dir = uni(sum(esc(P0, Math.cos(0.5)), esc(z, Math.sin(0.5) * (la >= 0 ? 1 : -1))));
    const up = uni(res(z, esc(dir, dot(z, dir))));
    return {pos: esc(dir, encuadre(42164 * 1.1, 0.88)), objetivo: [0, 0, 0], arriba: lon(up) > 1e-6 ? up : arribaMapa};
  }
  if (parada === 'luna') {
    const M = ef.luna;
    const M2 = efemerides(new Date(ef.fecha.getTime() + 3600e3)).luna;
    const n = uni(cruz(M, res(M2, M)));
    const perp = uni(cruz(n, M));
    const dir = uni(sum(esc(n, Math.sin(0.55)), esc(perp, -Math.cos(0.55))));
    const ext = lon(M) * 0.5 * 1.22;
    return {pos: sum(esc(M, 0.5), esc(dir, encuadre(ext, 0.92))), objetivo: esc(M, 0.5), arriba: n};
  }
  // marte: el Sol en el centro y la órbita de Marte entera; la Tierra abajo.
  const S = ef.sol;
  const nEcl = uni(ef.eclAEqj([0, 0, 1]));
  const haciaTierra = uni(esc(S, -1));
  const dir = uni(sum(esc(nEcl, Math.sin(1.0)), esc(haciaTierra, Math.cos(1.0))));
  const up = uni(res(nEcl, esc(dir, dot(nEcl, dir))));
  return {pos: sum(S, esc(dir, encuadre(SEMIEJE_MARTE_UA * 1.1 * UA, 0.94))), objetivo: S, arriba: up};
};

/** Mezcla dos poses: distancia en escala logarítmica, objetivo al ritmo de la distancia (no se escapa del cuadro). */
export const mezclarPoses = (A: PoseCamara, B: PoseCamara, s0: number): PoseCamara => {
  const s = suave(s0);
  const dA = lon(res(A.pos, A.objetivo)), dB = lon(res(B.pos, B.objetivo));
  const d = Math.exp(Math.log(dA) + (Math.log(dB) - Math.log(dA)) * s);
  const w = Math.abs(dB - dA) > 1e-6 ? clamp01((d - dA) / (dB - dA)) : s;
  const objetivo = lerp3(A.objetivo, B.objetivo, w);
  const dir = slerp(uni(res(A.pos, A.objetivo)), uni(res(B.pos, B.objetivo)), s);
  return {pos: sum(objetivo, esc(dir, d)), objetivo, arriba: uni(lerp3(A.arriba, B.arriba, s))};
};

/** Fecha simulada en el segundo t del proyecto. */
export const fechaEn = (e: Pick<Elem, 'fecha' | 'desde' | 'velocidad'>, t: number) =>
  new Date(Date.parse(e.fecha) + Math.max(0, t - e.desde) * e.velocidad * 1000);

/** Pose de la cámara del elemento en el segundo t (API para otras ramas: cámara espacial). */
export const camaraEspacial = (p: Proyecto | null, e0: Elem, t: number, aspecto: number) => {
  const e = normalizarEspacio(e0) as Elem;
  const ef = efemerides(fechaEn(e, t));
  const c: Contexto = {ef, ef0: efemerides(new Date(Date.parse(e.fecha))), origen: origenDe(p, e), aspecto};
  const {a, b, s} = tramoEn(e, t - e.desde);
  const A = poseParada(e.viaje[a], c);
  const pose = a === b ? A : mezclarPoses(A, poseParada(e.viaje[b], c), s);
  return {pose, ef, tramo: {a: e.viaje[a], b: e.viaje[b], s}};
};

// ── Recursos (texturas y estrellas) ───────────────────────────────────────────

// Tierra (scripts/espacio/texturas-tierra.py, capas de NASA GIBS): color Blue Marble NG 8192×4096; relieve (normal en
// espacio tangente, SRTM/GMTED/ETOPO1 ×18); auxiliar R nubes reales de un día (VIIRS), G agua (brillo especular), B luces
// nocturnas (Black Marble 2016).
const RUTAS = {tierra: '/espacio/tierra-color-8192.webp', relieve: '/espacio/tierra-relieve-4096.webp', aux: '/espacio/tierra-aux-4096.webp',
  luna: '/espacio/luna-lroc-2048.jpg', marte: '/espacio/marte-nasa-1440.jpg'};
let texturas: Record<keyof typeof RUTAS, THREE.Texture> | null = null;
let tablasAtm: TablasAtmosfera | null = null;
/** Bruneton si están sus tablas; `window.eeAtmosfera = 'clasica'` fuerza el halo de antes (capturas antes/después). */
const usarBruneton = () => Boolean(tablasAtm) && (globalThis as {eeAtmosfera?: string}).eeAtmosfera !== 'clasica';
let estrellas: Float32Array | null = null;
let carga: Promise<void> | null = null;
const avisos = new Set<() => void>();

/** Se llama cuando terminan de cargar las texturas (el editor repinta el cuadro parado). */
export const alCargarEspacio = (fn: () => void) => avisos.add(fn);
export const espacioListo = () => Boolean(texturas && estrellas);

/** Carga texturas y estrellas si el proyecto tiene un elemento espacio (el render lo espera antes del primer cuadro). */
export const precargarEspacio = (p?: Proyecto | null) => {
  if (p && !p.elementos.some((e) => e.tipo === 'espacio')) return Promise.resolve();
  if (carga) return carga;
  const cargador = new THREE.TextureLoader();
  const tex = (url: string, datos = false) => cargador.loadAsync(url).then((t) => {
    t.colorSpace = datos ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
  carga = Promise.all([tex(RUTAS.tierra), tex(RUTAS.relieve, true), tex(RUTAS.aux, true), tex(RUTAS.luna), tex(RUTAS.marte),
    fetch('/espacio/estrellas-bsc5.json').then((r) => r.json() as Promise<{datos: number[]}>),
    cargarTablas().catch((err) => { console.warn('Espacio: sin tablas de Bruneton (halo simple)', err); return null; })])
    .then(([tierra, relieve, aux, luna, marte, cat, atm]) => {
      texturas = {tierra, relieve, aux, luna, marte};
      tablasAtm = atm;
      estrellas = Float32Array.from(cat.datos, (v) => v / 100);
      escena = null; // se rehace con las texturas
      for (const f of avisos) f();
    })
    .catch((err) => {
      carga = null;
      console.warn('Espacio: no se pudieron cargar las texturas', err);
    });
  return carga;
};

// ── Materiales ─────────────────────────────────────────────────────────────────

const VERT_CUERPO = /* glsl */ `
  varying vec3 vLocal; varying vec3 vNormal; varying vec3 vVista;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vLocal = normalize(position);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mundo = modelMatrix * vec4(position, 1.0);
    vVista = normalize(cameraPosition - mundo.xyz);
    gl_Position = projectionMatrix * viewMatrix * mundo;
    #include <logdepthbuf_vertex>
  }`;
const FRAG_CUERPO = /* glsl */ `
  uniform sampler2D mapa; uniform sampler2D relieve; uniform sampler2D aux; uniform vec3 solDir; uniform float atmosfera;
  uniform float brillo; uniform float hayAux; uniform float kNubes; uniform float kLuces; uniform float kDia; uniform mat3 modelo;
  // Peso de las nubes (capa «Nubes» × altura de la cámara).
  float cobertura(float r, float k) { return r * k; }
  uniform float bruneton; uniform float hNubes;
  varying vec3 vLocal; varying vec3 vNormal; varying vec3 vVista;
  #include <common>
  ${GLSL_ATMOSFERA}
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    float lonu = atan(vLocal.y, vLocal.x) / (2.0 * PI) + 0.5;
    float latv = asin(clamp(vLocal.z, -1.0, 1.0)) / PI + 0.5;
    // Costura en ±180°: derivadas de la coordenada desplazada media vuelta (sin la línea de un píxel del mipmap).
    float lon2 = fract(lonu + 0.5) - 0.5;
    vec2 dx = vec2(dFdx(lonu), dFdx(latv)), dy = vec2(dFdy(lonu), dFdy(latv));
    vec2 dx2 = vec2(dFdx(lon2), dx.y), dy2 = vec2(dFdy(lon2), dy.y);
    if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
    vec3 base = textureGrad(mapa, vec2(lonu, latv), dx, dy).rgb;
    vec3 n = normalize(vNormal);
    float ndl = dot(n, solDir);
    // Capa «Día y noche» apagada: luz desde la cámara (todo el disco a la vista iluminado).
    if (atmosfera > 0.5) ndl = mix(max(dot(n, normalize(vVista)), 0.0) * 0.85 + 0.15, ndl, kDia);
    vec3 col;
    if (atmosfera > 0.5 && bruneton > 0.5 && hayAtm > 0.5 && kDia > 0.999) {
      // ── Bruneton: luz del Sol y del cielo que llega a cada punto, y el aire entre el punto y la cámara ──
      vec3 arriba = vLocal;
      vec3 este = normalize(vec3(-arriba.y, arriba.x, 0.0) + vec3(1e-6, 0.0, 0.0));
      vec3 norte = cross(arriba, este);
      vec2 uv = vec2(lonu, latv);
      vec4 ax = hayAux > 0.5 ? textureGrad(aux, uv, dx, dy) : vec4(0.0);
      vec3 nm = hayAux > 0.5 ? textureGrad(relieve, uv, dx, dy).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
      vec3 nr = normalize(modelo * normalize(este * nm.x + norte * nm.y + arriba * nm.z));
      vec3 V = normalize(vVista);
      vec3 P = n * (ATMOSPHERE.bottom_radius + 0.02);
      vec3 cam = cameraPosition * kAtm;
      // Sombra de las nubes en el suelo: la nube que hay entre el punto y el Sol, a hNubes de altura (proyección
      // sobre el plano tangente; en la Tierra de cine, la sombra cae al lado contrario del Sol).
      vec3 solLocal = transpose(modelo) * solDir;
      vec3 tang = solLocal - arriba * dot(arriba, solLocal);
      float cz = max(dot(arriba, solLocal), 0.12);
      vec2 desp = vec2(dot(tang, este) / max(cos(asin(clamp(arriba.z, -1.0, 1.0))), 0.05) / (2.0 * PI), dot(tang, norte) / PI) * (hNubes / cz);
      float nubeSol = hayAux > 0.5 ? cobertura(textureGrad(aux, uv + desp, dx, dy).r, kNubes) : 0.0;
      float nubes = cobertura(ax.r, kNubes);
      float agua = ax.g;
      vec3 cieloIrr;
      vec3 solIrr = GetSunAndSkyIrradiance(P, nr, solDir, cieloIrr);
      vec3 solIrrN = GetSunAndSkyIrradiance(P, n, solDir, cieloIrr);
      vec3 suelo = base * brillo * (solIrr * (1.0 - 0.75 * nubeSol) + cieloIrr) * RECIPROCAL_PI;
      // Mar: brillo del Sol (Blinn-Phong) con la luz del Sol que atraviesa el aire, sin nubes encima.
      vec3 Hh = normalize(solDir + V);
      float nh = max(dot(n, Hh), 0.0);
      // Reflejo del Sol con rugosidad de mar real (~0,2 rad de pendiente): núcleo pequeño y halo corto, no una mancha.
      float espec = (pow(nh, 2500.0) * 1.0 + pow(nh, 320.0) * 0.035) * agua * (1.0 - nubes);
      suelo += solIrrN * espec;
      // Nubes: difusoras blancas (albedo 0,9) con la misma luz que el suelo bajo ellas.
      vec3 nube = vec3(0.9) * (solIrrN + cieloIrr) * RECIPROCAL_PI;
      vec3 superficie = mix(suelo, nube, nubes * 0.88);
      // Noche: luces de ciudad (Black Marble), tapadas en parte por las nubes; se apagan con el día (luz del cielo).
      float dia = smoothstep(-0.10, 0.10, ndl);
      superficie += vec3(1.0, 0.72, 0.38) * ax.b * ax.b * (1.0 - dia) * (1.0 - 0.65 * nubes) * kLuces * 0.06;
      // Perspectiva aérea: transmitancia y luz dispersada entre la cámara y el punto.
      vec3 trans;
      vec3 dispersa = GetSkyRadianceToPoint(cam, P, 0.0, solDir, trans);
      col = tonoAtm(superficie * trans + dispersa);
    } else if (atmosfera > 0.5) {
      // Tierra. Relieve: normal del mapa en el marco local (este, norte, arriba) y de ahí al mundo.
      vec3 arriba = vLocal;
      vec3 este = normalize(vec3(-arriba.y, arriba.x, 0.0) + vec3(1e-6, 0.0, 0.0));
      vec3 norte = cross(arriba, este);
      vec2 uv = vec2(lonu, latv);
      vec4 ax = hayAux > 0.5 ? textureGrad(aux, uv, dx, dy) : vec4(0.0);
      vec3 nm = hayAux > 0.5 ? textureGrad(relieve, uv, dx, dy).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
      vec3 nLocal = normalize(este * nm.x + norte * nm.y + arriba * nm.z);
      vec3 nr = normalize(modelo * nLocal);
      float ndlR = mix(max(dot(nr, normalize(vVista)), 0.0) * 0.85 + 0.15, dot(nr, solDir), kDia);
      vec3 V = normalize(vVista);
      // Día/noche: el terminador geométrico (ndl = 0) con el crepúsculo (~6°: sin 6° ≈ 0,1) a ambos lados.
      float dia = smoothstep(-0.10, 0.10, ndl);
      float difusa = clamp(ndlR * 0.9 + 0.1, 0.0, 1.0) * smoothstep(-0.06, 0.12, ndl);
      float nubes = cobertura(ax.r, kNubes);
      float agua = ax.g;
      vec3 suelo = base * brillo * (0.02 + 1.05 * difusa);
      // Océano: brillo especular del Sol (Blinn-Phong, estrecho + halo ancho), solo donde hay agua y sin nubes.
      vec3 Hh = normalize(solDir + V);
      float nh = max(dot(n, Hh), 0.0);
      float espec = (pow(nh, 220.0) * 1.6 + pow(nh, 28.0) * 0.12) * agua * (1.0 - nubes) * smoothstep(0.0, 0.15, ndl);
      suelo += vec3(1.0, 0.93, 0.80) * espec;
      // Nubes reales del día: blancas con la luz del Sol, algo más suaves que el suelo en el borde.
      float luzNube = clamp(ndl * 1.1 + 0.05, 0.0, 1.0);
      col = mix(suelo, vec3(0.96, 0.97, 1.0) * (0.015 + luzNube), nubes * 0.88);
      // Noche: luces de ciudad (Black Marble), cálidas, tapadas en parte por las nubes.
      float luces = ax.b * (1.0 - dia) * (1.0 - 0.65 * nubes) * kLuces;
      col += vec3(1.0, 0.72, 0.38) * luces * 1.35;
      // Crepúsculo: tinte cálido estrecho justo en el terminador del lado iluminado.
      float franja = exp(-pow((ndl - 0.02) / 0.06, 2.0));
      col += vec3(0.50, 0.20, 0.06) * franja * 0.22 * (0.4 + 0.6 * (1.0 - nubes));
      // Dispersión de la atmósfera sobre el disco (azul hacia el borde, solo de día).
      float fres = pow(1.0 - max(dot(n, V), 0.0), 2.5);
      col = mix(col, vec3(0.32, 0.56, 1.0) * (0.25 + 0.75 * dia), fres * 0.55 * smoothstep(-0.15, 0.25, ndl));
    } else {
      float luz = smoothstep(-0.02, 0.06, ndl) * clamp(ndl, 0.0, 1.0);
      col = base * (0.006 + 1.15 * luz) * brillo;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

const VERT_ATM = /* glsl */ `
  varying vec3 vMundo;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vec4 mundo = modelMatrix * vec4(position, 1.0);
    vMundo = mundo.xyz;
    gl_Position = projectionMatrix * viewMatrix * mundo;
    #include <logdepthbuf_vertex>
  }`;
// Halo físico (simplificado): el rayo de vista atraviesa una capa de densidad exp(−h/H) entre R y Ra; en cada muestra,
// la luz que llega depende de si ese punto ve el Sol (la sombra de la Tierra). Rayleigh azul donde el Sol está alto;
// rojizo solo donde el Sol está en el horizonte de esa muestra (el limbo del terminador). Centro de la Tierra = origen.
const FRAG_ATM = /* glsl */ `
  uniform vec3 solDir; uniform float R; uniform float Ra; uniform float H; uniform float k; uniform float bruneton;
  varying vec3 vMundo;
  #include <common>
  ${GLSL_ATMOSFERA}
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec3 o = cameraPosition;
    vec3 v = normalize(vMundo - o);
    if (bruneton > 0.5 && hayAtm > 0.5) {
      // Bruneton: cielo a lo largo del rayo (el disco de la Tierra ya lleva su perspectiva aérea: aquí solo el limbo).
      float t = -dot(o, v); vec3 c = o + v * t;
      if (dot(c, c) < R * R && t > 0.0) discard;
      vec3 trans;
      vec3 L = GetSkyRadiance(o * kAtm, v, 0.0, solDir, trans);
      gl_FragColor = vec4(tonoAtm(L * 0.7) * k, 1.0);
      return;
    }
    float t = -dot(o, v);
    vec3 c = o + v * t;
    float d2 = dot(c, c);
    if (d2 > Ra * Ra) discard;
    float semi = sqrt(Ra * Ra - d2);
    float t0 = max(t - semi, 0.0);
    float t1 = t + semi;
    if (d2 < R * R) t1 = t - sqrt(R * R - d2);
    if (t1 <= t0) discard;
    vec3 suma = vec3(0.0);
    float prof = 0.0;
    const int N = 12;
    float paso = (t1 - t0) / float(N);
    for (int k = 0; k < N; k++) {
      vec3 p = o + v * (t0 + (float(k) + 0.5) * paso);
      float r = length(p);
      float rho = exp(-(r - R) / H);
      float mu = dot(p / r, solDir);
      float luz = smoothstep(-0.10, 0.06, mu);
      vec3 tono = mix(vec3(1.0, 0.36, 0.10), vec3(0.30, 0.55, 1.0), smoothstep(-0.02, 0.22, mu));
      suma += tono * rho * luz;
      prof += rho;
    }
    // Normalizado al espesor de la capa: así la intensidad no depende de la escala en km.
    vec3 col = suma * paso / H * 0.055;
    // Un poco de dispersión hacia delante (contraluz) y saturación suave para no quemar el limbo.
    float fase = 0.85 + 0.35 * pow(max(dot(v, solDir), 0.0), 4.0);
    col = (1.0 - exp(-col * fase * 2.2)) * k;
    gl_FragColor = vec4(col, 1.0);
  }`;

const VERT_ESTRELLAS = /* glsl */ `
  attribute float tam; attribute vec3 color; varying vec3 vColor; uniform float escala;
  void main() {
    vColor = color;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w * 0.999;
    gl_PointSize = tam * escala;
  }`;
const FRAG_ESTRELLAS = /* glsl */ `
  varying vec3 vColor; uniform float k;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vColor * a * a * k, 1.0);
  }`;

// Regiones orbitales (ESA, «Types of orbits»): LEO de 160 a 2000 km; MEO de navegación entre GLONASS (19 100 km) y
// Galileo (23 222 km). Columna analítica: longitud del rayo dentro de cada cáscara (limbo más brillante, como un halo).
// Van Allen (NASA, Van Allen Probes): interior ~640–9600 km, exterior ~13 500–58 000 km de altura, sobre las líneas de un
// dipolo inclinado (polo geomagnético norte ≈ 80,8° N, 72,7° O; NOAA NCEI, IGRF-14 2025): L = r / cos² λ.
const FRAG_REGIONES = /* glsl */ `
  uniform float R; uniform float kRegiones; uniform float kVA; uniform vec3 eje;
  varying vec3 vMundo;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  float tramo(vec3 o, vec3 v, float r, float tFin) {
    float t = -dot(o, v); vec3 c = o + v * t; float d2 = dot(c, c);
    if (d2 > r * r) return 0.0;
    float s = sqrt(r * r - d2);
    return max(0.0, min(t + s, tFin) - max(t - s, 0.0));
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 o = cameraPosition;
    vec3 v = normalize(vMundo - o);
    // El rayo se corta en la Tierra.
    float tFin = 1e12;
    { float t = -dot(o, v); vec3 c = o + v * t; float d2 = dot(c, c); if (d2 < R * R && t > 0.0) tFin = t - sqrt(R * R - d2); }
    vec3 col = vec3(0.0);
    if (kRegiones > 0.0) {
      float leo = tramo(o, v, R + 2000.0, tFin) - tramo(o, v, R + 160.0, tFin);
      float meo = tramo(o, v, R + 23222.0, tFin) - tramo(o, v, R + 19100.0, tFin);
      // Solo el limbo de cada cáscara brilla de verdad (cuerda larga); de frente queda un velo casi invisible.
      col += vec3(0.49, 0.83, 0.99) * pow(1.0 - exp(-leo / 7000.0), 3.0) * 0.5 * kRegiones;
      col += vec3(0.65, 0.71, 0.99) * pow(1.0 - exp(-meo / 30000.0), 3.0) * 0.4 * kRegiones;
    }
    if (kVA > 0.0) {
      float t0 = max(0.0, -dot(o, v) - 11.0 * R), t1 = min(tFin, -dot(o, v) + 11.0 * R);
      const int N = 72;
      float paso = (t1 - t0) / float(N);
      float ruido = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 suma = vec3(0.0);
      for (int k = 0; k < N; k++) {
        vec3 p = o + v * (t0 + (float(k) + ruido) * paso);
        float r = length(p) / R;
        if (r < 1.0) continue;
        float sl = dot(p, eje) / (r * R);
        float L = r / max(1e-3, 1.0 - sl * sl);
        float interior = exp(-pow((L - 1.75) / 0.42, 2.0));
        float exterior = exp(-pow((L - 4.6) / 1.5, 2.0));
        suma += vec3(1.0, 0.55, 0.22) * interior * 1.4 + vec3(0.25, 0.85, 0.95) * exterior * 0.75;
      }
      col += (1.0 - exp(-suma * paso / R * 0.22)) * kVA;
    }
    if (col.r + col.g + col.b < 1e-4) discard;
    gl_FragColor = vec4(col, 1.0);
  }`;

/** Color aproximado de una estrella por su índice B−V (Ballesteros 2012 → temperatura; luego a RGB). */
const colorBV = (bv: number): [number, number, number] => {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const t = T / 100;
  const r = t <= 66 ? 1 : Math.min(1, 1.292936 * (t - 60) ** -0.1332047592);
  const g = t <= 66 ? Math.min(1, Math.max(0, 0.3900815788 * Math.log(t) - 0.6318414438)) : Math.min(1, 1.129890861 * (t - 60) ** -0.0755148492);
  const b = t >= 66 ? 1 : t <= 19 ? 0 : Math.min(1, Math.max(0, 0.5432067891 * Math.log(t - 10) - 1.1962540891));
  return [r, g, b];
};

type Escena = {
  escena: THREE.Scene; cielo: THREE.Scene; camara: THREE.PerspectiveCamera; camCielo: THREE.PerspectiveCamera;
  tierra: THREE.Mesh; atm: THREE.Mesh; luna: THREE.Mesh; marte: THREE.Mesh; sol: THREE.Mesh;
  matTierra: THREE.ShaderMaterial; matLuna: THREE.ShaderMaterial; matMarte: THREE.ShaderMaterial; matAtm: THREE.ShaderMaterial;
  matEstrellas: THREE.ShaderMaterial; matRegiones: THREE.ShaderMaterial; regiones: THREE.Mesh;
  puntos: Map<IdGrupo, THREE.Points>;
};
let escena: Escena | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let lienzo: HTMLCanvasElement | null = null;

const matCuerpo = (mapa: THREE.Texture | undefined, atmosfera: boolean, brillo = 1) => new THREE.ShaderMaterial({
  vertexShader: VERT_CUERPO, fragmentShader: FRAG_CUERPO,
  uniforms: {mapa: {value: mapa ?? null}, solDir: {value: new THREE.Vector3(1, 0, 0)}, atmosfera: {value: atmosfera ? 1 : 0}, brillo: {value: brillo},
    relieve: {value: (atmosfera && texturas?.relieve) || null}, aux: {value: (atmosfera && texturas?.aux) || null},
    hayAux: {value: atmosfera && texturas?.aux ? 1 : 0}, kNubes: {value: 1}, kLuces: {value: 1}, kDia: {value: 1}, modelo: {value: new THREE.Matrix3()},
    bruneton: {value: atmosfera && usarBruneton() ? 1 : 0}, hNubes: {value: 6 / RADIO_TIERRA}, ...uniformesAtmosfera(atmosfera ? tablasAtm : null)},
});

// Halo: la línea de Kármán está a 100 km (1,6 % del radio); la capa se dibuja hasta el 2 % con una altura de escala de
// ~22 km (la real es ~8 km: a esa escala el halo mediría menos de un píxel en el plano del globo en 1080p).
const ATM_RADIO = 1.02, ATM_ESCALA = 0.0035;

const crearEscena = (): Escena => {
  const e = new THREE.Scene();
  const geo = new THREE.SphereGeometry(1, 192, 96);
  const matTierra = matCuerpo(texturas?.tierra, true, 1.05);
  const matLuna = matCuerpo(texturas?.luna, false, 1.0);
  const matMarte = matCuerpo(texturas?.marte, false, 1.0);
  const tierra = new THREE.Mesh(geo, matTierra);
  tierra.scale.setScalar(RADIO_TIERRA);
  const matAtm = new THREE.ShaderMaterial({vertexShader: VERT_ATM, fragmentShader: FRAG_ATM,
    uniforms: {solDir: {value: new THREE.Vector3(1, 0, 0)}, R: {value: RADIO_TIERRA}, Ra: {value: RADIO_TIERRA * ATM_RADIO}, H: {value: RADIO_TIERRA * ATM_ESCALA}, k: {value: 1},
      bruneton: {value: usarBruneton() ? 1 : 0}, ...uniformesAtmosfera(tablasAtm)},
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false});
  const atm = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), matAtm);
  // Con Bruneton, la cáscara es la real (techo a 60 km: 6420/6360 del suelo); sin las tablas, el halo de antes.
  atm.scale.setScalar(usarBruneton() ? (RADIO_TIERRA * TECHO_KM) / SUELO_KM * 1.002 : RADIO_TIERRA * ATM_RADIO);
  const luna = new THREE.Mesh(geo, matLuna);
  luna.scale.setScalar(RADIO_LUNA);
  const marte = new THREE.Mesh(geo, matMarte);
  marte.scale.setScalar(RADIO_MARTE);
  const sol = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.MeshBasicMaterial({color: new THREE.Color(1.6, 1.5, 1.3)}));
  sol.scale.setScalar(RADIO_SOL);
  for (const m of [tierra, luna, marte]) m.matrixAutoUpdate = false;
  e.add(tierra, atm, luna, marte, sol);
  const camara = new THREE.PerspectiveCamera(CAMPO_VERTICAL, 16 / 9, 0.01, 2e10);

  // Cielo: estrellas en una esfera unidad, con una cámara que solo gira (están en el infinito).
  const cielo = new THREE.Scene();
  const camCielo = new THREE.PerspectiveCamera(CAMPO_VERTICAL, 16 / 9, 0.1, 10);
  const est = estrellas ?? new Float32Array();
  const n = est.length / 4;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), tam = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ra = (est[i * 4] * Math.PI) / 180, de = (est[i * 4 + 1] * Math.PI) / 180, mag = est[i * 4 + 2];
    pos.set([Math.cos(de) * Math.cos(ra) * 5, Math.cos(de) * Math.sin(ra) * 5, Math.sin(de) * 5], i * 3);
    // Brillo por magnitud (Pogson: ×2,512 por magnitud), comprimido para que las débiles se vean sin quemar las brillantes.
    const flujo = 10 ** (-0.4 * (mag - 1));
    const [r, g, b] = colorBV(est[i * 4 + 3]);
    const k = Math.min(1.5, 0.26 + 0.85 * Math.sqrt(flujo));
    col.set([r * k, g * k, b * k], i * 3);
    tam[i] = Math.max(2.0, Math.min(8, 2.6 + 2.8 * Math.sqrt(flujo)));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('tam', new THREE.BufferAttribute(tam, 1));
  const matEstrellas = new THREE.ShaderMaterial({vertexShader: VERT_ESTRELLAS, fragmentShader: FRAG_ESTRELLAS, uniforms: {escala: {value: 1}, k: {value: 1}},
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true});
  cielo.add(new THREE.Points(g, matEstrellas));
  // Regiones orbitales y cinturones de Van Allen: una esfera que integra en el rayo de vista (sin mallas por capa).
  const matRegiones = new THREE.ShaderMaterial({vertexShader: VERT_ATM, fragmentShader: FRAG_REGIONES, side: THREE.BackSide,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false,
    uniforms: {R: {value: RADIO_TIERRA}, kRegiones: {value: 0}, kVA: {value: 0}, eje: {value: new THREE.Vector3(0, 0, 1)}}});
  const regiones = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), matRegiones);
  regiones.scale.setScalar(RADIO_TIERRA * 11);
  regiones.frustumCulled = false;
  regiones.renderOrder = 2;
  e.add(regiones);
  return {escena: e, cielo, camara, camCielo, tierra, atm, luna, marte, sol, matTierra, matLuna, matMarte, matAtm, matEstrellas, matRegiones, regiones,
    puntos: new Map()};
};

const asegurarRenderer = (w: number, h: number) => {
  if (!renderer) {
    lienzo = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({powerPreference: 'high-performance', canvas: lienzo, antialias: true, alpha: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true});
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;
  }
  if (lienzo!.width !== w || lienzo!.height !== h) renderer.setSize(w, h, false);
  return renderer;
};

const orientar = (m: THREE.Mesh, o: {x: V3; y: V3; z: V3}, centro: V3, radio: number) => {
  m.matrix.set(
    o.x[0] * radio, o.y[0] * radio, o.z[0] * radio, centro[0],
    o.x[1] * radio, o.y[1] * radio, o.z[1] * radio, centro[1],
    o.x[2] * radio, o.y[2] * radio, o.z[2] * radio, centro[2],
    0, 0, 0, 1);
  m.matrixWorldNeedsUpdate = true;
};

// ── Geometría de las órbitas (memoizada por fecha) ────────────────────────────

type Traza = {id: string; puntos: V3[]; color: string; discontinua: boolean; nombre: string; rotulo: string; escala: number; punto: V3 | null; centro: V3;
  el?: ElementosOrbitales; satelites?: number};

const memo = new Map<string, V3[]>();
const memoizar = (clave: string, f: () => V3[]) => {
  let v = memo.get(clave);
  if (!v) {
    if (memo.size > 64) memo.clear();
    v = f();
    memo.set(clave, v);
  }
  return v;
};

/** Órbita de la Luna (28 días desde la fecha, muestreada con las efemérides). */
const orbitaLuna = (dia: number) => memoizar(`luna${dia}`, () =>
  Array.from({length: 121}, (_, k) => efemerides(new Date(dia * 86400e3 + k * 27.3217 * 86400e3 / 120)).luna));
/** Órbitas heliocéntricas de la Tierra y Marte respecto a la Tierra en la fecha (km, EQJ). */
const orbitaHelio = (cuerpo: 'tierra' | 'marte', dia: number, solGeo: V3) => memoizar(`${cuerpo}${dia}`, () => {
  const dias = cuerpo === 'tierra' ? 365.256 : 686.98;
  return Array.from({length: 181}, (_, k) => {
    const f = new Date(dia * 86400e3 + (k * dias * 86400e3) / 180);
    const h = cuerpo === 'tierra' ? tierraHelio(f) : sum(tierraHelio(f), efemerides(f).marte);
    // Heliocéntrico → geocéntrico de la fecha: el Sol está en solGeo.
    return sum(solGeo, h);
  });
});

/** Ejes perifocales de una órbita terrestre dada por elementos: para la elipse de la transferencia a la Luna. */
const transferenciaLuna = (ef: Efemerides): {puntos: V3[]; en: (p: number) => V3} => {
  const M = ef.luna;
  const M2 = efemerides(new Date(ef.fecha.getTime() + 3600e3)).luna;
  const n = uni(cruz(M, res(M2, M)));
  const Pdir = uni(esc(M, -1)); // perigeo opuesto a la Luna: el apogeo cae donde está la Luna al llegar
  const Q = cruz(n, Pdir);
  const r1 = RADIO_TIERRA_ECUATORIAL + ALTURA_APARCAMIENTO, r2 = lon(M);
  const h = hohmann(r1, r2, MU_TIERRA);
  const en = (p: number) => {
    const Mm = Math.PI * p;
    let E = Mm;
    for (let k = 0; k < 20; k++) E -= (E - h.e * Math.sin(E) - Mm) / (1 - h.e * Math.cos(E));
    const x = h.a * (Math.cos(E) - h.e), y = h.a * Math.sqrt(1 - h.e * h.e) * Math.sin(E);
    return sum(esc(Pdir, x), esc(Q, y));
  };
  return {puntos: Array.from({length: 161}, (_, k) => en(k / 160)), en};
};

const transferenciaMarte = (ef: Efemerides): {puntos: V3[]; en: (p: number) => V3} => {
  const S = ef.sol;
  const nEcl = uni(ef.eclAEqj([0, 0, 1]));
  const Pdir = uni(esc(S, -1)); // perihelio en la Tierra
  const Q = cruz(nEcl, Pdir);
  const h = hohmann(lon(S), SEMIEJE_MARTE_UA * UA, MU_SOL);
  const en = (p: number) => {
    const Mm = Math.PI * p;
    let E = Mm;
    for (let k = 0; k < 20; k++) E -= (E - h.e * Math.sin(E) - Mm) / (1 - h.e * Math.cos(E));
    const x = h.a * (Math.cos(E) - h.e), y = h.a * Math.sqrt(1 - h.e * h.e) * Math.sin(E);
    return sum(S, sum(esc(Pdir, x), esc(Q, y)));
  };
  return {puntos: Array.from({length: 161}, (_, k) => en(k / 160)), en};
};

/** Traza de un objeto en órbita terrestre (o solar) por elementos. */
const trazaElementos = (el: ElementosOrbitales, ef: Efemerides, ms: number, epoca: number) => {
  const sol = el.centro === 'sol';
  const conv = (v: V3) => (sol ? sum(ef.sol, ef.eclAEqj(v)) : v);
  return {puntos: trazaOrbita(el, 192).map(conv), punto: conv(posicionOrbital(el, ms, epoca)), centro: sol ? ef.sol : [0, 0, 0] as V3};
};

// ── Pintado ────────────────────────────────────────────────────────────────────

const SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';

export type ResultadoEspacio = {opacidad: number; pose: PoseCamara; parada: string};
/** Último cuadro pintado (para las pruebas: scripts/prueba-espacio-base.mjs). */
export const ULTIMO_ESPACIO: {rotulos: {texto: string; x: number; y: number; pisa?: number}[]; leyenda: string[]; titulo?: string[]; tierraPx: number;
  lunaPx: number; distLuna: number; ancho: number; alto: number; orbitasPx: Record<string, number>; pesos: Record<string, number>;
  camara?: {pos: V3; objetivo: V3; arriba: V3; focal: number; principal: {x: number; y: number}; tierra: {x: number; y: number}};
  regiones?: string[]; satelites?: {grupos: Record<string, number>; destacados: {norad: number; nombre: string; eqj: V3; x: number | null; y: number | null;
    visible: boolean; anilloKm: number}[]}} =
  {rotulos: [], leyenda: [], tierraPx: 0, lunaPx: 0, distLuna: 0, ancho: 0, alto: 0, orbitasPx: {}, pesos: {}};

const suave01 = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** Opacidad del elemento en t: fundido de entrada y de salida (sobre el mapa). */
const opacidadEn = (e: Elem, t: number, fin: number) => {
  if (t < e.desde || t > fin) return 0;
  const f = Math.max(0.001, e.fundido);
  return Math.min(clamp01((t - e.desde) / f), clamp01((fin - t) / f));
};

/** Elemento espacio activo en t (el último de la lista manda). */
export const espacioEn = (p: Proyecto, t: number) => {
  let r: Elem | null = null;
  for (const x of p.elementos) {
    if (x.tipo !== 'espacio' || x.oculto) continue;
    const e = normalizarEspacio(x) as unknown as Elem;
    const fin = e.hasta ?? p.duracion;
    if (t >= e.desde && t <= fin) r = e;
  }
  return r;
};

/**
 * Opacidad con que la escena espacial tapa el mapa en t (0 sin elemento espacio activo; 1, lo tapa entero: el
 * renderer es opaco). La usa también capturarPNG para no cargar los datos del mapa base cuando no se ve.
 */
export const opacidadEspacio = (p: Proyecto, t: number): number => {
  const e = espacioEn(p, t);
  if (!e) return 0;
  // Empalme con el mapa (09-11): a escala de mapa la Tierra 8K y sus nubes se veían borrosas y lavadas frente al mapa
  // hiperreal. Si el viaje empieza en 'mapa', el mapa nítido manda durante la parada y el fundido ocurre al despegar
  // (primer 22 % del primer tramo, cuando la cámara apenas ha subido y las dos imágenes aún casan).
  const tr0 = tramoEn(e, t - e.desde);
  const despegue = e.viaje[0] !== 'mapa' ? 1 : tr0.a === 0 && tr0.b === 0 && t - e.desde < e.pausa + 1e-6 ? 0
    : tr0.a === 0 && tr0.b === 1 ? suave01(tr0.s / 0.22) : 1;
  return opacidadEn(e, t, e.hasta ?? p.duracion) * despegue;
};

/**
 * Pinta la escena espacial sobre el lienzo 2D del overlay. Devuelve la opacidad con que tapa el mapa (0 si no hay
 * elemento espacio activo).
 */
export const pintarEspacio = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number): number => {
  const e = espacioEn(p, t);
  if (!e) return 0;
  const op = opacidadEspacio(p, t);
  if (op <= 0) return 0;
  if (!texturas) void precargarEspacio();
  const idioma: Idioma = p.opciones?.idioma === 'en' ? 'en' : 'es';
  const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  const r = asegurarRenderer(W, H);
  if (!escena) escena = crearEscena();
  const s = escena;
  const {pose, ef, tramo} = camaraEspacial(p, e, t, W / H);

  // Cuerpos en su sitio y con su orientación de la fecha.
  orientar(s.tierra, ef.tierra, [0, 0, 0], RADIO_TIERRA);
  // Rotación de la Tierra para el relieve (un ShaderMaterial no tiene modelMatrix en el fragment shader).
  (s.matTierra.uniforms.modelo.value as THREE.Matrix3).set(ef.tierra.x[0], ef.tierra.y[0], ef.tierra.z[0], ef.tierra.x[1], ef.tierra.y[1], ef.tierra.z[1],
    ef.tierra.x[2], ef.tierra.y[2], ef.tierra.z[2]);
  s.atm.position.set(0, 0, 0);
  // Las pruebas miden el disco de la Tierra sin el halo (scripts/prueba-espacio-base.mjs).
  s.atm.visible = !(globalThis as {eeEspacioSinHalo?: boolean}).eeEspacioSinHalo;
  orientar(s.luna, ef.orientLuna, ef.luna, RADIO_LUNA);
  orientar(s.marte, ef.orientMarte, ef.marte, RADIO_MARTE);
  s.sol.position.set(...ef.sol);
  const local = t - e.desde;
  const kc = (id: IdCapa) => pesoCapa(e.capas, id, local);
  s.matTierra.uniforms.kLuces.value = kc('luces');
  s.matTierra.uniforms.kDia.value = kc('diaNoche');
  s.luna.visible = kc('luna') > 0.01;
  s.matLuna.uniforms.brillo.value = kc('luna');
  s.matRegiones.uniforms.kRegiones.value = kc('capasOrbitales');
  s.matRegiones.uniforms.kVA.value = kc('vanAllen');
  s.regiones.visible = kc('capasOrbitales') + kc('vanAllen') > 0.001;
  // Eje del dipolo: polo geomagnético norte ≈ 80,8° N, 72,7° O (NOAA NCEI, IGRF-14 2025).
  (s.matRegiones.uniforms.eje.value as THREE.Vector3).set(...puntoSuperficie(ef.tierra, -72.7, 80.8, 1));
  const solDir = uni(ef.sol);
  for (const m of [s.matTierra, s.matAtm]) (m.uniforms.solDir.value as THREE.Vector3).set(...solDir);
  (s.matLuna.uniforms.solDir.value as THREE.Vector3).set(...uni(res(ef.sol, ef.luna)));
  (s.matMarte.uniforms.solDir.value as THREE.Vector3).set(...uni(res(ef.sol, ef.marte)));

  // Cámara: posición en km; near/far según la distancia al objetivo (búfer de profundidad logarítmico).
  const cam = s.camara;
  cam.aspect = W / H;
  const dObj = lon(res(pose.pos, pose.objetivo));
  cam.near = Math.max(0.001, dObj * 1e-4);
  cam.far = 5e9;
  cam.position.set(...pose.pos);
  cam.up.set(...pose.arriba);
  cam.lookAt(...pose.objetivo);
  const f = fraccionCentroOptico(W, H);
  for (const c of [cam, s.camCielo]) {
    if (f !== 0.5) c.setViewOffset(W, H, 0, (0.5 - f) * H, W, H);
    else c.clearViewOffset();
  }
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  s.camCielo.aspect = W / H;
  s.camCielo.quaternion.copy(cam.quaternion);
  s.camCielo.updateProjectionMatrix();
  s.camCielo.updateMatrixWorld();
  s.matEstrellas.uniforms.escala.value = Math.min(W, H) / 1080;

  // Las estrellas se apagan cerca del suelo (de día no se ven; la atmósfera llena el cuadro).
  const altura = lon(pose.pos) - RADIO_TIERRA;
  const visEstrellas = clamp01((altura - 2000) / 6000);
  // Nubes según la altura: el mapa no las tiene y de cerca la textura de nubes se ve borrosa; aparecen al subir (4000–12 000 km), donde la
  // textura ya es nítida; a medio fundir de cerca parecían niebla gris.
  s.matTierra.uniforms.kNubes.value = kc('nubes') * suave01((altura - 4000) / 8000);
  // Halo exterior: visto desde dentro o muy cerca lavaba el cuadro con un velo azul; la luz del aire sobre el suelo ya la
  // pone Bruneton en la Tierra. Entra al subir (2500–9000 km).
  s.matAtm.uniforms.k.value = kc('atmosfera') * suave01((altura - 2500) / 6500);
  s.matEstrellas.uniforms.escala.value *= 0.4 + 0.6 * visEstrellas;
  s.matEstrellas.uniforms.k.value = kc('estrellas');
  const tierraPx = (RADIO_TIERRA / Math.sqrt(Math.max(1, lon(pose.pos) ** 2 - RADIO_TIERRA ** 2))) * (H / 2 / TAN_V);
  const sat = actualizarSatelites(s, e, ef, fechaEn(e, t).getTime(), local, W, H, tierraPx);
  r.setClearColor(0x000000, 1);
  r.clear();
  if (visEstrellas > 0.01) r.render(s.cielo, s.camCielo);
  r.clearDepth();
  r.render(s.escena, cam);

  ctx.save();
  ctx.globalAlpha = op;
  ctx.drawImage(lienzo!, 0, 0, w, h);
  ctx.restore();

  pintarCapas2D(ctx, w, h, e, ef, t, op, idioma, pose, tramo, sat);
  return op;
};

// ── Satélites reales (3D: puntos por grupo con oclusión de la Tierra por profundidad) ──────────────────────────

let sprite: THREE.Texture | null = null;
const texturaPunto = () => {
  if (sprite) return sprite;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  sprite = new THREE.CanvasTexture(c);
  return sprite;
};
alCargarSatelites(() => { for (const f of avisos) f(); });

type EstadoSat = {M: Mat3; ms: number; pesos: Map<IdGrupo, number>; cuenta: Map<IdGrupo, number>; escalaSat: number};

/** Pone los puntos de cada grupo encendido en su sitio (SGP4) y devuelve lo que usan las capas 2D. */
const actualizarSatelites = (s: Escena, e: Elem, ef: Efemerides, ms: number, local: number, W: number, H: number, tierraPx: number): EstadoSat => {
  const M = matrizTemeAEqj(ms, ef.tierra);
  const pesos = new Map<IdGrupo, number>(), cuenta = new Map<IdGrupo, number>();
  const u = Math.min(W, H) / 1080;
  // Con la Tierra en unos pocos píxeles (Luna, Marte) los satélites serían una mancha: se apagan.
  const escalaSat = clamp01((tierraPx - 30 * u) / (60 * u));
  for (const g of IDS_GRUPO) {
    const k = pesoCapa(e.capas, `sat-${g}` as IdCapa, local) * escalaSat;
    let obj = s.puntos.get(g);
    if (k <= 0.001) { if (obj) obj.visible = false; continue; }
    const d = grupoCargado(g);
    if (!d) { void cargarGrupo(g); continue; }
    const buf = posicionesGrupo(d, ms, M);
    if (!obj || (obj.geometry.getAttribute('position') as THREE.BufferAttribute).count !== d.sats.length) {
      if (obj) { s.escena.remove(obj); obj.geometry.dispose(); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.sats.length * 3), 3));
      const mat = new THREE.PointsMaterial({color: new THREE.Color(GRUPOS[g].color), map: texturaPunto(), transparent: true, depthWrite: false,
        sizeAttenuation: false, alphaTest: 0.02});
      obj = new THREE.Points(geo, mat);
      obj.frustumCulled = false;
      obj.renderOrder = 3;
      s.escena.add(obj);
      s.puntos.set(g, obj);
    }
    const at = obj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = at.array as Float32Array;
    let n = 0;
    for (let i = 0; i < buf.length; i += 3) {
      // Sin posición (decaído): al centro de la Tierra, donde la profundidad lo esconde.
      if (Number.isNaN(buf[i])) { arr[i] = arr[i + 1] = arr[i + 2] = 0; continue; }
      arr[i] = buf[i]; arr[i + 1] = buf[i + 1]; arr[i + 2] = buf[i + 2];
      n++;
    }
    at.needsUpdate = true;
    const mat = obj.material as THREE.PointsMaterial;
    mat.size = GRUPOS[g].punto * u * (0.75 + 0.25 * escalaSat);
    mat.opacity = k;
    obj.visible = true;
    pesos.set(g, k);
    cuenta.set(g, n);
  }
  return {M, ms, pesos, cuenta, escalaSat};
};

// ── Capas 2D: órbitas, puntos, rótulos, brillo del Sol y leyenda ─────────────

const proyectar = (cam: THREE.Camera, v: V3, w: number, h: number) => {
  const q = new THREE.Vector3(...v).applyMatrix4(cam.matrixWorldInverse);
  if (q.z > -1e-6) return null;
  q.applyMatrix4((cam as THREE.PerspectiveCamera).projectionMatrix);
  return {x: (q.x * 0.5 + 0.5) * w, y: (-q.y * 0.5 + 0.5) * h};
};

/** ¿Tapa la esfera (centro c, radio R) el punto p visto desde o? */
const tapado = (o: V3, p: V3, c: V3, R: number) => {
  const d = res(p, o);
  const L = lon(d);
  const u = esc(d, 1 / L);
  const oc = res(c, o);
  const tca = dot(oc, u);
  if (tca < 0) return false;
  const d2 = dot(oc, oc) - tca * tca;
  if (d2 > R * R) return false;
  const thc = Math.sqrt(R * R - d2);
  return tca - thc < L - R * 1e-3;
};

const pintarCapas2D = (ctx: CanvasRenderingContext2D, w: number, h: number, e: Elem, ef: Efemerides, t: number, op: number, idioma: Idioma,
  pose: PoseCamara, tramo: {a: ParadaEspacio; b: ParadaEspacio; s: number}, sat: EstadoSat) => {
  const cam = escena!.camara;
  const local = t - e.desde;
  const kc = (id: IdCapa) => pesoCapa(e.capas, id, local);
  const kEtiq = e.rotulos ? kc('etiquetas') : 0;
  const kLey = e.leyenda ? kc('leyenda') : 0;
  const kLuna = kc('luna');
  const u = Math.min(w, h) / 1080;
  const ojo = pose.pos;
  const focal = h / 2 / TAN_V;
  const dist = (v: V3) => lon(res(v, ojo));
  /** Radio aparente en píxeles de una esfera: f·tan(asin(R/d)) = f·R/√(d²−R²) (no R/d: a 4 radios difiere un 2 %). */
  const radioPx = (R: number, c: V3) => {
    const d = dist(c);
    return d <= R * 1.0001 ? Infinity : (R / Math.sqrt(d * d - R * R)) * focal;
  };
  /** Tamaño en pantalla de una órbita (radio / distancia): sirve también con la cámara dentro de ella. */
  const tamPx = (R: number, c: V3) => (R / Math.max(1, dist(c))) * focal;
  const ms = fechaEn(e, t).getTime();
  const epoca = Date.parse(e.fecha);
  const oclusores: [V3, number][] = kLuna > 0.01 ? [[[0, 0, 0], RADIO_TIERRA], [ef.luna, RADIO_LUNA]] : [[[0, 0, 0], RADIO_TIERRA]];
  const visible = (v: V3, salvo?: V3) => !oclusores.some(([c, R]) => c !== salvo && tapado(ojo, v, c, R));
  ULTIMO_ESPACIO.rotulos = [];
  ULTIMO_ESPACIO.ancho = w;
  ULTIMO_ESPACIO.alto = h;
  ULTIMO_ESPACIO.tierraPx = radioPx(RADIO_TIERRA, [0, 0, 0]);
  ULTIMO_ESPACIO.lunaPx = radioPx(RADIO_LUNA, ef.luna);
  ULTIMO_ESPACIO.distLuna = lon(ef.luna);
  ULTIMO_ESPACIO.orbitasPx = {};
  ULTIMO_ESPACIO.titulo = [];
  {
    const delante = uni(res(pose.objetivo, pose.pos));
    const pp = proyectar(cam, sum(pose.pos, esc(delante, 1000)), w, h);
    const pt = proyectar(cam, [0, 0, 0], w, h);
    ULTIMO_ESPACIO.camara = pp && pt ? {pos: pose.pos, objetivo: pose.objetivo, arriba: pose.arriba, focal, principal: pp, tierra: pt} : undefined;
  }

  // Trazas a dibujar: catálogo + objetos propios + órbitas de la Luna, la Tierra y Marte (contexto).
  const trazas: Traza[] = [];
  const progreso = (periodoVideo: number) => ((t - e.desde) / periodoVideo) % 1;
  for (const id of e.orbitas as IdOrbita[]) {
    const o = ORBITAS[id];
    const nombre = tx(o.nombre, idioma), rotulo = tx(o.rotulo, idioma);
    if (id === 'transferencia-luna') {
      const tr = transferenciaLuna(ef);
      trazas.push({id, puntos: tr.puntos, color: o.color, discontinua: true, nombre, rotulo, escala: lon(ef.luna), punto: tr.en(progreso(6)), centro: [0, 0, 0]});
    } else if (id === 'transferencia-marte') {
      const tr = transferenciaMarte(ef);
      trazas.push({id, puntos: tr.puntos, color: o.color, discontinua: true, nombre, rotulo, escala: SEMIEJE_MARTE_UA * UA, punto: tr.en(progreso(8)), centro: ef.sol});
    } else {
      const tr = trazaElementos(o.elementos, ef, ms, epoca);
      // Satélites de muestra: 4 en la LEO y 3 en la GEO, repartidos; la ISS es uno (su punto).
      trazas.push({id, puntos: tr.puntos, color: o.color, discontinua: false, nombre, rotulo, escala: lon(tr.puntos[0]), punto: tr.punto, centro: tr.centro,
        el: o.elementos, satelites: id === 'leo' ? 4 : id === 'geo' ? 3 : 1});
    }
  }
  for (const ob of (e.objetos ?? []) as ObjetoOrbital[]) {
    const tr = trazaElementos(ob.elementos, ef, ms, epoca);
    trazas.push({id: ob.id, puntos: ob.traza === false ? [] : tr.puntos, color: ob.color ?? '#F472B6', discontinua: false, nombre: tx(ob.nombre, idioma),
      rotulo: tx(ob.nombre, idioma), escala: lon(res(tr.puntos[0] ?? tr.punto, tr.centro)), punto: tr.punto, centro: tr.centro, el: ob.elementos, satelites: 1});
  }
  const dia = Math.floor(epoca / 86400e3);
  const contexto: {puntos: V3[]; escala: number; centro: V3}[] = kLuna > 0.01 ? [
    {puntos: orbitaLuna(dia), escala: lon(ef.luna), centro: [0, 0, 0]},
  ] : [];
  if (e.viaje.includes('marte') || e.orbitas.includes('transferencia-marte')) {
    contexto.push({puntos: orbitaHelio('tierra', dia, ef.sol), escala: UA, centro: ef.sol},
      {puntos: orbitaHelio('marte', dia, ef.sol), escala: SEMIEJE_MARTE_UA * UA, centro: ef.sol});
  }

  /** Opacidad de una órbita según su tamaño en pantalla: se apaga cuando es un punto o cuando llena el cuadro de sobra. */
  const pesoTamano = (escala: number, centro: V3) => {
    const rpx = tamPx(escala, centro);
    // Una órbita que no cabe en el cuadro no se dibuja (se vería como una línea cortada): entra al alejarse la cámara.
    const M = Math.max(w, h);
    return clamp01((rpx - 6 * u) / (30 * u)) * clamp01((M * 0.78 - rpx) / (M * 0.2));
  };

  /** Puntos de las líneas ya pintadas (en píxeles): los rótulos los esquivan. */
  const obstaculos: {x: number; y: number}[] = [];
  const anotar = (a: {x: number; y: number}, b: {x: number; y: number}) => {
    const n = Math.min(40, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (6 * u)));
    for (let k = 0; k <= n; k++) obstaculos.push({x: a.x + ((b.x - a.x) * k) / Math.max(1, n), y: a.y + ((b.y - a.y) * k) / Math.max(1, n)});
  };
  /** Órbita: el tramo a la vista entero; el que pasa por detrás de la Tierra o la Luna, atenuado (no desaparece de golpe). */
  const linea = (puntos: V3[], color: string, ancho: number, alfa: number, discontinua: boolean, obstaculo = true) => {
    if (alfa <= 0.01 || puntos.length < 2) return;
    const tramos: [{x: number; y: number}, {x: number; y: number}, boolean][] = [];
    let previo: {x: number; y: number; v: boolean} | null = null;
    for (const v of puntos) {
      const q = proyectar(cam, v, w, h);
      if (!q || Math.abs(q.x) > w * 4 || Math.abs(q.y) > h * 4) { previo = null; continue; }
      const vis = visible(v);
      if (previo) tramos.push([previo, q, vis && previo.v]);
      previo = {...q, v: vis};
    }
    for (const delante of [false, true]) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = delante ? ancho : ancho * 0.7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alfa * op * (delante ? 1 : 0.16);
      if (discontinua || !delante) ctx.setLineDash(delante ? [10 * u, 8 * u] : [3 * u, 6 * u]);
      ctx.beginPath();
      let ultimo: {x: number; y: number} | null = null;
      for (const [a, b, vis] of tramos) {
        if (vis !== delante) { ultimo = null; continue; }
        if (ultimo !== a) ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ultimo = b;
        if (delante && obstaculo) anotar(a, b);
      }
      ctx.stroke();
      ctx.restore();
    }
  };
  /** Satélite: punto con halo y una estela corta detrás (el último 4 % de su vuelta), si está a la vista. */
  const satelite = (pos: V3, estela: V3[], color: string, alfa: number, grande: boolean) => {
    if (!visible(pos)) return;
    const q = proyectar(cam, pos, w, h);
    if (!q) return;
    ctx.save();
    ctx.globalAlpha = op * alfa;
    ctx.lineCap = 'round';
    let antes: {x: number; y: number} | null = null;
    estela.forEach((v, k) => {
      const p2 = visible(v) ? proyectar(cam, v, w, h) : null;
      if (p2 && antes) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = op * alfa * (k / estela.length) * 0.85;
        ctx.lineWidth = (grande ? 4.5 : 3.2) * u * (0.4 + 0.6 * (k / estela.length));
        ctx.beginPath();
        ctx.moveTo(antes.x, antes.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      antes = p2;
    });
    ctx.globalAlpha = op * alfa;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = color;
    ctx.shadowBlur = (grande ? 16 : 10) * u;
    ctx.beginPath();
    ctx.arc(q.x, q.y, (grande ? 5.5 : 3.6) * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * u;
    ctx.stroke();
    ctx.restore();
    obstaculos.push(q);
  };

  for (const c of contexto) linea(c.puntos, '#94A3B8', 1.4 * u, 0.55 * kLuna * pesoTamano(c.escala, c.centro), false);
  const etiquetas: {texto: string; x: number; y: number; color: string; peso: number; grande?: boolean; izq?: boolean}[] = [];

  // Regiones orbitales: el anillo GEO (35 786 km) y los nombres de las cáscaras en su limbo, a la derecha de la Tierra.
  const kReg = kc('capasOrbitales'), kVA = kc('vanAllen');
  ULTIMO_ESPACIO.regiones = [];
  if (kReg > 0.01 || kVA > 0.01) {
    const derecha = uni(cruz(res(pose.objetivo, pose.pos), pose.arriba));
    const enLimbo = (r: number, sube = 0) => sum(esc(derecha, r), esc(uni(pose.arriba), sube * r));
    const reg: {texto: string; r: number; color: string; k: number; sube: number}[] = [];
    if (kReg > 0.01) {
      if (!e.orbitas.includes('geo')) linea(trazaOrbita({a: 42164, i: 0}, 192), '#C084FC', 1.8 * u, 0.7 * kReg * pesoTamano(42164, [0, 0, 0]), false, false);
      reg.push({texto: idioma === 'en' ? 'LEO · up to 2,000 km' : 'LEO · hasta 2000 km', r: RADIO_TIERRA + 2000, color: '#7DD3FC', k: kReg, sube: 0.18},
        {texto: idioma === 'en' ? 'MEO · navigation 19,100–23,222 km' : 'MEO · navegación 19 100–23 222 km', r: RADIO_TIERRA + 23222, color: '#A5B4FC', k: kReg, sube: 0.42},
        {texto: idioma === 'en' ? 'GEO · 35,786 km' : 'GEO · 35 786 km', r: 42164, color: '#C084FC', k: kReg, sube: 0.05});
    }
    if (kVA > 0.01) {
      reg.push({texto: idioma === 'en' ? 'Inner Van Allen belt' : 'Cinturón de Van Allen interior', r: RADIO_TIERRA * 1.8, color: '#FDBA74', k: kVA, sube: -0.45},
        {texto: idioma === 'en' ? 'Outer Van Allen belt' : 'Cinturón de Van Allen exterior', r: RADIO_TIERRA * 4.6, color: '#67E8F9', k: kVA, sube: -0.4});
    }
    for (const g of reg) {
      const a = g.k * pesoTamano(g.r, [0, 0, 0]);
      const q = proyectar(cam, enLimbo(g.r, g.sube), w, h);
      ULTIMO_ESPACIO.regiones.push(g.texto);
      if (q && a > 0.2 && kEtiq > 0.01) etiquetas.push({texto: g.texto, x: q.x + 12 * u, y: q.y, color: g.color, peso: a * kEtiq, izq: true});
    }
  }

  // Satélites reales: anillos de los grupos pequeños (muestreados en TEME, girados con la matriz del cuadro: no derivan)
  // y las estaciones con nombre, con su punto grande y su estela.
  ULTIMO_ESPACIO.satelites = {grupos: Object.fromEntries(sat.cuenta), destacados: []};
  for (const [g, k] of sat.pesos) {
    const d = grupoCargado(g);
    if (!d || !GRUPOS[g].anillos) continue;
    for (const st of d.sats) {
      if (g === 'estaciones' && !DESTACADOS[st.norad]) continue;
      const anillo = anilloTeme(st, sat.ms).map((v) => aplicar(sat.M, v));
      const grande = Boolean(DESTACADOS[st.norad]);
      linea(anillo, GRUPOS[g].color, (grande ? 2.2 : 1.1) * u, (grande ? 0.9 : 0.32) * k * pesoTamano(lon(anillo[0] ?? [1, 0, 0]), [0, 0, 0]), false, grande);
    }
  }
  for (const [g, k] of sat.pesos) {
    const d = grupoCargado(g);
    if (!d) continue;
    for (const st of d.sats) {
      const nombre = DESTACADOS[st.norad];
      if (!nombre) continue;
      const v = teme(st, sat.ms);
      if (!v) continue;
      const pos = aplicar(sat.M, v);
      const P = st.periodoMin * 60e3;
      const estela = Array.from({length: 12}, (_, j) => {
        const w0 = teme(st, sat.ms - (P * 0.05 * (12 - j)) / 12);
        return w0 ? aplicar(sat.M, w0) : pos;
      });
      satelite(pos, estela, GRUPOS[g].color, k, true);
      const q = proyectar(cam, pos, w, h);
      const vis = visible(pos);
      // Anillo del mismo satélite: distancia mínima del punto a su órbita (prueba de deriva).
      const anillo = anilloTeme(st, sat.ms).map((x) => aplicar(sat.M, x));
      let dmin = Infinity;
      for (let i = 1; i < anillo.length; i++) {
        const a = anillo[i - 1], b = anillo[i], ab = res(b, a);
        const s0 = clamp01(dot(res(pos, a), ab) / Math.max(1e-9, dot(ab, ab)));
        dmin = Math.min(dmin, lon(res(pos, sum(a, esc(ab, s0)))));
      }
      ULTIMO_ESPACIO.satelites.destacados.push({norad: st.norad, nombre: tx(nombre, idioma), eqj: pos, x: q?.x ?? null, y: q?.y ?? null, visible: vis, anilloKm: dmin});
      if (q && vis && kEtiq > 0.01 && sat.escalaSat > 0.3) etiquetas.push({texto: tx(nombre, idioma), x: q.x + 14 * u, y: q.y - 14 * u, color: GRUPOS[g].color, peso: k * kEtiq, izq: true});
    }
  }
  const pesos = new Map<string, number>();
  for (const tr of trazas) {
    const a = pesoTamano(tr.escala, tr.centro);
    pesos.set(tr.id, a);
    linea(tr.puntos, tr.color, 2.6 * u, 0.95 * a, tr.discontinua);
    if (a > 0.05 && tr.el) {
      // Satélites en su órbita, a la velocidad real multiplicada por `velocidad` (la de la leyenda).
      const P = periodo(tr.el) * 1000;
      const conv = (v: V3) => (tr.el!.centro === 'sol' ? sum(ef.sol, ef.eclAEqj(v)) : v);
      for (let k = 0; k < (tr.satelites ?? 1); k++) {
        const t0 = ms + (k * P) / (tr.satelites ?? 1);
        const estela = Array.from({length: 10}, (_, j) => conv(posicionOrbital(tr.el!, t0 - (P * 0.04 * (10 - j)) / 10, epoca)));
        satelite(conv(posicionOrbital(tr.el, t0, epoca)), estela, tr.color, a, tr.id === 'iss' || k === 0);
      }
    } else if (tr.punto && a > 0.05 && visible(tr.punto)) {
      const q = proyectar(cam, tr.punto, w, h);
      if (q) {
        ctx.save();
        ctx.globalAlpha = op * a;
        ctx.fillStyle = tr.color;
        ctx.shadowColor = tr.color;
        ctx.shadowBlur = 10 * u;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 5 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    // Comprobación de escala (scripts/prueba-espacio-base.mjs): radio máximo en píxeles de la órbita respecto al centro de
    // la Tierra en pantalla.
    const qc = proyectar(cam, [0, 0, 0], w, h);
    if (qc) {
      let rmax = 0;
      for (const v of tr.puntos) {
        const q = proyectar(cam, v, w, h);
        if (q) rmax = Math.max(rmax, Math.hypot(q.x - qc.x, q.y - qc.y));
      }
      ULTIMO_ESPACIO.orbitasPx[tr.id] = rmax;
    }
    // Rótulo: en una órbita grande, junto a su punto más bajo dentro del cuadro (se lee y no tapa el centro); en una
    // pequeña (menos de un 22 % del lado menor), a la derecha de su punto más a la derecha, fuera del dibujo.
    if (kEtiq > 0.01 && a > 0.3) {
      const pequena = tamPx(tr.escala, tr.centro) < Math.min(w, h) * 0.22;
      let mejor: {x: number; y: number} | null = null;
      for (const v of tr.puntos.length ? tr.puntos : tr.punto ? [tr.punto] : []) {
        if (!visible(v)) continue;
        const q = proyectar(cam, v, w, h);
        if (!q || q.x < w * 0.1 || q.x > w * 0.9 || q.y < h * 0.12 || q.y > h * 0.8) continue;
        if (!mejor || (pequena ? q.x > mejor.x : q.y > mejor.y)) mejor = q;
      }
      if (mejor) etiquetas.push(pequena ? {texto: tr.rotulo, x: mejor.x + 16 * u, y: mejor.y, color: tr.color, peso: a * kEtiq, izq: true}
        : {texto: tr.rotulo, x: mejor.x, y: mejor.y + 30 * u, color: tr.color, peso: a * kEtiq});
    }
  }
  ULTIMO_ESPACIO.pesos = Object.fromEntries(pesos);

  // Cuerpos: el Sol con su brillo; marcas para los que miden menos de unos píxeles (a escala real son invisibles).
  const cuerpos: {id: keyof typeof NOMBRES_CUERPO; c: V3; R: number}[] = [
    {id: 'tierra', c: [0, 0, 0], R: RADIO_TIERRA}, {id: 'luna', c: ef.luna, R: RADIO_LUNA},
    {id: 'marte', c: ef.marte, R: RADIO_MARTE}, {id: 'sol', c: ef.sol, R: RADIO_SOL},
  ];
  const qs = proyectar(cam, ef.sol, w, h);
  if (qs && visible(ef.sol)) {
    const rs = Math.max(radioPx(RADIO_SOL, ef.sol), 3 * u);
    const g = ctx.createRadialGradient(qs.x, qs.y, 0, qs.x, qs.y, rs * 6 + 60 * u);
    g.addColorStop(0, 'rgba(255,250,235,1)');
    g.addColorStop(0.12, 'rgba(255,236,190,0.75)');
    g.addColorStop(0.4, 'rgba(255,190,110,0.18)');
    g.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.save();
    ctx.globalAlpha = op;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(qs.x - rs * 6 - 60 * u, qs.y - rs * 6 - 60 * u, (rs * 6 + 60 * u) * 2, (rs * 6 + 60 * u) * 2);
    ctx.restore();
  }
  const mostrarCuerpo = (id: string) => id === 'tierra' || id === 'sol' || (id === 'luna' && kLuna > 0.01) || e.viaje.includes('marte') || e.orbitas.includes('transferencia-marte');
  let hayDiminutos = false;
  const discos: {x: number; y: number; r: number}[] = [];
  for (const b of cuerpos) {
    if (!mostrarCuerpo(b.id)) continue;
    const q = proyectar(cam, b.c, w, h);
    if (!q || q.x < -50 || q.x > w + 50 || q.y < -50 || q.y > h + 50) continue;
    const rpx = radioPx(b.R, b.c);
    if (b.id !== 'tierra' && !visible(b.c, b.id === 'luna' ? ef.luna : undefined)) continue;
    // A la escala de Marte la Luna cae encima de la Tierra: ni círculo ni rótulo (la Tierra ya lo dice).
    const qt = b.id === 'luna' ? proyectar(cam, [0, 0, 0], w, h) : null;
    if (qt && Math.hypot(qt.x - q.x, qt.y - q.y) < 40 * u) continue;
    if (Number.isFinite(rpx)) discos.push({x: q.x, y: q.y, r: Math.max(rpx * 1.03, 9 * u)});
    if (rpx < 4 * u && b.id !== 'sol') {
      hayDiminutos = true;
      ctx.save();
      ctx.globalAlpha = op * 0.9;
      ctx.strokeStyle = b.id === 'marte' ? '#FB923C' : '#E2E8F0';
      ctx.lineWidth = 1.6 * u;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 9 * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // La Tierra no se rotula mientras llena el cuadro (es el propio mapa) ni en el globo, donde la dice el título.
    if (kEtiq <= 0.01 || (b.id === 'tierra' && rpx > Math.min(w, h) * 0.3)) continue;
    const dy = Math.max(rpx, 9 * u) + 26 * u;
    etiquetas.push({texto: tx(NOMBRES_CUERPO[b.id], idioma), x: q.x, y: q.y + (q.y - dy < h * 0.1 ? dy : -dy), color: '#F8FAFC',
      peso: (b.id === 'luna' ? kLuna : 1) * kEtiq, grande: true});
  }

  // Título, leyenda y rótulos. Los rótulos esquivan el título, la leyenda, los discos de los cuerpos y las líneas ya
  // pintadas: prueban posiciones alrededor de la suya y se quedan con la primera libre (o con la que menos pisa).
  const tit = kLey > 0.01 ? titulo(ctx, w, h, u, e, op * kLey, idioma, pose, tramo, kc('reloj') > 0.5 ? fechaEn(e, t) : null) : null;
  const ley = kLey > 0.01 ? leyenda(ctx, w, h, u, e, ef, op * kLey, idioma, hayDiminutos, pesos, sat, kReg, kVA) : null;
  const cajas: {x0: number; y0: number; x1: number; y1: number}[] = [];
  if (tit) cajas.push(tit.caja);
  if (ley) cajas.push(ley.caja);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const et of etiquetas) {
    const tam = (et.grande ? 30 : 22) * u;
    ctx.font = `${et.grande ? 700 : 600} ${tam}px ${SANS}`;
    const ancho = ctx.measureText(et.texto).width;
    const holgura = 7 * u;
    const pisa = (x: number, y: number) => {
      const x0 = x - ancho / 2 - holgura, x1 = x + ancho / 2 + holgura, y0 = y - tam / 2 - holgura, y1 = y + tam / 2 + holgura;
      if (x0 < 20 * u || x1 > w - 20 * u || y0 < 12 * u || y1 > h - 12 * u) return 1e6;
      let n = 0;
      for (const c of cajas) if (x1 > c.x0 && x0 < c.x1 && y1 > c.y0 && y0 < c.y1) n += 1000;
      for (const d of discos) {
        const cx = Math.max(x0, Math.min(d.x, x1)), cy = Math.max(y0, Math.min(d.y, y1));
        if (Math.hypot(cx - d.x, cy - d.y) < d.r) n += 500;
      }
      for (const p of obstaculos) if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) n++;
      return n;
    };
    const x0 = et.izq ? et.x + ancho / 2 : et.x;
    let mejor = {x: x0, y: et.y, n: Infinity};
    busca: for (let k = 0; k <= 16; k++) {
      const dy = Math.ceil(k / 2) * tam * 0.75 * (k % 2 ? 1 : -1);
      for (const dx of [0, ancho * 0.35, -ancho * 0.35, ancho * 0.7, -ancho * 0.7]) {
        const x = Math.max(ancho / 2 + 24 * u, Math.min(w - ancho / 2 - 24 * u, x0 + dx));
        const n = pisa(x, et.y + dy);
        if (n < mejor.n) mejor = {x, y: et.y + dy, n};
        if (n === 0) break busca;
      }
    }
    const {x, y} = mejor;
    cajas.push({x0: x - ancho / 2 - 4 * u, y0: y - tam / 2 - 4 * u, x1: x + ancho / 2 + 4 * u, y1: y + tam / 2 + 4 * u});
    ctx.globalAlpha = op * et.peso;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6 * u;
    ctx.strokeStyle = 'rgba(2,6,14,0.9)';
    ctx.strokeText(et.texto, x, y);
    ctx.fillStyle = et.color;
    ctx.fillText(et.texto, x, y);
    ULTIMO_ESPACIO.rotulos.push({texto: et.texto, x, y, pisa: mejor.n});
  }
  ctx.restore();

  tit?.pintar();
  ley?.pintar();
};

const TITULOS: Record<ParadaEspacio, {es: string; en: string}> = {
  mapa: {es: 'La Tierra', en: 'The Earth'},
  globo: {es: 'La Tierra', en: 'The Earth'},
  orbitas: {es: 'Órbitas alrededor de la Tierra', en: 'Orbits around the Earth'},
  luna: {es: 'La Tierra y la Luna', en: 'The Earth and the Moon'},
  marte: {es: 'La Tierra y Marte', en: 'Earth and Mars'},
};

/**
 * Título con jerarquía: antetítulo en versalitas (escala y fecha), título de la parada y una línea con la altura de la
 * cámara y la escala del tiempo. Arriba a la izquierda en 16:9; centrado arriba en 9:16, donde llena el cielo vacío.
 * Entre dos paradas el título se funde de una a otra.
 */
const titulo = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: Elem, op: number, idioma: Idioma, pose: PoseCamara,
  tramo: {a: ParadaEspacio; b: ParadaEspacio; s: number}, reloj: Date | null) => {
  const vertical = h > w;
  const dSim = reloj ?? new Date(Date.parse(e.fecha));
  const fecha = dSim.toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
  const hora = reloj ? ` · ${String(reloj.getUTCHours()).padStart(2, '0')}:${String(reloj.getUTCMinutes()).padStart(2, '0')} UTC` : '';
  const ante = (idioma === 'en' ? `To real scale · ${fecha}${hora}` : `A escala real · ${fecha}${hora}`).toUpperCase();
  const alt = Math.max(0, lon(pose.pos) - RADIO_TIERRA);
  const altTxt = cifra(alt > 20000 ? Math.round(alt / 1000) * 1000 : Math.round(alt / 10) * 10, idioma);
  const vel = e.velocidad;
  const velTxt = vel === 1 ? (idioma === 'en' ? 'real time' : 'tiempo real')
    : `${idioma === 'en' ? 'time' : 'tiempo'} ×${cifra(vel, idioma)} (1 s = ${vel >= 3600 ? `${cifra(Math.round(vel / 360) / 10, idioma, vel % 3600 ? 1 : 0)} h` : vel >= 60 ? `${cifra(Math.round(vel / 6) / 10, idioma, vel % 60 ? 1 : 0)} min` : `${vel} s`})`;
  const sub = idioma === 'en' ? `Camera ${altTxt} km up · ${velTxt}` : `Cámara a ${altTxt} km · ${velTxt}`;
  const parada = tramo.s < 0.5 ? tramo.a : tramo.b;
  const fundido = tramo.a === tramo.b ? 1 : clamp01(Math.abs(tramo.s - 0.5) * 4);
  const grande = tx(TITULOS[parada], idioma);
  const tA = 15 * u, tT = (vertical ? 54 : 46) * u, tS = 19 * u;
  const x = vertical ? w / 2 : 56 * u;
  const y0 = vertical ? h * 0.07 : 52 * u;
  ctx.save();
  ctx.font = `700 ${tT}px ${SANS}`;
  const ancho = Math.max(ctx.measureText(grande).width, (ctx.font = `500 ${tS}px ${SANS}`, ctx.measureText(sub).width),
    (ctx.font = `600 ${tA}px ${SANS}`, ctx.measureText(ante).width + ante.length * 1.6 * u));
  ctx.restore();
  const alto = tA + 12 * u + tT + 12 * u + tS;
  const caja = vertical ? {x0: x - ancho / 2 - 12 * u, y0: y0 - 12 * u, x1: x + ancho / 2 + 12 * u, y1: y0 + alto + 12 * u}
    : {x0: x - 12 * u, y0: y0 - 12 * u, x1: x + ancho + 12 * u, y1: y0 + alto + 12 * u};
  ULTIMO_ESPACIO.titulo = [ante, grande, sub];
  const pintar = () => {
    ctx.save();
    ctx.textAlign = vertical ? 'center' : 'left';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 12 * u;
    let y = y0;
    ctx.globalAlpha = op;
    ctx.font = `600 ${tA}px ${SANS}`;
    (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = `${1.6 * u}px`;
    ctx.fillStyle = '#93C5FD';
    ctx.fillText(ante, x, y);
    (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = '0px';
    y += tA + 12 * u;
    ctx.globalAlpha = op * fundido;
    ctx.font = `700 ${tT}px ${SANS}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(grande, x, y);
    y += tT + 12 * u;
    ctx.globalAlpha = op;
    ctx.font = `500 ${tS}px ${SANS}`;
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(sub, x, y);
    ctx.restore();
  };
  return {caja, pintar};
};

/**
 * Leyenda editorial: una fila por órbita a la vista (muestra de línea + nombre), una raya fina y las notas en un cuerpo
 * menor. Abajo a la izquierda en 16:9; en 9:16, centrada encima de la franja de interfaz de las redes (≥ 380/1920).
 */
const leyenda = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: Elem, ef: Efemerides, op: number, idioma: Idioma,
  diminutos: boolean, pesos: Map<string, number>, sat: EstadoSat, kReg: number, kVA: number) => {
  const filas: {color?: string; discontinua?: boolean; texto: string; nota?: boolean; peso: number; puntos?: string[]}[] = [];
  for (const id of e.orbitas as IdOrbita[]) {
    const p = pesos.get(id) ?? 0;
    if (p > 0.05) filas.push({color: ORBITAS[id].color, discontinua: ORBITAS[id].tipica, texto: tx(ORBITAS[id].rotulo, idioma), peso: p});
  }
  for (const ob of (e.objetos ?? []) as ObjetoOrbital[]) filas.push({color: ob.color ?? '#F472B6', texto: tx(ob.nombre, idioma), peso: pesos.get(ob.id) ?? 1});
  // Leyenda viva de los satélites: una fila por clase con los grupos a la vista y cuántos hay de cada uno.
  const porClase = new Map<ClaseSat, IdGrupo[]>();
  for (const [g, k] of sat.pesos) if (k > 0.05 && (sat.cuenta.get(g) ?? 0) > 0) porClase.set(GRUPOS[g].clase, [...(porClase.get(GRUPOS[g].clase) ?? []), g]);
  for (const [clase, gs] of porClase) {
    // Estaciones: el grupo «stations» trae también módulos y naves atracadas; se nombran las estaciones, no se cuentan.
    if (clase === 'tripuladas') {
      const nombres = [...new Set((grupoCargado('estaciones')?.sats ?? []).filter((x) => DESTACADOS[x.norad] && x.norad !== 20580).map((x) => tx(DESTACADOS[x.norad], idioma)))];
      filas.push({texto: `${tx(CLASES[clase], idioma)} · ${nombres.join(' · ')}`, puntos: [GRUPOS.estaciones.color], peso: sat.pesos.get('estaciones') ?? 0});
      continue;
    }
    const lista = gs.map((g) => `${gs.length > 1 || tx(GRUPOS[g].nombre, idioma) !== tx(CLASES[clase], idioma) ? tx(GRUPOS[g].nombre, idioma).replace(/ \(.*\)$/, '') + ' ' : ''}${cifra(sat.cuenta.get(g) ?? 0, idioma)}`);
    filas.push({texto: `${tx(CLASES[clase], idioma)} · ${lista.join(' · ')}`, puntos: gs.map((g) => GRUPOS[g].color), peso: Math.max(...gs.map((g) => sat.pesos.get(g) ?? 0))});
  }
  if (kReg > 0.05) filas.push({texto: idioma === 'en' ? 'Orbital regions: LEO · MEO · GEO' : 'Regiones orbitales: LEO · MEO · GEO', puntos: ['#7DD3FC', '#A5B4FC', '#C084FC'], peso: kReg});
  if (kVA > 0.05) filas.push({texto: idioma === 'en' ? 'Van Allen radiation belts' : 'Cinturones de radiación de Van Allen', puntos: ['#FDBA74', '#67E8F9'], peso: kVA});
  const fecha = new Date(Date.parse(e.fecha)).toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
  const dLuna = cifra(Math.round(lon(ef.luna) / 100) * 100, idioma);
  const notas: string[] = [];
  if (porClase.size) {
    const fechas = [...sat.pesos.keys()].map((g) => grupoCargado(g)?.descargado).filter(Boolean).sort() as string[];
    const f = fechas.length ? new Date(fechas[fechas.length - 1]).toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'}) : '';
    notas.push(idioma === 'en' ? `Satellites: ${FUENTE_TLE} · TLE of ${f} · SGP4` : `Satélites: ${FUENTE_TLE} · TLE del ${f} · SGP4`);
  }
  if (filas.some((f) => f.color && !f.discontinua)) notas.push(idioma === 'en' ? 'Dots: satellites moving along their orbit' : 'Puntos: satélites moviéndose en su órbita');
  notas.push(idioma === 'en' ? `Earth–Moon distance on ${fecha}: ${dLuna} km` : `Distancia Tierra–Luna el ${fecha}: ${dLuna} km`);
  if (diminutos) notas.push(idioma === 'en' ? 'Circle: body smaller than a pixel' : 'Círculo: cuerpo menor que un píxel');
  if (filas.some((f) => f.discontinua)) {
    notas.push(idioma === 'en'
      ? `Dashed: typical Hohmann transfer (Moon ≈ ${cifra(DIAS_TRANSFERENCIA_LUNA, 'en', 1)} d, Mars ≈ ${cifra(DIAS_TRANSFERENCIA_MARTE, 'en')} d)`
      : `Discontinua: transferencia de Hohmann típica (Luna ≈ ${cifra(DIAS_TRANSFERENCIA_LUNA, 'es', 1)} d, Marte ≈ ${cifra(DIAS_TRANSFERENCIA_MARTE, 'es')} d)`);
  }
  const todas = [...filas.map((f) => ({...f, nota: false})), ...notas.map((texto) => ({texto, nota: true, peso: 1} as const))];
  ULTIMO_ESPACIO.leyenda = [...(ULTIMO_ESPACIO.titulo ?? []), ...todas.map((f) => f.texto)];
  const vertical = h > w;
  const tam = 20 * u, tamNota = 16 * u, sep = 10 * u, sepNota = 7 * u, pad = 20 * u, muestra = 30 * u, raya = 16 * u;
  ctx.save();
  let ancho = 0;
  for (const f of todas) {
    ctx.font = `${f.nota ? 400 : 600} ${f.nota ? tamNota : tam}px ${SANS}`;
    ancho = Math.max(ancho, ctx.measureText(f.texto).width + (f.nota ? 0 : muestra + 12 * u));
  }
  ctx.restore();
  const altoFilas = filas.reduce((s, _) => s + tam + sep, 0);
  const altoNotas = notas.length * (tamNota + sepNota) - sepNota;
  const alto = altoFilas + (filas.length ? raya : 0) + altoNotas;
  const W = ancho + pad * 2, Hc = alto + pad * 2;
  const x0 = vertical ? (w - W) / 2 : 56 * u;
  const y0 = vertical ? h - (380 / 1920) * h - Hc : h - 56 * u - Hc;
  const caja = {x0: x0 - 6 * u, y0: y0 - 6 * u, x1: x0 + W + 6 * u, y1: y0 + Hc + 6 * u};
  const pintar = () => {
    ctx.save();
    ctx.globalAlpha = op;
    ctx.fillStyle = 'rgba(5,9,18,0.66)';
    ctx.beginPath();
    ctx.roundRect(x0, y0, W, Hc, 14 * u);
    ctx.fill();
    let y = y0 + pad;
    ctx.textBaseline = 'middle';
    for (const f of filas) {
      ctx.globalAlpha = op * Math.max(0.35, Math.min(1, f.peso * 1.5));
      if (f.puntos) {
        const paso = Math.min(9 * u, muestra / f.puntos.length);
        f.puntos.forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(x0 + pad + 5 * u + i * paso * (f.puntos!.length > 1 ? (muestra - 10 * u) / (paso * (f.puntos!.length - 1)) : 0), y + tam / 2, 4.5 * u, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.font = `600 ${tam}px ${SANS}`;
        ctx.fillStyle = '#F1F5F9';
        ctx.fillText(f.texto, x0 + pad + muestra + 12 * u, y + tam / 2);
        y += tam + sep;
        continue;
      }
      ctx.strokeStyle = f.color!;
      ctx.lineWidth = 3.5 * u;
      ctx.lineCap = 'round';
      ctx.setLineDash(f.discontinua ? [7 * u, 5 * u] : []);
      ctx.beginPath();
      ctx.moveTo(x0 + pad, y + tam / 2);
      ctx.lineTo(x0 + pad + muestra, y + tam / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `600 ${tam}px ${SANS}`;
      ctx.fillStyle = '#F1F5F9';
      ctx.fillText(f.texto, x0 + pad + muestra + 12 * u, y + tam / 2);
      y += tam + sep;
    }
    ctx.globalAlpha = op;
    if (filas.length) {
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = Math.max(1, u);
      ctx.beginPath();
      ctx.moveTo(x0 + pad, y + raya / 2 - sep / 2);
      ctx.lineTo(x0 + W - pad, y + raya / 2 - sep / 2);
      ctx.stroke();
      y += raya - sep / 2;
    }
    ctx.font = `400 ${tamNota}px ${SANS}`;
    ctx.fillStyle = 'rgba(203,213,225,0.95)';
    for (const n of notas) {
      ctx.fillText(n, x0 + pad, y + tamNota / 2);
      y += tamNota + sepNota;
    }
    ctx.restore();
  };
  return {caja, pintar};
};
