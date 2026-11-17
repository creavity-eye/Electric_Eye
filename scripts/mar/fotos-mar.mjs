// Fotogramas del mar en sitios de referencia (13-11, «mar claro»): el mismo encuadre que los mosaicos reales de
// execution/referentes_mar.py (vista cenital, misma escala) y una vista oblicua, en hiperreal y en un estilo gráfico, para
// medirlos con execution/medir_mar.py y montar las láminas antes/después/referencia (scripts/mar/lamina_mar_claro.py).
// Uso: node scripts/mar/fotos-mar.mjs <puerto> <carpeta-dist> <salida> [--casos=a,b] [--estilos=hiperreal,atlas]
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const [PUERTO = '5184', DIST = 'dist', SALIDA = '.tmp/mar'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const op = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
mkdirSync(SALIDA, {recursive: true});

// [nombre, centro, zoom, inclinación, rumbo, referente]. La escala de cenital coincide con el mosaico de 4×4 teselas
// del referente: 1920 px de MapLibre a z = z_tesela − 0,09 miden lo mismo que 4 teselas de 256 px a z_tesela.
export const CASOS_MAR = [
  ['marsella-z11', [5.33, 43.18], 10.91, 0, 0, 'marsella-abierto-z11'],
  ['marsella-z15', [5.33, 43.235], 14.91, 0, 0, 'marsella-abierto-z15-ign'],
  ['marsella-z16', [5.33, 43.235], 15.91, 0, 0, 'marsella-abierto-z16-ign'],
  ['marsella-calanques-z15', [5.445, 43.205], 14.91, 0, 0, 'marsella-calanques-z15-ign'],
  ['marsella-oblicua-z11', [5.33, 43.2], 10.6, 55, 20, null],
  ['marsella-oblicua-z15', [5.33, 43.235], 15, 60, 10, null],
  ['vieux-port-z16', [5.365, 43.2945], 15.91, 0, 0, 'marsella-vieuxport-z16-ign'],
  ['uraba-z11', [-76.85, 8.45], 10.91, 0, 0, 'uraba-z11-eox'],
  ['uraba-z15', [-76.80, 8.43], 14.91, 0, 0, 'uraba-z15-eox'],
  ['mallorca-z15', [3.19, 39.352], 14.91, 0, 0, 'mallorca-calas-z15-pnoa'],
  ['mar-del-norte-z11', [4.0, 52.2], 10.91, 0, 0, 'mar-del-norte-z11-eox'],
  ['mar-del-norte-z15', [4.245, 52.11], 14.91, 0, 0, 'mar-del-norte-z15-eox'],
  ['sanandres-z11', [-81.70, 12.55], 10.91, 0, 0, 'caribe-sanandres-z11-eox'],
  ['sanandres-z14', [-81.68, 12.58], 13.91, 0, 0, 'caribe-sanandres-z14-eox'],
  // Nuuk z17 como el barrido global (scripts/qa/global.mjs, groenlandia t=10: 45° de inclinación). Referente: Bing aéreo
  // (execution/referentes_contraste.py --fuentes=bing --sitios=groenlandia --zooms=17): mar azul marino casi negro y liso.
  ['nuuk-z17', [-51.722, 64.175], 17, 45, 0, null],
];
const casos = op('casos', '') ? CASOS_MAR.filter((c) => op('casos').split(',').includes(c[0])) : CASOS_MAR;
const ESTILOS = op('estilos', 'hiperreal').split(',');
const HORA = +op('hora', '12.5');
// Opciones extra del proyecto (JSON, p. ej. '{"etalonaje":0}') y diagnóstico del agua (window.eeAguaDiag.modo: 1 cobertura,
// 2 color de la capa de agua sin mezclar) para aislar qué etapa cambia el color.
const OPC = JSON.parse(op('opc', '{}'));
const DIAG = +op('diag', '0');
const SUFIJO = op('sufijo', '');
const guardar = (ruta, url) => writeFileSync(ruta, Buffer.from(url.split(',')[1], 'base64'));

const servidor = spawn('npx', ['vite', 'preview', '--outDir', DIST, '--port', PUERTO, '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
let nav, codigo = 0;
try {
  for (let i = 0; i < 120; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/render.html`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  nav = await chromium.launch({executablePath: '/opt/pw-browsers/chromium', args: sw});
  const ctx = await nav.newContext({viewport: {width: 1280, height: 800}});
  const ed = await ctx.newPage();
  await ed.routeWebSocket(/.*/, () => {});
  await ed.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await ed.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 180000});
  const base = await ed.evaluate(() => window.eeProyecto());
  await ed.close();
  const rp = await ctx.newPage();
  rp.on('pageerror', (e) => console.log('pageerror', String(e)));
  await rp.goto(`http://127.0.0.1:${PUERTO}/render.html`, {waitUntil: 'load'});
  await rp.waitForFunction(() => typeof window.eeFotos === 'function', null, {timeout: 180000});
  await rp.evaluate((d) => {
    window.eeMapaFotograma = (m) => { window.eeVistaMar = {zoom: +m.getZoom().toFixed(2), pitch: +m.getPitch().toFixed(1), rumbo: +m.getBearing().toFixed(1)}; };
    if (d) window.eeAguaDiag = {modo: d};
  }, DIAG);
  const proyecto = (estilo, [, centro, zoom, inclinacion, rumbo]) => ({...structuredClone(base), nombre: `mar-${estilo}`, estilo, preset: null,
    ancho: 1920, alto: 1080, duracion: 6, elementos: [],
    opciones: {...base.opciones, idioma: 'es', ciudades: false, ciudadHora: HORA, ...OPC},
    camara: [{id: 'k0', t: 0, centro, zoom, rumbo, inclinacion, curva: 'suave', vuelo: false}]});
  for (const caso of casos) {
    for (const estilo of ESTILOS) {
      // Dos pasadas: la segunda con las teselas (foto, costa, GEBCO) ya en caché.
      await rp.evaluate(([p]) => window.eeFotos(p, 960, [2]), [proyecto(estilo, caso)]);
      const [f] = await rp.evaluate(([p]) => window.eeFotos(p, 960, [2]), [proyecto(estilo, caso)]);
      if (!f?.url) { console.log(`sin fotograma ${caso[0]} ${estilo}`); codigo = 1; continue; }
      guardar(join(SALIDA, `${caso[0]}-${estilo}${SUFIJO}.png`), f.url);
      console.log(`${caso[0]} ${estilo}${SUFIJO}`, JSON.stringify(await rp.evaluate(() => ({...(window.eeVistaMar ?? {}), agua: window.eeAguaEstado ?? null}))));
    }
  }
} catch (e) {
  console.log(`error: ${e?.stack ?? e}`);
  codigo = 1;
} finally {
  await nav?.close();
  try { process.kill(-servidor.pid); } catch {}
}
process.exit(codigo);
