// Lógica pura del «Arsenal por país», compartida por el servidor (servidor/arsenales.mjs, herramienta arsenal_de_pais) y el
// editor (botón «Colocar arsenal de un país…», src/main.ts). Sin node:fs: el navegador la importa con el JSON.

/** Piezas del arsenal de `iso` en `datos` (servidor/datos/arsenales.json). `porClave`: clave → pieza del catálogo (o null). */
export function piezasArsenal(datos, iso, categorias, porClave = () => null) {
  const a = datos.paises[iso];
  if (!a) return null;
  // Las categorías opcionales (helicóptero, submarino, dron, bombardero) son null donde el país no las tiene.
  const cats = (categorias?.length ? categorias : datos.categorias).filter((c) => a[c]);
  const piezas = cats.map((c) => {
    const e = a[c], p = porClave(e.pieza);
    return {categoria: c, clave: e.pieza, real: e.real, nombre: p?.nombre ?? null,
      ...(e.aprox ? {aprox: '≈ pieza parecida, no el modelo exacto'} : {}), ...(e.falta ? {falta: e.falta} : {}),
      ...(e.verificado === false ? {verificado: false} : {}),
      elemento: {tipo: 'modelo', modelo: e.pieza, pais: iso}};
  });
  return {pais: iso, nombre: a.nombre, fuente: a.fuente, capital: a.capital, piezas};
}

/** Posiciones [lon, lat] de `n` piezas en fila este-oeste, centrada al sur de `centro`, separadas `paso` grados. */
export function filaArsenal(centro, n, paso = 0.6) {
  const [lon, lat] = centro;
  const k = paso / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return Array.from({length: n}, (_, i) => [+(lon + (i - (n - 1) / 2) * k).toFixed(4), +(lat - paso).toFixed(4)]);
}
