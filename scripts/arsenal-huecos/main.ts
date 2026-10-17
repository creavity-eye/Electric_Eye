// Banco de pruebas de los sistemas propios que faltaban (src/armas-paises-huecos.ts): blindados sobre el suelo de atlas
// beis (#D3C9B5), buques y submarinos sobre su parche de mar (#A9C2CC), aviones y drones en vuelo con su sombra. Sol
// cálido con sombras, relleno frío, contraluz y entorno PMREM (RoomEnvironment). La captura la hace capturar.mjs.
// Vistas: ?vista=catalogo (hoja completa, cada pieza a su tamaño de casilla) | detalle&piezas=a,b&paises=X,Y&giro=…
//         | uno&pieza=a&pais=X&giro=…&elev=…&dist=… | paises&pieza=a&paises=X,Y,Z (la misma pieza con la pintura de cada país)
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ARMAS_PAISES_HUECOS as ARMAS} from '../../src/armas-paises-huecos';
import {ARMAS_AVIONES_OCCIDENTE} from '../../src/armas-aviones-occidente';
import {ARMAS_NAVALES_PAISES} from '../../src/armas-navales-paises';
import {ARMAS_BUQUES} from '../../src/armas-buques';
import {ARMAS_BLINDADOS} from '../../src/armas-blindados';
import {ARMAS_TERRESTRES_PAISES} from '../../src/armas-terrestres-paises';
import {ARMAS_AEREO_DEFENSA} from '../../src/armas-aereo-defensa';
import {ARMAS_AVIONES_ORIENTE} from '../../src/armas-aviones-oriente';

type ArmaB = {nombre: string; tipo: string; origen: string; metros: [number, number, number]; crear: (p?: string) => THREE.Group};
// La vista «paises» también sirve para revisar la pintura de importados de otras familias (SAU, THA, DZA).
const TODAS: Record<string, ArmaB> = {...ARMAS_AVIONES_OCCIDENTE, ...ARMAS_AVIONES_ORIENTE, ...ARMAS_NAVALES_PAISES, ...ARMAS_BUQUES,
  ...ARMAS_BLINDADOS, ...ARMAS_TERRESTRES_PAISES, ...ARMAS_AEREO_DEFENSA, ...ARMAS};

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'catalogo';
const W = Number(params.get('w') ?? (vista === 'catalogo' ? 2560 : 1920));
const H = Number(params.get('h') ?? (vista === 'catalogo' ? 1560 : 1080));

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const contenedor = document.getElementById('lienzo')!;
contenedor.appendChild(renderer.domElement);

const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.5;
escena.background = new THREE.Color('#CFC6B4');

const lienzo = (color: string, motas: (r: () => number, c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const c = cv.getContext('2d')!;
  c.fillStyle = color;
  c.fillRect(0, 0, 1024, 1024);
  let s = 12345;
  motas(() => ((s = (s * 16807) % 2147483647) / 2147483647), c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const texSuelo = lienzo('#D3C9B5', (r, c) => {
  for (let i = 0; i < 30000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,100,70'},${r() * 0.06})`;
    c.fillRect(r() * 1024, r() * 1024, 2, 2);
  }
});
texSuelo.repeat.set(4, 4);
const texMar = lienzo('#A9C2CC', (r, c) => {
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,90,110,0.04)';
    c.fillRect(r() * 1024, r() * 1024, 6 + r() * 18, 1 + r() * 2);
  }
});
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({map: texSuelo, roughness: 0.95}));
suelo.receiveShadow = true;
escena.add(suelo);
const matMar = new THREE.MeshLambertMaterial({map: texMar, color: '#B4CCD5'});
const parcheMar = (x: number, y: number, w: number, l: number) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), matMar);
  m.position.set(x, y, 0.001);
  m.receiveShadow = true;
  escena.add(m);
};

const sol = new THREE.DirectionalLight('#FFDDB0', 3.2);
sol.position.set(-7, -6, 9);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0003;
sol.shadow.normalBias = 0.006;
const cs = sol.shadow.camera as THREE.OrthographicCamera;
cs.left = cs.bottom = -9;
cs.right = cs.top = 9;
cs.near = 1;
cs.far = 40;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight('#BFD6FF', 0.45);
relleno.position.set(8, 6, 5);
escena.add(relleno);
const contraluz = new THREE.DirectionalLight('#CFE0FF', 1.5);
contraluz.position.set(3, 12, 3);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight('#EAF2FF', '#8C7E66', 0.25));

const camara = new THREE.PerspectiveCamera(30, W / H, 0.02, 200);
camara.up.set(0, 0, 1);

const NOMBRE_PAIS: Record<string, string> = {DEU: 'Alemania', FRA: 'Francia', GBR: 'Reino Unido', JPN: 'Japón', KOR: 'Corea del Sur',
  ITA: 'Italia', BRA: 'Brasil', AUS: 'Australia', SGP: 'Singapur', IDN: 'Indonesia', POL: 'Polonia', EGY: 'Egipto', VNM: 'Vietnam',
  RUS: 'Rusia', USA: 'EE. UU.', SAU: 'Arabia Saudí', THA: 'Tailandia', DZA: 'Argelia', CHN: 'China', ESP: 'España', SWE: 'Suecia', NLD: 'Países Bajos'};

const naval = (t: string) => t === 'buque' || t === 'submarino';
const vuela = (t: string) => t === 'avion' || t === 'helicoptero' || t === 'dron';

type Sitio = {clave: string; pais?: string; x: number; y: number; esc: number; giro: number; rotulo?: string};
let sitios: Sitio[] = [];
const claves = params.get('piezas')?.split(',') ?? Object.keys(ARMAS);
/** Escala de casilla: la mayor dimensión en planta de la pieza ocupa `casilla` unidades. */
const aCasilla = (a: ArmaB, casilla: number) => casilla * a.metros[0] / Math.max(a.metros[0], a.metros[1]);
if (vista === 'catalogo') {
  const cols = 8;
  const filas = Math.ceil(claves.length / cols);
  const dx = 1.62;
  const dy = 1.72;
  sitios = claves.map((clave, i) => {
    const f = Math.floor(i / cols);
    const c = i % cols;
    const a = TODAS[clave];
    return {clave, x: (c - (cols - 1) / 2) * dx, y: (filas - 1) / 2 * dy - f * dy, esc: aCasilla(a, naval(a.tipo) ? 1.45 : 1.2), giro: -2.3};
  });
  camara.fov = 30;
  camara.position.set(0.2, -8.2, 15.2);
  camara.lookAt(0.1, -0.35, 0);
} else if (vista === 'detalle' || vista === 'paises') {
  const ps = vista === 'paises' ? (params.get('paises') ?? '').split(',').map(() => params.get('pieza')!) : claves;
  const pa = (params.get('paises') ?? '').split(',');
  const n = ps.length;
  const sep = Number(params.get('sep') ?? 2.0);
  sitios = ps.map((clave, i) => ({clave, pais: pa[i] || undefined, x: (i - (n - 1) / 2) * sep, y: i % 2 ? 0.45 : 0,
    esc: Number(params.get('esc') ?? 1.7) * aCasilla(TODAS[clave], 1), giro: Number(params.get('giro') ?? -2.2) + (i % 2 ? 0.4 : 0),
    rotulo: vista === 'paises' ? NOMBRE_PAIS[pa[i]] ?? pa[i] : undefined}));
  camara.fov = 26;
  const d = Number(params.get('dist') ?? 1) * (n > 1 ? 0.55 + n * 0.32 : 0.8);
  camara.position.set(1.2 * d, -3.6 * d, Number(params.get('elev') ?? 2.1) * d);
  camara.lookAt(0, 0.2, 0.25);
} else {
  sitios = [{clave: params.get('pieza') ?? claves[0], pais: params.get('pais') ?? undefined, x: 0, y: 0, esc: 2 * aCasilla(TODAS[params.get('pieza') ?? claves[0]], 1),
    giro: Number(params.get('giro') ?? -2.3)}];
  camara.fov = 26;
  const el = Number(params.get('elev') ?? 0.5);
  const d = 4.6 * Number(params.get('dist') ?? 1);
  camara.position.set(0.6, -d * Math.cos(el), d * Math.sin(el));
  camara.lookAt(0, 0, 0.3);
}
camara.updateProjectionMatrix();

const triangulos = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((x) => {
    const m = x as THREE.InstancedMesh;
    if (!m.isMesh) return;
    const t = (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
    n += t * (m.isInstancedMesh ? m.count : 1);
  });
  return Math.round(n);
};

// Primeros planos solo de buques: todo el suelo es mar.
const todoMar = vista !== 'catalogo' && sitios.every((x) => naval(TODAS[x.clave].tipo));
if (todoMar) {
  texMar.repeat.set(8, 8);
  suelo.material = matMar;
  escena.background = new THREE.Color('#A9C2CC');
}
const informe: Record<string, unknown> = {};
const rotulos: {div: HTMLDivElement; pieza: THREE.Object3D; x: number; y: number}[] = [];
for (const s of sitios) {
  const arma = TODAS[s.clave];
  const pieza = arma.crear(s.pais);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro;
  const alto = vuela(arma.tipo) ? (vista === 'catalogo' ? 0.22 : 0.38) * s.esc + 0.1 : 0.002;
  pieza.position.set(s.x, s.y, alto);
  if (naval(arma.tipo) && !todoMar) parcheMar(s.x, s.y, 1.5, 1.4);
  escena.add(pieza);
  informe[`${s.clave}|${s.pais ?? ''}`] = {triangulos: triangulos(pieza), metros: pieza.userData.metros};
  if (vista === 'catalogo' || s.rotulo) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    div.innerHTML = s.rotulo ?? `${arma.nombre.replace(/ \(.*\)$/, '')}<small>${NOMBRE_PAIS[arma.origen] ?? arma.origen}</small>`;
    contenedor.appendChild(div);
    rotulos.push({div, pieza, x: s.x, y: s.y});
  }
}
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Arsenal · los sistemas propios que faltaban<span>Reino Unido, Francia, Alemania, Italia, Japón, Corea del Sur, Brasil, Australia, Singapur, Indonesia, Polonia, Egipto y Vietnam · cada pieza al tamaño de su casilla (no a escala entre sí) · Electric Eye</span>';
  contenedor.appendChild(t);
}
renderer.render(escena, camara);
for (const {div, pieza, x, y} of rotulos) {
  pieza.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const bx of [bb.min.x, bb.max.x]) for (const by of [bb.min.y, bb.max.y]) for (const bz of [bb.min.z, bb.max.z]) {
    const v = new THREE.Vector3(bx, by, bz).project(camara);
    abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
  }
  const c = new THREE.Vector3(x, y, 0).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 2}px`;
}
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
