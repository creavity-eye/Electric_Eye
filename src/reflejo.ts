// Control de calidad: ¿hay una copia reflejada del mapa en la parte de abajo del cuadro?
// Síntoma visto en la vista previa con tarjeta gráfica y escala de pantalla al 150 %: el último tercio mostraba el
// mapa volteado (y a veces también a izquierda y derecha, como un caleidoscopio). Un mapa real casi nunca se parece a
// sí mismo volteado, así que se busca un eje horizontal y0 tal que la franja de abajo se parezca mucho a la de encima
// del eje leída al revés (fila y ↔ fila 2·y0 − y).

/** Reduce un fotograma en gris (ancho w) a unos 96 px de ancho promediando bloques. */
const reducir = (g: Float32Array, w: number, h: number, ancho = 96) => {
  const k = Math.max(1, Math.floor(w / ancho));
  const W = Math.floor(w / k);
  const H = Math.floor(h / k);
  const r = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += g[(y * k + j) * w + x * k + i];
      r[y * W + x] = s / (k * k);
    }
  }
  return {r, W, H};
};

/** Desenfoque de caja de radio rad. */
const suavizar = (a: Float32Array, W: number, H: number, rad = 1) => {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      let n = 0;
      for (let j = -rad; j <= rad; j++) {
        for (let i = -rad; i <= rad; i++) {
          const yy = y + j;
          const xx = x + i;
          if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
          s += a[yy * W + xx];
          n++;
        }
      }
      o[y * W + x] = s / n;
    }
  }
  return o;
};

/** Correlación de Pearson entre la franja [y1, y2) y la fuente leída en (fx(x), fy(y)). null si la franja es plana. */
const correlacion = (a: Float32Array, W: number, y1: number, y2: number, fy: (y: number) => number, fx: (x: number) => number) => {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  const x1 = Math.floor(W * 0.04);
  const x2 = Math.ceil(W * 0.96);
  for (let y = y1; y < y2; y++) {
    const yy = fy(y);
    for (let x = x1; x < x2; x++) {
      const p = a[y * W + x];
      const q = a[yy * W + fx(x)];
      n++;
      sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
    }
  }
  const va = saa - (sa * sa) / n;
  const vb = sbb - (sb * sb) / n;
  // Franja casi lisa (mar abierto): la correlación no dice nada.
  if (n === 0 || va / n < 4 || vb / n < 4) return null;
  return (sab - (sa * sb) / n) / Math.sqrt(va * vb);
};

export type Reflejo = {r: number; eje: number; lados: boolean};

/**
 * Mide el parecido entre la franja de abajo (78–97 % del alto, donde el reflejo pesa más) y lo que hay encima de un eje y0 (45–82 %: escala de pantalla de ×1,25 a ×2) leído al
 * revés; también con reflejo izquierda/derecha respecto a x0 = y0·ancho (el caso del caleidoscopio). Devuelve el
 * mejor eje y su correlación. Para el aviso se compara con la de la misma franja desplazada sin voltear: un cuadro
 * liso o repetitivo se parece a todo; uno reflejado solo a sí mismo volteado.
 */
export const medirReflejo = (gris: Float32Array, w: number, h: number): Reflejo & {control: number} => {
  const {r, W, H} = reducir(gris, w, h);
  // Paso banda: sin el grano fino (el reflejo sale desenfocado) y sin los degradados grandes (viñeta, mar que se
  // aclara hacia abajo), que se parecen a todo. Quedan costas, rótulos, piezas: lo que delata una copia volteada.
  const fino = suavizar(r, W, H, 1);
  const grueso = suavizar(r, W, H, 7);
  const a = fino.map((v, i) => v - grueso[i]);
  const y2 = Math.floor(H * 0.97);
  // Solo filas a más del 8 % del alto del eje: cerca del eje cualquier imagen suave se parece a sí misma volteada.
  const hueco = Math.ceil(H * 0.08);
  let mejor: Reflejo = {r: -1, eje: 0, lados: false};
  // El eje se busca de media en media fila (la correlación cae en picado a una fila del eje bueno).
  for (let e2 = Math.ceil(H * 0.9); e2 <= Math.floor(H * 1.64); e2++) {
    const e = e2 / 2;
    const f = e / H;
    const y1 = Math.max(Math.floor(H * 0.78), Math.ceil(e + hueco));
    if (y2 - y1 < H * 0.08 || 2 * e - y2 < 0) continue;
    const fy = (y: number) => Math.min(H - 1, Math.max(0, Math.round(2 * e - y)));
    const variantes: [boolean, (x: number) => number][] = [[false, (x) => x]];
    // Caleidoscopio: eje vertical en la misma fracción del ancho (fondo capturado a 1/k en los dos ejes), ± 1 columna.
    for (const dx of [-1, -0.5, 0, 0.5, 1]) {
      const ex = Math.round(f * W * 2) / 2 + dx;
      variantes.push([true, (x) => (x > ex ? Math.max(0, Math.round(2 * ex - x)) : x)]);
    }
    for (const [lados, fx] of variantes) {
      const c = correlacion(a, W, y1, y2, fy, fx);
      if (c !== null && c > mejor.r) mejor = {r: +c.toFixed(3), eje: +f.toFixed(3), lados};
    }
  }
  // Control: la franja contra el cuadro desplazado hacia arriba (sin voltear), a distancias parecidas. Un cuadro liso
  // o repetitivo se parece a sí mismo desplazado; uno reflejado solo volteado.
  const y1 = Math.floor(H * 0.78);
  let control = -1;
  for (let k = 0.16; k <= 0.5; k += 0.04) {
    const d = Math.round(H * k);
    control = Math.max(control, correlacion(a, W, y1, y2, (y) => Math.max(0, y - d), (x) => x) ?? -1);
  }
  return {...mejor, control: +control.toFixed(3)};
};

/** ¿Es un reflejo? Correlación alta con el cuadro volteado y bastante mayor que con el mismo cuadro sin voltear. */
export const esReflejo = (m: Reflejo & {control: number}) => m.r > 0.55 && m.r - m.control > 0.25;
