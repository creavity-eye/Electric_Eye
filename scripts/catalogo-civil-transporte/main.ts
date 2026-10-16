// Banco de pruebas del catálogo civil de transporte.
// · Hoja de contactos (por defecto): cada pieza en su celda, encuadrada a 3/4 hasta llenarla, sobre suelo de atlas.
// · Primer plano de una pieza: ?pieza=crucero&w=1600&h=1000 (opcional az, el, zoom, dx, dy).
// · Detalles a escala real entre sí: ?detalle=carretera | puerto | aire (1600 × 1000).
// Entorno PMREM (RoomEnvironment), ACES, sol cálido con sombras, relleno frío y contraluz. window.listo marca el final.
// Uso: npx vite --port 5794 --strictPort y node scripts/catalogo-civil-transporte/capturar.mjs
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CIVILES_TRANSPORTE, MEDIDAS_CIVIL, NOMBRES_CIVIL} from '../../src/modelos-civiles-transporte';

const q = new URLSearchParams(location.search);
const detalle = q.get('detalle');
const unica = q.get('pieza');
const solo = Boolean(detalle || unica);
const COLS = Number(q.get('cols') ?? 5);
const CW = Number(q.get('w') ?? (solo ? 1600 : 560));
const CH = Number(q.get('h') ?? (solo ? 1000 : 400));
const ROT = solo ? 0 : 40;
const nombres = unica ? [unica] : detalle ? [detalle] : Object.keys(CIVILES_TRANSPORTE);
const cols = solo ? 1 : COLS;
const huecos = solo ? 0 : cols * Math.ceil(nombres.length / cols) - nombres.length;
const filas = Math.ceil((nombres.length + huecos) / cols);
const W = CW * cols;
const H = (CH + ROT) * filas;

const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Number(q.get('dpr') ?? 1));
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(q.get('exp') ?? 0.86);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setScissorTest(true);
const hoja = document.getElementById('hoja')!;
hoja.style.width = `${W}px`;
hoja.style.height = `${H}px`;
hoja.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const entorno = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

/** Papel de atlas: ruido suave para que el suelo no sea un plano liso. Semilla fija: capturas reproducibles. */
let semilla = 11;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
const papel = (base: string, var_: number, rep: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = azar() < 0.5 ? 0 : 255;
    x.fillStyle = `rgba(${v},${v},${v},${azar() * var_})`;
    x.fillRect(azar() * 512, azar() * 512, 2 + azar() * 6, 2 + azar() * 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  return t;
};
const TIERRA = new THREE.MeshStandardMaterial({map: papel('#D6C7A4', 0.02, 11), roughness: 1});
const MAR = new THREE.MeshStandardMaterial({map: papel('#7DA8C6', 0.015, 11), roughness: 0.5, metalness: 0});
const ASFALTO = new THREE.MeshStandardMaterial({color: '#5D5F61', roughness: 0.95});
const PINTURA_VIAL = new THREE.MeshStandardMaterial({color: '#EDEBE4', roughness: 0.8});

const plano = (escena: THREE.Scene, m: THREE.Material, w: number, l: number, x: number, y: number, z = -0.0005) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m);
  o.position.set(x, y, z);
  o.receiveShadow = true;
  escena.add(o);
};

const MARINAS = new Set(['metanero-moss', 'crucero']);
const COSTERAS = new Set(['terminal-contenedores', 'grua-portico']);
/** Las piezas largas y finas se miran más de costado para que llenen la celda. */
const AZIMUT: Record<string, number> = {'tren-mercancias': -40, 'tren-alta-velocidad': -38, 'camion-carga': -10, 'camion-cisterna': -10,
  autobus: 0, 'metanero-moss': -8, crucero: -6, 'grua-portico': 24, 'terminal-contenedores': 22};
const ELEVACION: Record<string, number> = {'avion-pasajeros': 42, 'avion-carga': 42, 'terminal-contenedores': 40};

type Colocada = {nombre: string; x: number; y: number; z?: number; rumbo?: number};
/** Detalles: piezas a escala real entre sí (metros), con su suelo. */
const DETALLES: Record<string, {piezas: Colocada[]; suelo: (e: THREE.Scene) => void; az: number; el: number; zoom: number}> = {
  carretera: {
    piezas: [
      {nombre: 'camion-carga', x: -12, y: 1.9, rumbo: -90}, {nombre: 'camion-cisterna', x: 12.5, y: 1.9, rumbo: -90},
      {nombre: 'coche-electrico', x: -17, y: -1.9, rumbo: 90}, {nombre: 'autobus', x: -3, y: -1.9, rumbo: 90},
      {nombre: 'pickup-electrico', x: 11, y: -1.9, rumbo: 90},
    ],
    suelo: (e) => {
      plano(e, TIERRA, 400, 400, 0, 0, -0.01);
      plano(e, ASFALTO, 400, 8.4, 0, 0, -0.005);
      for (let x = -200; x < 200; x += 9) plano(e, PINTURA_VIAL, 4.5, 0.15, x, 0, -0.003);
      for (const y of [-4.0, 4.0]) plano(e, PINTURA_VIAL, 400, 0.18, 0, y, -0.003);
    },
    az: 26, el: 36, zoom: 1.0,
  },
  puerto: {
    piezas: [
      {nombre: 'terminal-contenedores', x: 0, y: 0}, {nombre: 'metanero-moss', x: 30, y: 105, rumbo: -96},
    ],
    suelo: (e) => {
      plano(e, TIERRA, 2000, 1000, 0, -500 + 2.6, -0.01);
      plano(e, MAR, 2000, 1000, 0, 500 + 2.6, -0.01);
    },
    az: 30, el: 36, zoom: 1.0,
  },
  aire: {
    piezas: [
      {nombre: 'avion-pasajeros', x: -34, y: -6, z: 30, rumbo: -100}, {nombre: 'avion-carga', x: 38, y: 26, z: 44, rumbo: -100},
    ],
    suelo: (e) => {
      plano(e, TIERRA, 2000, 2000, 0, 0, -0.01);
      plano(e, ASFALTO, 900, 60, 0, -40, -0.005);
      for (let x = -450; x < 450; x += 50) plano(e, PINTURA_VIAL, 30, 0.9, x, -40, -0.003);
      for (const y of [-68, -12]) plano(e, PINTURA_VIAL, 900, 1.2, 0, y, -0.003);
    },
    az: 26, el: 34, zoom: 1.0,
  },
};

type Celda = {escena: THREE.Scene; camara: THREE.PerspectiveCamera; x: number; y: number};
const celdas: Celda[] = [];
const triangulos: Record<string, number> = {};

const contar = (o: THREE.Object3D) => {
  let tri = 0;
  o.traverse((m) => {
    const malla = m as THREE.Mesh;
    if (!malla.isMesh) return;
    malla.castShadow = true;
    malla.receiveShadow = true;
    const g = malla.geometry;
    tri += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return Math.round(tri);
};

nombres.forEach((nombre, i) => {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#D2C3A1');
  escena.environment = entorno;
  escena.environmentIntensity = 0.32;
  const raiz = new THREE.Group();
  escena.add(raiz);
  const det = detalle ? DETALLES[detalle] : null;
  if (det) {
    // A escala real: cada pieza vuelve a sus metros (userData.largoReal).
    for (const p of det.piezas) {
      const o = CIVILES_TRANSPORTE[p.nombre]();
      contar(o);
      o.scale.setScalar(o.userData.largoReal as number);
      o.position.set(p.x, p.y, p.z ?? 0);
      o.rotation.z = ((p.rumbo ?? 0) * Math.PI) / 180;
      raiz.add(o);
    }
    det.suelo(escena);
  } else {
    const pieza = CIVILES_TRANSPORTE[nombre]();
    triangulos[nombre] = contar(pieza);
    // Lo que vuela, despegado del suelo: la sombra desplazada cuenta la altura.
    if (pieza.userData.vuela) pieza.position.z = 0.16;
    // Rumbo al este-sureste: la cámara (al sur) ve el frontal y el costado de babor a 3/4.
    if (!COSTERAS.has(nombre)) pieza.rotation.z = (-115 * Math.PI) / 180;
    raiz.add(pieza);
    if (MARINAS.has(nombre)) plano(escena, MAR, 40, 40, 0, 0);
    else if (COSTERAS.has(nombre)) {
      // Origen en el cantil: tierra hacia −y, agua hacia +y.
      plano(escena, TIERRA, 40, 20, 0, -10 + 0.01);
      plano(escena, MAR, 40, 20, 0, 10 + 0.01);
    } else plano(escena, TIERRA, 40, 40, 0, 0);
  }
  raiz.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(raiz);
  const centro = caja.getCenter(new THREE.Vector3());
  const esfera = caja.getBoundingSphere(new THREE.Sphere());
  const R = esfera.radius;
  // Sol cálido del sureste (el del mapa), sombras marcadas; relleno frío; contraluz que recorta las siluetas.
  const sol = new THREE.DirectionalLight('#FFDDB0', 3.8);
  sol.position.set(centro.x + R * 1.3, centro.y - R * 1.0, centro.z + R * 1.6);
  sol.target.position.copy(centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(solo ? 4096 : 2048, solo ? 4096 : 2048);
  const s = R * 1.5;
  Object.assign(sol.shadow.camera, {left: -s, right: s, top: s, bottom: -s, near: R * 0.05, far: R * 6});
  sol.shadow.bias = -0.0003;
  sol.shadow.normalBias = R * 0.0006;
  sol.shadow.radius = 2;
  escena.add(sol, sol.target);
  const relleno = new THREE.DirectionalLight('#BCD0FF', 0.35);
  relleno.position.set(centro.x - R * 1.5, centro.y + R * 1.2, centro.z + R * 0.8);
  escena.add(relleno);
  const contorno = new THREE.DirectionalLight('#D8E6FF', 1.4);
  contorno.position.set(centro.x - R * 0.4, centro.y + R * 2, centro.z + R * 0.6);
  escena.add(contorno);
  escena.add(new THREE.HemisphereLight('#DDE8F5', '#9C8A68', 0.16));

  const camara = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 26), CW / CH, R * 0.01, R * 20);
  camara.up.set(0, 0, 1);
  const az = (Number(q.get('az') ?? det?.az ?? AZIMUT[nombre] ?? 30) * Math.PI) / 180;
  const el = (Number(q.get('el') ?? det?.el ?? ELEVACION[nombre] ?? 32) * Math.PI) / 180;
  const zoom = Number(q.get('zoom') ?? det?.zoom ?? 1);
  const colocar = (d: number) => {
    camara.position.set(centro.x + d * Math.sin(az) * Math.cos(el), centro.y - d * Math.cos(az) * Math.cos(el), centro.z + d * Math.sin(el));
    camara.lookAt(centro);
    camara.updateMatrixWorld(true);
  };
  // Encuadre ceñido: esquinas de la caja de cada malla; se acerca hasta llenar el cuadro y se centra con setViewOffset.
  const esquinas: THREE.Vector3[] = [];
  raiz.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    for (let k = 0; k < 8; k++) esquinas.push(new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z));
  });
  let d = (R / Math.sin((camara.fov * Math.PI) / 360)) * 1.2;
  for (let it = 0; it < 60; it++) {
    colocar(d);
    const m = Math.max(...esquinas.map((e) => {
      const p = e.clone().project(camara);
      return Math.max(Math.abs(p.x), Math.abs(p.y));
    }));
    d *= 1 + (m - 0.84) * 0.6;
  }
  colocar(d);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const e of esquinas) {
    const p = e.clone().project(camara);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const f = Math.max((x1 - x0) / (2 * 0.9), (y1 - y0) / (2 * 0.86)) / zoom;
  // dx, dy: desplazan el centro del encuadre (fracción del cuadro sin zoom) para mirar un extremo con zoom.
  const pcx = (((x0 + x1) / 2 + 1) / 2) * CW + Number(q.get('dx') ?? 0) * CW;
  const pcy = ((1 - (y0 + y1) / 2) / 2) * CH + Number(q.get('dy') ?? 0) * CH;
  camara.setViewOffset(CW, CH, pcx - (CW * f) / 2, pcy - (CH * f) / 2, CW * f, CH * f);

  const cx = (i % cols) * CW;
  const cy = Math.floor(i / cols) * (CH + ROT);
  celdas.push({escena, camara, x: cx, y: cy});
  if (!solo) {
    const r = document.createElement('div');
    r.className = 'rotulo';
    Object.assign(r.style, {left: `${cx}px`, top: `${cy + CH}px`, width: `${CW - 1}px`, height: `${ROT - 1}px`});
    const [l, a, h] = MEDIDAS_CIVIL[nombre];
    const fmt = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0$/, '')).replace('.', ',');
    r.innerHTML = `${NOMBRES_CIVIL[nombre] ?? nombre}<small>${fmt(l)} × ${fmt(a)} × ${fmt(h)} m</small>`;
    hoja.appendChild(r);
  }
});

// Huecos al final de la hoja: cartela con el título.
if (huecos > 0) {
  const i = nombres.length;
  const c = document.createElement('div');
  c.className = 'cartela';
  Object.assign(c.style, {left: `${(i % cols) * CW}px`, top: `${Math.floor(i / cols) * (CH + ROT)}px`, width: `${CW * huecos}px`,
    height: `${CH + ROT}px`});
  c.innerHTML = 'Economía civil<br>Transporte y logística<small>Electric Eye · piezas 3D procedimentales con proporciones reales</small>';
  hoja.appendChild(c);
}

renderer.setClearColor('#1E2124');
renderer.setScissor(0, 0, W, H);
renderer.setViewport(0, 0, W, H);
renderer.clear();
for (const c of celdas) {
  const yb = H - c.y - CH;
  renderer.setViewport(c.x, yb, CW, CH);
  renderer.setScissor(c.x, yb, CW, CH);
  renderer.render(c.escena, c.camara);
}
(window as unknown as {triangulos: unknown}).triangulos = triangulos;
(window as unknown as {listo: boolean}).listo = true;
