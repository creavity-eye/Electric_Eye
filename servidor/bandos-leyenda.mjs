// Bando de cada elemento (docs/APRENDIZAJES.md, regla 2). La leyenda viva del reel muestra una fila solo mientras se ve
// algún elemento que la produce; «produce» se decide por IDENTIDAD: el campo `bando` del elemento (país, territorio,
// frente, ficha, pin, pieza, diana, ruta, columna…) igual al texto de la fila o al bando de un país de la leyenda.
// Para elementos sin bando hay un respaldo, solo frente a filas escritas a mano, por FAMILIA DE COLOR (mismaFamilia):
//   - distancia CIE76 en Lab < 60 (mismo color o un tono más claro u oscuro: fichas #1F4B8E y bando #4F7DBA, ΔE 21), y
//   - mismo tono: ángulo de matiz en Lab a menos de 20° (el rojo de las dianas #DD2736 no es el naranja #E29D64: 34°), y
//   - los dos con croma ≥ 15 (los grises y cremas no tienen familia: el gris de Rusia no casa con nada, ni la tierra del
//     atlas #F5E2D1, croma 11). Los grises solo casan con su color casi exacto (ΔE < 8).
// Los colores de la base del estilo (tierra, mar, relieve, batimetría) nunca son elementos, así que nunca cuentan.
// El mismo criterio está en src/reel.ts (mismaFamilia) para el render; este módulo lo aplica al crear el proyecto
// (generador de la galería, chat/plantilla y conector MCP) y escribe el `bando` en cada elemento.

const lab = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
  const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const X = t((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = t(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const Z = t((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};

/** Distancia ΔE (CIE76) entre dos colores, o Infinity si alguno no es #RRGGBB. */
export const distanciaColor = (a, b) => {
  const x = lab(a), y = lab(b);
  return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : Infinity;
};

/** ¿Misma familia de color? (criterio de arriba). */
export const mismaFamilia = (a, b) => {
  const x = lab(a), y = lab(b);
  if (!x || !y) return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase() && Boolean(a);
  const de = Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  const cx = Math.hypot(x[1], x[2]), cy = Math.hypot(y[1], y[2]);
  if (cx < 15 || cy < 15) return de < 8;
  const dh = Math.abs(((Math.atan2(x[2], x[1]) - Math.atan2(y[2], y[1])) * 180 / Math.PI + 540) % 360 - 180);
  return de < 60 && dh < 20;
};

const SIN_BANDO = new Set(['leyenda', 'texto', 'titulo', 'fecha', 'recorte', 'grafico', 'situacion', 'cifra', 'capa', 'epoca', 'foco', 'apagon', 'detalle', 'personaje']);

/**
 * Escribe `bando` en cada elemento que pertenece a una fila de la leyenda y no lo declara: la fila hecha a mano de su
 * misma familia de color (la más cercana) o, sin filas a mano, el bando del país/territorio/frente de su familia.
 * No toca los que ya tienen bando. Devuelve el proyecto (lo modifica en el sitio).
 */
export const asignarBandos = (p) => {
  const els = p?.elementos ?? [];
  const ley = els.find((e) => e.tipo === 'leyenda' && !e.oculto);
  if (!ley) return p;
  const filas = ley.entradas?.length ? ley.entradas.map((x) => ({texto: x.texto, color: x.color}))
    : els.filter((e) => ['pais', 'territorio', 'frente'].includes(e.tipo) && typeof e.bando === 'string' && e.bando.trim())
      .map((e) => ({texto: e.bando, color: e.color}));
  if (!filas.length) return p;
  for (const e of els) {
    if (SIN_BANDO.has(e.tipo) || (typeof e.bando === 'string' && e.bando.trim()) || !e.color) continue;
    const opciones = filas.filter((f) => mismaFamilia(e.color, f.color)).sort((a, b) => distanciaColor(e.color, a.color) - distanciaColor(e.color, b.color));
    if (opciones.length) e.bando = opciones[0].texto;
  }
  return p;
};
