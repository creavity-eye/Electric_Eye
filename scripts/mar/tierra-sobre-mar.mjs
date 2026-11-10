// Detector de «tierra sobre el mar» en un fotograma (queja del 10-11, Starship desde Necoclí: un bloque beige de borde
// recto tapaba el mar). Función pura sobre RGBA (ImageData o PNG decodificado), usable en Node o en el navegador.
// Entradas: píxeles, tamaño, máscara de agua REAL (1 = mar según la costa de OSM/Natural Earth proyectada en el cuadro)
// y el color de la tierra del estilo. Se erosiona la máscara `orilla` px (la costa de Natural Earth yerra y el plano la
// afina: la franja costera no cuenta) y se buscan dentro las manchas conexas del color de la tierra (distancia RGB <
// `tol`). Devuelve la mayor mancha (fracción del cuadro), la fracción total y si su borde con el agua es una recta larga
// (≥ `recta` px alineados a ±2 px: el filo de una tesela que falta).
export function medirTierraSobreMar(d, w, h, agua, tierra, {tol = 30, orilla = 12, recta = 160} = {}) {
  // Erosión de la máscara (dos pasadas separables de mínimo).
  const tmp = new Uint8Array(w * h), m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let ultimo = -1e9;
    const fila = y * w;
    const izq = new Int32Array(w);
    for (let x = 0; x < w; x++) { if (!agua[fila + x]) ultimo = x; izq[x] = x - ultimo; }
    ultimo = 1e9;
    for (let x = w - 1; x >= 0; x--) { if (!agua[fila + x]) ultimo = x; tmp[fila + x] = Math.min(izq[x], ultimo - x) > orilla ? 1 : 0; }
  }
  for (let x = 0; x < w; x++) {
    let ultimo = -1e9;
    const arr = new Int32Array(h);
    for (let y = 0; y < h; y++) { if (!tmp[y * w + x]) ultimo = y; arr[y] = y - ultimo; }
    ultimo = 1e9;
    for (let y = h - 1; y >= 0; y--) { if (!tmp[y * w + x]) ultimo = y; m[y * w + x] = Math.min(arr[y], ultimo - y) > orilla ? 1 : 0; }
  }
  const es = new Uint8Array(w * h);
  let total = 0, mar = 0;
  for (let i = 0; i < w * h; i++) {
    if (!m[i]) continue;
    mar++;
    const dr = d[i * 4] - tierra[0], dg = d[i * 4 + 1] - tierra[1], db = d[i * 4 + 2] - tierra[2];
    if (dr * dr + dg * dg + db * db < tol * tol) { es[i] = 1; total++; }
  }
  // Mayor mancha conexa (4 vecinos) y su borde con el agua.
  const visto = new Uint8Array(w * h);
  let mayor = 0, bordeMayor = [];
  for (let i = 0; i < w * h; i++) {
    if (!es[i] || visto[i]) continue;
    let n = 0;
    const borde = [];
    const pila = [i];
    visto[i] = 1;
    while (pila.length) {
      const j = pila.pop();
      n++;
      const x = j % w, y = (j - x) / w;
      let filo = false;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]) {
        if (k < 0) continue;
        if (es[k]) { if (!visto[k]) { visto[k] = 1; pila.push(k); } } else if (m[k]) filo = true;
      }
      if (filo) borde.push(x, y);
    }
    if (n > mayor) { mayor = n; bordeMayor = borde; }
  }
  return {mayor: mayor / (w * h), total: total / (w * h), mar: mar / (w * h), rectaPx: rectaMasLarga(bordeMayor, recta)};
}

/** Longitud (px) de la recta más larga del borde: RANSAC determinista sobre pares de puntos, ±2 px. */
function rectaMasLarga(b, minimo) {
  const n = b.length / 2;
  if (n < minimo / 2) return 0;
  let mejor = 0;
  const paso = Math.max(1, Math.floor(n / 60));
  for (let a = 0; a < n; a += paso) for (let c = a + paso * 7; c < n; c += paso * 7) {
    const x0 = b[2 * a], y0 = b[2 * a + 1], dx = b[2 * c] - x0, dy = b[2 * c + 1] - y0;
    const L = Math.hypot(dx, dy);
    if (L < 20) continue;
    let tmin = 1e9, tmax = -1e9, cuenta = 0;
    for (let k = 0; k < n; k++) {
      const px = b[2 * k] - x0, py = b[2 * k + 1] - y0;
      if (Math.abs(px * dy - py * dx) / L > 2) continue;
      const t = (px * dx + py * dy) / L;
      cuenta++;
      if (t < tmin) tmin = t;
      if (t > tmax) tmax = t;
    }
    // Recta «llena»: al menos 70 % de sus píxeles en el borde.
    if (cuenta >= 0.7 * (tmax - tmin)) mejor = Math.max(mejor, tmax - tmin);
  }
  return Math.round(mejor);
}

/** Veredicto: falla si la mayor mancha de tierra dentro del mar pasa de `maxMancha` o tiene un filo recto largo. */
export const veredictoMar = (r, {maxMancha = 0.004, recta = 160} = {}) =>
  r.mayor > maxMancha ? `mancha de tierra sobre el mar del ${(100 * r.mayor).toFixed(2)} % del cuadro`
    : r.rectaPx >= recta && r.mayor > 0.0005 ? `tierra con borde recto de ${r.rectaPx} px sobre el mar` : null;
