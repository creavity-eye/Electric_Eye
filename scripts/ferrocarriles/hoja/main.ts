// Hoja comparativa de los ferrocarriles históricos: cada pieza 3D junto a su referencia (Commons) citada.
// Uso: npx vite --port 5795 --strictPort y node scripts/ferrocarriles/capturar.mjs
// ?solo=clave1,clave2 limita la hoja; ?az=, ?el= cambian el ángulo de todas.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {FERROCARRILES_HISTORICOS} from '../../../src/ferrocarriles-historicos';

const q = new URLSearchParams(location.search);
const claves = q.get('solo') ? q.get('solo')!.split(',') : Object.keys(FERROCARRILES_HISTORICOS);
const CW = 520;
const CH = 360;
const ROT = 54;
const PARES = 2;
const filas = Math.ceil(claves.length / PARES);
const W = CW * PARES * 2;
const H = (CH + ROT) * filas;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.setScissorTest(true);
const hoja = document.getElementById('hoja')!;
Object.assign(hoja.style, {width: `${W}px`, height: `${H}px`});
hoja.appendChild(renderer.domElement);
const entorno = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const suelo = new THREE.MeshStandardMaterial({color: '#CDBF9E', roughness: 1});
const AZ: Record<string, number> = {'trinchera-olive-mount-1830': 70, 'tunel-wapping-1829': 62, 'estacion-liverpool-road-1830': -30, 'puente-skerne-1825': 25};
const EL: Record<string, number> = {'trinchera-olive-mount-1830': 30, 'tunel-wapping-1829': 14, 'via-placas-1804': 35, 'via-vientre-pez-1825': 35, 'via-doble-cabeza-1840': 35};
const celdas: {escena: THREE.Scene; camara: THREE.Camera; x: number; y: number}[] = [];
const llamadas: Record<string, number> = {};

claves.forEach((clave, i) => {
  const f = FERROCARRILES_HISTORICOS[clave];
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#D9CCAE');
  escena.environment = entorno;
  escena.environmentIntensity = 0.35;
  const pieza = f.crear();
  pieza.scale.setScalar(pieza.userData.largoReal as number);
  pieza.rotation.z = (90 * Math.PI) / 180; // de costado: adelante = −x, a la izquierda (como las fotos de referencia, de lado)
  escena.add(pieza);
  let mallas = 0;
  pieza.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) mallas++;
  });
  llamadas[clave] = mallas;
  pieza.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(pieza);
  const c = caja.getCenter(new THREE.Vector3());
  const R = caja.getBoundingSphere(new THREE.Sphere()).radius;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), suelo);
  s.receiveShadow = true;
  s.position.z = -0.02 * R;
  escena.add(s);
  const sol = new THREE.DirectionalLight('#FFE2BC', 3.4);
  sol.position.set(c.x + R, c.y - R * 1.4, c.z + R * 1.8);
  sol.target.position.copy(c);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, {left: -R * 1.5, right: R * 1.5, top: R * 1.5, bottom: -R * 1.5, near: R * 0.05, far: R * 6});
  sol.shadow.bias = -0.0004;
  escena.add(sol, sol.target, new THREE.HemisphereLight('#E4ECF6', '#8E7E60', 0.5));
  const az = ((Number(q.get('az') ?? AZ[clave] ?? 18)) * Math.PI) / 180;
  const el = ((Number(q.get('el') ?? EL[clave] ?? 12)) * Math.PI) / 180;
  const cam = new THREE.PerspectiveCamera(24, CW / CH, R * 0.01, R * 30);
  cam.up.set(0, 0, 1);
  const d = (R / Math.sin((24 * Math.PI) / 360)) * 0.78;
  cam.position.set(c.x + d * Math.sin(az) * Math.cos(el), c.y - d * Math.cos(az) * Math.cos(el), c.z + d * Math.sin(el));
  cam.lookAt(c);
  const x = (i % PARES) * CW * 2;
  const y = Math.floor(i / PARES) * (CH + ROT);
  celdas.push({escena, camara: cam, x, y});
  const img = document.createElement('img');
  img.className = 'ref';
  img.src = `/${f.referencia.archivo}`;
  Object.assign(img.style, {left: `${x + CW}px`, top: `${y}px`, width: `${CW}px`, height: `${CH}px`});
  hoja.appendChild(img);
  const r = document.createElement('div');
  r.className = 'rotulo';
  Object.assign(r.style, {left: `${x}px`, top: `${y + CH}px`, width: `${CW * 2 - 1}px`, height: `${ROT - 1}px`, flexDirection: 'column', fontSize: '15px'});
  const per = f.periodo[1] >= 9999 ? `${f.periodo[0]}–hoy` : `${f.periodo[0]}–${f.periodo[1]}`;
  r.innerHTML = `${f.nombre} · ${per} · ${f.metros.join(' × ')} m · ${mallas} mallas<small style="margin:3px 0 0">Izq.: pieza 3D · Der.: ${f.referencia.commons.replace('https://commons.wikimedia.org/wiki/', '')} (${f.referencia.licencia}, ${f.referencia.autor})</small>`;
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
