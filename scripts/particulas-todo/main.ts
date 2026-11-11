// Banco de partículas (sin mapa): cada evento sobre un suelo beis con cielo, sol bajo y cámara oblicua, para las láminas
// antes/después de docs/img/particulas-todo/ y docs/img/brutal/. ?caso=impacto|intercepcion|urbano|despegue|balistico|crucero|
// antiaereo|falcon9|falconheavy|vulcan|aterrizaje-zona|aterrizaje-barcaza&t=segundo.
import * as THREE from 'three';
import {fijarFoco, impacto, intercepcion, lanzamientoStarship, PANTALLA, RESOLUCION, trayectoriaBalistica, trayectoriaCrucero,
  trayectoriaInterceptor, vueloMisil} from '../../src/efectos-ataque';
import {aterrizajePropulsor, despegueCohete} from '../../src/efectos-lanzamiento';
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
  balistico: {d: 7000, z: 1500, mira: 2200}, crucero: {d: 2200, z: 500, mira: 120}, antiaereo: {d: 2600, z: 900, mira: 1900},
  falcon9: {d: 520, z: 110, mira: 70}, falconheavy: {d: 560, z: 120, mira: 75}, vulcan: {d: 520, z: 110, mira: 70},
  'aterrizaje-zona': {d: 260, z: 60, mira: 40}, 'aterrizaje-barcaza': {d: 260, z: 60, mira: 40},
};
const c = cfg[caso];
// Luz de sol bajo y cielo para las piezas 3D (cohete, plataforma, barcaza): sin ella salían negras.
escena.add(new THREE.HemisphereLight('#CFE0F0', '#8A7A60', 1.1));
const sol = new THREE.DirectionalLight('#FFE8C8', 2.4);
sol.position.set(-3, -2, 2);
escena.add(sol);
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
const crear = () => {
  switch (caso) {
    case 'impacto': return impacto(V(), 0, 400);
    case 'intercepcion': return intercepcion(V(0, 0, 3000), 0, 200);
    case 'urbano': return impactoUrbano({id: 'b', t0: 0, radio: 28, alto: 14, suelo: 0, viento: 1.2, semilla: 0.5} as never, V());
    case 'balistico': return vueloMisil({trayectoria: trayectoriaBalistica(V(-9000, 2000, 0), V(6000, -1000, 0), 5500), inicio: 0, duracion: 12,
      papel: 'ataque', escala: 260, viento: V(30, 10, 0), arco: 0.25});
    case 'crucero': return vueloMisil({trayectoria: trayectoriaCrucero([V(-4000, 1500, 0), V(-1000, 600, 0), V(800, -300, 0), V(1800, 400, 0)], 60),
      inicio: 0, duracion: 14, papel: 'ataque', escala: 120, viento: V(12, 6, 0), arco: 0.25});
    case 'antiaereo': return vueloMisil({trayectoria: trayectoriaInterceptor(V(-2500, -800, 0), V(0.3, 0.2, 1).normalize(), V(800, 300, 2600)),
      inicio: 0, duracion: 7, papel: 'defensa', escala: 160, viento: V(20, 8, 0), arco: 0.25});
    case 'falcon9': return despegueCohete({en: V(), escala: 1, inicio: 0, vehiculo: 'falcon-9'});
    case 'falconheavy': return despegueCohete({en: V(), escala: 1, inicio: 0, vehiculo: 'falcon-heavy'});
    case 'vulcan': return despegueCohete({en: V(), escala: 1, inicio: 0, vehiculo: 'vulcan'});
    case 'aterrizaje-zona': return aterrizajePropulsor({en: V(), escala: 1, inicio: 0, sitio: 'zona'});
    case 'aterrizaje-barcaza': return aterrizajePropulsor({en: V(), escala: 1, inicio: 0, sitio: 'barcaza'});
    default: return lanzamientoStarship({en: V(), escala: 1, inicio: 0});
  }
};
const efecto = crear();
// En el antiaéreo, la intercepción (destello y humo) en el punto de encuentro, al final del vuelo.
const extra = caso === 'antiaereo' ? intercepcion(V(800, 300, 2600), 7, 220) : null;
if (extra) escena.add(extra.grupo);
escena.add(efecto.grupo);
RESOLUCION.value.set(W, H);
fijarFoco(cam, H);
PANTALLA.matriz.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
PANTALLA.activa = true;
const pintar = (t: number) => {
  efecto.actualizar(t);
  extra?.actualizar(t);
  r.render(escena, cam);
};
(window as unknown as Record<string, unknown>).avanzar = (t: number) => pintar(t);
pintar(Number(q.get('t') ?? 1));
(window as unknown as Record<string, unknown>).listo = true;
