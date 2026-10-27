// Banco de pruebas de las piezas 3D que usan las cadenas de valor (fábrica de chips, portacontenedores, avión de carga,
// mina, centro de datos, terminal de contenedores): cada una en su recuadro, vista 3/4 con sol cálido y sombras, para la
// hoja antes/después (docs/img/cadenas-piezas-antes-despues.jpg). Lo captura scripts/cadenas/piezas-captura.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {crearPieza, crearPiezaDetalle} from '../../src/modelos3d';
const MODO = new URLSearchParams(location.search).get('modo');

const SOLO = new URLSearchParams(location.search).get('solo');
const PIEZAS = SOLO ? [SOLO] : ['fabrica-chips', 'portacontenedores', 'avion-carga', 'mina', 'centro-datos', 'terminal-contenedores'];
const W = 1920, H = 1080, COL = SOLO ? 1 : 3, FIL = SOLO ? 1 : 2;
// Un renderizador por recuadro: con un solo lienzo y tijera, la tijera recortaba también el mapa de sombras.
const nuevoRenderer = (w: number, h: number) => {
  const r = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  r.setPixelRatio(1);
  r.setSize(w, h);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.85;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  return r;
};
const cw = W / COL, ch = H / FIL;
// Un solo renderizador del tamaño de un recuadro; cada pieza se copia a la hoja 2D (con tijera, la tijera recortaba
// también el mapa de sombras; con un contexto WebGL por pieza, swiftshader perdía los contextos).
const renderer = nuevoRenderer(cw, ch);
const hoja = document.createElement('canvas');
hoja.width = W;
hoja.height = H;
document.getElementById('lienzo')!.appendChild(hoja);
const g2 = hoja.getContext('2d')!;
PIEZAS.forEach((nombre, i) => {
  const escena = new THREE.Scene();
  escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 0.5;
  escena.background = new THREE.Color(nombre === 'portacontenedores' ? '#7FA6BD' : '#D3C9B5');
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({color: nombre === 'portacontenedores' ? '#6E98B2' : '#D3C9B5', roughness: 0.95}));
  suelo.receiveShadow = true;
  escena.add(suelo);
  const sol = new THREE.DirectionalLight('#FFE2BC', 3.4);
  sol.position.set(-3, -2.5, 4);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, {left: -1.2, right: 1.2, top: 1.2, bottom: -1.2});
  sol.shadow.bias = -0.0005;
  escena.add(sol, new THREE.HemisphereLight('#DDE8F5', '#8A7A60', 0.9));
  const p = MODO === 'mapa' ? crearPieza(nombre) : crearPiezaDetalle(nombre);
  if (p) {
    p.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // Las piezas que vuelan vienen centradas en z = 0: se apoyan por su caja para que el suelo no las corte.
    const bb = new THREE.Box3().setFromObject(p);
    if (bb.min.z < 0) p.position.z -= bb.min.z - (nombre === 'avion-carga' ? 0.12 : 0);
    escena.add(p);
  }
  const cam = new THREE.PerspectiveCamera(30, cw / ch, 0.01, 50);
  cam.up.set(0, 0, 1);
  cam.position.set(1.15, -1.55, 1.05);
  cam.lookAt(0, 0, 0.08);
  const x = (i % COL) * cw;
  renderer.render(escena, cam);
  g2.drawImage(renderer.domElement, x, Math.floor(i / COL) * ch);
  const r = document.createElement('div');
  r.className = 'r';
  r.textContent = nombre;
  r.style.left = `${x + 12}px`;
  r.style.top = `${Math.floor(i / COL) * ch + 10}px`;
  document.body.append(r);
});
(window as unknown as {listo: boolean}).listo = true;
