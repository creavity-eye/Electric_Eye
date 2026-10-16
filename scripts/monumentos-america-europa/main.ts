// Banco de pruebas de los monumentos de América y Europa (src/monumentos-america-europa.ts): las piezas sobre un suelo
// de atlas en vista 3/4, con sol cálido, relleno frío y entorno PMREM (como el catálogo civil).
// Vistas: ?vista=catalogo (por defecto) | nueva-york | washington | america | paris-londres | moscu-berlin | roma | europa | solo&k=<clave>
// [&az=grados&el=grados&zoom=f]. La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {MONUMENTOS_AE} from '../../src/monumentos-america-europa';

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
escena.background = new THREE.Color('#D6CDBA');
escena.fog = new THREE.Fog('#D6CDBA', 30, 120);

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
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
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
const CLAVES = Object.keys(MONUMENTOS_AE);
let sitios: Sitio[] = [];
let rotulos = true;
let az = Number(params.get('az') ?? -62);
let el = Number(params.get('el') ?? 24);
let ajuste = Number(params.get('zoom') ?? 1);
const fila = (claves: string[], paso = 1.75, y = 0) => claves.map((clave, i) => ({clave, x: (i - (claves.length - 1) / 2) * paso, y}));
if (vista === 'catalogo') {
  // Lo alto atrás y lo bajo y ancho delante, para que nada tape los rótulos de otra fila.
  const filas = [
    ['empire-state', 'one-wtc', 'chrysler', 'torre-latinoamericana', 'cn-tower', 'space-needle', 'the-shard', 'torre-eiffel',
      'monumento-washington', 'sagrada-familia'],
    ['estatua-libertad', 'cristo-redentor', 'angel-independencia', 'moscu-city', 'london-eye', 'big-ben-westminster', 'notre-dame', 'san-pedro', 'torre-pisa'],
    ['capitolio', 'lincoln-memorial', 'casa-blanca', 'kremlin-san-basilio', 'louvre-piramide', 'reichstag', 'arco-triunfo'],
    ['puente-brooklyn', 'golden-gate', 'tower-bridge', 'coliseo', 'pentagono', 'acropolis-partenon', 'puerta-brandeburgo'],
  ];
  const resto = CLAVES.filter((k) => !filas.flat().includes(k));
  if (resto.length) filas.push(resto);
  // Las piezas compactas (la escala automática las agranda mucho) se reducen para no tapar a sus vecinas.
  const escalas: Record<string, number> = {'torre-pisa': 0.6, 'arco-triunfo': 0.6, 'moscu-city': 0.72, 'estatua-libertad': 0.9,
    'cristo-redentor': 0.82, 'lincoln-memorial': 0.85, 'puerta-brandeburgo': 0.9, 'sagrada-familia': 0.9, 'angel-independencia': 0.75};
  filas.forEach((f, j) => f.filter((k) => MONUMENTOS_AE[k]).forEach((clave, i, l) =>
    sitios.push({clave, x: (i - (l.length - 1) / 2) * 2.5, y: 3.9 - j * 3.4, esc: escalas[clave]})));
  az = -90;
  el = 38;
} else if (vista === 'solo') {
  sitios = [{clave: params.get('k') ?? CLAVES[0], x: 0, y: 0}];
  rotulos = false;
} else {
  const grupos: Record<string, string[]> = {
    'nueva-york': ['estatua-libertad', 'empire-state', 'chrysler', 'one-wtc'],
    washington: ['capitolio', 'monumento-washington', 'casa-blanca', 'pentagono'],
    america: ['space-needle', 'torre-latinoamericana', 'angel-independencia', 'cristo-redentor'],
    'paris-londres': ['torre-eiffel', 'notre-dame', 'big-ben-westminster', 'tower-bridge'],
    'moscu-berlin': ['kremlin-san-basilio', 'puerta-brandeburgo', 'reichstag'],
    roma: ['coliseo', 'san-pedro', 'acropolis-partenon', 'sagrada-familia'],
    europa: ['coliseo', 'san-pedro', 'torre-pisa', 'sagrada-familia', 'puerta-brandeburgo', 'reichstag', 'kremlin-san-basilio',
      'acropolis-partenon'],
  };

  const lista = (grupos[vista] ?? CLAVES).filter((k) => MONUMENTOS_AE[k]);
  sitios = lista.length > 5
    ? lista.map((clave, i) => ({clave, x: ((i % 4) - 1.5 + (i >= 4 ? 0.5 : 0)) * 2.3, y: i < 4 ? 1.5 : -1.5}))
    : fila(lista, 1.7);
  if (!params.get('az')) az = -86;
  if (!params.get('el')) el = 20;
}

// Piezas que se ven mejor desde el otro lado (la Plaza Roja, desde la plaza y no desde dentro del Kremlin).
const GIROS: Record<string, number> = {'kremlin-san-basilio': Math.PI};
for (const s of sitios) s.giro ??= GIROS[s.clave];
const escalaAuto = (m: number[]) => {
  const [x, y, z] = m;
  const mayor = Math.max(x, y, z);
  return Math.min(1.35 / (Math.max(x, y) / mayor), 1.7 / (z / mayor));
};
const informe: Record<string, {triangulos: number; mallas: number; metros: number[]; declarados: number[]; ms: number}> = {};
const piezas: {div?: HTMLDivElement; pieza: THREE.Object3D; s: Sitio}[] = [];
const caja = new THREE.Box3();
for (const s of sitios) {
  const def = MONUMENTOS_AE[s.clave];
  const t0 = performance.now();
  const pieza = def.crear();
  const ms = performance.now() - t0;
  const m = pieza.userData.metros as number[];
  pieza.scale.setScalar((s.esc ?? 1) * escalaAuto(m));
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
    const n = (me.geometry.index ? me.geometry.index.count : me.geometry.getAttribute('position').count) / 3;
    tri += n * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  informe[s.clave] = {triangulos: Math.round(tri), mallas, metros: m, declarados: def.metros, ms: Math.round(ms)};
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

// Cámara: desde (az, el), encuadre ajustado a las cajas de las piezas proyectadas (con margen para los rótulos):
// se recentra y se acerca o aleja hasta que lo puesto ocupa el 92 % del cuadro (en la vista solo, `zoom` lo varía).
const centro = caja.getCenter(new THREE.Vector3());
const radio = caja.getSize(new THREE.Vector3()).length() / 2;
let d = radio / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2));
const a = THREE.MathUtils.degToRad(az);
const e = THREE.MathUtils.degToRad(el);
const dir = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e));
const esquinas: THREE.Vector3[] = [];
for (const {pieza} of piezas) {
  const bb = new THREE.Box3().setFromObject(pieza);
  // El rótulo cuelga bajo la pieza: se reserva su sitio alargando la caja hacia delante.
  if (rotulos) bb.min.y -= 0.12;
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) esquinas.push(new THREE.Vector3(x, y, z));
}
const objetivo = (vista === 'solo' ? 0.8 : 0.92) / ajuste;
for (let it = 0; it < 30; it++) {
  camara.position.copy(centro).addScaledVector(dir, d);
  camara.lookAt(centro);
  camara.updateMatrixWorld();
  camara.updateProjectionMatrix();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of esquinas) {
    const v = p.clone().project(camara);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  // Recentrado en el plano de la cámara y nueva distancia.
  const alto = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * d;
  const der = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0);
  const arr = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
  centro.addScaledVector(der, ((x0 + x1) / 2) * alto * camara.aspect * 0.8).addScaledVector(arr, ((y0 + y1) / 2) * alto * 0.8);
  const ocupa = Math.max((x1 - x0) / 2, (y1 - y0) / 2 * (vista === 'catalogo' ? 1.08 : 1));
  d *= Math.pow(ocupa / objetivo, 0.8);
}
camara.near = d * 0.01;
camara.far = d * 20;
camara.updateProjectionMatrix();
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
if (vista === 'catalogo') {
  const t = document.createElement('div');
  t.id = 'titulo';
  t.innerHTML = 'Monumentos · América y Europa<span>Modelos 3D procedurales con medidas reales · Electric Eye</span>';
  contenedor.appendChild(t);
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {escena: THREE.Scene}).escena = escena;
(window as unknown as {listo: boolean}).listo = true;
