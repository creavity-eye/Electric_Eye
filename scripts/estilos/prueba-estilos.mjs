// Prueba de los 5 estilos de imagen fija en el editor real (encargo noche-estilos, 20-10):
//  1. Selector «Estilo» a mano: cada botón carga su estilo, no deja capas del anterior (las capas tras cambiar son las
//     mismas que al abrir el proyecto ya con ese estilo), queda guardado en el proyecto y la vista previa sale igual que
//     el render (mismo proyecto por render.html → eeFoto). 16:9 y 9:16. Hojas: docs/img/estilo-<id>-{16x9,9x16}.jpg
//     (izquierda, vista previa del editor; derecha, render).
//  2. Contraste de rótulos y fronteras sobre cada estilo (WCAG, color del texto contra su halo y la frontera contra el
//     fondo medio del cuadro): falla por debajo de 4,5:1 (texto) o 1,6:1 (frontera).
//  3. «Estilo: <nombre>» en el chat con 3 plantillas (servidor/estilo-pedido.mjs): el proyecto de la plantilla sale con
//     el estilo pedido. Hoja: docs/img/estilo-chat-plantillas.jpg.
// Uso: BASE=http://127.0.0.1:5297 node scripts/estilos/prueba-estilos.mjs   (Vite de este repositorio en BASE)
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {aplicarEstiloPedido, estiloPedido} from '../../servidor/estilo-pedido.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = (process.env.BASE ?? 'http://127.0.0.1:5174').replace(/\/$/, '');
const ESTILOS = ['hipsometrico', 'tierra', 'noche-dramatica', 'coberturas', 'grabado'];
const NOMBRES = {hipsometrico: 'Hipsométrico clásico', tierra: 'Tierra real (Blue Marble)', 'noche-dramatica': 'Noche dramática',
  coberturas: 'Coberturas del suelo', grabado: 'Grabado (papel antiguo)'};
let fallos = 0;
const ok = (c, m) => {
  console.log(`  ${c ? 'ok  ' : 'FALLO'} ${m}`);
  if (!c) fallos++;
};

// 3a. Lector de «Estilo: …» (sin navegador).
console.log('«Estilo: <nombre>» en el chat');
const PLANTILLAS = JSON.parse(readFileSync(join(RAIZ, 'public', 'plantillas-chat.json'), 'utf8'));
const PRUEBAS_CHAT = [['ataque', 'Estilo: Hipsométrico clásico', 'hipsometrico'], ['ruta-comercial', 'Estilo: coberturas del suelo', 'coberturas'],
  ['perfil-pais', 'Estilo: papel antiguo', 'grabado']];
for (const [id, linea, esperado] of PRUEBAS_CHAT) {
  const t = PLANTILLAS.find((x) => x.id === id);
  const msg = `${t.ejemplo}\n${linea}`;
  ok(estiloPedido(msg) === esperado, `${id}: «${linea}» → ${estiloPedido(msg)}`);
}
ok(estiloPedido('Pieza sobre la noche en Kiev') === null, 'sin «Estilo:», nada');
ok(estiloPedido('Estilo: noche dramática') === 'noche-dramatica', '«noche dramática» no se queda en «noche»');
ok(estiloPedido('ESTILO = Blue Marble') === 'tierra', 'sinónimo «Blue Marble»');

const sw = process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const ejecutable = [process.env.CHROMIUM, '/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const nav = await chromium.launch({...(ejecutable ? {executablePath: ejecutable} : {}), args: ['--ignore-gpu-blocklist', ...sw]});
const errores = [];
const nueva = async (w, h) => {
  const pg = await nav.newPage({viewport: {width: w, height: h}});
  pg.setDefaultTimeout(240000);
  pg.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
  pg.on('dialog', (d) => d.accept());
  return pg;
};
const render = await nueva(1280, 800);
await render.goto(`${BASE}/render.html`);
await render.waitForFunction(() => typeof window.eeFoto === 'function');
const foto = (p, alto = 540) => render.evaluate(([p, a]) => window.eeFoto(p, (a * p.ancho) / p.alto, 0), [p, alto]);

const LUGAR = {centro: [-73.5, 6.5], zoom: 5.2};
const proyectoPrueba = (ancho, alto) => ({version: 1, nombre: 'Prueba de estilos', ancho, alto, fps: 30, duracion: 4, estilo: 'atlas',
  fuente: 'Prueba de estilo', opciones: {relieve: true, globo: false, etiquetasPaises: true, ciudades: true, mares: true, idioma: 'es',
    grano: 0, vineta: 0.45, desenfoque: 0.3, etalonaje: 0}, preset: null, marca: null,
  camara: [{id: 'k0', t: 0, centro: LUGAR.centro, zoom: alto > ancho ? LUGAR.zoom - 0.6 : LUGAR.zoom, rumbo: 0, inclinacion: 0, curva: 'lineal', vuelo: false}],
  elementos: [
    {id: 'p', desde: 0, hasta: null, tipo: 'pais', nombre: 'VEN', iso: 'VEN', color: '#C0392B', opacidad: 0.35, borde: true, pulso: false, fundido: 0},
    {id: 'f', desde: 0, hasta: null, tipo: 'pin', nombre: 'Cúcuta', en: [-72.5, 7.9], texto: 'Cúcuta', color: '#1F4B8E', fundido: 0},
  ]});

const editor = await nueva(1440, 900);
await editor.goto(`${BASE}/`);
await editor.waitForFunction(() => window.mm?.map?.loaded?.());
await editor.click('#pestanas [data-vista="editor"]'); // la galería de inicio tapa el editor
const esperarMapa = () => editor.evaluate(() => new Promise((ok) => {
  const m = window.mm.map;
  const listo = () => m.loaded() && m.areTilesLoaded() && !m.isMoving();
  if (listo()) setTimeout(ok, 800);
  else m.once('idle', () => setTimeout(ok, 800));
  setTimeout(ok, 90000);
}));
const capasDelMapa = () => editor.evaluate(() => window.mm.map.getStyle().layers.map((l) => `${l.id}:${l.source ?? ''}`).sort());

const lum = (hex) => {
  const m = String(hex).match(/[\d.]+/g);
  const rgb = String(hex).startsWith('#') ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : m.slice(0, 3).map(Number);
  const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

for (const [formato, ancho, alto] of [['16x9', 1920, 1080], ['9x16', 1080, 1920]]) {
  console.log(`Selector de estilo en el editor (${formato})`);
  await editor.evaluate(([p]) => window.mm.cargarProyecto(p), [proyectoPrueba(ancho, alto)]);
  await esperarMapa();
  let anterior = 'atlas';
  for (const id of ESTILOS) {
    await editor.locator('#estilos button.estilo', {hasText: NOMBRES[id]}).click();
    await esperarMapa();
    const tras = await capasDelMapa();
    const p = await editor.evaluate(() => structuredClone(window.mm.p));
    ok(p.estilo === id, `${anterior} → ${id}: el proyecto guarda «${p.estilo}»`);
    // Sin restos: mismas capas que abriendo el proyecto guardado ya con este estilo.
    const vista = await editor.locator('#marco').screenshot({type: 'jpeg', quality: 88});
    await editor.evaluate(([q]) => window.mm.cargarProyecto(q), [p]);
    await esperarMapa();
    const limpias = await capasDelMapa();
    const sobran = tras.filter((c) => !limpias.includes(c));
    ok(!sobran.length, `${id}: sin capas del estilo anterior${sobran.length ? ` (sobran ${sobran.slice(0, 4).join(', ')})` : ''}`);
    // Guardado: el JSON del proyecto (botón Guardar) lleva el estilo y abre igual.
    const guardado = JSON.parse(JSON.stringify(p));
    ok(guardado.estilo === id, `${id}: el JSON guardado lleva el estilo`);
    const rend = await foto(guardado, alto > ancho ? 900 : 540);
    // Hoja: vista previa | render.
    const hoja = await render.evaluate(async ([a, b, titulo]) => {
      const cargar = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
      const [ia, ib] = [await cargar(a), await cargar(b)];
      const H = 900;
      const wa = (ia.width * H) / ia.height, wb = (ib.width * H) / ib.height;
      const c = document.createElement('canvas');
      c.width = wa + wb + 30; c.height = H + 60;
      const g = c.getContext('2d');
      g.fillStyle = '#16181C'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#EEE'; g.font = '600 26px sans-serif'; g.fillText(titulo, 12, 40);
      g.drawImage(ia, 0, 60, wa, H); g.drawImage(ib, wa + 30, 60, wb, H);
      return c.toDataURL('image/jpeg', 0.85);
    }, [`data:image/jpeg;base64,${vista.toString('base64')}`, rend, `«${id}» ${formato} · vista previa del editor | render`]);
    writeFileSync(join(RAIZ, 'docs', 'img', `estilo-${id}-${formato}.jpg`), Buffer.from(hoja.split(',')[1], 'base64'));
    if (formato === '16x9') {
      const pal = await render.evaluate(async (id) => {
        const m = await import('/src/estilos.ts');
        return m.PALETAS[id];
      }, id);
      const cT = contraste(pal.etiquetaPais, pal.haloPais), cC = contraste(pal.ciudadTexto, pal.haloCiudad);
      ok(cT >= 4.5 && cC >= 4.5, `${id}: contraste de rótulos país ${cT.toFixed(1)}:1, ciudad ${cC.toFixed(1)}:1 (mín. 4,5)`);
      const cF = contraste(pal.frontera, pal.tierra);
      ok(cF >= 1.6, `${id}: frontera contra la tierra ${cF.toFixed(1)}:1 (mín. 1,6; color sin su transparencia)`);
    }
    anterior = id;
  }
}

// 3b. Las 3 plantillas con «Estilo: …»: el proyecto de la plantilla sale con el estilo pedido.
console.log('Plantillas con «Estilo: …»');
const fotos = [];
for (const [id, linea, esperado] of PRUEBAS_CHAT) {
  const p = JSON.parse(readFileSync(join(RAIZ, 'scripts', 'plantillas', 'proyectos', `${id}.16x9.json`), 'utf8'));
  const cambio = aplicarEstiloPedido(p, [{texto: 'pieza anterior'}, {texto: `${PLANTILLAS.find((x) => x.id === id).ejemplo}\n${linea}`}]);
  ok(cambio && p.estilo === esperado, `${id}: proyecto con «${p.estilo}»`);
  const t = Math.min(p.duracion - 0.5, p.duracion / 2);
  fotos.push([await render.evaluate(([p, t]) => window.eeFoto(p, 960, t), [p, t]), `${id} · ${linea}`]);
}
const hoja = await render.evaluate(async (fotos) => {
  const c = document.createElement('canvas');
  c.width = 3 * 960 + 40; c.height = 540 + 60;
  const g = c.getContext('2d');
  g.fillStyle = '#16181C'; g.fillRect(0, 0, c.width, c.height);
  for (const [i, [src, tit]] of fotos.entries()) {
    const im = new Image(); im.src = src; await im.decode();
    g.drawImage(im, i * 980, 60, 960, 540);
    g.fillStyle = '#EEE'; g.font = '600 24px sans-serif'; g.fillText(tit, i * 980 + 8, 40);
  }
  return c.toDataURL('image/jpeg', 0.85);
}, fotos);
writeFileSync(join(RAIZ, 'docs', 'img', 'estilo-chat-plantillas.jpg'), Buffer.from(hoja.split(',')[1], 'base64'));

ok(!errores.length, `sin excepciones en la página${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
await nav.close();
console.log(fallos ? `${fallos} FALLOS` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
