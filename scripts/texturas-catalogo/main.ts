// Hoja de texturas del catálogo 3D (antes/después del detalle PBR, src/pbr-detalle.ts). La fotografía capturar.mjs.
// ?claves=a,b,c (o ?filtro=<regexp sobre clave y grupo>&n=10) &pbr=0 (sin detalle) &px=<lado de celda> &cols=5 &cerca=1
import * as THREE from 'three';
import {catalogo3d} from '../../src/catalogo3d';
import {iluminar} from '../../src/modelos3d';

const q = new URLSearchParams(location.search);
if (q.get('pbr') === '0') (globalThis as {__sinPbr?: boolean}).__sinPbr = true;
const todas = catalogo3d();
const claves = q.get('claves')?.split(',') ?? todas.filter((p) => new RegExp(q.get('filtro') ?? '.', 'i').test(`${p.clave} ${p.grupo}`))
  .slice(0, Number(q.get('n') ?? 10)).map((p) => p.clave);
const px = Number(q.get('px') ?? 380), cols = Number(q.get('cols') ?? 5), filas = Math.ceil(claves.length / cols);
const W = px * cols, H = px * filas;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
let llamadas = 0;
const info: Record<string, unknown>[] = [];
const escenas: [THREE.Scene, THREE.Camera, number, number][] = [];
claves.forEach((clave, k) => {
  const p = todas.find((x) => x.clave === clave);
  if (!p) return;
  const escena = new THREE.Scene();
  escena.background = new THREE.Color('#D8D2C4');
  iluminar(escena, renderer);
  const o = p.crear(p.pintura ? (p.origen ?? p.paises[0]) : undefined, '#B23A2A');
  escena.add(o);
  const caja = new THREE.Box3();
  o.updateMatrixWorld(true);
  // Encuadre por las mallas opacas (estelas, agua y planos transparentes de los buques lo estropeaban).
  o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && !(Array.isArray(m.material) ? m.material[0] : m.material).transparent) caja.expandByObject(m, true); });
  if (caja.isEmpty()) caja.setFromObject(o);
  const c = caja.getCenter(new THREE.Vector3()), r = caja.getSize(new THREE.Vector3()).length() / 2;
  const cam = new THREE.PerspectiveCamera(28, 1, r / 50, r * 50);
  cam.up.set(0, 0, 1);
  const d = r / Math.sin((14 * Math.PI) / 180) * (q.get('cerca') ? 0.75 : 1);
  cam.position.set(c.x + d * 0.55, c.y - d * 0.7, c.z + d * 0.45);
  cam.lookAt(c);
  const x = (k % cols) * px, y = H - (Math.floor(k / cols) + 1) * px;
  renderer.setViewport(x, y, px, px);
  renderer.setScissor(x, y, px, px);
  escenas.push([escena, cam, x, y]);
  renderer.info.reset();
  renderer.render(escena, cam);
  llamadas += renderer.info.render.calls;
  info.push({clave, llamadas: renderer.info.render.calls, tris: renderer.info.render.triangles});
});
// Coste: ms por fotograma de la hoja entera (media de 5, esperando a la GPU con una lectura de píxel).
const px1 = new Uint8Array(4), t0 = performance.now();
for (let i = 0; i < 5; i++) {
  for (const [e, c, x, y] of escenas) { renderer.setViewport(x, y, px, px); renderer.setScissor(x, y, px, px); renderer.render(e, c); }
  renderer.getContext().readPixels(0, 0, 1, 1, WebGLRenderingContext.RGBA, WebGLRenderingContext.UNSIGNED_BYTE, px1);
}
const ms = Math.round((performance.now() - t0) / 5);
(window as unknown as {__tex: unknown}).__tex = {listo: true, ms, W, H, llamadas, info, programas: renderer.info.programs?.length};
