// Banco de pruebas del catálogo civil (ciudad, salud, tecnología, espacio, campo y minería): todas las piezas sobre un
// suelo de atlas (tierra beis, mar azul) en vista 3/4, con luz cálida de sol, relleno frío y entorno PMREM.
// Vistas: ?vista=catalogo (por defecto) | ciudad | noche | espacio. La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ALTURA_CIVIL_CIUDAD, CIVILES_CIUDAD, NOMBRES_CIVIL_CIUDAD, nocheCivil, triangulos} from '../../src/modelos-civiles-ciudad';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'catalogo';
const noche = vista === 'noche';
const W = Number(params.get('w') ?? 1920);
const H = Number(params.get('h') ?? 1080);

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = noche ? 0.9 : 0.78;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const contenedor = document.getElementById('lienzo')!;
contenedor.appendChild(renderer.domElement);
if (noche) document.body.classList.add('noche');

const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = noche ? 0.08 : 0.45;
escena.background = new THREE.Color(noche ? '#0E1520' : '#CFC6B4');

// Suelo de atlas: tierra beis con grano de papel, una costa y mar azul al fondo.
const suelo = (() => {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 2048;
  const c = cv.getContext('2d')!;
  c.fillStyle = noche ? '#24272B' : '#D3C9B5';
  c.fillRect(0, 0, 2048, 2048);
  let s = 12345;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60000; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,100,70'},${r() * 0.06})`;
    c.fillRect(r() * 2048, r() * 2048, 2, 2);
  }
  // Mar: banda superior con costa ondulada.
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(2048, 0);
  for (let x = 2048; x >= 0; x -= 16) c.lineTo(x, 790 + Math.sin(x / 140) * 40 + Math.sin(x / 47) * 12);
  c.closePath();
  c.fillStyle = noche ? '#0B1830' : '#8DB2C8';
  c.fill();
  c.strokeStyle = noche ? '#1D2F4F' : '#C4DCEA';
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

// Luces: sol cálido con sombra suave, relleno frío desde el lado opuesto y cielo/suelo.
const sol = new THREE.DirectionalLight(noche ? '#9DB3D9' : '#FFDDB0', noche ? 0.35 : 3.6);
sol.position.set(-7, -6, 8);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.01;
const cam = sol.shadow.camera as THREE.OrthographicCamera;
cam.left = -6;
cam.right = 6;
cam.top = 6;
cam.bottom = -6;
cam.near = 1;
cam.far = 40;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight(noche ? '#3A5A8A' : '#BFD6FF', noche ? 0.25 : 0.35);
relleno.position.set(8, 6, 5);
escena.add(relleno);
// Contraluz frío y rasante: perfila los bordes de las piezas pequeñas contra el suelo claro.
const contraluz = new THREE.DirectionalLight(noche ? '#6F8FC0' : '#CFE0FF', noche ? 0.4 : 1.8);
contraluz.position.set(3, 12, 3);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight(noche ? '#2A3B5A' : '#EAF2FF', noche ? '#0A0A0A' : '#8C7E66', noche ? 0.25 : 0.22));

const camara = new THREE.PerspectiveCamera(28, W / H, 0.05, 200);
camara.up.set(0, 0, 1);

type Sitio = {clave: string; x: number; y: number; esc: number; giro?: number};
let sitios: Sitio[];
let objetivo: THREE.Vector3;
if (vista === 'catalogo') {
  // Lo alto (skyline, cohetes, bloque de viviendas) va en la fila de atrás: así no tapa los rótulos de otra fila.
  const orden = ['skyline', 'edificio-residencial', 'cohete', 'cohete-aterrizado', 'aeropuerto',
    'hospital', 'campus-tecnologico', 'centro-datos', 'fabrica-chips', 'gigafabrica',
    'estacion-terrena', 'satelite-internet', 'satelite-gps', 'constelacion', 'silos',
    'tractor', 'cosechadora', 'mina', 'camion-minero'];
  const escalas: Record<string, number> = {'edificio-residencial': 0.95, tractor: 0.6, cosechadora: 0.66, 'camion-minero': 0.62,
    'satelite-internet': 0.72, 'satelite-gps': 0.9, 'estacion-terrena': 0.92, silos: 0.9, constelacion: 1.0};
  const giros: Record<string, number> = {tractor: Math.PI - 0.7, cosechadora: Math.PI + 0.55, 'camion-minero': Math.PI - 0.95, 'satelite-internet': 1.35,
    'satelite-gps': 0.3, 'edificio-residencial': 0.25, gigafabrica: 0.12};
  sitios = orden.map((clave, i) => {
    const fila = Math.floor(i / 5);
    const col = i % 5;
    return {clave, x: (col - 2) * 1.72 + (fila === 3 ? 0.86 : 0), y: 2.45 - fila * 1.62, esc: escalas[clave] ?? 1, giro: giros[clave] ?? 0};
  });
  camara.position.set(0.3, -7.6, 6.3);
  objetivo = new THREE.Vector3(0.15, -0.1, 0.15);
  camara.fov = 34;
} else if (vista === 'vehiculos') {
  // Primer plano de maquinaria (no a escala entre sí: el camión minero mide 2,5 veces el tractor).
  sitios = [{clave: 'camion-minero', x: 0.35, y: 0.45, esc: 1.25, giro: Math.PI - 0.55}, {clave: 'cosechadora', x: -1.15, y: -0.2, esc: 1.05, giro: Math.PI + 0.6},
    {clave: 'tractor', x: 1.2, y: -0.6, esc: 0.62, giro: Math.PI - 0.75}];
  camara.position.set(0.2, -3.5, 2.0);
  objetivo = new THREE.Vector3(0.05, 0.05, 0.22);
} else if (vista === 'espacio') {
  sitios = [{clave: 'cohete', x: -1.1, y: 0.4, esc: 1.4}, {clave: 'cohete-aterrizado', x: 0.35, y: 0.75, esc: 1.0},
    {clave: 'estacion-terrena', x: 1.45, y: -0.35, esc: 1.1, giro: 0.4}, {clave: 'satelite-gps', x: -0.1, y: -0.75, esc: 0.9, giro: 0.4},
    {clave: 'satelite-internet', x: 1.5, y: 1.0, esc: 0.75, giro: 2.7}];
  camara.position.set(1.0, -3.9, 2.3);
  objetivo = new THREE.Vector3(0.2, 0.15, 0.5);
} else {
  sitios = [{clave: 'skyline', x: 0, y: 0.45, esc: 1.75}, {clave: 'hospital', x: 1.3, y: -0.5, esc: 1.05, giro: -0.3},
    {clave: 'edificio-residencial', x: -1.2, y: -0.45, esc: 0.75, giro: 0.35}, {clave: 'centro-datos', x: -1.3, y: 0.95, esc: 1.0, giro: 0.2},
    {clave: 'campus-tecnologico', x: 1.4, y: 1.05, esc: 1.0}];
  camara.position.set(0.35, -3.7, 2.55);
  objetivo = new THREE.Vector3(0.0, 0.3, 0.42);
}
camara.lookAt(objetivo);
camara.updateProjectionMatrix();

/** Escala de exposición: que la planta ocupe ~1,35 y la altura no pase de ~1,6 (las piezas planas crecen). */
const escalaAuto = (pieza: THREE.Group) => {
  const [x, y, z] = pieza.userData.metros as number[];
  const mayor = Math.max(x, y, z);
  return Math.min(1.6 / (Math.max(x, y) / mayor), 1.5 / (z / mayor));
};
const informe: Record<string, {triangulos: number; metros: number[]}> = {};
const rotulos: {div: HTMLDivElement; p: THREE.Vector3; pieza: THREE.Object3D}[] = [];
for (const s of sitios) {
  const pieza = CIVILES_CIUDAD[s.clave]();
  if (vista === 'catalogo') s.esc *= escalaAuto(pieza);
  pieza.scale.setScalar(s.esc);
  pieza.rotation.z = s.giro ?? 0;
  const vuela = ALTURA_CIVIL_CIUDAD[s.clave];
  pieza.position.set(s.x, s.y, vuela ? 0.3 : 0.002);
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.sinSombra) o.castShadow = o.receiveShadow = true;
  });
  nocheCivil(pieza, noche);
  escena.add(pieza);
  informe[s.clave] = {triangulos: triangulos(pieza), metros: pieza.userData.metros};
  if (vista === 'catalogo') {
    const div = document.createElement('div');
    div.className = 'rotulo';
    div.innerHTML = NOMBRES_CIVIL_CIUDAD[s.clave];
    contenedor.appendChild(div);
    rotulos.push({div, p: new THREE.Vector3(s.x, s.y, 0), pieza} as never);
  }
}
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Economía civil · ciudad, tecnología, espacio, campo y minería<span>Modelos 3D procedurales · Electric Eye</span>';
  contenedor.appendChild(t);
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(escena, camara));
if (noche) composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.45, 0.6));
composer.addPass(new OutputPass());
composer.render();

// Rótulo bajo la huella proyectada de cada pieza (sobre el suelo, aunque la pieza vuele).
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
  div.style.top = `${abajo + 4}px`;
}
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
