// Hoja de la segunda tanda de aproximaciones del arsenal por país (RBS 70 / NG, Starstreak LML, Agosta 90B, Hai Lung),
// cada una con la pintura de su país, en 3/4 con la luz del mapa. La fotografía scripts/aprox-arsenal-2/capturar.mjs.
import * as THREE from 'three';
import {iluminar} from '../../src/modelos3d';
import {ARMAS_APROX_2 as A} from '../../src/armas-aprox-2';

const PIEZAS: [string, string, string, {crear: (p?: string) => THREE.Group}][] = [
  ['rbs-70', 'BRA', 'RBS 70 · Brasil', A['rbs-70']],
  ['rbs-70', 'CAN', 'RBS 70 NG · Canadá', A['rbs-70']],
  ['starstreak', 'IDN', 'Starstreak LML · Indonesia', A['starstreak']],
  ['agosta-90b', 'PAK', 'Agosta 90B · Pakistán', A['agosta-90b']],
  ['hai-lung', 'TWN', 'Hai Lung · Taiwán', A['hai-lung']],
];
const q = new URLSearchParams(location.search);
const az = Number(q.get('az') ?? 40) * Math.PI / 180, el = Number(q.get('el') ?? 26) * Math.PI / 180;
const COLS = 3, CW = 900, CH = 620;
const W = CW * COLS, H = CH * Math.ceil(PIEZAS.length / COLS);
const canvas = document.getElementById('r') as HTMLCanvasElement;
const ren = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true});
ren.setSize(W, H, false);
canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
ren.shadowMap.enabled = true;
ren.setScissorTest(true);
ren.toneMapping = THREE.ACESFilmicToneMapping;
const informe: Record<string, unknown> = {};
PIEZAS.forEach(([clave, pais, nombre, arma], i) => {
  const esc = new THREE.Scene();
  esc.background = new THREE.Color('#A9C2CC');
  esc.up = new THREE.Vector3(0, 0, 1);
  const o = arma.crear(pais);
  esc.add(o);
  try { iluminar(esc, ren); } catch (e) { console.warn(String(e)); }
  if (!esc.children.some((c) => (c as THREE.Light).isLight)) {
    esc.add(new THREE.HemisphereLight('#ffffff', '#6d7a80', 1.4));
    const d = new THREE.DirectionalLight('#fff4e0', 2.2); d.position.set(-2, -3, 4); esc.add(d);
  }
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({color: '#A9C2CC', roughness: 1}));
  const bb = new THREE.Box3().setFromObject(o);
  suelo.position.z = bb.min.z - 0.002;
  if (!o.userData.vuela) esc.add(suelo);
  const c = bb.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, CW / CH, 0.01, 50);
  cam.up.set(0, 0, 1);
  const alto = bb.getSize(new THREE.Vector3()).z;
  const d = o.userData.naval ? 1.25 : Math.max(1.55, alto * 2.6);
  cam.position.set(c.x + d * Math.cos(el) * Math.sin(az), c.y + d * Math.cos(el) * Math.cos(az), c.z + d * Math.sin(el));
  cam.lookAt(c);
  const x = (i % COLS) * CW, y = H - (Math.floor(i / COLS) + 1) * CH;
  ren.setViewport(x, y, CW, CH); ren.setScissor(x, y, CW, CH);
  ren.render(esc, cam);
  let tri = 0;
  o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if ((m as THREE.Mesh).isMesh && g) tri += (g.index ? g.index.count : g.getAttribute('position').count) / 3; });
  informe[clave + '|' + pais] = {tri: Math.round(tri), metros: o.userData.metros};
  const e = document.createElement('div');
  e.className = 'e'; e.textContent = nombre;
  e.style.left = `${(i % COLS) * CW + 18}px`; e.style.top = `${Math.floor(i / COLS) * CH + 12}px`;
  document.body.appendChild(e);
});
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
