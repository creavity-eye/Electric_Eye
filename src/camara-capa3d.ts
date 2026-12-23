// Cámara real para las capas Three.js personalizadas de MapLibre (modelos, árboles, decorado, multitud, hitos).
//
// MapLibre da una sola matriz (proyección × vista). Si se mete entera en `projectionMatrix` y la vista de Three.js se
// queda en la identidad, el sombreador cree que el ojo está en el origen local de la capa (el pie de la primera pieza):
// `cameraPosition`, la dirección de vista del Fresnel, el especular, el barniz y el contorno quedan mal y una pieza con
// brillo sale como una columna negra con un cono blanco quemado (Empire State, 12-11). Aquí se recupera el ojo
// (desproyectando el punto del infinito de la cámara) y se reparte: vista = traslación al ojo, proyección = total × ojo.
// El producto proyección × vista sigue siendo exactamente el de MapLibre, así que la geometría no se mueve.
import * as THREE from 'three';
import {JITTER_3D} from './obturador.ts';

const registro: Record<string, number[]> = {};
(globalThis as unknown as {eeOjoCapas3d?: Record<string, number[]>}).eeOjoCapas3d = registro;

/**
 * Sitúa `camara` en el ojo real. `total` = matriz completa de MapLibre ya multiplicada por el origen local de la capa
 * (proyección × vista × modelo-origen). Devuelve el ojo en coordenadas locales de la capa. `nombre` lo deja a la vista de
 * las pruebas en `globalThis.eeOjoCapas3d[nombre]` (scripts/prueba-camara-capas3d.mjs).
 */
export const situarCamara = (camara: THREE.Camera, total: THREE.Matrix4, nombre?: string): THREE.Vector3 => {
  // El ojo es el punto que la cámara proyecta al infinito (w = 0): total⁻¹ · (0, 0, 1, 0) en homogéneas.
  const c4 = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(total.clone().invert());
  const ojo = Math.abs(c4.w) > 1e-20 && Number.isFinite(c4.x / c4.w)
    ? new THREE.Vector3(c4.x / c4.w, c4.y / c4.w, c4.z / c4.w) : new THREE.Vector3(0, 0, 1);
  camara.matrixAutoUpdate = false;
  camara.matrixWorldAutoUpdate = false;
  camara.position.copy(ojo);
  camara.matrix.makeTranslation(ojo.x, ojo.y, ojo.z);
  camara.matrixWorld.makeTranslation(ojo.x, ojo.y, ojo.z);
  camara.matrixWorldInverse.makeTranslation(-ojo.x, -ojo.y, -ojo.z);
  camara.projectionMatrix.copy(total).multiply(camara.matrixWorld);
  // Subpíxel del desenfoque de movimiento (src/obturador.ts): con N > 1 vistas por fotograma, cada una desplazada en
  // recorte (x' = x + jx·w) por Halton; al promediarlas, la celosía y los cables quedan con antialias. Solo aquí, en las
  // capas Three.js: el mapa nunca se desplaza (la foto a fracción de píxel se ablanda). Las cajas de los sujetos (PANTALLA)
  // leen `total`, sin desplazar.
  if (JITTER_3D.x || JITTER_3D.y) camara.projectionMatrix.premultiply(new THREE.Matrix4().set(1, 0, 0, JITTER_3D.x, 0, 1, 0, JITTER_3D.y, 0, 0, 1, 0, 0, 0, 0, 1));
  camara.projectionMatrixInverse.copy(camara.projectionMatrix).invert();
  if (nombre) registro[nombre] = [ojo.x, ojo.y, ojo.z];
  return ojo;
};
