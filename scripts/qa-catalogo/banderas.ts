// Sonda de banderas (scripts/qa-catalogo/banderas.mjs): construye cada pieza del catálogo que no es un misil, con cada
// país que la usa, y mide en el mundo de la pieza (proa +y, arriba +z) cómo queda cada calco de bandera: hacia dónde
// apunta el «arriba» de la imagen y si se ve del derecho o espejada desde la cara que se ve. Las texturas no llevan
// nombre: se marcan al guardarse en las cachés de lienzo de cada módulo (Map.set con la clave del lienzo).
import * as THREE from 'three';

const setOriginal = Map.prototype.set;
Map.prototype.set = function (k: unknown, v: unknown) {
  if (typeof k === 'string' && v instanceof THREE.Texture && !v.name) v.name = k;
  return setOriginal.call(this, k, v);
};
const {catalogo3d} = await import('../../src/catalogo3d');

/** Lienzos que son banderas o llevan una (enseñas, franjas de deriva, marcas de costado, escarapelas e insignias). */
const ES_BANDERA = /^(bandera|ensena|fr|franja|marca|ins|esc)\|/;

type Medida = {clave: string; tipo: string; pais: string; textura: string; doble: boolean; tris: number;
  cara: 'vertical' | 'horizontal'; arriba: number; derecho: number; normal: number[]; u: number[]; invertidos: number};

const medir = (clave: string, tipo: string, pais: string, g: THREE.Object3D, salida: Medida[]) => {
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const geo = m.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    if (!pos || !uv) return;
    const idx = geo.index;
    const nTri = (idx ? idx.count : pos.count) / 3;
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh) : null;
    const copias = inst ? inst.count : 1;
    for (const mat of mats) {
      const map = (mat as THREE.MeshStandardMaterial).map;
      if (!map || !ES_BANDERA.test(map.name)) continue;
      map.updateMatrix();
      const grupos = geo.groups.length && Array.isArray(m.material)
        ? geo.groups.filter((gr) => mats[gr.materialIndex ?? 0] === mat) : [{start: 0, count: nTri * 3}];
      for (let c = 0; c < copias; c++) {
        const mw = m.matrixWorld.clone();
        if (inst) { const mi = new THREE.Matrix4(); inst.getMatrixAt(c, mi); mw.multiply(mi); }
        const espejo = mw.determinant() < 0 ? -1 : 1;
        // Cada triángulo da su marco (dP/du, dP/dv, normal); se agrupan por normal redondeada: una malla fundida puede
        // llevar los calcos de los dos costados, y sumarlos los anularía.
        let invertidos = 0;
        const grupo = new Map<string, {U: THREE.Vector3; V: THREE.Vector3; N: THREE.Vector3; tris: number}>();
        for (const gr of grupos) for (let t = gr.start / 3; t < (gr.start + gr.count) / 3; t++) {
          const i = [0, 1, 2].map((k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k));
          const P = i.map((j) => new THREE.Vector3().fromBufferAttribute(pos, j).applyMatrix4(mw));
          const T = i.map((j) => new THREE.Vector2().fromBufferAttribute(uv, j).applyMatrix3(map.matrix));
          const e1 = P[1].clone().sub(P[0]), e2 = P[2].clone().sub(P[0]);
          const d1 = T[1].clone().sub(T[0]), d2 = T[2].clone().sub(T[0]);
          const det = d1.x * d2.y - d2.x * d1.y;
          const n = e1.clone().cross(e2).multiplyScalar(espejo);
          if (Math.abs(det) < 1e-12 || n.length() < 1e-12) continue;
          const dPu = e1.clone().multiplyScalar(d2.y).sub(e2.clone().multiplyScalar(d1.y)).divideScalar(det).normalize();
          const dPv = e2.clone().multiplyScalar(d1.x).sub(e1.clone().multiplyScalar(d2.x)).divideScalar(det).normalize();
          n.normalize();
          // La cara visible la decide el orden de los vértices (lo que recorta la GPU); se cuentan los triángulos cuya
          // normal de sombreado lo contradice, solo como aviso.
          const nAttr = geo.getAttribute('normal');
          if (nAttr) {
            const nv = new THREE.Vector3();
            for (const j of i) nv.add(new THREE.Vector3().fromBufferAttribute(nAttr, j));
            if (nv.transformDirection(mw).dot(n) < 0) invertidos++;
          }
          const k = [n.x, n.y, n.z].map((x) => Math.round(x * 2)).join(',');
          const a = grupo.get(k) ?? {U: new THREE.Vector3(), V: new THREE.Vector3(), N: new THREE.Vector3(), tris: 0};
          a.U.add(dPu); a.V.add(dPv); a.N.add(n); a.tris++;
          grupo.set(k, a);
        }
        const r = (v: THREE.Vector3) => [v.x, v.y, v.z].map((x) => Math.round(x * 100) / 100);
        for (const {U, V: Vv, N, tris} of grupo.values()) {
          U.normalize(); Vv.normalize(); N.normalize();
          salida.push({clave, tipo, pais, textura: map.name, doble: mat.side === THREE.DoubleSide, tris,
            cara: Math.abs(N.z) > 0.55 ? 'horizontal' : 'vertical', arriba: Math.round(Vv.z * 100) / 100,
            derecho: Math.round(U.clone().cross(Vv).dot(N) * 100) / 100, normal: r(N), u: r(U), invertidos});
        }
      }
    }
  });
};

const salida: Medida[] = [];
const errores: string[] = [];
for (const p of catalogo3d()) {
  if (p.familia !== 'militar' || p.tipo === 'misil') continue;
  for (const pais of p.paises.length ? p.paises : [undefined]) {
    try { medir(p.clave, p.tipo, pais ?? '', p.crear(pais), salida); } catch (e) { errores.push(`${p.clave}/${pais}: ${e}`); }
  }
}
(window as unknown as {resultado: unknown}).resultado = {salida, errores};
(window as unknown as {listo: boolean}).listo = true;
