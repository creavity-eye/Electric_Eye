// Desplazamiento (px de CSS) de cada pin respecto a su lugar real, con el zoom de la cámara al aparecer.
export const desplazamientos = (cadena, proyecto) => {
  const real = new Map(cadena.nodos.map((n) => [n.id, n.lugar]));
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const out = [];
  for (const e of proyecto.elementos.filter((x) => x.nodo && x.tipo === 'pin')) {
    const cam = proyecto.camara.filter((k) => k.t <= e.desde + 0.5).pop() ?? proyecto.camara[0];
    const k = 512 * 2 ** cam.zoom;
    const r = real.get(e.nodo);
    const dx = ((((e.en[0] - r[0]) % 360) + 540) % 360 - 180) / 360 * k;
    const dy = (merc(e.en[1]) - merc(r[1])) / (2 * Math.PI) * k;
    out.push({nodo: e.nodo, t: e.desde, px: Math.hypot(dx, dy)});
  }
  return out;
};
