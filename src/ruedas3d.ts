// Ruedas que giran y orugas que corren de verdad en las unidades 3D de tierra (carros, blindados, camiones lanzadores).
// Las piezas del catálogo se construyen con muchas funciones distintas (ruedaReal, rueda, tren de rodaje…): en vez de tocar
// cada una, aquí se reconocen en la pieza ya construida, antes de fundirla por material (src/optimizar3d.ts):
//   · Rueda: malla de revolución alrededor de su eje x local (caja centrada en el eje, alto = fondo) cuyo eje cae sobre el
//     eje x de la pieza, en su tercio bajo. Las partes de un mismo eje (neumáticos de los dos lados, llantas, bujes) se
//     cuelgan de un pivote en (0, y, z) con userData.rueda = radio: el optimizador lo conserva y funde lo suyo (una llamada
//     por material y eje), y aquí se gira alrededor de x.
//   · Ruedas instanciadas (ruedas de rodaje de las orugas): cada copia gira sobre su propio eje.
//   · Oruga: malla instanciada de muchas copias en un plano x = cte que forman un lazo cerrado con paso casi constante (las
//     tejas). Al avanzar, cada teja se desliza hacia la posición de la anterior (la de abajo, quieta respecto al suelo,
//     corre hacia atrás respecto al casco): como todas son iguales, el lazo se mueve sin saltos.
// El giro es función del recorrido (largos de pieza rodados), que da el tiempo del proyecto: el vídeo sale igual que la vista
// previa. Sin rodar, todo queda en su pose de construcción.
import * as THREE from 'three';

type Info = {ruedas: number; ejes: number; orugas: number};

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _x = new THREE.Vector3();

/** ¿Geometría de revolución alrededor de su eje x local? Devuelve su radio (o 0). */
const radioRevolucion = (geo: THREE.BufferGeometry) => {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const sy = b.max.y - b.min.y, sz = b.max.z - b.min.z, sx = b.max.x - b.min.x;
  if (sy <= 0 || sz <= 0) return 0;
  const cy = (b.max.y + b.min.y) / 2, cz = (b.max.z + b.min.z) / 2;
  if (Math.abs(sy - sz) > 0.06 * Math.max(sy, sz)) return 0;
  if (Math.abs(cy) > 0.05 * sy || Math.abs(cz) > 0.05 * sz) return 0;
  // Una rueda es más ancha que gruesa… o poco más: un tambor muy largo (depósito, tubo, rodillo de una cinta) no.
  if (sx > 1.6 * sy) return 0;
  return sy / 2;
};

/** Escala media de una matriz en sus ejes y, z (el radio de la rueda en el marco de la pieza). */
const escalaYZ = (m: THREE.Matrix4) => {
  const e = m.elements;
  return (Math.hypot(e[4], e[5], e[6]) + Math.hypot(e[8], e[9], e[10])) / 2;
};

/** ¿El eje x local de la matriz va a lo largo del eje x de la pieza? */
const ejeAlongX = (m: THREE.Matrix4) => {
  _x.set(m.elements[0], m.elements[1], m.elements[2]);
  const l = _x.length();
  return l > 0 && Math.abs(_x.x) / l > 0.97;
};

/** ¿Instancias en lazo cerrado sobre un plano x = cte, con paso casi constante? (tejas de una oruga) */
const esLazo = (im: THREE.InstancedMesh) => {
  const p: THREE.Vector3[] = [];
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, _m);
    p.push(new THREE.Vector3().setFromMatrixPosition(_m));
  }
  return lazo(p);
};

/** ¿Puntos (en orden) en lazo cerrado sobre un plano x = cte, con paso casi constante? */
const lazo = (p: THREE.Vector3[]) => {
  const n = p.length;
  if (n < 16) return false;
  const d: number[] = [];
  for (let i = 0; i < n; i++) d.push(p[i].distanceTo(p[(i + 1) % n]));
  const orden = [...d].sort((a, b) => a - b);
  const med = orden[Math.floor(n / 2)];
  if (!(med > 0)) return false;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
  }
  let z0 = Infinity, z1 = -Infinity;
  for (const q of p) {
    z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z);
  }
  // Plano x = cte, largo, con ramal de arriba y de abajo, y cerrado (la última teja junto a la primera).
  if (x1 - x0 > med * 0.5 || y1 - y0 < med * 6 || z1 - z0 < med * 2 || d[n - 1] > med * 2.5) return false;
  return d.filter((x) => Math.abs(x - med) < med * 0.3).length >= n * 0.9;
};

/**
 * Reconoce ruedas y orugas en una pieza de tierra recién construida (antes de optimizarla) y las prepara para girar:
 * pivotes por eje (userData.rueda) y marcas en las mallas instanciadas (userData.ruedaInst, userData.oruga).
 */
/**
 * Tejas de oruga sueltas (una malla por teja, misma geometría y material, en orden a lo largo del recorrido): se pasan a una
 * malla instanciada marcada como oruga, con las copias en el orden de construcción. Una por lado (por x).
 */
const convertirOrugas = (raiz: THREE.Object3D) => {
  raiz.updateMatrixWorld(true);
  const inv = raiz.matrixWorld.clone().invert();
  const grupos = new Map<string, THREE.Mesh[]>();
  raiz.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh || (me as THREE.InstancedMesh).isInstancedMesh || !me.visible || Array.isArray(me.material)) return;
    if (dentroDeRodaje(me, raiz)) return;
    const k = `${me.geometry.uuid}|${(me.material as THREE.Material).uuid}`;
    let l = grupos.get(k);
    if (!l) grupos.set(k, l = []);
    l.push(me);
  });
  let n = 0;
  for (const l of grupos.values()) {
    if (l.length < 32) continue;
    // Por lados: misma x (a una décima del largo medio entre tejas).
    const rel = l.map((m) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const pos = rel.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
    const lados: number[][] = [];
    pos.forEach((q, i) => {
      const lado = lados.find((x) => Math.abs(pos[x[0]].x - q.x) < 0.05 * Math.max(1e-6, Math.abs(q.x) + 0.1));
      if (lado) lado.push(i);
      else lados.push([i]);
    });
    for (const lado of lados) {
      if (!lazo(lado.map((i) => pos[i]))) continue;
      const m0 = l[lado[0]];
      const im = new THREE.InstancedMesh(m0.geometry, m0.material, lado.length);
      lado.forEach((i, k) => im.setMatrixAt(k, rel[i]));
      im.castShadow = m0.castShadow;
      im.receiveShadow = m0.receiveShadow;
      im.userData.oruga = 1;
      if (m0.userData.conjunto) im.userData.conjunto = m0.userData.conjunto;
      for (const i of lado) l[i].removeFromParent();
      raiz.add(im);
      n++;
    }
  }
  return n;
};

/** ¿Está la malla dentro de un eje que gira o es (o cuelga de) una oruga? */
const dentroDeRodaje = (o: THREE.Object3D, raiz: THREE.Object3D) => {
  for (let q: THREE.Object3D | null = o; q && q !== raiz; q = q.parent) {
    if (typeof q.userData.rueda === 'number' || q.userData.oruga || q.userData.ruedaInst) return true;
  }
  return false;
};

/** Reconoce orugas de tejas sueltas, ruedas y orugas instanciadas (ver arriba) y las prepara para girar. */
export const prepararRodaje = (raiz: THREE.Object3D): Info => {
  convertirOrugas(raiz);
  return marcarRuedas(raiz);
};

/**
 * Para los módulos que funden toda la pieza en unas pocas mallas al construirla (src/armas-misiles.ts…): prepara el rodaje,
 * lo aparta, funde el resto con `fundir` y vuelve a poner cada eje (fundido por su cuenta, en su pivote) y cada oruga
 * (instanciada, con la geometría pasada por el mismo `fundir` para que lleve sus atributos).
 */
export const fundirConRodaje = (g: THREE.Group, fundir: (raiz: THREE.Group) => THREE.Group, tierra: boolean) => {
  if (!tierra) return fundir(g);
  prepararRodaje(g);
  const aparte = g.children.filter((o) => typeof o.userData.rueda === 'number' || o.userData.oruga);
  for (const o of aparte) g.remove(o);
  const f = fundir(g);
  for (const o of aparte) {
    const im0 = o as THREE.InstancedMesh;
    if (im0.isInstancedMesh) {
      const tmp = new THREE.Group();
      tmp.add(new THREE.Mesh(im0.geometry, im0.material));
      const m = fundir(tmp).children[0] as THREE.Mesh | undefined;
      if (!m) continue;
      const im = new THREE.InstancedMesh(m.geometry, m.material, im0.count);
      im.instanceMatrix.copy(im0.instanceMatrix);
      im.matrix.copy(im0.matrix);
      im.matrix.decompose(im.position, im.quaternion, im.scale);
      im.castShadow = m.castShadow;
      im.receiveShadow = m.receiveShadow;
      im.userData.oruga = 1;
      f.add(im);
    } else {
      const p = o as THREE.Group;
      p.updateMatrixWorld(true);
      const fp = fundir(p);
      fp.position.copy(p.position);
      fp.quaternion.copy(p.quaternion);
      fp.scale.copy(p.scale);
      fp.name = 'rueda';
      fp.userData.rueda = p.userData.rueda;
      f.add(fp);
    }
  }
  return f;
};

export const marcarRuedas = (raiz: THREE.Object3D): Info => {
  raiz.updateMatrixWorld(true);
  const inv = raiz.matrixWorld.clone().invert();
  const caja = new THREE.Box3().setFromObject(raiz);
  // En el marco de la raíz (la caja se mide en el del mundo de la raíz).
  caja.applyMatrix4(inv);
  const alto = caja.max.z - caja.min.z, largo = caja.max.y - caja.min.y;
  const info: Info = {ruedas: 0, ejes: 0, orugas: 0};
  if (!(alto > 0) || !(largo > 0)) return info;
  const corte = caja.min.z + alto * 0.42;
  type Cand = {m: THREE.Mesh; rel: THREE.Matrix4; y: number; z: number; r: number};
  const cands: Cand[] = [];
  raiz.traverse((o) => {
    // Lo ya preparado (por el módulo de la pieza, antes de fundirla): se cuenta y se deja.
    if (typeof o.userData.rueda === 'number' && o !== raiz) info.ejes++;
    if (o.userData.oruga) info.orugas++;
    const me = o as THREE.Mesh;
    if (!me.isMesh || !me.visible || !me.geometry?.attributes?.position) return;
    if ((me as unknown as THREE.SkinnedMesh).isSkinnedMesh || dentroDeRodaje(me, raiz)) return;
    const im = me as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      if (esLazo(im)) {
        im.userData.oruga = 1;
        info.orugas++;
        return;
      }
      const r = radioRevolucion(me.geometry);
      if (!r) return;
      // Todas las copias con su eje a lo largo de x y en el tercio bajo: ruedas de rodaje.
      const rel = new THREE.Matrix4().multiplyMatrices(inv, me.matrixWorld);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, _m);
        _m.premultiply(rel);
        if (!ejeAlongX(_m) || _v.setFromMatrixPosition(_m).z > corte) return;
      }
      im.userData.ruedaInst = 1;
      info.ruedas += im.count;
      return;
    }
    const r0 = radioRevolucion(me.geometry);
    if (!r0) return;
    const rel = new THREE.Matrix4().multiplyMatrices(inv, me.matrixWorld);
    if (!ejeAlongX(rel)) return;
    _v.setFromMatrixPosition(rel);
    const r = r0 * escalaYZ(rel);
    // En el tercio bajo, apoyada (su parte de abajo cerca del suelo de la pieza), ni enorme (un tambor o una torre redonda) ni
    // diminuta (medidas por el largo: con el misil izado, el alto de un lanzador es casi su largo).
    if (_v.z > corte || r > alto * 0.45 || r < largo * 0.008) return;
    if (_v.z - r > caja.min.z + alto * 0.12 && _v.z - r > caja.min.z + r * 0.6) return;
    // Lo que cuelga de otro nodo animado se deja (rotores, banderas…).
    for (let p = me.parent; p && p !== raiz; p = p.parent) if (p.userData.rueda || p.userData.gira || p.userData.rotor) return;
    cands.push({m: me, rel, y: _v.y, z: _v.z, r});
  });
  // Por ejes: mismas (y, z) del centro (a una décima del radio); el radio del eje, el mayor (el neumático).
  const ejes: {y: number; z: number; r: number; partes: Cand[]}[] = [];
  for (const c of cands.sort((a, b) => b.r - a.r)) {
    const e = ejes.find((x) => Math.abs(x.y - c.y) < x.r * 0.12 && Math.abs(x.z - c.z) < x.r * 0.12);
    if (e) e.partes.push(c);
    else ejes.push({y: c.y, z: c.z, r: c.r, partes: [c]});
  }
  for (const e of ejes) {
    // Un eje sin neumático de verdad (solo un buje suelto) no merece pivote.
    if (e.r < largo * 0.02) continue;
    const pivote = new THREE.Group();
    pivote.name = 'rueda';
    pivote.position.set(0, e.y, e.z);
    pivote.userData.rueda = e.r;
    raiz.add(pivote);
    pivote.updateMatrixWorld(true);
    const invP = new THREE.Matrix4().makeTranslation(0, -e.y, -e.z);
    for (const c of e.partes) {
      c.m.removeFromParent();
      c.m.matrix.multiplyMatrices(invP, c.rel);
      c.m.matrix.decompose(c.m.position, c.m.quaternion, c.m.scale);
      pivote.add(c.m);
      info.ruedas++;
    }
    info.ejes++;
  }
  raiz.updateMatrixWorld(true);
  raiz.userData.ruedas = info;
  return info;
};

/** Huella de una geometría (número de vértices e índices y una muestra de posiciones redondeadas) para hallar ruedas iguales. */
const huellaGeo = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position.array as ArrayLike<number>;
  let h = 2166136261;
  const paso = Math.max(1, Math.floor(p.length / 512));
  for (let i = 0; i < p.length; i += paso) h = Math.imul(h ^ Math.round(p[i] * 1e5), 16777619);
  return `${p.length}/${g.index?.count ?? 0}/${h >>> 0}`;
};

/**
 * Agrupa los ejes de una plantilla ya fundida (src/modelos3d.ts, tras optimizarPieza): cada eje es un pivote con una malla
 * por material (y su detalle lejano), así que un camión de 4 ejes sumaba 4 × materiales llamadas de dibujo por copia (~12 por
 * vehículo; medido con scripts/ruedas-3d, window.coste: +33 % a +245 % de llamadas en una columna de 20). Las mallas iguales
 * (misma geometría, material y nivel de detalle) de ejes del mismo padre pasan a UNA malla instanciada, una copia por eje,
 * que rodar() gira copia a copia (userData.ejesInst: matrices del pivote y de la malla en él, y radio de cada eje).
 */
export const agruparEjes = (raiz: THREE.Object3D) => {
  const pivotes: THREE.Object3D[] = [];
  raiz.traverse((o) => {
    if (typeof o.userData.rueda === 'number' && o !== raiz) pivotes.push(o);
  });
  // Cada eje fundido por su módulo (fundirConRodaje) trae sus propios materiales, iguales salvo el uuid: se comparan por valor.
  const firmas = new Map<THREE.Material, string>();
  const firma = (m: THREE.Material) => {
    let f = firmas.get(m);
    if (f === undefined) {
      const j = m.toJSON() as unknown as Record<string, unknown>;
      delete j.uuid;
      delete j.metadata;
      f = `${JSON.stringify(j)}|${m.onBeforeCompile.toString()}|${m.customProgramCacheKey()}`;
      firmas.set(m, f);
    }
    return f;
  };
  type Parte = {pivote: THREE.Object3D; m: THREE.Mesh};
  const grupos = new Map<string, Parte[]>();
  for (const pv of pivotes) {
    if (!pv.parent || pv.rotation.x !== 0) continue;
    // Solo pivotes con mallas sencillas directamente debajo (lo demás, como estaba).
    if (!pv.children.every((c) => (c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh && !Array.isArray((c as THREE.Mesh).material) && !c.children.length)) continue;
    for (const c of pv.children) {
      const m = c as THREE.Mesh;
      const k = `${pv.parent.uuid}|${firma(m.material as THREE.Material)}|${m.userData.lod ?? ''}|${m.visible}|${m.castShadow}|${m.receiveShadow}|${huellaGeo(m.geometry)}`;
      let l = grupos.get(k);
      if (!l) grupos.set(k, l = []);
      l.push({pivote: pv, m});
    }
  }
  let n = 0;
  for (const l of grupos.values()) {
    if (l.length < 2) continue;
    const m0 = l[0].m;
    const im = new THREE.InstancedMesh(m0.geometry, m0.material, l.length);
    im.name = 'ruedas';
    im.castShadow = m0.castShadow;
    im.receiveShadow = m0.receiveShadow;
    im.renderOrder = m0.renderOrder;
    im.visible = m0.visible;
    im.layers.mask = m0.layers.mask;
    im.userData = {...m0.userData, ejesInst: {
      pre: l.map(({pivote}) => pivote.matrix.toArray()), post: l.map(({m}) => (m.updateMatrix(), m.matrix.toArray())),
      r: l.map(({pivote}) => pivote.userData.rueda as number)}};
    l.forEach(({pivote, m}, i) => {
      _m.fromArray(im.userData.ejesInst.pre[i]).multiply(m.matrix);
      im.setMatrixAt(i, _m);
      m.removeFromParent();
    });
    im.computeBoundingSphere();
    l[0].pivote.parent!.add(im);
    n++;
  }
  // Los pivotes vacíos sobran.
  for (const pv of pivotes) if (!pv.children.length) pv.removeFromParent();
  // Orugas y ruedas de rodaje instanciadas de los dos lados (misma geometría y material): una sola malla instanciada con
  // las copias de ambos; cada oruga recuerda su tramo (userData.tramos: [inicio, cuántas]) para correr por su lazo.
  const inst = new Map<string, THREE.InstancedMesh[]>();
  raiz.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || !im.parent || Array.isArray(im.material) || im.instanceColor || im.userData.ejesInst) return;
    const tipo = im.userData.oruga ? 'oruga' : im.userData.ruedaInst ? 'rueda' : '';
    if (!tipo) return;
    const k = `${tipo}|${im.parent.uuid}|${firma(im.material as THREE.Material)}|${im.userData.lod ?? ''}|${im.visible}|${im.castShadow}|${huellaGeo(im.geometry)}`;
    let l = inst.get(k);
    if (!l) inst.set(k, l = []);
    l.push(im);
  });
  for (const l of inst.values()) {
    if (l.length < 2) continue;
    const total = l.reduce((t, im) => t + im.count, 0);
    const m0 = l[0];
    const padre = m0.parent!;
    const im = new THREE.InstancedMesh(m0.geometry, m0.material, total);
    im.name = m0.name;
    im.castShadow = m0.castShadow;
    im.receiveShadow = m0.receiveShadow;
    im.renderOrder = m0.renderOrder;
    im.visible = m0.visible;
    im.layers.mask = m0.layers.mask;
    const tramos: [number, number][] = [];
    let ini = 0;
    for (const o of l) {
      o.updateMatrix();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, _m);
        // Las matrices de cada lado, al marco del padre común.
        im.setMatrixAt(ini + i, _m.premultiply(o.matrix));
      }
      tramos.push([ini, o.count]);
      ini += o.count;
      o.removeFromParent();
    }
    im.userData = {...m0.userData, ...(m0.userData.oruga ? {tramos} : {})};
    im.computeBoundingSphere();
    padre.add(im); // el mismo padre de todas (va en la clave)
    n++;
  }
  return n;
};

/** Lo que se anima de una copia de la pieza: pivotes de eje, ruedas instanciadas y orugas (con su pose de construcción). */
export type Rodaje = {
  ejes: {o: THREE.Object3D; r: number}[];
  /** Ejes agrupados en una malla instanciada (agruparEjes): matrices del pivote y de la malla, y radio de cada copia. */
  ejesInst: {im: THREE.InstancedMesh; pre: THREE.Matrix4[]; post: THREE.Matrix4[]; r: number[]}[];
  inst: {im: THREE.InstancedMesh; base: Float32Array; r: number; signo: Float32Array}[];
  /** sentido: hacia qué vecina del lazo corre cada teja (−1, la anterior; +1, la siguiente) para que abajo vaya hacia atrás. */
  orugas: {im: THREE.InstancedMesh; base: Float32Array; ini: number; n: number; paso: number; sentido: number}[];
  /** Último recorrido aplicado (para no recalcular si no cambia). */
  ultimo: number;
};

/** Reúne el rodaje de una copia (los nodos marcados por marcarRuedas). Null si no tiene nada que girar. */
export const rodajeDe = (modelo: THREE.Object3D): Rodaje | null => {
  const r: Rodaje = {ejes: [], ejesInst: [], inst: [], orugas: [], ultimo: NaN};
  modelo.updateMatrixWorld(true);
  // Medidas en el marco del mundo al crear la copia (aún sin colocar: largo de la pieza = 1, como el recorrido).
  modelo.traverse((o) => {
    if (typeof o.userData.rueda === 'number') {
      // El radio está en el marco del padre del pivote (la raíz de la plantilla o el grupo fundido de su módulo, que puede ir
      // dentro de otro escalado): al mundo de la copia, que mide 1 de largo.
      r.ejes.push({o, r: Math.max(1e-6, o.userData.rueda * (o.parent ? escalaYZ(o.parent.matrixWorld) : 1))});
      return;
    }
    const im = o as THREE.InstancedMesh;
    const ei = im.userData.ejesInst as {pre: number[][]; post: number[][]; r: number[]} | undefined;
    if (im.isInstancedMesh && ei) {
      const k = im.parent ? escalaYZ(im.parent.matrixWorld) : 1;
      r.ejesInst.push({im, pre: ei.pre.map((a) => new THREE.Matrix4().fromArray(a)), post: ei.post.map((a) => new THREE.Matrix4().fromArray(a)),
        r: ei.r.map((x) => Math.max(1e-6, x * k))});
      return;
    }
    if (!im.isInstancedMesh || im.userData.lod === 'bajo') return;
    const rel = im.matrixWorld;
    if (im.userData.oruga) {
      const todo = im.instanceMatrix.array as Float32Array;
      for (const [ini, n] of (im.userData.tramos as [number, number][] | undefined) ?? [[0, im.count]]) {
        const base = Float32Array.from(todo.subarray(ini * 16, (ini + n) * 16));
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        _m.fromArray(base, 0).premultiply(rel);
        a.setFromMatrixPosition(_m);
        _m.fromArray(base, 16).premultiply(rel);
        b.setFromMatrixPosition(_m);
        // La teja más baja (apoyada en el suelo) debe correr hacia atrás (−y) respecto al casco.
        let iBajo = 0;
        for (let i = 1; i < n; i++) if (base[i * 16 + 14] < base[iBajo * 16 + 14]) iBajo = i;
        const yAnt = base[((iBajo - 1 + n) % n) * 16 + 13], ySig = base[((iBajo + 1) % n) * 16 + 13];
        r.orugas.push({im, base, ini, n, paso: Math.max(1e-6, a.distanceTo(b)), sentido: yAnt < ySig ? -1 : 1});
      }
    } else if (im.userData.ruedaInst) {
      const base = Float32Array.from(im.instanceMatrix.array as Float32Array);
      const signo = new Float32Array(im.count);
      let rr = 0;
      const radio = radioRevolucion(im.geometry);
      for (let i = 0; i < im.count; i++) {
        _m.fromArray(base, i * 16).premultiply(rel);
        signo[i] = _m.elements[0] >= 0 ? 1 : -1;
        rr = Math.max(rr, radio * escalaYZ(_m));
      }
      r.inst.push({im, base, r: Math.max(1e-6, rr), signo});
    }
  });
  return r.ejes.length || r.ejesInst.length || r.inst.length || r.orugas.length ? r : null;
};

const _a = new THREE.Matrix4();
const _b = new THREE.Matrix4();
const _rx = new THREE.Matrix4();

/**
 * Gira las ruedas y corre las orugas según el recorrido `d` (en largos de la pieza, hacia delante = +y). Rodar sin
 * deslizar: ángulo = d / radio, con la parte de arriba de la rueda hacia delante.
 */
export const rodar = (r: Rodaje, d: number) => {
  if (d === r.ultimo) return;
  r.ultimo = d;
  for (const e of r.ejes) e.o.rotation.x = -d / e.r;
  for (const e of r.ejesInst) {
    for (let i = 0; i < e.pre.length; i++) {
      _a.copy(e.pre[i]).multiply(_rx.makeRotationX(-d / e.r[i])).multiply(e.post[i]);
      e.im.setMatrixAt(i, _a);
    }
    e.im.instanceMatrix.needsUpdate = true;
  }
  for (const w of r.inst) {
    const arr = w.im.instanceMatrix.array as Float32Array;
    for (let i = 0; i < w.im.count; i++) {
      _a.fromArray(w.base, i * 16);
      _rx.makeRotationX((-d / w.r) * w.signo[i]);
      _a.multiply(_rx);
      _a.toArray(arr, i * 16);
    }
    w.im.instanceMatrix.needsUpdate = true;
  }
  for (const o of r.orugas) {
    const n = o.n;
    const f = (((d / o.paso) % 1) + 1) % 1;
    const arr = (o.im.instanceMatrix.array as Float32Array).subarray(o.ini * 16, (o.ini + o.n) * 16);
    // Cada teja va de su sitio al de la anterior del lazo (la de abajo corre hacia atrás respecto al casco).
    for (let i = 0; i < n; i++) {
      const j = (i + o.sentido + n) % n;
      for (let q = 0; q < 16; q++) arr[i * 16 + q] = o.base[i * 16 + q] * (1 - f) + o.base[j * 16 + q] * f;
    }
    // Las matrices mezcladas encogen algo en las curvas (cuerda entre dos tejas): se devuelve el giro a ortonormal.
    for (let i = 0; i < n; i++) {
      _b.fromArray(arr, i * 16);
      const e = _b.elements;
      const s0 = Math.hypot(o.base[i * 16], o.base[i * 16 + 1], o.base[i * 16 + 2]);
      for (const c of [0, 4, 8]) {
        const l = Math.hypot(e[c], e[c + 1], e[c + 2]) || 1;
        const s = c === 0 ? s0 : Math.hypot(o.base[i * 16 + c], o.base[i * 16 + c + 1], o.base[i * 16 + c + 2]);
        e[c] *= s / l; e[c + 1] *= s / l; e[c + 2] *= s / l;
      }
      _b.toArray(arr, i * 16);
    }
    o.im.instanceMatrix.needsUpdate = true;
  }
};
