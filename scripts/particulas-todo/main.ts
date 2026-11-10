// Banco de partículas (sin mapa): cada evento sobre un suelo beis con cielo, sol bajo y cámara oblicua, para las láminas
// antes/después de docs/img/particulas-todo/. ?caso=impacto|intercepcion|urbano|despegue&t=segundo.
import * as THREE from 'three';
import {fijarFoco, impacto, intercepcion, lanzamientoStarship, PANTALLA, RESOLUCION} from '../../src/efectos-ataque';
import {impactoUrbano} from '../../src/efectos-combate';

const q = new URLSearchParams(location.search);
const caso = q.get('caso') ?? 'impacto';
const W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true});
r.setSize(W, H, false);
const escena = new THREE.Scene();
escena.background = new THREE.Color('#A9BCD0');
const cfg: Record<string, {d: number; z: number; mira: number}> = {
  impacto: {d: 1500, z: 600, mira: 250}, intercepcion: {d: 1500, z: 600, mira: 3000},
  urbano: {d: 1100, z: 450, mira: 200}, despegue: {d: 1400, z: 380, mira: 160},
};
const c = cfg[caso];
const cam = new THREE.PerspectiveCamera(40, W / H, 1, 1e6);
cam.up.set(0, 0, 1);
cam.position.set(-c.d * 0.6, -c.d, c.z + (caso === 'intercepcion' ? 2600 : 0));
cam.lookAt(0, 0, c.mira);
cam.updateMatrixWorld();
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(4e5, 4e5), new THREE.MeshBasicMaterial({color: '#B8A88C'}));
escena.add(suelo);
// Rejilla de manzanas para dar escala (tonos alternos).
for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
  if ((i + j) % 2) continue;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({color: (i * 7 + j) % 3 ? '#A89878' : '#9C8F78'}));
  m.position.set(i * 110, j * 110, 0.5);
  escena.add(m);
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const efecto = caso === 'impacto' ? impacto(V(), 0, 400)
  : caso === 'intercepcion' ? intercepcion(V(0, 0, 3000), 0, 200)
  : caso === 'urbano' ? impactoUrbano({id: 'b', t0: 0, radio: 28, alto: 14, suelo: 0, viento: 1.2, semilla: 0.5} as never, V())
  : lanzamientoStarship({en: V(), escala: 1, inicio: 0});
escena.add(efecto.grupo);
RESOLUCION.value.set(W, H);
fijarFoco(cam, H);
PANTALLA.matriz.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
PANTALLA.activa = true;
const pintar = (t: number) => {
  efecto.actualizar(t);
  r.render(escena, cam);
};
(window as unknown as Record<string, unknown>).avanzar = (t: number) => pintar(t);
pintar(Number(q.get('t') ?? 1));
(window as unknown as Record<string, unknown>).listo = true;
