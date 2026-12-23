// Banco de humo suave (scripts/prueba-humo-suave.mjs, 23-12): partículas contra el suelo, la mesa y una fachada, sin mapa.
//  · ?toma=nube: la misión de Starship real (src/mision-starship.ts) a escala real en el despegue, con un plano de suelo
//    que escribe profundidad (como el relieve 3D de MapLibre) y la torre con su mesa; la caja del sujeto «nube del
//    despegue» que anota el motor (fracciones del cuadro) sale en window.caja.
//  · ?toma=fachada: un impacto urbano (src/efectos-combate.ts) en la fachada de un edificio de 24 m entre otros, con su
//    humo y su polvo contra la pared y la calle; window.caja = la caja en pantalla del humo (percentiles 3–97).
//  · &sin=1: las partículas ocultas (fotograma sin humo: debe ser idéntico byte a byte con y sin el suavizado).
//  ?w, ?h, ?n (fotogramas seguidos a 30 fps) → window.fotos = [dataURL…], window.ms = ms medianos, window.listo.
//  · &tiempos=5,7,9 (toma=nube, scripts/prueba-nube-despegue.mjs): un fotograma por instante del vídeo (en vez de n
//    seguidos), cada uno también sin partículas (window.fotosSin, la máscara de la nube por diferencia) y con
//    window.extra[i] = {llama: [x, y] px del centro de la mesa (donde el chorro choca), torre: alto de la torre en px}.
import * as THREE from 'three';
import {fijarFoco, PANTALLA, RESOLUCION} from '../../src/efectos-ataque';
import {POS_SOL} from '../../src/estelas';
import {estadoMision, misionStarship, planMision, relojMision} from '../../src/mision-starship';
import {ALTO_MESA} from '../../src/modelos-nuevos';
import {impactoUrbano} from '../../src/efectos-combate';
import {sujetosCapas} from '../../src/reel';

const q = new URLSearchParams(location.search);
const TOMA = q.get('toma') ?? 'nube';
const W = Number(q.get('w') ?? 960);
const H = Number(q.get('h') ?? 540);
const N = Number(q.get('n') ?? 3);
const SIN = q.get('sin') === '1';
// &solo=1: solo las partículas sobre negro, con el suelo, la torre y los edificios en la profundidad pero sin color (lo que
// la superficie corta de la bocanada, sin el fondo que cambia detrás: el horizonte no es un corte). &mascara=1: lo que
// tapa (suelo, piezas, edificios) en blanco sobre negro, sin partículas: sus siluetas tapan humo de verdad y no cuentan.
const SOLO = q.get('solo') === '1';
const TIEMPOS = (q.get('tiempos') ?? '').split(',').filter(Boolean).map(Number);
const MASCARA = q.get('mascara') === '1';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
document.body.appendChild(renderer.domElement);

const fondo = (a: string, b: string) => {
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
/** Partículas: Points y cuadros de las nubes (los sombreadores con la densidad de las bocanadas). */
const esParticula = (o: THREE.Object3D) => {
  const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
  return !!m && !Array.isArray(m) && !!m.isShaderMaterial && /eeDens|uVolumen/.test(m.fragmentShader ?? '');
};

try {
  const e = new THREE.Scene();
  e.background = fondo('#9FB4CC', '#D8D4CC');
  e.add(new THREE.HemisphereLight('#FFFFFF', '#8A8378', 1.4));
  const sol = new THREE.DirectionalLight('#FFF4E6', 1.8);
  sol.position.copy(POS_SOL);
  e.add(sol, sol.target);
  // Suelo opaco que escribe profundidad: el que corta en recta las bocanadas sin suavizar.
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(2e5, 2e5), new THREE.MeshStandardMaterial({color: '#6A6F5E', roughness: 0.95}));
  e.add(suelo);
  const cam = new THREE.PerspectiveCamera(30, W / H, 1, 4e6);
  cam.up.set(0, 0, 1);
  RESOLUCION.value.set(W, H);
  const colocar = (pos: THREE.Vector3, mira: THREE.Vector3) => {
    cam.position.copy(pos);
    cam.lookAt(mira);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    fijarFoco(cam, H);
    PANTALLA.matriz.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    PANTALLA.activa = true;
  };
  let actualizar: (i: number) => void;
  let caja: () => [number, number, number, number] | null;
  if (TOMA === 'nube') {
    const FASES = ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'] as const;
    const ef = misionStarship({en: new THREE.Vector3(), escala: 1, inicio: 0, regreso: 'torre', fases: [...FASES], telemetria: false, hitos: false});
    e.add(ef.grupo);
    const s0 = relojMision(planMision([...FASES])).video(Number(q.get('T') ?? 7));
    const az = (-35 * Math.PI) / 180;
    const d = Number(q.get('d') ?? 650);
    colocar(new THREE.Vector3(d * Math.sin(az), -d * Math.cos(az), Number(q.get('z') ?? 28)), new THREE.Vector3(0, 0, 40));
    const reloj = relojMision(planMision([...FASES]));
    actualizar = (i) => {
      const s = TIEMPOS.length ? reloj.video(TIEMPOS[i]) : s0 + i / 30;
      ef.actualizar(s);
      ef.actualizar(s);
    };
    caja = () => [...sujetosCapas.values()].find((s) => s.nombre === 'nube del despegue')?.caja ?? null;
  } else {
    e.background = fondo('#A9B8C6', '#DAD6CE');
    // Manzana: el edificio de la fachada (24 m) entre otros dos, todos con la planta en la calle (z = 0).
    const edificios: {x0: number; y0: number; x1: number; y1: number; h: number}[] = [
      {x0: -15, y0: 0.6, x1: 15, y1: 20.6, h: 24}, {x0: 15.5, y0: 0.6, x1: 40, y1: 26, h: 38}, {x0: -42, y0: 0.6, x1: -15.5, y1: 22, h: 16},
    ];
    const mat = new THREE.MeshStandardMaterial({color: '#B7AC9C', roughness: 0.9});
    for (const b of edificios) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.h), mat);
      m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.h / 2);
      e.add(m);
    }
    const ef = impactoUrbano({id: 'banco', lng: 0, lat: 0, t0: 0, radio: 28, alto: 15, suelo: 0, viento: 1.2, semilla: 0.37},
      new THREE.Vector3(0, 0, 0),
      edificios.map((b) => ({h: b.h, anillos: [[[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1], [b.x0, b.y0]] as [number, number][]]})));
    e.add(ef.grupo);
    const s0 = Number(q.get('T') ?? 1.2);
    colocar(new THREE.Vector3(Number(q.get('cx') ?? -150), Number(q.get('cy') ?? -95), Number(q.get('cz') ?? 10)), new THREE.Vector3(8, 2, 13));
    actualizar = (i) => ef.actualizar(s0 + i / 30);
    // Caja del humo y del polvo en pantalla (percentiles 3–97 de las partículas vivas).
    caja = () => {
      const xs: number[] = [];
      const ys: number[] = [];
      const v = new THREE.Vector3();
      ef.grupo.updateMatrixWorld(true);
      ef.grupo.traverse((o) => {
        const p = o as THREE.Points;
        if (!p.isPoints || !o.visible || !esParticula(o) || (p.material as THREE.Material).depthTest === false) return;
        const pos = p.geometry.getAttribute('position');
        const col = p.geometry.getAttribute('aColor');
        for (let k = 0; k < pos.count; k++) {
          if (col.getW(k) < 0.02) continue;
          v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).project(cam);
          xs.push((v.x + 1) / 2);
          ys.push((1 - v.y) / 2);
        }
      });
      if (xs.length < 4) return null;
      const pc = (a: number[], f: number) => a.sort((x, y) => x - y)[Math.floor(f * (a.length - 1))];
      return [pc(xs, 0.03), pc(ys, 0.03), pc(xs, 0.97), pc(ys, 0.97)].map((x) => Math.min(1, Math.max(0, x))) as [number, number, number, number];
    };
  }
  const fotos: string[] = [];
  const ms: number[] = [];
  let cajaFin: [number, number, number, number] | null = null;
  const fotosSin: string[] = [];
  const extra: {llama: [number, number]; torre: number | undefined}[] = [];
  const nFotos = TIEMPOS.length || N;
  const negro = new THREE.MeshBasicMaterial({color: '#000000'});
  const blanco = new THREE.MeshBasicMaterial({color: '#FFFFFF'});
  for (let i = 0; i < nFotos; i++) {
    actualizar(i);
    if (TIEMPOS.length) {
      const v = new THREE.Vector3(0, 0, ALTO_MESA).project(cam);
      extra.push({llama: [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H], torre: estadoMision.torrePx});
    }
    if (SIN || MASCARA) e.traverse((o) => { if (esParticula(o)) o.visible = false; });
    if (SOLO || MASCARA) {
      e.background = new THREE.Color('#000000');
      e.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.material || esParticula(o)) return;
        if ((m as unknown as THREE.Points).isPoints || (m as unknown as THREE.Sprite).isSprite) { o.visible = false; return; }
        const x = Array.isArray(m.material) ? m.material[0] : m.material;
        // Lo transparente (llamas, halos, sombras pintadas) no tapa: fuera.
        if (x.transparent || !x.depthWrite) { o.visible = false; return; }
        if (!(m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh)) return;
        m.material = SOLO ? negro : blanco;
      });
    }
    const t0 = performance.now();
    renderer.render(e, cam);
    renderer.getContext().readPixels(0, 0, 1, 1, renderer.getContext().RGBA, renderer.getContext().UNSIGNED_BYTE, new Uint8Array(4));
    ms.push(performance.now() - t0);
    fotos.push(renderer.domElement.toDataURL('image/png'));
    cajaFin = caja();
    if (TIEMPOS.length) {
      const vis: THREE.Object3D[] = [];
      e.traverse((o) => { if (esParticula(o) && o.visible) { vis.push(o); o.visible = false; } });
      renderer.render(e, cam);
      fotosSin.push(renderer.domElement.toDataURL('image/png'));
      for (const o of vis) o.visible = true;
    }
  }
  ms.sort((a, b) => a - b);
  Object.assign(window, {fotos, fotosSin, extra, ms: ms[Math.floor(ms.length / 2)], caja: cajaFin, listo: true});
} catch (err) {
  console.error(err);
  Object.assign(window, {error: String((err as Error).stack ?? err)});
}
