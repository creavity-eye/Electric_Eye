// Banco de pruebas de los ejércitos de época (src/ejercitos-antiguos.ts): formaciones, máquinas y estandartes sobre el
// beis del atlas (#D3C9B5) y los barcos sobre el mar del atlas (#A9C2CC), con sol cálido y sombras, relleno frío,
// contraluz y entorno PMREM. Cada pieza de la hoja se escala a una celda (no a escala entre sí: el rótulo da sus metros).
// Vistas: tierra | mar | bandos (la misma pieza con dos colores de bando) | estandartes | pieza:clave[:#color].
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EJERCITOS_ANTIGUOS as P} from '../../src/ejercitos-antiguos';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'tierra';
const hoja = !vista.startsWith('pieza:');
const W = hoja ? 2560 : 1920;
const H = hoja ? 1440 : 1080;
const marino = vista === 'mar' || (vista.startsWith('pieza:') && P[vista.split(':')[1]]?.tipo === 'buque');
const FONDO = marino ? '#A9C2CC' : '#D3C9B5';
document.body.style.background = FONDO;

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const contenedor = document.getElementById('lienzo')!;
contenedor.appendChild(renderer.domElement);

const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.5;
escena.background = new THREE.Color(FONDO);

const suelo = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const c = cv.getContext('2d')!;
  c.fillStyle = FONDO;
  c.fillRect(0, 0, 1024, 1024);
  let s = 777;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,50,40,0.04)';
    c.fillRect(r() * 1024, r() * 1024, marino ? 6 + r() * 18 : 2 + r() * 4, marino ? 1 + r() * 2 : 2 + r() * 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({map: t}));
  m.receiveShadow = true;
  return m;
})();
escena.add(suelo);

const sol = new THREE.DirectionalLight('#FFE2BC', 2.8);
sol.position.set(-6, -5, 8);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 2;
sol.shadow.bias = -0.0003;
sol.shadow.normalBias = 0.004;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = cs.bottom = -9;
cs.right = cs.top = 9;
cs.near = 1;
cs.far = 40;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight('#BFD6FF', 0.45);
relleno.position.set(8, 6, 5);
escena.add(relleno);
const contraluz = new THREE.DirectionalLight('#D6E6FF', 1.3);
contraluz.position.set(3, 12, 3);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight('#F2EEE6', '#7A6F60', 0.3));

const camara = new THREE.PerspectiveCamera(30, W / H, 0.02, 200);
camara.up.set(0, 0, 1);

type Sitio = {clave: string; color?: string; x: number; y: number; celda: number; giro?: number; rotulo?: boolean};
const sitios: Sitio[] = [];
let objetivo = new THREE.Vector3();
const GIRO = -0.45;

const filas = (lista: [string[], number, number][], y0: number, giro = GIRO, salto = 0.95) => {
  let y = y0;
  for (const [claves, celda, paso] of lista) {
    claves.forEach((clave, i) => sitios.push({clave, x: (i - (claves.length - 1) / 2) * paso, y, celda, giro, rotulo: true}));
    y -= celda * salto + 0.9;
  }
};

if (vista === 'tierra') {
  filas([
    [['falange-hoplita', 'cohorte-romana', 'caballeria-antigua', 'arqueros-antiguos', 'carro-de-guerra', 'elefante-de-guerra', 'balista-romana'], 1.5, 2.45],
    [['caballeros', 'piqueros', 'arqueros-largos', 'trabuquete', 'castillo-muralla'], 1.6, 3.1],
    [['tercio', 'mosqueteros', 'canon-de-campana', 'infanteria-napoleonica'], 1.6, 3.3],
  ], 3.0);
  camara.position.set(0, -12.5, 11.5);
  objetivo = new THREE.Vector3(0, -0.4, 0);
} else if (vista === 'batallas') {
  // Las piezas propias de Hastings, Gaugamela y Waterloo, con el color de su bando en esas plantillas.
  filas([[['muro-de-escudos', 'carro-falcado', 'coraceros', 'infanteria-de-linea'], 1.6, 1.8]], 0.2);
  camara.position.set(0, -6.5, 4.2);
  objetivo = new THREE.Vector3(0, 0, 0.2);
} else if (vista === 'mar') {
  filas([[['trirreme', 'drakkar', 'coca'], 3.0, 5.2], [['galeon', 'navio-de-linea'], 3.4, 7.0]], 3.4, -2.2, 1.25);
  camara.position.set(0, -13, 10.5);
  objetivo = new THREE.Vector3(0, 0.4, 0.4);
} else if (vista === 'estandartes') {
  ['estandarte-spqr', 'estandarte-cuervo', 'pendon-medieval', 'bandera-borgona', 'aguila-napoleonica'].forEach((clave, i) =>
    sitios.push({clave, x: (i - 2) * 1.5, y: 0, celda: 1.9, giro: clave === 'estandarte-spqr' ? 0.3 : 1.25, rotulo: true}));
  camara.position.set(0, -9.5, 3.4);
  objetivo = new THREE.Vector3(0, 0, 0.85);
} else if (vista === 'bandos') {
  // La misma pieza con dos bandos enfrentados (rojo y azul del atlas): se tiñe lo que en la época llevaba el color.
  for (const [clave, x] of [['cohorte-romana', -3.6], ['caballeros', 0], ['infanteria-napoleonica', 3.6]] as const) {
    sitios.push({clave, color: '#C74227', x, y: 1.5, celda: 2.4, giro: Math.PI, rotulo: false});
    sitios.push({clave, color: '#2E5E9E', x, y: -1.4, celda: 2.4, giro: 0, rotulo: true});
  }
  camara.position.set(4.5, -8.5, 6.8);
  objetivo = new THREE.Vector3(0, 0, 0.2);
} else {
  const [, clave, color] = vista.split(':');
  sitios.push({clave, color, x: 0, y: 0, celda: 3.4, giro: -0.6});
  const alto = P[clave] ? P[clave].metros[2] / Math.max(P[clave].metros[0], P[clave].metros[1]) : 0.3;
  camara.position.set(2.6, -3.5, 1.2 + alto * 2.2);
  objetivo = new THREE.Vector3(0, 0, Math.min(1.2, alto * 1.3));
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

const triangulos = (pieza: THREE.Object3D) => {
  let n = 0;
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    n += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
  });
  return Math.round(n);
};

const informe: Record<string, {triangulos: number; mallas: number; caja: number[]}> = {};
const rotulos: {div: HTMLDivElement; p: THREE.Vector3; pieza: THREE.Object3D}[] = [];
for (const s of sitios) {
  const a = P[s.clave];
  if (!a) continue;
  const pieza = a.crear(undefined, s.color);
  const [l, an, al] = a.metros;
  // Celda: la mayor medida en planta (o el alto en los estandartes) ocupa `celda`.
  const esc = a.tipo === 'estandarte' ? s.celda * 0.75 : s.celda / Math.max(1, an / l);
  pieza.scale.setScalar(esc);
  pieza.rotation.z = (s.giro ?? 0);
  pieza.position.set(s.x, s.y, 0);
  pieza.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
  escena.add(pieza);
  let mallas = 0;
  pieza.traverse((o) => { if ((o as THREE.Mesh).isMesh) mallas++; });
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  const t = bb.getSize(new THREE.Vector3()).divideScalar(esc);
  // Caja medida / largo normalizado → metros reales (comprobación de que la pieza mide lo que declara).
  const k = a.tipo === 'estandarte' ? al : l;
  informe[s.clave] = {triangulos: triangulos(pieza), mallas, caja: [t.x * k, t.y * k, t.z * k].map((v) => Math.round(v * 10) / 10)};
  if (s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    const [, base, clase] = a.nombre.match(/^(.*?)\s*\((.*)\)$/) ?? [null, a.nombre, ''];
    const m = (x: number) => x.toLocaleString('es-ES', {maximumFractionDigits: 1});
    div.innerHTML = `${base}${clase ? `<small>${clase}</small>` : ''}<small>${a.epoca} · ${m(l)} × ${m(an)} × ${m(al)} m</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, p: new THREE.Vector3(s.x, s.y, 0), pieza});
  }
}
if (hoja) {
  const t = document.createElement('div');
  t.id = 'titulo';
  const titulos: Record<string, string> = {tierra: 'Ejércitos de época · tierra', mar: 'Ejércitos de época · barcos',
    bandos: 'Ejércitos de época · color del bando', estandartes: 'Estandartes de época'};
  t.innerHTML = `${titulos[vista] ?? vista}<span>Modelos 3D procedurales · Electric Eye (cada pieza escalada a su celda; medidas reales en el rótulo)</span>`;
  contenedor.appendChild(t);
}

renderer.render(escena, camara);
for (const {div, p, pieza} of rotulos) {
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
    const v = new THREE.Vector3(x, y, 0).project(camara);
    abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
  }
  const c = p.clone().project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo - 4}px`;
}
// Rótulos sin montarse: un barco largo deja su rótulo bajo el del vecino (hoja ejercitos-mar, 20-10). De arriba abajo,
// cada uno que pisa a otro ya colocado baja justo por debajo de él (con 4 px de aire), y se repite hasta que nada se pisa.
const puestos: DOMRect[] = [];
for (const {div} of [...rotulos].sort((a, b) => a.div.getBoundingClientRect().top - b.div.getBoundingClientRect().top)) {
  for (let n = 0; n < 20; n++) {
    const r = div.getBoundingClientRect();
    const choca = puestos.find((q) => r.left < q.right + 4 && r.right > q.left - 4 && r.top < q.bottom + 4 && r.bottom > q.top - 4);
    if (!choca) break;
    div.style.top = `${parseFloat(div.style.top) + (choca.bottom + 4 - r.top)}px`;
  }
  puestos.push(div.getBoundingClientRect());
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
