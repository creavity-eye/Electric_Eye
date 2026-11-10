// Sitios que mide la prueba de tierra firme (scripts/prueba-sitios-tierra.mjs) y que recorta la costa fina
// (scripts/sitios-tierra/recortar-costa.mjs): plataformas reales del catálogo, sitios hipotéticos de ejemplo y orígenes
// de las recetas del chat.
import {readFileSync} from 'node:fs';

export const SITIOS_HIPOTETICOS = {necocli: [-76.79, 8.445], madrid: [-3.70, 40.42], tokio: [139.77, 35.62], caracas: [-66.9, 10.6],
  lisboa: [-9.14, 38.71], cartagena: [-75.51, 10.42], valparaiso: [-71.62, -33.05], sidney: [151.21, -33.87],
  mumbai: [72.83, 18.94], lagos: [3.39, 6.45], 'orilla de Necoclí': [-76.786, 8.426], 'golfo de Urabá (agua)': [-76.85, 8.4]};

/** Orígenes [lon, lat] de las recetas de public/plantillas-chat.json. */
export const sitiosRecetas = () => {
  const recetas = readFileSync(new URL('../../public/plantillas-chat.json', import.meta.url), 'utf8');
  const s = {};
  for (const m of recetas.matchAll(/origen:[^\[]{0,40}\[(-?\d+\.\d+), (-?\d+\.\d+)\]/g)) s[`receta ${m[1]},${m[2]}`] = [Number(m[1]), Number(m[2])];
  return s;
};
