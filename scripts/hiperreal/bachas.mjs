// Detector de «bachas» en un fotograma del estilo Hiperreal: zonas grandes de color liso (rellenos vectoriales planos,
// teselas que no cargaron, viñetas con anillo) donde debería verse la textura de la foto de satélite. Función pura sobre
// RGBA (ImageData): se ejecuta dentro del navegador (pag.evaluate(`(${medirBachas})(…)`)) o en Node.
// Método: medias de luminancia y croma por bloques de 8 px (el grano por píxel se promedia y no cuenta como textura);
// una ventana de 8×8 bloques (64 px) es «lisa» si la desviación de sus medias es < `umbral` (0,6 de 255: un relleno vectorial o un
// fondo sin tesela; el agua real de la foto, por turbia que sea, pasa de 1). Se ignora la franja baja
// de la línea de fuentes. Devuelve la fracción lisa del cuadro y la mayor mancha lisa conexa (en fracción del cuadro).
export function medirBachas(d, w, h, umbral = 0.6) {
  const B = 8;
  const bw = Math.floor(w / B), bh = Math.floor(Math.floor(h * 0.9) / B);
  const L = new Float32Array(bw * bh), C = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let l = 0, c = 0;
    for (let y = by * B; y < by * B + B; y++) for (let x = bx * B; x < bx * B + B; x++) {
      const i = (y * w + x) * 4;
      l += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      c += d[i + 2] - d[i]; // eje azul–rojo: distingue un azul liso de una foto con matices
    }
    L[by * bw + bx] = l / (B * B);
    C[by * bw + bx] = c / (B * B);
  }
  const V = 8;
  const vw = bw - V + 1, vh = bh - V + 1;
  const liso = new Uint8Array(Math.max(0, vw * vh));
  let lisas = 0;
  for (let vy = 0; vy < vh; vy++) for (let vx = 0; vx < vw; vx++) {
    let s = 0, s2 = 0, t = 0, t2 = 0;
    for (let y = vy; y < vy + V; y++) for (let x = vx; x < vx + V; x++) {
      const l = L[y * bw + x], c = C[y * bw + x];
      s += l; s2 += l * l; t += c; t2 += c * c;
    }
    const n = V * V;
    const desv = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) + 0.5 * Math.sqrt(Math.max(0, t2 / n - (t / n) ** 2));
    if (desv < umbral) { liso[vy * vw + vx] = 1; lisas++; }
  }
  // Mayor mancha lisa conexa (4 vecinos).
  let mayor = 0;
  const visto = new Uint8Array(liso.length);
  for (let i = 0; i < liso.length; i++) {
    if (!liso[i] || visto[i]) continue;
    let n = 0;
    const pila = [i];
    visto[i] = 1;
    while (pila.length) {
      const j = pila.pop();
      n++;
      const x = j % vw, y = (j - x) / vw;
      for (const k of [x > 0 ? j - 1 : -1, x < vw - 1 ? j + 1 : -1, y > 0 ? j - vw : -1, y < vh - 1 ? j + vw : -1]) {
        if (k >= 0 && liso[k] && !visto[k]) { visto[k] = 1; pila.push(k); }
      }
    }
    mayor = Math.max(mayor, n);
  }
  const total = Math.max(1, vw * vh);
  return {liso: lisas / total, mayor: mayor / total};
}
