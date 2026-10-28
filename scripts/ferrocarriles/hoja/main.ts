// Hoja comparativa de los ferrocarriles históricos: cada pieza 3D junto a su referencia (Commons) citada.
// Uso: npx vite --port 5795 --strictPort y node scripts/ferrocarriles/capturar.mjs
// ?solo=clave1,clave2 limita la hoja; ?az=, ?el= cambian el ángulo de todas.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {FERROCARRILES_HISTORICOS} from '../../../src/ferrocarriles-historicos';

const q = new URLSearchParams(location.search);
const claves = q.get('solo') ? q.get('solo')!.split(',') : Object.keys(FERROCARRILES_HISTORICOS);
const CW = 400;
const CH = 300;
const ROT = 54;
const PARES = 2;
const filas = Math.ceil(claves.length / PARES);
const W = CW * PARES * 3;
const H = (CH + ROT) * filas;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setScissorTest(true);
const hoja = document.getElementById('hoja')!;
Object.assign(hoja.style, {width: `${W}px`, height: `${H}px`});
hoja.appendChild(renderer.domElement);
const entorno = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const suelo = new THREE.MeshStandardMaterial({color: '#BDBAB4', roughness: 0.95});
const AZ: Record<string, number> = {'tren-shinkansen-serie-0-1964': -38, 'tren-tgv-sud-est-1981': -38, 'tren-fuxing-cr400af-2017': -38, 'trinchera-olive-mount-1830': 70, 'tunel-wapping-1829': 62, 'estacion-liverpool-road-1830': 210, 'puente-skerne-1825': 25};
const LAT: Record<string, number> = {'trinchera-olive-mount-1830': 30, 'tunel-wapping-1829': 10, 'via-placas-1804': 25, 'via-vientre-pez-1825': 25, 'via-doble-cabeza-1840': 25};
const EL: Record<string, number> = {'trinchera-olive-mount-1830': 30, 'tunel-wapping-1829': 14, 'via-placas-1804': 35, 'via-vientre-pez-1825': 35, 'via-doble-cabeza-1840': 35};
// Trenes largos: 3/4 desde delante (morro visible), algo acercada al morro sin cortar la composición.
const CERCA: Record<string, [number, number]> = {'tren-shinkansen-serie-0-1964': [0.8, 0.12], 'tren-tgv-sud-est-1981': [0.8, 0.12], 'tren-fuxing-cr400af-2017': [0.8, 0.12]};
const celdas: {escena: THREE.Scene; camara: THREE.Camera; x: number; y: number}[] = [];
const llamadas: Record<string, number> = {};

claves.forEach((clave, i) => {
  const f = FERROCARRILES_HISTORICOS[clave];
  // Estudio: fondo neutro, suelo con sombra suave y luz de tres puntos (clave cálida con sombra, relleno frío, contraluz).
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#D4D2CE');
  escena.environment = entorno;
  escena.environmentIntensity = 0.45;
  const pieza = f.crear();
  pieza.scale.setScalar(pieza.userData.largoReal as number);
  pieza.rotation.z = (90 * Math.PI) / 180; // de costado: adelante = −x, a la izquierda, como las fotos
  escena.add(pieza);
  let mallas = 0;
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      mallas++;
      o.castShadow = o.receiveShadow = true;
    }
  });
  llamadas[clave] = mallas;
  pieza.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(pieza);
  const c = caja.getCenter(new THREE.Vector3());
  const R = caja.getBoundingSphere(new THREE.Sphere()).radius;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(R * 12, R * 12), suelo);
  s.receiveShadow = true;
  s.position.z = -0.003 * R;
  escena.add(s);
  const clave3 = new THREE.DirectionalLight('#FFE6C8', 3.0);
  clave3.position.set(c.x + R * 1.2, c.y - R * 1.3, c.z + R * 1.9);
  clave3.target.position.copy(c);
  clave3.castShadow = true;
  clave3.shadow.mapSize.set(2048, 2048);
  clave3.shadow.radius = 4;
  Object.assign(clave3.shadow.camera, {left: -R * 1.4, right: R * 1.4, top: R * 1.4, bottom: -R * 1.4, near: R * 0.05, far: R * 6});
  clave3.shadow.bias = -0.0004;
  clave3.shadow.normalBias = R * 0.001;
  const relleno = new THREE.DirectionalLight('#C9D8FF', 0.7);
  relleno.position.set(c.x - R * 1.6, c.y - R * 0.6, c.z + R * 0.7);
  const contra = new THREE.DirectionalLight('#FFFFFF', 1.6);
  contra.position.set(c.x - R * 0.3, c.y + R * 2, c.z + R * 1.2);
  escena.add(clave3, clave3.target, relleno, contra, new THREE.HemisphereLight('#EEF2F8', '#8D8A84', 0.35));
  const vista = (azG: number, elG: number, cerca?: [number, number]) => {
    const az = (azG * Math.PI) / 180;
    const el = (elG * Math.PI) / 180;
    const cam = new THREE.PerspectiveCamera(24, CW / CH, R * 0.01, R * 30);
    cam.up.set(0, 0, 1);
    const d = (R / Math.sin((24 * Math.PI) / 360)) * 0.8 * ((q.get('zoom') ? undefined : cerca?.[0]) ?? Number(q.get('zoom') ?? 1));
    const foco = new THREE.Vector3(c.x - ((q.get('foco') ? undefined : cerca?.[1]) ?? Number(q.get('foco') ?? 0)) * R, c.y, c.z);
    cam.position.set(foco.x + d * Math.sin(az) * Math.cos(el), foco.y - d * Math.cos(az) * Math.cos(el), foco.z + d * Math.sin(el));
    cam.lookAt(foco);
    return cam;
  };
  const x = (i % PARES) * CW * 3;
  const y = Math.floor(i / PARES) * (CH + ROT);
  celdas.push({escena, camara: vista(Number(q.get('az') ?? AZ[clave] ?? 35), Number(q.get('el') ?? EL[clave] ?? 18), CERCA[clave]), x, y});
  celdas.push({escena, camara: vista(clave.startsWith('estacion') ? 180 : 0, LAT[clave] ?? 4), x: x + CW, y});
  const img = document.createElement('img');
  img.className = 'ref';
  img.src = `/${f.referencia.archivo}`;
  Object.assign(img.style, {left: `${x + CW * 2}px`, top: `${y}px`, width: `${CW}px`, height: `${CH}px`});
  hoja.appendChild(img);
  const r = document.createElement('div');
  r.className = 'rotulo';
  Object.assign(r.style, {left: `${x}px`, top: `${y + CH}px`, width: `${CW * 3 - 1}px`, height: `${ROT - 1}px`, flexDirection: 'column', fontSize: '15px'});
  const per = f.periodo[1] >= 9999 ? `${f.periodo[0]}–hoy` : `${f.periodo[0]}–${f.periodo[1]}`;
  r.innerHTML = `${f.nombre} · ${per} · ${f.metros.join(' × ')} m · ${mallas} mallas<small style="margin:3px 0 0">Pieza 3D a 3/4 y de lado · Referencia: ${f.referencia.commons.replace('https://commons.wikimedia.org/wiki/', '')} (${f.referencia.licencia}, ${f.referencia.autor})</small>`;
  hoja.appendChild(r);
});

renderer.setClearColor('#1E2124');
renderer.setScissor(0, 0, W, H);
renderer.setViewport(0, 0, W, H);
renderer.clear();
for (const c of celdas) {
  const yb = H - c.y - CH;
  renderer.setViewport(c.x, yb, CW, CH);
  renderer.setScissor(c.x, yb, CW, CH);
  renderer.render(c.escena, c.camara);
}
await Promise.all([...document.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => (i.onload = i.onerror = r)))));
(window as unknown as {llamadas: unknown}).llamadas = llamadas;
(window as unknown as {listo: boolean}).listo = true;
