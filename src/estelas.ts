// Estelas y sombras de las unidades 3D.
// - Estela: espuma en V detrás de los buques (brazos de Kelvin desde la proa, bigote blanco de proa y estela turbulenta
//   de popa), pintada por un sombreador en el marco del buque. Es función del tiempo t del proyecto, no del reloj:
//   el mismo fotograma sale igual en la vista previa y en el render.
// - Sombra: la silueta del modelo proyectada sobre el agua o el suelo según un sol fijo en el mundo (el mismo de las
//   fichas hexagonales), dibujada una vez en un lienzo por modelo y rumbo, nítida y sutil.
import * as THREE from 'three';

/**
 * Sol fijo en el mundo, coherente con las fichas: azimut 135° (sureste), de modo que las sombras caen hacia el noroeste,
 * desplazadas 0,55 veces la altura de lo que las proyecta (x = este, y = norte).
 */
export const SOL_AZIMUT = 135;
export const SOMBRA_POR_ALTURA = 0.55;
const azSombra = ((SOL_AZIMUT + 180) * Math.PI) / 180;
/** Desplazamiento de la sombra en el suelo por cada unidad de altura (x este, y norte). */
export const DIR_SOMBRA = new THREE.Vector2(Math.sin(azSombra), Math.cos(azSombra)).multiplyScalar(SOMBRA_POR_ALTURA);
/** Posición de la luz direccional que ilumina los modelos (la misma dirección que proyecta las sombras). */
export const POS_SOL = new THREE.Vector3(-DIR_SOMBRA.x, -DIR_SOMBRA.y, 1);

// ── Estela ──────────────────────────────────────────────────────────────────────────

const VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uT;
uniform float uVel;
uniform float uOp;
uniform float uManga;
uniform float uProa;
uniform float uPopa;
varying vec2 vP;

float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1.0, 0.0)), u.x), mix(azar(i + vec2(0.0, 1.0)), azar(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Campana de Gauss: pow() con base negativa no está definida en GLSL (NaN en algunos controladores).
float campana(float d) { return exp(-d * d); }
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * ruido(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}

void main() {
  float x = abs(vP.x);
  // La espuma se queda en el agua: en el marco del buque corre hacia popa con la velocidad.
  float corre = uT * (0.06 + 0.3 * uVel);
  float y = vP.y + corre;
  float v = clamp(uVel, 0.0, 1.0);
  float alfa = 0.0;
  // Agua removida: banda gris azulada lisa bajo la espuma de popa. Sobre el mar claro del atlas, la espuma blanca sola
  // casi no se veía; con este fondo algo más oscuro la estela se lee sin engordarla.
  float oscura = 0.0;

  // Brazos de Kelvin: nacen en la proa y se abren ~19° (tan = 0,34), cada vez más anchos y tenues.
  float db = uProa - vP.y;
  if (db > 0.0) {
    float largo = 0.18 + 0.95 * v;
    float xc = uManga * 0.7 + db * 0.34;
    float ancho = 0.006 + db * 0.022;
    float g = campana((x - xc) / ancho);
    // Espuma rota a lo largo del brazo: crestas cortas que se desprenden.
    float n = fbm(vec2(x * 70.0, y * 26.0));
    float k = (1.0 - smoothstep(0.0, largo, db)) * smoothstep(0.0, 0.05, db);
    alfa = max(alfa, g * k * (0.2 + 0.8 * smoothstep(0.35, 0.75, n)) * (0.25 + 0.75 * v));
    // Bigote de proa: ola blanca pegada al casco los primeros metros, más gruesa cuanto más rápido.
    float xb = uManga * (0.55 + 1.2 * min(db, 0.12) / 0.12 * 0.5) + db * 0.12;
    float bigote = campana((x - xb) / (0.006 + 0.012 * v)) * exp(-db * (14.0 - 6.0 * v));
    float nb = fbm(vec2(x * 90.0, y * 40.0 + 3.0));
    alfa = max(alfa, bigote * (0.55 + 0.45 * nb) * (0.35 + 0.65 * v));
  }

  // Estela turbulenta de popa: blanca y apretada junto a la popa (agua batida por las hélices), luego se ensancha,
  // se aclara y se deshace en jirones.
  float ds = uPopa - vP.y;
  if (ds > -0.02) {
    float largo = 0.15 + 1.5 * v;
    float an = uManga * (0.8 + ds * 0.85);
    float nucleo = campana(x / an);
    float n = fbm(vec2(vP.x * 34.0 / (1.0 + 1.2 * ds) + 3.7, y * 8.0));
    float n2 = fbm(vec2(vP.x * 110.0 + 1.3, y * 30.0 + 5.0));
    float junto = exp(-ds / (0.05 + 0.25 * v));
    float k = smoothstep(-0.02, 0.01, ds) * (1.0 - smoothstep(0.0, largo, ds));
    float blanco = 1.7 * nucleo * k * (0.45 + 0.55 * junto) * smoothstep(0.36, 0.58, n) * (0.65 + 0.35 * n2);
    alfa = max(alfa, blanco * (0.6 + 0.4 * v));
    float kO = smoothstep(-0.02, 0.03, ds) * (1.0 - smoothstep(0.0, largo * 1.15, ds));
    // 0,22 y no 0,42: más oscura, la banda parecía humo sucio sobre la ruta.
    oscura = 0.22 * campana(x / (an * 1.3)) * kO * (0.45 + 0.55 * v);
  }
  // Parado, sin estela: con uVel = 0 quedaba espuma blanca al 60 % en popa, como si navegara.
  float marcha = smoothstep(0.02, 0.15, uVel);
  alfa *= marcha;
  oscura *= marcha;

  // Espuma blanca encima del agua removida (composición «sobre»).
  float a = clamp(alfa, 0.0, 1.0) * 0.9;
  float ao = clamp(oscura, 0.0, 1.0) * (1.0 - a);
  float total = a + ao;
  vec3 col = total > 0.0 ? (vec3(1.0) * a + vec3(0.25, 0.37, 0.43) * ao) / total : vec3(1.0);
  gl_FragColor = vec4(col, total * uOp);
}`;

/** Plano de estela en el marco del modelo (largo 1, proa hacia +y). */
export const crearEstela = (datos: {manga?: number; proa?: number; popa?: number}) => {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    uniforms: {uT: {value: 0}, uVel: {value: 0}, uOp: {value: 1}, uManga: {value: datos.manga ?? 0.06},
      uProa: {value: (datos.proa ?? 0.5) - 0.02}, uPopa: {value: (datos.popa ?? -0.5) + 0.01}},
  });
  mat.userData.propio = true;
  // De la proa a 2,4 esloras por detrás; ancho suficiente para la V completa.
  const geo = geoEstela();
  const o = new THREE.Mesh(geo, mat);
  o.position.z = 0.0015;
  o.renderOrder = -2;
  o.frustumCulled = false;
  return o;
};
let geoE: THREE.BufferGeometry | null = null;
const geoEstela = () => (geoE ??= new THREE.PlaneGeometry(1.5, 2.65).translate(0, 0.62 - 2.65 / 2, 0));

/** Pone el tiempo, la velocidad (0 parado … 1 a toda máquina) y la opacidad de una estela. */
export const animarEstela = (o: THREE.Mesh, t: number, velocidad: number, op: number) => {
  const u = (o.material as THREE.ShaderMaterial).uniforms;
  u.uT.value = t;
  u.uVel.value = velocidad;
  u.uOp.value = op;
};

// ── Sombra proyectada ───────────────────────────────────────────────────────────────

/** Triángulos del modelo (en su propio marco, largo 1) que proyectan sombra: sin mástiles, banderas ni discos de hélice. */
const triangulosDe = (modelo: THREE.Object3D) => {
  modelo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(modelo.matrixWorld).invert();
  const out: number[] = [];
  const v = new THREE.Vector3();
  modelo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.sinSombra || m.userData.propio) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (mats.every((x) => x.transparent && x.opacity < 0.6)) return;
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const idx = m.geometry.index;
    const mw = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(mw);
      out.push(v.x, v.y, Math.max(0, v.z));
    }
  });
  return new Float32Array(out);
};

type Silueta = {textura: THREE.CanvasTexture; cx: number; cy: number; ancho: number; alto: number};
const triangulos = new Map<string, Float32Array>();
const siluetas = new Map<string, Silueta>();

/**
 * Silueta de la sombra de un modelo con un rumbo dado, en el marco del mundo (x este, y norte), con origen en el pie
 * de la pieza y en unidades de su largo. La altura de vuelo alarga el desplazamiento y suaviza el borde.
 */
export const siluetaSombra = (nombre: string, modelo: THREE.Object3D, rumbo: number, altura: number): Silueta => {
  const paso = 3;
  const r = Math.round(rumbo / paso) * paso;
  const clave = `${nombre}|${((r % 360) + 360) % 360}|${altura}`;
  const hecha = siluetas.get(clave);
  if (hecha) return hecha;
  let tri = triangulos.get(nombre);
  if (!tri) {
    tri = triangulosDe(modelo);
    triangulos.set(nombre, tri);
  }
  const a = (-r * Math.PI) / 180;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const pts = new Float32Array((tri.length / 3) * 2);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0, j = 0; i < tri.length; i += 3, j += 2) {
    const z = tri[i + 2] + altura;
    const x = tri[i] * ca - tri[i + 1] * sa + z * DIR_SOMBRA.x;
    const y = tri[i] * sa + tri[i + 1] * ca + z * DIR_SOMBRA.y;
    pts[j] = x;
    pts[j + 1] = y;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  // Borde: casi nítido a ras de agua; en vuelo, algo más blando (la penumbra crece con la distancia al suelo).
  // A ras de agua, una penumbra mínima (1,1 px): el borde recortado al píxel delataba el lienzo.
  const desenfoque = Math.max(1.1, Math.min(6, altura * 7));
  const lado = 256;
  const k = (lado - 8 - desenfoque * 4) / Math.max(x1 - x0, y1 - y0, 1e-6);
  const margen = 4 + desenfoque * 2;
  const W = Math.ceil((x1 - x0) * k + margen * 2);
  const H = Math.ceil((y1 - y0) * k + margen * 2);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = c.strokeStyle = '#FFFFFF';
  c.lineWidth = 0.8;
  c.lineJoin = 'round';
  // Triángulo a triángulo: un relleno de todo el contorno de una vez anularía las caras de giro opuesto (huecos).
  // El trazo fino cierra las rendijas entre triángulos vecinos.
  for (let j = 0; j < pts.length; j += 6) {
    c.beginPath();
    c.moveTo(margen + (pts[j] - x0) * k, margen + (y1 - pts[j + 1]) * k);
    c.lineTo(margen + (pts[j + 2] - x0) * k, margen + (y1 - pts[j + 3]) * k);
    c.lineTo(margen + (pts[j + 4] - x0) * k, margen + (y1 - pts[j + 5]) * k);
    c.closePath();
    c.fill();
    c.stroke();
  }
  // Penumbra: el lienzo nítido se copia desenfocado (un solo filtro, no uno por triángulo).
  let lienzo = cv;
  if (desenfoque > 0.3) {
    lienzo = document.createElement('canvas');
    lienzo.width = W;
    lienzo.height = H;
    const b = lienzo.getContext('2d')!;
    b.filter = `blur(${desenfoque.toFixed(1)}px)`;
    b.drawImage(cv, 0, 0);
  }
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const s: Silueta = {textura, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ancho: W / k, alto: H / k};
  siluetas.set(clave, s);
  return s;
};

/** Malla de sombra de una unidad (plano negro con la silueta como transparencia). */
export const crearSombra = () => {
  const mat = new THREE.MeshBasicMaterial({color: '#000000', transparent: true, depthWrite: false, opacity: 0.3});
  mat.userData.propio = true;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  o.renderOrder = -1;
  o.frustumCulled = false;
  return o;
};

/** Ajusta la malla de sombra a la silueta del modelo con su rumbo actual. */
export const ponerSombra = (o: THREE.Mesh, s: Silueta) => {
  const m = o.material as THREE.MeshBasicMaterial;
  if (m.map !== s.textura) {
    m.map = s.textura;
    m.needsUpdate = true;
  }
  o.position.set(s.cx, s.cy, 0.001);
  o.scale.set(s.ancho, s.alto, 1);
};
