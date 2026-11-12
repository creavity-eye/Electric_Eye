// Miniatura de un objeto de la biblioteca: la pieza dibujada una vez, pequeña, con su propio constructor 3D.
// La usan la biblioteca (respaldo en vivo cuando falta la imagen pregenerada) y scripts/miniaturas-objetos.mjs, que la
// ejecuta en un navegador para guardar public/objetos/miniaturas/<clave>.webp. Cambiar este archivo invalida todas las
// miniaturas pregeneradas (el script guarda su huella).
import * as THREE from 'three';
import {crearPiezaDetalle} from './modelos3d';

/** Share of the limiting side the silhouette fills. */
export const RELLENO = 0.8;
let r: THREE.WebGLRenderer | null = null;
let escena: THREE.Scene;
let cam: THREE.OrthographicCamera;
const preparar = () => {
  r = new THREE.WebGLRenderer({powerPreference: 'high-performance', antialias: true, alpha: true, preserveDrawingBuffer: true});
  escena = new THREE.Scene();
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.6));
  const sol = new THREE.DirectionalLight(0xffffff, 2.2);
  sol.position.set(4, 8, 6);
  escena.add(sol);
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
};

/** Dibuja `clave` en un lienzo de ancho × alto y devuelve su data URL ('' si la pieza no existe). */
export const dibujarMiniatura = (clave: string, ancho = 120, alto = 80, tipo = 'image/png', calidad?: number) => {
  if (!r) preparar();
  r!.setSize(ancho, alto, false);
  const g = crearPiezaDetalle(clave);
  if (!g) return '';
  g.rotation.x = -Math.PI / 2;
  escena.add(g);
  g.updateMatrixWorld(true);
  // Same three-quarter angle for every piece, orthographic (no piece looks smaller for being long), framed on its real
  // vertices projected onto the view: the silhouette fills RELLENO of the limiting side and sits in the centre.
  const caja = new THREE.Box3().setFromObject(g);
  const c = caja.getCenter(new THREE.Vector3());
  const rad = caja.getSize(new THREE.Vector3()).length() / 2 || 1;
  const dir = new THREE.Vector3(1, 0.7, 1).normalize();
  cam.position.copy(c).addScaledVector(dir, rad * 3);
  cam.up.set(0, 1, 0);
  cam.lookAt(c);
  cam.updateMatrixWorld(true);
  const vista = cam.matrixWorldInverse;
  const v = new THREE.Vector3();
  const mi = new THREE.Matrix4();
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints ? (m.geometry?.attributes?.position as THREE.BufferAttribute | undefined) : undefined;
    // Faint see-through parts (a ship's wake, glow, water) do not count for the framing: the solid piece is centred.
    const mats = ([] as THREE.Material[]).concat((m.material as THREE.Material | THREE.Material[] | undefined) ?? []);
    const plano = () => {
      const b = (m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox))!;
      const t = b.getSize(new THREE.Vector3());
      return Math.min(t.x, t.y, t.z) * o.getWorldScale(new THREE.Vector3()).length() < rad * 0.01;
    };
    const tenue = mats.length > 0 && mats.every((x) => x.transparent && (x.opacity < 0.6 || ((x as THREE.MeshBasicMaterial).isMeshBasicMaterial && !!(x as THREE.MeshBasicMaterial).map))) && plano();
    // …and are left out of the picture too (a wake cut by the edge would look like a smudge).
    if (tenue) o.visible = false;
    if (!pos || !o.visible) return;
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null;
    const n = inst ? inst.count : 1;
    const paso = Math.max(1, Math.floor((pos.count * n) / 6000));
    for (let i = 0; i < n; i++) {
      if (inst) inst.getMatrixAt(i, mi).premultiply(o.matrixWorld);
      else mi.copy(o.matrixWorld);
      mi.premultiply(vista);
      for (let k = i % paso; k < pos.count; k += paso) {
        v.fromBufferAttribute(pos, k).applyMatrix4(mi);
        if (v.x < x0) x0 = v.x;
        if (v.x > x1) x1 = v.x;
        if (v.y < y0) y0 = v.y;
        if (v.y > y1) y1 = v.y;
      }
    }
  });
  if (!Number.isFinite(x0)) {
    const cv = c.clone().applyMatrix4(vista);
    [x0, x1, y0, y1] = [cv.x - rad, cv.x + rad, cv.y - rad, cv.y + rad];
  }
  const asp = ancho / alto;
  const [mx, my, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, 1e-6), Math.max(y1 - y0, 1e-6)];
  const medioAlto = Math.max(h, w / asp) / 2 / RELLENO;
  Object.assign(cam, {left: mx - medioAlto * asp, right: mx + medioAlto * asp, top: my + medioAlto, bottom: my - medioAlto, near: rad * 0.5, far: rad * 6});
  cam.updateProjectionMatrix();
  r!.render(escena, cam);
  const url = r!.domElement.toDataURL(tipo, calidad);
  escena.remove(g);
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
  return url;
};
