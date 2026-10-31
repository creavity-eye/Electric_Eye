// «Anatomy exact»: flat-faced solids drawn the kit's way. Some primitives are not kit primitives but are still made of
// flat faces: extruded outlines (an arch ring, a spandrel wall, a fish-belly rail, a splasher with slots), streamlined
// hulls (superelliptic sections lofted along the train), height fields (a rock face) and small polyhedra (loose rock).
// Each face is shaded in the kit's four bands by its normal against the kit light (lathe.mjs `bandOf`, `lightOf`), the
// fill is the union of the faces you see, the outline runs on the silhouette (an edge between a face you see and one you
// don't, or a free border) and creases mark sharp edges between two faces you see, as `G.prismOf` does for a prism.
import * as k from "../anatomy-kit/iso-kit.mjs";
import * as G from "../anatomy-kit/lathe.mjs";

const { dot3, sub3, mul3, cross3, unit3 } = G;

const keyOf = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)},${Math.round(p[2] * 10)}`;
const area2 = (pts) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    s += x0 * y1 - x1 * y0;
  }
  return s;
};
/** Screen ring with a fixed turning sense (`sense` 1 or −1), so faces painted together union under the nonzero rule. */
const ringPath = (pts, sense) => {
  const r = Math.sign(area2(pts)) === sense ? pts : pts.slice().reverse();
  return k.pathOf(r, true);
};

/** Newell normal of a planar (or nearly planar) polygon. */
export const normalOf = (pts) => {
  const n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return unit3(n);
};

/**
 * Prepares a mesh of faces `{ pts, holes?, n?, two? }` (world points; `n` outward normal, else the Newell normal of `pts`
 * in their order; `two` for a sheet seen from either side). Returns `draw(indices)` → kit paths for those faces, with the
 * silhouette judged against the whole mesh so a solid cut into several items shows no seam where it was cut.
 */
export function meshOf(faces, P, { sharp = Math.cos(0.35) } = {}) {
  const V = G.viewOf(P);
  const L = G.lightOf(P);
  const info = faces.map((f) => {
    let n = f.n ?? normalOf(f.pts);
    let flip = false;
    if (f.two && dot3(n, V) < 0) {
      n = mul3(n, -1);
      flip = true;
    }
    return { n, flip, vis: dot3(n, V) > 1e-6, scr: f.pts.map((p) => k.iso(p, P)), holes: (f.holes ?? []).map((h) => h.map((p) => k.iso(p, P))) };
  });
  const edges = new Map();
  const ring = (i, pts) =>
    pts.forEach((p, j) => {
      const q = pts[(j + 1) % pts.length];
      const a = keyOf(p);
      const b = keyOf(q);
      if (a === b) return;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const list = edges.get(key);
      if (list) list.push(i);
      else edges.set(key, [i]);
    });
  faces.forEach((f, i) => {
    ring(i, f.pts);
    for (const h of f.holes ?? []) ring(i, h);
  });
  return (indices = faces.map((_, i) => i)) => {
    const buckets = [[], [], [], [], []];
    const fill = [];
    const outline = [];
    const crease = [];
    const edgesOf = (i, pts, scr) =>
      pts.forEach((p, j) => {
        const jn = (j + 1) % pts.length;
        const a = keyOf(p);
        const b = keyOf(pts[jn]);
        if (a === b) return;
        const others = (edges.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? []).filter((g) => g !== i);
        const seg = k.pathOf([scr[j], scr[jn]]);
        if (!others.length) return outline.push(seg);
        const g = others[0];
        const o = info[g];
        if (!o.vis || (faces[i].two && o.flip !== info[i].flip)) return outline.push(seg);
        if (i < g && dot3(info[i].n, o.n) < sharp) crease.push(seg);
      });
    for (const i of indices) {
      const f = info[i];
      if (!f.vis) continue;
      const d = ringPath(f.scr, 1) + f.holes.map((h) => ringPath(h, -1)).join("");
      fill.push(d);
      buckets[G.bandOf(dot3(f.n, L))].push(d);
      edgesOf(i, faces[i].pts, f.scr);
      (faces[i].holes ?? []).forEach((h, hi) => edgesOf(i, h, f.holes[hi]));
    }
    if (!fill.length) return null;
    return { fill: fill.join(""), outline: outline.join(""), crease: crease.join(""), top: buckets[4].join(""), shades: buckets.slice(0, 4).map((l) => l.join("")), seamless: true };
  };
}

/** Faces of an extruded outline (holes allowed): side walls plus the two caps, in world cm through `place(x, y, s)`. */
export function extrudedFaces(contour, holes, s0, s1, place) {
  const ccw = (pts, want) => (Math.sign(area2(pts)) === want ? pts : pts.slice().reverse());
  const outer = ccw(contour, 1);
  const inner = holes.map((h) => ccw(h, -1));
  const faces = [];
  for (const r of [outer, ...inner]) {
    for (let j = 0; j < r.length; j++) {
      const [x0, y0] = r[j];
      const [x1, y1] = r[(j + 1) % r.length];
      if (Math.hypot(x1 - x0, y1 - y0) < 1e-6) continue;
      // Outward in the outline's plane: (dy, −dx) for a counter-clockwise ring (and into the hole for a clockwise one).
      const pts = [place(x0, y0, s0), place(x1, y1, s0), place(x1, y1, s1), place(x0, y0, s1)];
      const n = unit3(sub3(place(y1 - y0, -(x1 - x0), s0), place(0, 0, s0)));
      faces.push({ pts, n });
    }
  }
  const o0 = place(0, 0, s0);
  const along = unit3(sub3(place(0, 0, s1), o0));
  faces.push({ pts: outer.map(([x, y]) => place(x, y, s1)), holes: inner.map((h) => h.map(([x, y]) => place(x, y, s1))), n: along });
  faces.push({ pts: outer.map(([x, y]) => place(x, y, s0)), holes: inner.map((h) => h.map(([x, y]) => place(x, y, s0))), n: mul3(along, -1) });
  return faces;
}

/** Superelliptic section ring of a hull (as `casco` in src/ferrocarriles-historicos.ts builds it), in the section plane. */
export const sectionRing = ([, w, h, z0, n], steps) =>
  Array.from({ length: steps }, (_, a) => {
    const ang = -Math.PI / 2 + (a / steps) * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const e = 2 / n;
    return [w * Math.sign(c) * Math.abs(c) ** e, z0 + h / 2 + (h / 2) * Math.sign(s) * Math.abs(s) ** e];
  });

export { cross3 };
