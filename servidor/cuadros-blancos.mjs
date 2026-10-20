// Iconos sin dibujar (docs/APRENDIZAJES.md, regla 18): un cuadro blanco macizo en un fotograma es casi siempre una imagen
// del mapa que no se pintó (cartela de papel sin texto, icono no registrado a tiempo, marcador vacío). Los extremos de la
// ruta medida Tunja–Puente de Boyacá salían así (20-10). Lo usan scripts/comprobar-reel.mjs y
// scripts/prueba-cuadros-blancos.mjs; la función es autónoma (sin imports ni cierres) porque se ejecuta también dentro
// del navegador a partir de su texto (cuadrosBlancos.toString()).

/**
 * Cuadros blancos macizos en una imagen RGBA (datos de getImageData). Blanco = los tres canales ≥ 244 y casi gris.
 * Cuenta las manchas blancas conexas de 18–160 px de lado (a la escala de un cuadro de 1080 px de ancho), poco
 * alargadas (≤ 4:1) y que llenan su caja sin huecos (≥ 96 % del interior): una cartela con texto tiene letras dentro
 * y la nieve o la espuma no son rectángulos. Devuelve [{x, y, ancho, alto}] en px de la imagen.
 */
export function cuadrosBlancos(datos, ancho, alto) {
  const esc = Math.min(ancho, alto) / 1080;
  const min = Math.max(8, Math.round(18 * esc)), max = Math.round(160 * esc);
  const blanco = new Uint8Array(ancho * alto);
  for (let i = 0, k = 0; k < blanco.length; i += 4, k++) {
    const r = datos[i], g = datos[i + 1], b = datos[i + 2];
    if (r >= 244 && g >= 244 && b >= 244 && Math.max(r, g, b) - Math.min(r, g, b) <= 10) blanco[k] = 1;
  }
  const visto = new Uint8Array(ancho * alto);
  const pila = new Int32Array(ancho * alto);
  const hallados = [];
  for (let k0 = 0; k0 < blanco.length; k0++) {
    if (!blanco[k0] || visto[k0]) continue;
    let n = 0, cima = 0, x0 = ancho, y0 = alto, x1 = 0, y1 = 0, grande = false;
    pila[cima++] = k0; visto[k0] = 1;
    while (cima) {
      const k = pila[--cima]; n++;
      const x = k % ancho, y = (k - x) / ancho;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x1 - x0 > max || y1 - y0 > max) grande = true;
      const vec = [x > 0 ? k - 1 : -1, x < ancho - 1 ? k + 1 : -1, y > 0 ? k - ancho : -1, y < alto - 1 ? k + ancho : -1];
      for (const v of vec) if (v >= 0 && blanco[v] && !visto[v]) { visto[v] = 1; pila[cima++] = v; }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (grande || w < min || h < min || Math.max(w, h) / Math.min(w, h) > 4) continue;
    // Interior (sin 2 px de borde, que el suavizado y las esquinas redondeadas comen): lleno sin huecos.
    let dentro = 0, llenos = 0;
    for (let y = y0 + 2; y <= y1 - 2; y++) for (let x = x0 + 2; x <= x1 - 2; x++) { dentro++; llenos += blanco[y * ancho + x]; }
    if (dentro && llenos / dentro >= 0.96 && n / (w * h) >= 0.85) hallados.push({x: x0, y: y0, ancho: w, alto: h});
  }
  return hallados;
}
