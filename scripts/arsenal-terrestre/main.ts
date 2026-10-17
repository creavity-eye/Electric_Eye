// Banco de pruebas de las armas terrestres por país (src/armas-terrestres-paises.ts): todas las piezas sobre el suelo de atlas beis, vista 3/4, sol
// cálido con sombras, relleno frío, contraluz y entorno PMREM. La captura la hace capturar.mjs.
// Vistas: ?vista=catalogo (hoja completa) | detalle&piezas=a,b&paises=X,Y (primer plano) | uno&pieza=a&pais=X&giro=…
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {triangulosBlindado} from '../../src/armas-blindados';
import {ARMAS_TERRESTRES_PAISES as ARMAS_BLINDADOS} from '../../src/armas-terrestres-paises';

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
escena.environmentIntensity = 0.5;
escena.background = new THREE.Color('#CFC6B4');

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
sol.shadow.bias = -0.0003;
sol.shadow.normalBias = 0.006;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = -7;
cs.right = 7;
cs.top = 7;
cs.bottom = -7;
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

const camara = new THREE.PerspectiveCamera(30, W / H, 0.02, 200);
camara.up.set(0, 0, 1);

const NOMBRE_PAIS: Record<string, string> = {DEU: 'Alemania', RUS: 'Rusia', CHN: 'China', KOR: 'Corea del Sur', ISR: 'Israel',
  FRA: 'Francia', GBR: 'Reino Unido', JPN: 'Japón', TUR: 'Turquía', IND: 'India', PRK: 'Corea del Norte', IRN: 'Irán',
  USA: 'EE. UU.', POL: 'Polonia', PAK: 'Pakistán', ITA: 'Italia', SWE: 'Suecia', BRA: 'Brasil', IDN: 'Indonesia', CAN: 'Canadá',
  TWN: 'Taiwán', ESP: 'España', UKR: 'Ucrania', ARE: 'Emiratos', SAU: 'Arabia Saudí', EGY: 'Egipto', DZA: 'Argelia'};

type Sitio = {clave: string; pais?: string; x: number; y: number; esc: number; giro: number};
let sitios: Sitio[] = [];
const claves = Object.keys(ARMAS_BLINDADOS);
if (vista === 'catalogo') {
  const cols = 8;
  const filas = Math.ceil(claves.length / cols);
  sitios = claves.map((clave, i) => {
    const f = Math.floor(i / cols);
    const c = i % cols;
    // A escala real entre sí (1,4 unidades = 11 m).
    return {clave, x: (c - (cols - 1) / 2) * 1.42, y: (filas - 1) / 2 * 1.72 - f * 1.72, esc: 1.25 * ARMAS_BLINDADOS[clave].metros[0] / 11,
      giro: -2.3};
  });
  camara.fov = 30;
  camara.position.set(0.17, -9.3, 11.2);
  camara.lookAt(0.1, -0.55, 0);
} else if (vista === 'detalle') {
  const ps = (params.get('piezas') ?? claves[0]).split(',');
  const pa = (params.get('paises') ?? '').split(',');
  const n = ps.length;
  sitios = ps.map((clave, i) => ({clave, pais: pa[i] || undefined, x: (i - (n - 1) / 2) * 2.0, y: i % 2 ? 0.5 : 0, esc: 1.7,
    giro: Number(params.get('giro') ?? -2.2) + (i % 2 ? 0.5 : 0)}));
  camara.fov = 26;
  const d = Number(params.get('dist') ?? 1) * (n > 1 ? 0.55 + n * 0.32 : 0.8);
  camara.position.set(1.2 * d, -3.6 * d, 2.1 * d);
  camara.lookAt(0, 0.2, 0.25);
} else {
  sitios = [{clave: params.get('pieza') ?? claves[0], pais: params.get('pais') ?? undefined, x: 0, y: 0, esc: 2,
    giro: Number(params.get('giro') ?? -2.3)}];
  camara.fov = 26;
  const el = Number(params.get('elev') ?? 0.5);
  const d = 4.6 * Number(params.get('dist') ?? 1);
  camara.position.set(0.6, -d * Math.cos(el), d * Math.sin(el));
  camara.lookAt(0, 0, 0.3);
}
camara.updateProjectionMatrix();

const informe: Record<string, {triangulos: number; metros: number[]}> = {};
const rotulos: {div: HTMLDivElement; pieza: THREE.Object3D; x: number; y: number}[] = [];
for (const s of sitios) {
  const arma = ARMAS_BLINDADOS[s.clave];
  const pieza = arma.crear(s.pais);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro;
  pieza.position.set(s.x, s.y, 0.002);
  escena.add(pieza);
  informe[s.clave] = {triangulos: triangulosBlindado(pieza), metros: pieza.userData.metros};
  if (params.get('desglose')) {
    const por = new Map<string, number>();
    pieza.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh) return;
      const t = (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3 * (m.isInstancedMesh ? m.count : 1);
      const k = `${m.geometry.type}|${(m.material as THREE.Material).type}${m.isInstancedMesh ? '|inst' + m.count : ''}`;
      por.set(k, (por.get(k) ?? 0) + t);
    });
    (informe[s.clave] as Record<string, unknown>).desglose = [...por].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }
  if (vista === 'catalogo') {
    const div = document.createElement('div');
    div.className = 'rotulo';
    div.innerHTML = `${arma.nombre.replace(/ \(.*\)$/, '')}<small>${NOMBRE_PAIS[arma.origen] ?? arma.origen}</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, pieza, x: s.x, y: s.y});
  }
}
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal · armas terrestres por país<span>Carros, blindados, obuses y lanzacohetes propios de cada ejército · Modelos 3D procedurales · Electric Eye</span>';
  contenedor.appendChild(t);
}
renderer.render(escena, camara);
for (const {div, pieza, x, y} of rotulos) {
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const bx of [bb.min.x, bb.max.x]) for (const by of [bb.min.y, bb.max.y]) {
    const v = new THREE.Vector3(bx, by, 0).project(camara);
    abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
  }
  const c = new THREE.Vector3(x, y, 0).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 2}px`;
}
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
