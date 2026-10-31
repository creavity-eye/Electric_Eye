// «Anatomy exact» for pieces of the 3D catalogue (not railway): records the primitives a piece was built from, from the
// meshes of the Objects viewer's own build (construirDespiece in src/objetos3d.ts: one mesh per part, named by assembly).
// Each part keeps what it was built as (src/fusion3d.ts `fuente`: geometry type and parameters). A fresh copy of that
// geometry is matched vertex for vertex against the part to recover where it was put (an affine map); a box, a full or
// open cylinder, a sphere or a torus placed without shear becomes the same kit primitive at its true size. Anything else
// (lathe profiles, extrusions, hand-made meshes) keeps its own triangles, drawn as flat faces (src/anatomy-exact/malla.mjs).
import * as THREE from 'three';
import {catalogo3d, type Pieza3d} from '../catalogo3d';
import {construirDespiece} from '../objetos3d';
import {separarPartes, type FuenteParte} from '../fusion3d';
import type {GrabacionAnat, PrimitivaAnat} from '../ferrocarriles-historicos';
import {ALTO_STARSHIP, ALTO_SUPER_HEAVY} from '../modelos-nuevos';

const GEOMETRIAS: Record<string, {fromJSON?: (d: Record<string, unknown>) => THREE.BufferGeometry}> = {
  BoxGeometry: THREE.BoxGeometry, CylinderGeometry: THREE.CylinderGeometry, ConeGeometry: THREE.ConeGeometry, SphereGeometry: THREE.SphereGeometry,
  TorusGeometry: THREE.TorusGeometry,
} as unknown as Record<string, {fromJSON?: (d: Record<string, unknown>) => THREE.BufferGeometry}>;

/** Affine map taking `a` (fresh geometry) onto `b` (the part), checked on every vertex; null when they don't match. */
const ajuste = (a: THREE.BufferAttribute, b: THREE.BufferAttribute): THREE.Matrix4 | null => {
  if (a.count !== b.count || a.count < 4) return null;
  const v = (at: THREE.BufferAttribute, i: number) => new THREE.Vector3().fromBufferAttribute(at, i);
  const el = [0];
  for (let i = 1; i < a.count && el.length < 4; i++) {
    const q = v(a, i);
    const ps = el.map((k) => v(a, k));
    if (ps.length === 1 && q.distanceTo(ps[0]) > 1e-5) el.push(i);
    else if (ps.length === 2 && new THREE.Vector3().crossVectors(ps[1].clone().sub(ps[0]), q.clone().sub(ps[0])).length() > 1e-8) el.push(i);
    else if (ps.length === 3) {
      const n = new THREE.Vector3().crossVectors(ps[1].clone().sub(ps[0]), ps[2].clone().sub(ps[0]));
      if (Math.abs(n.dot(q.clone().sub(ps[0]))) > 1e-9) el.push(i);
    }
  }
  if (el.length < 4) return null;
  const hom = (at: THREE.BufferAttribute) => {
    const e = el.flatMap((i) => [...v(at, i).toArray(), 1]);
    return new THREE.Matrix4().set(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], e[3], e[7], e[11], e[15]);
  };
  const M = hom(b).multiply(hom(a).invert());
  const caja = new THREE.Box3().setFromBufferAttribute(b);
  const tol = Math.max(1e-4, caja.getSize(new THREE.Vector3()).length() * 2e-3);
  for (let i = 0; i < a.count; i++) if (v(a, i).applyMatrix4(M).distanceTo(v(b, i)) > tol) return null;
  return M;
};

/** Splits an affine map into a rigid one and the scale along each of its axes (null with shear). */
const sinCizalla = (M: THREE.Matrix4) => {
  const e = M.elements;
  const c = [0, 1, 2].map((k) => new THREE.Vector3(e[k * 4], e[k * 4 + 1], e[k * 4 + 2]));
  const s = c.map((x) => x.length());
  if (s.some((x) => x < 1e-9)) return null;
  const u = c.map((x, k) => x.clone().divideScalar(s[k]));
  if (Math.abs(u[0].dot(u[1])) > 1e-3 || Math.abs(u[0].dot(u[2])) > 1e-3 || Math.abs(u[1].dot(u[2])) > 1e-3) return null;
  // A mirror is folded into the third axis (all the shapes kept here are symmetric about it).
  if (new THREE.Vector3().crossVectors(u[0], u[1]).dot(u[2]) < 0) u[2].negate();
  const R = new THREE.Matrix4().makeBasis(u[0], u[1], u[2]).setPosition(e[12], e[13], e[14]);
  return {R, s};
};
const cerca = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.01;

/** One part → the kit primitive it was built as, at its true size, or its own triangles. */
const primitivaDe = (geo: THREE.BufferGeometry, M: THREE.Matrix4, fuente: FuenteParte | undefined, esc: number, dosCaras: boolean): PrimitivaAnat['forma'] & {m: number[]} => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = (fuente?.parameters ?? {}) as Record<string, number>;
  const ctor = fuente && GEOMETRIAS[fuente.type];
  const E = new THREE.Matrix4().makeScale(esc, esc, esc).multiply(M);
  if (ctor?.fromJSON) {
    let crudo: THREE.BufferGeometry | null = null;
    try {
      crudo = ctor.fromJSON({...p});
    } catch {
      crudo = null;
    }
    const A = crudo ? ajuste((crudo.index ? crudo.toNonIndexed() : crudo).attributes.position as THREE.BufferAttribute, pos) : null;
    const d = A ? sinCizalla(E.clone().multiply(A)) : null;
    if (d) {
      const [sx, sy, sz] = d.s;
      const m = d.R.elements.slice();
      const t = fuente!.type;
      if (t === 'BoxGeometry') return {tipo: t, width: p.width * sx, height: p.height * sy, depth: p.depth * sz, m};
      if ((t === 'CylinderGeometry' || t === 'ConeGeometry') && cerca(sx, sz)) {
        const rT = t === 'ConeGeometry' ? 0 : p.radiusTop;
        const rB = t === 'ConeGeometry' ? p.radius : p.radiusBottom;
        return {tipo: 'CylinderGeometry', radiusTop: rT * sx, radiusBottom: rB * sx, height: p.height * sy, thetaStart: p.thetaStart ?? 0, thetaLength: p.thetaLength ?? Math.PI * 2, m};
      }
      if (t === 'SphereGeometry' && cerca(sx, sy) && cerca(sx, sz) && (p.phiLength ?? Math.PI * 2) >= Math.PI * 2 - 1e-6 && (p.thetaLength ?? Math.PI) >= Math.PI - 1e-6)
        return {tipo: t, radius: p.radius * sx, m};
      if (t === 'TorusGeometry' && cerca(sx, sy) && cerca(sx, sz) && (p.arc ?? Math.PI * 2) >= Math.PI * 2 - 1e-6) return {tipo: t, radius: p.radius * sx, tube: p.tube * sx, m};
    }
  }
  // Its own triangles, in the piece's frame (metres), rounded to the millimetre.
  // A mirrored copy (scale −1) turns its triangles inside out: put the corners back in order so the faces still point out.
  const espejo = E.determinant() < 0;
  const tris: number[] = [];
  const q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const k = espejo ? i - (i % 3) + [0, 2, 1][i % 3] : i;
    q.fromBufferAttribute(pos, k).applyMatrix4(E);
    tris.push(Math.round(q.x * 1000) / 1000, Math.round(q.y * 1000) / 1000, Math.round(q.z * 1000) / 1000);
  }
  // Flat sheets (wings cut from a shape, plates, sails) and double-sided materials are seen from either side.
  return {tipo: 'malla', tris, dos: dosCaras || /^(Plane|Circle|Shape|Ring)Geometry$/.test(fuente?.type ?? ''), m: new THREE.Matrix4().elements.slice()};
};

/** Catalogue pieces drawn in «Anatomy exact», chosen for MacroWise topics (space, armour, navy, air power). */
/** Longest side in metres for pieces whose catalogue entry has no `metros`: the builder's own figures. */
export const LARGO_REAL: Record<string, number> = {
  // Super Heavy 71 m + Starship 52.1 m stacked (src/modelos-nuevos.ts, Block 2 figures).
  'starship-completo': ALTO_SUPER_HEAVY + ALTO_STARSHIP,
  // The plant's plot as the builder lays it out (parcela 420 × 360 m, src/modelos-civiles-energia.ts).
  'central-nuclear': 420,
};
export const CATALOGO_EXACTO = ['starship-completo', 'tanque', 'f-16', 'destructor'];

export const piezaCatalogo = (clave: string): Pieza3d | undefined => catalogo3d().find((p) => p.clave === clave);

/** Records a catalogue piece; units are metres, scaled so its longest side matches `metros` (the cited size). */
export const grabarCatalogo = (clave: string): (GrabacionAnat & {conjuntos: string[]}) | null => {
  const pz = piezaCatalogo(clave);
  if (!pz) return null;
  const g = construirDespiece(pz);
  if (!g) return null;
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  // Every mesh with its world matrix. An instanced mesh (a track run: src/ruedas3d.ts turns the loose links into one) is
  // expanded into each of its instances, and each instance into the parts its geometry was fused from, so every link
  // of the track is drawn as the kit solids it was built as, assembled and exploded like any other part.
  const mallas: {m: THREE.Mesh; mw: THREE.Matrix4}[] = [];
  const instancias: THREE.InstancedMesh[] = [];
  g.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || !o.visible) return;
    if ((o as THREE.InstancedMesh).isInstancedMesh) instancias.push(o as THREE.InstancedMesh);
    else mallas.push({m: o as THREE.Mesh, mw: o.matrixWorld});
  });
  for (const im of instancias) {
    const suelta = new THREE.Mesh(im.geometry, im.material);
    suelta.userData = {...im.userData};
    const partes = separarPartes(suelta);
    const Mi = new THREE.Matrix4();
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, Mi);
      const mw = im.matrixWorld.clone().multiply(Mi);
      for (const m of partes) mallas.push({m, mw});
    }
  }
  const caja = new THREE.Box3();
  for (const {m, mw} of mallas) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    caja.union(m.geometry.boundingBox!.clone().applyMatrix4(mw).applyMatrix4(inv));
  }
  const t = caja.getSize(new THREE.Vector3());
  const largo = Math.max(t.x, t.y, t.z);
  const real = pz.metros ? Math.max(...pz.metros) : LARGO_REAL[clave];
  const esc = real ? real / largo : 1;
  // Ground the piece and centre it on the plinth: z from 0, x/y about the middle.
  const c = caja.getCenter(new THREE.Vector3());
  // A rocket standing taller than it is long is laid on its side on the plinth (nose towards +y), as in a museum hall,
  // so the figure reads at the width of the card; it is not changed in any other way.
  const tumbar = t.z > Math.max(t.x, t.y) * 1.5;
  const base = tumbar
    ? new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -caja.min.z)).premultiply(new THREE.Matrix4().makeTranslation(0, t.z / 2, Math.max(t.x, t.y) / 2))
    : new THREE.Matrix4().makeTranslation(-c.x, -c.y, -caja.min.z);
  const prims: PrimitivaAnat[] = [];
  const conjuntos: string[] = [];
  for (const {m, mw} of mallas) {
    const M = base.clone().multiply(inv).multiply(mw);
    const fuente = (m.userData.fuente as FuenteParte | undefined) ?? (m.geometry.userData?.fuentes as FuenteParte[] | undefined)?.[0] ??
      {type: m.geometry.type, parameters: (m.geometry as THREE.BufferGeometry & {parameters?: Record<string, unknown>}).parameters};
    const {m: mat, ...forma} = primitivaDe(m.geometry, M, fuente, esc, [m.material].flat().some((x) => x.side === THREE.DoubleSide));
    // Running gear splits into what it is made of (road wheels; tracks and suspension), as the viewer names each part.
    const conj = String(m.userData.conjunto ?? 'body');
    const parte = conj === 'running gear' ? (m.userData.parte === 'road wheel' ? 'road wheels' : 'tracks & suspension') : conj;
    if (!conjuntos.includes(parte)) conjuntos.push(parte);
    prims.push({forma: forma as PrimitivaAnat['forma'], m: mat, mat: '', parte, ctx: ''});
  }
  return {prims, curva: 0, conjuntos};
};
