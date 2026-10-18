// Banco de pruebas del humo de un impacto urbano (src/efectos-combate.ts) sin mapa ni ciudad: suelo, una fachada, el
// impacto con su columna de humo y el sol de la escena, en una cámara de perspectiva fija. Para iterar el sombreado propio
// de las bocanadas (src/efectos-ataque.ts, SOL_PARTICULAS) en segundos en vez de los minutos que tarda la ciudad.
// ?t=18 (segundo del impacto) ?volumen=0 (sin sombreado propio, como antes) ?noche=1 ?az=218&el=38 (sol) ?dist=420
// La captura: node scripts/humo-3d/capturar.mjs
import * as THREE from 'three';
import {fijarFoco, RESOLUCION, SOL_PARTICULAS} from '../../src/efectos-ataque';
import {impactoUrbano} from '../../src/efectos-combate';
import {COMBATE} from '../../src/dano-ciudad';

declare global { interface Window { listo?: boolean } }
const q = new URLSearchParams(location.search);
const t = Number(q.get('t') ?? 18);
const noche = q.get('noche') === '1';
COMBATE.noche = noche;
const az = (Number(q.get('az') ?? 218) * Math.PI) / 180, el = (Number(q.get('el') ?? 38) * Math.PI) / 180;
SOL_PARTICULAS.value.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el), q.get('volumen') === '0' ? 0 : noche ? 0.3 : 1);

const W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
r.setSize(W, H);
r.setClearColor(noche ? '#0E1522' : '#C9D6E2');
document.body.append(r.domElement);
const escena = new THREE.Scene();
escena.add(new THREE.HemisphereLight('#FFFFFF', '#8A8070', noche ? 0.25 : 1.4));
const sol = new THREE.DirectionalLight('#FFF6E8', noche ? 0 : 2.2);
sol.position.copy(new THREE.Vector3(SOL_PARTICULAS.value.x, SOL_PARTICULAS.value.y, SOL_PARTICULAS.value.z).multiplyScalar(1000));
escena.add(sol);
// Suelo y una manzana con la fachada del impacto (x = 0, mirando a −y).
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({color: noche ? '#2A2C30' : '#D9D2C4'}));
escena.add(suelo);
const manzana = new THREE.Mesh(new THREE.BoxGeometry(90, 40, 22).translate(0, 20, 11), new THREE.MeshStandardMaterial({color: '#CFC3AE'}));
escena.add(manzana);
const camara = new THREE.PerspectiveCamera(36, W / H, 1, 20000);
camara.up.set(0, 0, 1);
const d = Number(q.get('dist') ?? 700);
camara.position.set(-d * 0.55, -d, d * 0.42);
camara.lookAt(0, 0, Number(q.get("mira") ?? 260));
camara.updateMatrixWorld();
fijarFoco(camara, H);
RESOLUCION.value.set(W, H);
const g = {id: 'humo', lng: 0, lat: 0, t0: 0, radio: 28, alto: 15, suelo: 0, viento: (70 * Math.PI) / 180, semilla: 0.5};
const efecto = impactoUrbano(g, new THREE.Vector3(0, 0, 0));
escena.add(efecto.grupo);
efecto.actualizar(t);
r.render(escena, camara);
window.listo = true;
