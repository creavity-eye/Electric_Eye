// Banco de pruebas del catálogo civil de energía: hoja de contactos (todas las piezas en celdas, a 3/4) o una pieza
// en primer plano (?pieza=central-nuclear&w=1600&h=1000). Suelo de atlas (tierra beige, mar azul), entorno PMREM
// (RoomEnvironment), ACES, luz principal cálida, relleno frío y sombras suaves. window.__listo marca el fin del render.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {animarEnergia, ENERGIA, MARINAS_ENERGIA, NOMBRES_ENERGIA} from '../../src/modelos-civiles-energia';

const q = new URLSearchParams(location.search);
const unica = q.get('pieza');
const COLS = Number(q.get('cols') ?? 4);
const CW = Number(q.get('w') ?? (unica ? 1600 : 560));
const CH = Number(q.get('h') ?? (unica ? 1000 : 400));
const ROT = unica ? 0 : 34;
const nombres = unica ? [unica] : Object.keys(ENERGIA);
const filas = Math.ceil(nombres.length / (unica ? 1 : COLS));
const cols = unica ? 1 : COLS;
const W = CW * cols;
const H = (CH + ROT) * filas;

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(q.get('exp') ?? 0.95);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setScissorTest(true);
const hoja = document.getElementById('hoja')!;
hoja.style.width = `${W}px`;
hoja.style.height = `${H}px`;
hoja.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const entorno = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

/** Textura de papel de atlas: ruido suave para que el suelo no sea un plano liso. */
const papel = (base: string, var_: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    x.fillStyle = `rgba(${v},${v},${v},${Math.random() * var_})`;
    x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(11, 11);
  return t;
};
const TIERRA = new THREE.MeshStandardMaterial({map: papel('#E2D6BA', 0.018), roughness: 1});
const MAR = new THREE.MeshStandardMaterial({map: papel('#8DB6CD', 0.015), roughness: 0.55, metalness: 0});

const suelo = (escena: THREE.Scene, nombre: string) => {
  const plano = (m: THREE.Material, w: number, l: number, x: number, y: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m);
    o.position.set(x, y, -0.0005);
    o.receiveShadow = true;
    escena.add(o);
  };
  if (MARINAS_ENERGIA.has(nombre)) plano(MAR, 30, 30, 0, 0);
  else if (nombre === 'terminal-gnl') {
    plano(TIERRA, 30, 15, 0, 7.5 - 0.05);
    plano(MAR, 30, 15, 0, -7.5 - 0.05);
  } else if (nombre === 'puente-atirantado') {
    plano(MAR, 30, 0.82, 0, 0);
    plano(TIERRA, 30, 15, 0, 7.91);
    plano(TIERRA, 30, 15, 0, -7.91);
  } else plano(TIERRA, 30, 30, 0, 0);
};

type Celda = {escena: THREE.Scene; camara: THREE.PerspectiveCamera; x: number; y: number};
const celdas: Celda[] = [];
const triangulos: Record<string, number> = {};

nombres.forEach((nombre, i) => {
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#DCD0B4');
  escena.environment = entorno;
  escena.environmentIntensity = 0.3;
  const pieza = ENERGIA[nombre]();
  animarEnergia(pieza, 2.3);
  let tri = 0;
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = o as THREE.Mesh;
      m.castShadow = !o.userData.sinSombra;
      m.receiveShadow = true;
      const g = m.geometry;
      tri += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    }
  });
  triangulos[nombre] = Math.round(tri);
  escena.add(pieza);
  suelo(escena, nombre);
  pieza.updateMatrixWorld(true);
  const caja = new THREE.Box3();
  // Encuadre: caja de lo que proyecta sombra (sin vapor ni halos, que alargarían el plano).
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.sinSombra) caja.expandByObject(o);
  });
  const centro = caja.getCenter(new THREE.Vector3());
  const esfera = caja.getBoundingSphere(new THREE.Sphere());
  // Luces: principal cálida del sureste (como el sol fijo del mapa), relleno frío del noroeste, cielo suave.
  const sol = new THREE.DirectionalLight('#FFE1B8', 3.6);
  sol.position.set(centro.x + 1.2, centro.y - 1.0, centro.z + 1.5);
  sol.target.position.copy(centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  const s = esfera.radius * 1.4;
  Object.assign(sol.shadow.camera, {left: -s, right: s, top: s, bottom: -s, near: 0.01, far: 6});
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.002;
  sol.shadow.radius = 2;
  escena.add(sol, sol.target);
  const relleno = new THREE.DirectionalLight('#BFD3FF', 0.4);
  relleno.position.set(centro.x - 1.5, centro.y + 1.2, centro.z + 0.8);
  escena.add(relleno);
  // Luz de contorno: contraluz frío desde detrás de la pieza (separa siluetas claras del suelo claro).
  const contorno = new THREE.DirectionalLight('#D6E4FF', 1.2);
  contorno.position.set(centro.x - 0.4, centro.y + 2, centro.z + 0.6);
  escena.add(contorno);
  escena.add(new THREE.HemisphereLight('#DDE8F5', '#A89676', 0.18));
  const camara = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 26), CW / CH, 0.005, 60);
  camara.up.set(0, 0, 1);
  // Las piezas lineales (tramos, líneas, puente, buque) se miran más de costado para que llenen la celda.
  const LARGAS: Record<string, number> = {oleoducto: 62, 'torre-alta-tension': 58, 'puente-atirantado': 60, metanero: 55};
  const az = (Number(q.get('az') ?? LARGAS[nombre] ?? 28) * Math.PI) / 180;
  const el = (Number(q.get('el') ?? 34) * Math.PI) / 180;
  const zoom = Number(q.get('zoom') ?? 1);
  const objetivo = centro.clone().add(new THREE.Vector3(Number(q.get('dx') ?? 0), Number(q.get('dy') ?? 0), Number(q.get('dz') ?? 0)));
  const colocar = (d: number) => {
    camara.position.set(objetivo.x + d * Math.sin(az) * Math.cos(el), objetivo.y - d * Math.cos(az) * Math.cos(el), objetivo.z + d * Math.sin(el));
    camara.lookAt(objetivo);
    camara.updateMatrixWorld(true);
  };
  // Encuadre ajustado a la caja (no a la esfera): se acerca hasta que una esquina toca el 88 % del cuadro.
  let d = (esfera.radius / Math.sin((camara.fov * Math.PI) / 360)) * 1.2;
  // Esquinas de la caja de cada malla (más ceñido que la caja global: una antorcha alta no infla toda la parcela).
  const esquinas: THREE.Vector3[] = [];
  pieza.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || o.userData.sinSombra) return;
    const b = new THREE.Box3().setFromObject(o);
    for (let k = 0; k < 8; k++) esquinas.push(new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z));
  });
  for (let it = 0; it < 60; it++) {
    colocar(d);
    const m = Math.max(...esquinas.map((e) => {
      const p = e.clone().project(camara);
      return Math.max(Math.abs(p.x), Math.abs(p.y));
    }));
    d *= 1 + (m - 0.84) * 0.6;
  }
  colocar(d);
  // Centrado fino: ventana de vista sobre la extensión proyectada (llena el 88 % del cuadro, centrada).
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const e of esquinas) {
    const p = e.clone().project(camara);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const f = Math.max((x1 - x0) / (2 * 0.88), (y1 - y0) / (2 * 0.86)) / zoom;
  const pcx = (((x0 + x1) / 2 + 1) / 2) * CW;
  const pcy = ((1 - (y0 + y1) / 2) / 2) * CH;
  camara.setViewOffset(CW, CH, pcx - (CW * f) / 2, pcy - (CH * f) / 2, CW * f, CH * f);
  const cx = (i % cols) * CW;
  const cy = Math.floor(i / cols) * (CH + ROT);
  celdas.push({escena, camara, x: cx, y: cy});
  if (!unica) {
    const r = document.createElement('div');
    r.className = 'rotulo';
    Object.assign(r.style, {left: `${cx}px`, top: `${cy + CH}px`, width: `${CW - 1}px`, height: `${ROT - 1}px`});
    r.innerHTML = `${NOMBRES_ENERGIA[nombre] ?? nombre}<small>${(triangulos[nombre] / 1000).toFixed(1)} k triángulos</small>`;
    hoja.appendChild(r);
  }
});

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
(window as unknown as {__triangulos: unknown}).__triangulos = triangulos;
(window as unknown as {__listo: boolean}).__listo = true;
