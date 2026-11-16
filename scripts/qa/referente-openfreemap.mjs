// Referente REAL de cartografía vectorial (16-11, encargo cartografia-rotulos): un estilo de OpenFreeMap (Positron, Liberty,
// Bright; © OpenMapTiles © OpenStreetMap, ODbL) renderizado con el MISMO MapLibre del proyecto, en la MISMA geometría que el
// fotograma del cazador (scripts/qa/cazar.mjs --global): 960×540 CSS, zoom del barrido = zoom de MapLibre (anchoCss 960 →
// desfaseZoom 0), inclinación 0° / 25° / 45° a z6 / z10 / z14–17, rumbo 0 y el campo vertical de la cámara (CAMPO_VERTICAL).
// Antes estas capturas se hacían con una página suelta en .tmp y no quedaban: aquí es una herramienta para que todo
// juicio de un estilo gráfico tenga su referente del MISMO género, sitio y escala (reglas 4 y 10).
//
// Uso (Chromium con el candado: bash scripts/noche/turno-chromium.sh node scripts/qa/referente-openfreemap.mjs …):
//   node scripts/qa/referente-openfreemap.mjs --estilos=positron,liberty --sitios=nueva-york,marsella --zooms=10
//        [--salida=.tmp/ref] [--puerto=6711] [--rotulos=0]   (--rotulos=0 apaga los símbolos: mide solo el dibujo)
// Escribe <salida>/real-<estilo>-<sitio>-z<zoom>.png
import {createServer} from 'node:http';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, extname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {SITIOS_GLOBALES} from './global.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const op = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const ESTILOS = op('estilos', 'positron').split(',');
const SITIOS = op('sitios', 'nueva-york').split(',');
const ZOOMS = op('zooms', '10').split(',').map(Number);
const SALIDA = join(RAIZ, op('salida', '.tmp/ref'));
const PUERTO = Number(op('puerto', 6711));
const ROTULOS = op('rotulos', '1') !== '0';
// Misma inclinación que proyectoGlobal (scripts/qa/global.mjs) y mismo campo vertical que src/camara-constantes.ts.
const inclinacion = (z) => (z >= 14 ? 45 : z >= 10 ? 25 : 0);
const CAMPO = Number(/CAMPO_VERTICAL = ([\d.]+)/.exec(readFileSync(join(RAIZ, 'src/camara-constantes.ts'), 'utf8'))?.[1] ?? 32.4);
mkdirSync(SALIDA, {recursive: true});

const DIST_ML = join(RAIZ, 'node_modules/maplibre-gl/dist');
const PAGINA = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/ml/maplibre-gl.css">
<style>html,body{margin:0}#m{width:960px;height:540px}</style><div id="m"></div>
<script type="module">
import * as ml from '/ml/maplibre-gl.mjs';
window.ml = ml;
window.listo = true;
</script>`;
const TIPOS = {'.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json'};
const srv = createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/' || u === '/index.html') { r.writeHead(200, {'content-type': 'text/html'}); return r.end(PAGINA); }
  if (u.startsWith('/ml/')) {
    const f = join(DIST_ML, u.slice(4));
    if (f.startsWith(DIST_ML) && existsSync(f)) { r.writeHead(200, {'content-type': TIPOS[extname(f)] ?? 'application/octet-stream'}); return r.end(readFileSync(f)); }
  }
  r.writeHead(404); r.end();
});
await new Promise((ok) => srv.listen(PUERTO, '127.0.0.1', ok));
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
try {
  const pag = await nav.newPage({viewport: {width: 960, height: 540}, deviceScaleFactor: 1});
  await pag.goto(`http://127.0.0.1:${PUERTO}/`);
  await pag.waitForFunction(() => window.listo === true, null, {timeout: 60000});
  for (const estilo of ESTILOS) {
    const url = `https://tiles.openfreemap.org/styles/${estilo}`;
    for (const sitio of SITIOS) {
      const s = SITIOS_GLOBALES.find((x) => x[0] === sitio);
      if (!s) throw new Error(`sitio desconocido ${sitio}`);
      for (const z of ZOOMS) {
        const png = await pag.evaluate(async ([url, centro, zoom, pitch, campo, rotulos]) => {
          const st = await (await fetch(url)).json();
          if (!rotulos) st.layers = st.layers.filter((l) => l.type !== 'symbol');
          document.getElementById('m').innerHTML = '';
          const map = new window.ml.Map({container: 'm', style: st, center: centro, zoom, pitch, bearing: 0, interactive: false,
            attributionControl: false, fadeDuration: 0, canvasContextAttributes: {preserveDrawingBuffer: true}, pixelRatio: 1});
          map.setVerticalFieldOfView?.(campo);
          await new Promise((ok) => map.once('idle', ok));
          await new Promise((ok) => setTimeout(ok, 300));
          map.triggerRepaint();
          await new Promise((ok) => map.once('idle', ok));
          const d = map.getCanvas().toDataURL('image/png');
          map.remove();
          return d;
        }, [url, [s[3], s[4]], z, inclinacion(z), CAMPO, ROTULOS]);
        const f = join(SALIDA, `real-${estilo}${ROTULOS ? '' : '-sinrotulos'}-${sitio}-z${z}.png`);
        writeFileSync(f, Buffer.from(png.split(',')[1], 'base64'));
        console.log(f);
      }
    }
  }
} finally {
  await nav.close();
  srv.close();
}
