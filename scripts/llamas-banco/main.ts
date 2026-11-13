// Banco de llamas (scripts/prueba-llama-natural.mjs): la misión de Starship real (src/mision-starship.ts) a escala real,
// sin mapa, con la cámara cerca de un encendido y una ráfaga de fotogramas seguidos (a 30 fps) para medir con
// execution/medir_llama.py el borde, el color a lo largo del eje, el parpadeo y la luz derramada.
// ?toma=despegue|ascenso|separacion|vuelta|aterrizaje&n=6&w=640&h=640 → window.fotos = [dataURL…], window.ms = ms medios.
import * as THREE from 'three';
import {fijarFoco, PANTALLA, RESOLUCION} from '../../src/efectos-ataque';
import {POS_SOL} from '../../src/estelas';
import {misionStarship, planMision, relojMision} from '../../src/mision-starship';

const q = new URLSearchParams(location.search);
const FASES = ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'] as const;
// T de misión (s), a qué se mira y desde dónde (m, °). Tomas como las de las fotos de referencia (IFT-5, Jurvetson).
const TOMAS: Record<string, {T: number; mira: 'booster' | 'nave'; d: number; az: number; el: number; bajo: number; cielo: string[]}> = {
  despegue: {T: 4, mira: 'booster', d: 520, az: -30, el: 3, bajo: -30, cielo: ['#9FB4CC', '#D8D4CC']},
  ascenso: {T: 40, mira: 'booster', d: 700, az: -40, el: -6, bajo: -120, cielo: ['#2E5A8E', '#7FA3C8']},
  separacion: {T: 163.5, mira: 'nave', d: 420, az: -60, el: 3, bajo: -50, cielo: ['#0B1A3A', '#2B4F86']},
  vuelta: {T: 185, mira: 'booster', d: 420, az: -70, el: 2, bajo: -60, cielo: ['#0E2148', '#3C5F95']},
  aterrizaje: {T: 395, mira: 'booster', d: 330, az: -30, el: 4, bajo: -45, cielo: ['#6E7DA8', '#B9A9B4']},
};
const toma = TOMAS[q.get('toma') ?? 'aterrizaje'] ?? TOMAS.aterrizaje;
const W = Number(q.get('w') ?? 640);
const H = Number(q.get('h') ?? 640);
const N = Number(q.get('n') ?? 6);
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
document.body.appendChild(renderer.domElement);

const cielo = (a: string, b: string) => {
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

try {
  const e = new THREE.Scene();
  e.background = cielo(toma.cielo[0], toma.cielo[1]);
  e.add(new THREE.HemisphereLight('#FFFFFF', '#8A8378', 1.4));
  const sol = new THREE.DirectionalLight('#FFF4E6', 1.8);
  sol.position.copy(POS_SOL);
  e.add(sol, sol.target);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(2e5, 2e5), new THREE.MeshStandardMaterial({color: '#5F6B4E', roughness: 0.95}));
  e.add(suelo);
  const ef = misionStarship({en: new THREE.Vector3(), escala: 1, inicio: 0, regreso: 'torre', fases: [...FASES], telemetria: false, hitos: false});
  e.add(ef.grupo);
  const s0 = relojMision(planMision([...FASES])).video(toma.T);
  const cam = new THREE.PerspectiveCamera(30, W / H, 1, 4e6);
  cam.up.set(0, 0, 1);
  RESOLUCION.value.set(W, H);
  const colocar = (obj: THREE.Vector3) => {
    const a = (toma.az * Math.PI) / 180;
    const el = (toma.el * Math.PI) / 180;
    cam.position.set(obj.x + toma.d * Math.sin(a) * Math.cos(el), obj.y - toma.d * Math.cos(a) * Math.cos(el), Math.max(2, obj.z + toma.d * Math.sin(el)));
    cam.lookAt(obj);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    fijarFoco(cam, H);
    PANTALLA.matriz.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    PANTALLA.activa = true;
  };
  const objetivo = () => {
    // Por su rol (src/mision-starship.ts); en versiones anteriores, el propulsor es el que lleva las 33 llamas y la nave
    // el hijo siguiente (grupo.add(booster, nave)).
    const hijos = ef.grupo.children;
    let v = hijos.find((c) => c.userData.rol === (toma.mira === 'nave' ? 'nave' : 'propulsor'));
    if (!v) {
      const i = hijos.findIndex((c) => c.children.some((x) => (x as THREE.InstancedMesh).isInstancedMesh && (x as THREE.InstancedMesh).count === 33));
      v = hijos[toma.mira === 'nave' ? i + 1 : i];
    }
    return v!.position.clone().addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(v.quaternion), toma.bajo * v!.scale.x);
  };
  colocar(new THREE.Vector3());
  ef.actualizar(s0);
  for (let i = 0; i < 2; i++) {
    colocar(objetivo());
    ef.actualizar(s0);
  }
  const fotos: string[] = [];
  const ms: number[] = [];
  // Cámara que sigue al vehículo con el mismo desfase (en la vuelta, a ~450 m/s, se salía del cuadro en 4 fotogramas).
  for (let i = 0; i < N; i++) {
    ef.actualizar(s0 + i / 30);
    colocar(objetivo());
    ef.actualizar(s0 + i / 30);
    const t0 = performance.now();
    renderer.render(e, cam);
    renderer.getContext().readPixels(0, 0, 1, 1, renderer.getContext().RGBA, renderer.getContext().UNSIGNED_BYTE, new Uint8Array(4));
    ms.push(performance.now() - t0);
    fotos.push(renderer.domElement.toDataURL('image/png'));
  }
  ms.sort((a, b) => a - b);
  Object.assign(window, {fotos, ms: ms[Math.floor(ms.length / 2)], listo: true});
} catch (err) {
  console.error(err);
  Object.assign(window, {error: String((err as Error).stack ?? err)});
}
