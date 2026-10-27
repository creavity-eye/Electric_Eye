// Paleolítico (public/data/historico/paleo_lgm.geojson): los rellenos (tierra emergida, hielo) en celdas de 5° y sus
// bordes como líneas aparte. Un polígono de medio mundo con agujeros (la tierra emergida rodea Asia) se triangulaba mal
// (earcut) y pintaba un triángulo sobre la India en el globo; con celdas no (scripts/rejilla-poligonos.mjs). Los bordes
// salen de los anillos sin partir, así que la costa no dibuja las rectas de las celdas.
// Uso: node --max-old-space-size=6000 scripts/epocas/rejilla-paleo.mjs [ruta]   (lo llama preparar-paleolitico.py)
import {readFileSync, writeFileSync} from 'node:fs';
import {partirEnRejilla} from '../rejilla-poligonos.mjs';

const ruta = process.argv[2] ?? 'public/data/historico/paleo_lgm.geojson';
const fc = JSON.parse(readFileSync(ruta, 'utf8'));
const salida = [];
for (const f of fc.features) {
  const g = f.geometry;
  if (f.properties.tipo === 'emergida' || f.properties.tipo === 'hielo') {
    const mp = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    salida.push({type: 'Feature', properties: {tipo: f.properties.tipo}, geometry: {type: 'MultiPolygon', coordinates: partirEnRejilla(mp, 5)}});
    // Sin los tramos sobre el antimeridiano (±180° o ±179,99…): son el corte del mapa, no costa (salía una recta en Beringia).
    const lineas = [];
    for (const anillo of mp.flat()) {
      let tramo = [];
      for (let i = 0; i < anillo.length; i++) {
        const corte = i > 0 && Math.abs(anillo[i][0]) > 179.9 && Math.abs(anillo[i - 1][0]) > 179.9;
        if (corte) { if (tramo.length > 1) lineas.push(tramo); tramo = [anillo[i]]; } else tramo.push(anillo[i]);
      }
      if (tramo.length > 1) lineas.push(tramo);
    }
    salida.push({type: 'Feature', properties: {tipo: `${f.properties.tipo}-borde`}, geometry: {type: 'MultiLineString', coordinates: lineas}});
  } else if (!String(f.properties.tipo).endsWith('-borde')) salida.push(f);
}
writeFileSync(ruta, JSON.stringify({...fc, features: salida}));
console.log(ruta, salida.map((f) => f.properties.tipo).join(', '));
