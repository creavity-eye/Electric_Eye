// Batalla NUEVA por prompt, de punta a punta por el conector MCP (servidor/mcp.mjs), como lo haría el chat ante «crea la
// batalla de Stalingrado»: no está en public/batallas/batallas.json, así que el chat busca cifras y lugar y las pasa en
// `datos` a batalla_historica. Comprueba que el campo está en el lugar real (Volgogrado, Wikidata Q38789 P625), que las
// piezas están en formación (revisarFormacion: ≥ 0,7 km entre piezas y mirando al enemigo), y que sale en ES y en EN
// (16:9 y 9:16). Guarda fotogramas de vista_previa en docs/img/prueba-batalla-prompt-<idioma>-<formato>.jpg.
// Uso: npx vite --port 6471 --strictPort y luego PUERTO=6471 node scripts/prueba-batalla-prompt.mjs
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from './qa-catalogo/comun.mjs';
import {buscarBatalla, revisarFormacion, rumboHacia} from '../servidor/batallas.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6472';
const WEB = process.env.PUERTO ?? '6471';
// Volgogrado (Stalingrado): Wikidata Q38789, P625 = 48,715° N 44,5325° E (Mamáyev Kurgán).
const VOLGOGRADO = [44.5325, 48.715];
const T34 = 'T-34 (no hay en el catálogo) → T-54/T-55 soviético (aprox.)';
const PZ = 'Panzer III/IV (no hay en el catálogo) → Leopard 1A5 alemán (aprox.)';
const pieza = (modelo, x, y, lado, aprox) => ({modelo, en: [x, y], lado, rumbo: lado === 'A' ? 180 : 0, desde: lado === 'A' ? 9.1 : 9.3, tamano: 1.3, aprox});
const base = {
  id: 'stalingrado', anio: 1942, fronteras: 1938, campo: VOLGOGRADO,
  capital: {nombre: 'Moscú', en: [37.6173, 55.7558]},
  gancho: {centro: [40, 52], zoom: 3.9}, contexto: {centro: [41.1, 52.2], zoom: 4.9, rotulo: [41.6, 51.6]}, cierre: {centro: [43.5, 49.5], zoom: 5.6},
  A: {color: '#5E5E5E', bando: 'Alemania'}, B: {color: '#B3362B', bando: 'URSS'}, pin: {color: '#B3362B', bando: 'URSS'},
  piezas: [pieza('leopard-1a5', -0.016, 0.007, 'A', PZ), pieza('leopard-1a5', 0, 0.007, 'A', PZ), pieza('leopard-1a5', 0.016, 0.007, 'A', PZ),
    pieza('t-55', -0.016, -0.007, 'B', T34), pieza('t-55', 0, -0.007, 'B', T34), pieza('t-55', 0.016, -0.007, 'B', T34)],
  efectivos: {valor: 1143500, etiqueta: ''}, bajas: {valor: 1129619, etiqueta: ''},
};
const DATOS = {
  es: {...base, nombre: 'Stalingrado', subtitulo: '23 de agosto de 1942 – 2 de febrero de 1943',
    bandos: [{nombre: 'Alemania', color: '#5E5E5E', bando: 'Alemania'}, {nombre: 'URSS', color: '#B3362B', bando: 'URSS'}],
    efectivos: {valor: 1143500, etiqueta: 'soldados soviéticos en la contraofensiva (Urano)'},
    bajas: {valor: 1129619, etiqueta: 'bajas soviéticas (Krivosheev)'}, notaBajas: '91 000 prisioneros del 6.º Ejército',
    maniobra: {rutas: [{lado: 'B', nombre: 'Operación Urano', puntos: [[-0.026, -0.006], [-0.032, 0.004], [-0.02, 0.012]], desde: 14.1},
      {lado: 'B', nombre: 'Cerco al 6.º Ejército', puntos: [[0.026, -0.006], [0.032, 0.004], [0.02, 0.012]], desde: 14.3}], texto: 'Volga'},
    final: {texto: 'El 6.º Ejército se rinde', subtitulo: 'Giro de la guerra en el Este'},
    fuente: 'Krivosheev (1997) · Glantz y House (1995) · historical-basemaps · posiciones esquemáticas · carros aproximados'},
  en: {...base, nombre: 'Stalingrad', subtitulo: '23 August 1942 – 2 February 1943',
    bandos: [{nombre: 'Alemania', color: '#5E5E5E', bando: 'Germany'}, {nombre: 'URSS', color: '#B3362B', bando: 'USSR'}],
    A: {color: '#5E5E5E', bando: 'Germany'}, B: {color: '#B3362B', bando: 'USSR'}, pin: {color: '#B3362B', bando: 'USSR'},
    capital: {nombre: 'Moscow', en: [37.6173, 55.7558]},
    efectivos: {valor: 1143500, etiqueta: 'Soviet soldiers in the counteroffensive (Uranus)'},
    bajas: {valor: 1129619, etiqueta: 'Soviet casualties (Krivosheev)'}, notaBajas: '91,000 Sixth Army prisoners',
    maniobra: {rutas: [{lado: 'B', nombre: 'Operation Uranus', puntos: [[-0.026, -0.006], [-0.032, 0.004], [-0.02, 0.012]], desde: 14.1},
      {lado: 'B', nombre: 'Sixth Army encircled', puntos: [[0.026, -0.006], [0.032, 0.004], [0.02, 0.012]], desde: 14.3}], texto: 'Volga'},
    final: {texto: 'The Sixth Army surrenders', subtitulo: 'The turning point in the East'},
    fuente: 'Krivosheev (1997) · Glantz and House (1995) · historical-basemaps · schematic positions · approximate tanks'},
};

const fallos = [];
if (buscarBatalla('Stalingrado') || buscarBatalla('Stalingrad')) fallos.push('Stalingrado ya está en la lista: la prueba debe ser con datos nuevos');
const cliente = new Client({name: 'qa-batalla-prompt', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (r.isError) throw new Error(`${name}: ${t}`);
  let j = null;
  try { j = JSON.parse(t); } catch { /* texto */ }
  return {r, t, j};
};
try {
  const pag = await (await nav.newContext({viewport: {width: 1920, height: 1080}})).newPage();
  await pag.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try { await cliente.callTool({name: 'ver_estado', arguments: {}}); break; } catch (e) { if (i > 300) throw e; await pag.waitForTimeout(2000); }
  }
  for (const idioma of ['es', 'en']) for (const formato of ['16:9', '9:16']) {
    const clave = `${idioma} ${formato}`;
    const {j} = await llamar('batalla_historica', {datos: DATOS[idioma], formato, idioma});
    if (!j?.batalla) { fallos.push(`${clave}: no se montó (${JSON.stringify(j).slice(0, 300)})`); continue; }
    const p = await pag.evaluate(() => window.mm.p);
    if ((p.opciones?.idioma ?? 'es') !== idioma) fallos.push(`${clave}: idioma del proyecto ${p.opciones?.idioma}`);
    if ((formato === '9:16') !== (p.alto > p.ancho)) fallos.push(`${clave}: formato ${p.ancho}×${p.alto}`);
    const pin = p.elementos.find((e) => e.tipo === 'pin' && e.estilo !== 'ficha' && e.desde >= 5 && e.desde < 6);
    const dKm = pin ? Math.hypot((pin.en[0] - VOLGOGRADO[0]) * 111.32 * Math.cos(VOLGOGRADO[1] * Math.PI / 180), (pin.en[1] - VOLGOGRADO[1]) * 110.57) : Infinity;
    if (!(dKm < 2)) fallos.push(`${clave}: el pin no está en Volgogrado (${dKm.toFixed(1)} km)`);
    // Cada pieza 3D se guarda como ficha con icono (el modelo del catálogo).
    const mods = p.elementos.filter((e) => e.tipo === 'modelo' || (e.tipo === 'pin' && e.estilo === 'ficha' && e.icono));
    if (mods.length !== 6) fallos.push(`${clave}: ${mods.length} piezas (esperadas 6)`);
    const lejos = mods.filter((m) => Math.abs(m.en[0] - VOLGOGRADO[0]) > 0.1 || Math.abs(m.en[1] - VOLGOGRADO[1]) > 0.1);
    if (lejos.length) fallos.push(`${clave}: ${lejos.length} piezas lejos del campo`);
    const centro = (b) => { const s = mods.filter((m) => m.bando === b); return [s.reduce((a, m) => a + m.en[0], 0) / s.length, s.reduce((a, m) => a + m.en[1], 0) / s.length]; };
    const [bA, bB] = [DATOS[idioma].A.bando, DATOS[idioma].B.bando];
    // Separación (≥ 0,7 km) con revisarFormacion; orientación de cada pieza hacia la pieza enemiga más cercana (dos líneas
    // enfrentadas: las de los flancos miran de frente, no al centro del otro ejército).
    const forma = revisarFormacion(mods);
    const km = (a, c) => Math.hypot((a[0] - c[0]) * 111.32 * Math.cos(a[1] * Math.PI / 180), (a[1] - c[1]) * 110.57);
    for (const m of mods) {
      const rivales = mods.filter((x) => x.bando !== m.bando).sort((x, y) => km(m.en, x.en) - km(m.en, y.en));
      const dif = Math.abs((((m.rumbo ?? 0) - rumboHacia(m.en, rivales[0].en)) % 360 + 540) % 360 - 180);
      if (dif > 25) forma.push(`${m.bando}: ${m.icono} no mira al enemigo (desvío ${dif.toFixed(0)}°)`);
    }
    if (forma.length) fallos.push(`${clave}: formación: ${forma.join('; ')}`);
    // Para la hoja (scripts/hoja-historia-batallas.mjs, EXTRA): el editor tal cual y el proyecto (los fotogramas de render).
    mkdirSync(join(RAIZ, '.tmp', 'hoja-historia'), {recursive: true});
    const pre = join(RAIZ, '.tmp', 'hoja-historia', `stalingrado-${idioma}-${formato.replace(':', 'x')}`);
    writeFileSync(`${pre}.json`, JSON.stringify(p));
    // El cabezal a 11,5 s (el despliegue) con un clic real en la regla de la línea de tiempo.
    const regla = await pag.$('#regla').then((x) => x?.boundingBox());
    if (regla) await pag.mouse.click(regla.x + (regla.width * 11.5) / p.duracion, regla.y + regla.height / 2);
    await pag.waitForTimeout(4000);
    await pag.screenshot({path: `${pre}-editor.png`});
    const {r} = await llamar('vista_previa', {tiempos: [6.5, 11.5, 16.5, 21.5], maxAncho: 1280});
    const img = r.content.find((c) => c.type === 'image');
    if (img) writeFileSync(join(RAIZ, 'docs', 'img', `prueba-batalla-prompt-${idioma}-${formato.replace(':', 'x')}.jpg`), Buffer.from(img.data, 'base64'));
    else fallos.push(`${clave}: vista_previa sin imagen`);
    console.log(`  ${clave}: pin a ${dKm.toFixed(2)} km de Volgogrado · ${mods.length} piezas · formación ${forma.length ? 'MAL' : 'ok'} · rumbo B→A ${rumboHacia(centro(bB), centro(bA)).toFixed(0)}°`);
  }
} catch (e) {
  fallos.push(e.message);
}
await nav.close();
await cliente.close();
console.log(fallos.length ? `MAL:\n  ${fallos.join('\n  ')}` : 'TODO BIEN');
process.exit(fallos.length ? 1 : 0);
