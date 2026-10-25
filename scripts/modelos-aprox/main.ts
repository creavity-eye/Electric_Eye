// Hoja de las piezas que el arsenal por país daba como «≈» (Leopard 2A6/2E, F-16 Block 60, CF-188, Otomat, MANSUP, FDI, Miecznik), cada
// una con la pintura de su país del arsenal, en 3/4 con la luz del mapa. La fotografía scripts/modelos-aprox/capturar.mjs.
import * as THREE from 'three';
import {iluminar} from '../../src/modelos3d';
import {ARMAS_BLINDADOS} from '../../src/armas-blindados';
import {ARMAS_AVIONES_OCCIDENTE} from '../../src/armas-aviones-occidente';
import {ARMAS_MISILES_PAISES} from '../../src/armas-misiles-paises';
import {ARMAS_PAISES_HUECOS} from '../../src/armas-paises-huecos';

const PIEZAS: [string, string, string, {crear: (p?: string) => THREE.Group}][] = [
  ['leopard-2a6', 'ESP', 'Leopardo 2E / 2A6 · España', ARMAS_BLINDADOS['leopard-2a6']],
  ['f-16-block60', 'ARE', 'F-16F Block 60 · Emiratos', ARMAS_AVIONES_OCCIDENTE['f-16-block60']],
  ['cf-188', 'CAN', 'CF-188 Hornet · Canadá', ARMAS_AVIONES_OCCIDENTE['cf-188']],
  ['otomat', 'ITA', 'Otomat Mk2 / Teseo · Italia', ARMAS_MISILES_PAISES['otomat']],
  ['mansup', 'BRA', 'MANSUP · Brasil', ARMAS_MISILES_PAISES['mansup']],
  ['fdi', 'GRC', 'FDI HN Kimon · Grecia', ARMAS_PAISES_HUECOS['fdi']],
  ['miecznik', 'POL', 'Miecznik · Polonia', ARMAS_PAISES_HUECOS['miecznik']],
  ['leopard-2a6', 'SWE', 'Strv 122 (2A6) · Suecia', ARMAS_BLINDADOS['leopard-2a6']],
];
const q = new URLSearchParams(location.search);
const az = Number(q.get('az') ?? 40) * Math.PI / 180, el = Number(q.get('el') ?? 26) * Math.PI / 180;
const COLS = 4, CW = 900, CH = 620;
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
  const d = /fdi|miecznik/.test(clave) ? 2.4 : 1.8;
  cam.position.set(c.x + d * Math.cos(el) * Math.sin(az), c.y + d * Math.cos(el) * Math.cos(az), c.z + d * Math.sin(el));
  cam.lookAt(c);
  const x = (i % COLS) * CW, y = H - (Math.floor(i / COLS) + 1) * CH;
  ren.setViewport(x, y, CW, CH); ren.setScissor(x, y, CW, CH);
  ren.render(esc, cam);
  let tri = 0;
  o.traverse((m) => { const g = (m as THREE.Mesh).geometry; if ((m as THREE.Mesh).isMesh && g) tri += (g.index ? g.index.count : g.getAttribute('position').count) / 3; });
  informe[clave] = {tri: Math.round(tri), metros: o.userData.metros};
  const e = document.createElement('div');
  e.className = 'e'; e.textContent = nombre;
  e.style.left = `${(i % COLS) * CW + 18}px`; e.style.top = `${Math.floor(i / COLS) * CH + 12}px`;
  document.body.appendChild(e);
});
(window as unknown as {informe: unknown; listo: boolean}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
