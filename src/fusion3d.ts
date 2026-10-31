// Fusión de geometrías con memoria de sus partes. Los constructores del catálogo funden por material
// (mergeGeometries) para que el mapa dibuje pocas mallas. La pestaña Objects (src/objetos3d.ts) necesita despiezar:
// con `recordarPartes(true)` cada fusión anota en geometry.userData.partes cuántos vértices (o índices) aporta cada
// geometría de origen, y `separarPartes` vuelve a cortar la malla en una por parte. Con la marca apagada (el mapa)
// el resultado es idéntico al de three.js: no se anota nada.
import * as THREE from 'three';
import {mergeGeometries as fundirThree, toCreasedNormals as pliegueThree} from 'three/addons/utils/BufferGeometryUtils.js';

export {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

let recordar = false;
/** Solo el visor de Objects la enciende, mientras construye una pieza. */
export const recordarPartes = (si: boolean) => {
  recordar = si;
};
/** True while the Objects viewer builds a piece: memoised fusions keyed on it so the map's cached copies are not reused. */
export const grabandoPartes = () => recordar;
const cuenta = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position?.count ?? 0);
const partesDe = (g: THREE.BufferGeometry): number[] => (g.userData?.partes as number[] | undefined) ?? [cuenta(g)];
/** What each fused part was built as (geometry type and parameters): «Anatomy exact» redraws it as that primitive. */
export type FuenteParte = {type: string; parameters?: Record<string, unknown>};
const fuentesDe = (g: THREE.BufferGeometry): FuenteParte[] =>
  (g.userData?.fuentes as FuenteParte[] | undefined) ?? [{type: g.type, parameters: (g as THREE.BufferGeometry & {parameters?: Record<string, unknown>}).parameters}];

/** Assembly of each fused part (set by `enConjunto` on the mesh, copied onto the geometry before fusing); '' when unnamed. */
const conjuntosDe = (g: THREE.BufferGeometry): string[] => {
  const n = partesDe(g).length;
  const c = g.userData?.conjuntos as string[] | undefined;
  if (c && c.length === n && !g.userData.conjunto) return c;
  return Array(n).fill(String(g.userData?.conjunto ?? ''));
};

/**
 * Objects tab: names the engineering assembly (hull, turret, wing…) of every mesh `f` adds under `g`, in the Objects
 * viewer and «Anatomy exact» (userData.conjunto, kept through the fusions). Inner calls win; with the recording off (the
 * map) it only runs `f`, so the map is drawn exactly as before.
 */
export const enConjunto = <R>(g: THREE.Object3D, nombre: string, f: () => R): R => {
  if (!recordar) return f();
  const antes = new Set<THREE.Object3D>();
  g.traverse((o) => antes.add(o));
  const r = f();
  g.traverse((o) => {
    if (!antes.has(o) && (o as THREE.Mesh).isMesh && !o.userData.conjunto) o.userData.conjunto = nombre;
  });
  return r;
};

export const mergeGeometries = (gs: THREE.BufferGeometry[], grupos = false) => {
  const r = fundirThree(gs, grupos);
  if (recordar && r) {
    r.userData.partes = gs.flatMap(partesDe);
    r.userData.fuentes = gs.flatMap(fuentesDe);
    r.userData.conjuntos = gs.flatMap(conjuntosDe);
  }
  return r;
};
export const toCreasedNormals = (g: THREE.BufferGeometry, angulo?: number) => {
  const partes = g.userData?.partes;
  const r = pliegueThree(g, angulo);
  if (partes) r.userData.partes = partes;
  if (g.userData?.fuentes) r.userData.fuentes = g.userData.fuentes;
  if (g.userData?.conjuntos) r.userData.conjuntos = g.userData.conjuntos;
  else if (recordar) r.userData.fuentes = fuentesDe(g);
  return r;
};

/** Corta una malla fundida en una malla por parte (mismo padre y transformación). Devuelve las nuevas o [m]. */
export const separarPartes = (m: THREE.Mesh): THREE.Mesh[] => {
  const partes = m.geometry.userData?.partes as number[] | undefined;
  if (!partes || partes.length < 2 || (m as THREE.InstancedMesh).isInstancedMesh) return [m];
  const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
  const total = g.attributes.position.count;
  if (partes.reduce((a, b) => a + b, 0) !== total) return [m];
  const out: THREE.Mesh[] = [];
  let ini = 0;
  for (const n of partes) {
    const ng = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) {
      const at = a as THREE.BufferAttribute;
      const s = at.itemSize;
      const arr = (at.array as Float32Array).slice(ini * s, (ini + n) * s);
      ng.setAttribute(k, new THREE.BufferAttribute(arr, s, at.normalized));
    }
    let mat = m.material;
    if (Array.isArray(mat)) {
      const gr = m.geometry.groups.find((x) => ini >= x.start && ini < x.start + x.count);
      mat = mat[gr?.materialIndex ?? 0];
    }
    const nm = new THREE.Mesh(ng, mat);
    nm.position.copy(m.position);
    nm.quaternion.copy(m.quaternion);
    nm.scale.copy(m.scale);
    nm.name = m.name;
    nm.userData = {...m.userData, fuente: (m.geometry.userData?.fuentes as FuenteParte[] | undefined)?.[out.length]};
    const conj = (m.geometry.userData?.conjuntos as string[] | undefined)?.[out.length];
    if (conj) nm.userData.conjunto = conj;
    nm.castShadow = m.castShadow;
    nm.receiveShadow = m.receiveShadow;
    out.push(nm);
    ini += n;
  }
  const p = m.parent;
  if (p) {
    const i = p.children.indexOf(m);
    p.remove(m);
    for (const [j, x] of out.entries()) {
      x.parent = p;
      p.children.splice(i + j, 0, x);
    }
  }
  return out;
};
