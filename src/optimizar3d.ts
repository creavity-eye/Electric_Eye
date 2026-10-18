// Optimización de las piezas 3D para el mapa (la aplica src/modelos3d.ts a cada plantilla, una vez por pieza y país):
//   · Fusión por material: todas las mallas rígidas de la pieza que comparten material, sombras, orden de dibujo y
//     atributos se funden en una sola (una pieza de 600 mallas queda en 10–30 llamadas de dibujo). Lo que se mueve o se
//     trata aparte se conserva tal cual con su cadena de transformaciones: los pivotes animados (userData.rotor, gira,
//     llama, baliza, vapor, lado), las mallas instanciadas, las líneas y lo oculto. Dentro de cada
//     pivote se funde también lo suyo (el rotor gira entero, en una llamada).
//   · Nivel de detalle lejano (LOD): de cada malla fundida sale además una versión sin las piezas pequeñas (tornillería,
//     remaches, asideros, faros, antenas cortas: componentes conexas de menos de UMBRAL_PEQUENO del tamaño de la pieza) y
//     con los cilindros y curvas simplificados por agrupación de vértices (rejilla de REJILLA_LOD del tamaño de la pieza,
//     sin mezclar caras de orientación distinta). Es lo que dibuja el mapa cuando la pieza mide pocos píxeles; las dos
//     versiones comparten material y la lejana no proyecta la silueta de la sombra (userData.sinSombra).
// Las copias de una pieza (clonar en src/modelos3d.ts) comparten estas geometrías: ningún búfer se duplica.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Optimización activa (por defecto). Con ?r3d=0 en la dirección de la página, el 3D se construye como antes (sin
 * plantillas fundidas ni detalle lejano, y la ciudad con todo el detalle en cada tesela): sirve para medir el antes y
 * el después en el mismo ordenador (scripts/rendimiento-3d/medir.mjs --ab).
 */
export const OPTIMIZAR_3D = typeof location === 'undefined' || new URLSearchParams(location.search).get('r3d') !== '0';

/** Componentes conexas más pequeñas que esto (fracción del lado mayor de la pieza) no van en el detalle lejano. */
export const UMBRAL_PEQUENO = 0.015;
/** Lado de la rejilla de agrupación de vértices del detalle lejano (fracción del lado mayor de la pieza). */
export const REJILLA_LOD = 0.014;
/** Lo pequeño solo se quita si es menos de esta fracción de la superficie de su material (ver simplificar). */
const MAXIMO_PEQUENO = 0.2;
/** Superficie que la agrupación de vértices puede perder (sin contar lo pequeño quitado) antes de renunciar a ella. */
const PERDIDA_MAXIMA = 0.08;
/** Si el detalle lejano no ahorra al menos esta fracción de triángulos, la pieza se queda con uno solo. */
const AHORRO_MINIMO = 0.15;
/** Por debajo de estos triángulos no merece la pena un detalle lejano. */
const MIN_TRIANGULOS_LOD = 1500;

/**
 * Marcas de userData de lo que se anima (src/armas-aereo-defensa.ts animarRotores, src/modelos-civiles-energia.ts
 * animarEnergia, src/modelos-nuevos.ts; los ejes de src/ruedas3d.ts): esos nodos se conservan. Las demás marcas de las mallas son de construcción
 * (pintado, calco…) y no cuentan, salvo sinSombra y propio, que lee la capa (src/estelas.ts): se funden por separado.
 */
const DINAMICOS = ['rotor', 'gira', 'llama', 'baliza', 'vapor', 'lado', 'rueda'];
const dinamico = (o: THREE.Object3D) => o.name === 'rotor' || DINAMICOS.some((k) => o.userData[k] !== undefined);

/** Una malla (o un grupo de una malla con varios materiales: rango de su índice) y su matriz en el marco. */
type Trozo = {geo: THREE.BufferGeometry; mallaRaiz: THREE.Matrix4; rango?: [number, number]};

const esFusionable = (o: THREE.Object3D) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return false;
  if (!m.visible || !m.material) return false;
  const g = m.geometry;
  // Varios materiales: se funde cada grupo con los de su material.
  if (Array.isArray(m.material) && (!g?.groups?.length || g.groups.some((x) => !(m.material as THREE.Material[])[x.materialIndex ?? 0]))) return false;
  if (!g?.attributes?.position || Object.keys(g.morphAttributes).length) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  return !dinamico(m);
};

/** Nodo que se conserva con su transformación (y cuyo contenido se funde por separado). */
const esPivote = (o: THREE.Object3D) =>
  !o.visible || dinamico(o) || (o.type !== 'Group' && o.type !== 'Object3D' && !esFusionable(o));

/** Firma de los atributos (los que se pueden fundir juntos deben tener los mismos). */
const firma = (g: THREE.BufferGeometry) =>
  Object.keys(g.attributes).sort().map((k) => `${k}:${(g.attributes[k] as THREE.BufferAttribute).itemSize}`).join(',');

/**
 * Copia de la geometría con atributos en Float32 (sin normalizar), índice y la matriz aplicada (posiciones, normales y
 * tangentes); si la matriz invierte, el giro de los triángulos se corrige.
 */
const normalizada = (g0: THREE.BufferGeometry, m: THREE.Matrix4, rango?: [number, number]) => {
  const g = rango ? subconjunto(g0, rango) : g0;
  const s = new THREE.BufferGeometry();
  const e = m.elements;
  const nm = new THREE.Matrix3().getNormalMatrix(m).elements;
  for (const [k, a0] of Object.entries(g.attributes)) {
    const a = a0 as THREE.BufferAttribute;
    const n = a.count, t = a.itemSize;
    let arr: Float32Array;
    // Copia directa si ya es Float32 sin normalizar ni intercalar (lo normal); si no, componente a componente.
    if (a.array instanceof Float32Array && !a.normalized && !(a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute &&
      a.array.length === n * t) arr = a.array.slice();
    else {
      arr = new Float32Array(n * t);
      for (let i = 0; i < n; i++) for (let q = 0; q < t; q++) arr[i * t + q] = a.getComponent(i, q);
    }
    if (k === 'position' && t === 3) {
      for (let i = 0; i < n * 3; i += 3) {
        const x = arr[i], y = arr[i + 1], z = arr[i + 2];
        const w = e[3] * x + e[7] * y + e[11] * z + e[15] || 1;
        arr[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w;
        arr[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
        arr[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) / w;
      }
    } else if ((k === 'normal' || k === 'tangent') && t >= 3) {
      for (let i = 0; i < n * t; i += t) {
        const x = arr[i], y = arr[i + 1], z = arr[i + 2];
        const X = nm[0] * x + nm[3] * y + nm[6] * z, Y = nm[1] * x + nm[4] * y + nm[7] * z, Z = nm[2] * x + nm[5] * y + nm[8] * z;
        const l = Math.hypot(X, Y, Z) || 1;
        arr[i] = X / l; arr[i + 1] = Y / l; arr[i + 2] = Z / l;
      }
    }
    s.setAttribute(k, new THREE.BufferAttribute(arr, t));
  }
  const n = g.attributes.position.count;
  const idx = g.index ? Uint32Array.from(g.index.array as ArrayLike<number>) : Uint32Array.from({length: n}, (_, i) => i);
  if (m.determinant() < 0) for (let i = 0; i + 2 < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  s.setIndex(new THREE.BufferAttribute(idx, 1));
  return s;
};

/** Los triángulos de un rango del índice (un grupo de material), con solo los vértices que usan. */
const subconjunto = (g: THREE.BufferGeometry, [inicio, cuenta]: [number, number]) => {
  const n = g.attributes.position.count;
  const total = g.index ? g.index.count : n;
  const fin = Math.min(total, inicio + cuenta);
  const viejo = (i: number) => (g.index ? g.index.getX(i) : i);
  const nuevo = new Map<number, number>();
  const idx: number[] = [];
  for (let i = inicio; i < fin; i++) {
    const v = viejo(i);
    let j = nuevo.get(v);
    if (j === undefined) nuevo.set(v, j = nuevo.size);
    idx.push(j);
  }
  const s = new THREE.BufferGeometry();
  for (const [k, a0] of Object.entries(g.attributes)) {
    const a = a0 as THREE.BufferAttribute;
    const arr = new Float32Array(nuevo.size * a.itemSize);
    for (const [v, j] of nuevo) for (let q = 0; q < a.itemSize; q++) arr[j * a.itemSize + q] = a.getComponent(v, q);
    s.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
  }
  s.setIndex(idx);
  return s;
};

/** Índice de 16 bits si cabe (la mitad de memoria). */
const compactar = (g: THREE.BufferGeometry) => {
  const idx = g.index;
  if (idx && g.attributes.position.count <= 65535 && !(idx.array instanceof Uint16Array)) {
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx.array as ArrayLike<number>), 1));
  }
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
};

// ── Detalle lejano ──────────────────────────────────────────────────────────────────

/**
 * Quita las componentes conexas pequeñas (vértices soldados por posición: también une las caras sueltas de las piezas
 * ya fundidas sin índice) y agrupa los vértices en una rejilla de lado `celda` (los de la misma celda y orientación
 * parecida se funden; los triángulos que se quedan sin área desaparecen). Devuelve null si no ahorra nada.
 */
const simplificar = (g: THREE.BufferGeometry, minimo: number, celda: number) => {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute | undefined;
  const idx = g.index!.array as ArrayLike<number>;
  const nv = pos.count;
  // Soldar por posición (para las componentes).
  const q = Math.max(minimo * 0.01, 1e-7);
  const soldado = new Int32Array(nv);
  const mapa = new Map<number, number>();
  const S = 8192;
  const sol = (v: number) => Math.min(S - 1, Math.max(-S, Math.round(v / q))) + S;
  for (let i = 0; i < nv; i++) {
    const k = (sol(pos.getX(i)) * 2 * S + sol(pos.getY(i))) * 2 * S + sol(pos.getZ(i));
    let r = mapa.get(k);
    if (r === undefined) mapa.set(k, r = i);
    soldado[i] = r;
  }
  const padre = Int32Array.from({length: nv}, (_, i) => i);
  const raizDe = (i: number): number => {
    while (padre[i] !== i) i = padre[i] = padre[padre[i]];
    return i;
  };
  const unir = (a: number, b: number) => {
    const ra = raizDe(a), rb = raizDe(b);
    if (ra !== rb) padre[ra] = rb;
  };
  for (let t = 0; t + 2 < idx.length; t += 3) {
    unir(soldado[idx[t]], soldado[idx[t + 1]]);
    unir(soldado[idx[t]], soldado[idx[t + 2]]);
  }
  const cajas = new Map<number, number[]>();
  for (let i = 0; i < nv; i++) {
    const r = raizDe(soldado[i]);
    let c = cajas.get(r);
    if (!c) cajas.set(r, c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (x < c[0]) c[0] = x; if (y < c[1]) c[1] = y; if (z < c[2]) c[2] = z;
    if (x > c[3]) c[3] = x; if (y > c[4]) c[4] = y; if (z > c[5]) c[5] = z;
  }
  const pequena = new Set<number>();
  for (const [r, c] of cajas) if (Math.max(c[3] - c[0], c[4] - c[1], c[5] - c[2]) < minimo) pequena.add(r);
  // Si lo pequeño es buena parte de la superficie de este material (las traviesas de una vía, los coches de un
  // aparcamiento, los eslabones de una oruga), juntas forman un dibujo que sí se ve: se quedan.
  const area = (p: THREE.BufferAttribute, ix: ArrayLike<number>, filtro?: (t: number) => boolean) => {
    let A = 0;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let t = 0; t + 2 < ix.length; t += 3) {
      if (filtro && !filtro(t)) continue;
      va.fromBufferAttribute(p, ix[t]);
      vb.fromBufferAttribute(p, ix[t + 1]).sub(va);
      vc.fromBufferAttribute(p, ix[t + 2]).sub(va);
      A += vb.cross(vc).length();
    }
    return A;
  };
  const areaTotal = area(pos, idx);
  if (pequena.size && area(pos, idx, (t) => pequena.has(raizDe(soldado[idx[t]]))) > areaTotal * MAXIMO_PEQUENO) pequena.clear();
  // Agrupación de vértices: un representante por celda y orientación (la normal en 26 direcciones y su eje dominante,
  // que es el que decide la proyección de las texturas triplanares), con la media de los atributos de su celda: el error
  // de posición queda en media celda y los colores y coordenadas de textura siguen siendo continuos.
  const rep = new Int32Array(nv);
  const celdas = new Map<number, number>();
  const dir = (i: number) => {
    if (!nor) return 0;
    const [x, y, z] = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const f = (v: number) => (v > 0.38 ? 2 : v < -0.38 ? 0 : 1);
    const eje = Math.abs(x) >= Math.abs(y) && Math.abs(x) >= Math.abs(z) ? 0 : Math.abs(y) >= Math.abs(z) ? 1 : 2;
    return f(x) * 9 + f(y) * 3 + f(z) + 27 * eje;
  };
  const C = 1024;
  const cel = (v: number) => Math.min(C - 1, Math.max(-C, Math.floor(v / celda))) + C;
  for (let i = 0; i < nv; i++) {
    const k = ((cel(pos.getX(i)) * 2 * C + cel(pos.getY(i))) * 2 * C + cel(pos.getZ(i))) * 81 + dir(i);
    let r = celdas.get(k);
    if (r === undefined) celdas.set(k, r = i);
    rep[i] = r;
  }
  const salida: number[] = [];
  for (let t = 0; t + 2 < idx.length; t += 3) {
    if (pequena.has(raizDe(soldado[idx[t]]))) continue;
    const a = rep[idx[t]], b = rep[idx[t + 1]], c = rep[idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    salida.push(a, b, c);
  }
  if (salida.length >= idx.length * (1 - AHORRO_MINIMO)) return null;
  // Vértices usados, renumerados, con la media de cada atributo de su celda (la normal, además, normalizada).
  const nuevo = new Int32Array(nv).fill(-1);
  let n = 0;
  for (const i of salida) if (nuevo[i] < 0) nuevo[i] = n++;
  const cuantos = new Float32Array(n);
  for (let i = 0; i < nv; i++) if (nuevo[rep[i]] >= 0) cuantos[nuevo[rep[i]]]++;
  const s = new THREE.BufferGeometry();
  for (const [k, a0] of Object.entries(g.attributes)) {
    const a = a0 as THREE.BufferAttribute;
    const t = a.itemSize;
    const arr = new Float32Array(n * t);
    for (let i = 0; i < nv; i++) {
      const j = nuevo[rep[i]];
      if (j < 0) continue;
      for (let q = 0; q < t; q++) arr[j * t + q] += a.getComponent(i, q) / cuantos[j];
    }
    if (k === 'normal' && t === 3) {
      for (let j = 0; j < n; j++) {
        const l = Math.hypot(arr[j * 3], arr[j * 3 + 1], arr[j * 3 + 2]) || 1;
        arr[j * 3] /= l; arr[j * 3 + 1] /= l; arr[j * 3 + 2] /= l;
      }
    }
    s.setAttribute(k, new THREE.BufferAttribute(arr, t));
  }
  s.setIndex(new THREE.BufferAttribute(Uint32Array.from(salida, (i) => nuevo[i]), 1));
  // Si la agrupación se ha comido superficie que se ve (rasgos finos y densos: traviesas, rejillas, coches aparcados),
  // el color medio de la pieza cambiaría: este material se queda con su geometría completa.
  // Y si la ha ganado, es que ha tendido caras entre piezas vecinas (coches aparcados en fila): tampoco.
  const esperada = areaTotal - area(pos, idx, (t) => pequena.has(raizDe(soldado[idx[t]])));
  const obtenida = area(s.attributes.position as THREE.BufferAttribute, s.index!.array);
  if (Math.abs(obtenida - esperada) > esperada * PERDIDA_MAXIMA) return null;
  return compactar(s);
};

// ── Fusión ──────────────────────────────────────────────────────────────────────────

type Opciones = {
  /** Fracciones del lado de la pieza: lo pequeño que se quita y la celda de la agrupación (UMBRAL_PEQUENO, REJILLA_LOD). */
  umbral: number;
  rejilla: number;
  /** Lado mayor de la pieza (en el marco de la raíz) para medir lo «pequeño»; 0 = sin detalle lejano. */
  lado: number;
  /** Matriz del marco de la raíz (inversa), para medir en sus unidades. */
  invRaiz: THREE.Matrix4;
  /** Partes a las que apunta el userData de la raíz (la nave y el propulsor de la pila, los palillos): se conservan. */
  citadas: Set<THREE.Object3D>;
};

/** Objetos 3D a los que apunta un userData (directamente o en una lista). */
export const partesCitadas = (u: Record<string, unknown>) => {
  const s = new Set<THREE.Object3D>();
  for (const v of Object.values(u)) {
    for (const x of Array.isArray(v) ? v : [v]) if ((x as THREE.Object3D)?.isObject3D) s.add(x as THREE.Object3D);
  }
  return s;
};

/** Funde el contenido rígido de un marco (la raíz o un pivote) y sigue por los pivotes que cuelgan de él. */
const fundirMarco = (marco: THREE.Object3D, op: Opciones, cuenta: {antes: number; despues: number; lejos: number}) => {
  marco.updateWorldMatrix(true, true);
  const inv = marco.matrixWorld.clone().invert();
  // Escala del marco respecto de la raíz (para pasar los umbrales a sus unidades).
  const escalaMarco = new THREE.Vector3().setFromMatrixScale(new THREE.Matrix4().multiplyMatrices(op.invRaiz, marco.matrixWorld));
  const kMarco = Math.max(1e-9, (Math.abs(escalaMarco.x) + Math.abs(escalaMarco.y) + Math.abs(escalaMarco.z)) / 3);
  const grupos = new Map<string, {malla: THREE.Mesh; mat: THREE.Material; trozos: Trozo[]}>();
  const pivotes: THREE.Object3D[] = [];
  const quitar: THREE.Object3D[] = [];
  const recorrer = (o: THREE.Object3D) => {
    for (const c of [...o.children]) {
      if (esPivote(c) || op.citadas.has(c)) {
        pivotes.push(c);
        continue;
      }
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        const mallaRaiz = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const partes: [THREE.Material, [number, number] | undefined][] = Array.isArray(m.material)
          ? m.geometry.groups.map((x) => [(m.material as THREE.Material[])[x.materialIndex ?? 0], [x.start, x.count]])
          : [[m.material, undefined]];
        for (const [mat, rango] of partes) {
          const k = [mat.uuid, m.castShadow, m.receiveShadow, m.renderOrder, m.frustumCulled, m.layers.mask,
            Boolean(m.userData.sinSombra), Boolean(m.userData.propio), firma(m.geometry)].join('|');
          let gr = grupos.get(k);
          if (!gr) grupos.set(k, gr = {malla: m, mat, trozos: []});
          gr.trozos.push({geo: m.geometry, mallaRaiz, rango});
        }
        cuenta.antes++;
      }
      quitar.push(c);
      recorrer(c);
    }
  };
  recorrer(marco);
  // Los pivotes siguen colgando de su padre de siempre: si ese padre se va a fundir, un soporte fijo con su
  // transformación acumulada (sin descomponerla: así valen escalas no uniformes) ocupa su lugar.
  const soportes = new Map<THREE.Object3D, THREE.Object3D>();
  for (const p of pivotes) {
    const padre = p.parent!;
    if (padre !== marco) {
      let s = soportes.get(padre);
      if (!s) {
        s = new THREE.Group();
        s.matrixAutoUpdate = false;
        s.matrix.multiplyMatrices(inv, padre.matrixWorld);
        soportes.set(padre, s);
      }
      padre.remove(p);
      s.add(p);
    }
  }
  for (const c of quitar) c.parent?.remove(c);
  for (const s of soportes.values()) marco.add(s);
  // Una malla por grupo, con su detalle lejano si ahorra.
  for (const {malla, mat, trozos} of grupos.values()) {
    // Siempre una copia propia: las geometrías de origen pueden estar compartidas entre piezas (memo de cada módulo).
    const norm = trozos.map((t) => normalizada(t.geo, t.mallaRaiz, t.rango));
    const geo = compactar(norm.length === 1 ? norm[0] : mergeGeometries(norm)!);
    const nueva = (g: THREE.BufferGeometry) => {
      const n = new THREE.Mesh(g, mat);
      n.castShadow = malla.castShadow;
      n.receiveShadow = malla.receiveShadow;
      n.renderOrder = malla.renderOrder;
      n.frustumCulled = malla.frustumCulled;
      n.layers.mask = malla.layers.mask;
      n.name = malla.name;
      if (malla.userData.sinSombra) n.userData.sinSombra = true;
      if (malla.userData.propio) n.userData.propio = true;
      marco.add(n);
      return n;
    };
    const alta = nueva(geo);
    cuenta.despues++;
    const tri = (geo.index?.count ?? 0) / 3;
    if (op.lado > 0) {
      const lejos = simplificar(geo, (op.lado * op.umbral) / kMarco, (op.lado * op.rejilla) / kMarco);
      if (lejos) {
        alta.userData.lod = 'alto';
        const b = nueva(lejos);
        b.userData.lod = 'bajo';
        b.userData.sinSombra = true;
        b.visible = false;
        cuenta.lejos += (lejos.index!.count) / 3;
      } else cuenta.lejos += tri;
    } else cuenta.lejos += tri;
  }
  for (const p of pivotes) {
    if ((p as THREE.InstancedMesh).isInstancedMesh) lodInstanciada(p as THREE.InstancedMesh, op, cuenta);
    fundirMarco(p, op, cuenta);
  }
};

/**
 * Detalle lejano de una malla instanciada (ruedas, eslabones, tornillos repetidos): si cada copia es pequeña, no va en
 * el lejano; si no, se simplifica su geometría y una instanciada gemela (mismas matrices y colores) la dibuja de lejos.
 */
const lodInstanciada = (im: THREE.InstancedMesh, op: Opciones, cuenta: {lejos: number}) => {
  const tri = ((im.geometry.index?.count ?? im.geometry.attributes.position.count) / 3) * im.count;
  if (!op.lado || !im.visible || dinamico(im) || Array.isArray(im.material) || !im.parent || im.count < 1 ||
    Object.keys(im.geometry.morphAttributes).length) {
    cuenta.lejos += tri;
    return;
  }
  // Escala media de una copia en el marco de la raíz.
  im.updateWorldMatrix(true, false);
  const base = new THREE.Matrix4().multiplyMatrices(op.invRaiz, im.matrixWorld);
  const mi = new THREE.Matrix4(), e = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, mi);
    e.setFromMatrixScale(mi.premultiply(base));
    k += (Math.abs(e.x) + Math.abs(e.y) + Math.abs(e.z)) / 3;
  }
  k = Math.max(1e-9, k / im.count);
  const geo = normalizada(im.geometry, new THREE.Matrix4());
  geo.computeBoundingBox();
  const t = geo.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(k);
  if (Math.max(t.x, t.y, t.z) < op.lado * op.umbral) {
    // Copias pequeñas: fuera del lejano, salvo que entre todas cubran algo que se vea (las ventanillas de cien coches).
    let A = 0;
    const p = geo.attributes.position as THREE.BufferAttribute, ix = geo.index!.array;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let i = 0; i + 2 < ix.length; i += 3) {
      va.fromBufferAttribute(p, ix[i]);
      vb.fromBufferAttribute(p, ix[i + 1]).sub(va);
      vc.fromBufferAttribute(p, ix[i + 2]).sub(va);
      A += vb.cross(vc).length() / 2;
    }
    if (A * k * k * im.count < op.lado * op.lado * 0.001) {
      im.userData.lod = 'alto';
      return;
    }
  }
  const lejos = simplificar(geo, (op.lado * op.umbral) / k, (op.lado * op.rejilla) / k);
  if (!lejos) {
    cuenta.lejos += tri;
    return;
  }
  const b = new THREE.InstancedMesh(lejos, im.material, im.count);
  b.instanceMatrix = im.instanceMatrix;
  if (im.instanceColor) b.instanceColor = im.instanceColor;
  b.count = im.count;
  b.matrixAutoUpdate = im.matrixAutoUpdate;
  b.position.copy(im.position);
  b.quaternion.copy(im.quaternion);
  b.scale.copy(im.scale);
  b.matrix.copy(im.matrix);
  b.castShadow = im.castShadow;
  b.receiveShadow = im.receiveShadow;
  b.renderOrder = im.renderOrder;
  b.frustumCulled = im.frustumCulled;
  b.layers.mask = im.layers.mask;
  b.userData = {lod: 'bajo', sinSombra: true};
  b.visible = false;
  im.userData.lod = 'alto';
  im.parent.add(b);
  cuenta.lejos += ((lejos.index!.count) / 3) * im.count;
};

/**
 * Funde por material las mallas de una pieza (en su sitio: la raíz y sus userData se conservan) y, si tiene triángulos
 * de sobra, le añade el detalle lejano. Devuelve las cuentas (mallas antes y después, triángulos del detalle lejano).
 */
export const optimizarPieza = (raiz: THREE.Object3D, {lod = true, umbral = UMBRAL_PEQUENO, rejilla = REJILLA_LOD} = {}) => {
  const t0 = performance.now();
  raiz.updateMatrixWorld(true);
  let triangulos = 0;
  raiz.traverse((o) => {
    const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null;
    if (g?.attributes?.position) triangulos += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  const invRaiz = raiz.matrixWorld.clone().invert();
  // Lado mayor de la pieza en el marco de la raíz.
  const caja = new THREE.Box3();
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    m.geometry.computeBoundingBox();
    caja.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(invRaiz, m.matrixWorld)));
  });
  const t = caja.getSize(new THREE.Vector3());
  const lado = lod && triangulos >= MIN_TRIANGULOS_LOD && !caja.isEmpty() ? Math.max(t.x, t.y, t.z) : 0;
  const cuenta = {antes: 0, despues: 0, lejos: 0, triangulos: Math.round(triangulos)};
  fundirMarco(raiz, {lado, invRaiz, umbral, rejilla, citadas: partesCitadas(raiz.userData)}, cuenta);
  cuenta.lejos = Math.round(cuenta.lejos);
  raiz.userData.msOptimizar = Math.round(performance.now() - t0);
  raiz.userData.optimizada = true;
  if (lado > 0) raiz.userData.conLod = true;
  return cuenta;
};

/** Mallas de cada nivel de detalle de una pieza optimizada (vacío si no tiene detalle lejano). */
export const mallasLod = (o: THREE.Object3D) => {
  const alto: THREE.Object3D[] = [], bajo: THREE.Object3D[] = [];
  o.traverse((x) => {
    if (x.userData.lod === 'alto') alto.push(x);
    else if (x.userData.lod === 'bajo') bajo.push(x);
  });
  return {alto, bajo};
};

/** Pone una pieza optimizada en su detalle lejano (bajo) o completo. */
export const fijarDetalle = (o: THREE.Object3D, bajo: boolean) => {
  const {alto, bajo: b} = mallasLod(o);
  for (const x of alto) x.visible = !bajo;
  for (const x of b) x.visible = bajo;
};
