// Banco de pruebas del arsenal aéreo oriental (Rusia, China y otros): las piezas en vuelo bajo sobre un suelo de atlas
// beis, con sombra, luz cálida de sol, relleno frío, contraluz y entorno PMREM.
// Vistas: ?vista=catalogo (por defecto) | su57 | j20 | mig29 | tu160 | pieza&clave=…&pais=…
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_AVIONES_ORIENTE, triangulosArma} from '../../src/armas-aviones-oriente';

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

// Suelo de atlas beis con grano de papel y un poco de mar al fondo.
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
escena.add(new THREE.HemisphereLight('#EAF2FF', '#8C7E66', 0.3));

const camara = new THREE.PerspectiveCamera(30, W / H, 0.05, 200);
camara.up.set(0, 0, 1);

const NOMBRE_PAIS: Record<string, string> = {USA: 'EE. UU.', RUS: 'Rusia', CHN: 'China', IND: 'India', IRN: 'Irán', PAK: 'Pakistán', PRK: 'Corea del Norte',
  POL: 'Polonia', UKR: 'Ucrania', EGY: 'Egipto', DZA: 'Argelia', VNM: 'Vietnam', IDN: 'Indonesia', MYS: 'Malasia'};

type Sitio = {clave: string; x: number; y: number; z?: number; esc: number; giro?: number; pais?: string; rotulo?: string; alabeo?: number};
let sitios: Sitio[] = [];
let objetivo = new THREE.Vector3();
const claves = Object.keys(ARMAS_AVIONES_ORIENTE);
if (vista === 'catalogo') {
  // Cuatro columnas; los bombarderos, más grandes (escala de exposición, no real), en la fila de atrás.
  const orden = ['tu-160', 'su-57', 'su-35', 'h-6k', 'su-30', 'mig-29', 'j-20', 'j-35', 'j-10c', 'jf-17', 'tejas', 'f-14-irn'];
  const cols = 4;
  sitios = orden.filter((c) => ARMAS_AVIONES_ORIENTE[c]).map((clave, i) => {
    const fila = Math.floor(i / cols);
    const col = i % cols;
    const grande = clave === 'tu-160' || clave === 'h-6k';
    return {clave, x: (col - 1.5) * 2.75, y: 2.75 - fila * 2.6, esc: grande ? 2.05 : 1.5, giro: 2.5, z: grande ? 0.7 : 0.45};
  });
  camara.position.set(0.0, -7.6, 12.6);
  objetivo = new THREE.Vector3(0.0, -0.05, 0.0);
  camara.fov = 33;
} else if (vista === 'pieza') {
  const clave = params.get('clave') ?? claves[0];
  const pais = params.get('pais') ?? undefined;
  sitios = [{clave, x: -0.65, y: 0.1, esc: 1.5, giro: 2.4, pais}, {clave, x: 0.85, y: 0.25, esc: 1.5, giro: Number(params.get('g2') ?? -0.6), pais, alabeo: Number(params.get('a2') ?? 0)}];
  camara.position.set(0.1, -3.0, 2.1);
  objetivo = new THREE.Vector3(0.1, 0.1, 0.3);
} else {
  const det: Record<string, () => void> = {
    su57: () => {
      sitios = [{clave: 'su-57', x: -0.25, y: 0.05, esc: 1.7, giro: 2.35, alabeo: -0.15}, {clave: 'su-57', x: 1.25, y: 0.85, esc: 1.25, giro: -0.4, alabeo: 0.45}];
      camara.position.set(0.0, -3.4, 2.3);
      objetivo = new THREE.Vector3(0.25, 0.25, 0.35);
    },
    j20: () => {
      sitios = [{clave: 'j-20', x: -0.25, y: 0.05, esc: 1.7, giro: 2.3}, {clave: 'j-20', x: 1.25, y: 0.85, esc: 1.25, giro: -0.5, alabeo: 0.4}];
      camara.position.set(0.0, -3.4, 2.3);
      objetivo = new THREE.Vector3(0.25, 0.25, 0.35);
    },
    mig29: () => {
      const ps = ['RUS', 'PRK', 'POL', 'UKR', 'IND', 'EGY'];
      sitios = ps.map((pais, i) => ({clave: 'mig-29', pais, x: ((i % 3) - 1) * 1.55, y: 0.75 - Math.floor(i / 3) * 1.75, esc: 1.1, giro: 2.5,
        rotulo: `MiG-29 · ${NOMBRE_PAIS[pais]}`}));
      camara.position.set(0.0, -4.4, 4.9);
      objetivo = new THREE.Vector3(0.0, -0.05, 0.1);
    },
    tu160: () => {
      sitios = [{clave: 'tu-160', x: 0.1, y: 0.2, esc: 2.4, giro: 2.4}];
      camara.position.set(0.35, -3.0, 2.75);
      objetivo = new THREE.Vector3(0.15, 0.3, 0.55);
    },
  };
  det[vista]();
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

console.log('t-escena', performance.now());
const informe: Record<string, {triangulos: number; metros: number[]}> = {};
const rotulos: {div: HTMLDivElement; pieza: THREE.Object3D; x: number; y: number}[] = [];
for (const s of sitios) {
  const a = ARMAS_AVIONES_ORIENTE[s.clave];
  const pieza = a.crear(s.pais);
  console.log('t-pieza', s.clave, performance.now());
  // Escala de exposición: el largo normalizado es 1; los bombarderos y transportes, algo mayores en la hoja.
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro ?? 0;
  pieza.rotation.y = s.alabeo ?? 0;
  pieza.position.set(s.x, s.y, s.z ?? 0.32 * s.esc);
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  escena.add(pieza);
  informe[s.clave] = {triangulos: triangulosArma(pieza), metros: pieza.userData.metros};
  if (vista === 'catalogo' || s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    const usuario = a.paises.includes(a.origen) ? '' : ` · en servicio en ${a.paises.map((q) => NOMBRE_PAIS[q] ?? q).join(', ')}`;
    div.innerHTML = s.rotulo ?? `${a.nombre}<small>${NOMBRE_PAIS[a.origen] ?? a.origen}${usuario}</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, pieza, x: s.x, y: s.y});
  }
}
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal aéreo · Rusia, China y otros<span>Modelos 3D procedurales · Electric Eye</span>';
  contenedor.appendChild(t);
}
console.log('t-antes-render', performance.now());
renderer.render(escena, camara);
console.log('t-render', performance.now());
for (const {div, pieza, x, y} of rotulos) {
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const bx of [bb.min.x, bb.max.x]) for (const by of [bb.min.y, bb.max.y]) {
    const q = new THREE.Vector3(bx, by, 0).project(camara);
    abajo = Math.max(abajo, ((1 - q.y) / 2) * H);
  }
  const c = new THREE.Vector3(x, y, 0).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 2}px`;
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
