// Luz del relieve y perspectiva aérea (encargo «mapas de mayor nivel», agente B). Sin navegador:
//  1) Copernicus GLO-30: nombre de celda, lectura del COG (cabecera + bloque float32 DEFLATE/predictor 3) con la caché de
//     $EE_DATOS_GRANDES/copernicus; Alpes (z12) con cotas reales (Jungfrau/Mönch 3000–4200 m). Sin red ni caché: omite.
//  2) Luz: determinista (mismos bytes), la sombra proyectada crece con el sol bajo (8° frente a 45°), las laderas de
//     espaldas al sol más oscuras que las de cara, el llano/mar transparente (sin bachas), sol cuantizado.
//  3) Terrarium de reserva por debajo de z10.
//  4) Perspectiva aérea: distancia por fila creciente hacia arriba; regla 8 (contraste a 5 km del primer plano ≤ 60 % en
//     los de foto); tinte del aire como AI Telly: con sol bajo R/B 1,08–1,27 (menos de espaldas), de día 0,85–0,96; nada sin inclinación.
//  5) Todos los estilos del catálogo tienen opacidad de luz; ruta en el servidor y en Vite; créditos de Copernicus.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-relieve-luz.mjs
import {readFileSync} from 'node:fs';
import {calcularLuz, cuantizarSol, TESELA_VACIA, nombreCelda, rejillaElevacion, teselaLuz, pintarLuz, ZOOM_COPERNICUS} from '../servidor/relieve-luz.mjs';
import {brumaA, contrasteRestante, distanciaFila, perfilBruma, tinteBruma} from '../src/perspectiva-aerea.ts';
import {CATALOGO_ESTILOS} from '../servidor/catalogo-estilos.mjs';

let fallos = 0;
const mal = (m) => { fallos++; console.error('MAL:', m); };
const tesela = (z, lon, lat) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

// 1) Nombres de celda.
if (nombreCelda(8, -77) !== 'Copernicus_DSM_COG_10_N08_00_W077_00_DEM') mal(`celda Necoclí ${nombreCelda(8, -77)}`);
if (nombreCelda(-34, 18) !== 'Copernicus_DSM_COG_10_S34_00_E018_00_DEM') mal(`celda El Cabo ${nombreCelda(-34, 18)}`);
const q = cuantizarSol(252.4, 12.6);
if (q.az !== 250 || q.el !== 13) mal(`sol cuantizado ${JSON.stringify(q)}`);
if (cuantizarSol(-2, 47).az !== 0 || cuantizarSol(0, 47).el !== 45) mal('cuantización de borde');

const [ax, ay] = tesela(12, 7.98, 46.54); // Jungfrau–Mönch–Eiger
const g = await rejillaElevacion(12, ax, ay);
if (!g.fuente) console.log('Sin red ni caché de Copernicus/Terrarium: partes 1–3 omitidas.');
else {
  if (g.fuente !== 'copernicus') mal(`Alpes z12 sin Copernicus (fuente ${g.fuente})`);
  let max = 0;
  for (const v of g.e) if (v > max) max = v;
  if (!(max > 3000 && max < 4300)) mal(`cota máxima de la tesela de los Alpes ${Math.round(max)} m (esperado 3000–4200)`);
  // 2) Luz.
  const bajo = calcularLuz(g.e, 12, g.latCentro, 225, 8);
  const alto = calcularLuz(g.e, 12, g.latCentro, 225, 45);
  if (!(bajo.proyectada > alto.proyectada + 0.1)) mal(`sombra proyectada con sol a 8° (${bajo.proyectada.toFixed(2)}) no supera a 45° (${alto.proyectada.toFixed(2)})`);
  const a = pintarLuz(bajo, 8), b = pintarLuz(calcularLuz(g.e, 12, g.latCentro, 225, 8), 8);
  if (!a.equals(b)) mal('la luz no es determinista');
  // Laderas: de cara al sol (225° → normal hacia el SO) más claras que de espaldas (NE).
  const N = 256, G = 512, M = 128;
  let cara = 0, nc = 0, espalda = 0, ne = 0;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = (y + M) * G + x + M;
    const dzdx = (g.e[i + 1] - g.e[i - 1]), dzdn = (g.e[i - G] - g.e[i + G]);
    const pend = Math.hypot(dzdx, dzdn);
    if (pend < 20) continue;
    const asp = (Math.atan2(-dzdx, -dzdn) * 180) / Math.PI; // hacia dónde mira la ladera (cuesta abajo)
    const d = Math.abs((((asp - 225) % 360) + 540) % 360 - 180);
    const v = alto.luz[y * N + x] - alto.sombra[y * N + x];
    if (d < 45) { cara += v; nc++; } else if (d > 135) { espalda += v; ne++; }
  }
  if (!(nc > 100 && ne > 100 && cara / nc > espalda / ne + 0.15)) mal(`laderas al sol ${(cara / nc).toFixed(2)} no más claras que de espaldas ${(espalda / ne).toFixed(2)}`);
  // Mar/llano: transparente.
  const [mx, my] = tesela(10, -80.2, 6.2); // Pacífico al sur de Panamá, mar abierto
  const mar = await teselaLuz(10, mx, my, 225, 15);
  if (mar && !mar.equals(TESELA_VACIA)) mal('mar abierto con luz (debe ser transparente)');
  // 3) Terrarium por debajo de z10.
  const [tx, ty] = tesela(8, 7.9, 46.5);
  const gt = await rejillaElevacion(8, tx, ty);
  if (8 < ZOOM_COPERNICUS && gt.fuente !== 'terrarium') mal(`Alpes z8: fuente ${gt.fuente} (esperado terrarium)`);
  const png = await teselaLuz(8, tx, ty, 225, 15);
  if (!png || png.readUInt32BE(0) !== 0x89504e47) mal('tesela de luz z8 no es PNG');
}
// 4) Perspectiva aérea.
{
  const d = [0, 0.25, 0.5, 0.75, 1].map((y) => distanciaFila(y, 11, 60, 46, 540));
  for (let i = 1; i < d.length; i++) if (!(d[i - 1] > d[i])) mal(`distancia por fila no decrece hacia abajo: ${d.map((x) => x.toFixed(1)).join(', ')}`);
  const foto = perfilBruma('hiperreal');
  const c5 = Math.max(contrasteRestante(5, foto, foto.frio), contrasteRestante(5, foto, foto.calido));
  // Regla 8 completa (≤ 0,60) desde el 11-11: el umbral relajado a 0,85 se volvió a apretar con relieve más fuerte abajo.
  if (!(c5 <= 0.6)) mal(`bruma de fondo: contraste a 5 km ${c5.toFixed(2)} > 0,60 (regla 8)`);
  const cg = contrasteRestante(5, perfilBruma('atlas'));
  if (!(cg < 1 && cg >= 0.85)) mal(`gráficos: velo al fondo ${cg.toFixed(2)} (debe dar algo de profundidad sin lavar: 0,85–1)`);
  const graf = perfilBruma('atlas');
  if (!(graf.techo < foto.techo)) mal('los gráficos deben llevar menos bruma que los de foto');
  const sol = {azimut: 250, elevacion: 10, calidez: 1};
  const [r1, , b1] = tinteBruma(foto, sol, 250), [r2, , b2] = tinteBruma(foto, sol, 70);
  // Tinte del aire medido en AI Telly (sexto superior, 12-11): con sol bajo (vídeo de hora dorada, 19 planos) R/B 1,06–1,27,
  // mediana 1,23, nunca el 1,3–1,4 de la bruma melocotón; de día (vídeo del F-15, 17 planos) 0,85–0,96. De espaldas al sol, menos cálido.
  if (!(r1 / b1 >= 1.08 && r1 / b1 <= 1.27 && r2 / b2 >= 1.0 && r2 / b2 < r1 / b1 - 0.05)) mal(`tinte con sol bajo: de cara al sol R/B ${(r1 / b1).toFixed(2)} (1,08–1,27), de espaldas ${(r2 / b2).toFixed(2)} (≥ 1,00 y menos que de cara)`);
  const [r3, , b3] = tinteBruma(foto, {azimut: 250, elevacion: 45, calidez: 0}, 70);
  if (!(r3 / b3 >= 0.85 && r3 / b3 <= 0.96)) mal(`tinte de día: R/B ${(r3 / b3).toFixed(2)} fuera de 0,85–0,96 (AI Telly)`);
  if (Number.isFinite(distanciaFila(0, 11, 85, 46, 540))) mal('con 85° el borde de arriba debe ser cielo');
  if (!/globalCompositeOperation = 'screen'/.test(readFileSync(new URL('../src/perspectiva-aerea.ts', import.meta.url), 'utf8'))) mal('la bruma debe fundirse en modo pantalla (no apaga la nieve ni las luces)');
  const ov = readFileSync(new URL('../src/overlay.ts', import.meta.url), 'utf8');
  if ((ov.match(/pintarPerspectivaAerea\(/g) ?? []).length < 2) mal('overlay.ts no pinta la perspectiva aérea en vídeo y vista previa');
  // Satélite y Tierra: niveles de cámara (recta igual en los 3 canales) tras la bruma: el relieve no les baja el contraste.
  if (!/pintarPerspectivaAerea\([^\n]*\);\n\s*if \(estilo === 'satelite' \|\| estilo === 'tierra'\) (?:medir\('cm\.niveles', \(\) => )?nivelesFoto\(/.test(ov)) mal('overlay.ts: nivelesFoto debe ir tras la bruma en Satélite y Tierra');
  // Ruta de la GPU (src/compositor-gl.ts): la perspectiva va en el pase base y los niveles se miden después de él.
  const cgl = readFileSync(new URL('../src/compositor-gl.ts', import.meta.url), 'utf8');
  if (!/E\.persp;\s*\n\s*if \(plan\.niveles\) \{\s*\n\s*correr\(/.test(cgl)) mal('compositor-gl.ts: los niveles deben medirse tras la bruma (pase base) en Satélite y Tierra');
}
// 5) Estilos, rutas y créditos.
{
  const es = readFileSync(new URL('../src/estilos.ts', import.meta.url), 'utf8');
  const tabla = es.match(/OPACIDAD_LUZ: Record<string, number> = \{([\s\S]*?)\};/)?.[1] ?? '';
  for (const e of CATALOGO_ESTILOS) if (!new RegExp(`(^|[\\s,{'])'?${e.id}'?:`).test(tabla)) mal(`estilo ${e.id} sin opacidad de luz del relieve`);
  if (!/base\.splice\(indiceLuzRelieve\(base\), 0, capaLuzRelieve/.test(es)) mal('construirEstilo no añade la capa de luz');
  if (!/Copernicus GLO-30/.test(es)) mal('falta la atribución de Copernicus en el mapa');
  if (!/luz-relieve/.test(readFileSync(new URL('../servidor/iniciar.mjs', import.meta.url), 'utf8'))) mal('iniciar.mjs no sirve /luz-relieve/');
  if (!/luz-relieve/.test(readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8'))) mal('vite.config.ts no sirve /luz-relieve');
  if (!/Copernicus GLO-30/.test(readFileSync(new URL('../docs/CREDITOS.md', import.meta.url), 'utf8'))) mal('docs/CREDITOS.md sin Copernicus GLO-30');
}
if (fallos) { console.error(`${fallos} fallos`); process.exit(1); }
console.log('Luz del relieve: Copernicus GLO-30 + Terrarium, sombras proyectadas del sol real, cielo, mar limpio, perspectiva aérea (regla 8), todos los estilos');
