// Banco de pruebas del arsenal naval por país (src/armas-navales-paises.ts): buques y submarinos sobre un mar de atlas
// (#A9C2CC) en vista 3/4, con sol cálido y sombras, relleno frío, contraluz y entorno PMREM (RoomEnvironment). La
// captura la hace capturar.mjs.
// Vistas: ?vista=catalogo | ford | arleigh-burke-iii | juan-carlos-i | submarinos | pieza:clave:PAIS (primer plano suelto).
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_NAVALES_PAISES as ARMAS} from '../../src/armas-navales-paises';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'catalogo';
const W = vista === 'catalogo' ? 2560 : 1920;
const H = vista === 'catalogo' ? 1500 : 1080;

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
  KOR: 'Corea del Sur', ISR: 'Israel', IRN: 'Irán', IND: 'India', TUR: 'Turquía', AUS: 'Australia', PRK: 'Corea del Norte', EGY: 'Egipto',
  DEU: 'Alemania', USA: 'EE. UU.', PAK: 'Pakistán', BRA: 'Brasil', ESP: 'España', SWE: 'Suecia', TWN: 'Taiwán', SAU: 'Arabia Saudí',
  CAN: 'Canadá', VNM: 'Vietnam', IDN: 'Indonesia', THA: 'Tailandia', DZA: 'Argelia', UKR: 'Ucrania', NLD: 'Países Bajos'};

type Sitio = {clave: string; pais?: string; x: number; y: number; esc: number; giro?: number; rotulo?: boolean};
let sitios: Sitio[] = [];
let objetivo = new THREE.Vector3();
const giroDiag = -0.35; // proa hacia la derecha y algo hacia el fondo

if (vista === 'catalogo') {
  // Por filas: portaaviones y asalto al fondo, destructores y fragatas, fragatas ligeras y corbetas, submarinos delante.
  const filas: [string[], number, number][] = [
    [['ford', 'cavour', 'juan-carlos-i', 'canberra-lhd', 'gamal-abdel-nasser', 'chakri-naruebet'], 2.15, 2.25],
    [['arleigh-burke-iii', 'visakhapatnam', 'alvaro-de-bazan', 'tughril', 'halifax', 'al-riyadh'], 1.75, 2.1],
    [['meko-a200', 'tamandare', 'martadinata', 'gepard-39', 'milgem-ada', 'visby', 'tuo-chiang'], 1.35, 1.8],
    [['ohio', 'columbia', 'arihant', 's-80', 'taigei', 'kss-iii', 'collins'], 1.25, 1.8],
    [['riachuelo', 'hai-kun', 'dolphin', 'gotland', 'submarino-ghadir', 'enjambre-irgc', 'magura-v5'], 1.05, 1.8],
  ];
  // El país de cada pieza para la hoja: el primer usuario (el de su pintura por defecto).
  let yFila = 4.6;
  for (const [claves, esc, paso] of filas) {
    const presentes = claves.filter((k) => ARMAS[k]);
    presentes.forEach((clave, i) => sitios.push({clave, x: (i - (presentes.length - 1) / 2) * paso, y: yFila, esc, giro: giroDiag, rotulo: true}));
    yFila -= esc * 0.5 + 0.95;
  }
  camara.fov = 30;
  camara.position.set(0, -12.0, 9.9);
  objetivo = new THREE.Vector3(0, 0.35, 0);
} else if (vista.startsWith('pieza:')) {
  const [, clave, pais] = vista.split(':');
  sitios = [{clave, pais, x: 0, y: 0, esc: 3, giro: -0.6}];
  camara.position.set(1.6, -3.1, vista.endsWith(':sinmar') ? 0.15 : 1.25);
  objetivo = new THREE.Vector3(0, 0, 0.1);
} else if (vista.startsWith('cenital:')) {
  // Cenital casi vertical, proa a la derecha: la cubierta de vuelo con sus ascensores y marcas.
  const [, clave, pais] = vista.split(':');
  sitios = [{clave, pais, x: 0, y: 0, esc: 3, giro: 0}];
  camara.up.set(0, 1, 0);
  camara.position.set(0, -0.5, 3.9);
  objetivo = new THREE.Vector3(0, 0, 0);
} else if (vista.startsWith('popa:')) {
  // Popa desde la aleta de babor, de cerca: la enseña en su asta (vaina junto al asta, paño hacia popa).
  const [, clave, pais] = vista.split(':');
  sitios = [{clave, pais, x: 0, y: 0, esc: 3, giro: 0}];
  camara.fov = 20;
  camara.position.set(-0.75, 0.95, 0.32);
  objetivo = new THREE.Vector3(-1.38, 0, 0.1);
} else if (vista === 'ford') {
  // Desde la aleta de estribor: la isla, los ascensores de borde y la boca del hangar quedan de cara.
  sitios = [{clave: 'ford', x: 0, y: 0, esc: 3.3, giro: -0.4}];
  camara.position.set(3.4, 0.1, 1.05);
  objetivo = new THREE.Vector3(0.05, 0.05, 0.1);
} else if (vista === 'arleigh-burke-iii') {
  // Desde la amura de babor, a 3/4 y algo elevada.
  sitios = [{clave: 'arleigh-burke-iii', x: 0, y: 0, esc: 3.4, giro: -0.62}];
  camara.position.set(3.3, -0.85, 1.35);
  objetivo = new THREE.Vector3(0.1, -0.02, 0.14);
} else if (vista === 'burke-perfil') {
  // Perfil de babor, casi a ras: la silueta que tiene que leerse como un Burke.
  sitios = [{clave: 'arleigh-burke-iii', x: 0, y: 0, esc: 3.4, giro: -0.62}];
  camara.position.set(3.05, 4.3, 0.42);
  objetivo = new THREE.Vector3(0, 0, 0.2);
} else if (vista === 'juan-carlos-i') {
  sitios = [{clave: 'juan-carlos-i', x: 0, y: 0, esc: 3.3, giro: -0.4}];
  camara.position.set(2.3, -2.5, 0.8);
  objetivo = new THREE.Vector3(0.1, 0.05, 0.1);
} else if (vista === 'submarinos') {
  // Cinco submarinos convencionales y nucleares en fila, de amura: se leen las colas en X frente a las de cruz.
  const claves = ['ohio', 'taigei', 's-80', 'kss-iii', 'dolphin'];
  claves.forEach((clave, i) => sitios.push({clave, x: (i % 2) * 0.25 - 0.1, y: (2 - i) * 0.42, esc: 1.5, giro: -0.12, rotulo: true}));
  camara.position.set(0.5, -3.3, 1.9);
  objetivo = new THREE.Vector3(0.05, 0.05, 0);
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
  const arma = ARMAS[s.clave];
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
    // Origen (astillero o diseño) y, si no lo usa él, el país que lo opera.
    const nombre = (i: string) => NOMBRES_PAIS[i] ?? i;
    const usuario = arma.paises.includes(arma.origen) ? '' : ` → ${nombre(arma.paises[0])}`;
    const origen = nombre(arma.origen) + usuario;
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
  t.innerHTML = 'Arsenal naval por país · segunda tanda<span>Modelos 3D procedurales · Electric Eye (no a escala: cada pieza normalizada a su eslora)</span>';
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
  if (vista === 'submarinos') {
    // En la fila de submarinos el rótulo va a la derecha de la proa, a su altura.
    let derecha = -Infinity;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
      derecha = Math.max(derecha, ((new THREE.Vector3(x, y, 0).project(camara).x + 1) / 2) * W);
    }
    const proa = new THREE.Vector3(bb.max.x, (bb.min.y + bb.max.y) / 2, 0).project(camara);
    div.style.left = `${derecha + 140}px`;
    div.style.top = `${((1 - proa.y) / 2) * H - 26}px`;
  }
}
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
