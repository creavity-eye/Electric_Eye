// Sonda de rendimiento de las piezas 3D (la abre scripts/rendimiento-3d/medir.mjs). Construye cada pieza del catálogo
// por el mismo camino que la capa del mapa (crearPieza de src/modelos3d.ts: plantilla por país y copias) y mide:
//   · llamadas de dibujo y triángulos de verdad (renderer.info tras pintarla sola), en sus dos niveles de detalle si los
//     tiene (fijarDetalle de src/modelos3d.ts; antes de existir, solo el completo);
//   · geometrías y memoria de vértices de una copia, y cuánto de eso comparte una segunda copia con la primera;
//   · fotos: la pieza en primer plano o al tamaño del mapa, en cada nivel de detalle (hojas de comparación).
import * as THREE from 'three';
import {catalogo3d} from '../../src/catalogo3d';
import * as M from '../../src/modelos3d';
import {fijarDetalle, optimizarPieza} from '../../src/optimizar3d';

type Api = typeof M & {fijarDetalle?: (o: THREE.Object3D, bajo: boolean) => void};
const api = M as Api;

declare global {
  interface Window {
    r3dClaves?: () => string[];
    r3dMedir?: (clave: string) => unknown;
    r3dFotos?: (celdas: {clave: string; bajo?: boolean; px?: number; rumbo?: number}[], ancho: number, alto: number, cols: number) => string;
    r3dProbar?: (clave: string, rejilla: number, umbral: number, px: number) => unknown;
    r3dListo?: boolean;
  }
}

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);
const escena = new THREE.Scene();
M.iluminar(escena, renderer);

const paisDe = (clave: string) => {
  const p = catalogo3d().find((x) => x.clave === clave);
  return p?.pintura ? (p.origen ?? p.paises[0]) : undefined;
};

/** Geometrías distintas de un objeto y bytes de sus vértices e índices. */
const geometrias = (o: THREE.Object3D) => {
  const s = new Set<THREE.BufferGeometry>();
  o.traverse((x) => {
    const g = (x as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (g?.attributes) s.add(g);
  });
  return s;
};
const bytes = (gs: Iterable<THREE.BufferGeometry>) => {
  let b = 0;
  const vistos = new Set<ArrayBufferLike>();
  for (const g of gs) {
    for (const a of [...Object.values(g.attributes), ...(g.index ? [g.index] : [])]) {
      const arr = (a as THREE.BufferAttribute).array as ArrayLike<number> & {buffer: ArrayBufferLike; byteLength: number};
      if (vistos.has(arr.buffer)) continue;
      vistos.add(arr.buffer);
      b += arr.byteLength;
    }
  }
  return b;
};

/** Pinta el objeto solo, encuadrado, y devuelve lo que cuenta renderer.info (llamadas y triángulos de verdad). */
const pintar = (o: THREE.Object3D, ancho: number, alto: number, x = 0, y = 0, rumbo = 62) => {
  const giro = new THREE.Group();
  giro.add(o);
  giro.rotation.z = (-rumbo * Math.PI) / 180;
  escena.add(giro);
  M.fueraDeTonos(giro);
  giro.updateMatrixWorld(true);
  const esfera = new THREE.Box3().setFromObject(giro).getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(26, ancho / alto, 0.01, 100);
  cam.up.set(0, 0, 1);
  const az = (200 * Math.PI) / 180, el = (30 * Math.PI) / 180;
  const d = 2.5 * Math.max(0.3, esfera.radius);
  cam.position.set(esfera.center.x + Math.sin(az) * Math.cos(el) * d, esfera.center.y + Math.cos(az) * Math.cos(el) * d,
    esfera.center.z + Math.sin(el) * d);
  cam.lookAt(esfera.center);
  renderer.setViewport(x, y, ancho, alto);
  renderer.setScissor(x, y, ancho, alto);
  renderer.setScissorTest(true);
  renderer.info.reset();
  renderer.info.autoReset = false;
  renderer.render(escena, cam);
  const r = {llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles};
  escena.remove(giro);
  return r;
};

window.r3dClaves = () => catalogo3d().map((p) => p.clave);

window.r3dMedir = (clave: string) => {
  const pais = paisDe(clave);
  const t0 = performance.now();
  const a = M.crearPieza(clave, pais);
  const msPrimera = performance.now() - t0;
  if (!a) return {clave, error: 'no se construye'};
  const t1 = performance.now();
  const b = M.crearPieza(clave, pais)!;
  const msCopia = performance.now() - t1;
  renderer.setSize(256, 256, false);
  const alto = pintar(a, 256, 256);
  let bajo: {llamadas: number; triangulos: number} | null = null;
  if (api.fijarDetalle) {
    api.fijarDetalle(a, true);
    bajo = pintar(a, 256, 256);
    api.fijarDetalle(a, false);
  }
  const ga = geometrias(a), gb = geometrias(b);
  const compartidas = [...gb].filter((g) => ga.has(g)).length;
  let mallas = 0;
  a.traverse((x) => { if ((x as THREE.Mesh).isMesh) mallas++; });
  return {clave, pais: pais ?? null, ...alto, bajo, mallas, geometrias: ga.size, kb: Math.round(bytes(ga) / 1024),
    compartidasCopia: compartidas, kbNuevosCopia: Math.round(bytes([...gb].filter((g) => !ga.has(g))) / 1024),
    msPrimera: +msPrimera.toFixed(1), msCopia: +msCopia.toFixed(1)};
};

/** Hoja de fotos: una celda por pieza (px = largo de la celda en píxeles; por defecto, la celda entera). */
window.r3dFotos = (celdas, ancho, alto, cols) => {
  const filas = Math.ceil(celdas.length / cols);
  renderer.setSize(ancho * cols, alto * filas, false);
  renderer.setScissorTest(false);
  renderer.setClearColor('#A9C2CC');
  renderer.clear();
  celdas.forEach((c, i) => {
    const o = M.crearPieza(c.clave, paisDe(c.clave));
    if (!o) return;
    api.fijarDetalle?.(o, Boolean(c.bajo));
    const x = (i % cols) * ancho;
    const y = (filas - 1 - Math.floor(i / cols)) * alto;
    // Tamaño en el mapa: la pieza ocupa `px` de ancho en el centro de su celda.
    const lado = c.px ? Math.min(ancho, c.px) : ancho;
    const ladoV = c.px ? Math.min(alto, Math.round(c.px * alto / ancho)) : alto;
    pintar(o, lado, ladoV, x + (ancho - lado) / 2, y + (alto - ladoV) / 2, c.rumbo ?? 62);
  });
  return renderer.domElement.toDataURL('image/png');
};

/**
 * Prueba de parámetros del detalle lejano: la pieza recién construida (sin pasar por la plantilla) con otra rejilla y
 * otro umbral; devuelve los triángulos de cada nivel y una foto [completo | lejano] a `px` de ancho por celda.
 */
window.r3dProbar = (clave, rejilla, umbral, px) => {
  const p = catalogo3d().find((x) => x.clave === clave)!;
  const g = p.crear(paisDe(clave));
  const c = optimizarPieza(g, {rejilla, umbral});
  const alto = Math.round(px * 2 / 3);
  renderer.setSize(px * 2, alto, false);
  renderer.setScissorTest(false);
  renderer.setClearColor('#A9C2CC');
  renderer.clear();
  fijarDetalle(g, false);
  const a = pintar(g, px, alto, 0, 0);
  fijarDetalle(g, true);
  const b = pintar(g, px, alto, px, 0);
  return {clave, alto: a, bajo: b, ms: g.userData.msOptimizar, cuenta: c, foto: renderer.domElement.toDataURL('image/png')};
};

window.r3dListo = true;
