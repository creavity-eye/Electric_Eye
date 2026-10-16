// Banco de pruebas del catálogo civil de transporte: todas las piezas sobre un suelo de atlas (tierra beige, mar azul),
// vista 3/4 con luz cálida principal, relleno frío y sombras suaves. Vistas: ?vista=general | carretera | puerto | aire.
// Uso: npx vite --port 5794 y abrir /scripts/catalogo-civil-transporte/ (la captura la hace capturar.mjs).
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CIVILES_TRANSPORTE, MEDIDAS_CIVIL, NOMBRES_CIVIL, TAMANO_RELATIVO_CIVIL} from '../../src/modelos-civiles-transporte';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'general';
const W = Number(params.get('w') ?? 1920);
const H = Number(params.get('h') ?? 1080);
const U = 15; // unidades de mundo por "largo 1" de pieza

const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Number(params.get('dpr') ?? 2));
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const escena = new THREE.Scene();
escena.background = new THREE.Color('#86B4D2');
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.55;

// ── Suelo de atlas ──────────────────────────────────────────────────────────────────
const COSTA = 34; // y de la línea de costa (mar hacia +y)
const ANCHO_SUELO = 640;
const FONDO_SUELO = 520;
const suelo = (() => {
  const cv = document.createElement('canvas');
  cv.width = 4096;
  cv.height = 3328;
  const c = cv.getContext('2d')!;
  const py = (y: number) => ((FONDO_SUELO / 2 - y) / FONDO_SUELO) * cv.height;
  const px = (x: number) => ((x + ANCHO_SUELO / 2) / ANCHO_SUELO) * cv.width;
  c.fillStyle = '#E8DEC6';
  c.fillRect(0, 0, cv.width, cv.height);
  // Relieve suave de atlas: manchas cálidas y frías muy tenues.
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const x = azar() * cv.width;
    const y = azar() * cv.height;
    const r = 20 + azar() * 140;
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    const col = azar() > 0.5 ? '205,190,155' : '240,233,214';
    gr.addColorStop(0, `rgba(${col},0.18)`);
    gr.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = gr;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Mar con costa ondulada (recta frente a la terminal) y degradado hacia mar abierto.
  const costa = (x: number) => (x > 5 && x < 75 ? COSTA : COSTA + Math.sin(x * 0.09) * 2.2 + Math.sin(x * 0.23 + 1) * 1.1);
  c.beginPath();
  c.moveTo(0, 0);
  for (let x = -ANCHO_SUELO / 2; x <= ANCHO_SUELO / 2; x += 1) c.lineTo(px(x), py(costa(x)));
  c.lineTo(cv.width, 0);
  c.closePath();
  const mar = c.createLinearGradient(0, py(COSTA), 0, 0);
  mar.addColorStop(0, '#B4D5E6');
  mar.addColorStop(0.15, '#A3CAE0');
  mar.addColorStop(1, '#86B4D2');
  c.fillStyle = mar;
  c.fill();
  c.strokeStyle = 'rgba(70,110,140,0.55)';
  c.lineWidth = 3;
  c.stroke();
  // Carretera, vía y pista (trazos de atlas).
  c.strokeStyle = 'rgba(160,140,110,0.35)';
  c.lineWidth = 14;
  c.beginPath();
  c.moveTo(0, py(-14));
  c.lineTo(cv.width, py(-14));
  c.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO_SUELO, FONDO_SUELO), new THREE.MeshStandardMaterial({map: t, color: '#C9C2B4', roughness: 0.95}));
  m.receiveShadow = true;
  return m;
})();
escena.add(suelo);

// ── Luces ────────────────────────────────────────────────────────────────────────────
escena.add(new THREE.HemisphereLight('#EAF2FF', '#B9A98A', 0.5));
const sol = new THREE.DirectionalLight('#FFE3BF', 2.3);
sol.position.set(70, -55, 95);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.camera.left = -110;
sol.shadow.camera.right = 110;
sol.shadow.camera.top = 90;
sol.shadow.camera.bottom = -90;
sol.shadow.camera.near = 1;
sol.shadow.camera.far = 400;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.02;
sol.shadow.radius = 4;
escena.add(sol);
const relleno = new THREE.DirectionalLight('#BCD3FF', 0.7);
relleno.position.set(-80, 60, 50);
escena.add(relleno);
// Contraluz frío desde el norte: recorta la silueta de las piezas pequeñas contra el suelo.
const contraluz = new THREE.DirectionalLight('#D6E6FF', 0.9);
contraluz.position.set(-20, 120, 40);
escena.add(contraluz);

// ── Piezas ──────────────────────────────────────────────────────────────────────────
type Sitio = {x: number; y: number; z?: number; rumbo?: number; mar?: boolean};
const ESTE = -Math.PI / 2;
const SITIOS: Record<string, Sitio> = {
  metanero: {x: -50, y: 58, rumbo: ESTE + 0.12, mar: true},
  crucero: {x: -8, y: 62, rumbo: ESTE - 0.1, mar: true},
  'terminal-contenedores': {x: 26, y: COSTA},
  'grua-portico': {x: 60, y: COSTA},
  'tren-mercancias': {x: -46, y: 22, rumbo: ESTE - 0.12},
  'tren-alta-velocidad': {x: -10, y: 20, rumbo: ESTE - 0.12},
  'avion-pasajeros': {x: 25, y: 7, z: 3.5, rumbo: ESTE - 0.35},
  'avion-carga': {x: 55, y: 9, z: 4, rumbo: ESTE - 0.35},
  'camion-carga': {x: -55, y: -11, rumbo: ESTE - 0.3},
  'camion-cisterna': {x: -35, y: -11, rumbo: ESTE - 0.3},
  'camion-minero': {x: -15, y: -11, rumbo: ESTE - 0.4},
  autobus: {x: 4, y: -11, rumbo: ESTE - 0.3},
  'coche-electrico': {x: 21, y: -11.5, rumbo: ESTE - 0.35},
  'pickup-electrico': {x: 36, y: -11.5, rumbo: ESTE - 0.35},
};

const rotulos = document.getElementById('rotulos')!;
const piezas: {nombre: string; obj: THREE.Object3D; div: HTMLDivElement}[] = [];
const triangulos: Record<string, {triangulos: number; mallas: number}> = {};
for (const [nombre, f] of Object.entries(CIVILES_TRANSPORTE)) {
  const s = SITIOS[nombre];
  const obj = f();
  let tri = 0;
  let mallas = 0;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    const geo = m.geometry;
    tri += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    mallas++;
  });
  triangulos[nombre] = {triangulos: Math.round(tri), mallas};
  obj.scale.setScalar(U * (TAMANO_RELATIVO_CIVIL[nombre] ?? 1));
  obj.position.set(s.x, s.y, s.z ?? 0);
  obj.rotation.z = s.rumbo ?? 0;
  escena.add(obj);
  const div = document.createElement('div');
  div.className = 'rotulo' + (s.mar ? ' mar' : '');
  const [l, a, h] = MEDIDAS_CIVIL[nombre];
  const fmt = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0$/, '')).replace('.', ',');
  div.innerHTML = `${NOMBRES_CIVIL[nombre]}<small>${fmt(l)} × ${fmt(a)} × ${fmt(h)} m</small>`;
  rotulos.appendChild(div);
  piezas.push({nombre, obj, div});
}
(window as unknown as {triangulos: unknown}).triangulos = triangulos;

// ── Cámara ──────────────────────────────────────────────────────────────────────────
const VISTAS: Record<string, {pos: [number, number, number]; mira: [number, number, number]; fov: number; solo?: string[]; encuadre?: [number, number, number]}> = {
  general: {pos: [-6, -42, 98], mira: [-6, 22, 0], fov: 41},
  carretera: {pos: [0, 0, 0], mira: [0, 0, 0], fov: 32, encuadre: [-0.25, 0.4, 0.64],
    solo: ['camion-minero', 'autobus', 'coche-electrico', 'pickup-electrico']},
  puerto: {pos: [0, 0, 0], mira: [0, 0, 0], fov: 32, encuadre: [-0.5, 0.55, 0.62], solo: ['terminal-contenedores', 'grua-portico']},
  aire: {pos: [0, 0, 0], mira: [0, 0, 0], fov: 32, encuadre: [-0.4, 0.5, 0.72], solo: ['avion-pasajeros', 'avion-carga']},
};
const v = VISTAS[vista] ?? VISTAS.general;
// Vista de inspección de una pieza (?pieza=nombre): las demás se ocultan y la cámara la encuadra.
const sola = params.get('pieza');
if (sola) {
  const p = piezas.find((q) => q.nombre === sola)!;
  for (const q of piezas) q.obj.visible = q === p;
  const caja = new THREE.Box3().setFromObject(p.obj);
  const c = caja.getCenter(new THREE.Vector3());
  const r = caja.getSize(new THREE.Vector3()).length() / 2;
  const az = Number(params.get('az') ?? -0.6);
  const el = Number(params.get('el') ?? 0.55);
  const d = r * Number(params.get('dist') ?? 2.6);
  v.pos = [c.x + d * Math.sin(az) * Math.cos(el), c.y - d * Math.cos(az) * Math.cos(el), c.z + d * Math.sin(el)];
  v.mira = [c.x, c.y, c.z];
  v.fov = 30;
  v.solo = [sola];
}
if (v.encuadre) {
  // Primer plano: encuadra el conjunto de piezas de la vista desde el azimut y la elevación dados.
  const caja = new THREE.Box3();
  for (const q of piezas) if (v.solo!.includes(q.nombre)) caja.expandByObject(q.obj);
  const c = caja.getCenter(new THREE.Vector3());
  const r = caja.getSize(new THREE.Vector3()).length() / 2;
  const [az, el, k] = v.encuadre;
  const d = (r * k) / Math.tan(((v.fov / 2) * Math.PI) / 180);
  v.pos = [c.x + d * Math.sin(az) * Math.cos(el), c.y - d * Math.cos(az) * Math.cos(el), c.z + d * Math.sin(el)];
  v.mira = [c.x, c.y, c.z];
}
const camara = new THREE.PerspectiveCamera(v.fov, W / H, 0.5, 1000);
camara.up.set(0, 0, 1);
camara.position.set(...v.pos);
camara.lookAt(...v.mira);
if (vista !== 'general') document.getElementById('titulo')!.style.display = 'none';

const colocarRotulos = () => {
  const caja = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const {nombre, obj, div} of piezas) {
    if (v.solo && !v.solo.includes(nombre)) {
      div.style.display = 'none';
      continue;
    }
    caja.setFromObject(obj);
    // Ancla: bajo la pieza, en el suelo (por delante, hacia la cámara).
    p.set((caja.min.x + caja.max.x) / 2, caja.min.y - 0.6, 0).project(camara);
    const sx = ((p.x + 1) / 2) * W;
    const sy = ((1 - p.y) / 2) * H;
    div.style.left = `${sx}px`;
    div.style.top = `${sy + 4}px`;
  }
};

renderer.render(escena, camara);
colocarRotulos();
requestAnimationFrame(() => {
  renderer.render(escena, camara);
  (window as unknown as {listo: boolean}).listo = true;
});
