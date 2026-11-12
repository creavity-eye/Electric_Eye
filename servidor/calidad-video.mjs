// Control de calidad del vídeo (saltos, hervor, reflejo, rótulos tapados), sin nada de node: lo usan la página del render
// (src/exportar.ts) y el servidor al unir las piezas del render en paralelo (servidor/tramos.mjs). Una sola cuenta para los dos.

/**
 * Saltos: fotogramas cuyo cambio supera 3 veces la mediana y un mínimo absoluto. Se agrupan los seguidos.
 * `cambios[i]` es el cambio del fotograma i+1 respecto al i. `ignorar`: índices de `cambios` que son un corte de montaje.
 */
export const analizarCambios = (cambios, fps, ignorar = new Set()) => {
  const orden = cambios.filter((_, i) => !ignorar.has(i)).sort((a, b) => a - b);
  const mediana = orden[Math.floor(orden.length / 2)] ?? 0;
  const umbral = Math.max(mediana * 3, 6);
  const saltos = [];
  cambios.forEach((v, i) => {
    if (v <= umbral || ignorar.has(i)) return;
    const t = +((i + 1) / fps).toFixed(2);
    const ultimo = saltos.at(-1);
    if (ultimo && t - ultimo.t < 0.5) ultimo.intensidad = Math.max(ultimo.intensidad, +(v / Math.max(mediana, 0.5)).toFixed(1));
    else saltos.push({t, intensidad: +(v / Math.max(mediana, 0.5)).toFixed(1)});
  });
  return {movimientoMedio: +mediana.toFixed(2), saltos};
};

/** Hervor de la pieza: mediana y percentil 90 de la segunda diferencia por fotograma (0 = nada parpadea). */
export const medirHervor = (v) => {
  const o = [...v].sort((a, b) => a - b);
  const q = (f) => +(o[Math.min(o.length - 1, Math.floor(o.length * f))] ?? 0).toFixed(3);
  return {mediana: q(0.5), p90: q(0.9)};
};

/** Fotogramas por hoja de contactos (= nuevasHojas de src/exportar.ts: 10 columnas, ~2 s por hoja). */
export const fotogramasPorHoja = (fps) => 10 * Math.max(1, Math.round((2 * fps) / 10));

/**
 * Control de calidad del vídeo entero a partir de las piezas (cada una lo midió con su calentamiento: el fotograma
 * anterior a su primer fotograma ya estaba dibujado, así que no falta ningún cambio ni hervor en los bordes).
 * `partes`: [{cambios: [[fotograma, valor, esCorte]], hervores: [[fotograma, valor]], reflejos, tapadas, bajoPanel}].
 */
export const combinarCalidad = (partes, fps) => {
  const cambios = new Map(), hervores = new Map(), reflejos = new Map();
  const tapadas = new Map(), bajoPanel = new Map();
  const unir = (m, clave, x) => {
    const r = m.get(clave);
    if (!r) m.set(clave, {...x});
    else {
      r.desde = Math.min(r.desde, x.desde);
      r.hasta = Math.max(r.hasta, x.hasta);
    }
  };
  for (const p of partes) {
    for (const [i, v, corte] of p.cambios ?? []) cambios.set(i, [v, corte]);
    for (const [i, v] of p.hervores ?? []) hervores.set(i, v);
    for (const x of p.reflejos ?? []) reflejos.set(x.t, x);
    for (const x of p.tapadas ?? []) unir(tapadas, `${x.ciudad}|${x.rotulo}`, x);
    for (const x of p.bajoPanel ?? []) unir(bajoPanel, `${x.rotulo}|${x.panel}`, x);
  }
  const orden = [...cambios.keys()].sort((a, b) => a - b);
  const valores = [], cortes = new Set();
  for (const i of orden) {
    const [v, corte] = cambios.get(i);
    if (corte) cortes.add(valores.length);
    valores.push(v);
  }
  // Mismo índice que con una sola página: cambios[j] es el fotograma j + 1 (los fotogramas van seguidos desde el 1).
  const hv = [...hervores.keys()].sort((a, b) => a - b).map((i) => hervores.get(i));
  return {...analizarCambios(valores, fps, cortes), hervor: medirHervor(hv),
    reflejo: [...reflejos.values()].sort((a, b) => a.t - b.t),
    ciudadesTapadas: [...tapadas.values()].map((x) => ({...x, hasta: +x.hasta.toFixed(2)})),
    rotulosBajoPanel: [...bajoPanel.values()]};
};

