// Hoja de detalle de los modelos de la misión (src/modelos-nuevos.ts): Starship, Super Heavy y la torre, de cerca y
// sin efectos, con la misma luz que la capa del mapa. Seis paneles: losetas y alerones con su bisagra, los 33 Raptor
// desde abajo (faldón, escudo, botas y copas), aletas de rejilla y anillo de separación en caliente, la torre entera
// y los palillos con sus raíles. window.listo marca el final.
// Uso: npx vite --port 5871 --strictPort y node scripts/starship-mision/capturar.mjs modelo
import * as THREE from 'three';
import {POS_SOL} from '../../src/estelas';
import {starship, superHeavy, torreLanzamiento} from '../../src/modelos-nuevos';

declare global {
  interface Window {
    listo?: boolean;
    error?: string;
  }
}

const salida = document.getElementById('salida') as HTMLCanvasElement;
const ctx = salida.getContext('2d')!;
const W = 960;
const H = 640;
const cab = 56;
const FUENTE = '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);

type Panel = {pieza: () => THREE.Object3D; mira: [number, number, number]; d: number; az: number; el: number; fov?: number;
  tit: string; sub: string; prep?: (o: THREE.Object3D) => void};

const PANELES: Panel[] = [
  {pieza: starship, mira: [0, 0, 26], d: 100, az: -30, el: 6, tit: 'Starship', sub: 'losetas hexagonales en la panza, alerones con bisagra y actuador',
    prep: (o) => (o.userData.aletas as THREE.Object3D[]).forEach((a) => (a.rotation.z = (a.userData.lado as number) * 0.25))},
  {pieza: starship, mira: [5.6, -0.8, 7.5], d: 24, az: 55, el: 10, tit: 'Alerón de popa', sub: 'carenado de la bisagra, herrajes y losetas'},
  {pieza: superHeavy, mira: [0, 0, 1], d: 24, az: 20, el: -62, tit: 'Super Heavy desde abajo', sub: '33 Raptor: 13 con bota térmica, 20 en sus copas; faldón y escudo'},
  {pieza: superHeavy, mira: [0, 0, 66], d: 30, az: 30, el: 18, tit: 'Aletas de rejilla y anillo', sub: 'celosía en cajón y anillo de separación en caliente con ventanas'},
  {pieza: torreLanzamiento, mira: [10, 0, 72], d: 260, az: -130, el: 10, tit: 'Torre de lanzamiento', sub: 'celosía, raíles del carro, cabrestantes y mesa'},
  {pieza: torreLanzamiento, mira: [8, 0, 98], d: 62, az: -150, el: 26, tit: 'Palillos', sub: 'raíles de captura, carros amortiguadores y cilindros hidráulicos'},
  {pieza: torreLanzamiento, mira: [0, 0, 12], d: 70, az: -40, el: 16, tit: 'Mesa de lanzamiento', sub: 'tablero en cajón, faldón, 20 mordazas, capó BQD y deflector con agua'},
  {pieza: torreLanzamiento, mira: [0, 0, 10], d: 330, az: -50, el: 32, tit: 'Explanada', sub: 'losa de hormigón, trinchera de llamas, caminos, vallado y depósitos'},
  {pieza: superHeavy, mira: [0, 0, 36], d: 115, az: 20, el: 4, tit: 'Super Heavy cargado', sub: 'escarcha opaca en los depósitos de oxígeno y metano llenos'},
];

const pintar = (p: Panel, x0: number, y0: number) => {
  const escena = new THREE.Scene();
  const g = new THREE.Color('#D9DEE2');
  escena.background = g;
  escena.add(new THREE.HemisphereLight('#FFFFFF', '#A39C93', 1.7));
  const sol = new THREE.DirectionalLight('#FFF8EE', 2.1);
  sol.position.copy(POS_SOL);
  escena.add(sol, sol.target);
  const o = p.pieza();
  p.prep?.(o);
  escena.add(o);
  const suelo = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshLambertMaterial({color: '#E8DABB'}));
  suelo.position.z = -0.02;
  if (p.el > 0) escena.add(suelo);
  const cam = new THREE.PerspectiveCamera(p.fov ?? 30, W / H, 0.5, 5000);
  cam.up.set(0, 0, 1);
  const a = (p.az * Math.PI) / 180;
  const e = (p.el * Math.PI) / 180;
  const m = new THREE.Vector3(...p.mira);
  cam.position.set(m.x + Math.cos(e) * Math.sin(a) * p.d, m.y - Math.cos(e) * Math.cos(a) * p.d, m.z + Math.sin(e) * p.d);
  cam.lookAt(m);
  renderer.render(escena, cam);
  ctx.drawImage(renderer.domElement, x0, y0, W, H);
  ctx.fillStyle = 'rgba(250,246,238,0.93)';
  ctx.font = `600 22px ${FUENTE}`;
  const w1 = ctx.measureText(p.tit).width;
  ctx.font = `17px ${FUENTE}`;
  const w2 = ctx.measureText(p.sub).width;
  ctx.fillRect(x0 + 10, y0 + H - 74, Math.max(w1, w2) + 24, 64);
  ctx.fillStyle = '#1E1A16';
  ctx.font = `600 22px ${FUENTE}`;
  ctx.fillText(p.tit, x0 + 22, y0 + H - 46);
  ctx.fillStyle = '#5A5248';
  ctx.font = `17px ${FUENTE}`;
  ctx.fillText(p.sub, x0 + 22, y0 + H - 21);
  ctx.strokeStyle = '#F4EFE6';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, W, H);
};

try {
  const cols = 3;
  salida.width = W * cols;
  salida.height = cab + H * Math.ceil(PANELES.length / cols);
  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(0, 0, salida.width, salida.height);
  ctx.fillStyle = '#1E1A16';
  ctx.font = `600 26px ${FUENTE}`;
  ctx.fillText('Starship, Super Heavy y la torre: detalle de los modelos (sin efectos, a escala real)', 18, 37);
  PANELES.forEach((p, i) => pintar(p, (i % cols) * W, cab + Math.floor(i / cols) * H));
  window.listo = true;
} catch (e) {
  window.error = String(e);
}
