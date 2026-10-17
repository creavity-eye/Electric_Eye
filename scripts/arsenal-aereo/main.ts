// Banco de pruebas del arsenal de helicópteros, drones y defensa antiaérea: aeronaves en vuelo y vehículos en tierra
// sobre un suelo de atlas (tierra beis, mar al fondo), con su sombra, en vista 3/4; sol cálido, relleno frío, contraluz
// y entorno PMREM. Vistas: ?vista=hoja (por defecto) | paises&clave=ah-64e&paises=USA,ISR,… | grupo&claves=ka-52,tor-m2,…
// La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_AEREO_DEFENSA as ARMAS} from '../../src/armas-aereo-defensa';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'hoja';
const W = Number(params.get('w') ?? 1920);
const H = Number(params.get('h') ?? 1080);

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const contenedor = document.getElementById('lienzo')!;
contenedor.appendChild(renderer.domElement);

const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.5;
escena.background = new THREE.Color('#CFC6B4');

const suelo = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 2048;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#D3C9B5';
  c.fillRect(0, 0, 2048, 2048);
  let s = 12345;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,100,70'},${r() * 0.06})`;
    c.fillRect(r() * 2048, r() * 2048, 2, 2);
  }
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(2048, 0);
  for (let x = 2048; x >= 0; x -= 16) c.lineTo(x, 520 + Math.sin(x / 140) * 40 + Math.sin(x / 47) * 12);
  c.closePath();
  c.fillStyle = '#A9C2CC';
  c.fill();
  c.strokeStyle = '#C9DCE3';
  c.lineWidth = 14;
  c.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({map: t, roughness: 0.95}));
  m.receiveShadow = true;
  return m;
})();
escena.add(suelo);

const sol = new THREE.DirectionalLight('#FFE2C0', 2.6);
sol.position.set(-7, -6, 9);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.01;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = cs.bottom = -9;
cs.right = cs.top = 9;
cs.near = 1;
cs.far = 40;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight('#BFD6FF', 0.45);
relleno.position.set(8, 6, 5);
escena.add(relleno);
const contraluz = new THREE.DirectionalLight('#CFE0FF', 1.6);
contraluz.position.set(3, 12, 3);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight('#EAF2FF', '#8C7E66', 0.25));

const camara = new THREE.PerspectiveCamera(30, W / H, 0.05, 200);
camara.up.set(0, 0, 1);

type Sitio = {clave: string; pais?: string; x: number; y: number; esc: number; giro: number; rotulo?: string};
let sitios: Sitio[] = [];
const NOMBRE_PAIS: Record<string, string> = {USA: 'EE. UU.', RUS: 'Rusia', CHN: 'China', TUR: 'Turquía', FRA: 'Francia', DEU: 'Alemania',
  IND: 'India', IRN: 'Irán', ISR: 'Israel', UKR: 'Ucrania', NOR: 'Noruega', KOR: 'Corea del Sur', TWN: 'Taiwán', JPN: 'Japón',
  EGY: 'Egipto', GBR: 'Reino Unido', SAU: 'Arabia Saudí', ESP: 'España', AUS: 'Australia', NLD: 'Países Bajos', GRC: 'Grecia',
  QAT: 'Catar', POL: 'Polonia', PAK: 'Pakistán'};
const GIRO = -Math.PI / 2 - 0.55;
/** Tamaño de lectura: crece poco con el tamaño real (un Lancet de 1,6 m no puede salir como un Chinook). */
const tamano = (clave: string, k = 1) => {
  const a = ARMAS[clave];
  const [l, an] = a.metros;
  // Helicópteros por su largo (el disco del rotor ya abulta); drones por la envergadura, algo menos.
  const m = a.tipo === 'helicoptero' ? l * 1.1 : a.tipo === 'dron' ? Math.max(l, an * 0.36) : l;
  return k * (a.tipo === 'defensa' ? 1.3 : 1.55) * Math.pow(m / 16, 0.3);
};
const claves = Object.keys(ARMAS);
let objetivo = new THREE.Vector3();
if (vista === 'hoja') {
  // Por familias: dos filas de helicópteros, dos de drones y dos de defensa antiaérea.
  const tipo = (c: string) => ARMAS[c].tipo === 'helicoptero' ? 0 : ARMAS[c].tipo === 'defensa' ? 2 : 1;
  const filas: string[][] = [];
  for (const t of [0, 1, 2]) {
    const l = claves.filter((c) => tipo(c) === t);
    const mitad = Math.ceil(l.length / 2);
    filas.push(l.slice(0, mitad), l.slice(mitad));
  }
  const dy = 1.85;
  filas.forEach((f, i) => f.forEach((clave, j) => {
    const dx = 16.5 / f.length;
    sitios.push({clave, x: (j - (f.length - 1) / 2) * dx, y: (2.5 - i) * dy, esc: tamano(clave), giro: GIRO, rotulo: 'hoja'});
  }));
  camara.position.set(0, -15.6, 17.5);
  objetivo = new THREE.Vector3(0, -0.7, 0);
  camara.fov = 27;
} else if (vista === 'paises') {
  const clave = params.get('clave') ?? 'ah-64e';
  const ps = (params.get('paises') ?? ARMAS[clave].origen).split(',');
  sitios = ps.map((pais, i) => ({clave, pais, x: ((i % 3) - 1) * 2.3, y: i < 3 ? 1.0 : -1.0, esc: 1.55, giro: GIRO, rotulo: 'pais'}));
  camara.position.set(0, -5.6, 4.6);
  objetivo = new THREE.Vector3(0, 0.1, 0.2);
} else {
  // Grupo: rejilla de piezas (2 × 2 para cuatro; más columnas si hay más), vistas desde delante y algo de lado.
  const cs2 = (params.get('claves') ?? 'ka-52,tor-m2').split(',');
  const cols = cs2.length <= 4 ? 2 : Math.ceil(cs2.length / 3);
  const filas = Math.ceil(cs2.length / cols);
  const k = cs2.length <= 4 ? 1 : 1.35;
  cs2.forEach((clave, i) => {
    const f = Math.floor(i / cols);
    const enFila = Math.min(cols, cs2.length - f * cols);
    sitios.push({clave, x: ((i % cols) - (enFila - 1) / 2) * (cs2.length <= 4 ? 2.9 : 3.0), y: ((filas - 1) / 2 - f) * (cs2.length <= 4 ? 2.25 : 3.0),
      esc: tamano(clave, (ARMAS[clave].tipo === 'dron' ? 0.85 : 1.25) * k), giro: GIRO, rotulo: 'hoja'});
  });
  const d = cs2.length <= 4 ? 1 : 0.53 * cols;
  camara.position.set(0, -5.4 * d, 4.4 * d);
  objetivo = new THREE.Vector3(0, 0.1 - (d - 1) * 0.45, 0.25);
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

const informe: Record<string, {triangulos: number; metros: number[]; caja: number[]}> = {};
const rotulos: {div: HTMLDivElement; pieza: THREE.Object3D; x: number; y: number}[] = [];
const contar = (pieza: THREE.Object3D) => {
  let n = 0;
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    n += (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
  });
  return Math.round(n);
};
for (const s of sitios) {
  const arma = ARMAS[s.clave];
  const pieza = arma.crear(s.pais);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro;
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  const vuela = Boolean(pieza.userData.vuela);
  const naval = Boolean(pieza.userData.naval);
  // Aeronaves a media altura (con su sombra en el suelo); vehículos apoyados; el dron naval, sobre su flotación.
  pieza.position.set(s.x, s.y, vuela ? 0.12 + 0.12 * s.esc : naval ? 0.02 : 0);
  void bb;
  escena.add(pieza);
  const c = new THREE.Box3().setFromObject(pieza).getSize(new THREE.Vector3()).divideScalar(s.esc);
  informe[s.clave + (s.pais ? `|${s.pais}` : '')] = {triangulos: contar(pieza), metros: arma.metros,
    caja: (pieza.userData.metros as number[])};
  void c;
  if (s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    const p = s.pais ?? arma.origen;
    div.innerHTML = s.rotulo === 'pais' ? `${NOMBRE_PAIS[p] ?? p}` : `${arma.nombre.replace(/ \(.*\)/, '')}<small>${(arma.nombre.match(/\((.*)\)/)?.[1] ?? '')} · ${NOMBRE_PAIS[arma.origen] ?? arma.origen}</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, pieza, x: s.x, y: s.y});
  }
}
if (vista === 'hoja') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal · helicópteros, drones y defensa antiaérea<span>Modelos 3D procedurales · Electric Eye · no a escala entre sí</span>';
  contenedor.appendChild(t);
}

renderer.render(escena, camara);

for (const {div, pieza, x, y} of rotulos) {
  pieza.updateMatrixWorld(true);
  let abajo = -Infinity;
  const v = new THREE.Vector3();
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 5) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      v.project(camara);
      abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
    }
  });
  const c = new THREE.Vector3(x, y, 0).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 6}px`;
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
