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
  ORBITAS, type IdOrbita, type ParadaEspacio, posicionOrbital, RADIO_LUNA, RADIO_MARTE, RADIO_SOL, RADIO_TIERRA, RADIO_TIERRA_ECUATORIAL,
  SEMIEJE_MARTE_UA, trazaOrbita, tx, UA, type ElementosOrbitales,
} from './datos';
import {efemerides, puntoSuperficie, tierraHelio, type Efemerides, type V3} from './efemerides';
import type {CamposEspacio, ObjetoOrbital} from './tipos';
import {normalizarEspacio} from './normalizar';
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

const RUTAS = {tierra: '/espacio/tierra-blue-marble-2048.jpg', luna: '/espacio/luna-lroc-2048.jpg', marte: '/espacio/marte-nasa-1440.jpg'};
let texturas: Record<keyof typeof RUTAS, THREE.Texture> | null = null;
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
  const tex = (url: string) => cargador.loadAsync(url).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
  carga = Promise.all([tex(RUTAS.tierra), tex(RUTAS.luna), tex(RUTAS.marte),
    fetch('/espacio/estrellas-bsc5.json').then((r) => r.json() as Promise<{datos: number[]}>)])
    .then(([tierra, luna, marte, cat]) => {
      texturas = {tierra, luna, marte};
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
  uniform sampler2D mapa; uniform vec3 solDir; uniform float atmosfera; uniform float brillo;
  varying vec3 vLocal; varying vec3 vNormal; varying vec3 vVista;
  #include <common>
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
    vec3 col;
    if (atmosfera > 0.5) {
      // Tierra: terminador suave (crepúsculo civil ~6°), tinte cálido en la franja y lado nocturno casi negro.
      float dia = smoothstep(-0.1, 0.12, ndl);
      float luz = mix(0.012, 1.0, dia) * (0.35 + 0.65 * clamp(ndl * 1.4 + 0.25, 0.0, 1.0));
      col = base * luz * brillo;
      float franja = exp(-pow((ndl + 0.05) / 0.05, 2.0));
      col += vec3(0.55, 0.22, 0.05) * franja * 0.35;
      float fres = pow(1.0 - max(dot(n, normalize(vVista)), 0.0), 3.0);
      col += vec3(0.30, 0.55, 1.0) * fres * 0.65 * dia;
    } else {
      float luz = smoothstep(-0.02, 0.06, ndl) * clamp(ndl, 0.0, 1.0);
      col = base * (0.006 + 1.15 * luz) * brillo;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

const VERT_ATM = /* glsl */ `
  varying vec3 vNormal; varying vec3 vVista;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mundo = modelMatrix * vec4(position, 1.0);
    vVista = normalize(cameraPosition - mundo.xyz);
    gl_Position = projectionMatrix * viewMatrix * mundo;
    #include <logdepthbuf_vertex>
  }`;
const FRAG_ATM = /* glsl */ `
  uniform vec3 solDir;
  varying vec3 vNormal; varying vec3 vVista;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vNormal);
    float borde = 1.0 - abs(dot(n, normalize(vVista)));
    float i = pow(borde, 5.0);
    float luz = smoothstep(-0.25, 0.35, dot(n, solDir));
    vec3 col = mix(vec3(1.0, 0.45, 0.2), vec3(0.35, 0.62, 1.0), smoothstep(-0.28, -0.02, dot(n, solDir)));
    gl_FragColor = vec4(col * i * luz * mix(1.0, 1.6, smoothstep(-0.28, -0.02, dot(n, solDir))), 1.0);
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
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(vColor * a * a, 1.0);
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
  matEstrellas: THREE.ShaderMaterial;
};
let escena: Escena | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let lienzo: HTMLCanvasElement | null = null;

const matCuerpo = (mapa: THREE.Texture | undefined, atmosfera: boolean, brillo = 1) => new THREE.ShaderMaterial({
  vertexShader: VERT_CUERPO, fragmentShader: FRAG_CUERPO,
  uniforms: {mapa: {value: mapa ?? null}, solDir: {value: new THREE.Vector3(1, 0, 0)}, atmosfera: {value: atmosfera ? 1 : 0}, brillo: {value: brillo}},
});

const crearEscena = (): Escena => {
  const e = new THREE.Scene();
  const geo = new THREE.SphereGeometry(1, 192, 96);
  const matTierra = matCuerpo(texturas?.tierra, true, 1.05);
  const matLuna = matCuerpo(texturas?.luna, false, 1.0);
  const matMarte = matCuerpo(texturas?.marte, false, 1.0);
  const tierra = new THREE.Mesh(geo, matTierra);
  tierra.scale.setScalar(RADIO_TIERRA);
  const matAtm = new THREE.ShaderMaterial({vertexShader: VERT_ATM, fragmentShader: FRAG_ATM, uniforms: {solDir: {value: new THREE.Vector3(1, 0, 0)}},
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false});
  const atm = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), matAtm);
  // Halo: la mesosfera llega a ~85 km y la línea de Kármán a 100 km; el brillo visible desde órbita, ~2,5 % del radio.
  atm.scale.setScalar(RADIO_TIERRA * 1.025);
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
    const k = Math.min(1.4, 0.18 + 0.75 * Math.sqrt(flujo));
    col.set([r * k, g * k, b * k], i * 3);
    tam[i] = Math.max(1.6, Math.min(7, 2.2 + 2.4 * Math.sqrt(flujo)));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('tam', new THREE.BufferAttribute(tam, 1));
  const matEstrellas = new THREE.ShaderMaterial({vertexShader: VERT_ESTRELLAS, fragmentShader: FRAG_ESTRELLAS, uniforms: {escala: {value: 1}},
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true});
  cielo.add(new THREE.Points(g, matEstrellas));
  return {escena: e, cielo, camara, camCielo, tierra, atm, luna, marte, sol, matTierra, matLuna, matMarte, matAtm, matEstrellas};
};

const asegurarRenderer = (w: number, h: number) => {
  if (!renderer) {
    lienzo = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, alpha: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true});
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

type Traza = {id: string; puntos: V3[]; color: string; discontinua: boolean; nombre: string; rotulo: string; escala: number; punto: V3 | null; centro: V3};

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
export const ULTIMO_ESPACIO: {rotulos: {texto: string; x: number; y: number}[]; leyenda: string[]; tierraPx: number; lunaPx: number; distLuna: number;
  ancho: number; alto: number} = {rotulos: [], leyenda: [], tierraPx: 0, lunaPx: 0, distLuna: 0, ancho: 0, alto: 0};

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
 * Pinta la escena espacial sobre el lienzo 2D del overlay. Devuelve la opacidad con que tapa el mapa (0 si no hay
 * elemento espacio activo).
 */
export const pintarEspacio = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number): number => {
  const e = espacioEn(p, t);
  if (!e) return 0;
  const op = opacidadEn(e, t, e.hasta ?? p.duracion);
  if (op <= 0) return 0;
  if (!texturas) void precargarEspacio();
  const idioma: Idioma = p.opciones?.idioma === 'en' ? 'en' : 'es';
  const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  const r = asegurarRenderer(W, H);
  if (!escena) escena = crearEscena();
  const s = escena;
  const {pose, ef} = camaraEspacial(p, e, t, W / H);

  // Cuerpos en su sitio y con su orientación de la fecha.
  orientar(s.tierra, ef.tierra, [0, 0, 0], RADIO_TIERRA);
  s.atm.position.set(0, 0, 0);
  // Las pruebas miden el disco de la Tierra sin el halo (scripts/prueba-espacio-base.mjs).
  s.atm.visible = !(globalThis as {eeEspacioSinHalo?: boolean}).eeEspacioSinHalo;
  orientar(s.luna, ef.orientLuna, ef.luna, RADIO_LUNA);
  orientar(s.marte, ef.orientMarte, ef.marte, RADIO_MARTE);
  s.sol.position.set(...ef.sol);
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
  s.matEstrellas.uniforms.escala.value *= 0.4 + 0.6 * visEstrellas;
  r.setClearColor(0x000000, 1);
  r.clear();
  if (visEstrellas > 0.01) r.render(s.cielo, s.camCielo);
  r.clearDepth();
  r.render(s.escena, cam);

  ctx.save();
  ctx.globalAlpha = op;
  ctx.drawImage(lienzo!, 0, 0, w, h);
  ctx.restore();

  pintarCapas2D(ctx, w, h, e, ef, t, op, idioma, pose);
  return op;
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
  pose: PoseCamara) => {
  const cam = escena!.camara;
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
  const oclusores: [V3, number][] = [[[0, 0, 0], RADIO_TIERRA], [ef.luna, RADIO_LUNA]];
  const visible = (v: V3, salvo?: V3) => !oclusores.some(([c, R]) => c !== salvo && tapado(ojo, v, c, R));
  ULTIMO_ESPACIO.rotulos = [];
  ULTIMO_ESPACIO.ancho = w;
  ULTIMO_ESPACIO.alto = h;
  ULTIMO_ESPACIO.tierraPx = radioPx(RADIO_TIERRA, [0, 0, 0]);
  ULTIMO_ESPACIO.lunaPx = radioPx(RADIO_LUNA, ef.luna);
  ULTIMO_ESPACIO.distLuna = lon(ef.luna);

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
      trazas.push({id, puntos: tr.puntos, color: o.color, discontinua: false, nombre, rotulo, escala: lon(tr.puntos[0]), punto: tr.punto, centro: tr.centro});
    }
  }
  for (const ob of (e.objetos ?? []) as ObjetoOrbital[]) {
    const tr = trazaElementos(ob.elementos, ef, ms, epoca);
    trazas.push({id: ob.id, puntos: ob.traza === false ? [] : tr.puntos, color: ob.color ?? '#F472B6', discontinua: false, nombre: tx(ob.nombre, idioma),
      rotulo: tx(ob.nombre, idioma), escala: lon(res(tr.puntos[0] ?? tr.punto, tr.centro)), punto: tr.punto, centro: tr.centro});
  }
  const dia = Math.floor(epoca / 86400e3);
  const contexto: {puntos: V3[]; escala: number; centro: V3}[] = [
    {puntos: orbitaLuna(dia), escala: lon(ef.luna), centro: [0, 0, 0]},
  ];
  if (e.viaje.includes('marte') || e.orbitas.includes('transferencia-marte')) {
    contexto.push({puntos: orbitaHelio('tierra', dia, ef.sol), escala: UA, centro: ef.sol},
      {puntos: orbitaHelio('marte', dia, ef.sol), escala: SEMIEJE_MARTE_UA * UA, centro: ef.sol});
  }

  /** Opacidad de una órbita según su tamaño en pantalla: se apaga cuando es un punto o cuando llena el cuadro de sobra. */
  const pesoTamano = (escala: number, centro: V3) => {
    const rpx = tamPx(escala, centro);
    return clamp01((rpx - 6 * u) / (30 * u)) * clamp01((Math.max(w, h) * 6 - rpx) / (Math.max(w, h) * 3));
  };

  const linea = (puntos: V3[], color: string, ancho: number, alfa: number, discontinua: boolean) => {
    if (alfa <= 0.01 || puntos.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = alfa * op;
    if (discontinua) ctx.setLineDash([10 * u, 8 * u]);
    ctx.beginPath();
    let abierto = false;
    for (const v of puntos) {
      const q = visible(v) ? proyectar(cam, v, w, h) : null;
      if (!q || Math.abs(q.x) > w * 4 || Math.abs(q.y) > h * 4) { abierto = false; continue; }
      if (!abierto) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
      abierto = true;
    }
    ctx.stroke();
    ctx.restore();
  };

  for (const c of contexto) linea(c.puntos, '#94A3B8', 1.4 * u, 0.55 * pesoTamano(c.escala, c.centro), false);
  const etiquetas: {texto: string; x: number; y: number; color: string; peso: number; grande?: boolean; izq?: boolean}[] = [];
  for (const tr of trazas) {
    const a = pesoTamano(tr.escala, tr.centro);
    linea(tr.puntos, tr.color, 2.6 * u, 0.95 * a, tr.discontinua);
    if (tr.punto && a > 0.05 && visible(tr.punto)) {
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
    // Rótulo: en una órbita grande, junto a su punto más bajo dentro del cuadro (se lee y no tapa el centro); en una
    // pequeña (menos de un 22 % del lado menor), a la derecha de su punto más a la derecha, fuera del dibujo.
    if (e.rotulos && a > 0.3) {
      const pequena = tamPx(tr.escala, tr.centro) < Math.min(w, h) * 0.22;
      let mejor: {x: number; y: number} | null = null;
      for (const v of tr.puntos.length ? tr.puntos : tr.punto ? [tr.punto] : []) {
        if (!visible(v)) continue;
        const q = proyectar(cam, v, w, h);
        if (!q || q.x < w * 0.1 || q.x > w * 0.9 || q.y < h * 0.12 || q.y > h * 0.8) continue;
        if (!mejor || (pequena ? q.x > mejor.x : q.y > mejor.y)) mejor = q;
      }
      if (mejor) etiquetas.push(pequena ? {texto: tr.rotulo, x: mejor.x + 14 * u, y: mejor.y, color: tr.color, peso: a, izq: true}
        : {texto: tr.rotulo, x: mejor.x, y: mejor.y + 30 * u, color: tr.color, peso: a});
    }
  }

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
  const mostrarCuerpo = (id: string) => id === 'tierra' || id === 'sol' || (id === 'luna') || e.viaje.includes('marte') || e.orbitas.includes('transferencia-marte');
  let hayDiminutos = false;
  for (const b of cuerpos) {
    if (!mostrarCuerpo(b.id)) continue;
    const q = proyectar(cam, b.c, w, h);
    if (!q || q.x < -50 || q.x > w + 50 || q.y < -50 || q.y > h + 50) continue;
    const rpx = radioPx(b.R, b.c);
    if (b.id !== 'tierra' && !visible(b.c, b.id === 'luna' ? ef.luna : undefined)) continue;
    // A la escala de Marte la Luna cae encima de la Tierra: ni círculo ni rótulo (la Tierra ya lo dice).
    const qt = b.id === 'luna' ? proyectar(cam, [0, 0, 0], w, h) : null;
    if (qt && Math.hypot(qt.x - q.x, qt.y - q.y) < 40 * u) continue;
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
    // La Tierra no se rotula mientras llena el cuadro (es el propio mapa).
    if (!e.rotulos || (b.id === 'tierra' && rpx > Math.min(w, h) * 0.6)) continue;
    const dy = Math.max(rpx, 9 * u) + 26 * u;
    etiquetas.push({texto: tx(NOMBRES_CUERPO[b.id], idioma), x: q.x, y: q.y + (q.y - dy < h * 0.1 ? dy : -dy), color: '#F8FAFC', peso: 1, grande: true});
  }

  // Rótulos: sin pisarse (el que cae encima de otro se baja un renglón) y dentro del cuadro.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ley = e.leyenda ? leyenda(ctx, w, h, u, e, ef, op, idioma, hayDiminutos, pose) : null;
  const cajas: {x0: number; y0: number; x1: number; y1: number}[] = ley ? [ley.caja] : [];
  for (const et of etiquetas) {
    const tam = (et.grande ? 30 : 22) * u;
    ctx.font = `${et.grande ? 700 : 600} ${tam}px ${SANS}`;
    const ancho = ctx.measureText(et.texto).width;
    const x = Math.max(ancho / 2 + 24 * u, Math.min(w - ancho / 2 - 24 * u, et.izq ? et.x + ancho / 2 : et.x));
    const choca = (y: number) => cajas.some((c) => x + ancho / 2 > c.x0 && x - ancho / 2 < c.x1 && y + tam / 2 > c.y0 && y - tam / 2 < c.y1)
      || y - tam / 2 < 12 * u || y + tam / 2 > h - 12 * u;
    let y = et.y;
    for (let k = 1; k <= 24 && choca(y); k++) y = et.y + Math.ceil(k / 2) * tam * 1.3 * (k % 2 ? 1 : -1);
    cajas.push({x0: x - ancho / 2, y0: y - tam / 2, x1: x + ancho / 2, y1: y + tam / 2});
    ctx.globalAlpha = op * et.peso;
    ctx.lineWidth = 5 * u;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(et.texto, x, y);
    ctx.fillStyle = et.color;
    ctx.fillText(et.texto, x, y);
    ULTIMO_ESPACIO.rotulos.push({texto: et.texto, x, y});
  }
  ctx.restore();

  ley?.pintar();
};

/** Leyenda: mide su caja (los rótulos la esquivan) y devuelve cómo pintarla. */
const leyenda = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: Elem, ef: Efemerides, op: number, idioma: Idioma,
  diminutos: boolean, pose: PoseCamara) => {
  const filas: {color?: string; discontinua?: boolean; texto: string; nota?: boolean}[] = [];
  for (const id of e.orbitas as IdOrbita[]) filas.push({color: ORBITAS[id].color, discontinua: ORBITAS[id].tipica, texto: tx(ORBITAS[id].rotulo, idioma)});
  for (const ob of (e.objetos ?? []) as ObjetoOrbital[]) filas.push({color: ob.color ?? '#F472B6', texto: tx(ob.nombre, idioma)});
  const fecha = new Date(Date.parse(e.fecha)).toLocaleDateString(idioma === 'en' ? 'en-GB' : 'es-ES', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
  const dLuna = cifra(Math.round(lon(ef.luna) / 100) * 100, idioma);
  const alt = Math.max(0, lon(pose.pos) - RADIO_TIERRA);
  filas.push(
    {texto: idioma === 'en' ? `Camera altitude: ${cifra(Math.round(alt), idioma)} km` : `Altura de la cámara: ${cifra(Math.round(alt), idioma)} km`, nota: true},
    {texto: idioma === 'en' ? `Earth–Moon distance on ${fecha}: ${dLuna} km` : `Distancia Tierra–Luna el ${fecha}: ${dLuna} km`, nota: true},
    {texto: idioma === 'en' ? 'Sizes and distances to real scale' : 'Tamaños y distancias a escala real', nota: true},
  );
  if (diminutos) filas.push({texto: idioma === 'en' ? 'Circle: body smaller than a pixel' : 'Círculo: cuerpo menor que un píxel', nota: true});
  if (e.orbitas.some((id) => ORBITAS[id].tipica)) {
    filas.push({texto: idioma === 'en'
      ? `Dashed: typical Hohmann transfer (Moon ≈ ${cifra(DIAS_TRANSFERENCIA_LUNA, 'en', 1)} d, Mars ≈ ${cifra(DIAS_TRANSFERENCIA_MARTE, 'en')} d)`
      : `Discontinua: transferencia de Hohmann típica (Luna ≈ ${cifra(DIAS_TRANSFERENCIA_LUNA, 'es', 1)} d, Marte ≈ ${cifra(DIAS_TRANSFERENCIA_MARTE, 'es')} d)`, nota: true});
  }
  ULTIMO_ESPACIO.leyenda = filas.map((f) => f.texto);
  // Caja segura: abajo a la izquierda en 16:9; en 9:16, encima de la franja de interfaz de las redes (≥ 380/1920 abajo).
  const vertical = h > w;
  const tam = 19 * u, tamNota = 15.5 * u, sep = 8 * u, pad = 14 * u;
  ctx.save();
  ctx.font = `600 ${tam}px ${SANS}`;
  let ancho = 0;
  for (const f of filas) {
    ctx.font = `${f.nota ? 400 : 600} ${f.nota ? tamNota : tam}px ${SANS}`;
    ancho = Math.max(ancho, ctx.measureText(f.texto).width + (f.nota ? 0 : 34 * u));
  }
  const alto = filas.reduce((s, f) => s + (f.nota ? tamNota : tam) + sep, 0) - sep;
  const x0 = vertical ? (w - ancho) / 2 - pad : 40 * u;
  const y0 = vertical ? h - (380 / 1920) * h - alto - pad * 2 : h - 56 * u - alto - pad * 2;
  ctx.restore();
  const caja = {x0: x0 - 6 * u, y0: y0 - 6 * u, x1: x0 + ancho + pad * 2 + 6 * u, y1: y0 + alto + pad * 2 + 6 * u};
  const pintar = () => {
    ctx.save();
    ctx.globalAlpha = op;
    ctx.fillStyle = 'rgba(6,10,20,0.72)';
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0, y0, ancho + pad * 2, alto + pad * 2, 10 * u);
    ctx.fill();
    ctx.stroke();
    let y = y0 + pad;
    ctx.textBaseline = 'top';
    for (const f of filas) {
      const t = f.nota ? tamNota : tam;
      ctx.font = `${f.nota ? 400 : 600} ${t}px ${SANS}`;
      let x = x0 + pad;
      if (!f.nota && f.color) {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3 * u;
        ctx.setLineDash(f.discontinua ? [6 * u, 4 * u] : []);
        ctx.beginPath();
        ctx.moveTo(x, y + t / 2);
        ctx.lineTo(x + 24 * u, y + t / 2);
        ctx.stroke();
        ctx.setLineDash([]);
        x += 34 * u;
      }
      ctx.fillStyle = f.nota ? 'rgba(203,213,225,0.92)' : '#F1F5F9';
      ctx.fillText(f.texto, x, y);
      y += t + sep;
    }
    ctx.restore();
  };
  return {caja, pintar};
};
