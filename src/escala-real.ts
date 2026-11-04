// Escala real de las piezas 3D (docs/ESCALA-REAL.md). Regla única: en el mapa, una pieza mide lo que dice su ficha del
// catálogo (servidor/catalogo3d.json, `metros` = [largo, ancho, alto]) en metros reales, convertidos a unidades de
// MapLibre con MercatorCoordinate.meterInMercatorCoordinateUnits() en su latitud. Nada de «tamaño en pantalla»: un
// portaaviones de 337 m es 21,5 veces un F-35 de 15,7 m en cualquier zoom. Cuando a zoom lejano una pieza no llega a unos
// píxeles, se lee su marcador (icono plano), nunca un modelo agrandado. El modo «destacado» (piezas de ~70 px, NO a escala)
// solo existe si se pide en Opciones (`piezasNoAEscala`) y la interfaz lo marca «no a escala».
//
// Los constructores normalizan cada modelo a largo 1 (o a la dimensión mayor 1): aquí se mide el cuerpo de la pieza ya
// construida y se saca cuántos metros vale una unidad del modelo, y, en los ejes cuya convención es comparable con la de
// la ficha (ver EJES_COMPARABLES), la corrección por eje que deja ancho y alto como los de la ficha.
import * as THREE from 'three';
import {MEDIDAS_SIN_FICHA, piezaPorClave} from './catalogo3d';

import {TOLERANCIA} from './escala-estado';
export {ESCALA_PIEZAS, MARCADOR_PX, TOLERANCIA} from './escala-estado';

/** Tipos de pieza con el morro en +y (x = ancho, y = largo): armas, vehículos y transportes. El resto (monumentos,
 * kit urbano, energía) se compara con las medidas horizontales ordenadas (mayor con mayor). */
const CON_MORRO = new Set(['blindado', 'lanzador', 'defensa', 'misil', 'buque', 'submarino', 'avion', 'helicoptero', 'dron',
  'locomotora', 'vagon', 'coche', 'mercante']);

/** Blindados: su alto publicado llega al techo de la torre, no a las antenas de látigo; se mide el alto de la parte
 * ancha (ver altoAncho). El resto, con su caja entera (el de una locomotora llega a la chimenea; el de un lanzador, al
 * misil erguido, como en su ficha). */
const ALTO_DE_CUERPO = new Set(['blindado']);

/**
 * Ejes que se corrigen contra la ficha además de la medida mayor (que manda la escala). Solo donde la caja del modelo y
 * la ficha miden lo mismo (comprobado en docs/ESCALA-REAL.md §4):
 *  · ancho de aviones y drones de ala fija: la envergadura (punta a punta del ala, como la caja);
 *  · ancho de buques modernos y mercantes: la manga máxima (en un portaaviones, la cubierta de vuelo, como su ficha).
 * El resto se mide y se informa, pero no se toca: la ficha y el modelo no miden lo mismo (el alto publicado de un carro
 * llega unas veces al techo de la torre y otras a los periscopios; el ancho de un camión o un autobús excluye los
 * retrovisores; el alto de un avión es en tierra con el tren fuera y el modelo vuela; los barcos de época llevan remos y
 * vergas; un lanzador se mide con el misil erguido o abatido según la fuente). Corregirlos a ciegas deformaría modelos
 * hechos con planos.
 */
export const ejesComparables = (tipo: string, clave = '', historica = false): {ancho: boolean; alto: boolean} => {
  // Formaciones (enjambre) y alas de geometría variable (la envergadura publicada es con el ala abierta; el modelo la
  // lleva a media flecha): no se corrige el ancho.
  if (historica || ['enjambre-irgc', 'tu-160', 'f-14-irn'].includes(clave)) return {ancho: false, alto: false};
  return {ancho: ['avion', 'dron', 'buque', 'mercante'].includes(tipo) && clave !== 'dron', alto: false};
};

export type Cuerpo = {
  /** Caja del cuerpo sólido (sin partes ocultas, translúcidas ni el detalle lejano). */
  caja: THREE.Box3;
  /** Alto de la parte ancha (≥ 40 % del ancho) sobre la base: el techo del casco o de la torre. */
  altoAncho: number;
};

const visible = (o: THREE.Object3D, raiz: THREE.Object3D) => {
  // Solo dentro de la pieza: la capa la esconde entera cuando dibuja su marcador, y aun así se mide.
  for (let x: THREE.Object3D | null = o; x && x !== raiz.parent; x = x.parent) {
    // El detalle completo («alto») cuenta aunque a este zoom se vea el lejano; el lejano, nunca.
    if ((x !== raiz && !x.visible && x.userData?.lod !== 'alto') || x.userData?.lod === 'bajo') return false;
  }
  return true;
};

/** Mide el cuerpo sólido de una pieza en sus propias unidades (la raíz sin escala ni giro). */
export const medirCuerpo = (g: THREE.Object3D): Cuerpo => {
  const m0 = g.matrixWorld.clone();
  const [p0, r0, s0] = [g.position.clone(), g.quaternion.clone(), g.scale.clone()];
  // Fuera de su padre (en la capa, la raíz escalada a Mercator): se mide en las unidades de la propia pieza.
  const padre = g.parent;
  g.parent = null;
  g.position.set(0, 0, 0);
  g.quaternion.identity();
  g.scale.set(1, 1, 1);
  g.updateMatrixWorld(true);
  const caja = new THREE.Box3();
  // Triángulos del cuerpo en coordenadas de la pieza: [xmin, xmax, zmin, zmax] de cada uno.
  const tri: number[] = [];
  const v = new THREE.Vector3();
  const mi = new THREE.Matrix4();
  const mm = new THREE.Matrix4();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !visible(o, g)) return;
    const mats = ([] as THREE.Material[]).concat((m.material as THREE.Material | THREE.Material[]) ?? []);
    // Estelas, halos, humo, discos de rotor y agua: translúcidos, no son el cuerpo.
    // Sin luz (MeshBasic): toberas encendidas, balizas, resplandores; no son casco.
    if (mats.length && mats.every((x) => (x as THREE.MeshBasicMaterial).isMeshBasicMaterial || (x.transparent && x.opacity < 0.6))) return;
    if (o.userData?.sinCuerpo) return;
    const pos = m.geometry?.attributes?.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const idx = m.geometry.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null;
    const n = inst ? inst.count : 1;
    const paso = Math.max(1, Math.floor((nTri * n) / 300000));
    const xs = new Float64Array(pos.count), zs = new Float64Array(pos.count);
    // Rotores y palas que giran (helicópteros: `rotor`, eje z; aerogeneradores: `gira`, eje y): cuenta el disco que barren,
    // no la posición de las palas en ese instante (la ficha da el diámetro del rotor).
    let rot: THREE.Object3D | null = null;
    for (let x: THREE.Object3D | null = o; x && x !== g; x = x.parent) if ((x.name === 'rotor' && x.userData.rotor) || x.userData.gira) { rot = x; break; }
    if (rot && !inst) {
      const eje = rot.userData.gira ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      const aLocal = new THREE.Matrix4().copy(rot.matrixWorld).invert().multiply(o.matrixWorld);
      const q = new THREE.Quaternion();
      for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 2000))) {
        const l = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(aLocal);
        for (let a = 0; a < 24; a++) caja.expandByPoint(v.copy(l).applyQuaternion(q.setFromAxisAngle(eje, (a * Math.PI) / 12)).applyMatrix4(rot.matrixWorld));
      }
    }
    for (let k = 0; k < n; k++) {
      if (inst) inst.getMatrixAt(k, mi), mm.multiplyMatrices(o.matrixWorld, mi);
      else mm.copy(o.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mm);
        caja.expandByPoint(v);
        xs[i] = v.x;
        zs[i] = v.z;
      }
      for (let t = 0; t < nTri; t += paso) {
        const [a, b, c] = idx ? [idx.getX(3 * t), idx.getX(3 * t + 1), idx.getX(3 * t + 2)] : [3 * t, 3 * t + 1, 3 * t + 2];
        tri.push(Math.min(xs[a], xs[b], xs[c]), Math.max(xs[a], xs[b], xs[c]), Math.min(zs[a], zs[b], zs[c]), Math.max(zs[a], zs[b], zs[c]));
      }
    }
  });
  g.parent = padre;
  g.position.copy(p0);
  g.quaternion.copy(r0);
  g.scale.copy(s0);
  g.matrixWorld.copy(m0);
  g.updateMatrixWorld(true);
  // Alto de la parte ancha: franjas de alto; en cada una, lo que cubren a lo ancho los triángulos que la cruzan (unión de
  // tramos: dos antenas a los lados de la torre no suman el ancho de la torre). La más alta cubierta ≥ 40 % del ancho.
  const N = 96;
  const ancho = caja.max.x - caja.min.x;
  const alto = caja.max.z - caja.min.z;
  let altoAncho = alto;
  if (alto > 0 && ancho > 0) {
    const tramos: [number, number][][] = Array.from({length: N}, () => []);
    const techo = new Float64Array(N).fill(-Infinity);
    for (let i = 0; i < tri.length; i += 4) {
      const b0 = Math.min(N - 1, Math.floor(((tri[i + 2] - caja.min.z) / alto) * N));
      const b1 = Math.min(N - 1, Math.floor(((tri[i + 3] - caja.min.z) / alto) * N));
      for (let b = b0; b <= b1; b++) {
        tramos[b].push([tri[i], tri[i + 1]]);
        techo[b] = Math.max(techo[b], Math.min(tri[i + 3], caja.min.z + ((b + 1) / N) * alto));
      }
    }
    for (let b = N - 1; b >= 0; b--) {
      const t = tramos[b].sort((p, q) => p[0] - q[0]);
      if (!t.length) continue;
      let cubierto = 0, [x0, x1] = t[0];
      for (const [a, c] of t) {
        if (a > x1) {
          cubierto += x1 - x0;
          [x0, x1] = [a, c];
        } else x1 = Math.max(x1, c);
      }
      cubierto += x1 - x0;
      if (cubierto >= 0.4 * ancho) {
        altoAncho = techo[b] - caja.min.z;
        break;
      }
    }
  }
  return {caja, altoAncho};
};

/** Medidas del modelo comparables con la ficha [largo, ancho, alto] (en unidades del modelo) y los ejes x/y que usa. */
export const medidasModelo = (tipo: string, c: Cuerpo) => {
  const s = c.caja.getSize(new THREE.Vector3());
  const alto = ALTO_DE_CUERPO.has(tipo) ? c.altoAncho : s.z;
  if (CON_MORRO.has(tipo)) return {largo: s.y, ancho: s.x, alto, ejeLargo: 'y' as const};
  return s.y >= s.x ? {largo: s.y, ancho: s.x, alto, ejeLargo: 'y' as const} : {largo: s.x, ancho: s.y, alto, ejeLargo: 'x' as const};
};

/** Ficha [largo, ancho, alto] en el orden que se compara (sin morro: horizontales de mayor a menor). */
export const fichaComparable = (tipo: string, metros: readonly number[]) =>
  CON_MORRO.has(tipo) ? [metros[0], metros[1], metros[2]] : [Math.max(metros[0], metros[1]), Math.min(metros[0], metros[1]), metros[2]];

export type Ajuste = {
  /** Metros reales por unidad del modelo (tras la corrección por eje). */
  metrosPorUnidad: number;
  /** Corrección por eje del modelo (x, y, z) para que ancho y alto comparables sean los de la ficha. */
  eje: [number, number, number];
  /** Medidas del modelo en metros antes de corregir: [largo, ancho, alto]. */
  antes: [number, number, number];
};

const ajustes = new Map<string, Ajuste | null>();

/**
 * Corrección de una pieza recién construida contra su ficha (se llama una vez por plantilla, src/modelos3d.ts). Null si
 * la pieza no tiene ficha con medidas. El largo manda la escala; ancho y alto comparables se corrigen si se apartan > 2 %.
 */
export const ajustarAFicha = (clave: string, g: THREE.Object3D): Ajuste | null => {
  if (ajustes.has(clave)) return ajustes.get(clave)!;
  const pz = piezaPorClave(clave);
  if (!pz?.metros) {
    ajustes.set(clave, null);
    return null;
  }
  const md = medidasModelo(pz.tipo, medirCuerpo(g));
  const [L, A, H] = fichaComparable(pz.tipo, pz.metros);
  // Una medida manda la escala (abajo); las otras se corrigen por eje si son comparables y se apartan > TOLERANCIA.
  const F = [L, A, H];
  const M = [md.largo, md.ancho, md.alto];
  // Piezas sin ficha propia (MEDIDAS_SIN_FICHA, medidas sacadas del modelo o estimadas): solo la medida mayor manda.
  const ej = MEDIDAS_SIN_FICHA[clave] ? {ancho: false, alto: false} : ejesComparables(pz.tipo, clave, Boolean(pz.epoca) && !pz.fuente);
  const comparable = [false, ej.ancho, ej.alto];
  // Con morro (armas, vehículos, buques, aviones), el largo: es la medida que todas las fuentes dan igual (la envergadura
  // de un Tu-160 o el misil erguido de un TEL, no). Sin morro, la mayor: el alto de una torre o de un cohete.
  const p = CON_MORRO.has(pz.tipo) ? 0 : F.indexOf(Math.max(...F));
  if (!(M[p] > 0)) {
    ajustes.set(clave, null);
    return null;
  }
  const k = F[p] / M[p];
  const f = F.map((x, i) => (i !== p && comparable[i] && M[i] > 0 && x > 0 && Math.abs((M[i] * k) / x - 1) > TOLERANCIA ? x / (M[i] * k) : 1));
  const eje: [number, number, number] = md.ejeLargo === 'y' ? [f[1], f[0], f[2]] : [f[0], f[1], f[2]];
  const a: Ajuste = {metrosPorUnidad: k, eje, antes: [M[0] * k, M[1] * k, M[2] * k]};
  ajustes.set(clave, a);
  return a;
};

/** Ajuste ya calculado de una clave (o null si no tiene ficha o aún no se construyó). */
export const ajusteDe = (clave: string) => ajustes.get(clave) ?? null;

const mpuPieza = new Map<string, number | null>();
/**
 * Metros por unidad medidos en la pieza tal como la pone la capa (la copia de la plantilla, con su detalle y lo que la
 * fusión por material deja visible): la medida que manda de la ficha ÷ la del modelo. Una vez por clave.
 */
export const metrosPorUnidadPieza = (clave: string, g: THREE.Object3D): number | null => {
  if (mpuPieza.has(clave)) return mpuPieza.get(clave)!;
  const pz = piezaPorClave(clave);
  let k: number | null = null;
  if (pz?.metros) {
    const md = medidasModelo(pz.tipo, medirCuerpo(g));
    const F = fichaComparable(pz.tipo, pz.metros);
    const p = CON_MORRO.has(pz.tipo) ? 0 : F.indexOf(Math.max(...F));
    const M = [md.largo, md.ancho, md.alto];
    if (M[p] > 0) k = F[p] / M[p];
  }
  mpuPieza.set(clave, k);
  return k;
};
