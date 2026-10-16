// Banco de pruebas del arsenal de aviones occidentales y aliados: todas las piezas en vuelo sobre un suelo de atlas
// (tierra beis), con su sombra, en vista 3/4; luz cálida de sol, relleno frío, contraluz y entorno PMREM.
// Vistas: ?vista=hoja (por defecto) | detalle&clave=rafale&paises=FRA,IND,EGY | paises&clave=f-16&paises=USA,ISR,…
// La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_AVIONES_OCCIDENTE as ARMAS} from '../../src/armas-aviones-occidente';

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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({map: t, roughness: 0.95}));
  m.receiveShadow = true;
  return m;
})();
escena.add(suelo);

const sol = new THREE.DirectionalLight('#FFE2C0', 2.6);
sol.position.set(-7, -6, 9);
sol.castShadow = true;
sol.shadow.mapSize.set(3072, 3072);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.01;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = cs.bottom = -6;
cs.right = cs.top = 6;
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

type Sitio = {clave: string; pais?: string; x: number; y: number; esc: number; giro?: number; z?: number; rotulo?: boolean};
let sitios: Sitio[] = [];
const claves = Object.keys(ARMAS);
const NOMBRE_PAIS: Record<string, string> = {USA: 'EE. UU.', FRA: 'Francia', DEU: 'Alemania', GBR: 'Reino Unido', ITA: 'Italia',
  ESP: 'España', SWE: 'Suecia', KOR: 'Corea del Sur', TUR: 'Turquía', JPN: 'Japón', ISR: 'Israel', SAU: 'Arabia Saudí',
  IND: 'India', EGY: 'Egipto', GRC: 'Grecia', QAT: 'Catar', IDN: 'Indonesia', POL: 'Polonia', TWN: 'Taiwán', THA: 'Tailandia',
  PAK: 'Pakistán', AUS: 'Australia', BRA: 'Brasil', SGP: 'Singapur'};

if (vista === 'hoja') {
  const cols = 5;
  const filas = Math.ceil(claves.length / cols);
  const dx = Number(params.get('dx') ?? 2.0), dy = Number(params.get('dy') ?? 1.95);
  sitios = claves.map((clave, i) => {
    const fila = Math.floor(i / cols);
    const col = i % cols;
    const enFila = Math.min(cols, claves.length - fila * cols);
    return {clave, x: (col - (enFila - 1) / 2) * dx, y: ((filas - 1) / 2 - fila) * dy, esc: 1.5, giro: 0.42, rotulo: true};
  });
  camara.position.set(0, -7.4, 14.2);
  camara.lookAt(0, -0.18, 0);
  camara.fov = 22.5;
} else {
  const clave = params.get('clave') ?? claves[0];
  const paises = (params.get('paises') ?? ARMAS[clave].origen).split(',');
  if (vista === 'detalle') {
    // Pieza principal grande en 3/4 delantero; dos copias con otras pinturas detrás, vistas desde atrás.
    // Pieza principal grande en 3/4 delantero y dos puntos de la misma formación detrás, con otras pinturas.
    sitios = [{clave, pais: paises[0], x: -0.15, y: -0.35, esc: 2.9, giro: 2.35, z: 0.6, rotulo: true}];
    paises.slice(1).forEach((p, i) => sitios.push({clave, pais: p, x: i ? 1.72 : -1.8, y: i ? 2.0 : 2.0, esc: 2.0, giro: 2.35,
      z: i ? 0.55 : 0.5, rotulo: true}));
    camara.position.set(0.5, -4.4, 2.6);
    camara.lookAt(0, 0.2, 0.35);
  } else {
    sitios = paises.map((p, i) => ({clave, pais: p, x: ((i % 4) - 1.5) * 1.6, y: 0.8 - Math.floor(i / 4) * 1.6, esc: 1.2, giro: 0.5, rotulo: true}));
    camara.position.set(0, -6.2, 5.6);
    camara.lookAt(0, 0, 0);
  }
}
camara.updateProjectionMatrix();

const informe: Record<string, {triangulos: number; metros: number[]}> = {};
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
  const [largo, ancho] = arma.metros;
  // En la hoja todas a un tamaño de lectura parecido (los bombarderos, por envergadura).
  // En la hoja, además, se compensa la perspectiva (las de la fila de abajo, más cerca, saldrían mayores).
  const lejos = camara.position.distanceTo(new THREE.Vector3(s.x, s.y, 0)) / camara.position.distanceTo(new THREE.Vector3(0, -0.18, 0));
  const esc = vista === 'hoja' ? (s.esc * lejos) / Math.max(1, ancho / largo) : s.esc;
  pieza.scale.setScalar(esc);
  pieza.rotation.z = s.giro ?? 0;
  pieza.position.set(s.x, s.y, s.z ?? 0.32);
  escena.add(pieza);
  informe[s.clave + (s.pais ? `|${s.pais}` : '')] = {triangulos: contar(pieza), metros: pieza.userData.metros};
  if (s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    const p = s.pais ?? arma.origen;
    div.innerHTML = vista === 'hoja' ? `${arma.nombre.replace(/ \(.*\)/, '')}<small>${NOMBRE_PAIS[arma.origen] ?? arma.origen}</small>`
      : `${NOMBRE_PAIS[p] ?? p}`;
    contenedor.appendChild(div);
    rotulos.push({div, pieza, x: s.x, y: s.y});
  }
}
if (vista === 'hoja') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal · aviones occidentales y aliados<span>Modelos 3D procedurales · Electric Eye · no a escala entre sí</span>';
  contenedor.appendChild(t);
}

renderer.render(escena, camara);

for (const {div, pieza, x, y} of rotulos) {
  // Rótulo bajo el punto más bajo de la pieza en pantalla (vértice a vértice) y centrado en su sombra en planta.
  pieza.updateMatrixWorld(true);
  let abajo = -Infinity;
  const v = new THREE.Vector3();
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(camara);
      abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
    }
  });
  const c = new THREE.Vector3(x, y, pieza.position.z).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 8}px`;
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
