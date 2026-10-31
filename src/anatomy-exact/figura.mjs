// «Anatomy exact»: turns the primitives a railway piece was built from (src/ferrocarriles-historicos.ts, recorded by
// `grabarPrimitivas`) into a real Anatomy kit figure. Every primitive becomes the kit solid of the same shape and size
// (boxes and sector plates → G.prismOf, cylinders, domes and chimneys → G.lathe / G.solidOf, rods → G.disc along their
// axis, wheels → a turned tyre with rim, hub and spokes drawn on the face you see, rings → G.ringBand, rivets → dots),
// shaded in the kit's four tones and ordered by the kit's own depth solver (audit.mjs `settle`, true ray-cast depth at
// rest and apart). Items carry their assembly and its explode vector, so the page can take the piece apart like the
// Raptor. World units are centimetres (the kit works in units of about 1 px of the real thing).
import * as k from "../anatomy-kit/iso-kit.mjs";
import * as G from "../anatomy-kit/lathe.mjs";
import * as A from "../anatomy-kit/audit.mjs";

const U = 100;
const { add3, sub3, mul3, dot3, len3, unit3 } = G;

const apply = (m, [x, y, z]) => [(m[0] * x + m[4] * y + m[8] * z + m[12]) * U, (m[1] * x + m[5] * y + m[9] * z + m[13]) * U, (m[2] * x + m[6] * y + m[10] * z + m[14]) * U];
const turn = (m, [x, y, z]) => unit3([m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]);
const cm = (v) => v.map((c) => c * U);

/** Bends a point round the plan curve the piece uses (`grupo(…, curva)`), as the 3D builder does. */
const bender = (curva) => {
  if (!curva) return { point: (p) => p, dir: (d) => d };
  const R = curva * U;
  return {
    point: ([x, y, z]) => {
      const t = y / R;
      return [(R + x) * Math.cos(t) - R, (R + x) * Math.sin(t), z];
    },
    dir: (d, at) => {
      const t = at[1] / R;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return [d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]];
    },
  };
};

/** Kit frame for a part: origin, axis and two radial directions, bent with the piece. */
const frame = (bend, o, a, u, v) => {
  const p = bend.point(o);
  return G.frameOf(p, unit3(bend.dir(a, o)), unit3(bend.dir(u, o)), unit3(bend.dir(v, o)));
};

const dedupe = (profile) => profile.filter((p, i) => i === 0 || Math.abs(p[0] - profile[i - 1][0]) > 1e-6 || Math.abs(p[1] - profile[i - 1][1]) > 1e-6);

/** Light parts (brass bands, rods, pipes) take the mid tone, bodies the high tone: the kit's tone hierarchy. */
const toneFor = (prim, size) => (size < 9 ? "mid" : "hi");

/**
 * Shapes and drawing of one primitive. Returns `{ center, solids: [{ paths, shape, tone, inner, extra }], dots }`
 * in world cm, or null when there is nothing to draw.
 */
function partOf(prim, P, bend) {
  const f = prim.forma;
  const m = prim.m;
  const origin = apply(m, [0, 0, 0]);
  const X = turn(m, [1, 0, 0]);
  const Y = turn(m, [0, 1, 0]);
  const Z = turn(m, [0, 0, 1]);
  switch (f.tipo) {
    case "BoxGeometry": {
      const w = f.width * U, l = f.height * U, h = f.depth * U;
      const F = frame(bend, origin, Z, X, Y);
      const poly = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]];
      return { center: F.o, size: Math.min(w, l, h), solids: [{ paths: G.prismOf(F, poly, -h / 2, h / 2, P), shape: A.prism(F, poly, -h / 2, h / 2) }] };
    }
    case "CylinderGeometry": {
      const rT = f.radiusTop * U, rB = f.radiusBottom * U, h = f.height * U;
      const full = !(f.thetaLength < Math.PI * 2 - 1e-6);
      if (full) {
        const F = frame(bend, origin, Y, Z, X);
        const meridian = rT < 1e-6 && rB < 1e-6 ? null : [[-h / 2, 0], [-h / 2, rB], [h / 2, rT], [h / 2, 0]];
        if (!meridian) return null;
        return { center: F.o, frame: F, size: Math.min(h, 2 * Math.max(rT, rB)), solids: [{ paths: G.lathe(meridian, F, P), shape: A.lathe(F, meridian) }] };
      }
      // An open part of a cylinder (a curved roof sheet): its section in the plane across the axis, 4 cm thick.
      const F = frame(bend, origin, Y, Z, X);
      const t0 = f.thetaStart, t1 = f.thetaStart + f.thetaLength;
      const r = Math.max(rT, rB), thick = 4;
      const arc = (radius) => Array.from({ length: 17 }, (_, i) => {
        const t = t0 + ((t1 - t0) * i) / 16;
        return [radius * Math.cos(t), radius * Math.sin(t)];
      });
      const poly = [...arc(r), ...arc(r - thick).reverse()];
      return { center: G.pointOf(F, 0, r, (t0 + t1) / 2), size: thick, solids: [{ paths: G.prismOf(F, poly, -h / 2, h / 2, P), shape: A.prism(F, poly, -h / 2, h / 2) }] };
    }
    case "torno": {
      const F = frame(bend, origin, [0, 0, 1], [1, 0, 0], [0, 1, 0]);
      const profile = dedupe(f.perfil.map(([r, h]) => [h * U, r * U]));
      let paths;
      try {
        paths = G.solidOf(profile, F, P, { smooth: true });
      } catch {
        paths = G.solidOf(profile, F, P);
      }
      const top = profile[profile.length - 1][0];
      return { center: G.pointOf(F, top / 2, 0, 0), size: Math.max(...profile.map(([, r]) => r)) * 2, solids: [{ paths, shape: A.solid(F, profile) }] };
    }
    case "barra": {
      const a = bend.point(cm(f.a)), b = bend.point(cm(f.b)), r = f.r * U;
      const length = len3(sub3(b, a));
      if (length < 1e-3) return null;
      const along = G.frameAlong(a, sub3(b, a));
      return { center: G.pointOf(along, length / 2, 0, 0), size: r * 2, solids: [{ paths: G.disc(0, length, r, along, P), shape: A.disc(along, 0, length, r) }] };
    }
    case "anillo": {
      const F = frame(bend, origin, X, Y, Z);
      const w = f.ancho * U;
      return { center: F.o, size: w, solids: [{ paths: G.ringBand(-w / 2, w / 2, f.rInt * U, f.rExt * U, F, P), shape: A.ring(F, -w / 2, w / 2, f.rInt * U, f.rExt * U) }] };
    }
    case "sector": {
      // A counterweight: a ring sector in the wheel plane (shape x → −z, shape y → y after the builder's rotateY).
      const F = frame(bend, origin, X, Y, Z);
      const w = f.ancho * U;
      const arc = (radius, from, to) => Array.from({ length: 13 }, (_, i) => {
        const t = from + ((to - from) * i) / 12;
        return [radius * U * Math.sin(t), -radius * U * Math.cos(t)];
      });
      const poly = [...arc(f.rExt, f.a0, f.a1), ...arc(f.rInt, f.a1, f.a0)];
      return { center: F.o, size: w, solids: [{ paths: G.prismOf(F, poly, -w / 2, w / 2, P), shape: A.prism(F, poly, -w / 2, w / 2) }] };
    }
    case "TorusGeometry": {
      const F = frame(bend, origin, Z, X, Y);
      const R = f.radius * U, t = f.tube * U;
      return { center: F.o, size: t * 2, solids: [{ paths: G.ringBand(-t, t, Math.max(0, R - t), R + t, F, P), shape: A.ring(F, -t, t, Math.max(0, R - t), R + t) }] };
    }
    case "SphereGeometry": {
      const r = f.radius * U;
      const at = bend.point(origin);
      if (r < 4) return { center: at, size: r * 2, solids: [], dots: [at] };
      return { center: at, size: r * 2, solids: [{ paths: G.sphereOf(at, r, P), shape: A.ball(at, r) }] };
    }
    case "rueda": {
      const c = cm(f.c);
      const side = Math.sign(f.c[0]) || 1;
      const r = f.r * U, w = f.ancho * U;
      const F = frame(bend, c, [side, 0, 0], [0, 1, 0], [0, 0, 1]);
      const V = G.viewOf(P);
      const out = dot3(F.a, V) > 0;
      const face = out ? w / 2 : -w / 2;
      const lines = [G.circleOf(F, face, r * 0.88, P), G.circleOf(F, face, r * 0.8, P), G.circleOf(F, face, r * 0.16, P)];
      if (f.radios > 0) lines.push(G.spokesOf(F, face, r * 0.16, r * 0.8, f.radios, P));
      const inner = k.lineSvg(lines.join(""), { tone: "mid" });
      const solids = [];
      // The flange is a ring on the inner side of the tyre (anillo r·1.07 → r·0.95 in the model), so the spokes show through it.
      const flange = f.pestana ? { paths: G.ringBand(-w * 0.45 - 1.25, -w * 0.45 + 1.25, r * 0.95, r * 1.07, F, P), shape: A.ring(F, -w * 0.45 - 1.25, -w * 0.45 + 1.25, r * 0.95, r * 1.07), tone: "mid" } : null;
      const tyre = { paths: G.disc(-w / 2, w / 2, r, F, P), shape: A.disc(F, -w / 2, w / 2, r), inner };
      const hubLength = w * 0.65;
      const hub = { paths: G.disc(face, face + (out ? 1 : -1) * Math.min(4, hubLength * 0.3), r * 0.16, F, P), shape: A.disc(F, Math.min(face, face + (out ? 1 : -1) * Math.min(4, hubLength * 0.3)), Math.max(face, face + (out ? 1 : -1) * Math.min(4, hubLength * 0.3)), r * 0.16), tone: "mid" };
      if (flange) solids.push(flange);
      solids.push(tyre);
      solids.push(hub);
      return { center: F.o, size: r * 2, solids, wheel: true };
    }
    default: {
      // Any other geometry: the box it fills (its local bounds), turned and placed like the part.
      const [lo, hi] = f.caja ?? [[0, 0, 0], [0, 0, 0]];
      const size = sub3(hi, lo).map((v) => v * U);
      if (size.every((v) => v < 1e-3)) return null;
      const mid = mul3(add3(lo, hi), 0.5);
      const F = frame(bend, apply(m, mid), Z, X, Y);
      const [w, l, h] = size.map((v) => Math.max(v, 0.5));
      const poly = [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]];
      return { center: F.o, size: Math.min(w, l, h), solids: [{ paths: G.prismOf(F, poly, -h / 2, h / 2, P), shape: A.prism(F, poly, -h / 2, h / 2) }] };
    }
  }
}

/** Assembly a primitive belongs to: the builder's own name, else what the part is (wheels, rods) or the body. */
const assemblyOf = (prim) => {
  if (prim.parte) return prim.parte;
  // The Objects viewer's naming context (enCtx in src/ferrocarriles-historicos.ts), same names as its assemblies.
  const ctx = { tender: "Tender", chimney: "Chimney", "buffer beam": "Buffer beam", bogie: "Bogies", wheelset: "Bogies", pantograph: "Pantograph", driving: "Driving wheels", gangway: "Body" }[prim.ctx];
  if (ctx) return ctx;
  if (prim.forma.tipo === "rueda" || prim.forma.tipo === "sector") return "Wheels";
  if (prim.forma.tipo === "barra") return "Rods and rails";
  return "Body";
};

/** The corners of a primitive's local bounds, in world cm: what it occupies, for the plinth and the camera fit. */
const reachOf = (prim) => {
  const f = prim.forma;
  const box = (lo, hi) => {
    const out = [];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) out.push(apply(prim.m, [x, y, z]));
    return out;
  };
  switch (f.tipo) {
    case "BoxGeometry": return box([-f.width / 2, -f.height / 2, -f.depth / 2], [f.width / 2, f.height / 2, f.depth / 2]);
    case "CylinderGeometry": {
      const r = Math.max(f.radiusTop, f.radiusBottom);
      return box([-r, -f.height / 2, -r], [r, f.height / 2, r]);
    }
    case "torno": {
      const r = Math.max(...f.perfil.map(([x]) => x));
      return box([-r, -r, 0], [r, r, Math.max(...f.perfil.map(([, h]) => h))]);
    }
    case "barra": return [cm(f.a), cm(f.b)];
    case "rueda": {
      const [x, y, z] = f.c, r = f.r * 1.07;
      return [[x - f.ancho, y - r, z - r], [x + f.ancho, y + r, z + r]].map(cm);
    }
    default: {
      const [lo, hi] = f.caja ?? [[0, 0, 0], [0, 0, 0]];
      return box(lo, hi);
    }
  }
};

/**
 * Bands: a thin full cylinder (≤ 8 cm long) round a bigger cylinder on the same axis, standing proud of it by a little
 * (a boiler hoop, a cylinder cover). The kit draws such a band as seams on its host (`G.arcOf`, only the arc you see),
 * not as a separate disc whose face would show through the host. Returns Map(bandIndex → { host, s, r, h }).
 */
function bandsOf(prims) {
  const cyl = (p) => p.forma.tipo === "CylinderGeometry" && !(p.forma.thetaLength < Math.PI * 2 - 1e-6);
  const info = prims.map((p) => (cyl(p) ? { o: apply(p.m, [0, 0, 0]), a: turn(p.m, [0, 1, 0]), r: Math.max(p.forma.radiusTop, p.forma.radiusBottom) * U, h: p.forma.height * U } : null));
  const out = new Map();
  info.forEach((band, i) => {
    if (!band || band.h > 8) return;
    let best = -1;
    info.forEach((host, j) => {
      if (!host || j === i || host.h <= band.h * 2) return;
      if (len3(G.cross3(host.a, band.a)) > 0.02) return;
      const d = sub3(band.o, host.o);
      const s = dot3(d, host.a);
      if (Math.abs(s) > host.h / 2 + 0.5 || len3(sub3(d, mul3(host.a, s))) > 1) return;
      if (!(band.r > host.r * 0.97 && band.r < host.r * 1.2 + 2)) return;
      if (best < 0 || info[best].h < host.h) best = j;
    });
    if (best >= 0) out.set(i, { host: best, s: dot3(sub3(band.o, info[best].o), info[best].a), r: band.r, h: band.h });
  });
  return out;
}

/** Display plinth: a short length of track under the wheels (rails on the model's own wheel lines) on a low base. */
function plinthOf(prims, lo, hi, P) {
  const wheels = prims.filter((p) => p.forma.tipo === "rueda");
  const pad = 30, side = 14;
  const plan = { x: lo[0] - side, y: lo[1] - pad, w: hi[0] - lo[0] + side * 2, d: hi[1] - lo[1] + pad * 2, r: 6 };
  const parts = [];
  const shapes = [];
  const railH = 6, sleeperH = 5, baseH = 10;
  const z0 = -railH - sleeperH - baseH;
  const base = k.slabOf(plan, z0, baseH, P, 8, 0.8);
  parts.push(`<path class="iso-halo" d="${base.fill}"/>`);
  // A ruler along the near long edge in true centimetres (minor tick 10 cm, major 50 cm), screws at the corners.
  const top = z0 + baseH;
  const ticks = k.topTicks(plan.y + 8, plan.y + plan.d - 8, 10, 5, plan.x + plan.w - 2.5, top, [-2.2, -4.4], P, "y");
  const strip = k.lineSvg(k.lineOnTop([plan.x + plan.w - 2.5, plan.y + 8], [plan.x + plan.w - 2.5, plan.y + plan.d - 8], top, P), { tone: "lo" });
  const screws = k.dotsSvg(k.corners(plan, 5).map(([x, y]) => k.iso([x, y, top], P)), { size: 0.55, tone: "hi" });
  parts.push(k.solidSvg(base, { tone: "mid", inner: k.lineSvg(k.planOutline(k.insetPlan(plan, 8), top, P), { tone: "faint" }) + strip + k.lineSvg(ticks.minor, { tone: "lo" }) + k.lineSvg(ticks.major, { tone: "mid" }) }) + screws);
  shapes.push(A.slab(plan, z0, baseH, { name: "stand.plinth", ground: true }));
  const xs = [...new Set(wheels.map((p) => Math.round(Math.abs(p.forma.c[0]) * U)))];
  const rail = xs.length ? Math.max(...xs) : 0;
  if (rail > 0) {
    const sl = { y0: plan.y + 12, y1: plan.y + plan.d - 12 };
    const across = rail + 22;
    const back = [], front = [];
    for (let y = sl.y0; y <= sl.y1 - 10; y += 26) {
      const p = { x: -across, y, w: across * 2, d: 10, r: 0.6 };
      const svg = k.solidSvg(k.slabOf(p, z0 + baseH, sleeperH, P, 2, 0.4), { tone: "mid" });
      back.push({ y, svg });
    }
    // Sleepers far to near, then the two rails (far rail first).
    const V = G.viewOf(P);
    back.sort((a, b) => dot3([0, a.y, 0], V) - dot3([0, b.y, 0], V));
    parts.push(...back.map((b) => b.svg));
    const rails = [-rail, rail].sort((a, b) => dot3([a, 0, 0], V) - dot3([b, 0, 0], V));
    for (const x of rails) {
      const p = { x: x - 3, y: plan.y + 4, w: 6, d: plan.d - 8, r: 0.4 };
      parts.push(k.solidSvg(k.slabOf(p, -railH, railH, P, 2, 0.4), { tone: "mid" }));
      front.push(x);
    }
  }
  return { svg: parts.join(""), points: [[plan.x, plan.y, z0], [plan.x + plan.w, plan.y + plan.d, z0], [plan.x, plan.y + plan.d, z0], [plan.x + plan.w, plan.y, z0]] };
}

/** Primitive kinds the converter redraws exactly; anything else falls back to its bounding box. */
export const EXACT_KINDS = ["BoxGeometry", "CylinderGeometry", "torno", "barra", "rueda", "anillo", "sector", "TorusGeometry", "SphereGeometry"];
export const approximatedIn = (rec) => rec.prims.filter((p) => !EXACT_KINDS.includes(p.forma.tipo)).length;

export const SPRING = { stagger: 0.05, stiffness: 64, damping: 14.2, substeps: 4 };

/**
 * Builds the figure. `rec` is `grabarPrimitivas(key)`; returns the SVG body, the items' explode data and the assemblies.
 * `light` uses the kit's light theme (white solids). Time grows with the number of overlapping parts.
 */
export function buildFigure(rec, { width = 1000, height = 500, azimuth = 33, label = "" } = {}) {
  const bend = bender(rec.curva);
  const prims = rec.prims;
  const pieces = [];
  for (const prim of prims) if (!pieces.includes(assemblyOf(prim))) pieces.push(assemblyOf(prim));

  // Explode vectors: each assembly leaves the centre of the piece along its own offset, more upwards than sideways,
  // and parts on either side of the centreline (wheels, rods, side frames) also step out to their side.
  const all = prims.flatMap(reachOf).map(bend.point);
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i])));
  const mid = mul3(add3(lo, hi), 0.5);
  const span = sub3(hi, lo);
  const centreOf = new Map();
  for (const id of pieces) {
    const pts = prims.filter((p) => assemblyOf(p) === id).flatMap(reachOf).map(bend.point);
    centreOf.set(id, mul3(pts.reduce(add3, [0, 0, 0]), 1 / pts.length));
  }
  // An assembly built in left/right pairs (wheels, rods, side frames: no part on the centreline) also opens sideways.
  const xOf = (prim) => (prim.forma.tipo === "rueda" ? prim.forma.c[0] * U : prim.forma.tipo === "barra" ? ((prim.forma.a[0] + prim.forma.b[0]) / 2) * U : apply(prim.m, [0, 0, 0])[0]);
  const paired = new Set(pieces.filter((id) => prims.filter((p) => assemblyOf(p) === id).every((p) => Math.abs(xOf(p) - mid[0]) > span[0] * 0.12)));
  const ranks = new Map(pieces.map((id) => [id, centreOf.get(id)[2]]));
  const byHeight = [...pieces].sort((a, b) => ranks.get(a) - ranks.get(b));
  // The lowest assembly stays on the plinth; the others rise in order of height, as in an exploded drawing.
  const moveOf = (id, x) => {
    const c = centreOf.get(id);
    const level = pieces.length > 1 ? byHeight.indexOf(id) / (pieces.length - 1) : 0;
    const along = (c[1] - mid[1]) * 0.3;
    const up = level * span[2] * 0.5;
    const out = paired.has(id) ? Math.sign(x - mid[0]) * span[0] * 0.45 : 0;
    return [out, along, up];
  };

  const restPoints = all;
  const apartPoints = prims.flatMap((prim) => {
    const id = assemblyOf(prim);
    return reachOf(prim).map(bend.point).map((p) => add3(p, moveOf(id, xOf(prim))));
  });
  const P0 = k.fitProjection([...restPoints, ...apartPoints], width, height, { pad: 18, azimuth });
  const plinth0 = plinthOf(prims, lo, hi, P0);
  const P = k.fitProjection([...restPoints, ...apartPoints, ...plinth0.points], width, height, { pad: 14, azimuth });
  const plinth = plinthOf(prims, lo, hi, P);
  const bands = bandsOf(prims);
  const seams = new Map();
  for (const [, b] of bands) seams.set(b.host, [...(seams.get(b.host) ?? []), b]);

  const t0 = performance.now();
  const R = A.recorder(P, { order: pieces, spring: SPRING });
  const dots = [];
  prims.forEach((prim, index) => {
    if (bands.has(index)) return;
    const part = partOf(prim, P, bend);
    if (!part) return;
    if (seams.has(index) && part.frame) {
      const F = part.frame;
      const d = seams.get(index).flatMap((b) => (b.h * G.scaleOf(P) > 2.2 ? [b.s - b.h / 2, b.s + b.h / 2] : [b.s]).map((s) => G.arcOf(F, s, part.solids[0] ? b.r * 0.995 : b.r, P))).join("");
      part.solids[0].inner = (part.solids[0].inner ?? "") + k.lineSvg(d, { tone: "mid" });
    }
    const id = assemblyOf(prim);
    const move = moveOf(id, xOf(prim));
    if (part.dots) dots.push(...part.dots.map((p) => ({ p, id, move })));
    if (!part.solids.length) return;
    const tone = toneFor(prim, part.size);
    const svg = part.solids.map((s) => k.solidSvg(s.paths, { tone: s.tone ?? tone, crease: "faint", inner: s.inner ?? "" })).join("");
    R.put({ piece: id, at: part.center, move, svg, shapes: part.solids.map((s) => R.solid(s.shape)), name: R.nameFor(`${id}.${prim.forma.tipo}`) });
  });
  // Rivets: dots on the part they sit on, drawn after it.
  for (const d of dots) R.put({ piece: d.id, at: d.p, bias: 0.5, move: d.move, svg: k.dotsSvg([k.iso(d.p, P)], { size: 0.45, tone: "hi" }), shapes: [] });

  const built = performance.now();
  A.settle(R, P, { states: [0, 1, 0.5], step: 0.5 });
  const settleMs = performance.now() - built;
  const items = R.items.slice().sort((a, b) => a.key - b.key);

  const o = k.iso([0, 0, 0], P);
  const screen = (v) => {
    const p = k.iso(v, P);
    return [p[0] - o[0], p[1] - o[1]];
  };
  const V = A.cameraBasis(P).V;
  const halo = plinth.svg;
  return {
    width,
    height,
    label,
    halo,
    pieces,
    settleMs,
    approximated: approximatedIn(rec),
    buildMs: built - t0,
    items: items.map((item) => ({ piece: item.piece, key: item.key, lift: dot3(item.move, V), shift: screen(item.move), svg: item.svg })),
  };
}
