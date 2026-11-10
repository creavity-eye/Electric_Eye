// Plataformas de lanzamiento en tierra firme (queja del 10-11: «la plataforma está medio puesta sobre el mar»).
// Máscara de agua real (public/data/oceano.geojson, Natural Earth 10 m) con servidor/sitio-tierra.mjs:
//  1) Las plataformas REALES del catálogo (Launch Library 2) no se mueven: solo se cuenta cuántas da en el agua la costa
//     gruesa de Natural Earth (aviso).
//  2) Todo sitio hipotético de las plantillas y pruebas (Necoclí, Madrid, Tokio, Caracas, Lisboa…), una vez ajustado,
//     deja la plataforma entera (huella 250 m) a ≥ 300 m de la costa; los que ya cumplen no se mueven.
//  3) El conector ajusta el sitio hipotético y lo anota («sitio hipotético ajustado»); revisar_proyecto lo exige.
//  4) La captura del propulsor se pinta a escala real (sin explanada de km sobre el mar).
// Uso: node scripts/prueba-sitios-tierra.mjs
import {readFileSync} from 'node:fs';
import {ajustarSitio, distanciaCostaKm, enAgua, HUELLA_KM, MARGEN_KM, sitioEnTierra} from '../servidor/sitio-tierra.mjs';
import {datosInfra} from '../servidor/espacio-infra.mjs';

let fallos = 0;
let n = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
// Mar abierto y orilla: la máscara funciona.
if (!enAgua([-80, 27])) mal('el Atlántico frente a Florida no sale como agua');
if (enAgua([-3.7, 40.42])) mal('Madrid sale como agua');
if (distanciaCostaKm([-97.157, 25.997]) > 4) mal('Starbase debería estar a menos de 4 km de la costa');
// 1) Plataformas reales: su posición es la real (Launch Library 2) y no se mueve. La costa de Natural Earth 10 m tiene
//    hasta ~1 km de error y da «en el agua» a pads costeros reales (SLC-41, Wenchang, Sriharikota, Wallops); los de
//    lanzamiento marino (mar Amarillo, Kwajalein…) sí están en el mar. Aviso, no fallo.
const infra = typeof datosInfra === 'function' ? datosInfra() : null;
let reales = 0;
const enMar = [];
for (const puerto of infra?.puertos ?? []) {
  for (const pad of puerto.plataformas ?? []) {
    if (!Array.isArray(pad.en)) continue;
    reales++;
    if (enAgua(pad.en)) enMar.push(pad.nombre?.es ?? pad.id);
  }
}
if (reales < 10) mal(`solo ${reales} plataformas reales en el catálogo`);
if (enMar.length) console.log(`aviso: ${enMar.length} de ${reales} plataformas reales caen en el agua con la costa de Natural Earth 10 m (costa gruesa o lanzamiento marino); no se mueven`);
// 2) Sitios hipotéticos (plantillas, pruebas, ejemplos del chat).
const SITIOS = {necocli: [-76.79, 8.445], madrid: [-3.70, 40.42], tokio: [139.77, 35.62], caracas: [-66.9, 10.6],
  lisboa: [-9.14, 38.71], cartagena: [-75.51, 10.42], valparaiso: [-71.62, -33.05], sidney: [151.21, -33.87],
  mumbai: [72.83, 18.94], lagos: [3.39, 6.45], 'orilla de Necoclí': [-76.786, 8.426], 'golfo de Urabá (agua)': [-76.85, 8.4]};
const recetas = readFileSync(new URL('../public/plantillas-chat.json', import.meta.url), 'utf8');
for (const m of recetas.matchAll(/origen:[^\[]{0,40}\[(-?\d+\.\d+), (-?\d+\.\d+)\]/g)) SITIOS[`receta ${m[1]},${m[2]}`] = [Number(m[1]), Number(m[2])];
for (const [qué, p] of Object.entries(SITIOS)) {
  n++;
  const a = ajustarSitio(p);
  if (!sitioEnTierra(a.punto)) mal(`${qué}: la plataforma no cabe en tierra a ≥ ${MARGEN_KM * 1000} m de la costa ni tras ajustarla`);
  if (sitioEnTierra(p) && a.ajustado) mal(`${qué}: cumplía y se movió`);
  if (a.movidoKm > 15) mal(`${qué}: se movió ${a.movidoKm} km (demasiado)`);
}
// 3) Conector y revisión.
const mcp = readFileSync(new URL('../servidor/mcp.mjs', import.meta.url), 'utf8');
if (!/sitio\?\.hipotetico && Array\.isArray\(origen\)\) \{\s*const aj = ajustarSitio\(origen\)/.test(mcp)) mal('el conector no ajusta el sitio hipotético a tierra firme');
if (!/sitio\?\.ajustado && !\/ajustad\|adjusted\/i/.test(mcp)) mal('revisar_proyecto no exige «sitio hipotético ajustado» en la fuente');
// 4) Captura a escala real.
const ms = readFileSync(new URL('../src/mision-starship.ts', import.meta.url), 'utf8');
if (!/const kfp = enCaptura \? 1 : k \* fpPad;/.test(ms)) mal('la captura no se pinta a escala real (la explanada exagerada pisa el mar)');
console.log(fallos ? `${fallos} fallos` : `Sitios de lanzamiento en tierra firme: ${n} comprobados (huella ${HUELLA_KM * 1000} m + margen ${MARGEN_KM * 1000} m)`);
process.exit(fallos ? 1 : 0);
