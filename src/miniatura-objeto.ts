// Miniatura de un objeto de la biblioteca: la pieza dibujada una vez, pequeña, con su propio constructor 3D.
// La usan la biblioteca (respaldo en vivo cuando falta la imagen pregenerada) y scripts/miniaturas-objetos.mjs, que la
// ejecuta en un navegador para guardar public/objetos/miniaturas/<clave>.webp. Cambiar este archivo invalida todas las
// miniaturas pregeneradas (el script guarda su huella).
import * as THREE from 'three';
import {crearPiezaDetalle} from './modelos3d';

let r: THREE.WebGLRenderer | null = null;
let escena: THREE.Scene;
let cam: THREE.PerspectiveCamera;
const preparar = () => {
  r = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
  escena = new THREE.Scene();
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.6));
  const sol = new THREE.DirectionalLight(0xffffff, 2.2);
  sol.position.set(4, 8, 6);
  escena.add(sol);
  cam = new THREE.PerspectiveCamera(30, 1.5, 0.01, 1000);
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
  const caja = new THREE.Box3().setFromObject(g);
  const c = caja.getCenter(new THREE.Vector3());
  const rad = caja.getSize(new THREE.Vector3()).length() / 2 || 1;
  const d = (rad * 1.1) / Math.tan(THREE.MathUtils.degToRad(15));
  cam.aspect = ancho / alto;
  cam.position.copy(c).add(new THREE.Vector3(1, 0.7, 1).normalize().multiplyScalar(d));
  cam.near = d / 50;
  cam.far = d * 4;
  cam.lookAt(c);
  cam.updateProjectionMatrix();
  r!.render(escena, cam);
  const url = r!.domElement.toDataURL(tipo, calidad);
  escena.remove(g);
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
  return url;
};
