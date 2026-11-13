// Teselas que se solapan en una capa WebGL propia (12-11, crítico del reel Necoclí → ISS, t = 27–27,5 s: «rectángulo
// claro con oleaje» sobre el golfo). getVisibleCoordinates() de MapLibre devuelve también la tesela madre que guarda
// mientras cargan sus hijas (solo quita la madre si TODAS sus hijas están): las capas propias (agua viva, costa viva)
// pintaban la madre y las hijas cargadas encima, el efecto salía dos veces en el hueco de cada hija (brillo y oleaje
// dobles) y se leía un rectángulo. MapLibre lo evita en sus capas ráster con la plantilla (stencil); aquí cada tesela
// recibe los rectángulos de sus descendientes dibujadas y el sombreador los descarta: manda siempre la de más detalle.
type Coord = {wrap: number; overscaledZ: number; canonical: {x: number; y: number; z: number}};

/** Máximo de recortes por tesela que admite el sombreador (uniform vec4[MAX_RECORTES]). */
export const MAX_RECORTES = 64;

/**
 * Para cada coordenada, los rectángulos (u0, v0, u1, v1 en 0..1 de su tesela) que cubren otras teselas dibujadas de
 * más detalle (z canónico mayor) dentro de ella. Si hay más de MAX_RECORTES se juntan en su caja (lo normal: 4–16 hijas).
 */
export const recortesTeselas = <C extends Coord>(coords: C[]): Map<C, Float32Array> => {
  const r = new Map<C, Float32Array>();
  for (const c of coords) {
    const {x, y, z} = c.canonical;
    const rects: number[][] = [];
    for (const d of coords) {
      const k = d.canonical.z - z;
      if (k <= 0 || d.wrap !== c.wrap) continue;
      if (d.canonical.x >> k !== x || d.canonical.y >> k !== y) continue;
      const n = 2 ** k, u0 = d.canonical.x / n - x, v0 = d.canonical.y / n - y;
      rects.push([u0, v0, u0 + 1 / n, v0 + 1 / n]);
    }
    if (rects.length > MAX_RECORTES) {
      // Muchas nietas: se juntan las que caen en cada cuadrante de la madre (siguen siendo rectángulos exactos si el
      // cuadrante está completo; si no, se pierde algo de solape en ese cuadrante, nunca se abre un hueco).
      const caja = (l: number[][]) => [Math.min(...l.map((q) => q[0])), Math.min(...l.map((q) => q[1])), Math.max(...l.map((q) => q[2])), Math.max(...l.map((q) => q[3]))];
      const cuad = [0, 1, 2, 3].map((i) => rects.filter((q) => (q[0] >= 0.5 ? 1 : 0) + (q[1] >= 0.5 ? 2 : 0) === i))
        .filter((l) => l.length && l.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0) >= 0.25 - 1e-9).map(caja);
      rects.length = 0;
      rects.push(...cuad);
    }
    const a = new Float32Array(MAX_RECORTES * 4).fill(-1);
    rects.slice(0, MAX_RECORTES).forEach((q, i) => a.set(q, i * 4));
    r.set(c, a);
  }
  return r;
};

/** GLSL: true si la coordenada de tesela uv (0..1) cae en un recorte (lo pinta una tesela de más detalle). */
export const GLSL_RECORTES = `
uniform vec4 u_recortes[${MAX_RECORTES}];
bool recortado(vec2 uv) {
  for (int i = 0; i < ${MAX_RECORTES}; i++) {
    vec4 q = u_recortes[i];
    if (q.x < 0.0) break;
    if (uv.x >= q.x && uv.x < q.z && uv.y >= q.y && uv.y < q.w) return true;
  }
  return false;
}`;
