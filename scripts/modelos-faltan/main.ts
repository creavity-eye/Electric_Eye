// Hoja de las piezas que faltaban al arsenal por país, tandas 1–5 (la 5: T-55 y Skyshield), cada
// una con la pintura de su país del arsenal, en 3/4 con la luz del mapa. La fotografía scripts/modelos-faltan/capturar.mjs.
import * as THREE from 'three';
import {iluminar} from '../../src/modelos3d';
import {ARMAS_BLINDADOS} from '../../src/armas-blindados';
import {ARMAS_AVIONES_ORIENTE} from '../../src/armas-aviones-oriente';
import {ARMAS_MISILES} from '../../src/armas-misiles';
import {ARMAS_PAISES_HUECOS} from '../../src/armas-paises-huecos';
import {ARMAS_AVIONES_OCCIDENTE} from '../../src/armas-aviones-occidente';
import {ARMAS_MISILES_PAISES} from '../../src/armas-misiles-paises';
import {ARMAS_NAVALES_PAISES} from '../../src/armas-navales-paises';
import {ARMAS_AEREO_DEFENSA} from '../../src/armas-aereo-defensa';

type Fila = [string, string, string, {crear: (p?: string) => THREE.Group}];
// Lote 1 (por defecto): T-64BV, Challenger 2, Type 96A, J-16, F-4E, S-300PS.
const LOTE1: Fila[] = [
  ['t-64bv', 'UKR', 'T-64BV · Ucrania', ARMAS_BLINDADOS['t-64bv']],
  ['challenger-2', 'GBR', 'Challenger 2 · Reino Unido', ARMAS_BLINDADOS['challenger-2']],
  ['type-96a', 'CHN', 'Type 96A · China', ARMAS_BLINDADOS['type-96a']],
  ['j-16', 'CHN', 'J-16 · China', ARMAS_AVIONES_ORIENTE['j-16']],
  ['f-4e', 'IRN', 'F-4E Phantom II · Irán', ARMAS_PAISES_HUECOS['f-4e']],
  ['s-300', 'UKR', 'S-300PS (5P85S) · Ucrania', ARMAS_MISILES['s-300']],
];
// Lote 2 (?lote=2): F-15J, K1A1, Leopard 1A5, Gepard 1A2, Leopard 2A4, M60T, T-90S.
const LOTE2: Fila[] = [
  ['f-15j', 'JPN', 'F-15J · Japón', ARMAS_AVIONES_OCCIDENTE['f-15j']],
  ['k1a1', 'KOR', 'K1A1 · Corea del Sur', ARMAS_BLINDADOS['k1a1']],
  ['leopard-1a5', 'BRA', 'Leopard 1A5BR · Brasil', ARMAS_BLINDADOS['leopard-1a5']],
  ['gepard-1a2', 'BRA', 'Gepard 1A2 · Brasil', ARMAS_BLINDADOS['gepard-1a2']],
  ['leopard-2a4', 'TUR', 'Leopard 2A4 · Turquía', ARMAS_BLINDADOS['leopard-2a4']],
  ['m60t', 'TUR', 'M60T Sabra · Turquía', ARMAS_BLINDADOS['m60t']],
  ['t-90s', 'IND', 'T-90S Bhishma · India', ARMAS_BLINDADOS['t-90s']],
];
// Lote 3 (?lote=3): Gripen C/D, Strv 122, Leopard 2A6, Kh-35, RBS 15.
const LOTE3: Fila[] = [
  ['gripen-c', 'SWE', 'JAS 39 Gripen C · Suecia', ARMAS_AVIONES_OCCIDENTE['gripen-c']],
  ['strv-122', 'SWE', 'Stridsvagn 122 · Suecia', ARMAS_BLINDADOS['strv-122']],
  ['leopard-2a6', 'GRC', 'Leopard 2A6 HEL · Grecia', ARMAS_BLINDADOS['leopard-2a6']],
  ['kh-35', 'VNM', 'Kh-35 Uran · Vietnam', ARMAS_MISILES_PAISES['kh-35']],
  ['rbs-15', 'SWE', 'RBS 15 Mk3 · Suecia', ARMAS_MISILES_PAISES['rbs-15']],
  ['gripen', 'SWE', 'Gripen E (comparación)', ARMAS_AVIONES_OCCIDENTE['gripen']],
];
// Lote 4 (?lote=4): Baynunah, Choe Hyon, S-300VM, Pongae-5, Siper.
const LOTE4: Fila[] = [
  ['baynunah', 'ARE', 'Baynunah · Emiratos', ARMAS_NAVALES_PAISES['baynunah']],
  ['choe-hyon', 'PRK', 'Choe Hyon · Corea del Norte', ARMAS_NAVALES_PAISES['choe-hyon']],
  ['s-300vm', 'EGY', 'S-300VM (9A83M) · Egipto', ARMAS_AEREO_DEFENSA['s-300vm']],
  ['pongae-5', 'PRK', 'Pongae-5 / KN-06 · Corea del Norte', ARMAS_AEREO_DEFENSA['pongae-5']],
  ['siper', 'TUR', 'Siper Blok 1 · Turquía', ARMAS_AEREO_DEFENSA['siper']],
];
// Lote 5 (?lote=5): T-55 vietnamita y Skyshield indonesio, con el T-64BV y el Gepard para comparar.
const LOTE5: Fila[] = [
  ['t-55', 'VNM', 'T-54B / T-55 · Vietnam', ARMAS_BLINDADOS['t-55']],
  ['skyshield', 'IDN', 'Oerlikon Skyshield 35 mm · Indonesia', ARMAS_BLINDADOS['skyshield']],
  ['t-64bv', 'UKR', 'T-64BV (comparación)', ARMAS_BLINDADOS['t-64bv']],
];
const q = new URLSearchParams(location.search);
const PIEZAS = ({'2': LOTE2, '3': LOTE3, '4': LOTE4, '5': LOTE5} as Record<string, Fila[]>)[q.get('lote') ?? ''] ?? LOTE1;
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
  if (!/j-16|f-4e|f-15j|gripen|kh-35|rbs-15/.test(clave)) esc.add(suelo);
  const c = bb.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, CW / CH, 0.01, 50);
  cam.up.set(0, 0, 1);
  const d = /baynunah|choe/.test(clave) ? 1.6 : 2.8;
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
