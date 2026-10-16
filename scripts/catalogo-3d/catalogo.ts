// Hoja de catálogo de las piezas 3D: cada modelo sobre un mar neutro, con la misma cámara en 3/4, la luz y el
// acabado del mapa (iluminar() de src/modelos3d.ts) y su sombra proyectada (src/estelas.ts). La fotografía
// scripts/catalogo-3d/capturar.mjs. Parámetros: ?detalle=<modelo>&az=<grados>&el=<grados>&dist=<largos>.
import * as THREE from 'three';
import {REALES} from '../../src/modelos-reales';
import {crearContacto, fueraDeTonos, iluminar} from '../../src/modelos3d';
import {crearSombra, ponerSombra, siluetaSombra} from '../../src/estelas';

const MAR = '#A9C2CC';
const NOMBRES: [string, string][] = [
  ['portaaviones', 'Portaaviones (Nimitz)'], ['destructor', 'Destructor (Arleigh Burke)'], ['submarino', 'Submarino (Virginia)'],
  ['petrolero', 'Petrolero VLCC'], ['portacontenedores', 'Portacontenedores'], ['granelero', 'Granelero'],
  ['tanque', 'Carro (tipo Abrams)'], ['tanque-sep', 'Carro (Abrams sin TUSK)'], ['avion', 'Caza (tipo F-35)'], ['helicoptero', 'Helicóptero (tipo Apache)'],
  ['dron-ala', 'MQ-9 Reaper'], ['shahed', 'Shahed-136'], ['misil', 'Misil'], ['dron', 'Cuadricóptero'], ['enjambre', 'Enjambre (Shahed)'],
];
/** Altura de vuelo en la hoja (en largos): menor que en el mapa para que la pieza y su sombra quepan en la celda. */
const VUELO: Record<string, number> = {avion: 0.22, helicoptero: 0.18, 'dron-ala': 0.2, shahed: 0.2, enjambre: 0.2, misil: 0.2, dron: 0.18};

const q = new URLSearchParams(location.search);
const detalle = q.get('detalle');
const COLS = 5;
const CW = detalle ? 1600 : 460;
const CH = detalle ? 1000 : 330;
const lista = detalle ? NOMBRES.filter(([n]) => n === detalle) : NOMBRES;
const filas = Math.ceil(lista.length / (detalle ? 1 : COLS));
const W = detalle ? CW : CW * COLS;
const H = CH * filas;

const lienzo = document.createElement('canvas');
lienzo.width = W;
lienzo.height = H;
const hoja = document.getElementById('hoja')!;
hoja.style.width = `${W}px`;
hoja.style.height = `${H}px`;
hoja.appendChild(lienzo);
const renderer = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.setScissorTest(true);

const construir = (nombre: string) => {
  if (nombre !== 'enjambre') return REALES[nombre]({bando: '#C74227'});
  const g = new THREE.Group();
  for (const [x, y] of [[0, 0.3], [-0.3, 0.05], [0.3, 0.05], [-0.15, -0.25], [0.15, -0.25]]) {
    const s = REALES.shahed({bando: '#C74227'});
    s.scale.setScalar(0.42);
    s.position.set(x, y, (x * 7 + y * 3) % 0.08);
    g.add(s);
  }
  return g;
};

/** Triángulos y llamadas de dibujo de una pieza (lo que cuesta en la GPU). */
const contar = (o: THREE.Object3D) => {
  let tris = 0;
  let llamadas = 0;
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    const n = g.index ? g.index.count : g.attributes.position.count;
    if (Array.isArray(m.material) && g.groups.length) {
      llamadas += g.groups.length;
      tris += g.groups.reduce((a, gr) => a + Math.min(gr.count, n - gr.start), 0) / 3;
    } else {
      llamadas += 1;
      tris += n / 3;
    }
  });
  return {tris: Math.round(tris), llamadas};
};

const rumbo = Number(q.get('rumbo') ?? 62);
const az = (Number(q.get('az') ?? 200) * Math.PI) / 180; // desde dónde mira la cámara (grados, 180 = desde el sur)
const el = (Number(q.get('el') ?? 30) * Math.PI) / 180;
const dist = Number(q.get('dist') ?? (detalle ? 2.4 : 2.6));
const objetivoZ = Number(q.get('oz') ?? 0.04);
const resultado: Record<string, {tris: number; llamadas: number; ms: number}> = {};

lista.forEach(([nombre, rotulo], i) => {
  const t0 = performance.now();
  const escena = new THREE.Scene();
  escena.background = new THREE.Color(MAR);
  iluminar(escena, renderer);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({color: MAR}));
  suelo.renderOrder = -10;
  escena.add(suelo);
  const modelo = construir(nombre);
  const giro = new THREE.Group();
  giro.add(modelo);
  // Mancha de contacto bajo cascos y carro, como en el mapa (modelos3d.ts).
  if (modelo.userData.naval || nombre === 'tanque') {
    const c = crearContacto((modelo.userData.manga as number | undefined) ?? 0.06);
    (c.material as THREE.MeshBasicMaterial).opacity = modelo.userData.naval ? 0.28 : 0.45;
    giro.add(c);
  }
  giro.rotation.z = (-rumbo * Math.PI) / 180;
  const altura = VUELO[nombre] ?? 0;
  giro.position.z = altura;
  escena.add(giro);
  const sombra = crearSombra();
  ponerSombra(sombra, siluetaSombra(nombre, modelo, rumbo, altura));
  (sombra.material as THREE.MeshBasicMaterial).opacity = altura > 0 ? 0.2 / (1 + altura * 3) : 0.3;
  escena.add(sombra);
  resultado[nombre] = {...contar(modelo), ms: Math.round(performance.now() - t0)};
  const cam = new THREE.PerspectiveCamera(detalle ? 24 : 26, CW / CH, 0.01, 100);
  cam.up.set(0, 0, 1);
  // Encuadre por la esfera que envuelve la pieza (un caza es casi tan ancho como largo; un buque, no).
  const esfera = new THREE.Box3().setFromObject(giro).getBoundingSphere(new THREE.Sphere());
  const d = dist * Math.max(0.55, esfera.radius);
  const zc = esfera.center.z * 0.5 + objetivoZ;
  cam.position.set(esfera.center.x + Math.sin(az) * Math.cos(el) * d, esfera.center.y + Math.cos(az) * Math.cos(el) * d, zc + Math.sin(el) * d);
  cam.lookAt(esfera.center.x, esfera.center.y, zc);
  const col = detalle ? 0 : i % COLS;
  const fila = detalle ? 0 : Math.floor(i / COLS);
  const x = col * CW;
  const y = H - (fila + 1) * CH; // el visor de WebGL cuenta desde abajo
  renderer.setViewport(x, y, CW, CH);
  renderer.setScissor(x, y, CW, CH);
  fueraDeTonos(escena);
  // ?tono=aces|agx|no: comparar curvas de tone mapping (por omisión, la del mapa).
  const tono = q.get('tono');
  if (tono) renderer.toneMapping = {aces: THREE.ACESFilmicToneMapping, agx: THREE.AgXToneMapping, no: THREE.NoToneMapping}[tono] ?? renderer.toneMapping;
  renderer.render(escena, cam);
  if (!detalle) {
    const r = document.createElement('div');
    r.className = 'rotulo';
    r.style.left = `${x + 16}px`;
    r.style.top = `${fila * CH + 12}px`;
    r.innerHTML = `${rotulo}<small>${resultado[nombre].tris.toLocaleString('es')} triángulos · ${resultado[nombre].llamadas} llamadas</small>`;
    hoja.appendChild(r);
  }
});
// Celdas sobrantes de la última fila: mar liso.
(window as unknown as {__catalogo: unknown}).__catalogo = {listo: true, W, H, resultado};
