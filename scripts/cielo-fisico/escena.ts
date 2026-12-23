// Escena de prueba del cielo físico (scripts/prueba-cielo-fisico.mjs): un edificio de muro cortina (paneles opacos de
// aluminio lacado claro y vidrio) con montantes de acero, y un carro del catálogo, sobre un suelo de hormigón, con la luz de
// producción de las piezas del mapa (src/modelos3d.ts: iluminar + ponerCieloFisico) o con la de antes (sala de estudio y
// colores fijos: el malo conocido). Mide en el navegador el color de cada cara con una pasada de máscara.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {crearPieza, iluminar, ponerCieloFisico} from '../../src/modelos3d';
import {fijarAlbedoPiezas, fijarSolPiezas} from '../../src/luz-piezas3d';
import {precargarCieloFisico} from '../../src/cielo-entorno';

/** 'fisico-estudio': el cielo físico con la exposición de la sala de estudio (0,92): malo conocido de la exposición del mapa. */
type Modo = 'fisico' | 'estudio' | 'fisico-estudio';
const W = 960, H = 640;
const lienzo = document.createElement('canvas');
lienzo.width = W; lienzo.height = H;
document.body.appendChild(lienzo);
const renderer = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

// Edificio: 32 × 32 m de planta, 60 m de alto, girado 45°: la cámara (al sur) ve la cara que mira al sureste (az 135°) y la
// que mira al suroeste (az 225°).
const PANEL = new THREE.MeshStandardMaterial({color: new THREE.Color(0.72, 0.72, 0.72), roughness: 0.55, metalness: 0});
const VIDRIO = new THREE.MeshPhysicalMaterial({color: new THREE.Color(0.03, 0.035, 0.04), roughness: 0.04, metalness: 0, ior: 1.52});
const ACERO = new THREE.MeshStandardMaterial({color: new THREE.Color(0.35, 0.36, 0.37), roughness: 0.35, metalness: 1});
const SUELO = new THREE.MeshStandardMaterial({color: new THREE.Color(0.2, 0.2, 0.2), roughness: 0.95, metalness: 0});
const escena = new THREE.Scene();
const edificio = new THREE.Group();
const etiquetas: Record<string, THREE.Mesh[]> = {};
const marcar = (m: THREE.Mesh, k: string) => { (etiquetas[k] ??= []).push(m); m.castShadow = m.receiveShadow = true; return m; };
const L = 32, ALTO = 60, PISO = 4;
const cara = (nombre: string) => {
  const g = new THREE.Group();
  for (let p = 0; p < ALTO / PISO; p++) {
    // Antepecho opaco (1,6 m) y vidrio (2,4 m) por planta, con montantes de acero cada 4 m.
    const ante = marcar(new THREE.Mesh(new THREE.PlaneGeometry(L, 1.6), PANEL), `panel-${nombre}`);
    ante.position.set(0, p * PISO + 0.8, 0);
    const vid = marcar(new THREE.Mesh(new THREE.PlaneGeometry(L, 2.4), VIDRIO), `vidrio-${nombre}`);
    vid.position.set(0, p * PISO + 1.6 + 1.2, 0);
    g.add(ante, vid);
  }
  for (let x = -L / 2; x <= L / 2 + 0.01; x += 4) {
    const m = marcar(new THREE.Mesh(new THREE.BoxGeometry(0.35, ALTO, 0.5), ACERO), `acero-${nombre}`);
    m.position.set(x, ALTO / 2, 0.25);
    g.add(m);
  }
  return g;
};
// Cada cara se construye en el plano XY con «arriba» en +Y y se lleva a su sitio: normal hacia +Z local → horizontal.
const ponerCara = (g: THREE.Group, azNormal: number) => {
  const a = (azNormal * Math.PI) / 180, n = new THREE.Vector3(Math.sin(a), Math.cos(a), 0);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1).cross(n).normalize(), new THREE.Vector3(0, 0, 1), n));
  g.quaternion.copy(q);
  g.position.copy(n.clone().multiplyScalar(L / 2));
  edificio.add(g);
};
ponerCara(cara('sol'), 135);
ponerCara(cara('sombra'), 225);
ponerCara(cara('n1'), 45);
ponerCara(cara('n2'), 315);
const techo = marcar(new THREE.Mesh(new THREE.PlaneGeometry(L, L), PANEL), 'techo');
techo.position.z = ALTO; techo.rotation.z = Math.PI / 4;
edificio.add(techo);
escena.add(edificio);
const suelo = marcar(new THREE.Mesh(new THREE.PlaneGeometry(600, 600), SUELO), 'suelo');
suelo.castShadow = false;
escena.add(suelo);
// Carro del catálogo delante, a escala real (crearPieza da la pieza en metros con z arriba).
const carro = crearPieza('leopard-2a7') ?? crearPieza('tanque');
if (carro) {
  // A 10 m de largo (la pieza del mapa viene en su propia escala) y apoyado en el suelo.
  const caja = new THREE.Box3().setFromObject(carro), tam = caja.getSize(new THREE.Vector3());
  carro.scale.setScalar(10 / Math.max(tam.x, tam.y, 1e-6));
  carro.rotation.z = 0.5;
  carro.updateMatrixWorld(true);
  const c2 = new THREE.Box3().setFromObject(carro);
  carro.position.set(-14, -70, -c2.min.z);
  carro.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) marcar(m, 'carro'); });
  escena.add(carro);
}

const camara = new THREE.PerspectiveCamera(42, W / H, 1, 5000);
camara.up.set(0, 0, 1);
camara.position.set(0, -118, 26);
camara.lookAt(0, 0, 24);

iluminar(escena);
const sol = escena.getObjectByName('luz-sol') as THREE.DirectionalLight;
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, {left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 800});

let estudio: THREE.Texture | null = null;
/** La luz de antes (main, 22-12): estudio de tres puntos, sala de estudio prefiltrada a 0,45 y el viraje fijo de hora dorada. */
const luzEstudio = (elev: number) => {
  estudio ??= new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04, 0.1, 100, {size: 64}).texture;
  escena.environment = estudio;
  escena.environmentIntensity = 0.45;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  const calidez = Math.min(1, Math.max(0, (40 - elev) / 30)), k = Math.min(1, Math.max(0, (calidez - 0.8) / 0.2));
  const luces: Record<string, [string, number]> = {'luz-sol': ['#FFF1DC', 2.6], 'luz-relleno': ['#BFD4F2', 0.75], 'luz-contra': ['#F4F8FF', 1.35]};
  for (const [n, [c, i]] of Object.entries(luces)) {
    const l = escena.getObjectByName(n) as THREE.DirectionalLight;
    l.color.set(c); l.intensity = i;
  }
  const hemi = escena.getObjectByName('luz-cielo') as THREE.HemisphereLight;
  hemi.color.set('#E9F1FF'); hemi.groundColor.set('#9A8F82'); hemi.intensity = 0.85;
  if (k > 0) {
    const base = new THREE.Color('#FFF1DE'), dorado = new THREE.Color('#FFF1DE').lerp(new THREE.Color('#FFE0BA'), k);
    sol.color.multiply(new THREE.Color(dorado.r / base.r, dorado.g / base.g, dorado.b / base.b));
    hemi.color.lerp(new THREE.Color('#B9CCE4').lerp(new THREE.Color('#8FA9DA'), k), k);
  }
};

const MASCARA: Record<string, [number, number, number]> = {
  'panel-sol': [255, 0, 0], 'panel-sombra': [0, 255, 0], 'vidrio-sol': [0, 0, 255], 'vidrio-sombra': [255, 255, 0],
  'acero-sol': [255, 0, 255], 'acero-sombra': [0, 255, 255], carro: [128, 0, 0],
};
const leer = () => {
  const gl = renderer.getContext();
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return px;
};

/** Pinta con el sol en (azimut, elevación) y devuelve la imagen y el color medio (sRGB 0–255) de cada parte. */
const pintar = async (modo: Modo, azimut: number, elevacion: number, albedo?: [number, number, number]) => {
  await precargarCieloFisico();
  fijarAlbedoPiezas(albedo);
  const a = (azimut * Math.PI) / 180, e = (elevacion * Math.PI) / 180;
  sol.position.set(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)).multiplyScalar(300);
  sol.target.position.set(0, 0, 0);
  sol.target.updateMatrixWorld();
  if (modo === 'fisico' || modo === 'fisico-estudio') {
    fijarSolPiezas({azimut, elevacion, calidez: Math.min(1, Math.max(0, (40 - elevacion) / 30))}, false);
    escena.userData.aspecto3d = 'estudio';
    ponerCieloFisico(escena, renderer, azimut);
    if (modo === 'fisico-estudio') renderer.toneMappingExposure = 0.92;
  } else luzEstudio(elevacion);
  escena.background = escena.environment; // el mismo cielo de fondo (en el malo conocido, la sala de estudio)
  renderer.render(escena, camara);
  const color = leer();
  const imagen = lienzo.toDataURL('image/png');
  // Máscara: cada parte con su color plano, sin luz ni tonos.
  const guardados = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const tono = renderer.toneMapping, fondo = escena.background, env = escena.environment;
  renderer.toneMapping = THREE.NoToneMapping;
  escena.background = new THREE.Color(0, 0, 0); escena.environment = null;
  escena.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    guardados.set(m, m.material);
    const k = Object.entries(etiquetas).find(([, v]) => v.includes(m))?.[0];
    const c = k && MASCARA[k] ? MASCARA[k] : [0, 0, 0];
    m.material = new THREE.MeshBasicMaterial({color: new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace)});
  });
  renderer.render(escena, camara);
  const masc = leer();
  for (const [m, mat] of guardados) m.material = mat;
  renderer.toneMapping = tono; escena.background = fondo; escena.environment = env;
  const medidas: Record<string, {rgb: number[]; rb: number; n: number}> = {};
  for (const [k, c] of Object.entries(MASCARA)) {
    const s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      // Solo los píxeles de dentro de la parte (los vecinos de la misma parte: fuera los bordes antialias).
      if (Math.abs(masc[o] - c[0]) < 3 && Math.abs(masc[o + 1] - c[1]) < 3 && Math.abs(masc[o + 2] - c[2]) < 3) {
        s[0] += color[o]; s[1] += color[o + 1]; s[2] += color[o + 2]; n++;
      }
    }
    const rgb = s.map((v) => v / Math.max(1, n));
    medidas[k] = {rgb: rgb.map((v) => Math.round(v * 10) / 10), rb: rgb[0] / Math.max(1e-6, rgb[2]), n};
  }
  return {imagen, medidas};
};
(globalThis as unknown as {eeCieloPrueba: unknown}).eeCieloPrueba = {pintar};
