// Vista espacial de la misión de Starship cuando llega a órbita (CONCEPTO): la Tierra curva con su atmósfera, el negro
// del espacio con estrellas, el Sol, y el encuentro y acoplamiento con otra nave por fases (src/orbita-acople.ts).
// Se pinta a cuadro completo en el overlay (pintarOverlay: vista previa y vídeo, el mismo fotograma), con los textos
// del proyecto (título, fuente) encima. Todo a escala real: la Tierra en km (radio 6371) y las naves en metros, en dos
// pasadas con la misma orientación de cámara; lo lejano se señala con un marcador de pantalla, nunca se agranda.
// La Tierra lleva las costas reales (public/data/paises-50m.geojson, Natural Earth) bajo la traza real del lanzamiento.
// Punto de enganche para la base espacial (rama espacio-base) y las estaciones reales (rama espacio-estaciones):
// registrarModeloObjetivo(id, constructor) y registrarObjetivoAcople (src/orbita-acople.ts). Coexiste con el viaje al
// espacio de src/espacio (docs/ESPACIO.md): aquel es la escala de planetas (km); este, el primer plano de naves en metros.
import {anotarTexto, type Caja, reservarZona, sitioEtiquetaMarcador} from './reel';
import * as THREE from 'three';
import {
  DISOLVER_ESPACIO, DISTANCIA_HITO, distanciaAcople, DURACION_ESPACIO, FASES_ACOPLE, PRELUDIO_ESPACIO, faseAcople, FUENTE_ACOPLE, inicioEspacio, MARCA_CONCEPTO,
  objetivoAcople, type OpcionesOrbita, textoOrbitaEnIdioma, periodoOrbital, R_TIERRA_KM, ROTULOS, STARSHIP_M, TEXTOS_FASE, velocidadOrbital,
} from './orbita-acople';
import {HITOS_MISION, planMision, posicionMision, posicionNaveT, relojMision, velocidadNave, type FaseOpcion} from './mision-starship';
import {ALTO_REFERENCIA, anchoReferencia, CAMPO_VERTICAL, vistaEn} from './camara';
import {CREMA, FILO, tinta} from './lenguaje-grafico';
import {fraccionCentroOptico} from '../servidor/reencuadre.mjs';
import {starship} from './modelos-nuevos';
import {ESTACIONES} from './estaciones-espaciales';
import {camaraOrbita, camaraThree, LADO} from './camara-orbita';
import {PUERTO_ACOPLE_ISS} from './acople-iss';
import type {ElemAtaque, Proyecto} from './proyecto';
import {cargarDetalleTierra, cargarTierraReal, crearTierraReal, type DetalleTierra, tierraRealLista} from './espacio/tierra-real';

export {FUENTE_ACOPLE};

type ElemOrbital = ElemAtaque & {orbita: OpcionesOrbita};

/** Lanzamientos con llegada a órbita del proyecto. */
const orbitales = (p: Proyecto) => p.elementos.filter((e): e is ElemOrbital => e.tipo === 'ataque' && e.modo === 'lanzamiento' &&
  !e.oculto && Boolean((e as ElemOrbital).orbita));

const suave01 = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
/**
 * Tramo espacial activo en t: el elemento, su fracción u (0–1, desde el SECO), la opacidad sobre el mapa y `pre`, la
 * fracción de la subida (0–1 en los PRELUDIO_ESPACIO s antes del SECO; 1 después). El fundido solo existe en la subida,
 * mirando al suelo: nunca sobre el negro del espacio.
 */
export const tramoEspacial = (p: Proyecto, t: number) => {
  for (const e of orbitales(p)) {
    const s0 = e.desde + inicioEspacio(planMision(e.fases as FaseOpcion[] | undefined).en.orbita);
    const D = e.orbita.duracion || DURACION_ESPACIO;
    const sp = s0 - PRELUDIO_ESPACIO;
    if (t >= sp && t <= s0 + D + 0.5) {
      return {e, u: Math.min(1, Math.max(0, (t - s0) / D)), alfa: suave01((t - sp) / DISOLVER_ESPACIO), s0, D,
        pre: Math.min(1, (t - sp) / PRELUDIO_ESPACIO)};
    }
  }
  return null;
};

/** ¿La toma del mapa vigente en t sigue a la nave (Keyframe.seguir 'starship')? */
const mapaSigueNave = (p: Proyecto, t: number) => {
  const k = [...(p.camara ?? [])].sort((a, b) => a.t - b.t).filter((x) => x.t <= t).at(-1);
  return k?.seguir === 'starship';
};

/** Rumbo de la cámara del mapa en t (interpolado dentro de su plano): la subida arranca con el mismo encuadre. */
const rumboMapaEn = (p: Proyecto, t: number) => {
  const cam = [...(p.camara ?? [])].sort((a, b) => a.t - b.t);
  if (!cam.length) return null;
  let i = cam.findIndex((k) => k.t > t);
  if (i < 0) return {rumbo: cam[cam.length - 1].rumbo, inclinacion: cam[cam.length - 1].inclinacion};
  if (i === 0 || cam[i].corte) return {rumbo: cam[Math.max(0, i - 1)].rumbo, inclinacion: cam[Math.max(0, i - 1)].inclinacion};
  const [a, b] = [cam[i - 1], cam[i]];
  const f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const d = ((((b.rumbo - a.rumbo) % 360) + 540) % 360) - 180;
  return {rumbo: a.rumbo + d * f, inclinacion: a.inclinacion + (b.inclinacion - a.inclinacion) * f};
};

// ── Textura de la Tierra (costas reales) ────────────────────────────────────────────────────────────────────────

let texTierra: THREE.CanvasTexture | null = null;
let cargaTierra: Promise<void> | null = null;
const OCEANO = '#0B2C55';
/** Color de tierra por latitud (tundra, bosque, desierto subtropical, selva ecuatorial): aproximado, sin nubes. */
const colorTierra = (lat: number) => {
  const a = Math.abs(lat);
  if (a > 66) return '#D9E1E6';
  if (a > 52) return '#556B4A';
  if (a > 16 && a < 34) return '#A68D62';
  if (a <= 12) return '#2F5A2E';
  return '#5F7444';
};
/** Punto bajo la nave en el SECO (donde empieza la vista espacial) y rumbo de la marcha. */
const bajoLaNave = (e: ElemOrbital) => {
  const plan = planMision(e.fases as FaseOpcion[] | undefined);
  const rumbo = (Math.atan2(e.destino[0] - e.origen[0], e.destino[1] - e.origen[1]) * 180) / Math.PI;
  const seco = posicionMision(e.origen, rumbo, plan.en.orbita, e.fases as FaseOpcion[] | undefined, e.regreso ?? 'torre').nave;
  return {seco, rumbo, plan};
};
/** Teselas de detalle (alta resolución) bajo la órbita de cada lanzamiento, ya cargadas. */
const detallesListos = new Map<string, {grueso: DetalleTierra | null; fino: DetalleTierra | null}>();
const claveDetalle = (e: ElemOrbital) => `${e.origen.join(',')}|${e.destino.join(',')}|${JSON.stringify(e.fases ?? null)}`;
const precargarDetalles = (p?: Proyecto) => Promise.all((p ? orbitales(p) : []).map(async (e) => {
  const k = claveDetalle(e);
  if (detallesListos.has(k)) return;
  const {seco, rumbo} = bajoLaNave(e);
  const [grueso, fino] = await Promise.all([cargarDetalleTierra(seco[0], seco[1], rumbo), cargarDetalleTierra(seco[0], seco[1], rumbo, true)]);
  detallesListos.set(k, {grueso, fino});
}));
export const precargarOrbitaAcople = (p?: Proyecto) => {
  if (p && !orbitales(p).length) return Promise.resolve();
  if (cargaTierra) return Promise.all([cargaTierra, precargarDetalles(p)]).then(() => undefined);

  cargaTierra = (async () => {
    await cargarTierraReal();
    const W = 4096;
    const H = 2048;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d')!;
    c.fillStyle = OCEANO;
    c.fillRect(0, 0, W, H);
    try {
      const gj = await (await fetch('/data/paises-50m.geojson')).json();
      for (const f of gj.features ?? []) {
        const g = f.geometry;
        if (!g) continue;
        const polis: number[][][][] = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
        for (const poli of polis) {
          let latMedia = 0;
          let n = 0;
          c.beginPath();
          for (const anillo of poli) {
            anillo.forEach(([lon, lat], i) => {
              const x = ((lon + 180) / 360) * W;
              const y = ((90 - lat) / 180) * H;
              if (i) c.lineTo(x, y);
              else c.moveTo(x, y);
              latMedia += lat;
              n++;
            });
            c.closePath();
          }
          c.fillStyle = colorTierra(latMedia / Math.max(1, n));
          c.fill('evenodd');
        }
      }
    } catch (e) {
      console.warn('[espacio] sin costas:', e);
    }
    texTierra = new THREE.CanvasTexture(cv);
    texTierra.colorSpace = THREE.SRGBColorSpace;
    texTierra.anisotropy = 4;
  })();
  return Promise.all([cargaTierra, precargarDetalles(p)]).then(() => undefined);
};

// ── Escena ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Dirección del Sol (mundo: +X sentido de la marcha, +Y hacia arriba, +Z a la izquierda de la marcha). */
// Sol alto (~53° sobre el horizonte bajo la nave), como en las fotos de día desde la ISS (iss056e201248): con 30° la
// bruma del horizonte lejano salía malva y oscura (medido 12-11: (100, 84, 94) frente a (170, 213, 247) en la foto de la
// NASA), porque allí el Sol ya estaba casi rasante. Prueba: scripts/prueba-espacio-real.mjs (elevación ≥ 45°).
const SOL = new THREE.Vector3(-0.3, 0.8, -0.52).normalize();

const MODELOS_OBJETIVO: Record<string, () => THREE.Object3D> = {};
/** Punto de enganche: modelo 3D (en metros, puerto en el origen, cuerpo hacia −X) de un objetivo registrado. */
export const registrarModeloObjetivo = (id: string, crear: () => THREE.Object3D) => {
  MODELOS_OBJETIVO[id] = crear;
};

// ISS real (modelo oficial de NASA, src/estaciones-espaciales.ts): en metros, del marco de la pieza (x avance, y babor,
// z cenit) al de la vista (X marcha, Y arriba), con el puerto IDA-2 en el origen y mirando a +X (src/acople-iss.ts).
registrarModeloObjetivo('iss', () => {
  const pieza = ESTACIONES.iss.crear(); // escala 1 = 108,29 m (la planta del catálogo)
  const giro = new THREE.Group();
  // No agranda: deshace la normalización del catálogo (planta = 1) para volver a metros reales (108,29 m de armadura).
  const M = 108.29;
  giro.scale.set(M, M, M);
  giro.rotation.x = -Math.PI / 2; // z (cenit) → +Y; y (babor) → −Z
  giro.add(pieza);
  const [x, y, z] = PUERTO_ACOPLE_ISS.p;
  giro.position.set(-x, -z, y);
  const g = new THREE.Group();
  g.add(giro);
  return g;
});

/**
 * Alas solares de la ISS hacia el Sol (crítico del 12-11: con las juntas a 0° las alas se veían de canto, tiras color
 * crema sin células). En la estación real las juntas rotatorias alfa (SARJ, giran todo el tramo exterior P4–P6 / S4–S6
 * alrededor de la armadura) y beta (BGA, cada ala alrededor de su mástil) siguen al Sol en cada órbita (NASA, «ISS Solar
 * Arrays»; fotos iss056e201248 y s134e011106: las ocho alas de cara, cobrizas por detrás y azul oscuro por delante). El
 * modelo oficial de NASA trae esas juntas como nodos (PORT/STBD_ALPHA_ROT, *_BETA_ROT_*): se busca el ángulo de cada
 * una que pone la normal de su ala más de cara al Sol (pasos de 2°, determinista). Devuelve el coseno medio logrado.
 */
export const orientarAlasAlSol = (raiz: THREE.Object3D, sol: THREE.Vector3) => {
  raiz.updateMatrixWorld(true);
  const alfas: THREE.Object3D[] = [];
  raiz.traverse((o) => { if (/^(PORT|STBD)_ALPHA_ROT$/.test(o.name)) alfas.push(o); });
  const ejes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  let suma = 0;
  let n = 0;
  const mundo = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
  for (const A of alfas) {
    // Por ala: su junta beta, su giro respecto a la junta alfa (no cambia al girar alfa) y los ejes de su ala.
    const qA = mundo(A).invert();
    const betas: {B: THREE.Object3D; base: THREE.Quaternion; camino: THREE.Quaternion; mastil: THREE.Vector3; normal: THREE.Vector3}[] = [];
    A.traverse((o) => {
      if (!/_BETA_ROT_/.test(o.name)) return;
      // Ejes del ala en el marco de su junta: el más largo es el mástil (eje beta) y el más corto, la normal.
      const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
      const caja = new THREE.Box3();
      o.traverse((m) => {
        const malla = m as THREE.Mesh;
        if (!malla.isMesh) return;
        malla.geometry.computeBoundingBox();
        caja.union(malla.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, malla.matrixWorld)));
      });
      if (caja.isEmpty()) return;
      const t = caja.getSize(new THREE.Vector3()).toArray();
      const orden = [0, 1, 2].sort((a, b) => t[a] - t[b]);
      betas.push({B: o, base: o.quaternion.clone(), camino: qA.clone().multiply(mundo(o.parent!)), mastil: ejes[orden[2]].clone(),
        normal: ejes[orden[0]].clone()});
    });
    if (!betas.length) continue;
    const padreA = mundo(A.parent!);
    const baseA = A.quaternion.clone();
    const giroA = (a: number) => baseA.clone().multiply(new THREE.Quaternion().setFromAxisAngle(ejes[2], a));
    const giroB = (b: (typeof betas)[number], beta: number) => b.base.clone().multiply(new THREE.Quaternion().setFromAxisAngle(b.mastil, beta));
    const cosAla = (qa: THREE.Quaternion, b: (typeof betas)[number], beta: number) =>
      Math.abs(b.normal.clone().applyQuaternion(padreA.clone().multiply(qa).multiply(b.camino).multiply(giroB(b, beta))).dot(sol));
    const PASO = Math.PI / 90;
    const mejorBeta = (qa: THREE.Quaternion, b: (typeof betas)[number]) => {
      let mejor = [0, -1];
      for (let k = 0; k < 180; k++) {
        const c = cosAla(qa, b, k * PASO);
        if (c > mejor[1]) mejor = [k * PASO, c];
      }
      return mejor;
    };
    let mejorA = [0, -1];
    for (let k = 0; k < 180; k++) {
      const qa = giroA(k * PASO);
      const c = betas.reduce((s, b) => s + mejorBeta(qa, b)[1], 0) / betas.length;
      if (c > mejorA[1]) mejorA = [k * PASO, c];
    }
    A.quaternion.copy(giroA(mejorA[0]));
    for (const b of betas) {
      const [beta, c] = mejorBeta(A.quaternion, b);
      b.B.quaternion.copy(giroB(b, beta));
      suma += c;
      n++;
    }
  }
  raiz.updateMatrixWorld(true);
  return n ? suma / n : 0;
};

/** Alabeo de la nave sobre su eje en la vista espacial (rad). */
export const ALABEO_NAVE = (70 * Math.PI) / 180;

/** Starship en metros con la proa hacia +X y la popa (motores) en x = 0. */
const naveX = () => {
  const s = starship();
  const caja = new THREE.Box3().setFromObject(s);
  const n = new THREE.Group();
  // La pieza crece a lo largo de +Z (de los motores a la punta): se tumba hacia +X.
  s.rotation.y = Math.PI / 2;
  s.position.x = -caja.min.z;
  n.add(s);
  n.userData.largo = caja.max.z - caja.min.z;
  // Penacho de vacío de los 3 Raptor Vacuum (encendidos hasta el SECO): en el vacío el chorro se abre mucho y es tenue,
  // casi invisible: un núcleo blanco azulado a la salida de cada tobera y un velo violáceo tenue que se desvanece (retransmisiones
  // de SpaceX del IFT-5/6, cámara de popa de la nave). Popa en x = 0; el chorro va hacia −X. Intensidad: userData.fijar.
  // Alfa = intensidad: en la pasada transparente de la subida el chorro no tapa (con alfa 1 salía un cono negro).
  const mat = new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {k: {value: 0}, nucleo: {value: new THREE.Color('#EEF4FF')}, borde: {value: new THREE.Color('#B9A6E8')}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float k; uniform vec3 nucleo; uniform vec3 borde; varying vec2 vUv;
      void main(){ float a = pow(vUv.y, 5.0); vec3 c = mix(borde, nucleo, pow(vUv.y, 6.0));
        gl_FragColor = vec4(c, a * k); }`});
  const pen = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const ancho = new THREE.Mesh(new THREE.ConeGeometry(20, 90, 32, 1, true), mat);
    ancho.rotation.z = -Math.PI / 2;
    ancho.position.set(-45, Math.cos(ang) * 2.6, Math.sin(ang) * 2.6);
    pen.add(ancho);
    const fino = new THREE.Mesh(new THREE.ConeGeometry(3.2, 22, 20, 1, true), mat);
    fino.rotation.z = -Math.PI / 2;
    fino.position.set(-11, Math.cos(ang) * 2.6, Math.sin(ang) * 2.6);
    pen.add(fino);
  }
  pen.visible = false;
  n.add(pen);
  n.userData.fijarPenacho = (k: number) => {
    mat.uniforms.k.value = k * 0.16;
    pen.visible = k > 0.01;
  };
  return n;
};

/**
 * Textura PBR procedural de ala solar (crítico del 11-11: paneles azules planos sin textura). Referencia: alas de la ISS
 * (NASA, iss056e…): 82 módulos de células de silicio en mosaico, bandas de 2 × n células separadas por marcos claros,
 * conductores plateados finos y reflejo con variación por célula. Devuelve color y rugosidad (metales: marcos y conductores).
 */
const texturasPanel = (() => {
  let hecho: {map: THREE.CanvasTexture; rough: THREE.CanvasTexture} | null = null;
  return () => {
    if (hecho || typeof document === 'undefined') return hecho;
    const N = 512, col = document.createElement('canvas'), rug = document.createElement('canvas');
    col.width = col.height = rug.width = rug.height = N;
    const c = col.getContext('2d')!, r = rug.getContext('2d')!;
    c.fillStyle = '#C9B37A'; c.fillRect(0, 0, N, N); // marco (manta dorada de Kapton)
    r.fillStyle = '#5A5A5A'; r.fillRect(0, 0, N, N);
    const cx = 16, cy = 32, m = 3; // células por lado y separación en px
    const w = (N - m * (cx + 1)) / cx, h = (N - m * (cy + 1)) / cy;
    let sem = 7;
    const azar = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      const x = m + i * (w + m), y = m + j * (h + m) + (j % 8 === 7 ? 1 : 0);
      const v = 0.85 + 0.3 * azar();
      c.fillStyle = `rgb(${Math.round(20 * v)},${Math.round(34 * v)},${Math.round(78 * v)})`;
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(200,205,215,0.55)'; // conductores (busbars)
      c.fillRect(x + w * 0.32, y, 1, h);
      c.fillRect(x + w * 0.68, y, 1, h);
      const gr = Math.round(40 + 40 * azar());
      r.fillStyle = `rgb(${gr},${gr},${gr})`;
      r.fillRect(x, y, w, h);
    }
    const map = new THREE.CanvasTexture(col);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const rough = new THREE.CanvasTexture(rug);
    hecho = {map, rough};
    return hecho;
  };
})();
/** Manta térmica (MLI) acolchada: cuadrícula de costuras y arrugas suaves. */
const texturaManta = () => {
  if (typeof document === 'undefined') return null;
  const N = 256, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#D8CBA4'; c.fillRect(0, 0, N, N);
  let sem = 11;
  const azar = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 220; k++) {
    c.fillStyle = `rgba(${azar() > 0.5 ? '255,250,235' : '120,105,70'},${0.05 + 0.08 * azar()})`;
    c.beginPath(); c.ellipse(azar() * N, azar() * N, 6 + 30 * azar(), 2 + 6 * azar(), azar() * Math.PI, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = 'rgba(90,80,55,0.35)'; c.lineWidth = 1.5;
  for (let i = 0; i <= N; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, N); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(N, i); c.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  return t;
};

/** Estación genérica (concepto): nodo con puerto, tres módulos presurizados, viga y cuatro alas solares; puerto en x = 0. */
const estacionGenerica = () => {
  const g = new THREE.Group();
  const blanco = new THREE.MeshStandardMaterial({color: '#E6E4DE', roughness: 0.55, metalness: 0.15});
  const tm = texturaManta();
  const manta = new THREE.MeshStandardMaterial({color: tm ? '#FFFFFF' : '#CDBB8E', map: tm, roughness: 0.8, metalness: 0.1});
  const viga = new THREE.MeshStandardMaterial({color: '#9EA2A6', roughness: 0.5, metalness: 0.6});
  const tp = texturasPanel();
  const panel = new THREE.MeshStandardMaterial({color: tp ? '#FFFFFF' : '#1C2D52', map: tp?.map ?? null, roughnessMap: tp?.rough ?? null,
    roughness: 0.55, metalness: 0.35, emissive: '#02040A'});
  const radiador = new THREE.MeshStandardMaterial({color: '#F2F2F0', roughness: 0.4, metalness: 0.05});
  const cil = (r: number, l: number, x0: number, m: THREE.Material) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 32), m);
    c.rotation.z = Math.PI / 2;
    c.position.x = x0 - l / 2;
    g.add(c);
  };
  cil(0.9, 1.2, 0, viga); // adaptador de acoplamiento
  cil(2.2, 6, -1.2, blanco); // nodo
  cil(2.1, 11, -7.2, manta);
  cil(2.1, 11, -18.2, blanco);
  cil(2.1, 11, -29.2, manta);
  cil(2.2, 5.8, -40.2, blanco);
  const tr = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 72), viga);
  tr.position.set(-24, 2.8, 0);
  g.add(tr);
  for (const z of [-27, 27]) {
    for (const y of [1, -1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(11, 17, 0.08), panel);
      p.position.set(-24 + y * 6, 2.8, z);
      g.add(p);
    }
  }
  const rad = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 13), radiador);
  rad.position.set(-18, -3.5, 0);
  rad.rotation.z = 0.2;
  g.add(rad);
  return g;
};

let R: THREE.WebGLRenderer | null = null;
const sombras = (o: THREE.Object3D) => o.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true; } });
let escenaK: THREE.Scene;
let escenaM: THREE.Scene;
let camK: THREE.PerspectiveCamera;
let camM: THREE.PerspectiveCamera;
let tierra: THREE.Mesh;
let matTierra: THREE.ShaderMaterial;
let tierraReal: ReturnType<typeof crearTierraReal> | null = null;
let estrellasMat: THREE.PointsMaterial;
let cielo: THREE.Group;
let luzSol: THREE.DirectionalLight;
let nave: THREE.Group;
let objetivo: THREE.Object3D | null = null;
let objetivoId = '';
let lienzoGL: HTMLCanvasElement;

const montar = () => {
  lienzoGL = document.createElement('canvas');
  R = new THREE.WebGLRenderer({powerPreference: 'high-performance', canvas: lienzoGL, antialias: true, preserveDrawingBuffer: true, alpha: true});
  R.setPixelRatio(1);
  R.autoClear = false;
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  escenaK = new THREE.Scene();
  escenaM = new THREE.Scene();
  camK = new THREE.PerspectiveCamera(45, 16 / 9, 5, 60000);
  camM = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 200000);
  // Estrellas reales: catálogo Yale BSC5 (9096 estrellas hasta magnitud ~6,5; public/espacio/estrellas-bsc5.json, el mismo
  // del viaje al espacio), en su ascensión recta y declinación, giradas con la Tierra (marco ecuatorial: las constelaciones
  // salen con su forma real sobre el limbo). Brillo por magnitud y color por índice B−V. Antes: 2600 puntos al azar.
  estrellasMat = new THREE.PointsMaterial({size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true});
  cielo = new THREE.Group();
  escenaK.add(cielo);
  void fetch('/espacio/estrellas-bsc5.json').then((r) => r.json() as Promise<{datos: number[]}>).then(({datos}) => {
    const n = Math.floor(datos.length / 4);
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const ra = (datos[i * 4] / 100) * (Math.PI / 180);
      const de = (datos[i * 4 + 1] / 100) * (Math.PI / 180);
      const mag = datos[i * 4 + 2] / 100;
      const bv = datos[i * 4 + 3] / 100;
      pos.set([Math.cos(de) * Math.cos(ra) * 50000, Math.sin(de) * 50000, -Math.cos(de) * Math.sin(ra) * 50000], i * 3);
      const b = Math.min(1, 0.18 + 0.82 * Math.pow(10, -0.4 * (mag - 1)));
      // B−V → tinte aproximado (azuladas < 0, blancas ~0,3–0,6, anaranjadas > 1).
      const t = Math.min(1, Math.max(0, (bv + 0.3) / 1.9));
      col.set([b * (0.75 + 0.25 * t), b * (0.82 + 0.1 * (1 - Math.abs(t - 0.4))), b * (1 - 0.45 * t)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    cielo.add(new THREE.Points(g, estrellasMat));
  }).catch((e) => console.warn('[órbita] sin catálogo de estrellas:', e));
  // Sol: disco y halo (aditivos) a 40 000 km en la dirección del Sol.
  const cvSol = document.createElement('canvas');
  cvSol.width = cvSol.height = 256;
  const cs = cvSol.getContext('2d')!;
  const gr = cs.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.07, 'rgba(255,252,240,1)');
  gr.addColorStop(0.14, 'rgba(255,236,200,0.55)');
  gr.addColorStop(0.4, 'rgba(255,214,160,0.12)');
  gr.addColorStop(1, 'rgba(255,200,150,0)');
  cs.fillStyle = gr;
  cs.fillRect(0, 0, 256, 256);
  const sol = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(cvSol), blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false}));
  sol.position.copy(SOL).multiplyScalar(40000);
  sol.scale.setScalar(9000);
  sol.renderOrder = -1;
  escenaK.add(sol);
  // Tierra: costas reales, día y noche con el Sol, brillo del mar y bruma azul hacia el limbo.
  matTierra = new THREE.ShaderMaterial({
    uniforms: {mapa: {value: null}, sol: {value: SOL.clone()}},
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D mapa; uniform vec3 sol; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 c = texture2D(mapa, vUv).rgb; vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vP);
        float d = dot(n, sol); float dia = smoothstep(-0.12, 0.25, d);
        float mar = step(c.b, 0.42) * step(c.r, 0.12);
        vec3 h = normalize(sol + v); float brillo = pow(max(dot(n, h), 0.0), 60.0) * 0.25 * mar * dia;
        vec3 luz = c * (0.04 + 1.05 * max(d, 0.0)) * dia + c * 0.015;
        float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 bruma = vec3(0.30, 0.50, 0.90) * fr * 0.55 * (0.15 + 0.85 * dia);
        gl_FragColor = vec4(luz + brillo * vec3(1.0, 0.95, 0.85) + bruma, 1.0); }`,
  });
  tierra = new THREE.Mesh(new THREE.SphereGeometry(R_TIERRA_KM, 192, 96), matTierra);
  escenaK.add(tierra);
  // Atmósfera: capa de ~100 km vista por detrás (aditiva), más intensa en el limbo iluminado.
  const atm = new THREE.Mesh(new THREE.SphereGeometry(R_TIERRA_KM + 100, 128, 64), new THREE.ShaderMaterial({
    uniforms: {sol: {value: SOL.clone()}},
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal);
      vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 sol; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 v = normalize(cameraPosition - vP); float k = 1.0 - abs(dot(normalize(vN), v));
        float i = pow(k, 7.0) * 1.3; float dia = smoothstep(-0.25, 0.3, dot(normalize(vN), sol));
        gl_FragColor = vec4(vec3(0.30, 0.58, 1.0) * i * (0.08 + dia), 1.0); }`,
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  tierra.add(atm);
  // Naves (metros).
  // Luz del Sol real (sin aire en medio: blanca, dura) con sombras propias entre las naves; apenas luz ambiente (en
  // órbita no hay cielo que rellene) y el albedo de la Tierra desde abajo. Reflejos: un entorno de espacio negro con
  // la Tierra azul abajo y el Sol (acero de Starship, paneles y mantas de la ISS).
  R!.shadowMap.enabled = true;
  R!.shadowMap.type = THREE.PCFShadowMap;
  escenaM.add(new THREE.AmbientLight('#1A2233', 0.12));
  const luz = new THREE.DirectionalLight('#FFF8EE', 4.2);
  luz.position.copy(SOL).multiplyScalar(500);
  luz.castShadow = true;
  luz.shadow.mapSize.set(4096, 4096);
  luz.shadow.bias = -0.0004;
  luz.shadow.normalBias = 0.05;
  luzSol = luz;
  escenaM.add(luz, luz.target);
  {
    const env = new THREE.Scene();
    const cielo = new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), new THREE.ShaderMaterial({side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 sol; varying vec3 vD; void main(){ float t = smoothstep(0.05, -0.35, vD.y); vec3 tierra = vec3(0.10, 0.20, 0.36) * t; float s = pow(max(dot(vD, sol), 0.0), 900.0) * 60.0; gl_FragColor = vec4(tierra + vec3(1.0, 0.97, 0.9) * s, 1.0); }',
      uniforms: {sol: {value: SOL.clone()}}}));
    env.add(cielo);
    const pm = new THREE.PMREMGenerator(R!);
    escenaM.environment = pm.fromScene(env, 0).texture;
    escenaM.environmentIntensity = 0.9;
    pm.dispose();
  }
  const tierraLuz = new THREE.DirectionalLight('#4A78B8', 0.45); // luz reflejada por la Tierra, desde abajo
  tierraLuz.position.set(0, -500, 0);
  escenaM.add(tierraLuz);
  nave = naveX();
  sombras(nave);
  escenaM.add(nave);
};

const ponerObjetivo = (id: string) => {
  if (objetivoId === id && objetivo) return;
  if (objetivo) escenaM.remove(objetivo);
  objetivoId = id;
  const o = objetivoAcople(id);
  if (MODELOS_OBJETIVO[id]) objetivo = MODELOS_OBJETIVO[id]();
  else if (o.encara === 'popa') {
    // Otra Starship popa con popa: su popa en el puerto (x = 0) y la proa hacia −X.
    const s = naveX();
    s.rotation.y = Math.PI;
    objetivo = s;
  } else objetivo = estacionGenerica();
  sombras(objetivo!);
  escenaM.add(objetivo!);
};

/** Orienta la Tierra para que el punto bajo la nave quede debajo (+Y) y el rumbo de la marcha hacia +X. */
const orientarTierraEn = (malla: THREE.Object3D, lon: number, lat: number, rumbo: number) => {
  const l = (lon * Math.PI) / 180;
  const f = (lat * Math.PI) / 180;
  const p = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l));
  const este = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
  const norte = new THREE.Vector3(-Math.sin(f) * Math.cos(l), Math.cos(f), Math.sin(f) * Math.sin(l));
  const a = (rumbo * Math.PI) / 180;
  const fw = norte.multiplyScalar(Math.cos(a)).add(este.multiplyScalar(Math.sin(a))).normalize();
  // +Z del mundo queda a la izquierda de la marcha (X × Y): el tercer eje local es fw × p.
  const m = new THREE.Matrix4().makeBasis(fw, p, new THREE.Vector3().crossVectors(fw, p)).transpose();
  malla.quaternion.setFromRotationMatrix(m);
};

/** Cámara (metros) de la vista de naves: src/camara-orbita.ts (pura, probada en node). */
const camaraEn = (u: number, d: number, radial: number, aspecto: number, largoObj: number) =>
  camaraOrbita(u, d, radial, aspecto, largoObj, STARSHIP_M.largo, objetivoAcople(objetivoId).radio);


// ── Subida al espacio (13-11): del relevo del mapa a la nave, y de la nave a la inserción ─────────────────────────

/** Segundos tras el SECO en que la nave gira hacia el puerto y la cámara pasa de la persecución a la inserción. */
export const ENLACE_INSERCION = 3;
/** Fracciones de la subida 3D: vuelo del relevo a la nave (0 → VUELO) y persecución con motores (VUELO → 1). */
export const FRACCION_VUELO = 0.55;
const suave5 = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * k * (k * (k * 6 - 15) + 10);
};
/** Cámara de persecución de la subida (m, en el marco de la nave con la proa hacia +X): detrás, encima y algo al lado. */
export const PERSECUCION = {horizontal: {atras: 150, alto: 38, costado: 22, delante: 70, bajo: 14, vfov: 50},
  vertical: {atras: 175, alto: 46, costado: 16, delante: 60, bajo: 8, vfov: 74}};
/**
 * Cámara del mapa en el relevo, en km y en el marco de la Tierra (sin girar): MapLibre con el campo vertical del editor
 * (CAMPO_VERTICAL) y el zoom de referencia (540 px de alto): distancia al centro = 270 px / tan(campo/2) · metros por
 * píxel; la cámara está a esa distancia del centro, contra el rumbo y con la inclinación de la vista.
 */
export const camaraDelMapa = (v: {centro: [number, number]; zoom: number; rumbo: number; inclinacion: number; elevacion?: number}) => {
  const l = (v.centro[0] * Math.PI) / 180;
  const f = (v.centro[1] * Math.PI) / 180;
  const arriba = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.sin(f), -Math.cos(f) * Math.sin(l));
  const este = new THREE.Vector3(-Math.sin(l), 0, -Math.cos(l));
  const norte = new THREE.Vector3(-Math.sin(f) * Math.cos(l), Math.cos(f), Math.sin(f) * Math.sin(l));
  const b = (v.rumbo * Math.PI) / 180;
  const hacia = norte.clone().multiplyScalar(Math.cos(b)).add(este.clone().multiplyScalar(Math.sin(b)));
  const mpp = (40075016.686 * Math.cos(f)) / (512 * 2 ** v.zoom);
  const D = ((ALTO_REFERENCIA / 2 / Math.tan((CAMPO_VERTICAL * Math.PI) / 360)) * mpp) / 1000;
  const fi = (v.inclinacion * Math.PI) / 180;
  const centro = arriba.clone().multiplyScalar(R_TIERRA_KM + (v.elevacion ?? 0) / 1000);
  const pos = centro.clone().addScaledVector(arriba, D * Math.cos(fi)).addScaledVector(hacia, -D * Math.sin(fi));
  return {pos, centro, distancia: D, altitud: pos.length() - R_TIERRA_KM};
};

/** Guiñada de la nave (fracción de 180°) tras el SECO: de la proa a la marcha a la proa al puerto. */
const guinadaEn = (t: number, s0: number) => suave5((t - s0) / ENLACE_INSERCION);

type CamSubida = {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number; arriba: THREE.Vector3; optico: number; lejosKm: number};
/**
 * Cámara de la subida (m, mundo de la vista: la nave en el origen, +X la marcha, +Y arriba). `cIns`: la de la inserción.
 * Tres tramos sin cortes: (1) relevo → nave: arranca con la cámara del mapa (misma posición, rumbo, inclinación y campo),
 * gira hacia la nave por el horizonte (rumbo y elevación respecto a la vertical local: el limbo y el negro entran en
 * cuadro) y vuela hasta ella con pivote en la nave y distancia logarítmica; (2) persecución con los motores encendidos;
 * (3) tras el SECO, la cámara gira con la nave (guiñada) y se funde en la de la inserción.
 */
export const camaraSubida = (t: number, s0: number, relevo: ReturnType<typeof camaraDelMapa> | null, tierraM: THREE.Matrix4,
  aspecto: number, fOptico: number, cIns: {pos: THREE.Vector3; mira: THREE.Vector3; baja: number; vfov: number}, proa: boolean): CamSubida => {
  const L = STARSHIP_M.largo;
  const M = new THREE.Vector3(L / 2, 0, 0);
  const P = aspecto < 1 ? PERSECUCION.vertical : PERSECUCION.horizontal;
  const pre = (t - (s0 - PRELUDIO_ESPACIO)) / PRELUDIO_ESPACIO;
  const deriva = 1 + 0.05 * Math.max(0, Math.min(1, (pre - FRACCION_VUELO) / (1 - FRACCION_VUELO)));
  const g = proa ? Math.PI * guinadaEn(t, s0) : 0;
  const giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), g);
  const per = {pos: M.clone().add(new THREE.Vector3(-P.atras * deriva, P.alto, LADO * P.costado).applyQuaternion(giro)),
    mira: M.clone().add(new THREE.Vector3(P.delante, -P.bajo, 0).applyQuaternion(giro)), baja: 0, vfov: P.vfov};
  const arriba0 = new THREE.Vector3(0, 1, 0);
  if (t >= s0) {
    // (3) Enlace con la inserción: pivote en la nave, dirección esférica y distancia logarítmica.
    const k = suave5((t - s0) / ENLACE_INSERCION);
    const oa = per.pos.clone().sub(M);
    const ob = cIns.pos.clone().sub(M);
    const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), oa.clone().normalize());
    const qb = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ob.clone().normalize());
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.slerp(qb, k));
    const largo = Math.exp(Math.log(oa.length()) + (Math.log(ob.length()) - Math.log(oa.length())) * k);
    return {pos: M.clone().addScaledVector(dir, largo), mira: per.mira.clone().lerp(cIns.mira, k), baja: cIns.baja * k,
      vfov: per.vfov + (cIns.vfov - per.vfov) * k, arriba: arriba0, optico: 0, lejosKm: 0};
  }
  if (pre >= FRACCION_VUELO || !relevo) return {...per, arriba: arriba0, optico: 0, lejosKm: 0};
  // (1) Vuelo del relevo a la nave.
  const kv = pre / FRACCION_VUELO;
  const kRot = suave5(kv / 0.55);
  const kPos = suave5((kv - 0.12) / 0.88);
  const aMundo = (v: THREE.Vector3) => v.clone().applyMatrix4(tierraM).multiplyScalar(1000);
  const C0 = aMundo(relevo.pos);
  const G0 = aMundo(relevo.centro);
  const centroTierra = new THREE.Vector3().setFromMatrixPosition(tierraM).multiplyScalar(1000);
  const oa = C0.clone().sub(M);
  const ob = per.pos.clone().sub(M);
  const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), oa.clone().normalize());
  const qb = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ob.clone().normalize());
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.slerp(qb, kPos));
  const largo = Math.exp(Math.log(oa.length()) + (Math.log(ob.length()) - Math.log(oa.length())) * kPos);
  const pos = M.clone().addScaledVector(dir, largo);
  // Mirada: de la del mapa (al centro del relevo) a la nave, interpolando rumbo y elevación respecto a la vertical local
  // (el giro pasa por el horizonte, nunca por el nadir ni con alabeo).
  const arriba = pos.clone().sub(centroTierra).normalize();
  const e1 = new THREE.Vector3(1, 0, 0).addScaledVector(arriba, -arriba.x).normalize();
  const e2 = new THREE.Vector3().crossVectors(arriba, e1);
  const angulos = (d: THREE.Vector3) => {
    const n = d.clone().normalize();
    return {az: Math.atan2(n.dot(e2), n.dot(e1)), el: Math.asin(Math.max(-1, Math.min(1, n.dot(arriba))))};
  };
  const a0 = angulos(G0.clone().sub(C0));
  const objetivo = M.clone().lerp(per.mira, kPos);
  const a1 = angulos(objetivo.clone().sub(pos));
  let dAz = a1.az - a0.az;
  dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz));
  const az = a0.az + dAz * kRot;
  const el = a0.el + (a1.el - a0.el) * kRot;
  const mirada = e1.clone().multiplyScalar(Math.cos(el) * Math.cos(az)).addScaledVector(e2, Math.cos(el) * Math.sin(az)).addScaledVector(arriba, Math.sin(el));
  const dist = pos.distanceTo(M);
  return {pos, mira: pos.clone().addScaledVector(mirada, 1000), baja: 0, vfov: CAMPO_VERTICAL + (per.vfov - CAMPO_VERTICAL) * kPos,
    arriba: arriba.clone().lerp(arriba0, kPos).normalize(), optico: (1 - 2 * fOptico) * (1 - kRot), lejosKm: dist > 2500 ? dist / 1000 : 0};
};

/** Reloj de misión «T+mm:ss». */
const relojT = (T: number) => {
  const s = Math.max(0, Math.round(T));
  return `T+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Placa de telemetría de la nave en la subida (el mismo lenguaje que las del mapa, src/mision-starship.ts: tinta casi
 * opaca, filo claro, barra crema de la nave, título gris cálido y dato crema). Junto a la nave (o a su marcador) sin
 * pisar las zonas reservadas.
 */
const pintarPlacaSubida = (ctx: CanvasRenderingContext2D, w: number, h: number, lineas: [string, string], ancla: [number, number], op: number) => {
  const esc = Math.min(w, h) / 1080;
  const tit = Math.round(20 * esc), sub = Math.round(26 * esc), padX = 13 * esc, padY = 9 * esc, barra = 5 * esc;
  ctx.save();
  ctx.globalAlpha = op;
  ctx.font = `700 ${tit}px ${FUENTE_LETRA}`;
  const w1 = ctx.measureText(lineas[0]).width + lineas[0].length * 1.2 * esc;
  ctx.font = `600 ${sub}px ${FUENTE_LETRA}`;
  const w2 = ctx.measureText(lineas[1]).width;
  const W = Math.max(w1, w2) + padX * 2 + barra;
  const H = padY * 2 + tit * 1.2 + sub * 1.22;
  const caja = sitioEtiquetaMarcador('hud-subida', ancla[0], ancla[1], 60 * esc, W, H, w, h);
  if (!caja) {
    ctx.restore();
    return;
  }
  const [x0, y0] = caja;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 6 * esc;
  ctx.shadowOffsetY = 2 * esc;
  ctx.fillStyle = tinta(0.88);
  ctx.beginPath();
  ctx.roundRect(x0, y0, W, H, 4 * esc);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = FILO;
  ctx.lineWidth = Math.max(1, esc);
  ctx.beginPath();
  ctx.roundRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1, 4 * esc);
  ctx.stroke();
  ctx.fillStyle = '#F7F1E6';
  ctx.fillRect(x0 + 3 * esc, y0 + 4 * esc, barra - 2 * esc, H - 8 * esc);
  ctx.textBaseline = 'top';
  ctx.font = `700 ${tit}px ${FUENTE_LETRA}`;
  (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = `${(1.2 * esc).toFixed(1)}px`;
  ctx.fillStyle = '#CFC3AE';
  ctx.fillText(lineas[0], x0 + barra + padX, y0 + padY);
  (ctx as CanvasRenderingContext2D & {letterSpacing?: string}).letterSpacing = '0px';
  ctx.font = `600 ${sub}px ${FUENTE_LETRA}`;
  ctx.fillStyle = CREMA;
  ctx.fillText(lineas[1], x0 + barra + padX, y0 + padY + tit * 1.2);
  ctx.restore();
  const cajaR: Caja = [x0, y0, x0 + W, y0 + H];
  reservarZona('hud-subida', cajaR, 2);
  anotarTexto({tipo: 'cartela', texto: lineas.join(' · '), caja: cajaR, px: 26}, w);
};

/** Pinta la vista espacial a cuadro completo si toca en t. Devuelve si se pintó. */
export const pintarOrbitaAcople = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number): boolean => {
  etiquetaPendiente = null;
  const tr = tramoEspacial(p, t);
  if (!tr) return false;
  if (!cargaTierra) void precargarOrbitaAcople();
  if (!R) montar();
  const {e, u, alfa, pre} = tr;
  const en = p.opciones?.idioma === 'en';
  const alt = e.orbita.altitudKm ?? 400;
  const obj = objetivoAcople(e.orbita.objetivo);
  ponerObjetivo(obj.id);
  // Alas solares de cara al Sol (estaciones reales con juntas en el modelo). Mientras el .glb no ha llegado el objetivo es
  // una caja provisional sin juntas: se reintenta en cada cuadro hasta orientarlas una vez.
  if (objetivo && !objetivo.userData.alasAlSol && orientarAlasAlSol(objetivo, SOL) > 0) objetivo.userData.alasAlSol = true;
  if (texTierra && matTierra.uniforms.mapa.value !== texTierra) matTierra.uniforms.mapa.value = texTierra;
  // Tierra real (Blue Marble, nubes con sombra, luces, Bruneton) en cuanto cargan sus texturas; la de costas, mientras.
  if (!tierraReal && tierraRealLista()) {
    tierraReal = crearTierraReal(R_TIERRA_KM);
    tierra.visible = false;
    escenaK.add(tierraReal.tierra);
  }
  const suelo = tierraReal ? tierraReal.tierra : tierra;
  const ancho = Math.round(w);
  const alto = Math.round(h);
  if (lienzoGL.width !== ancho || lienzoGL.height !== alto) R!.setSize(ancho, alto, false);
  // Bajo la nave: la traza real del lanzamiento en el SECO, y la Tierra que gira ~4° por minuto de órbita (comprimido).
  const {seco, rumbo} = bajoLaNave(e);
  if (!detallesListos.has(claveDetalle(e))) void precargarDetalles(p);
  const det = detallesListos.get(claveDetalle(e));
  tierraReal?.fijarDetalle(det?.grueso ?? null, det?.fino ?? null);
  // La Tierra pasa bajo la órbita a la velocidad real (7,67 km/s a 400 km): ángulo = v·t / (R + h), con t el tiempo del
  // vídeo desde la inserción (determinista por fotograma; el reloj de la misión no se comprime en este plano).
  const avance = (Math.max(0, t - tr.s0) * velocidadOrbital(alt)) / (R_TIERRA_KM + alt) * (180 / Math.PI);
  // Subida (13-11): antes de la inserción la nave va por su traza real a su velocidad real (el suelo corre bajo ella como
  // en la cámara de la nave, sin la compresión del reloj de la misión, igual que después del SECO: sin cambio de ritmo) y
  // a su altitud real; tras el SECO sube sin saltos hasta la órbita de la estación en 5 s.
  const sp = tr.s0 - PRELUDIO_ESPACIO;
  const Tseco = HITOS_MISION.T_SECO;
  const enSubida = t < tr.s0;
  const bajo = enSubida ? posicionNaveT(e.origen, rumbo, Tseco - (tr.s0 - t)) : seco;
  const altIni = seco[2];
  const altVista = enSubida ? bajo[2] : altIni + (alt - altIni) * suave01((t - tr.s0) / 5);
  for (const m of [tierra, suelo]) {
    orientarTierraEn(m, bajo[0] + avance, bajo[1], rumbo);
    m.position.set(0, -(R_TIERRA_KM + altVista), 0);
    m.updateMatrixWorld(true);
  }
  // El cielo gira con la Tierra (sin la hora sidérea: la vista no lleva fecha; el Sol también es de composición).
  cielo.quaternion.copy(suelo.quaternion);
  // Naves.
  const {fase, k, indice} = faseAcople(u);
  const {d, radial} = distanciaAcople(u);
  const dVis = Number.isFinite(d) ? d : 1e6;
  const proa = obj.encara === 'proa';
  // La nave: con 'proa' su punta toca el puerto (proa hacia −X, cuerpo en [d, d + L]); con 'popa', su popa.
  // Alabeo de 70° sobre su eje: el escudo de losetas negras (panza, −Y del modelo) mira hacia el lado de la cámara (LADO) y se
  // ve la frontera acero/losetas que identifica a Starship (retransmisiones de SpaceX, IFT-5/6). Con la panza hacia la
  // Tierra, desde arriba solo se veía el acero (12-11). No cambia el acople: el giro es sobre el eje de atraque.
  // Subida (13-11): la nave empuja con la proa hacia la marcha (+X); tras el SECO gira 180° sobre su centro (maniobra de
  // actitud con los propulsores de control) para llegar con la proa al puerto. El cuerpo ocupa el mismo tramo [0, L].
  const guinada = proa ? Math.PI * guinadaEn(t, tr.s0) : 0;
  nave.rotation.set(-LADO * ALABEO_NAVE, guinada, 0);
  nave.position.set(proa ? dVis + STARSHIP_M.largo : dVis, radial, 0);
  // En la inserción (y en la subida) la nave va sola en el centro del plano, con su centro en L/2 durante la guiñada.
  if (fase === 'insercion') {
    const L = STARSHIP_M.largo;
    const v = new THREE.Vector3(L / 2, 0, 0).applyEuler(nave.rotation);
    nave.position.set(L / 2 - v.x, -v.y, -v.z);
  }
  objetivo!.visible = fase !== 'insercion';
  // Motores encendidos durante la subida; se apagan en el SECO (fin de la subida).
  (nave.userData.fijarPenacho as ((k: number) => void) | undefined)?.(pre < 1 ? 1 - suave01((pre - 0.94) / 0.06) : 0);
  const aspecto = w / h;
  const c = camaraEn(u, fase === 'insercion' ? 0 : dVis, radial, aspecto, obj.largo);
  let desplazamientoOptico = 0;
  let marcaNave: {x: number; y: number; km: number} | null = null;
  camM.up.set(0, 1, 0);
  if (t < tr.s0 + ENLACE_INSERCION) {
    // Cámara del mapa en el relevo (la misma vista que pinta MapLibre en ese segundo, con la subida del mapa ya hecha).
    const vm = vistaEn(p.camara, sp, anchoReferencia(p.ancho, p.alto), p.elementos);
    const sub = camaraSubida(t, tr.s0, vm ? camaraDelMapa(vm) : null, suelo.matrixWorld, aspecto, fraccionCentroOptico(w, h), c, proa);
    c.pos.copy(sub.pos);
    c.mira.copy(sub.mira);
    c.baja = sub.baja;
    c.vfov = sub.vfov;
    camM.up.copy(sub.arriba);
    desplazamientoOptico = sub.optico;
    marcaNave = sub.lejosKm ? {x: 0, y: 0, km: sub.lejosKm} : null;
  }
  for (const cam of [camM, camK]) {
    cam.aspect = aspecto;
    cam.fov = c.vfov;
  }
  camaraThree(c, aspecto, camM);
  camM.up.set(0, 1, 0);
  camK.quaternion.copy(camM.quaternion);
  // La Tierra se ve desde la nave: al pasar de la inserción (nave en el origen) al faseo (nave a 50 km del objetivo) la
  // cámara salta 50 km con ella y el suelo, a 400 km, daba un tirón de ~7°. Lo que se mueve la cámara alrededor de las
  // naves (cientos de metros) no cambia la Tierra a la vista. En la subida la cámara está de verdad a cientos de km.
  const centroVista = new THREE.Vector3((fase === 'insercion' ? 0 : dVis) + STARSHIP_M.largo / 2, fase === 'insercion' ? 0 : radial, 0);
  camK.position.copy(c.pos).sub(centroVista).multiplyScalar(0.001);
  // En la subida la cámara está de verdad lejos de la nave (cientos de km en el relevo): la Tierra se ve desde ahí.
  if (t < tr.s0 + ENLACE_INSERCION) camK.position.copy(c.pos).sub(new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0)).multiplyScalar(0.001);
  camK.updateProjectionMatrix();
  // Centro óptico del reel (9:16, src/camara.ts paddingOptico): en el relevo el punto mirado cae donde lo pone el mapa.
  for (const cam of [camK, camM]) {
    if (!desplazamientoOptico) continue;
    cam.projectionMatrix.elements[9] -= desplazamientoOptico;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  if (marcaNave) {
    const q = new THREE.Vector3(STARSHIP_M.largo / 2000, 0, 0).project(camK);
    marcaNave = q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 ? {x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h, km: marcaNave.km} : null;
  }
  tierraReal?.actualizar(SOL);
  // Estrellas solo si la exposición lo permite: con el Sol o la Tierra de día en cuadro, una cámara real no las capta.
  const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camK.quaternion);
  const solEnCuadro = fw.dot(SOL) > Math.cos(((c.vfov * Math.max(1, aspecto)) * Math.PI) / 360);
  const abajo = Math.max(0, -fw.y);
  estrellasMat.opacity = solEnCuadro ? 0 : Math.max(0, 0.55 - abajo * 1.6);
  estrellasMat.visible = estrellasMat.opacity > 0.01;
  // Sombras: la cámara de la luz abarca las dos naves.
  const cajaN = new THREE.Box3().setFromObject(nave);
  if (objetivo?.visible) cajaN.union(new THREE.Box3().setFromObject(objetivo));
  const centroN = cajaN.getCenter(new THREE.Vector3());
  const radioN = cajaN.getSize(new THREE.Vector3()).length() / 2 + 5;
  luzSol.target.position.copy(centroN);
  luzSol.position.copy(centroN).addScaledVector(SOL, radioN * 3);
  const sc = luzSol.shadow.camera;
  sc.left = sc.bottom = -radioN;
  sc.right = sc.top = radioN;
  sc.near = radioN;
  sc.far = radioN * 5;
  sc.updateProjectionMatrix();
  R!.setClearColor('#000000', 1);
  R!.clear();
  R!.render(escenaK, camK);
  ctx.save();
  if (alfa < 1) {
    // Fundido de la subida: la Tierra se funde con el mapa; la nave del mapa ya no se pinta (OpcionesMision.naveHasta):
    // nunca dos naves a la vez.
    ctx.globalAlpha = alfa;
    ctx.drawImage(lienzoGL, 0, 0, w, h);
    R!.setClearColor('#000000', 0);
    R!.clear();
    R!.render(escenaM, camM);
    // Con el mapa siguiendo a la nave, la 3D la releva entera. Si el mapa enseña otra cosa (la captura del Super Heavy en la
    // torre se mantiene hasta el fundido), la nave entra fundida con la Tierra: entera salía posada sobre la torre (12-11).
    ctx.globalAlpha = mapaSigueNave(p, tr.s0 - PRELUDIO_ESPACIO) ? 1 : alfa;
    ctx.drawImage(lienzoGL, 0, 0, w, h);
  } else {
    R!.clearDepth();
    R!.render(escenaM, camM);
    ctx.globalAlpha = alfa;
    ctx.drawImage(lienzoGL, 0, 0, w, h);
  }
  destello(ctx, w, h);
  // Con pasos propios del proyecto («PASO 5 · Aproximación», lectura 'paso') el HUD no numera sus fases (decía «3/6» a la
  // vez que el título «PASO 5»: dos cuentas distintas en el mismo cuadro, 12-11).
  const conPasos = p.elementos.some((x) => x.tipo === 'titulo' && !x.oculto && (x as {lectura?: string}).lectura === 'paso');
  // Subida (13-11): telemetría de la nave como en el mapa (reloj de la misión, velocidad y altitud con la física de
  // src/mision-starship.ts) junto a la nave; mientras está lejos, un marcador de esquinas la señala (nunca se agranda).
  if (t < tr.s0) {
    const T = relojMision(planMision(e.fases as FaseOpcion[] | undefined)).T(t - e.desde);
    const vKmh = Math.round(velocidadNave(T) / 10) * 10;
    const altKm = posicionNaveT(e.origen, rumbo, T)[2];
    const s1 = Math.min(w, h) / 1080;
    let ancla: [number, number] | null = marcaNave ? [marcaNave.x, marcaNave.y] : null;
    if (!ancla) {
      const q = new THREE.Vector3(STARSHIP_M.largo / 2, 0, 0).project(camM);
      if (q.z < 1 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1) ancla = [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
    }
    if (marcaNave) {
      const r = 22 * s1;
      ctx.save();
      ctx.globalAlpha = suave01((t - sp - DISOLVER_ESPACIO) / 0.5);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2 * s1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(marcaNave.x + sx * r, marcaNave.y + sy * (r - 9 * s1));
        ctx.lineTo(marcaNave.x + sx * r, marcaNave.y + sy * r);
        ctx.lineTo(marcaNave.x + sx * (r - 9 * s1), marcaNave.y + sy * r);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (ancla) {
      const lejos = marcaNave ? ` · ${en ? 'at' : 'a'} ${cifra(marcaNave.km, en)} km` : '';
      pintarPlacaSubida(ctx, w, h, [`STARSHIP · ${en ? 'SHIP ASCENT' : 'ASCENSO DE LA NAVE'}${lejos}`,
        `${relojT(T)} · ${cifra(vKmh, en)} km/h · ${cifra(altKm, en)} km`], ancla, suave01((t - sp - DISOLVER_ESPACIO) / 0.5));
    }
  }
  if (pre >= 1) pintarHud(ctx, w, h, {en, fase, k, indice, d, alt, conPasos, obj: en ? obj.nombre_en : obj.nombre, trasvase: en ? obj.trasvase.en : obj.trasvase.es,
    carga: e.orbita.carga ? textoOrbitaEnIdioma(e.orbita.carga, en) : undefined, concepto: obj.concepto, puerto: obj.puerto ? (en ? obj.puerto.en : obj.puerto.es) : undefined,
    eje: obj.aproximacion ? (en ? obj.aproximacion.eje.en : obj.aproximacion.eje.es) : undefined, cierre: obj.aproximacion?.cierre,
    objetivoPantalla: fase !== 'insercion' && d > 260 ? proyectar(new THREE.Vector3(-obj.largo / 3, 0, 0), w, h) : null});
  ctx.restore();
  return true;
};

/** Destello leve del Sol (objetivo de cámara real): estrella de 6 puntas tenue y tres fantasmas sobre la recta Sol–centro. */
const destello = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const q = SOL.clone().multiplyScalar(40000).add(camK.position).project(camK);
  if (q.z > 1 || Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) return;
  const sx = ((q.x + 1) / 2) * w, sy = ((1 - q.y) / 2) * h;
  const s = Math.min(w, h) / 1080;
  const cx = w / 2, cy = h / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.26;
    const g = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * 260 * s, sy + Math.sin(a) * 260 * s);
    g.addColorStop(0, 'rgba(255,244,225,0.22)');
    g.addColorStop(1, 'rgba(255,244,225,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * 260 * s, sy + Math.sin(a) * 260 * s);
    ctx.stroke();
  }
  for (const [f, r, col] of [[0.55, 26, '120,170,255'], [1.25, 54, '255,190,120'], [1.7, 16, '170,255,210']] as [number, number, string][]) {
    const x = sx + (cx - sx) * f, y = sy + (cy - sy) * f;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * s);
    g.addColorStop(0, `rgba(${col},0.10)`);
    g.addColorStop(0.7, `rgba(${col},0.05)`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

const proyectar = (v: THREE.Vector3, w: number, h: number): [number, number] | null => {
  const q = v.clone().project(camM);
  if (q.z > 1 || Math.abs(q.x) > 1.2 || Math.abs(q.y) > 1.2) return null;
  return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h];
};

const FUENTE_LETRA = '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const cifra = (x: number, en: boolean, dec = 0) => x.toLocaleString(en ? 'en-US' : 'es-ES', {maximumFractionDigits: dec, minimumFractionDigits: dec});
const distanciaTexto = (d: number, en: boolean) => (d >= 1000 ? `${cifra(d / 1000, en, d >= 10000 ? 0 : 1)} km` : `${cifra(d, en, d < 10 ? 1 : 0)} m`);

type DatosHud = {en: boolean; fase: (typeof FASES_ACOPLE)[number]; k: number; indice: number; d: number; alt: number; obj: string;
  /** El proyecto lleva sus propios títulos de paso: el HUD no antepone «n/6». */
  conPasos?: boolean;
  trasvase: string; carga?: string; concepto: boolean; objetivoPantalla: [number, number] | null;
  /** Estaciones reales: puerto y corredor de llegada (src/acople-iss.ts). */
  puerto?: string; eje?: string; cierre?: number};

/** Etiqueta del marcador del objetivo, pendiente de pintar después de los títulos (overlay.ts, pintarOverlay). */
let etiquetaPendiente: ((ctx: CanvasRenderingContext2D) => void) | null = null;
export const pintarEtiquetaObjetivo = (ctx: CanvasRenderingContext2D) => {
  const f = etiquetaPendiente;
  etiquetaPendiente = null;
  f?.(ctx);
};

/** Rótulos de la vista espacial: fase (n/6) y su nota, datos de la fase, marca de concepto y marcador del objetivo. */
const pintarHud = (ctx: CanvasRenderingContext2D, w: number, h: number, q: DatosHud) => {
  const vertical = h > w;
  const s = Math.min(w, h) / 1080;
  // Zonas seguras: en 9:16 la interfaz de la app tapa arriba y abajo (src/overlay.ts, MARGEN_VERTICAL).
  const mx = (vertical ? 56 : 72) * s;
  const top = vertical ? h * (330 / 1920) : 64 * s; // en 9:16, bajo la línea de fuente
  const tf = TEXTOS_FASE[q.fase];
  ctx.textBaseline = 'alphabetic';
  // Fase: «3/6 · APROXIMACIÓN» y la nota; barra de pasos.
  ctx.font = `700 ${34 * s}px ${FUENTE_LETRA}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 8 * s;
  const titulo = `${q.conPasos ? '' : `${q.indice + 1}/6 · `}${(q.en ? tf.en : tf.es).toUpperCase()}`;
  // 9:16 compacto (12-11, t ≈ 55 s: el título «PASO 7 · ACOPLAMIENTO» quedaba tan bajo que la ISS lo cruzaba): con pasos
  // del proyecto el título de fase no se repite (ya lo dice «PASO n») y la marca de concepto va como una línea más del
  // panel, no como recuadro debajo. El bloque se acorta ~120 px y el título de paso sube con él (zonas seguras).
  const compacto = vertical && q.conPasos;
  const dy = compacto ? -40 : 0;
  if (!compacto) ctx.fillText(titulo, mx, top + 34 * s);
  ctx.font = `500 ${24 * s}px ${FUENTE_LETRA}`;
  ctx.fillStyle = '#D6E2F0';
  ctx.fillText(q.en ? tf.notaEn : tf.notaEs, mx, top + (70 + dy) * s);
  ctx.shadowBlur = 0;
  const anchoBarra = Math.min(w - 2 * mx, 420 * s);
  for (let i = 0; i < 6; i++) {
    const x = mx + (i * anchoBarra) / 6;
    ctx.fillStyle = i < q.indice ? '#7FB2FF' : i === q.indice ? '#FFFFFF' : 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, top + (88 + dy) * s, anchoBarra / 6 - 6 * s, 5 * s);
  }
  // Datos de la fase.
  const lineas: string[] = [];
  const L = q.en ? 'en' : 'es';
  if (q.fase === 'insercion') {
    // Una sola cifra de velocidad en todo el vídeo (auditoría del 13-11: «28 000 km/h ≈ 17 500 MPH» junto a «7,67 km/s»):
    // la circular a esta altitud, √(GM/r), en km/s y en km/h redondeada a centenas (7,67 km/s ≈ 27 600 km/h).
    lineas.push(`${ROTULOS.altitud[L]} ${cifra(q.alt, q.en)} km · ${cifra(velocidadOrbital(q.alt), q.en, 2)} km/s ≈ ${cifra(Math.round(velocidadOrbital(q.alt) * 36) * 100, q.en)} km/h`,
      `${ROTULOS.vuelta[L]}: ${cifra(periodoOrbital(q.alt), q.en)} min`);
  } else if (q.fase === 'acoplado') {
    lineas.push(q.trasvase, ...(q.carga ? [q.carga] : []));
  } else {
    lineas.push(`${ROTULOS.distancia[L]}: ${distanciaTexto(q.d, q.en)}`);
    if (q.fase === 'atraque') lineas.push(`${ROTULOS.cierre[L]}: ≈ ${cifra(q.cierre ?? 0.1, q.en, 1)} m/s`);
    else if (q.fase === 'aproximacion' && q.d < DISTANCIA_HITO.aproximacion) lineas.push(ROTULOS.esfera[L]);
    if (q.eje && (q.fase === 'faseo' || q.fase === 'aproximacion')) lineas.push(q.eje);
    if (q.puerto && (q.fase === 'alineacion' || q.fase === 'atraque')) lineas.push(`${ROTULOS.puerto[L]}: ${q.puerto}`);
  }
  ctx.font = `600 ${28 * s}px ${FUENTE_LETRA}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 8 * s;
  lineas.forEach((l, i) => ctx.fillText(l, mx, top + (138 + dy + i * 38) * s));
  const marca = q.concepto ? (q.en ? MARCA_CONCEPTO.en : MARCA_CONCEPTO.es) : '';
  // Compacto: la marca de concepto, en ámbar, como última línea del panel.
  const filas = lineas.length + (compacto && marca ? 1 : 0);
  if (compacto && marca) {
    ctx.font = `700 ${22 * s}px ${FUENTE_LETRA}`;
    ctx.fillStyle = '#FFB547';
    ctx.fillText(marca, mx, top + (138 + dy + lineas.length * 38 - 4) * s);
  }
  // Zonas seguras (src/reel.ts): el bloque de fase y sus datos se reservan; los títulos del proyecto se apartan.
  {
    ctx.font = `600 ${28 * s}px ${FUENTE_LETRA}`;
    const anchoL = Math.max(0, ...lineas.map((l) => ctx.measureText(l).width));
    ctx.font = `700 ${22 * s}px ${FUENTE_LETRA}`;
    const anchoM = compacto && marca ? ctx.measureText(marca).width : 0;
    ctx.font = `700 ${34 * s}px ${FUENTE_LETRA}`;
    const anchoT = compacto ? 0 : ctx.measureText(titulo).width;
    ctx.font = `500 ${24 * s}px ${FUENTE_LETRA}`;
    const anchoN = ctx.measureText(q.en ? tf.notaEn : tf.notaEs).width;
    ctx.font = `600 ${28 * s}px ${FUENTE_LETRA}`;
    const caja: Caja = [mx, top + (compacto ? 8 : 0) * s, mx + Math.max(anchoT, anchoN, anchoBarra, anchoL, anchoM),
      top + (138 + dy + Math.max(0, filas - 1) * 38 + 10) * s];
    reservarZona('hud-espacio', caja, 2);
    anotarTexto({tipo: 'cartela', texto: [...(compacto ? [] : [titulo]), ...lineas, ...(compacto && marca ? [marca] : [])].join(' · '), caja, px: 28}, w);
  }
  ctx.shadowBlur = 0;
  // Marca de concepto (siempre): recuadro bajo el panel (9:16 sin pasos) o arriba a la derecha (16:9).
  if (q.concepto && !compacto) {
    ctx.font = `700 ${21 * s}px ${FUENTE_LETRA}`;
    const tw = ctx.measureText(marca).width;
    const bx = vertical ? mx : w - mx - tw - 28 * s;
    const by = vertical ? top + (138 + lineas.length * 38 + 12) * s : top;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeStyle = '#FFB547';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + 28 * s, 40 * s, 8 * s);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFB547';
    ctx.fillText(marca, bx + 14 * s, by + 27 * s);
    const cajaM: Caja = [bx, by, bx + tw + 28 * s, by + 40 * s];
    reservarZona('hud-concepto', cajaM, 2);
    anotarTexto({tipo: 'cartela', texto: marca, caja: cajaM, px: 21}, w);
  }
  // Marcador del objetivo lejano (no se agranda: se señala).
  if (q.objetivoPantalla) {
    const [x, y] = q.objetivoPantalla;
    const r = 22 * s;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2 * s;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x + sx * r, y + sy * (r - 9 * s));
      ctx.lineTo(x + sx * r, y + sy * r);
      ctx.lineTo(x + sx * (r - 9 * s), y + sy * r);
      ctx.stroke();
    }
    // La etiqueta («ISS · 50 km») se coloca DESPUÉS de los títulos del proyecto (overlay.ts llama a pintarEtiquetaObjetivo
    // tras pintarOverlayBase): con su sitio en zona segura no pisa «PASO 5» ni el bloque de datos, y el título no salta
    // siguiendo al marcador (12-11, t ≈ 48 s en 16:9 y 9:16 EN).
    const etq = `${q.obj} · ${distanciaTexto(q.d, q.en)}`;
    etiquetaPendiente = (c) => {
      c.save();
      c.font = `600 ${22 * s}px ${FUENTE_LETRA}`;
      const tw = c.measureText(etq).width;
      const sitio = sitioEtiquetaMarcador('hud-objetivo', x, y, r, tw, 26 * s, w, h);
      if (sitio) {
        c.textBaseline = 'alphabetic';
        c.fillStyle = '#FFFFFF';
        c.shadowColor = 'rgba(0,0,0,0.7)';
        c.shadowBlur = 6 * s;
        c.fillText(etq, sitio[0], sitio[3] - 5 * s);
      }
      c.restore();
    };
    ctx.shadowBlur = 0;
  }
};
