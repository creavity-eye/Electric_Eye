#!/usr/bin/env node
// El casco de un pueblo se ve como una foto aérea, no como una «meseta crema» (crítico 13-11, Necoclí en el Hiperreal).
// Sin navegador: por cada sitio de scripts/pueblo/ref/*.json (cifras medidas en su ortofoto con execution/medir_pueblo.py:
// Necoclí y Turbo en Urabá, un pueblo andino y uno del desierto en otro continente) pinta el mapa cenital a z17 (foto EOX +
// cobertura con el tejido urbano de OSM, servidor/pueblo-teselas.mjs) y lo mide dentro de la huella del casco frente a su
// ortofoto: crema, desviación de luminancia, textura, verde intraurbano, tejados oscuros, luminancia y distancia de
// histograma (umbrales en medir_pueblo.veredicto). Calibrada: el mapa de la vuelta anterior
// (scripts/pueblo/calibracion/necocli-antes-z16.jpg, la meseta crema) FALLA con los mismos umbrales.
// Necesita la caché de WorldCover/EOX/OSM ($EE_DATOS_GRANDES) o red; sin datos de un sitio, lo avisa y lo salta.
// Uso: node scripts/prueba-pueblo-real.mjs [sitio…]
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {teselaHiperreal} from '../servidor/hiperreal-teselas.mjs';
import {teselaCobertura} from '../servidor/cobertura-teselas.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };
const py = (args) => JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_pueblo.py'), ...args], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 24}).trim().split('\n').pop());
const SOL = '130,58'; // sol alto de media mañana, como el de las ortofotos con las que se compara

// 1. Calibración: la meseta crema de la vuelta anterior falla.
{
  const m = py(['medir', join(RAIZ, 'scripts/pueblo/calibracion/necocli-antes-z16.jpg'), `--ref=${join(RAIZ, 'scripts/pueblo/ref/necocli.json')}`, '--json', '--juzgar']);
  ok(m.fallos.length >= 3, `calibración: la meseta crema de antes falla (${m.fallos.length} reglas: ${m.fallos.slice(0, 3).join('; ')})`);
}

// 1b. El complemento del juez de entrega (execution/juez_extra/pueblo.py) ve la meseta crema en el fotograma del vídeo
//     (t27,5 de la vuelta anterior, 16:9 y 9:16) y no la ve en el de ahora.
{
  const crema = (f) => +execFileSync('python3', ['-c', `import sys; sys.path.insert(0, 'execution/juez_extra'); import pueblo; from PIL import Image; print(pueblo.mancha_crema(Image.open(sys.argv[1]))[0])`, f], {cwd: RAIZ, encoding: 'utf8'}).trim();
  for (const fmt of ['16x9', '9x16']) {
    const a = crema(join(RAIZ, `scripts/pueblo/calibracion/crit-antes-t27-${fmt}.jpg`));
    ok(a >= 0.015, `juez: meseta crema de antes en el vídeo ${fmt} (${(100 * a).toFixed(1)} % del cuadro ≥ 1,5 %)`);
    const fd = join(RAIZ, `scripts/pueblo/calibracion/crit-despues-t27-${fmt}.jpg`);
    if (existsSync(fd)) { const d = crema(fd); ok(d < 0.012, `juez: sin meseta crema ahora en ${fmt} (${(100 * d).toFixed(1)} % < 1,2 %)`); }
  }
}

// 2. Cada sitio, con el código de ahora.
const pedidos = process.argv.slice(2);
for (const f of readdirSync(join(RAIZ, 'scripts/pueblo/ref')).filter((x) => x.endsWith('.json'))) {
  const sitio = f.slice(0, -5);
  if (pedidos.length && !pedidos.includes(sitio)) continue;
  const R = JSON.parse(readFileSync(join(RAIZ, 'scripts/pueblo/ref', f), 'utf8'));
  const [lon0, lat0, lon1, lat1] = R.caja, z = 17, zb = 14; // z17 ≈ 1,2 m/px: la resolución de la ortofoto
  const n = 2 ** z, tx = (lon) => ((lon + 180) / 360) * n, ty = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const X0 = Math.floor(tx(lon0)), X1 = Math.floor(tx(lon1)), Y0 = Math.floor(ty(lat1)), Y1 = Math.floor(ty(lat0));
  const d = join(RAIZ, '.tmp/prueba-pueblo', sitio);
  rmSync(d, {recursive: true, force: true}); mkdirSync(d, {recursive: true});
  let faltan = 0;
  for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) {
    const k = 2 ** (z - zb);
    const e = await teselaHiperreal(zb, Math.floor(x / k), Math.floor(y / k)).catch(() => null);
    if (e) writeFileSync(join(d, `eox-${zb}-${Math.floor(x / k)}-${Math.floor(y / k)}.jpg`), e); else faltan++;
    const c = await teselaCobertura(`f/${z}/${x}/${y}.png`, new URLSearchParams(`g=1&s=${SOL}`)).catch(() => null);
    if (c) writeFileSync(join(d, `cob-${z}-${x}-${y}.png`), c); else faltan++;
  }
  if (faltan) { console.log(`aviso: ${sitio} sin ${faltan} teselas (sin red ni caché): se salta`); continue; }
  writeFileSync(join(d, 'caja.json'), JSON.stringify({lon0, lat0, lon1, lat1, z, zb, X0, X1, Y0, Y1}));
  const m = py(['mapa', d, `--ref=${join(RAIZ, 'scripts/pueblo/ref', f)}`]);
  const o = R.metricas_ortofoto;
  ok(!m.fallos.length, `${R.nombre ?? sitio}: crema ${m.crema.toFixed(3)} (orto ${o.crema.toFixed(3)}), textura ${m.textura.toFixed(3)} (${o.textura.toFixed(3)}), `
    + `desv. 2 m ${m.desv_lum_2m.toFixed(3)} (${o.desv_lum_2m.toFixed(3)}), verde ${m.verde.toFixed(3)} (${o.verde.toFixed(3)}), lum ${m.lum_media.toFixed(3)} (${o.lum_media.toFixed(3)}), `
    + `dist. hist. ${m.dist_hist.toFixed(3)}${m.fallos.length ? ' · ' + m.fallos.join('; ') : ''}`);
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: cascos con tejados, calles, patios y sombras en todos los sitios');
process.exit(fallos ? 1 : 0);
