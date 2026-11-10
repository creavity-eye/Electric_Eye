// Plataformas de lanzamiento en tierra firme (queja del 10-11: «la plataforma está medio puesta sobre el mar»).
// Máscara de agua real con servidor/sitio-tierra.mjs: costa fina de OpenStreetMap (public/data/costa-sitios.json, ~11 m,
// ODbL) cerca de los sitios; Natural Earth 10 m en el resto. Sin red: el DEM sale de fixtures.
//  1) Las plataformas REALES del catálogo (Launch Library 2) no se mueven y NINGUNA terrestre cae en el agua; las de
//     lanzamiento marino (mar Amarillo, Kwajalein…) están marcadas «marina» y sí están en el agua.
//  2) Todo sitio hipotético de las plantillas y pruebas (Necoclí, Madrid, Tokio, Caracas, Lisboa…), una vez ajustado,
//     deja la plataforma entera (huella 250 m) a ≥ 300 m de la costa; los que ya cumplen no se mueven.
//  2b) Terreno llano: pendiente media ≤ 3° en la huella (DEM Terrarium; fixtures sin red y DEM sintéticos).
//  3) El conector ajusta el sitio hipotético y lo anota («sitio hipotético ajustado»); revisar_proyecto lo exige.
//  4) La captura del propulsor se pinta a escala real (sin explanada de km sobre el mar).
// Uso: node scripts/prueba-sitios-tierra.mjs
process.env.EE_SIN_RED = '1';
process.env.EE_TERRARIUM_DIR = new URL('./sitios-tierra/fixtures/terrarium', import.meta.url).pathname;
import {readFileSync} from 'node:fs';
const {ajustarSitio, conCostaFina, cotaEn, distanciaCostaKm, enAgua, HUELLA_KM, MARGEN_KM, pendienteMedia, prepararCotas, sitioEnTierra,
  sitioLlano} = await import('../servidor/sitio-tierra.mjs');
import {SITIOS_HIPOTETICOS, sitiosRecetas} from './sitios-tierra/sitios.mjs';
import {datosInfra} from '../servidor/espacio-infra.mjs';

let fallos = 0;
let n = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
// Mar abierto y orilla: la máscara funciona.
if (!enAgua([-80, 27])) mal('el Atlántico frente a Florida no sale como agua');
if (enAgua([-3.7, 40.42])) mal('Madrid sale como agua');
if (distanciaCostaKm([-97.157, 25.997]) > 4) mal('Starbase debería estar a menos de 4 km de la costa');
// 1) Plataformas reales: su posición es la real (Launch Library 2) y no se mueve. Con la costa fina de OSM ninguna
//    terrestre cae en el agua (con Natural Earth 10 m caían 21: SLC-41, Wenchang, Sriharikota, Wallops…).
const infra = typeof datosInfra === 'function' ? datosInfra() : null;
let reales = 0;
let marinas = 0;
const enMar = [];
for (const puerto of infra?.puertos ?? []) {
  for (const pad of puerto.plataformas ?? []) {
    if (!Array.isArray(pad.en)) continue;
    reales++;
    const nombre = `${pad.nombre?.es ?? pad.id} (${pad.id})`;
    if (!conCostaFina(pad.en)) mal(`${nombre}: sin costa fina (rehaz public/data/costa-sitios.json con scripts/sitios-tierra/recortar-costa.mjs)`);
    if (pad.marina) {
      marinas++;
      if (!enAgua(pad.en)) mal(`${nombre}: marcada «marina» pero está en tierra`);
    } else if (enAgua(pad.en)) enMar.push(nombre);
  }
}
if (reales < 10) mal(`solo ${reales} plataformas reales en el catálogo`);
if (enMar.length) mal(`${enMar.length} de ${reales} plataformas terrestres reales caen en el agua: ${enMar.join('; ')}`);
// 2) Sitios hipotéticos (plantillas, pruebas, ejemplos del chat).
const SITIOS = {...SITIOS_HIPOTETICOS, ...sitiosRecetas()};
for (const [qué, p] of Object.entries(SITIOS)) {
  n++;
  const a = ajustarSitio(p);
  if (!sitioEnTierra(a.punto)) mal(`${qué}: la plataforma no cabe en tierra a ≥ ${MARGEN_KM * 1000} m de la costa ni tras ajustarla`);
  if (sitioEnTierra(p) && a.ajustado) mal(`${qué}: cumplía y se movió`);
  if (a.movidoKm > 15) mal(`${qué}: se movió ${a.movidoKm} km (demasiado)`);
}
// 2b) Terreno llano. DEM sintético: ladera de 8° con una meseta llana a ~2 km al este; el sitio en la ladera se mueve a
//     la meseta y uno ya llano no se mueve.
{
  const p0 = [-3.7, 40.42];
  const kx = 111.32 * Math.cos((p0[1] * Math.PI) / 180);
  const ladera = (x, y) => Math.tan((8 * Math.PI) / 180) * 1000 * ((y - p0[1]) * 110.57);
  const meseta = (x, y) => (Math.hypot((x - p0[0] - 2 / kx) * kx, (y - p0[1]) * 110.57) < 0.8 ? 0 : ladera(x, y));
  const g = pendienteMedia(p0, {cota: ladera});
  if (!(Math.abs(g - 8) < 0.2)) mal(`pendiente de una ladera de 8° medida como ${g}°`);
  if (sitioLlano(p0, {cota: ladera})) mal('una ladera de 8° sale como llana');
  if (!sitioLlano(p0, {cota: () => 600})) mal('un llano sale como pendiente');
  if (!sitioLlano(p0, {cota: () => null})) mal('sin DEM la pendiente no debe bloquear el sitio');
  const a = ajustarSitio(p0, {cota: meseta});
  if (!a.ajustado || a.movidoKm > 2 || a.movidoKm < 1 || !sitioLlano(a.punto, {cota: meseta})) mal(`ladera: ajuste a la meseta mal (${JSON.stringify(a)})`);
  const b = ajustarSitio(p0, {cota: () => 600});
  if (b.ajustado) mal('un sitio llano en tierra se movió');
}
// DEM real (fixture Terrarium z12 1174/1951, Necoclí, Colombia): la loma al sureste se lleva al llano más cercano.
{
  const cota = await prepararCotas([-76.79, 8.445]);
  if (cota(-76.79, 8.445) === null) mal('la fixture Terrarium de Necoclí no se lee');
  const loma = [-76.7461, 8.4332];
  if (!(pendienteMedia(loma) > 3)) mal(`la loma de Necoclí sale llana (${pendienteMedia(loma)}°)`);
  const a = ajustarSitio(loma, {cota});
  if (!a.ajustado || !(a.pendiente <= 3) || a.movidoKm > 3 || !sitioEnTierra(a.punto)) mal(`Necoclí: la loma no se lleva al llano (${JSON.stringify(a)})`);
  const n = ajustarSitio(SITIOS_HIPOTETICOS.necocli, {cota});
  if (n.ajustado || !(n.pendiente <= 3)) mal(`Necoclí ya es llano y en tierra: no debe moverse (${JSON.stringify(n)})`);
  if (cotaEn(10, 10) !== null) mal('sin red y sin caché no debe haber cota');
}
// 3) Conector y revisión.
const mcp = readFileSync(new URL('../servidor/mcp.mjs', import.meta.url), 'utf8');
if (!/sitio\?\.hipotetico && Array\.isArray\(origen\)\) \{\s*const aj = ajustarSitio\(origen, \{cota: await prepararCotas\(origen\)\}\)/.test(mcp)) mal('el conector no ajusta el sitio hipotético a tierra firme');
if (!/sitio\?\.ajustado && !\/ajustad\|adjusted\/i/.test(mcp)) mal('revisar_proyecto no exige «sitio hipotético ajustado» en la fuente');
// 4) Captura a escala real.
const ms = readFileSync(new URL('../src/mision-starship.ts', import.meta.url), 'utf8');
if (!/const kfp = enCaptura \? 1 : k \* fpPad;/.test(ms)) mal('la captura no se pinta a escala real (la explanada exagerada pisa el mar)');
console.log(fallos ? `${fallos} fallos` : `Sitios de lanzamiento en tierra firme: ${n} comprobados (huella ${HUELLA_KM * 1000} m + margen ${MARGEN_KM * 1000} m, pendiente ≤ 3°); ${reales} plataformas reales (${marinas} marinas), 0 terrestres en el agua`);
process.exit(fallos ? 1 : 0);
