// Prueba de punta a punta de las cinco plantillas nuevas del chat (public/plantillas-chat.json): ruta comercial /
// cuello de botella, antes / después, ranking de países, crisis humanitaria / desplazamiento y recursos y energía.
// Cada una se monta DOS veces con el conector MCP, como la haría Claude siguiendo la receta: en 16:9 (planos de ~5 s,
// textos junto a su sitio) y en 9:16 (planos de cine de ~3 s con su sujeto en y = 760, textos dentro de la caja segura
// y fuera de la columna de botones). Cada versión tiene que acabar en revisar_proyecto «Sin fallos», sin avisos de las
// herramientas y con nota de dirección >= 9. Hojas: docs/img/plantilla-<id>-{16x9,9x16}.jpg; proyectos:
// scripts/plantillas/proyectos/<id>.<16x9|9x16>.json (los revisa scripts/noche/verificar.mjs).
// Datos: solo cifras con fuente (en el subtítulo o el texto) o medidas con medir sobre el mapa.
// Uso: npx vite --port 5961 --strictPort (raíz del repo) y luego:
//   PUERTO=5961 EE_PUERTO=5967 node scripts/plantillas/prueba-plantillas-a.mjs [ruta-comercial antes-despues ranking crisis-humanitaria energia] [--solo=16:9|9:16]
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';

const RAIZ = resolve(import.meta.dirname, '../..');
const PUENTE = process.env.EE_PUERTO ?? '5967';
const WEB = process.env.PUERTO ?? '5961';
const args = process.argv.slice(2);
const solo = args.find((a) => a.startsWith('--solo='))?.slice(7);
const pedidos = args.filter((a) => !a.startsWith('--'));
const PROYECTOS = join(RAIZ, 'scripts', 'plantillas', 'proyectos');
mkdirSync(PROYECTOS, {recursive: true});
mkdirSync(join(RAIZ, '.tmp'), {recursive: true});

const cliente = new Client({name: 'prueba-plantillas-a', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '99', EE_TOPE_VISTAS: '99'}, stderr: 'inherit'}));
const navegador = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const texto = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
const errores = [];
const resumen = [];
let fallos = 0;
let pagina = null;

/** Llama a una herramienta; falla si da error o si devuelve «avisos». */
const llamar = async (name, a = {}) => {
  const r = await cliente.callTool({name, arguments: a}, undefined, {timeout: 900000});
  const t = texto(r);
  assert.ok(!r.isError, `${name}: ${t}`);
  let j = null;
  try {
    j = JSON.parse(t);
  } catch {
    // texto suelto
  }
  if (j?.avisos?.length) throw new Error(`${name} devolvió avisos: ${j.avisos.join(' | ')}`);
  // Sin las ciudades del atlas: en estas plantillas solo salen los lugares que nombra la narración (pins y textos);
  // las capitales de fondo amontonaban rótulos en los planos de continente (APRENDIZAJES, regla 1).
  if (name === 'nuevo_proyecto') await llamar('configurar_estilo', {opciones: {ciudades: false}});
  return {r, t, j};
};
const etiqueta = (f) => (f === '9:16' ? '9x16' : '16x9');

/** Hoja de contactos (un fotograma por plano) a docs/img y el proyecto a scripts/plantillas/proyectos. */
const hoja = async (id, f, tiempos) => {
  // Sin tarjeta gráfica y con otras pruebas en marcha el mapa puede tardar más de 60 s en cargar: un reintento.
  const {r} = await llamar('hoja_de_contactos', {tiempos}).catch(() => llamar('hoja_de_contactos', {tiempos}));
  const img = r.content.find((c) => c.type === 'image');
  const destino = join(RAIZ, 'docs', 'img', `plantilla-${id}-${etiqueta(f)}.jpg`);
  writeFileSync(destino, Buffer.from(img.data, 'base64'));
  console.log(`    → docs/img/plantilla-${id}-${etiqueta(f)}.jpg`);
};
const guardar = async (id, f) => {
  const p = await pagina.evaluate(() => window.mm.p);
  writeFileSync(join(PROYECTOS, `${id}.${etiqueta(f)}.json`), JSON.stringify(p, null, 1));
};
const revisar = async () => {
  const {j} = await llamar('revisar_proyecto');
  assert.equal(j.resultado, 'Sin fallos.', `revisar_proyecto: ${JSON.stringify(j.fallos)}`);
  assert.ok(j.direccion.total >= 9, `nota de dirección ${j.direccion.total} < 9: ${JSON.stringify(j.direccion.lo_que_mas_baja)}`);
  return j.direccion;
};
/** Abre (o reabre) el editor y espera a que el conector lo vea: Vite recarga la página si cambian archivos del repo. */
const abrirEditor = async (recargar = false) => {
  if (recargar) await pagina.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pagina.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    const r = await cliente.callTool({name: 'ver_estado', arguments: {}}).catch((e) => ({isError: true, e}));
    if (!r.isError) return;
    if (i > 90) throw new Error('el editor no responde');
    await pagina.waitForTimeout(2000);
  }
};
const caso = async (id, f, fn) => {
  const antes = errores.length;
  try {
    await abrirEditor(true);
    const tiempos = await fn(f === '9:16');
    const d = await revisar();
    await guardar(id, f);
    await hoja(id, f, tiempos);
    const consola = errores.slice(antes);
    assert.equal(consola.length, 0, `errores de consola: ${consola.join(' | ')}`);
    console.log(`  ok   ${id} ${f} · dirección ${d.total}`);
    resumen.push({plantilla: id, formato: f, estado: 'ok', direccion: d.total});
  } catch (e) {
    fallos++;
    // Para depurar: el proyecto tal como quedó.
    try {
      writeFileSync(join(RAIZ, '.tmp', `plantilla-${id}.${etiqueta(f)}.json`), JSON.stringify(await pagina.evaluate(() => window.mm.p), null, 1));
    } catch {
      // sin página
    }
    console.log(`  MAL  ${id} ${f}: ${e.message}`);
    resumen.push({plantilla: id, formato: f, estado: 'mal', motivo: e.message});
  }
};

// ── 1. Ruta comercial / cuello de botella: Bab el-Mandeb y el desvío por el cabo de Buena Esperanza ─────────────────────
// Cifras: ancho mínimo 29 km (EIA, en la capa «estrechos»); las dos distancias, medidas con medir sobre el trazado.
const ADEN = [45.2, 12.5];
const BAB = [43.35, 12.65];
const GIBRALTAR = [-5.8, 35.95];
const POR_SUEZ = [ADEN, [43.7, 12.5], [43.45, 12.7], [43.1, 13.0], [42.65, 13.5], [42.5, 14.2], [42.0, 15.0], [41.2, 15.5], [38.4, 20.6], [35.2, 26.2], [33.6, 27.7], [32.56, 29.9], [32.32, 31.3],
  [28, 32.6], [20, 34.2], [11.6, 37.3], [5, 37.4], [-1.5, 36.4], GIBRALTAR];
const POR_EL_CABO = [ADEN, [51.8, 12.2], [52.4, 2], [44.3, -9.5], [41.2, -20], [35.6, -27.6], [27, -35.2], [18.4, -35.4],
  [11.5, -26], [6, -6], [-3, 2.5], [-18.5, 10], [-19.6, 21], [-14.5, 29.5], [-9.6, 35.4], GIBRALTAR];
const miles = (n) => n.toLocaleString('es-ES').replace(/\./g, ' ');
const redondo = (km, paso = 100) => miles(Math.round(km / paso) * paso);
const TRAFICO_BAB = [[38.4, 20.6], [41.2, 15.5], [42.0, 15.0], [42.5, 14.2], [42.65, 13.5], [43.1, 13.0], [43.45, 12.7], [43.7, 12.5], [45.6, 12.3]];
const ruta = async (vertical) => {
  const {j: suez} = await llamar('medir', {puntos: POR_SUEZ});
  const {j: cabo} = await llamar('medir', {puntos: POR_EL_CABO});
  await llamar('escribir_plan', {plan: `Bab el-Mandeb, el cuello de botella del mar Rojo (${vertical ? '9:16, 25 s' : '16:9, 20 s'}).\n` +
    '1. Plano general: las rutas marítimas que pasan por el estrecho.\n2. Detalle del estrecho: 29 km de ancho (EIA).\n' +
    '3. Plano general: el desvío alternativo por el cabo de Buena Esperanza, con las dos distancias medidas.\n4. Cierre: el coste del desvío.'});
  await llamar('nuevo_proyecto', {nombre: 'El cuello de botella', duracion: vertical ? 25 : 20, formato: vertical ? '9:16' : '16:9',
    fuente: 'Ancho del estrecho: EIA; distancias medidas sobre el mapa'});
  // El título va antes que la cámara: el gancho del reel (§7.7) se comprueba al montar los planos.
  await llamar('anadir_elementos', {elementos: [{tipo: 'titulo', texto: 'El cuello de botella', subtitulo: 'Bab el-Mandeb',
    desde: 0.2, hasta: vertical ? 3.5 : 5}]});
  const AFRICA = [[-19.6, 36], [52.4, -35.4]];
  const planos = vertical ? [
    {tipo: 'plano_general', desde: 0, duracion: 3.5, sujeto: [[32.3, 31.3], ADEN]},
    {tipo: 'cenital', desde: 3.5, duracion: 3, sujeto: TRAFICO_BAB},
    {tipo: 'detalle', desde: 6.5, duracion: 3.5, sujeto: [[42.9, 13.3], [43.8, 12.0]]},
    // África es alta: encuadrada por el sujeto quedaría diminuta en la franja del mapa (580 px). El cenital enseña las
    // dos rutas enteras (centro de su caja, zoom fijo) sin textos; cada distancia estrena después su propio plano.
    {tipo: 'cenital', desde: 10, duracion: 3.5, centro: [16.4, 1], zoom: 1.6},
    // Cada distancia, en un plano que enseña su ruta: el texto en el centro y el zoom abierto a la ruta que nombra.
    {tipo: 'plano_medio', desde: 13.5, duracion: 3.5, centro: [28, 32.6], zoom: 2.9},
    {tipo: 'plano_medio', desde: 17, duracion: 4, centro: [11.5, -26], zoom: 2.4},
    {tipo: 'plano_general', desde: 21, duracion: 4, centro: [16.4, 4], zoom: 1.6, rumbo: 12},
  ] : [
    {tipo: 'plano_general', desde: 0, duracion: 5, sujeto: [[28, 32.6], [51.8, 12.2]]},
    {tipo: 'detalle', desde: 5, duracion: 5, sujeto: [[41.2, 15.5], [45.6, 11.4]]},
    {tipo: 'plano_general', desde: 10, duracion: 5, sujeto: AFRICA},
    {tipo: 'plano_general', desde: 15, duracion: 5, sujeto: AFRICA, rumbo: 30},
  ];
  await llamar('planos_de_camara', {planos});
  await llamar('anadir_capa', {capa: 'rutas-maritimas', zona: 'mar rojo', estilo: {animacion: 'particulas'}, desde: 0.3, hasta: 10});
  // p5: distancia por Suez; p6: por el Cabo; p7: cierre (en 16:9, las dos distancias van en el plano de las rutas).
  const [p2, p3, p4, p5, p6, p7] = vertical ? [3.5, 6.5, 10, 13.5, 17, 21] : [5, 5, 10, 10, 10, 15];
  const fin = vertical ? 25 : 20;
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'trafico', puntos: TRAFICO_BAB, anchoKm: 10, modelo: 'portacontenedores', desde: p2, hasta: p4, nombre: 'Tráfico por el estrecho'},
    {tipo: 'texto', en: BAB, texto: '29 km de ancho', tamano: 18, desde: p3, hasta: vertical ? p4 : p4 - 0.4, lectura: 'cartela',
      nombre: 'Ancho de Bab el-Mandeb'},
    {tipo: 'ruta', puntos: POR_SUEZ, color: '#2E6F8E', bando: 'Por Suez', trazo: 2.5, discontinua: false, grosor: 5, desde: p4,
      hasta: fin, nombre: 'Por Suez'},
    {tipo: 'ruta', puntos: POR_EL_CABO, color: '#C0392B', bando: 'Desvío por el Cabo', trazo: 3, grosor: 5, desde: p4 + 0.3,
      hasta: fin, nombre: 'Desvío por el Cabo'},
    {tipo: 'leyenda', desde: p4},
    {tipo: 'texto', en: vertical ? [28, 32.6] : [20, 34.2], texto: `Por Suez: ${redondo(suez.km)} km`, tamano: 18, desde: vertical ? p5 : p4 + 0.4,
      hasta: vertical ? p6 : 14.8,
      lectura: 'cartela', nombre: 'Distancia por Suez'},
    {tipo: 'texto', en: vertical ? [11.5, -26] : [-3, 2.5], texto: `Por el Cabo: ${redondo(cabo.km)} km`, tamano: 18,
      desde: vertical ? p6 : p4 + 1, hasta: vertical ? p7 : p7 - 0.1, lectura: 'cartela', nombre: 'Distancia por el Cabo'},
    {tipo: 'titulo', texto: `+${redondo(cabo.km - suez.km)} km de desvío`, subtitulo: 'Adén–Gibraltar, medido', desde: p7 + 0.1,
      hasta: fin, lectura: 'cta'},
  ]});
  await llamar('recortar_vidas', {narracion: [
    {desde: 0, hasta: p3, texto: 'Las rutas marítimas del mar Rojo pasan por Bab el-Mandeb.'},
    {desde: p3, hasta: p4, texto: 'El tráfico por el estrecho: 29 km de ancho.'},
    {desde: p4, hasta: fin, texto: 'Por Suez o el desvío por el Cabo: la distancia por Suez frente a la distancia por el Cabo.'},
  ]});
  return vertical ? [1.8, 5, 8.3, 11.8, 15.2, 19, 23] : [2.5, 7.5, 12.5, 17.5];
};

// ── 2. Antes / después: Polonia de 1938 a 1945 (fronteras de historical-basemaps, fundido de una época a otra) ────────────
// Cifra de cambio: Lwów (Polonia en 1938, URSS en 1945) → Wrocław (Breslau, Alemania en 1938, Polonia en 1945), medida.
const LWOW = [24.03, 49.84];
const WROCLAW = [17.03, 51.11];
const antes = async (vertical) => {
  const {j: km} = await llamar('medir', {puntos: [LWOW, WROCLAW]});
  const fin = vertical ? 21.5 : 20;
  await llamar('escribir_plan', {plan: `Polonia, antes y después (${vertical ? '9:16' : '16:9'}, ${fin} s).\n` +
    '1. Europa con las fronteras de 1938: Polonia y Alemania.\n2. Lwów, polaca en 1938.\n3. Fundido a 1945: Polonia se ' +
    'desplaza al oeste.\n4. Wrocław, polaca desde 1945, y la distancia medida entre las dos ciudades.'});
  await llamar('nuevo_proyecto', {nombre: 'Antes y después', duracion: fin, formato: vertical ? '9:16' : '16:9',
    fuente: 'Distancia medida sobre el mapa'});
  await llamar('anadir_elementos', {elementos: [{tipo: 'titulo', texto: 'Polonia se mueve', subtitulo: 'De 1938 a 1945',
    desde: 0.2, hasta: vertical ? 3.5 : 5}]});
  const POLONIAS = [[14.1, 54.8], [26.6, 49.0]];
  const [p2, p3, p4, p5, p6] = vertical ? [3.5, 7, 10.5, 14, 17.5] : [5, 10, 10, 15, 15];
  const planos = vertical ? [
    {tipo: 'plano_general', desde: 0, duracion: 3.5, sujeto: POLONIAS},
    {tipo: 'detalle', desde: p2, duracion: 3.5, sujeto: [[22.8, 50.6], [25.3, 49.1]]},
    {tipo: 'cenital', desde: p3, duracion: 3.5, sujeto: POLONIAS},
    {tipo: 'detalle', desde: p4, duracion: 3.5, sujeto: [[15.8, 51.8], [18.3, 50.4]]},
    {tipo: 'zoom_out', desde: p5, duracion: 3.5, sujeto: [WROCLAW, LWOW]},
    {tipo: 'plano_general', desde: p6, duracion: 4, sujeto: POLONIAS, rumbo: -20},
  ] : [
    {tipo: 'plano_general', desde: 0, duracion: 5, sujeto: POLONIAS},
    {tipo: 'detalle', desde: 5, duracion: 5, sujeto: [[21.5, 51.3], [26.5, 48.5]]},
    {tipo: 'plano_general', desde: 10, duracion: 5, sujeto: POLONIAS, rumbo: 25},
    {tipo: 'plano_medio', desde: 15, duracion: 5, sujeto: [WROCLAW, LWOW], rumbo: -10},
  ];
  await llamar('planos_de_camara', {planos});
  const corte = vertical ? p3 : 10;
  await llamar('epoca', {anio: 1938, desde: 0, hasta: corte + 1.5, paises: [
    {nombre: 'Polonia', color: 'aliado', bando: 'Polonia'}, {nombre: 'Alemania', color: 'adversario', bando: 'Alemania'}]});
  await llamar('epoca', {anio: 1945, desde: corte, fundido: 1.5, paises: [{nombre: 'Polonia', color: 'aliado', bando: 'Polonia'}]});
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'pin', en: LWOW, texto: 'LWÓW, POLACA EN 1938', desde: p2, hasta: vertical ? p3 : p2 + 4, nombre: 'Lwów'},
    {tipo: 'pin', en: WROCLAW, texto: 'WROCŁAW, POLACA DESDE 1945', desde: vertical ? p4 : p3 + 0.8, hasta: vertical ? p5 : p3 + 4.8,
      nombre: 'Wrocław'},
    // La flecha contrasta con el verde de Polonia (en aliado no se veía sobre su propio país).
    {tipo: 'ruta', puntos: [LWOW, WROCLAW], color: '#C0392B', bando: 'Al oeste', discontinua: false, trazo: 2.5, grosor: 9, desde: p5, hasta: fin,
      nombre: 'Al oeste'},
    {tipo: 'texto', en: [20.5, 50.25], texto: `${km.texto} al oeste`, tamano: 18, desde: p5 + 0.3, hasta: vertical ? p6 : fin - 0.5,
      lectura: 'cartela', nombre: 'Distancia Lwów–Wrocław'},
    ...(vertical ? [{tipo: 'titulo', texto: 'La frontera viajó al oeste', subtitulo: 'Lwów → Wrocław', desde: p6 + 0.1, hasta: fin,
      lectura: 'cta'}] : []),
  ]});
  await llamar('recortar_vidas', {narracion: [
    {desde: 0, hasta: p2, texto: 'Europa en 1938: Polonia y Alemania.'},
    {desde: p2, hasta: corte, texto: 'Lwów, en el este de Polonia.'},
    {desde: corte, hasta: p5, texto: 'En 1945 Polonia se desplaza al oeste: Wrocław pasa a Polonia.'},
    {desde: p5, hasta: fin, texto: 'De Lwów a Wrocław: Polonia, al oeste.'},
  ]});
  return vertical ? [1.8, 5.2, 8.8, 12.2, 15.8, 19.3] : [2.5, 7.5, 12.5, 17.5];
};

// ── 3. Ranking de países: gasto militar de 2024 (SIPRI Military Expenditure Database, abril de 2025) ─────────────────────
// Miles de millones de dólares corrientes: EE. UU. 997, China 314 (estimación de SIPRI), Rusia 149 (estimación),
// Alemania 88,5, India 86,1. Total mundial 2 718: EE. UU. ≈ 37 %.
const RANKING = [
  {pais: 'India', capital: [77.21, 28.61], valor: 86.1},
  {pais: 'Alemania', capital: [13.4, 52.52], valor: 88.5},
  {pais: 'Rusia', capital: [37.62, 55.75], valor: 149},
  {pais: 'China', capital: [116.4, 39.9], valor: 314},
  {pais: 'Estados Unidos', capital: [-77.04, 38.9], valor: 997},
];
const ranking = async (vertical) => {
  const paso = 4;
  const t0 = vertical ? 3.5 : 4.5;
  const cierre = t0 + paso * RANKING.length;
  const fin = cierre + (vertical ? 4 : 5);
  await llamar('escribir_plan', {plan: `Gasto militar 2024, del quinto al primero (${vertical ? '9:16' : '16:9'}, ${fin} s).\n` +
    '1. El mundo y la pregunta.\n2–6. Una columna por país, de menos a más: India, Alemania, Rusia, China, EE. UU.\n' +
    '7. Cierre con el ganador y su parte del gasto mundial (SIPRI).'});
  await llamar('nuevo_proyecto', {nombre: 'El ranking', duracion: fin, formato: vertical ? '9:16' : '16:9',
    fuente: 'SIPRI Military Expenditure Database, 2025 (datos de 2024)'});
  await llamar('anadir_elementos', {elementos: [{tipo: 'titulo', texto: '¿Quién gasta más en armas?', subtitulo: 'Gasto militar 2024',
    desde: 0.2, hasta: t0}]});
  const planos = [
    {tipo: 'plano_general', desde: 0, duracion: t0, sujeto: [[13.4, 52.5], [77.2, 28.6]]},
    ...RANKING.map((r, i) => ({tipo: i % 2 ? 'plano_medio' : 'detalle', desde: t0 + i * paso, duracion: paso,
      // La columna mayor necesita más cielo: su plano se abre el doble para que la etiqueta no se corte arriba.
      sujeto: ((k) => [[r.capital[0] - 6 * k, r.capital[1] - 4 * k], [r.capital[0] + 6 * k, r.capital[1] + 4 * k]])(r.valor > 500 ? 2 : 1),
      rumbo: i % 2 ? 20 : -20})),
    // En 16:9 el zoom out de cine va demasiado rápido para un cierre de 5 s (> 0,12 niveles/s): plano general.
    {tipo: vertical ? 'zoom_out' : 'plano_general', desde: cierre, duracion: fin - cierre, sujeto: [[-77, 38.9], [-30, 45]]},
  ];
  await llamar('planos_de_camara', {planos});
  const els = [];
  RANKING.forEach((r, i) => {
    const d = t0 + i * paso;
    // El ganador sigue resaltado en el cierre (lo nombra); los demás, solo en su plano.
    els.push({tipo: 'pais', pais: r.pais, color: i === RANKING.length - 1 ? 'aliado' : '#B07A3B', bando: r.pais, desde: d,
      hasta: i === RANKING.length - 1 ? fin : d + paso});
    els.push({tipo: 'columna', en: r.capital, valor: r.valor, unidad: 'mil M$', texto: `${5 - i}.º ${r.pais === 'Estados Unidos' ? 'EE.UU.' : r.pais}`,
      // Altura proporcional al valor con tope de cuadro (la de EE. UU. con 0,9 km por mil M$ sacaba su etiqueta del cuadro).
      alturaKm: Math.round(60 + r.valor * 0.3), radioKm: 90, color: i === RANKING.length - 1 ? 'aliado' : '#B07A3B', bando: r.pais,
      desde: d, hasta: d + paso, nombre: `Columna ${r.pais}`});
  });
  els.push({tipo: 'leyenda', desde: t0});
  els.push({tipo: 'titulo', texto: 'EE.UU.: ≈ 37 % del total', subtitulo: 'SIPRI, 2024', desde: cierre + 0.1, hasta: fin,
    lectura: 'cta'});
  await llamar('anadir_elementos', {elementos: els});
  await llamar('recortar_vidas', {narracion: [
    {desde: 0, hasta: t0, texto: 'Gasto militar de 2024: del quinto al primero.'},
    ...RANKING.map((r, i) => ({desde: t0 + i * paso, hasta: t0 + (i + 1) * paso, texto: `${5 - i}.º ${r.pais}: ${r.valor} mil millones.`})),
    {desde: cierre, hasta: fin, texto: 'Estados Unidos, el primero: 37 % del gasto mundial.'},
  ]});
  // Cinco fotogramas (con siete, swiftshader se quedaba sin memoria con las columnas 3D).
  return [t0 / 2, t0 + paso / 2, t0 + 3 * paso + paso / 2, t0 + 4 * paso + paso / 2, (cierre + fin) / 2];
};

// ── 4. Crisis humanitaria / desplazamiento: venezolanos fuera de Venezuela (R4V, plataforma de ACNUR y la OIM) ───────
// Tabla de r4v.info/en/refugeeandmigrants leída el 23-10-2026, redondeada con «≈» (cada cifra viene de su gobierno y tiene
// su fecha): Colombia 2 844 498 (abr. 2026), Perú 1 632 322 (abr. 2026), Brasil 781 397 (mar. 2026), Chile 669 408 (INE,
// Censo 2024), Ecuador 440 450 (jun. 2025). La tabla suma 8,7 M en el mundo (6 978 009 en América Latina y el Caribe,
// agosto de 2026): «más de 8 millones».
const CARACAS = [-66.9, 10.5];
const DESTINOS = [
  {pais: 'Colombia', en: [-74.07, 4.71], m: 2.8, via: [[-72.5, 7.9]]},
  {pais: 'Perú', en: [-77.04, -12.05], m: 1.6, via: [[-72.5, 7.9], [-76.5, 2.5], [-79.0, -3.5]]},
  // Por la costa y la Gran Sabana (la flecha no tacha el nombre de Venezuela).
  {pais: 'Brasil', en: [-60.67, 2.82], m: 0.8, via: [[-62.0, 10.6], [-60.6, 8.4], [-61.0, 5.5]]},
  {pais: 'Chile', en: [-70.65, -33.45], m: 0.7, via: [[-72.5, 7.9], [-76.5, 2.5], [-77.5, -10], [-70.5, -18]]},
  {pais: 'Ecuador', en: [-78.47, -0.18], m: 0.4, via: [[-72.5, 7.9], [-76.0, 2.0]]},
];
const coma = (m) => String(m).replace('.', ',');
// 9:16: la misma pieza montada en 16:9 y pasada con cambiar_formato, que reencuadra cada plano con su foco (las flechas
// largas y las cifras en la franja del mapa del reel, y = 760) y parte los planos largos; la receta lo indica así.
const crisis = async (vertical) => {
  const t = await crisisHorizontal();
  if (!vertical) return t;
  await llamar('cambiar_formato', {formato: '9:16'});
  return t;
};
const crisisHorizontal = async () => {
  const vertical = false;
  // Cada flecha entra con su destino y su cifra y vive solo en ese tramo, salvo las dos mayores (Colombia y Perú), que
  // siguen hasta el cierre: nunca más de 5 piezas a la vez (nota de dirección, «foco»). 16:9: tres tramos de 4,5 s;
  // 9:16: cuatro de 3,5 s, encuadrados en la llegada (destino y último punto de paso) en y = 760.
  const tramos = vertical ? [
    {destinos: ['Colombia'], tipo: 'detalle'}, {destinos: ['Ecuador', 'Perú'], tipo: 'plano_medio'},
    {destinos: ['Brasil'], tipo: 'detalle'}, {destinos: ['Chile'], tipo: 'plano_medio'},
  ] : [
    {destinos: ['Colombia'], tipo: 'detalle', sujeto: [[-75, 11.5], [-66, 3.5]]},
    {destinos: ['Brasil'], tipo: 'plano_medio', sujeto: [[-67.5, 11], [-59, 2]]},
    {destinos: ['Ecuador', 'Perú'], tipo: 'cenital', sujeto: [[-80.5, 0.5], [-74, -13]]},
    {destinos: ['Chile'], tipo: 'plano_medio', sujeto: [[-74, -28], [-67, -38]]},
  ];
  const paso = vertical ? 3.5 : 4.5;
  const t0 = vertical ? 3.5 : 5;
  const cierre = t0 + paso * tramos.length;
  const fin = cierre + (vertical ? 4 : 5);
  await llamar('escribir_plan', {plan: `El éxodo venezolano (${vertical ? '9:16' : '16:9'}, ${fin} s).\n` +
    '1. Venezuela, el origen.\n2. Cúcuta y Colombia, el primer destino; Brasil.\n3. Ecuador y Perú por los Andes.\n4. Chile.\n' +
    '5. Cierre con el total (R4V).'});
  await llamar('nuevo_proyecto', {nombre: 'El éxodo', duracion: fin, formato: vertical ? '9:16' : '16:9',
    fuente: 'R4V (ACNUR y OIM), 2024; cifras redondeadas'});
  // cruza: en 9:16 cambiar_formato parte el primer plano y el título sigue a propósito en el segundo trozo.
  await llamar('anadir_elementos', {elementos: [{tipo: 'titulo', texto: 'El éxodo venezolano', subtitulo: 'Adónde fueron',
    desde: 0.2, hasta: t0, cruza: true}]});
  const SUR = [[-80, 11.5], [-60, -33.5]];
  const destino = (nombre) => DESTINOS.find((z) => z.pais === nombre);
  const planos = [
    {tipo: 'plano_general', desde: 0, duracion: t0, sujeto: vertical ? SUR : [[-73.5, 12.2], [-60, 0.7]]},
    ...tramos.map((x, i) => ({tipo: x.tipo, desde: t0 + i * paso, duracion: paso,
      sujeto: vertical ? x.destinos.flatMap((d) => [destino(d).en, destino(d).via.at(-1)]) : x.sujeto,
      ...(x.tipo === 'cenital' ? {} : {rumbo: i % 2 ? 18 : -18})})),
    // En 16:9 el zoom out de cine va demasiado rápido para un cierre de 5 s: plano general.
    {tipo: vertical ? 'zoom_out' : 'plano_general', desde: cierre, duracion: fin - cierre, sujeto: SUR},
  ];
  await llamar('planos_de_camara', {planos});
  const els = [{tipo: 'pais', pais: 'Venezuela', color: 'adversario', bando: 'Origen: Venezuela', desde: 0.3, hasta: t0 + paso}];
  tramos.forEach((x, i) => {
    const d = t0 + i * paso;
    x.destinos.forEach((nombre, k) => {
      const q = destino(nombre);
      els.push({tipo: 'ruta', puntos: [CARACAS, ...q.via, q.en], color: 'aliado', bando: 'Personas desplazadas', forma: 'recta',
        discontinua: false, grosor: Math.round(3 + q.m * 5), trazo: 2, desde: d + k * 0.3,
        hasta: q.m >= 1 ? fin : d + paso, nombre: `Hacia ${nombre}`});
      els.push({tipo: 'texto', en: q.en, texto: `${nombre}: ≈ ${coma(q.m)} M`, tamano: 18, desde: d + k * 0.4, hasta: d + paso,
        lectura: 'cartela', nombre: `Cifra ${nombre}`});
    });
  });
  els.push({tipo: 'zona', en: [-72.5, 7.9], radioKm: 45, color: 'adversario', discontinua: true, desde: t0, hasta: t0 + paso,
    nombre: 'Paso de Cúcuta'});
  els.push({tipo: 'leyenda', desde: t0});
  els.push({tipo: 'titulo', texto: 'Más de 8 millones', subtitulo: 'fuera de Venezuela (R4V)', desde: cierre + 0.1, hasta: fin,
    lectura: 'cta'});
  await llamar('anadir_elementos', {elementos: els});
  await llamar('recortar_vidas', {narracion: [
    {desde: 0, hasta: t0, texto: 'Venezuela, el origen del éxodo.'},
    ...tramos.map((x, i) => ({desde: t0 + i * paso, hasta: t0 + (i + 1) * paso,
      texto: `${i ? '' : 'Desde Venezuela, por el paso de Cúcuta. '}Hacia ${x.destinos.join(' y hacia ')}: personas desplazadas.`})),
    {desde: cierre, hasta: fin, texto: 'Sobre todo hacia Colombia y hacia Perú: personas desplazadas, más de 8 millones.'},
  ]});
  return [t0 / 2, ...tramos.map((_, i) => t0 + i * paso + paso / 2), (cierre + fin) / 2];
};

// ── 5. Recursos y energía: el gas ruso hacia Europa (gasoductos reales de Global Energy Monitor) ───────────────────────────
// Dependencia: el gas ruso por gasoducto pasó de más del 40 % de las importaciones de gas de la UE en 2021 a ≈ 8 % en 2023
// (Consejo de la UE, «Where does the EU's gas come from?»). Largos de los gasoductos: medidos por GEM sobre su trazado.
const energia = async (vertical) => {
  const {j: ns} = await llamar('buscar_infraestructura', {tipo: 'gasoductos', buscar: 'Nord Stream'});
  const {j: ts} = await llamar('buscar_infraestructura', {tipo: 'gasoductos', buscar: 'TurkStream'});
  const largo = (j) => {
    const lista = j.resultados ?? j.hallado ?? j.lista ?? j;
    const r = (Array.isArray(lista) ? lista : []).find((x) => x.km);
    assert.ok(r, `sin largo en buscar_infraestructura: ${JSON.stringify(j).slice(0, 300)}`);
    return r.km;
  };
  const [kmNs, kmTs] = [largo(ns), largo(ts)];
  // 9:16: planos de 4 s (el máximo del reel): un rótulo de cinco palabras necesita 3 s legibles y el motor lo funde
  // 0,4 s antes del corte.
  const paso = vertical ? 4 : 5;
  const fin = vertical ? 24 : 20;
  await llamar('escribir_plan', {plan: `El gas ruso hacia Europa (${vertical ? '9:16' : '16:9'}, ${fin} s).\n` +
    '1. Rusia, el productor, y los gasoductos que llevan su gas a Europa.\n2. Nord Stream 2 bajo el Báltico hasta Alemania.\n' +
    '3. TurkStream bajo el mar Negro hasta Turquía.\n4. La dependencia de la UE: del 40 % al 8 % (Consejo de la UE).'});
  await llamar('nuevo_proyecto', {nombre: 'El gas ruso', duracion: fin, formato: vertical ? '9:16' : '16:9',
    fuente: 'Gasoductos: Global Energy Monitor; cuota: Consejo de la UE'});
  await llamar('anadir_elementos', {elementos: [{tipo: 'titulo', texto: 'El gas ruso', subtitulo: 'Los tubos hacia Europa',
    desde: 0.2, hasta: paso}]});
  const NS = [[12.5, 54.5], [28.5, 60.2]];
  const TS = [[28.0, 41.5], [38.0, 45.0]];
  const EUROPA = [[5, 61], [40, 41]];
  const planos = vertical ? [
    {tipo: 'plano_general', desde: 0, duracion: paso, sujeto: EUROPA},
    // Cada plano centra lo que estrena (el largo del ducto, el pin de llegada) en y = 760.
    {tipo: 'plano_medio', desde: paso, duracion: paso, sujeto: [[16, 54.2], [23, 58.2]], rumbo: -15},
    {tipo: 'plano_medio', desde: 2 * paso, duracion: paso, sujeto: [[11.6, 53.1], [15.7, 55.2]]},
    {tipo: 'detalle', desde: 3 * paso, duracion: paso, sujeto: [[28.1, 41.63], [31.5, 43.3]], rumbo: 15},
    {tipo: 'plano_general', desde: 4 * paso, duracion: paso, sujeto: EUROPA, rumbo: 10},
    {tipo: 'zoom_out', desde: 5 * paso, duracion: fin - 5 * paso, sujeto: [[13.4, 52.5], [37.6, 55.8]]},
  ] : [
    {tipo: 'plano_general', desde: 0, duracion: 5, sujeto: EUROPA},
    {tipo: 'detalle', desde: 5, duracion: 5, sujeto: NS, rumbo: -15},
    {tipo: 'detalle', desde: 10, duracion: 5, sujeto: TS, rumbo: 20},
    {tipo: 'plano_general', desde: 15, duracion: 5, sujeto: EUROPA, rumbo: -10},
  ];
  await llamar('planos_de_camara', {planos});
  const [tNs, tDe, tTs, tDep] = vertical ? [paso, 2 * paso, 3 * paso, 4 * paso] : [5, 5, 10, 15];
  await llamar('anadir_capa', {capa: 'gasoductos', filtro: {caja: [-10, 35, 45, 65]}, desde: 0.3, hasta: fin, color: '#D2691E',
    estilo: {fluir: true, grosor: 8}}); // el ancho es grosor × (0,22 + 0,78·v²): con 8, ≥ 3 px también en los ductos menores
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'pais', pais: 'Rusia', color: 'adversario', bando: 'Productor: Rusia', desde: 0.3, hasta: tDe},
    {tipo: 'pais', pais: 'Alemania', color: 'aliado', bando: 'Consumidores', desde: tDe, hasta: tTs},
    {tipo: 'pais', pais: 'Turquía', color: 'aliado', bando: 'Consumidores', desde: tTs, hasta: tDep},
    {tipo: 'leyenda', desde: 0.6},
    {tipo: 'texto', en: [19.5, 56.2], texto: `Nord Stream 2: ≈ ${redondo(kmNs, 10)} km`, tamano: 18, desde: tNs,
      hasta: tNs + Math.min(paso, 4.5), lectura: 'cartela', nombre: 'Nord Stream 2'},
    {tipo: 'pin', en: [13.65, 54.14], texto: 'LUBMIN, ALEMANIA', desde: vertical ? tDe : tDe + 1, hasta: vertical ? tTs : tDe + 4.8,
      nombre: 'Lubmin'},
    {tipo: 'pin', en: [28.1, 41.63], texto: 'KIYIKÖY, TURQUÍA', desde: tTs, hasta: tTs + Math.min(paso, 4), nombre: 'Kıyıköy'},
    {tipo: 'texto', en: [31.5, 43.3], texto: `TurkStream: ≈ ${redondo(kmTs, 10)} km`, tamano: 18, desde: tTs + 0.2,
      hasta: tTs + Math.min(paso, 4.5), lectura: 'cartela', nombre: 'TurkStream'},
    {tipo: 'grafico', titulo: 'Gas ruso en la UE', unidad: '%', sufijo: ' %', barras: [{etiqueta: '2021', valor: 40},
      {etiqueta: '2023', valor: 8}], conclusion: 'Del 40 % al 8 % en dos años', fuente: 'Consejo de la UE', posicion: vertical ? 'centro' : 'derecha', desde: tDep + 0.2,
      hasta: vertical ? 5 * paso : fin, nombre: 'Dependencia'},
    ...(vertical ? [{tipo: 'titulo', texto: 'Del 40 % al 8 %', desde: 5 * paso + 0.1, hasta: fin,
      lectura: 'cta'}] : []),
  ]});
  await llamar('recortar_vidas', {narracion: [
    {desde: 0, hasta: tNs, texto: 'Rusia, el productor, y los gasoductos hacia Europa.'},
    {desde: tNs, hasta: tTs, texto: 'Nord Stream 2 cruza el Báltico hasta Lubmin, en Alemania, uno de los consumidores.'},
    {desde: tTs, hasta: tDep, texto: 'TurkStream cruza el mar Negro hasta Kıyıköy, en Turquía, otro de los consumidores.'},
    {desde: tDep, hasta: fin, texto: 'La dependencia de la UE del gas ruso por gasoducto: del 40 % al 8 %.'},
  ]});
  return vertical ? [2, 6, 10, 14, 18, 22] : [2.5, 7.5, 12.5, 17.5];
};

// Las claves son los id de public/plantillas-chat.json (nombres de las hojas y de los proyectos).
const casos = {'ruta-comercial': ruta, 'antes-despues': antes, ranking, 'crisis-humanitaria': crisis, energia};
try {
  const contexto = await navegador.newContext({viewport: {width: 1920, height: 1080}});
  pagina = await contexto.newPage();
  pagina.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
  pagina.on('console', (m) => {
    if (m.type() !== 'error') return;
    const u = m.location()?.url ?? '';
    if (/\/api\/(render|chat)\/|marca-propia|trabajos|retratos|wikimedia|openfreemap|Failed to load resource/.test(m.text() + u)) return;
    errores.push(m.text().slice(0, 300));
  });
  for (const [id, fn] of Object.entries(casos)) {
    if (pedidos.length && !pedidos.includes(id)) continue;
    for (const f of ['16:9', '9:16']) if (!solo || solo === f) await caso(id, f, fn);
  }
} finally {
  await navegador.close();
  await cliente.close();
}
writeFileSync(join(RAIZ, '.tmp', 'plantillas-a.json'), JSON.stringify(resumen, null, 1));
console.log(fallos ? `${fallos} versiones con fallos` : 'todas las versiones, sin fallos ni avisos');
process.exit(fallos ? 1 : 0);
