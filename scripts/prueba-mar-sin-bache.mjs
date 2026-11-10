// Mar sin bloque de tierra (queja del 10-11, «Starship desde Necoclí», estilo atlas, z11,6 incl. 48°): el plano de
// ciudad pintaba un FONDO de tierra opaco y el mar solo con el agua de las teselas de OSM; sin tesela (fila lejana con
// inclinación o aún sin cargar) quedaba un bloque beige de borde recto sobre el mar. Sin navegador ni red (< 5 s):
//  1. Estructura, para varios estilos (claros y oscuros) y para el plano 2D, la ciudad 3D y el estilo calles: ninguna
//     capa de fondo del color de la tierra; el suelo es la tierra real (ne-paises) ensanchada, sobre un fondo del color
//     del agua, y el agua de OSM va encima.
//  2. Medidor (scripts/mar/tierra-sobre-mar.mjs) con la máscara de agua: un cuadro sintético con un bloque de tierra de
//     borde recto sobre el mar falla, y el mismo mar con solo la franja de costa pasa; la captura del usuario
//     (docs/img/mar-sin-bache/queja-recorte.png) falla. Con argumentos (`--fotograma f.jpg --mascara m.png --tierra
//     #RRGGBB`) mide un fotograma real del circuito de GPU.
import {buildSync} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {medirTierraSobreMar, veredictoMar} from './mar/tierra-sobre-mar.mjs';

const fallos = [];
const ok = (c, m) => { if (!c) fallos.push(m); };

// ── 1. Estructura ────────────────────────────────────────────────────────────────────────────────────────────────
const dir = mkdtempSync(join(tmpdir(), 'mar-sin-bache-'));
const ent = join(dir, 'e.ts');
writeFileSync(ent, `export {capasCiudadSuelo, capasCiudadAgua, integrarCiudad} from '${process.cwd()}/src/ciudad2d.ts';
export {capasCiudad3d, sueloRecortado, FUENTE_TIERRA_NE} from '${process.cwd()}/src/ciudad3d.ts';`);
const sal = join(dir, 'e.mjs');
buildSync({entryPoints: [ent], bundle: true, format: 'esm', platform: 'node', outfile: sal, logLevel: 'silent'});
const M = await import(pathToFileURL(sal).href);
const letra = {recta: ['a'], media: ['a'], cursiva: ['a'], serifa: ['a']};
// Tierra y agua de estilos reales (atlas, documental, noche, minimalista, retro) y de calles (OpenFreeMap liberty).
const ESTILOS = [['atlas', '#EFE6D1', '#AFC3C8'], ['documental', '#2A2E33', '#16222E'], ['noche', '#1B1F27', '#0B1220'],
  ['minimalista', '#F4F4F2', '#D6DEE5'], ['retro', '#E8D9B5', '#9DB7B5']];
const colorDe = (l) => l.paint?.['background-color'] ?? l.paint?.['fill-color'] ?? l.paint?.['line-color'];
for (const [nombre, tierra, agua] of ESTILOS) {
  // Orden real de capasBase (src/estilos.ts): fondo de mar, tierra, resaltado de países, lagos, mar encima, fronteras.
  const base = [{id: 'oceano', type: 'background'}, {id: 'tierra', type: 'fill', source: 'ne-paises'},
    {id: 'mm-pais-sombra', type: 'fill'}, {id: 'mm-pais-relleno', type: 'fill'}, {id: 'lagos', type: 'fill'},
    {id: 'mar-encima', type: 'fill'}, {id: 'fronteras', type: 'line'}, {id: 'mm-foco', type: 'fill'}];
  const capas = M.integrarCiudad(structuredClone(base), {tierra, agua, tinta: '#222222', idioma: 'es', letra});
  const plano = capas.filter((l) => l.id.startsWith('plano-'));
  const fondos = plano.filter((l) => l.type === 'background');
  const iAguaOsm = capas.findIndex((l) => l.id === 'plano-agua');
  const suelo = plano.find((l) => l.id === 'plano-suelo');
  ok(fondos.length === 1 && fondos[0].id === 'plano-mar', `${nombre}: el plano tiene fondos ${fondos.map((l) => l.id)} (solo vale 'plano-mar', del color del agua)`);
  const aguaPlano = capas.find((l) => l.id === 'plano-agua')?.paint?.['fill-color'];
  ok(fondos.every((l) => colorDe(l) === aguaPlano), `${nombre}: el fondo del plano no es del color del agua de OSM`);
  ok(suelo?.type === 'fill' && suelo.source === M.FUENTE_TIERRA_NE, `${nombre}: el suelo del plano no es la tierra real (ne-paises)`);
  ok(capas.some((l) => l.id === 'plano-suelo-margen' && l.type === 'line'), `${nombre}: falta el margen de costa del suelo`);
  ok(iAguaOsm > capas.indexOf(suelo), `${nombre}: el agua de OSM no va encima del suelo`);
  const c3 = M.capasCiudad3d({tierra, agua});
  const f3 = c3.filter((l) => l.type === 'background');
  const agua3 = c3.find((l) => l.id === 'ee-ciudad-agua')?.paint?.['fill-color'];
  ok(f3.every((l) => colorDe(l) === agua3), `${nombre}: la ciudad 3D pinta un fondo que no es agua (${f3.map((l) => l.id)})`);
  ok(c3.some((l) => l.type === 'fill' && l.source === M.FUENTE_TIERRA_NE), `${nombre}: la ciudad 3D no recorta su suelo con la tierra real`);
}
// Estilo calles: su fondo de tierra se sustituye (src/estilos.ts) por sueloRecortado.
const calles = M.sueloRecortado?.('calles-', '#F8F4F0', 'rgb(158,189,255)', 1, 0) ?? [{type: 'background', paint: {'background-color': '#F8F4F0'}}];
ok(calles.filter((l) => l.type === 'background').every((l) => colorDe(l) === 'rgb(158,189,255)'), 'calles: el fondo no es agua');
const fuenteEstilos = (await import('node:fs')).readFileSync('src/estilos.ts', 'utf8');
ok(/l\.type !== 'background' \? \[l\]\s*:\s*sueloRecortado\('calles-'/.test(fuenteEstilos), 'calles: src/estilos.ts ya no sustituye el fondo de tierra de OpenFreeMap');

// ── 2. Medidor con máscara de agua ───────────────────────────────────────────────────────────────────────────────
const W = 480, H = 270;
const cuadro = (pinta) => {
  const d = new Uint8ClampedArray(W * H * 4), agua = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const costa = 360 + 20 * Math.sin(y / 9); // tierra real a la derecha, costa irregular
    const i = y * W + x;
    agua[i] = x < costa ? 1 : 0;
    const c = pinta(x, y, x < costa, costa);
    d.set([...c, 255], i * 4);
  }
  return {d, agua};
};
const TIERRA = [239, 230, 209], AGUA = [60, 110, 150];
const malo = cuadro((x, y, mar) => !mar || y < 120 - x * 0.12 + 60 ? TIERRA : AGUA); // bloque con filo recto (la queja)
const rMalo = medirTierraSobreMar(malo.d, W, H, malo.agua, TIERRA);
ok(veredictoMar(rMalo), `el medidor no ve el bloque de tierra con borde recto (${JSON.stringify(rMalo)})`);
ok(rMalo.rectaPx >= 160, `el medidor no ve el borde recto del bloque (${rMalo.rectaPx} px)`);
const bueno = cuadro((x, y, mar, costa) => !mar || x > costa - 8 ? TIERRA : AGUA); // solo la franja de costa (margen)
const rBueno = medirTierraSobreMar(bueno.d, W, H, bueno.agua, TIERRA);
ok(!veredictoMar(rBueno), `el medidor marca un mar limpio (${veredictoMar(rBueno)})`);

// Imagen → RGBA con Python (PIL), sin dependencias de Node.
const rgba = (ruta) => {
  const out = execFileSync('python3', ['-c', `import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert('RGBA');sys.stdout.write(f"{i.width} {i.height}\\n");sys.stdout.flush();sys.stdout.buffer.write(i.tobytes())`, ruta], {maxBuffer: 1 << 28});
  const nl = out.indexOf(10);
  const [w, h] = out.subarray(0, nl).toString().split(' ').map(Number);
  return {w, h, d: out.subarray(nl + 1)};
};
// Captura del usuario: todo el recorte es mar salvo la orilla de la derecha (x > 735); tierra medida en el bloque.
const q = rgba('docs/img/mar-sin-bache/queja-recorte.png');
const mq = new Uint8Array(q.w * q.h);
for (let i = 0; i < mq.length; i++) mq[i] = i % q.w < 735 ? 1 : 0;
const rq = medirTierraSobreMar(q.d, q.w, q.h, mq, [153, 150, 129], {tol: 40});
ok(veredictoMar(rq), `la captura del usuario no se marca como mala (${JSON.stringify(rq)})`);
console.log(`Queja del usuario: ${veredictoMar(rq)} · borde recto ${rq.rectaPx} px`);

// ── Fotograma real (circuito de GPU) con su máscara ─────────────────────────────────────────────────────────────
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : null; };
if (arg('fotograma')) {
  const f = rgba(arg('fotograma')), m = rgba(arg('mascara'));
  const ma = new Uint8Array(f.w * f.h);
  for (let i = 0; i < ma.length; i++) ma[i] = m.d[i * 4] > 127 ? 1 : 0;
  const t = arg('tierra').match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
  const r = medirTierraSobreMar(f.d, f.w, f.h, ma, t, {tol: 40});
  console.log(`${arg('fotograma')}: ${veredictoMar(r) ?? 'mar limpio'} · ${JSON.stringify(r)}`);
  if (veredictoMar(r)) fallos.push(`${arg('fotograma')}: ${veredictoMar(r)}`);
}

if (fallos.length) { console.error('FALLA:\n  ' + fallos.join('\n  ')); process.exit(1); }
console.log(`Mar sin bloque de tierra: OK (${ESTILOS.length} estilos · plano 2D, ciudad 3D y calles · medidor y captura)`);
