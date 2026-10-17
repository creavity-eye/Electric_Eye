// Sonda de la prueba del catálogo 3D (scripts/qa-catalogo/probar.mjs): se importa dentro del editor (la misma instancia
// de src/catalogo3d.ts que usa el mapa) y mide cada pieza sin pintar nada: que se construya, que no haya NaN en sus
// vértices, su caja (en unidades del modelo: largo ≈ 1), si la pintura cambia con el país y si los rotores giran.
import * as THREE from 'three';
import {catalogo3d, piezaPorClave} from '../../src/catalogo3d';

/** Huella de la pintura: colores de los materiales y un muestreo de cada textura de lienzo. */
const huella = (g: THREE.Object3D) => {
  const partes = new Set<string>();
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      const s = x as THREE.MeshStandardMaterial;
      if (s.color) partes.add(s.color.getHexString());
      const img = s.map?.image as HTMLCanvasElement | ImageBitmap | HTMLImageElement | undefined;
      if (img && 'getContext' in img) {
        const c = img.getContext('2d');
        if (c && img.width && img.height) {
          const d = c.getImageData(0, 0, img.width, img.height).data;
          let h = 0;
          for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0;
          partes.add(`t${img.width}x${img.height}:${h}`);
        }
      }
    }
  });
  return [...partes].sort().join(',');
};

const conNaN = (g: THREE.Object3D) => {
  let malos = 0;
  g.traverse((o) => {
    const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    const pos = geo?.attributes?.position;
    if (pos) for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) { malos++; break; }
    for (const v of [o.position, o.scale]) if (![v.x, v.y, v.z].every(Number.isFinite)) malos++;
  });
  return malos;
};

const triangulos = (g: THREE.Object3D) => {
  let n = 0;
  g.traverse((o) => {
    const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (geo?.attributes?.position) n += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  });
  return Math.round(n);
};

/** Rotores: posiciones de mundo de los vértices de cada pivote «rotor» en dos instantes. */
const rotores = (clave: string, g: THREE.Object3D) => {
  const p = piezaPorClave(clave);
  const pivotes: THREE.Object3D[] = [];
  g.traverse((o) => { if (o.userData.rotor) pivotes.push(o); });
  const muestra = () => {
    g.updateMatrixWorld(true);
    return pivotes.map((r) => {
      const pts: number[] = [];
      r.traverse((o) => {
        const pos = ((o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined)?.attributes?.position;
        if (!pos) return;
        for (let i = 0; i < Math.min(pos.count, 40); i += 7) {
          const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          pts.push(v.x, v.y, v.z);
        }
      });
      return pts;
    });
  };
  if (!p?.animar) return {pivotes: pivotes.length, animar: false, giran: 0};
  p.animar(g, 0);
  const a = muestra();
  p.animar(g, 0.137);
  const b = muestra();
  let giran = 0;
  for (let i = 0; i < a.length; i++) {
    let d = 0;
    for (let j = 0; j < a[i].length; j++) d = Math.max(d, Math.abs(a[i][j] - b[i][j]));
    if (d > 1e-4) giran++;
  }
  return {pivotes: pivotes.length, animar: true, giran};
};

export type Medida = {
  clave: string; nombre: string; familia: string; tipo: string; tam: number; metros?: number[]; paises: string[]; pintura: boolean;
  errores: string[]; nan: number; tri: number; caja: number[]; huellas: Record<string, string>; rotor?: {pivotes: number; animar: boolean; giran: number};
};

export const medir = (clave: string): Medida => {
  const p = piezaPorClave(clave)!;
  const errores: string[] = [];
  const huellas: Record<string, string> = {};
  let caja = [0, 0, 0];
  let nan = 0;
  let tri = 0;
  let rotor: Medida['rotor'];
  const extranjero = ['RUS', 'USA', 'CHN', 'FRA'].find((x) => !p.paises.includes(x) && x !== p.origen)!;
  const paises = p.pintura ? [...new Set([p.origen ?? p.paises[0], ...p.paises.slice(0, 4), extranjero].filter(Boolean))] as string[] : [''];
  for (const pais of paises) {
    try {
      const g = p.crear(pais || undefined, '#C74227');
      nan += conNaN(g);
      huellas[pais] = huella(g);
      if (pais === paises[0]) {
        g.updateMatrixWorld(true);
        // Solo lo opaco: la espuma, las estelas y las llamas (transparentes) no cuentan para el tamaño.
        const b = new THREE.Box3();
        g.traverse((o) => {
          const mm = o as THREE.Mesh;
          if (!mm.isMesh || !o.visible) return;
          const mat = (Array.isArray(mm.material) ? mm.material[0] : mm.material) as THREE.Material;
          if (o.name === 'llama' || mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.opacity < 0.95)) return;
          if ((mat as THREE.MeshStandardMaterial).map && mat.transparent) return;
          b.union(new THREE.Box3().setFromObject(mm, true));
        });
        if (b.isEmpty()) b.setFromObject(g);
        const t = b.getSize(new THREE.Vector3());
        caja = [t.x, t.y, t.z].map((v) => +v.toFixed(4));
        tri = triangulos(g);
        if (p.tipo === 'helicoptero' || p.tipo === 'dron') rotor = rotores(clave, g);
      }
    } catch (e) {
      errores.push(`${pais || '—'}: ${String((e as Error).stack ?? e).slice(0, 300)}`);
    }
  }
  return {clave, nombre: p.nombre, familia: p.familia, tipo: p.tipo, tam: p.tam, metros: p.metros, paises: p.paises, pintura: p.pintura,
    errores, nan, tri, caja, huellas, ...(rotor ? {rotor} : {})};
};

const w = window as unknown as Record<string, unknown>;
w.qaClaves = () => catalogo3d().map((p) => p.clave);
w.qaMedir = medir;
w.qaListo = true;
