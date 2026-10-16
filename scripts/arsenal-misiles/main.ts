// Banco de pruebas del arsenal de misiles, lanzadores y defensa antiaérea: las piezas sobre el suelo de atlas (tierra
// beis, mar azul al fondo) en vista 3/4, con sol cálido con sombras, relleno frío, contraluz y entorno PMREM.
// Vistas: ?vista=catalogo (por defecto) | s400 | patriot | hwasong | iran | paises. La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_MISILES, triangulosMisiles} from '../../src/armas-misiles';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'catalogo';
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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({map: t, roughness: 0.95}));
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
cs.left = -6;
cs.right = 6;
cs.top = 6;
cs.bottom = -6;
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
  SAU: 'Arabia Saudí', TUR: 'Turquía', KOR: 'Corea del Sur', ESP: 'España'};

if (vista === 'catalogo') {
  const filas = [
    ['shahab-3-tel', 'iskander', 's-400', 'hq-9', 'arrow-3'],
    ['radar-92n6', 'patriot', 'radar-patriot', 'thaad'],
    ['hwasong-17-tel', 'df-41', 'fateh-110-tel', 'himars'],
    ['tomahawk', 'kalibr', 'kinzhal', 'df-21d', 'fateh-110', 'hwasong-17', 'brahmos', 'taurus'],
  ];
  const giros: Record<string, number> = {};
  filas.forEach((f, i) => f.forEach((clave, j) => {
    const n = f.length;
    const misil = i === 3;
    const paso = misil ? 1.16 : i === 2 ? [2.35, 2.35, 1.95][j - 1] ?? 0 : 2.0;
    const x = i === 2 ? [-2.9, -0.35, 1.9, 3.55][j] : (j - (n - 1) / 2) * paso;
    const y = [3.05, 1.2, -0.65, -2.3][i];
    // Vehículos: tamaño según la raíz del largo real (el HIMARS no sale como el Hwasong-17, ni la mitad de él).
    const esc = misil ? 0.92 : 1.42 * Math.sqrt(ARMAS_MISILES[clave].metros[0] / 14);
    sitios.push({clave, x, y, esc, giro: giros[clave] ?? (misil ? Math.PI / 2 + 0.35 : -Math.PI / 2 - 0.5), z: misil ? 0.14 : 0, rotulo: true});
  }));
  camara.position.set(0.0, -8.3, 6.9);
  objetivo = new THREE.Vector3(0, 0.3, 0.2);
  camara.fov = 35;
} else if (vista === 's400') {
  sitios = [{clave: 's-400', x: -0.55, y: 0.25, esc: 2.4, giro: -Math.PI / 2 - 0.55}, {clave: 'radar-92n6', x: 1.25, y: 0.95, esc: 2.3, giro: -Math.PI / 2 - 0.95}];
  camara.position.set(0.7, -4.1, 2.4);
  objetivo = new THREE.Vector3(0.25, 0.45, 0.55);
} else if (vista === 'patriot') {
  sitios = [{clave: 'patriot', x: -0.5, y: 0.0, esc: 3.0, giro: -Math.PI / 2 - 0.45},
    {clave: 'radar-patriot', x: 1.4, y: 1.15, esc: 2.7, giro: -Math.PI / 2 - 0.9},
    {clave: 'patriot', x: -1.2, y: 1.8, esc: 3.0, giro: -Math.PI / 2 - 0.25, pais: 'DEU'}];
  camara.position.set(0.6, -4.3, 2.5);
  objetivo = new THREE.Vector3(0.1, 0.55, 0.35);
} else if (vista === 'hwasong') {
  sitios = [{clave: 'hwasong-17-tel', x: 0.0, y: -0.1, esc: 3.4, giro: -Math.PI / 2 - 0.38}, {clave: 'df-41', x: 0.4, y: 1.5, esc: 2.7, giro: -Math.PI / 2 - 0.38},
    {clave: 'hwasong-17', x: -1.2, y: 1.5, esc: 1.8, giro: Math.PI / 2 - 0.3, z: 0.9}];
  camara.position.set(0.9, -4.0, 2.2);
  objetivo = new THREE.Vector3(0.1, 0.45, 0.3);
} else if (vista === 'iran') {
  sitios = [{clave: 'shahab-3-tel', x: -0.75, y: 0.5, esc: 2.4, giro: -Math.PI / 2 - 0.55}, {clave: 'fateh-110-tel', x: 1.05, y: -0.1, esc: 1.5, giro: -Math.PI / 2 - 0.75},
    {clave: 'fateh-110', x: 0.35, y: 2.1, esc: 0.9, giro: Math.PI / 2 - 0.4, z: 1.5}];
  camara.position.set(0.6, -4.3, 2.6);
  objetivo = new THREE.Vector3(0.1, 0.45, 0.7);
} else if (vista === 'paises') {
  // Un mismo lanzador con la pintura de cada usuario.
  const ps = ['USA', 'POL', 'UKR', 'AUS', 'TWN', 'SGP'];
  sitios = ps.map((pais, i) => ({clave: 'himars', x: ((i % 3) - 1) * 1.5, y: i < 3 ? 0.9 : -0.35, esc: 1.1, giro: -Math.PI / 2 - 0.6, pais, rotulo: true}));
  camara.position.set(0.0, -3.9, 2.6);
  objetivo = new THREE.Vector3(0, 0.25, 0.2);
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

const informe: Record<string, {triangulos: number; metros: number[]; mallas: number}> = {};
const rotulos: {div: HTMLDivElement; pieza: THREE.Object3D}[] = [];
for (const s of sitios) {
  const arma = ARMAS_MISILES[s.clave];
  const pieza = arma.crear(s.pais);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro ?? 0;
  pieza.position.set(s.x, s.y, s.z ?? 0.002);
  escena.add(pieza);
  let mallas = 0;
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) mallas++;
  });
  informe[s.clave] = {triangulos: triangulosMisiles(pieza), metros: pieza.userData.metros, mallas};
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
  t.innerHTML = 'Arsenal · misiles, lanzadores y defensa antiaérea<span>Modelos 3D procedurales · Electric Eye</span>';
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
