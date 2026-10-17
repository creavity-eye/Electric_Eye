// Banco de pruebas de los misiles emblemáticos por país (src/armas-misiles-paises.ts): las piezas sobre el suelo de
// atlas (tierra beis, mar azul al fondo) en vista 3/4, con sol cálido con sombras, relleno frío, contraluz y entorno PMREM.
// Vistas: ?vista=catalogo (por defecto) | tel | silo | iran | paises. La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_MISILES_PAISES as ARMAS, triangulosMisilesPaises as triangulos} from '../../src/armas-misiles-paises';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'catalogo';
const W = Number(params.get('w') ?? (vista === 'catalogo' ? 2560 : 1920));
const H = Number(params.get('h') ?? (vista === 'catalogo' ? 1440 : 1080));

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
escena.environmentIntensity = 0.42;
escena.background = new THREE.Color('#CFC6B4');

// Suelo de atlas: tierra beis con grano de papel y mar al fondo.
const suelo = (() => {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 2048;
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
  for (let x = 2048; x >= 0; x -= 16) c.lineTo(x, 640 + Math.sin(x / 140) * 40 + Math.sin(x / 47) * 12);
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

const sol = new THREE.DirectionalLight('#FFDDB0', 3.4);
sol.position.set(-7, -6, 9);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.01;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = -9;
cs.right = 9;
cs.top = 9;
cs.bottom = -9;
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

type Sitio = {clave: string; x: number; y: number; esc: number; giro?: number; pais?: string; z?: number; rotulo?: boolean};
let sitios: Sitio[] = [];
let objetivo = new THREE.Vector3();
const NOMBRE_PAIS: Record<string, string> = {RUS: 'Rusia', CHN: 'China', USA: 'EE. UU.', ISR: 'Israel', IRN: 'Irán', PRK: 'Corea del Norte',
  IND: 'India', DEU: 'Alemania', POL: 'Polonia', UKR: 'Ucrania', AUS: 'Australia', TWN: 'Taiwán', SGP: 'Singapur', JPN: 'Japón',
  SAU: 'Arabia Saudí', TUR: 'Turquía', KOR: 'Corea del Sur', ESP: 'España', PAK: 'Pakistán', GBR: 'R. Unido / Francia', FRA: 'Francia',
  NOR: 'Noruega'};

/** Fila de piezas repartidas entre x0 y x1 a la altura y; los misiles, tumbados en diagonal y algo levantados. */
const fila = (claves: string[], y: number, x0: number, x1: number, o: {esc: (m: number) => number; giro: number; z?: number; dx?: number[]}) =>
  claves.forEach((clave, j) => {
    const n = claves.length;
    const x = (o.dx?.[j] ?? 0) + (n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * j) / (n - 1));
    sitios.push({clave, x, y, esc: o.esc(ARMAS[clave].metros[0]), giro: o.giro, z: o.z, rotulo: true});
  });

if (vista === 'catalogo') {
  const vehiculo = (m: number) => 1.5 * Math.sqrt(m / 14);
  const misil = (m: number) => 0.7 * Math.pow(m / 8, 0.42);
  const g = {esc: vehiculo, giro: -Math.PI / 2 - 0.5};
  const gm = (z: number) => ({esc: misil, giro: Math.PI / 2 + 0.5, z});
  fila(['yars-tel', 'shaheen-3-tel', 'agni-5-tel', 'hyunmoo-5-tel', 'dark-eagle-tel'], 5.3, -6.0, 6.0, g);
  fila(['minuteman-3-silo', 'df-17-tel', 'kn-23-tel', 'neptune-lanzador', 'hsiung-feng-3-lanzador', 'tayfun-tel'], 2.35, -6.5, 6.5, g);
  // El silo (22 × 15 m de recinto) a menor escala y algo atrás: su rótulo no debe montarse en la fila de misiles.
  const silo = sitios.find((s) => s.clave === 'minuteman-3-silo')!;
  silo.esc = 1.25;
  silo.y += 0.45;
  silo.x += 0.3;
  fila(['sarmat', 'df-5c', 'yars', 'minuteman-3', 'sentinel', 'shaheen-3', 'sejjil', 'agni-5', 'hyunmoo-5'], -0.2, -6.8, 6.8, gm(0.2));
  fila(['jericho-3', 'emad', 'khorramshahr-4', 'fattah-1', 'df-17', 'dark-eagle', 'zircon', 'yj-21', 'type-12-mejorado'], -1.75, -6.8, 6.8, gm(0.16));
  fila(['prithvi-2', 'kn-23', 'paveh', 'kh-101', 'tayfun', 'sm-6', 'babur', 'hsiung-feng-3'], -3.2, -6.4, 6.4, gm(0.13));
  fila(['exocet', 'storm-shadow', 'neptune', 'jassm-er', 'atacms', 'prsm', 'nsm', 'harpoon'], -4.55, -6.4, 6.4, gm(0.12));
  camara.position.set(0.0, -12.2, 9.4);
  objetivo = new THREE.Vector3(0, 0.05, 0.2);
  camara.fov = 37;
} else if (vista === 'tel') {
  sitios = [{clave: 'yars-tel', x: -0.2, y: 1.6, esc: 3.2, giro: -Math.PI / 2 - 0.42}, {clave: 'shaheen-3-tel', x: 0.25, y: 0.0, esc: 3.3, giro: -Math.PI / 2 - 0.42},
    {clave: 'kn-23-tel', x: -1.55, y: -0.6, esc: 1.6, giro: -Math.PI / 2 - 0.42}];
  camara.position.set(0.9, -4.6, 2.5);
  objetivo = new THREE.Vector3(0.1, 0.6, 0.3);
} else if (vista === 'silo') {
  sitios = [{clave: 'minuteman-3-silo', x: -1.0, y: 1.0, esc: 2.5, giro: -0.35}, {clave: 'dark-eagle-tel', x: 0.85, y: 0.15, esc: 2.4, giro: -Math.PI / 2 - 0.65}];
  camara.position.set(0.3, -4.9, 3.0);
  objetivo = new THREE.Vector3(0.0, 0.55, 0.85);
} else if (vista === 'iran') {
  const ms: [string, number, number][] = [['sejjil', -1.6, 1.55], ['emad', 0.0, 1.55], ['khorramshahr-4', 1.6, 1.55], ['fattah-1', -0.85, -0.25], ['paveh', 0.95, -0.25]];
  sitios = ms.map(([clave, x, y]) => ({clave, x, y, esc: 1.3 * Math.pow(ARMAS[clave].metros[0] / 15, 0.5), giro: Math.PI / 2 + 0.3, z: 0.4, rotulo: true}));
  camara.position.set(0.0, -4.1, 2.4);
  objetivo = new THREE.Vector3(0, 0.55, 0.4);
} else if (vista === 'revision') {
  // Revisión de cerca: ?vista=revision&claves=a,b,c (rejilla de tres columnas, vista lateral 3/4).
  const cs = (params.get('claves') ?? '').split(',').filter((c) => ARMAS[c]);
  cs.forEach((clave, i) => sitios.push({clave, x: ((i % 3) - 1) * 2.3, y: 1.6 - Math.floor(i / 3) * 1.5, esc: 2.0, giro: ARMAS[clave].tipo === 'misil' ? Math.PI / 2 + 0.35 : -Math.PI / 2 - 0.45,
    z: ARMAS[clave].tipo === 'misil' ? 0.3 : 0, rotulo: true}));
  camara.position.set(0, -6.2, 3.6);
  objetivo = new THREE.Vector3(0, 0.6, 0.2);
} else if (vista === 'paises') {
  const ps = ['NOR', 'POL', 'USA', 'ESP', 'AUS', 'DEU'];
  sitios = ps.map((pais, i) => ({clave: 'neptune-lanzador', x: ((i % 3) - 1) * 1.5, y: i < 3 ? 0.9 : -0.35, esc: 1.1, giro: -Math.PI / 2 - 0.6, pais, rotulo: true}));
  camara.position.set(0.0, -3.9, 2.6);
  objetivo = new THREE.Vector3(0, 0.25, 0.2);
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

const informe: Record<string, {triangulos: number; metros: number[]; mallas: number}> = {};
const rotulos: {div: HTMLDivElement; pieza: THREE.Object3D}[] = [];
for (const s of sitios) {
  const arma = ARMAS[s.clave];
  const pieza = arma.crear(s.pais);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro ?? 0;
  pieza.position.set(s.x, s.y, s.z ?? 0.002);
  escena.add(pieza);
  let mallas = 0;
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) mallas++;
  });
  informe[s.clave] = {triangulos: triangulos(pieza), metros: pieza.userData.metros, mallas};
  if (s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    const pais = s.pais ?? arma.origen;
    const [modelo, clase] = arma.nombre.replace(')', '').split(' (');
    div.innerHTML = vista === 'paises' ? `${NOMBRE_PAIS[pais] ?? pais}<small>${modelo}</small>`
      : `${modelo}<small>${clase ? clase + ' · ' : ''}${NOMBRE_PAIS[arma.origen] ?? arma.origen}</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, pieza});
  }
}
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal · misiles emblemáticos de cada país<span>Modelos 3D procedurales · Electric Eye · cotas publicadas o estimadas (≈) en src/armas-misiles-paises.ts</span>';
  contenedor.appendChild(t);
}

renderer.render(escena, camara);

// Rótulo bajo la huella proyectada de cada pieza (sobre el suelo, aunque la pieza vuele).
for (const {div, pieza} of rotulos) {
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
    const v = new THREE.Vector3(x, y, 0).project(camara);
    abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
  }
  const c = new THREE.Vector3(pieza.position.x, pieza.position.y, 0).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 2}px`;
}
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
