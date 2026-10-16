// Banco de pruebas de la misión de Starship (src/mision-starship.ts) en primer plano, fuera del editor (sin MapLibre),
// con la misma luz y la misma exageración (×35) que la capa de ataques. La tira a escala de mapa sale del editor real
// (capturar.mjs con render.html), no de aquí.
// Vistas (window.listo marca el final; captura: capturar.mjs):
// · ?hoja=despegue|separacion|captura|reingreso  Dos paneles por hoja, con rótulo.
// · ?vista=cerca&t=<s>&mira=pad|pila|nave|booster|anillo&d=<m>&az=<°>&el=<°>&fov=<°>&cielo=dia|alto|espacio  Uno suelto.
// Uso: npx vite --port 5871 --strictPort (desde la raíz) y node scripts/starship-mision/capturar.mjs
import * as THREE from 'three';
import {fijarFoco, PANTALLA, RESOLUCION} from '../../src/efectos-ataque';
import {POS_SOL} from '../../src/estelas';
import {misionStarship} from '../../src/mision-starship';

const q = new URLSearchParams(location.search);
const salida = document.getElementById('salida') as HTMLCanvasElement;
const ctx = salida.getContext('2d')!;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
const FUENTE = '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const K = 35;

/** Fondo de cielo pintado: de día, alto (estratosfera) o espacio (el reingreso). */
const cielo = (tipo: string) => {
  const cv = document.createElement('canvas');
  cv.width = 16;
  cv.height = 512;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 512);
  const paradas: Record<string, [number, string][]> = {
    dia: [[0, '#8FB3D6'], [0.55, '#C9DCEA'], [1, '#E9EEF0']],
    alto: [[0, '#1B2C52'], [0.5, '#4E79B0'], [0.85, '#A9C6E2'], [1, '#D9E6EE']],
    espacio: [[0, '#03060E'], [0.45, '#0B1630'], [0.75, '#2B4F86'], [0.9, '#7FA6D2'], [1, '#C4D7E6']],
  };
  for (const [k, col] of paradas[tipo] ?? paradas.dia) g.addColorStop(k, col);
  c.fillStyle = g;
  c.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Mapa de atlas pintado: tierra beis al oeste de la costa, golfo al este (la plataforma en la orilla). */
let semilla = 7;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
const suelo = (lado: number, centro: THREE.Vector3, todoMar: boolean) => {
  const n = 2048;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#9DBBCB';
  c.fillRect(0, 0, n, n);
  semilla = 7;
  if (!todoMar) {
    // Costa en metros (la plataforma, a ~1 km de la orilla), pasada a fracción del lienzo.
    const costa = (v: number) => {
      const y = centro.y + (0.5 - v) * lado;
      const x = 1200 + 1500 * Math.sin(y / 9000) + 500 * Math.sin(y / 2300 + 1);
      return (x - centro.x) / lado + 0.5;
    };
    c.beginPath();
    c.moveTo(0, 0);
    for (let i = 0; i <= 300; i++) c.lineTo(costa(i / 300) * n + 4, (i / 300) * n);
    c.lineTo(0, n);
    c.closePath();
    c.fillStyle = '#E8DABB';
    c.fill();
    for (let i = 0; i < 400; i++) {
      const x = azar() * n * 0.5;
      const y = azar() * n;
      const r = 20 + azar() * 160;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, azar() > 0.5 ? 'rgba(255,250,240,0.16)' : 'rgba(150,120,80,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(90,80,62,0.5)';
    c.beginPath();
    for (let i = 0; i <= 300; i++) c.lineTo(costa(i / 300) * n + 4, (i / 300) * n);
    c.stroke();
  } else {
    for (let i = 0; i < 300; i++) {
      const x = azar() * n;
      const y = azar() * n;
      const r = 40 + azar() * 220;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, azar() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,50,80,0.05)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado), new THREE.MeshLambertMaterial({map: t}));
  m.position.set(centro.x, centro.y, 0);
  return m;
};

type Panel = {t: number; mira: string; d: number; az: number; el: number; fov?: number; cielo?: string; mar?: boolean; titulo: string;
  sub: string; desp?: [number, number, number]};

const HOJAS: Record<string, {titulo: string; paneles: Panel[]}> = {
  despegue: {titulo: 'Starship · despegue: nube de lanzamiento, columna de escape y torre con palillos', paneles: [
    {t: 1.5, mira: 'pad', d: 15500, az: -28, el: 7, titulo: '1 · Encendido', sub: 'T−0,7 s · 33 Raptor, resplandor en el suelo, la nube sale bajo la mesa', desp: [0, 0, 2600]},
    {t: 5.6, mira: 'pad', d: 26000, az: -30, el: 8, titulo: '2 · Despegue', sub: 'T+12 s · núcleo blanco, llama, diamantes de choque; la nube rueda con el viento', desp: [0, 0, 5200]},
  ]},
  separacion: {titulo: 'Starship · Max-Q y separación en caliente', paneles: [
    {t: 9.1, mira: 'pila', d: 30000, az: -60, el: 4, cielo: 'alto', titulo: '1 · Max-Q', sub: 'T+1:03 · ~12 km · cono de condensación', desp: [0, 0, 0]},
    {t: 17.35, mira: 'anillo', d: 34000, az: -65, el: 6, cielo: 'alto', titulo: '2 · Separación en caliente', sub: 'T+2:46 · destello, anillo de choque y de humo; el propulsor empieza a girar'},
  ]},
  captura: {titulo: 'Super Heavy · regreso y captura por la torre', paneles: [
    {t: 29.4, mira: 'booster', d: 30000, az: -30, el: 6, titulo: '1 · Encendido de aterrizaje', sub: 'T+6:37 · cae de cola hacia la torre; los palillos esperan abiertos', desp: [0, 0, -1500]},
    {t: 31.6, mira: 'pad', d: 17500, az: -36, el: 9, titulo: '2 · Captura', sub: 'T+6:50 · los palillos se cierran bajo las aletas de rejilla', desp: [0, 0, 3200]},
  ]},
  reingreso: {titulo: 'Starship · reingreso con plasma, giro y amerizaje en el Índico', paneles: [
    {t: 48, mira: 'nave', d: 15000, az: 25, el: 12, cielo: 'espacio', mar: true, titulo: '1 · Reingreso', sub: 'T+52 min · ~74 km · de panza, plasma rosa y estela ionizada'},
    {t: 57.6, mira: 'nave', d: 14000, az: 20, el: 6, mar: true, titulo: '2 · Giro y encendido', sub: 'T+1:05 · de la caída de panza a vertical, 3 Raptor'},
    {t: 60.5, mira: 'nave', d: 20000, az: 20, el: 7, mar: true, titulo: '3 · Amerizaje', sub: 'T+1:05:30 · salpicadura, vuelco y explosión', desp: [0, 0, 1500]},
  ]},
};

const rotulo = (x: number, y: number, h: number, titulo: string, sub: string) => {
  const t = Math.round(h * 0.04);
  const s = Math.round(h * 0.028);
  const pad = h * 0.02;
  ctx.font = `600 ${t}px ${FUENTE}`;
  const w1 = ctx.measureText(titulo).width;
  ctx.font = `${s}px ${FUENTE}`;
  const w2 = ctx.measureText(sub).width;
  const alto = t + s + pad * 3;
  ctx.fillStyle = 'rgba(250,246,238,0.92)';
  ctx.fillRect(x + pad, y + h - alto - pad, Math.max(w1, w2) + pad * 2, alto);
  ctx.fillStyle = '#1E1A16';
  ctx.font = `600 ${t}px ${FUENTE}`;
  ctx.fillText(titulo, x + pad * 2, y + h - alto + t * 0.9);
  ctx.fillStyle = '#5A5248';
  ctx.font = `${s}px ${FUENTE}`;
  ctx.fillText(sub, x + pad * 2, y + h - pad * 2.2);
};

const pintarPanel = (p: Panel, x: number, y: number, W: number, H: number) => {
  const e = new THREE.Scene();
  e.background = cielo(p.cielo ?? 'dia');
  e.add(new THREE.HemisphereLight('#FFFFFF', '#A39C93', 1.7));
  const sol = new THREE.DirectionalLight('#FFF8EE', 2.1);
  sol.position.copy(POS_SOL);
  e.add(sol, sol.target);
  const ef = misionStarship({en: new THREE.Vector3(), escala: K, inicio: 0, regreso: 'torre'});
  e.add(ef.grupo);
  const fov = p.fov ?? 30;
  const cam = new THREE.PerspectiveCamera(fov, W / H, 10, 4e7);
  cam.up.set(0, 0, 1);
  RESOLUCION.value.set(W, H);
  const colocar = (obj: THREE.Vector3) => {
    const a = (p.az * Math.PI) / 180;
    const el = (p.el * Math.PI) / 180;
    cam.position.set(obj.x + p.d * Math.sin(a) * Math.cos(el), obj.y - p.d * Math.cos(a) * Math.cos(el), obj.z + p.d * Math.sin(el));
    cam.near = p.d * 0.01;
    cam.far = p.d * 400;
    cam.lookAt(obj);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    fijarFoco(cam, H);
    PANTALLA.matriz.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    PANTALLA.activa = true;
  };
  // Dos pasadas: la primera sitúa los vehículos; la segunda, con la cámara ya encuadrada, fija los mínimos en píxeles.
  colocar(new THREE.Vector3(0, 0, 0));
  ef.actualizar(p.t);
  const hijos = ef.grupo.children;
  const objetivo = () => {
    const booster = hijos.find((c) => c.userData.alto === 71)!;
    const nave = hijos.find((c) => c.userData.alto === 52.1)!;
    const o = new THREE.Vector3();
    if (p.mira === 'nave') o.copy(nave.position).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(nave.quaternion), 26 * nave.scale.x);
    else if (p.mira === 'booster') o.copy(booster.position).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(booster.quaternion), 35 * booster.scale.x);
    else if (p.mira === 'pila' || p.mira === 'anillo') o.copy(booster.position).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(booster.quaternion), (p.mira === 'pila' ? 75 : 71) * booster.scale.x);
    if (p.desp) o.add(new THREE.Vector3(...p.desp));
    return o;
  };
  for (let i = 0; i < 2; i++) {
    colocar(objetivo());
    ef.actualizar(p.t);
  }
  const obj = objetivo();
  e.add(suelo(Math.max(400000, p.d * 60), new THREE.Vector3(obj.x, obj.y, 0), Boolean(p.mar)));
  renderer.setSize(W, H, false);
  renderer.render(e, cam);
  ctx.drawImage(renderer.domElement, x, y, W, H);
  rotulo(x, y, H, p.titulo, p.sub);
  PANTALLA.activa = false;
  ef.liberar();
};

try {
  const hoja = HOJAS[q.get('hoja') ?? ''];
  if (hoja) {
    const W = Number(q.get('w') ?? 960);
    const H = Number(q.get('h') ?? 720);
    const cab = 56;
    salida.width = W * hoja.paneles.length;
    salida.height = H + cab;
    ctx.fillStyle = '#F4EFE6';
    ctx.fillRect(0, 0, salida.width, cab);
    ctx.fillStyle = '#1E1A16';
    ctx.font = `600 24px ${FUENTE}`;
    ctx.fillText(hoja.titulo, 18, 36);
    hoja.paneles.forEach((p, i) => pintarPanel(p, i * W, cab, W, H));
  } else {
    const W = Number(q.get('w') ?? 1280);
    const H = Number(q.get('h') ?? 720);
    salida.width = W;
    salida.height = H;
    const desp = q.get('desp')?.split(',').map(Number) as [number, number, number] | undefined;
    pintarPanel({t: Number(q.get('t') ?? 5), mira: q.get('mira') ?? 'pad', d: Number(q.get('d') ?? 20000), az: Number(q.get('az') ?? -30),
      el: Number(q.get('el') ?? 8), fov: Number(q.get('fov') ?? 30), cielo: q.get('cielo') ?? 'dia', mar: q.get('mar') === '1',
      titulo: q.get('titulo') ?? `t = ${q.get('t')} s`, sub: q.get('sub') ?? '', desp}, 0, 0, W, H);
  }
  (window as unknown as {listo: boolean}).listo = true;
} catch (err) {
  console.error(err);
  (window as unknown as {error: string}).error = String((err as Error).stack ?? err);
}
