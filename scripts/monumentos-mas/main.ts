// Banco de pruebas de los monumentos de Asia, Oriente Medio, África y Oceanía (src/monumentos-asia-africa.ts): las
// piezas sobre un suelo de atlas en vista 3/4, con sol cálido, relleno frío y entorno PMREM (como el catálogo civil).
// Vistas: ?vista=catalogo (por defecto) | escala (rascacielos a escala real entre sí) | china | japon | oriente |
// patrimonio | oceania | pieza&clave=<clave>[&az=grados&el=grados]. La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {MONUMENTOS_AA as BASE_AA} from '../../src/monumentos-asia-africa';
import {MONUMENTOS_AE as BASE_AE} from '../../src/monumentos-america-europa';
// Todas las listas de src/monumentos-mas-*.ts (cada módulo exporta un Record<clave, {nombre, ciudad, metros, crear}>).
const modulos = import.meta.glob<Record<string, Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}>>>(
  '../../src/monumentos-mas-*.ts', {eager: true});
const REGIONES: Record<string, string[]> = {};
const MONUMENTOS_AA: Record<string, {nombre: string; ciudad: string; metros: [number, number, number]; crear: () => THREE.Group}> = {};
for (const [ruta, m] of Object.entries(modulos)) {
  const region = /monumentos-mas-(.+)\.ts$/.exec(ruta)![1];
  for (const lista of Object.values(m)) {
    if (!lista || typeof lista !== 'object') continue;
    for (const [k, v] of Object.entries(lista)) {
      if (!v || typeof (v as {crear?: unknown}).crear !== 'function') continue;
      MONUMENTOS_AA[k] = v;
      (REGIONES[region] ??= []).push(k);
    }
  }
}

// Las piezas anteriores (asia-africa y america-europa) solo se ven sueltas (vista=pieza&clave=...), no entran en las hojas por región.
for (const [k, v] of Object.entries({...BASE_AA, ...BASE_AE})) if (!MONUMENTOS_AA[k]) MONUMENTOS_AA[k] = v;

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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({map: t, roughness: 0.95}));
  m.receiveShadow = true;
  return m;
})();
escena.add(suelo);

const sol = new THREE.DirectionalLight('#FFDDB0', 3.4);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.01;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight('#BFD6FF', 0.4);
relleno.position.set(8, 6, 5);
escena.add(relleno);
const contraluz = new THREE.DirectionalLight('#CFE0FF', 1.5);
contraluz.position.set(3, 12, 3);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight('#EAF2FF', '#8C7E66', 0.25));

const camara = new THREE.PerspectiveCamera(30, W / H, 0.01, 500);
camara.up.set(0, 0, 1);

type Sitio = {clave: string; x: number; y: number; esc?: number; giro?: number};
const CLAVES = REGIONES[vista] ?? Object.keys(MONUMENTOS_AA);
let sitios: Sitio[] = [];
let auto = true; // escala de exposición (planta ~1,3, altura ~1,7) o real entre piezas
let rotulos = false;
let az = Number(params.get('az') ?? -62);
let el = Number(params.get('el') ?? 24);
let ajuste = 1;
const fila = (claves: string[], paso = 1.75, y = 0) => claves.map((clave, i) => ({clave, x: (i - (claves.length - 1) / 2) * paso, y}));
if (vista === 'catalogo' || REGIONES[vista]) {
  rotulos = true;
  // Las más altas detrás y las más bajas delante (así no se tapan); dentro de cada fila, en el orden del catálogo.
  const filas = CLAVES.length > 14 ? 3 : 2;
  const n = Math.ceil(CLAVES.length / filas);
  const alto = (k: string) => MONUMENTOS_AA[k].metros[2];
  const orden = [...CLAVES].sort((p, q) => alto(q) - alto(p));
  sitios = [];
  for (let f = 0; f < Math.ceil(orden.length / n); f++) {
    const filaK = CLAVES.filter((k) => orden.slice(f * n, f * n + n).includes(k));
    filaK.forEach((clave, c) => sitios.push({clave, x: (c - (filaK.length - 1) / 2) * 2.9, y: 5.2 - f * 5.2}));
  }
  az = -90;
  el = 30;
  ajuste = 1.1;
} else if (vista === 'escala') {
  auto = false;
  sitios = fila([...CLAVES].sort((p, q) => MONUMENTOS_AA[q].metros[2] - MONUMENTOS_AA[p].metros[2]), 0.5);
  az = -90;
  el = 8;
  ajuste = 1;
} else if (vista === 'pieza') {
  sitios = [{clave: params.get('clave') ?? CLAVES[0], x: 0, y: 0}];
  ajuste = Number(params.get('zoom') ?? 1);
} else {
  const grupos: Record<string, string[]> = {};
  const lista = (params.get('claves') ?? '').split(',').filter((k) => MONUMENTOS_AA[k]);
  sitios = fila(lista.length ? lista : CLAVES, 2.0);
  rotulos = true;
  el = 18;
  ajuste = 1;
}

const escalaAuto = (m: number[]) => {
  const [x, y, z] = m;
  const mayor = Math.max(x, y, z);
  return Math.min(1.3 / (Math.max(x, y) / mayor), 1.75 / (z / mayor));
};
(window as unknown as {errores: string[]}).errores = [];
const informe: Record<string, {triangulos: number; mallas: number; metros: number[]; declarados: number[]; ms: number; origen?: number[]}> = {};
const piezas: {div?: HTMLDivElement; pieza: THREE.Object3D; s: Sitio}[] = [];
const caja = new THREE.Box3();
const mayorReal = auto ? 1 : Math.max(...sitios.map((s) => Math.max(...MONUMENTOS_AA[s.clave].metros)));
for (const s of sitios) {
  const def = MONUMENTOS_AA[s.clave];
  const t0 = performance.now();
  let pieza: THREE.Group;
  try {
    pieza = def.crear();
  } catch (e) {
    // Una pieza rota no debe dejar la página colgada: se anota y se sigue con las demás.
    console.error(`[${s.clave}] ${(e as Error).message}`);
    (window as unknown as {errores: string[]}).errores.push(`${s.clave}: ${(e as Error).message}`);
    continue;
  }
  const ms = performance.now() - t0;
  const m = pieza.userData.metros as number[];
  const esc = (s.esc ?? 1) * (auto ? escalaAuto(m) : Math.max(...m) / mayorReal);
  pieza.scale.setScalar(esc);
  pieza.rotation.z = s.giro ?? 0;
  pieza.position.set(s.x, s.y, 0.002);
  escena.add(pieza);
  pieza.updateMatrixWorld(true);
  caja.union(new THREE.Box3().setFromObject(pieza));
  let tri = 0;
  let mallas = 0;
  pieza.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh) return;
    mallas++;
    tri += (me.geometry.index ? me.geometry.index.count : me.geometry.getAttribute('position').count) / 3;
  });
  informe[s.clave] = {triangulos: Math.round(tri), mallas, metros: m, declarados: def.metros, ms: Math.round(ms), origen: pieza.userData.origen as number[]};
  const p: {div?: HTMLDivElement; pieza: THREE.Object3D; s: Sitio} = {pieza, s};
  if (rotulos) {
    const div = document.createElement('div');
    div.className = 'rotulo';
    div.innerHTML = `${def.nombre}<small>${def.ciudad}</small>`;
    contenedor.appendChild(div);
    p.div = div;
  }
  piezas.push(p);
}

// Cámara: encuadra la caja de todo lo puesto desde (az, el).
const centro = caja.getCenter(new THREE.Vector3());
const radio = caja.getSize(new THREE.Vector3()).length() / 2;
const a = THREE.MathUtils.degToRad(az);
const e = THREE.MathUtils.degToRad(el);
// Distancia que encaja las esquinas de la caja en pantalla (con margen), refinada proyectando unas cuantas veces.
const esquinas: THREE.Vector3[] = [];
for (const x of [caja.min.x, caja.max.x]) for (const y of [caja.min.y, caja.max.y]) for (const z of [caja.min.z, caja.max.z]) esquinas.push(new THREE.Vector3(x, y, z));
const poner = (dist: number) => {
  camara.position.set(centro.x + Math.cos(a) * Math.cos(e) * dist, centro.y + Math.sin(a) * Math.cos(e) * dist, centro.z + Math.sin(e) * dist);
  camara.lookAt(centro);
  camara.near = dist / 100;
  camara.far = dist * 4;
  camara.updateProjectionMatrix();
  camara.updateMatrixWorld(true);
};
let d = radio * 3;
for (let i = 0; i < 6; i++) {
  poner(d);
  let m = 0;
  for (const c of esquinas) {
    const v = c.clone().project(camara);
    m = Math.max(m, Math.abs(v.x), Math.abs(v.y) * 1.08);
  }
  d *= 1 + (m / (0.86 / ajuste) - 1) * 0.9;
}
poner(d);
sol.position.set(centro.x - radio * 1.2, centro.y - radio * 1.0, radio * 1.6);
sol.target.position.copy(centro);
const sc = sol.shadow.camera as THREE.OrthographicCamera;
sc.left = sc.bottom = -radio * 1.2;
sc.right = sc.top = radio * 1.2;
sc.near = 0.1;
sc.far = radio * 6;
sc.updateProjectionMatrix();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(escena, camara));
composer.addPass(new OutputPass());
composer.render();

for (const {div, pieza} of piezas) {
  if (!div) continue;
  const bb = new THREE.Box3().setFromObject(pieza);
  let abajo = -Infinity;
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) {
    const v = new THREE.Vector3(x, y, 0).project(camara);
    abajo = Math.max(abajo, ((1 - v.y) / 2) * H);
  }
  const c = bb.getCenter(new THREE.Vector3()).setZ(0).project(camara);
  div.style.left = `${((c.x + 1) / 2) * W}px`;
  div.style.top = `${abajo + 2}px`;
}
if (vista === 'catalogo' || REGIONES[vista]) {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = `Un icono por ciudad · ${vista}<span>Modelos 3D procedurales con medidas reales · Electric Eye</span>`;
  contenedor.appendChild(t);
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
