// Banco de pruebas del arsenal naval: buques y submarinos sobre un mar de atlas (#A9C2CC) en vista 3/4, con sol cálido
// y sombras, relleno frío, contraluz y entorno PMREM (RoomEnvironment). La captura la hace capturar.mjs.
// Vistas: ?vista=catalogo | type-055 | kuznetsov | queen-elizabeth | sejong | pieza:clave:PAIS (primer plano suelto).
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_BUQUES} from '../../src/armas-buques';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'catalogo';
const W = 1920;
const H = 1080;

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const contenedor = document.getElementById('lienzo')!;
contenedor.appendChild(renderer.domElement);

const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.5;
escena.background = new THREE.Color('#A9C2CC');

// Mar de atlas: azul grisáceo liso con un rizado muy leve (no compite con las piezas).
const mar = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#A9C2CC';
  c.fillRect(0, 0, 1024, 1024);
  let s = 777;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,90,110,0.04)';
    c.fillRect(r() * 1024, r() * 1024, 6 + r() * 18, 1 + r() * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({map: t, color: '#B4CCD5'}));
  m.receiveShadow = true;
  return m;
})();
if (!vista.endsWith(':sinmar')) escena.add(mar);

const sol = new THREE.DirectionalLight('#FFE2BC', 2.8);
sol.position.set(-6, -5, 8);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 2;
sol.shadow.bias = -0.0003;
sol.shadow.normalBias = 0.004;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = cs.bottom = -7;
cs.right = cs.top = 7;
cs.near = 1;
cs.far = 40;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight('#BFD6FF', 0.45);
relleno.position.set(8, 6, 5);
escena.add(relleno);
const contraluz = new THREE.DirectionalLight('#D6E6FF', 1.4);
contraluz.position.set(3, 12, 3);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight('#EAF2FF', '#6E8794', 0.25));

const camara = new THREE.PerspectiveCamera(30, W / H, 0.02, 200);
camara.up.set(0, 0, 1);

const NOMBRES_PAIS: Record<string, string> = {CHN: 'China', RUS: 'Rusia', GBR: 'Reino Unido', FRA: 'Francia', ITA: 'Italia', JPN: 'Japón',
  KOR: 'Corea del Sur', ISR: 'Israel', IRN: 'Irán', IND: 'India', TUR: 'Turquía', AUS: 'Australia', PRK: 'Corea del Norte', EGY: 'Egipto', DEU: 'Alemania'};

type Sitio = {clave: string; pais?: string; x: number; y: number; esc: number; giro?: number; rotulo?: boolean};
let sitios: Sitio[] = [];
let objetivo = new THREE.Vector3();
const giroDiag = -0.35; // proa hacia la derecha y algo hacia el fondo

if (vista === 'catalogo') {
  // Por filas: portaaviones al fondo (más grandes), destructores y fragatas en medio, submarinos delante.
  const filas: [string[], number, number][] = [
    [['fujian', 'kuznetsov', 'queen-elizabeth', 'charles-de-gaulle'], 2.25, 2.05],
    [['vikrant', 'kaga', 'anadolu', 'type-055', 'type-052d'], 1.85, 1.75],
    [['maya', 'sejong', 'hobart', 'gorshkov', 'fremm'], 1.55, 1.75],
    [['saar-6', 'jamaran', 'borei', 'type-094', 'astute', 'kilo', 'sinpo'], 1.1, 1.36],
  ];
  let yFila = 3.35;
  for (const [claves, esc, paso] of filas) {
    const presentes = claves.filter((k) => ARMAS_BUQUES[k]);
    presentes.forEach((clave, i) => sitios.push({clave, x: (i - (presentes.length - 1) / 2) * paso, y: yFila, esc, giro: giroDiag, rotulo: true}));
    yFila -= esc * 0.62 + 0.92;
  }
  camara.fov = 30;
  camara.position.set(0, -10.6, 8.2);
  objetivo = new THREE.Vector3(0, -0.25, 0);
} else if (vista.startsWith('pieza:')) {
  const [, clave, pais] = vista.split(':');
  sitios = [{clave, pais, x: 0, y: 0, esc: 3, giro: -0.6}];
  camara.position.set(1.6, -3.1, vista.endsWith(':sinmar') ? 0.15 : 1.25);
  objetivo = new THREE.Vector3(0, 0, 0.1);
} else if (vista === 'type-055') {
  sitios = [{clave: 'type-055', x: 0, y: 0, esc: 3.4, giro: -0.62}];
  camara.position.set(1.7, -2.6, 1.0);
  objetivo = new THREE.Vector3(0.1, 0.05, 0.12);
} else if (vista === 'kuznetsov') {
  // Más baja que el resto, desde la amura de estribor: así se lee el perfil de la rampa de salto.
  sitios = [{clave: 'kuznetsov', x: 0, y: 0, esc: 3.3, giro: -0.4}];
  camara.position.set(2.3, -2.5, 0.75);
  objetivo = new THREE.Vector3(0.1, 0.05, 0.1);
} else if (vista === 'queen-elizabeth') {
  sitios = [{clave: 'queen-elizabeth', x: 0, y: 0, esc: 3.3, giro: -0.4}];
  camara.position.set(2.3, -2.5, 0.85);
  objetivo = new THREE.Vector3(0.05, 0.05, 0.1);
} else if (vista === 'sejong') {
  sitios = [{clave: 'sejong', x: 0, y: 0, esc: 3.4, giro: -0.62}];
  camara.position.set(1.7, -2.6, 1.0);
  objetivo = new THREE.Vector3(0.1, 0.05, 0.12);
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

const triangulos = (pieza: THREE.Object3D) => {
  let n = 0;
  pieza.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    n += (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
  });
  return Math.round(n);
};

const informe: Record<string, {triangulos: number; metros: number[]; mallas: number}> = {};
const rotulos: {div: HTMLDivElement; p: THREE.Vector3; pieza: THREE.Object3D}[] = [];
for (const s of sitios) {
  const arma = ARMAS_BUQUES[s.clave];
  if (!arma) continue;
  const pieza = arma.crear(s.pais);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = (s.giro ?? 0) - Math.PI / 2;
  pieza.position.set(s.x, s.y, 0);
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.sinSombra) o.castShadow = o.receiveShadow = true;
  });
  escena.add(pieza);
  let mallas = 0;
  pieza.traverse((o) => { if ((o as THREE.Mesh).isMesh) mallas++; });
  informe[s.clave] = {triangulos: triangulos(pieza), metros: arma.metros, mallas};
  if (s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    const origen = NOMBRES_PAIS[arma.origen] ?? arma.origen;
    // Nombre en la primera línea; el tipo (lo que va entre paréntesis) baja a la segunda para que no se pisen los rótulos.
    const [, base, clase] = arma.nombre.match(/^(.*?)\s*\((.*)\)$/) ?? [null, arma.nombre, ''];
    div.innerHTML = `${base}${clase ? `<small>${clase}</small>` : ''}<small>${origen} · ${arma.metros[0]} m</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, p: new THREE.Vector3(s.x, s.y, 0), pieza});
  }
}
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal naval · buques y submarinos<span>Modelos 3D procedurales · Electric Eye (no a escala entre filas)</span>';
  contenedor.appendChild(t);
}

renderer.render(escena, camara);

for (const {div, p, pieza} of rotulos) {
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
    const v = new THREE.Vector3(x, y, 0).project(camara);
    abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
  }
  const c = p.clone().project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo - 6}px`;
}
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
