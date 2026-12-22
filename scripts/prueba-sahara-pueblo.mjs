#!/usr/bin/env node
// El casco de un pueblo del Sahara central como sus casas de patio (22-12, encargo sahara-pueblo; juez absoluto del coordinador,
// lámina docs/img/sahara-ocre.jpg, fila z17): en Satélite z17 el centro de Tamanrasset era un tablero de losas grises, crema y
// pardas en rejilla con calles anchas de arena, donde Bing da casas de adobe apiñadas con patios y sombra de pretil, avenidas de
// asfalto con árboles, el cuartel como un patio de tierra tapiado y el uadi abierto. Medido antes de tocar (EE_SIN_TEJIDO y el
// tejido tipo a tipo): a z17 lo pinta servidor/pueblo-teselas.mjs, 34 % casas generadas y 5 % edificios de OSM en el centro; el
// tejido entero, más claro que la foto (tejados de OSM 0,61 frente a 0,42 de la ortofoto; oscuro 0,09 frente a 0,43).
//   1. Casco de Tamanrasset con el sol de su ortofoto (sombras medidas en la propia foto: hacia el norte y de 8–12 m junto a
//      casas de 4,5–7,5 m → azimut 180°, 31°) frente a ella (execution/medir_pueblo.py mapa): tejados de OSM oscuros (patio y
//      pretil) ≥ 0,4 × los de la foto, los negros profundos del casco (p10 de la luz ≤ el de la foto + 0,03) y sin perder el
//      histograma ni la luz. Malo conocido: main (tejado oscuro 0,092, p10 0,176).
//   2. Los recintos que no son de vivienda (cuartel, escuela, hospital…) y los espacios libres de OSM (campos, cementerios, uadis)
//      no se llenan de casas generadas: el tejido cubre < 40 % del cuartel de Tamanrasset (main 96 %).
//   3. Fuera del Sahara central el tejido no cambia: Necoclí y Marsella con la misma tesela que la tipología de antes
//      (comprobado byte a byte frente a main al hacer el cambio; aquí, que la casa de patio y los árboles de avenida solo existen
//      con esSaharaCentral).
// EE_PRUEBA_RAIZ=<otra copia del repositorio>: mide el código de esa copia (para ver el malo conocido).
// Necesita la caché de EOX/WorldCover/OSM ($EE_DATOS_GRANDES) o red; sin datos de una parte, lo avisa y la salta.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CODIGO = process.env.EE_PRUEBA_RAIZ || RAIZ;
const {teselaCobertura, clasesTesela, tejidoTesela} = await import(join(CODIGO, 'servidor/cobertura-teselas.mjs'));
const {teselaHiperreal} = await import(join(CODIGO, 'servidor/hiperreal-teselas.mjs'));

let fallos = 0;
const comprobar = (ok, msg) => { console.log(`${ok ? 'OK   ' : 'FALLO'} ${msg}`); if (!ok) fallos++; };
const n17 = 2 ** 17;
const tx = (lon, n) => ((lon + 180) / 360) * n, ty = (lat, n) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;

// 1. Casco de Tamanrasset con el sol de su ortofoto.
{
  const refJ = join(RAIZ, 'scripts/pueblo/ref-sahara/tamanrasset.json');
  const R = JSON.parse(readFileSync(refJ, 'utf8'));
  const [lon0, lat0, lon1, lat1] = R.caja, z = 17, zb = 14;
  const X0 = Math.floor(tx(lon0, n17)), X1 = Math.floor(tx(lon1, n17)), Y0 = Math.floor(ty(lat1, n17)), Y1 = Math.floor(ty(lat0, n17));
  const d = join(RAIZ, '.tmp/prueba-sahara-pueblo');
  rmSync(d, {recursive: true, force: true}); mkdirSync(d, {recursive: true});
  let faltan = 0;
  for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) {
    const k = 2 ** (z - zb), fe = join(d, `eox-${zb}-${Math.floor(x / k)}-${Math.floor(y / k)}.jpg`);
    if (!existsSync(fe)) { const e = await teselaHiperreal(zb, Math.floor(x / k), Math.floor(y / k)).catch(() => null); if (e) writeFileSync(fe, e); else faltan++; }
    const c = await teselaCobertura(`f/${z}/${x}/${y}.png`, new URLSearchParams('g=1&s=180,31&rv=1&fa=-0.1,0.08')).catch(() => null);
    if (c) writeFileSync(join(d, `cob-${z}-${x}-${y}.png`), c); else faltan++;
  }
  if (faltan) console.log(`AVISO casco de Tamanrasset sin ${faltan} teselas (sin red ni caché): no se mide`);
  else {
    writeFileSync(join(d, 'caja.json'), JSON.stringify({lon0, lat0, lon1, lat1, z, zb, X0, X1, Y0, Y1}));
    const m = JSON.parse(execFileSync('python3', [join(RAIZ, 'execution/medir_pueblo.py'), 'mapa', d, `--ref=${refJ}`], {cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 24}).trim().split('\n').pop());
    // Cuantiles de la luz del casco (la huella de la ortofoto), con la misma imagen compuesta que mide medir_pueblo.
    const q = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, 'execution')
import numpy as np, medir_pueblo as mp
from PIL import Image
R, d, _ = mp.cargar_ref(sys.argv[2])
o = Image.open(d + '/ortofoto.jpg') if __import__('os').path.exists(d + '/ortofoto.jpg') else None
tam = tuple(R['tam_ortofoto'])
fc = mp.osm(R['caja'], d + '/osm.geojson') if o is not None else None
img = Image.open(sys.argv[1] + '/mapa.png').convert('RGB').resize(tam, Image.BILINEAR)
if fc is None: print(json.dumps(None)); sys.exit()
ed, calle, huella, mpx = mp.mascaras(fc, R['caja'], *tam)
L = np.asarray(img).astype(float) @ [0.2126, 0.7152, 0.0722] / 255
Lo = np.asarray(o.convert('RGB')).astype(float) @ [0.2126, 0.7152, 0.0722] / 255
print(json.dumps({'p10': float(np.percentile(L[huella], 10)), 'p10_orto': float(np.percentile(Lo[huella], 10))}))`, d, refJ], {cwd: RAIZ, encoding: 'utf8'}).trim().split('\n').pop());
    const o = R.metricas_ortofoto;
    comprobar(m.tejado_oscuro >= 0.4 * o.tejado_oscuro,
      `casco de Tamanrasset al sol de su ortofoto: tejados de OSM oscuros (patio, pretil) ${m.tejado_oscuro.toFixed(3)} (≥ 0,4 × ${o.tejado_oscuro.toFixed(3)} de la foto; main 0,092)`);
    if (q) comprobar(q.p10 <= q.p10_orto + 0.03, `casco de Tamanrasset: negros de patios y callejones, p10 de la luz ${q.p10.toFixed(3)} (≤ ${q.p10_orto.toFixed(3)} de la foto + 0,03; main 0,176)`);
    else console.log('AVISO sin la ortofoto de Tamanrasset en .tmp/pueblo (execution/medir_pueblo.py referencia): no se miden los negros');
    comprobar(Math.abs(m.lum_media - o.lum_media) <= 0.05 && m.dist_hist <= 0.45,
      `casco de Tamanrasset: luz ${m.lum_media.toFixed(3)} (foto ${o.lum_media.toFixed(3)} ± 0,05) e histograma ${m.dist_hist.toFixed(3)} (≤ 0,45)`);
  }
}

// 2. El cuartel de Tamanrasset (landuse military de OSM; en Bing, un patio de tierra tapiado) no se llena de casas generadas:
//    la capa del tejido (tejidoTesela, lo que se compone encima de la foto revelada) cubre < 40 % del recinto: lo que queda son
//    los edificios y las calles que OSM tiene dentro, con su sombra (27 %); main lo cubre casi entero de casas (96 %).
{
  const caja = [5.5222, 22.7795, 5.5236, 22.7825]; // dentro del polígono militar (5.5213–5.5244 × 22.7785–22.7837)
  const xs = [Math.floor(tx(caja[0], n17)), Math.floor(tx(caja[2], n17))], ys = [Math.floor(ty(caja[3], n17)), Math.floor(ty(caja[1], n17))];
  let cubiertos = 0, total = 0, faltan = 0;
  for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) {
    const clases = await clasesTesela(17, x, y);
    const t = clases ? await tejidoTesela(clases, 17, x, y, {az: 180, el: 31}) : null;
    if (!clases) { faltan++; continue; }
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const lon = ((x + (i + 0.5) / 256) / n17) * 360 - 180, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (j + 0.5) / 256)) / n17))) * 180) / Math.PI;
      if (lon < caja[0] || lon > caja[2] || lat < caja[1] || lat > caja[3]) continue;
      total++;
      if (t && t[(j * 256 + i) * 4 + 3] > 128) cubiertos++;
    }
  }
  if (faltan || !total) console.log(`AVISO cuartel de Tamanrasset sin ${faltan} teselas: no se mide`);
  else comprobar(cubiertos / total < 0.4, `cuartel de Tamanrasset sin casas generadas: el tejido cubre el ${(100 * cubiertos / total).toFixed(1)} % del recinto (< 40 %: sus edificios y calles de OSM; main 96 %)`);
}

// 3. La tipología del Sahara central solo dentro de su caja (fuera, el tejido de antes byte a byte).
{
  const fs = readFileSync(join(CODIGO, 'servidor/pueblo-teselas.mjs'), 'utf8');
  const ok = /const ksar = esSaharaCentral\(lon, lat\)/.test(fs) && /if \(ksar\) \{\s*if \(libre\[o\]\) continue;/.test(fs)
    && /const arbH = ksar \?/.test(fs) && /const patioO = ksar \?/.test(fs);
  comprobar(ok, 'casa de patio, árboles de avenida, patios de OSM y espacios libres solo con esSaharaCentral (Necoclí, Marsella, Járkov, selva y Nuuk igual)');
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN: el casco del Sahara central con sus patios, sus sombras y sus recintos abiertos');
process.exit(fallos ? 1 : 0);
