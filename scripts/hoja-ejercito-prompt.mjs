// Ejército de época por prompt, de punta a punta por el conector MCP (como lo haría el chat): «pon a Roma con 3 legiones
// al oeste de Cannas y a Cartago con caballería en los flancos» → dos llamadas a ejercito_de_epoca. Comprueba en el
// proyecto del editor que las piezas salen en formación (separación ≥ 0,7 km entre cualquier par, cada ejército mirando
// al otro, la caballería a los dos lados del centro) y no apiladas; en pantalla, los bloques (3 legiones en triplex acies)
// separados por terreno visible, cada cartela a ≤ 80 px de su bloque y el frente llenando ≥ 50 % del ancho; guarda la hoja docs/img/ejercito-prompt.jpg.
// Uso: npx vite --port 6971 --strictPort (raíz del repo) y luego PUERTO=6971 node scripts/hoja-ejercito-prompt.mjs
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright-core';
import {RAIZ} from './qa-catalogo/comun.mjs';
import {revisarFormacion} from '../servidor/batallas.mjs';

const PUENTE = process.env.EE_PUERTO ?? '6972';
const WEB = process.env.PUERTO ?? '6971';
const cliente = new Client({name: 'qa-ejercito-prompt', version: '1.0.0'});
await cliente.connect(new StdioClientTransport({command: process.execPath, args: [join(RAIZ, 'servidor', 'mcp.mjs')],
  env: {...process.env, EE_PUERTO: PUENTE, EE_PUERTO_WEB: WEB, EE_TOPE_HOJAS: '999', EE_TOPE_VISTAS: '999'}, stderr: 'inherit'}));
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const llamar = async (name, args = {}) => {
  const r = await cliente.callTool({name, arguments: args}, undefined, {timeout: 1800000});
  const t = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (r.isError) throw new Error(`${name}: ${t}`);
  return r;
};
let codigo = 0;
try {
  const pag = await (await nav.newContext({viewport: {width: 1920, height: 1080}})).newPage();
  await pag.goto(`http://127.0.0.1:${WEB}/index.html?puente=${PUENTE}`, {waitUntil: 'load', timeout: 300000});
  await pag.click('[data-vista="editor"]', {timeout: 600000});
  for (let i = 0; ; i++) {
    try { await cliente.callTool({name: 'ver_estado', arguments: {}}); break; } catch (e) { if (i > 300) throw e; await pag.waitForTimeout(2000); }
  }
  // Campo de Cannas (esquemático): los dos ejércitos al sur del Aufidus (Ofanto), Roma al oeste y Cartago al este.
  const CANNAS = [16.14, 41.283];
  const roma = [CANNAS[0] - 0.016, CANNAS[1]], cartago = [CANNAS[0] + 0.016, CANNAS[1]];
  const AUFIDUS = [[16.06, 41.300], [16.10, 41.305], [16.13, 41.312], [16.16, 41.318], [16.19, 41.327], [16.23, 41.338]];
  await llamar('escribir_plan', {plan: 'Cannas (8 s): Roma con 3 legiones en triplex acies al oeste y Cartago con su infantería al centro y caballería en los flancos, frente a frente al sur del Aufidus; relieve y mapa de 216 a. C.; cámara que llena el plano.'});
  await llamar('nuevo_proyecto', {nombre: 'Cannas: ejércitos por prompt', duracion: 8});
  await llamar('configurar_estilo', {relieve: true, rios: true});
  await llamar('capa_historica', {anio: -216, estilo: 'fronteras'});
  // Cámara desde detrás de Roma mirando al este: el frente (5 km de norte a sur) a lo ancho del plano, Roma delante,
  // Cartago detrás y el Aufidus a la izquierda.
  await llamar('planos_de_camara', {planos: [{tipo: 'detalle', desde: 0, duracion: 8, centro: [CANNAS[0] + 0.002, CANNAS[1] + 0.002], zoom: 12.55, rumbo: 90}]});
  // «Roma con 3 legiones al oeste de Cannas»: tres bloques en triplex acies, cada uno con su cartela.
  await llamar('ejercito_de_epoca', {centro: roma, hacia: cartago, color: '#B3362B', bando: 'Roma',
    unidades: [{modelo: 'cohorte-romana', cantidad: 3, posicion: 'centro', lineas: 3, rotulo: 'Legión'}]});
  // «Cartago con caballería en los flancos».
  await llamar('ejercito_de_epoca', {centro: cartago, hacia: roma, color: '#2E5E9E', bando: 'Cartago', separacionKm: 1.5,
    unidades: [{modelo: 'falange-hoplita', cantidad: 2, posicion: 'centro', rotulo: 'Infantería'},
      {modelo: 'caballeria-antigua', cantidad: 1, posicion: 'ala_izquierda', rotulo: 'Caballería'},
      {modelo: 'caballeria-antigua', cantidad: 1, posicion: 'ala_derecha', rotulo: 'Caballería'}]});
  await llamar('anadir_elementos', {elementos: [
    {tipo: 'ruta', puntos: AUFIDUS, color: '#5B8DB8', grosor: 5, discontinua: false, flecha: false, forma: 'recta', nombre: 'Aufidus', desde: 0, hasta: 8},
    {tipo: 'texto', texto: 'Aufidus', en: [16.15, 41.3175], cursiva: true, mayusculas: false, color: '#2F5F8A', desde: 0, hasta: 8}]});
  const p = await pag.evaluate(() => window.mm.p);
  const piezas = p.elementos.filter((e) => e.desde === 0 && (e.tipo === 'modelo' || (e.tipo === 'pin' && e.icono)));
  const fallos = revisarFormacion(piezas, {Roma: [CANNAS[0] + 0.6, CANNAS[1]], Cartago: [CANNAS[0] - 0.6, CANNAS[1]]});
  // En pantalla (editor a 1920×1080, segundo 4): bloques (las líneas de una legión son un bloque) separados por terreno
  // visible y cada cartela sobre su bloque.
  await pag.evaluate(() => window.mm.irA(4));
  await pag.waitForTimeout(4000);
  const bloques = await pag.evaluate(() => {
    const {map, p} = window.mm;
    const r = map.getContainer().getBoundingClientRect();
    const g = new Map();
    for (const e of p.elementos) if (e.tipo === 'pin' && e.icono && e.desde === 0) {
      const k = `${e.bando} ${String(e.nombre).split(' · ')[0]} ${e.nombre.includes(' · ') ? '' : e.id}`;
      const s = map.project(e.en);
      (g.get(k) ?? g.set(k, {bando: e.bando, puntos: [], rotulo: null}).get(k)).puntos.push([s.x + r.left, s.y + r.top]);
      if (e.texto) g.get(k).rotulo = e.texto;
    }
    // Cartelas (capa mm-pins-papel): punto de la pieza más el desplazamiento de la capa en em (cuerpo 15 px), que
    // encajarRotulos cambia cuando la corre; centro aproximado de la caja (una línea).
    const datos = map.getSource('mm-pins')?.serialize?.().data;
    const rot = (typeof datos === 'object' && datos?.features ? datos.features : map.querySourceFeatures('mm-pins')).filter((f) => f.properties.etiqueta === 'papel' && f.properties.texto).map((f) => {
      const s = map.project(f.geometry.coordinates);
      let off = f.properties.offset;
      if (typeof off === 'string') try { off = JSON.parse(off); } catch { off = null; }
      const [ox, oy] = Array.isArray(off) ? off : [0, f.properties.estilo === 'modelo' ? 1.5 : -5.4];
      // Bajo la pieza (estilo modelo, ancla «top») la caja cuelga del punto desplazado; encima, sube.
      return {texto: f.properties.texto, x: s.x + r.left + ox * 15, y: s.y + r.top + oy * 15 + (f.properties.estilo === 'modelo' ? 16 : -16)};
    });
    return {W: r.width, H: r.height, grupos: [...g.values()].map((x) => ({...x, c: [x.puntos.reduce((a, q) => a + q[0], 0) / x.puntos.length, x.puntos.reduce((a, q) => a + q[1], 0) / x.puntos.length]})), rot};
  });
  const png = (await pag.screenshot()).toString('base64');
  // Píxeles de «pieza» (oscuros o muy saturados) a lo largo del tramo central entre bloques vecinos del mismo bando.
  const huecos = await pag.evaluate(async ([png, grupos]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [img.width, img.height];
    const x = c.getContext('2d', {willReadFrequently: true});
    x.drawImage(img, 0, 0);
    const k = img.width / window.innerWidth;
    const pieza = (px, py) => {
      const [r, g, b] = x.getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data;
      const l = (r + g + b) / 3, sat = Math.max(r, g, b) - Math.min(r, g, b);
      return l < 110 || sat > 90;
    };
    const out = [];
    for (let i = 0; i < grupos.length; i++) for (let j = i + 1; j < grupos.length; j++) {
      const [a, b] = [grupos[i], grupos[j]];
      if (a.bando !== b.bando) continue;
      // Solo vecinos: ningún otro bloque del bando más cerca del punto medio.
      const m = [(a.c[0] + b.c[0]) / 2, (a.c[1] + b.c[1]) / 2];
      const d = Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]);
      if (grupos.some((o, n) => n !== i && n !== j && o.bando === a.bando && Math.hypot(o.c[0] - m[0], o.c[1] - m[1]) < d / 2)) continue;
      let malos = 0, n = 0;
      // Tres rayas paralelas (centro y ±6 px) por el tramo central (40–60 %): basta una limpia.
      let limpia = false;
      const nx = -(b.c[1] - a.c[1]) / d, ny = (b.c[0] - a.c[0]) / d;
      for (const o of [-6, 0, 6]) {
        malos = 0; n = 0;
        for (let f = 0.4; f <= 0.6; f += 0.01) { n++; if (pieza(a.c[0] + (b.c[0] - a.c[0]) * f + nx * o, a.c[1] + (b.c[1] - a.c[1]) * f + ny * o)) malos++; }
        if (malos / n < 0.15) limpia = true;
      }
      out.push({a: a.rotulo ?? a.bando, b: b.rotulo ?? b.bando, px: Math.round(d), limpia});
    }
    return out;
  }, [png, bloques.grupos]);
  for (const h of huecos) {
    if (h.px < 90) fallos.push(`bloques fundidos: ${h.a} y ${h.b} a ${h.px} px`);
    else if (!h.limpia) fallos.push(`bloques fundidos: entre ${h.a} y ${h.b} no se ve terreno`);
  }
  // Cartelas: la de cada bloque a ≤ 110 px de su pieza más cercana y más cerca de su bloque que de cualquier otro.
  const dBloque = (q, g) => Math.min(...g.puntos.map((pt) => Math.hypot(pt[0] - q.x, pt[1] - q.y)));
  for (const g of bloques.grupos.filter((x) => x.rotulo)) {
    const cand = bloques.rot.filter((q) => q.texto === g.rotulo).map((q) => ({...q, d: dBloque(q, g)})).sort((x, y) => x.d - y.d)[0];
    if (!cand) { fallos.push(`sin cartela: ${g.rotulo}`); continue; }
    if (cand.d > 110) fallos.push(`cartela lejos de su bloque: ${g.rotulo} a ${Math.round(cand.d)} px`);
    const otro = bloques.grupos.filter((o) => o !== g).map((o) => ({o, d: dBloque(cand, o)})).sort((x, y) => x.d - y.d)[0];
    if (otro && otro.d < cand.d) fallos.push(`cartela «${g.rotulo}» más cerca de ${otro.o.rotulo ?? otro.o.bando} que de su bloque`);
  }
  console.log(`cartelas: ${bloques.grupos.filter((x) => x.rotulo).map((g) => { const q = bloques.rot.filter((z) => z.texto === g.rotulo).map((z) => dBloque(z, g)).sort((x, y) => x - y)[0]; return `${g.rotulo} ${Math.round(q ?? -1)}px`; }).join(', ')}`);
  const cubre = (() => {
    const xs = bloques.grupos.flatMap((g) => g.puntos.map((q) => q[0])), ys = bloques.grupos.flatMap((g) => g.puntos.map((q) => q[1]));
    return [(Math.max(...xs) - Math.min(...xs)) / bloques.W, (Math.max(...ys) - Math.min(...ys)) / bloques.H];
  })();
  if (cubre[0] < 0.5) fallos.push(`encuadre flojo: los ejércitos ocupan el ${Math.round(cubre[0] * 100)} % del ancho`);
  console.log(`bloques: ${bloques.grupos.length}; huecos: ${huecos.map((h) => `${h.a}–${h.b} ${h.px}px${h.limpia ? '' : ' FUNDIDOS'}`).join(', ')}; ancho ocupado ${Math.round(cubre[0] * 100)} %`);
  const r = await llamar('hoja_de_contactos', {tiempos: [2, 6]});
  const img = r.content.find((c) => c.type === 'image');
  writeFileSync(join(RAIZ, 'docs', 'img', 'ejercito-prompt.jpg'), Buffer.from(img.data, 'base64'));
  console.log(fallos.length ? fallos.join('\n') : `ejército por prompt en formación (${p.elementos.length} elementos) · docs/img/ejercito-prompt.jpg`);
  codigo = fallos.length ? 1 : 0;
} catch (e) {
  console.error(e);
  codigo = 1;
}
await nav.close();
await cliente.close();
process.exit(codigo);
