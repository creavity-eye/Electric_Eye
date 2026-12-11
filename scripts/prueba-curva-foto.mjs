// Exposición del etalonaje de foto (src/curva-foto.ts, la curva de parametrosFoto) sobre la muestra REAL de un fotograma.
// 13-11: con la orilla cargada el golfo entero sale de la medida y la tierra de Urabá (estrecha, p5–p95 0,19–0,37) pedía
// gamma 1,26 para su media 0,33; el tope de 1,15 la dejaba sin bajar y el casco de Necoclí (0,34 en la foto) salía a 0,59:
// más claro que en una foto real del sitio (ortofoto 0,45–0,47; EOX 0,51; scripts/pueblo/ref/necocli.json) y el juez de
// entrega lo daba como meseta crema (PUEBLO-CREMA alta en t27,5 del 16:9). Muestra: la de 192×108 que mide el etalonaje,
// ANTES de etalonar (scripts/critico/calibracion/foto-muestra-t27-16x9.png, t27,5 del reel Necoclí → ISS).
// Calibrada: con el tope de antes (1,15) el casco pasa de 0,57 y FALLA; con el de ahora, no.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-curva-foto.mjs
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {CIERRA_PLANTA, CIERRA_TOPE, curvaFoto, GAMMA_TOPE, medidaFoto, topeApertura, topeGamma} from '../src/curva-foto.ts';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const MUESTRA = `${raiz}scripts/critico/calibracion/foto-muestra-t27-16x9.png`;
// Píxeles RGBA de la muestra (PIL; sin dependencias de node para PNG).
const {w, h, px} = JSON.parse(execFileSync('python3', ['-c', `
import json, sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
print(json.dumps({'w': im.width, 'h': im.height, 'px': list(im.tobytes())}))`, MUESTRA], {encoding: 'utf8', maxBuffer: 1 << 26}));
let fallos = 0;
const ok = (c, m) => { console.log(`${c ? 'ok   ' : 'FALLA'} ${m}`); if (!c) fallos++; };
const md = Uint8ClampedArray.from(px);
const {lums} = medidaFoto(md, w * h);
// Casco de Necoclí en la muestra (abajo a la derecha del plano; caja del juez: x 0,53–0,68, y 0,73–1,00): su mediana.
const casco = [];
for (let y = Math.floor(0.78 * h); y < Math.floor(0.97 * h); y++) for (let x = Math.floor(0.55 * w); x < Math.floor(0.67 * w); x++) {
  const i = (y * w + x) * 4;
  casco.push((0.2126 * md[i] + 0.7152 * md[i + 1] + 0.0722 * md[i + 2]) / 255);
}
casco.sort((a, b) => a - b);
const mCasco = casco[casco.length >> 1];
const TECHO = 0.57; // ortofoto 0,45–0,47 y EOX 0,51 del casco, con margen para la exposición del plano oblicuo
const ahora = curvaFoto(lums), antes = curvaFoto(lums, 1.15);
ok(antes.tono(mCasco) > TECHO, `calibración: con el tope de antes (1,15) el casco (${mCasco.toFixed(3)} en la foto) sale a ${antes.tono(mCasco).toFixed(3)} > ${TECHO}`);
ok(ahora.tono(mCasco) <= TECHO, `el casco sale a ${ahora.tono(mCasco).toFixed(3)} ≤ ${TECHO} (gamma ${ahora.gam.toFixed(3)}, tope ${GAMMA_TOPE})`);
ok(ahora.gam < GAMMA_TOPE, `la gamma llega a la media 0,33 de la tierra sin tocar el tope (${ahora.gam.toFixed(3)} < ${GAMMA_TOPE})`);
// La selva no se hunde: su mediana (abajo a la izquierda) queda en la luz de una foto aérea de selva (≥ 0,12).
const selva = [];
for (let y = Math.floor(0.75 * h); y < h; y++) for (let x = 0; x < Math.floor(0.25 * w); x++) {
  const i = (y * w + x) * 4;
  selva.push((0.2126 * md[i] + 0.7152 * md[i + 1] + 0.0722 * md[i + 2]) / 255);
}
selva.sort((a, b) => a - b);
const mSelva = ahora.tono(selva[selva.length >> 1]);
ok(mSelva >= 0.12, `la selva sigue con luz: ${mSelva.toFixed(3)} ≥ 0,12`);
// Tope por inclinación (14-11): en planta (Urabá de prueba-perfil-luz, 30°) sigue 1,15 (con 1,3 se apagaba a luz 0,26);
// en oblicuo (casco de t27,5, 48°) llega a 1,3.
ok(Math.abs(topeGamma(30) - 1.15) < 1e-9, `en planta (30°) el tope sigue en 1,15 (${topeGamma(30)})`);
ok(Math.abs(topeGamma(48) - GAMMA_TOPE) < 1e-9, `en oblicuo (48°, t27,5) el tope es ${GAMMA_TOPE} (${topeGamma(48)})`);
// Apertura por inclinación (11-12): en planta (Urabá, 30°) la tierra estrecha se abre hasta CIERRA_PLANTA (con 1,45 el
// cuadro de prueba-perfil-luz quedaba en 0,3997 < 0,40); en oblicuo (48°, casco de t27,5) sigue en 1,45.
ok(Math.abs(topeApertura(30) - CIERRA_PLANTA) < 1e-9 && CIERRA_PLANTA > CIERRA_TOPE, `en planta (30°) la apertura llega a ${CIERRA_PLANTA} (${topeApertura(30)})`);
ok(Math.abs(topeApertura(48) - CIERRA_TOPE) < 1e-9, `en oblicuo (48°, t27,5) la apertura sigue en ${CIERRA_TOPE} (${topeApertura(48)})`);
{
  // Tierra estrecha como la de Urabá (p5–p95 ≈ 0,21 tras la gamma): con la apertura de planta se abre más que con 1,45.
  const estrecha = Float32Array.from({length: 4000}, (_, i) => 0.2 + 0.12 * ((i * 7919) % 4000) / 4000);
  const c = (k) => { const t = curvaFoto(estrecha, 1.15, k).tono; return t(0.314) - t(0.206); };
  ok(c(topeApertura(30)) > c(CIERRA_TOPE) + 0.01, `tierra estrecha en planta: contraste ${c(topeApertura(30)).toFixed(3)} > ${c(CIERRA_TOPE).toFixed(3)} con el tope de antes`);
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: la curva expone la tierra como una foto (el casco no sube a crema)');
process.exit(fallos ? 1 : 0);
