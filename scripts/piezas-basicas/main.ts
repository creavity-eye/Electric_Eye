// Banco de pruebas de las «piezas básicas» subidas al listón de los vehículos aprobados (tractor, cosechadora y camión
// minero de src/modelos-civiles-ciudad.ts), de los misiles nuevos y del lanzamiento de Starship a escala de mapa.
// Vistas (la captura la hace capturar.mjs; window.listo marca el final):
// · ?vista=pieza&f=t|e|c&k=<clave>&p=x,y,z&d=<m>&az=<°>&el=<°>&suelo=tierra|mar|costa&titulo=…  Primer plano de una
//   pieza del catálogo civil (t = transporte, e = energía, c = ciudad) a escala real: la cámara mira al punto p (metros,
//   en el marco en que se construye la pieza) desde d metros. Así se encuadra una parte (la locomotora del tren, la
//   proa del crucero) sin depender del encuadre automático.
// · ?vista=misiles  Hoja de los misiles añadidos (Kheibar Shekan, Hwasong-18, DF-26) con su rótulo y medidas.
// · ?vista=starship&antes=1  El lanzamiento de Starship como lo pinta la capa del editor (src/capa-ataques.ts): ×35,
//   sobre un mapa de atlas de ~300 km de ancho, con la PANTALLA del efecto activa (mínimos en píxeles). Cuatro momentos.
// Luz: entorno PMREM (RoomEnvironment), ACES, sol cálido con sombras, relleno frío y contraluz; suelo beis o mar.
// Uso: npx vite --port 5797 --strictPort (desde la raíz) y node scripts/piezas-basicas/capturar.mjs
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CIVILES_TRANSPORTE} from '../../src/modelos-civiles-transporte';
import {ENERGIA} from '../../src/modelos-civiles-energia';
import {CIVILES_CIUDAD} from '../../src/modelos-civiles-ciudad';
import {ARMAS_MISILES, triangulosMisiles} from '../../src/armas-misiles';
import {ARMAS_AVIONES_OCCIDENTE} from '../../src/armas-aviones-occidente';
import {fijarFoco, lanzamientoStarship, LANZAMIENTO, PANTALLA} from '../../src/efectos-ataque';
import {POS_SOL} from '../../src/estelas';

const q = new URLSearchParams(location.search);
const vista = q.get('vista') ?? 'pieza';
const salida = document.getElementById('salida') as HTMLCanvasElement;
const ctx = salida.getContext('2d')!;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const entorno = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const FUENTE = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

/** Papel de atlas: color base con grano suave (semilla fija). */
let semilla = 11;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
const papel = (base: string, var_: number, rep: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = base;
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = azar() < 0.5 ? 0 : 255;
    x.fillStyle = `rgba(${v},${v},${v},${azar() * var_})`;
    x.fillRect(azar() * 512, azar() * 512, 2 + azar() * 6, 2 + azar() * 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  return t;
};
const TIERRA = () => new THREE.MeshStandardMaterial({map: papel('#D3C9B5', 0.025, 40), roughness: 1});
const MAR = () => new THREE.MeshStandardMaterial({map: papel('#A9C2CC', 0.015, 40), roughness: 0.5});
const plano = (e: THREE.Object3D, m: THREE.Material, w: number, l: number, x: number, y: number, z = -0.02) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l), m);
  o.position.set(x, y, z);
  o.receiveShadow = true;
  e.add(o);
};

/** Luces de estudio sobre (centro, radio): sol cálido del sureste con sombras, relleno frío y contraluz. */
const luces = (e: THREE.Scene, centro: THREE.Vector3, R: number) => {
  e.environment = entorno;
  e.environmentIntensity = 0.34;
  const sol = new THREE.DirectionalLight('#FFDDB0', 3.6);
  sol.position.set(centro.x + R * 1.3, centro.y - R * 1.0, centro.z + R * 1.6);
  sol.target.position.copy(centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  const s = R * 1.3;
  Object.assign(sol.shadow.camera, {left: -s, right: s, top: s, bottom: -s, near: R * 0.05, far: R * 6});
  sol.shadow.bias = -0.0003;
  sol.shadow.normalBias = R * 0.0008;
  e.add(sol, sol.target);
  const relleno = new THREE.DirectionalLight('#BCD0FF', 0.4);
  relleno.position.set(centro.x - R * 1.5, centro.y + R * 1.2, centro.z + R * 0.8);
  const contra = new THREE.DirectionalLight('#D8E6FF', 1.3);
  contra.position.set(centro.x - R * 0.4, centro.y + R * 2, centro.z + R * 0.6);
  e.add(relleno, contra, new THREE.HemisphereLight('#DDE8F5', '#9C8A68', 0.18));
};

const sombrear = (o: THREE.Object3D) => o.traverse((x) => {
  const m = x as THREE.Mesh;
  if (!m.isMesh) return;
  const t = (m.material as THREE.Material).transparent;
  m.castShadow = !t;
  m.receiveShadow = true;
});

const triangulos = (o: THREE.Object3D) => triangulosMisiles(o);

/** Cámara en azimut az (0 = desde el sur, positivo hacia el este) y elevación el, a d del objetivo. */
const camara = (w: number, h: number, obj: THREE.Vector3, d: number, az: number, el: number, fov = 26) => {
  const c = new THREE.PerspectiveCamera(fov, w / h, d * 0.01, d * 40);
  c.up.set(0, 0, 1);
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  c.position.set(obj.x + d * Math.sin(a) * Math.cos(e), obj.y - d * Math.cos(a) * Math.cos(e), obj.z + d * Math.sin(e));
  c.lookAt(obj);
  c.updateMatrixWorld(true);
  return c;
};

const rotulo = (x: number, y: number, h: number, titulo: string, sub: string, oscuro = false) => {
  const t = Math.round(h * 0.036);
  const s = Math.round(h * 0.026);
  const pad = h * 0.018;
  ctx.font = `600 ${t}px ${FUENTE}`;
  const w1 = ctx.measureText(titulo).width;
  ctx.font = `${s}px ${FUENTE}`;
  const w2 = ctx.measureText(sub).width;
  const alto = t + s + pad * 3;
  ctx.fillStyle = oscuro ? 'rgba(10,16,26,0.78)' : 'rgba(250,246,238,0.92)';
  ctx.fillRect(x + pad, y + h - alto - pad, Math.max(w1, w2) + pad * 2, alto);
  ctx.fillStyle = oscuro ? '#F2F4F7' : '#1E1A16';
  ctx.font = `600 ${t}px ${FUENTE}`;
  ctx.fillText(titulo, x + pad * 2, y + h - alto + t * 0.9);
  ctx.fillStyle = oscuro ? '#AEB8C6' : '#5A5248';
  ctx.font = `${s}px ${FUENTE}`;
  ctx.fillText(sub, x + pad * 2, y + h - pad * 2.2);
};

const pintar = (e: THREE.Scene, c: THREE.Camera, x: number, y: number, w: number, h: number) => {
  renderer.setSize(w, h, false);
  renderer.render(e, c);
  ctx.drawImage(renderer.domElement, x, y, w, h);
};

// ── Pieza del catálogo civil a escala real ────────────────────────────────────

const FAMILIAS: Record<string, Record<string, () => THREE.Group>> = {t: CIVILES_TRANSPORTE, e: ENERGIA, c: CIVILES_CIUDAD};

/** Devuelve la pieza en metros y el grupo en cuyo marco se construyó (el que contiene directamente las mallas). */
const enMetros = (n: THREE.Group) => {
  const esc = n.children[0];
  n.scale.setScalar(1 / esc.scale.x);
  let marco: THREE.Object3D = esc;
  const cola: THREE.Object3D[] = [esc];
  while (cola.length) {
    const o = cola.shift()!;
    if (o.children.some((x) => (x as THREE.Mesh).isMesh)) {
      marco = o;
      break;
    }
    cola.push(...o.children);
  }
  n.updateMatrixWorld(true);
  return marco;
};

const vistaPieza = () => {
  const W = Number(q.get('w') ?? 1600);
  const H = Number(q.get('h') ?? 1000);
  salida.width = W;
  salida.height = H;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = Number(q.get('exp') ?? 0.86);
  const [f, k] = [q.get('f') ?? 't', q.get('k') ?? 'tren-mercancias'];
  const e = new THREE.Scene();
  const pieza = FAMILIAS[f][k]();
  const tri = triangulos(pieza);
  const marco = enMetros(pieza);
  e.add(pieza);
  sombrear(pieza);
  const [px, py, pz] = (q.get('p') ?? '0,0,0').split(',').map(Number);
  let obj = marco.localToWorld(new THREE.Vector3(px, py, pz));
  let d = Number(q.get('d') ?? 60);
  if (q.get('auto')) {
    // Encuadre automático de la pieza entera: centro de su caja y distancia según el radio.
    const bb = new THREE.Box3().setFromObject(pieza);
    obj = bb.getCenter(new THREE.Vector3());
    d = bb.getSize(new THREE.Vector3()).length() * 1.7;
  }
  const suelo = q.get('suelo') ?? 'tierra';
  if (suelo === 'mar') plano(e, MAR(), 6000, 6000, 0, 0, 0.0);
  else if (suelo === 'costa') {
    plano(e, TIERRA(), 6000, 3000, 0, -1500, 0.0);
    plano(e, MAR(), 6000, 3000, 0, 1500, 0.0);
  } else plano(e, TIERRA(), 6000, 6000, 0, 0, -0.01);
  e.background = new THREE.Color(suelo === 'mar' ? '#A9C2CC' : '#D3C9B5');
  luces(e, obj, d * 0.6);
  const cam = camara(W, H, obj, d, Number(q.get('az') ?? 30), Number(q.get('el') ?? 28), Number(q.get('fov') ?? 26));
  pintar(e, cam, 0, 0, W, H);
  rotulo(0, 0, H, q.get('titulo') ?? k, q.get('sub') ?? `${tri.toLocaleString('es')} triángulos en la pieza completa`);
};

// ── Misiles nuevos ────────────────────────────────────────────────────────────

const vistaMisiles = () => {
  // ?vista=misiles&paises=USA,ISR…&claves=f-35: la misma pieza con la pintura de cada país.
  const porPais = q.get('paises')?.split(',');
  const claves = porPais ?? (q.get('claves') ?? 'kheibar-shekan-tel,kheibar-shekan,hwasong-18-tel,hwasong-18,df-26-tel,df-26').split(',');
  const pais = q.get('pais') ?? undefined;
  const ARMAS = {...ARMAS_MISILES, ...ARMAS_AVIONES_OCCIDENTE};
  const cols = Number(q.get('cols') ?? 3);
  const CW = Number(q.get('w') ?? 800);
  const CH = Number(q.get('h') ?? 560);
  const filas = Math.ceil(claves.length / cols);
  salida.width = CW * cols;
  salida.height = CH * filas;
  ctx.fillStyle = '#23313E';
  ctx.fillRect(0, 0, salida.width, salida.height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.84;
  const datos: Record<string, number> = {};
  claves.forEach((celda, i) => {
    const clave = porPais ? q.get('claves') ?? 'f-35' : celda;
    const a = ARMAS[clave];
    const e = new THREE.Scene();
    e.background = new THREE.Color('#D3C9B5');
    const p = a.crear(porPais ? celda : pais);
    const [L, A, Al] = p.userData.metros as number[];
    p.scale.setScalar(L);
    datos[celda] = triangulos(p);
    sombrear(p);
    const vuela = a.tipo === 'misil' || a.tipo === 'avion';
    if (vuela) {
      p.rotation.z = -0.5;
      p.rotation.x = 0.35;
      p.position.z = Math.max(A, Al) * 0.9 + 0.6;
    } else p.rotation.z = -2.0;
    e.add(p);
    plano(e, TIERRA(), 400, 400, 0, 0, 0);
    const R = Math.hypot(L, A, Al) / 2;
    const obj = new THREE.Vector3(0, 0, vuela ? p.position.z : Al * 0.42);
    luces(e, obj, R * 1.5);
    const fov = 24;
    const d = (R / Math.sin((fov * Math.PI) / 360)) * (vuela ? 0.78 : 0.86);
    const cam = camara(CW, CH, obj, d, 24, vuela ? 22 : 26, fov);
    pintar(e, cam, (i % cols) * CW, Math.floor(i / cols) * CH, CW, CH);
    const fmt = (v: number) => v.toFixed(v >= 10 ? 1 : 2).replace('.', ',');
    rotulo((i % cols) * CW, Math.floor(i / cols) * CH, CH, porPais ? `${a.nombre} · ${celda}` : a.nombre,
      `${a.origen} · ${fmt(L)} × ${fmt(A)} × ${fmt(Al)} m · ${datos[celda].toLocaleString('es')} triángulos`);
  });
  // Huecos: cartela.
  for (let i = claves.length; i < cols * filas; i++) {
    ctx.fillStyle = '#F3EEE2';
    ctx.font = `700 ${Math.round(CH * 0.07)}px ${FUENTE}`;
    ctx.fillText('MISILES AÑADIDOS', (i % cols) * CW + CW * 0.08, Math.floor(i / cols) * CH + CH * 0.45);
    ctx.font = `${Math.round(CH * 0.035)}px ${FUENTE}`;
    ctx.fillStyle = '#B9C7D3';
    ctx.fillText('Irán · Corea del Norte · China (src/armas-misiles.ts)', (i % cols) * CW + CW * 0.08, Math.floor(i / cols) * CH + CH * 0.56);
  }
  (window as unknown as {triangulos: unknown}).triangulos = datos;
};

// ── Starship a escala de mapa ─────────────────────────────────────────────────

/** Mapa de atlas de `lado` metros: tierra beis al oeste, golfo azul al este (la costa de Starbase), relieve tenue. */
const mapaAtlas = (lado: number) => {
  const n = 2048;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#9DBBCB';
  c.fillRect(0, 0, n, n);
  const costa = (y: number) => 0.56 + 0.04 * Math.sin(y * 6) + 0.015 * Math.sin(y * 23 + 1);
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 0; i <= 200; i++) c.lineTo(costa(i / 200) * n, (i / 200) * n);
  c.lineTo(0, n);
  c.closePath();
  c.fillStyle = '#EADCBE';
  c.fill();
  semilla = 7;
  for (let i = 0; i < 260; i++) {
    const x = azar() * n;
    const y = azar() * n;
    const r = 60 + azar() * 200;
    if (x / n > costa(y / n)) continue;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, azar() > 0.5 ? 'rgba(255,250,240,0.14)' : 'rgba(150,120,80,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.lineWidth = 3;
  c.strokeStyle = 'rgba(90,80,62,0.55)';
  c.beginPath();
  for (let i = 0; i <= 200; i++) c.lineTo(costa(i / 200) * n, (i / 200) * n);
  c.stroke();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado), new THREE.MeshLambertMaterial({map: t}));
  // La costa queda ~ 0,06 · lado al este del origen (la plataforma, en la orilla).
  m.position.set(-0.06 * lado, 0, 0);
  m.receiveShadow = true;
  return m;
};

const vistaStarship = () => {
  const W = 960;
  const H = 540;
  salida.width = W * 2;
  salida.height = H * 2 + 56;
  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(0, 0, salida.width, 56);
  ctx.fillStyle = '#1E1A16';
  ctx.font = `600 24px ${FUENTE}`;
  const antes = q.get('antes') === '1';
  ctx.fillText(`Lanzamiento de Starship a escala de mapa (×35, plano de ~${q.get('km') ?? 300} km) · ${antes ? 'antes' : 'después'}`, 18, 36);
  renderer.toneMapping = THREE.NoToneMapping;
  const km = Number(q.get('km') ?? 300) * 1000;
  const momentos: [number, string, string][] = [
    [1.4, '1 · Encendido', 'T−0,8 s · resplandor y nube bajo la mesa'],
    [7.5, '2 · Despegue', 'T+5,3 s · columna de escape y nube de lanzamiento'],
    [16, '3 · Ascenso', 'T+14 s · estela de ascenso hacia el golfo'],
    [30, '4 · Separación', 'T+28 s · la nave sigue, el propulsor gira'],
  ];
  momentos.forEach(([t, titulo, sub], i) => {
    const e = new THREE.Scene();
    e.background = new THREE.Color('#DCE3E6');
    e.add(new THREE.HemisphereLight('#FFFFFF', '#A39C93', 1.7));
    const sol = new THREE.DirectionalLight('#FFF8EE', 2.1);
    sol.position.copy(POS_SOL);
    e.add(sol, sol.target);
    e.add(mapaAtlas(km * 3));
    const ef = lanzamientoStarship({en: new THREE.Vector3(0, 0, 0), escala: 35, inicio: 0, rumbo: 90});
    e.add(ef.grupo);
    // Cámara de mapa: inclinación 50° (elevación 40°), fov de MapLibre; encuadra ~km de ancho alrededor del ascenso.
    const fov = 36.87;
    const d = (km / 2 / Math.tan((fov * Math.PI) / 360)) / (W / H);
    const obj = new THREE.Vector3(km * 0.12, km * 0.05, 0);
    const cam = camara(W, H, obj, d, 0, 40, fov);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    fijarFoco(cam, H);
    PANTALLA.matriz.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    PANTALLA.activa = true;
    ef.actualizar(t);
    PANTALLA.activa = false;
    pintar(e, cam, (i % 2) * W, 56 + Math.floor(i / 2) * H, W, H);
    rotulo((i % 2) * W, 56 + Math.floor(i / 2) * H, H, titulo, sub);
    ef.liberar();
  });
  void LANZAMIENTO;
};

try {
  if (vista === 'misiles') vistaMisiles();
  else if (vista === 'starship') vistaStarship();
  else vistaPieza();
  (window as unknown as {listo: boolean}).listo = true;
} catch (err) {
  console.error(err);
  (window as unknown as {error: string}).error = String((err as Error).stack ?? err);
}
