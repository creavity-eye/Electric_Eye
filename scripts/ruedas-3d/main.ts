// Banco de pruebas de las ruedas que giran y las orugas que corren (src/ruedas3d.ts) en las piezas de tierra del catálogo,
// construidas como en el mapa (crearPieza de src/modelos3d.ts: plantilla, reconocimiento de ruedas y fusión por material).
//   window.informe(): por cada pieza de tierra (blindados, lanzadores y el carro genérico), ejes, ruedas y orugas reconocidos.
//   window.foto(clave, recorrido, az, el, dist): la pieza de lado con las ruedas giradas `recorrido` largos de pieza.
// La captura y la comprobación de que algo se mueve: node scripts/ruedas-3d/capturar.mjs
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {catalogo3d} from '../../src/catalogo3d';
import {crearPieza} from '../../src/modelos3d';
import {rodajeDe, rodar, type Rodaje} from '../../src/ruedas3d';

declare global { interface Window { listo?: boolean } }
const W = 1280, H = 720;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
document.body.append(renderer.domElement);
const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = 0.5;
escena.background = new THREE.Color('#D3C9B5');
const sol = new THREE.DirectionalLight('#FFE6C4', 3);
sol.position.set(-2, -3, 4);
escena.add(sol, new THREE.HemisphereLight('#EAF2FF', '#8C7E66', 0.5));
const cam = new THREE.PerspectiveCamera(24, W / H, 0.01, 100);
cam.up.set(0, 0, 1);

const tierra = () => ['tanque', ...catalogo3d().filter((p) => p.tipo === 'blindado' || p.tipo === 'lanzador').map((p) => p.clave)];

(window as unknown as Record<string, unknown>).informe = () => tierra().map((clave) => {
  const g = crearPieza(clave);
  const info = (g?.userData.ruedas ?? null) as {ruedas: number; ejes: number; orugas: number} | null;
  const r = g ? rodajeDe(g) : null;
  return {clave, ...info, animables: r ? {ejes: r.ejes.length, inst: r.inst.length, orugas: r.orugas.length} : null};
});

const marcas: THREE.Object3D[] = [];
let actual: {clave: string; g: THREE.Group; r: Rodaje | null; c: THREE.Vector3; rad: number} | null = null;
(window as unknown as Record<string, unknown>).foto = (clave: string, recorrido: number, az = 90, el = 6, dist = 2.4) => {
  if (actual?.clave !== clave) {
    if (actual) escena.remove(actual.g);
    const g = crearPieza(clave)!;
    escena.add(g);
    g.updateMatrixWorld(true);
    const s = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere());
    actual = {clave, g, r: rodajeDe(g), c: s.center, rad: s.radius};
  }
  const a = actual!;
  if (a.r) rodar(a.r, recorrido);
  // Marca roja en cada rueda agrupada, sacada de la matriz con que se PINTA cada copia (sin la de la malla en su eje):
  // si la copia gira, la marca da la vuelta con ella.
  for (const m of marcas) m.removeFromParent();
  marcas.length = 0;
  if (a.r) for (const e of a.r.ejesInst) {
    for (let i = 0; i < e.pre.length; i++) {
      const mi = new THREE.Matrix4();
      e.im.getMatrixAt(i, mi);
      mi.multiply(e.post[i].clone().invert());
      const rl = (e.im.userData.ejesInst as {r: number[]}).r[i];
      if (!e.im.geometry.boundingBox) e.im.geometry.computeBoundingBox();
      const b = e.im.geometry.boundingBox!.clone().applyMatrix4(e.post[i]);
      // Un radio rojo (del buje a la llanta) que asoma por las dos caras del eje.
      const ancho = (b.max.x - b.min.x) * 1.08;
      const marca = new THREE.Mesh(new THREE.BoxGeometry(ancho, rl * 0.16, rl * 0.75), new THREE.MeshBasicMaterial({color: '#FF0030'}));
      marca.position.set((b.max.x + b.min.x) / 2, 0, rl * 0.4);
      marca.applyMatrix4(mi);
      e.im.parent!.add(marca);
      marcas.push(marca);
    }
  }
  a.g.updateMatrixWorld(true);
  const e = (el * Math.PI) / 180, z = (az * Math.PI) / 180, d = dist * a.rad;
  cam.position.set(a.c.x + Math.sin(z) * Math.cos(e) * d, a.c.y - Math.cos(z) * Math.cos(e) * d, a.c.z + Math.sin(e) * d);
  cam.lookAt(a.c.x, a.c.y, a.c.z * 0.55);
  renderer.render(escena, cam);
  return Boolean(a.r);
};
/**
 * Coste de las ruedas: una columna de `n` copias de la pieza, renderizada `veces` veces, con su rodaje (ejes y orugas aparte,
 * como en el mapa) y sin él (quitados: cota inferior de lo que costaría fundirlos con el casco). Llamadas de dibujo, triángulos
 * y ms por fotograma (con gl.finish para esperar a la GPU).
 */
(window as unknown as Record<string, unknown>).coste = (clave: string, n = 20, veces = 15) => {
  // Materiales (por valor) del rodaje que no tiene el casco: si las ruedas no giraran y se fundieran con él por material,
  // costarían esas llamadas de más por copia (lo mínimo posible con ruedas visibles).
  const firma = (m: THREE.Material) => {
    const j = m.toJSON() as unknown as Record<string, unknown>;
    delete j.uuid;
    return JSON.stringify(j);
  };
  const g0 = crearPieza(clave)!;
  const casco = new Set<string>(), rodaje = new Set<string>();
  const enRodaje = (o: THREE.Object3D) => {
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (typeof q.userData.rueda === 'number' || q.userData.oruga || q.userData.ejesInst) return true;
    return false;
  };
  g0.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || Array.isArray(m.material)) return;
    (enRodaje(m) ? rodaje : casco).add(firma(m.material as THREE.Material));
  });
  const minimo = [...rodaje].filter((f) => !casco.has(f)).length;
  const medir = (sinRodaje: boolean) => {
    const col = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const g = crearPieza(clave)!;
      if (sinRodaje) {
        const quitar: THREE.Object3D[] = [];
        g.traverse((o) => { if (typeof o.userData.rueda === 'number' || o.userData.oruga || o.userData.ejesInst) quitar.push(o); });
        for (const o of quitar) o.removeFromParent();
      }
      g.position.set((i % 5) * 1.3, Math.floor(i / 5) * 1.3, 0);
      col.add(g);
    }
    if (actual) escena.remove(actual.g);
    actual = null;
    escena.add(col);
    const s = new THREE.Box3().setFromObject(col).getBoundingSphere(new THREE.Sphere());
    cam.position.set(s.center.x, s.center.y - 2.6 * s.radius, s.center.z + 1.2 * s.radius);
    cam.lookAt(s.center);
    const gl = renderer.getContext();
    renderer.render(escena, cam);
    gl.finish();
    const t0 = performance.now();
    for (let i = 0; i < veces; i++) renderer.render(escena, cam);
    gl.finish();
    const ms = (performance.now() - t0) / veces;
    const r = {llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, ms: +ms.toFixed(1)};
    escena.remove(col);
    return r;
  };
  return {clave, n, con: medir(false), sin: medir(true), fundido: minimo * n};
};
window.listo = true;
