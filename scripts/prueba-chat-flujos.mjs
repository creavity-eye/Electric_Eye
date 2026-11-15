// Flujos del chat de principio a fin (UX 3, rama ux-flujos), en español y en inglés, sin gastar API:
//  1) Primera apertura sin servidor: el chat lo avisa ANTES de escribir, con cómo arrancarlo y «Comprobar».
//  2) Sugerencias de un clic para los 3 flujos de referencia (Taiwán 9:16, Ormuz hiperreal 16:9, Necoclí → ISS).
//  3) Enviar con el servidor caído: error claro y botón «Reintentar» (sin callejón sin salida).
//  4) Servidor de vuelta: «Comprobar» dice «Conectado» y «Reintentar» manda el mismo pedido; los pasos, acciones y
//     errores del servidor salen en el idioma de la interfaz (texto_en de servidor/chat-textos.mjs).
//  5) Una página sin servidor de chat (HTML en vez del flujo) da el aviso de 404, no un error críptico.
// En cada idioma comprueba que no aparece el otro. Además, sin navegador: todo texto fijo del servidor del chat
// (pasos, acciones, agentes, avisos) tiene inglés.
// Uso: node scripts/prueba-chat-flujos.mjs [puerto] [--capturas <prefijo>]   (necesita `npm run build` antes)
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {FASES, NOMBRES, ROLES} from '../servidor/chat.mjs';
import {conIngles, EN_FIJO, textoEn} from '../servidor/chat-textos.mjs';

const args = process.argv.slice(2);
const PUERTO = Number(args.find((a) => /^\d+$/.test(a)) ?? 8831);
const iCap = args.indexOf('--capturas');
const CAPTURAS = iCap >= 0 ? args[iCap + 1] : null;
const fallos = [];
const mal = (m) => fallos.push(m);

// Español que no debe verse en inglés y al revés (palabras sueltas, con bordes de palabra).
const ES = /\b(Paso|Reintentar|Comprobar|servidor|Abre|Conectado|Revisando|Montando|Escribiendo|encargo|ventana)\b/;
const EN = /\b(Step|Try again|Check again|server|Open|Connected|Reviewing|Building|Writing|request|window)\b/;

// --- Sin navegador: inglés de todos los textos fijos del servidor del chat. ---
for (const t of [...FASES, ...Object.values(NOMBRES), ...Object.values(ROLES)]) {
  const en = textoEn(t);
  if (!en) mal(`sin inglés en servidor/chat-textos.mjs: «${t}»`);
  else if (/[áéíóúñ¿¡]/i.test(en.replace(/Necoclí/g, '')) || ES.test(en)) mal(`inglés con español: «${en}»`);
}
for (const [es, en] of Object.entries(EN_FIJO)) if (es === en) mal(`inglés idéntico al español: «${es}»`);
if (!textoEn('Renderizando la versión 2 de 3')?.startsWith('Rendering version 2 of 3')) mal('patrón «Renderizando la versión n de m» sin inglés');
if (conIngles({tipo: 'texto', texto: 'Hola'}).texto_en) mal('las respuestas de Claude no deben llevar texto_en');

// --- Con navegador: los flujos. ---
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const linea = (d) => `${JSON.stringify(conIngles(d))}\n`;
// Lo que contesta el servidor del chat simulado cuando está vivo (eventos reales de servidor/chat.mjs, con su inglés).
const respuestaOk = (en) => [
  {tipo: 'fase', n: 1, total: 5, texto: FASES[0]},
  {tipo: 'accion', texto: NOMBRES.guia_de_direccion, modifica: false},
  {tipo: 'texto', texto: en ? 'Plan: Starship from Necoclí to the ISS, 66 s.' : 'Plan: Starship desde Necoclí a la ISS, 66 s.'},
  {tipo: 'fase', n: 2, total: 5, texto: FASES[1]},
  {tipo: 'accion', texto: NOMBRES.nuevo_proyecto, modifica: true},
  {tipo: 'accion', texto: NOMBRES.anadir_elementos, modifica: true},
  {tipo: 'accion', texto: NOMBRES.anadir_elementos, modifica: true},
  {tipo: 'accion', texto: ROLES.verificador, modifica: false},
  {tipo: 'fase', n: 4, total: 5, texto: 'Renderizando la versión 1 de 3'},
  {tipo: 'error', texto: 'Encargo detenido. Lo hecho en el mapa se queda; si un render seguía, sigue en segundo plano.'},
  {tipo: 'fin'},
].map(linea).join('');

try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  if (CAPTURAS) mkdirSync(CAPTURAS.replace(/\/[^/]*$/, ''), {recursive: true});
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const otro = en ? ES : EN;
    let modo = 'caido'; // caido | ok | html
    const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
    await pag.addInitScript((i) => { try { localStorage.setItem('electric-eye:idioma', i); localStorage.setItem('ee-chat', '1'); } catch {} }, idioma);
    await pag.routeWebSocket(/.*/, () => {});
    await pag.route('**/api/render/estado*', (r) => (modo === 'caido' ? r.abort('connectionrefused')
      : r.fulfill({status: 200, contentType: 'application/json', body: '{"fase":"ninguno"}'})));
    await pag.route('**/api/chat', (r) => (modo === 'caido' ? r.abort('connectionrefused')
      : modo === 'html' ? r.fulfill({status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>'})
        : r.fulfill({status: 200, contentType: 'application/x-ndjson; charset=utf-8', body: respuestaOk(en)})));
    await pag.route('**/api/chat/nuevo', (r) => r.fulfill({status: 200, body: '{}'}));
    await pag.goto(`http://127.0.0.1:${PUERTO}/`, {waitUntil: 'load'});
    await pag.click('[data-vista=editor]');
    await pag.waitForSelector('#chat:not([hidden]) #chat-mensajes', {timeout: 120000});
    const mensajes = pag.locator('#chat-mensajes');
    const textoChat = () => pag.evaluate(() => [...document.querySelectorAll('#chat-mensajes .chat-msg:not(.yo)')].map((n) => n.textContent).join('\n'));
    const captura = async (nombre) => { if (CAPTURAS) await pag.locator('#chat').screenshot({path: `${CAPTURAS}-${idioma}-${nombre}.jpg`, quality: 88}); };
    const mezcla = async (paso) => {
      const t = await textoChat();
      const m = t.match(otro);
      if (m) mal(`[${idioma}] ${paso}: aparece «${m[0]}» del otro idioma en «${t.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\n/g, ' ')}»`);
    };

    // 1) Primera apertura sin servidor.
    const aviso = pag.locator('[data-aviso="sin-servidor"]');
    await aviso.waitFor({timeout: 15000}).catch(() => mal(`[${idioma}] primera apertura sin servidor: no hay aviso`));
    if (await aviso.count()) {
      const t = await aviso.textContent();
      if (!/Iniciar Electric Eye/.test(t)) mal(`[${idioma}] el aviso sin servidor no dice cómo arrancarlo: «${t}»`);
      if (!(await aviso.locator('button.chat-reintentar').count())) mal(`[${idioma}] el aviso sin servidor no tiene botón «Comprobar»`);
    }
    await mezcla('primera apertura');
    await captura('1-primera-apertura');

    // 2) Sugerencias de los tres flujos.
    const sugerencias = await pag.locator('.chat-sugerencias button').allTextContents();
    for (const [qué, re] of [['Taiwán 9:16', /Taiw.n.*9:16/], ['Ormuz hiperreal 16:9', /(Ormuz|Hormuz).*16:9/i], ['Necoclí → ISS', /Necocl.*ISS/]]) {
      if (!sugerencias.some((s) => re.test(s))) mal(`[${idioma}] falta la sugerencia «${qué}» (hay: ${sugerencias.join(' | ')})`);
    }
    if (sugerencias.some((s) => otro.test(s))) mal(`[${idioma}] sugerencia en el otro idioma: ${sugerencias.join(' | ')}`);
    await pag.locator('.chat-sugerencias button', {hasText: /Necocl/}).click();
    const pedido = await pag.locator('#chat-texto').inputValue();
    if (!(en ? /Cargo from Necocl.*ISS/ : /Carga de Necocl.*ISS/).test(pedido)) mal(`[${idioma}] la sugerencia Necoclí no rellena el pedido en su idioma: «${pedido.slice(0, 80)}»`);

    // 3) Enviar con el servidor caído.
    await pag.locator('#chat-texto').press('Enter');
    const error = mensajes.locator('.chat-msg.error:not([data-aviso])').last();
    await pag.waitForFunction(() => document.querySelectorAll('#chat-mensajes .chat-msg.error:not([data-aviso]) button.chat-reintentar').length >= 1, null, {timeout: 15000})
      .catch(() => mal(`[${idioma}] enviar sin servidor: no hay error con «Reintentar»`));
    const tErr = (await error.textContent()) ?? '';
    if (!(en ? /not responding.*Try again/s : /no responde.*Reintentar/s).test(tErr)) mal(`[${idioma}] error sin servidor poco claro: «${tErr}»`);
    if ((await pag.locator('#chat-enviar').textContent()) !== (en ? 'Send' : 'Enviar')) mal(`[${idioma}] el botón no vuelve a «${en ? 'Send' : 'Enviar'}»`);
    await mezcla('sin servidor');
    await captura('2-sin-servidor');

    // 4) Servidor de vuelta: «Comprobar» → «Conectado»; «Reintentar» manda el mismo pedido y se ven los pasos en su idioma.
    modo = 'ok';
    for (let i = 0; i < 3 && !(await pag.locator('[data-aviso="conectado"]').count()); i++) {
      await pag.locator('[data-aviso="sin-servidor"] button.chat-reintentar').click({timeout: 15000}).catch((e) => console.error('clic:', String(e).split('\n').slice(0, 8).join(' / ')));
      await pag.locator('[data-aviso="conectado"]').waitFor({timeout: 7000}).catch(() => {});
    }
    await pag.locator('[data-aviso="conectado"]').waitFor({timeout: 10000}).catch(async () => mal(`[${idioma}] «Comprobar» no dice «Conectado» con el servidor vivo: ${await pag.evaluate(() => [...document.querySelectorAll('[data-aviso]')].map((n) => n.outerHTML).join(' '))}`));
    await error.locator('button.chat-reintentar').click();
    await pag.waitForFunction(() => /(Encargo detenido|Request stopped)[\s\S]*⏱ (Time|Tiempo)/.test(document.querySelector('#chat-mensajes')?.textContent ?? ''), null, {timeout: 15000})
      .catch(() => mal(`[${idioma}] el reintento no termina`));
    const tOk = await textoChat();
    for (const esperado of en ? ['Reading the guide', 'Adding elements ×2', 'Fact-checker', 'Request stopped', 'Changes: 3']
      : ['Leyendo la guía', 'Añadiendo elementos ×2', 'Verificador', 'Encargo detenido', 'Modificaciones: 3']) {
      if (!tOk.includes(esperado)) mal(`[${idioma}] tras reintentar falta «${esperado}»`);
    }
    const yo = await mensajes.locator('.chat-msg.yo').allTextContents();
    if (yo.length !== 2 || yo[0] !== yo[1]) mal(`[${idioma}] «Reintentar» no manda el mismo pedido (${yo.length} mensajes del usuario)`);
    await mezcla('encargo');
    await captura('3-encargo');

    // 5) Página sin servidor de chat (devuelve HTML).
    modo = 'html';
    await pag.unroute('**/api/chat');
    await pag.route('**/api/chat', (r) => r.fulfill({status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>'}));
    await pag.locator('#chat-texto').fill(en ? 'Map of Taiwan' : 'Mapa de Taiwán');
    await pag.locator('#chat-texto').press('Enter');
    await pag.waitForFunction(() => /no chat server|no tiene el servidor del chat/.test(document.querySelector('#chat-mensajes')?.textContent ?? ''), null, {timeout: 10000}).catch(() => {});
    const t404 = (await mensajes.locator('.chat-msg.error').last().textContent()) ?? '';
    if (!(en ? /no chat server/ : /no tiene el servidor del chat/).test(t404)) mal(`[${idioma}] página sin servidor de chat: «${t404}»`);
    await mezcla('sin servidor de chat');
    await pag.close();
  }
  await nav.close();
} catch (e) {
  mal(`la prueba se rompió: ${e.stack ?? e}`);
}
if (fallos.length) { console.error(`✗ ${fallos.join('\n✗ ')}`); fin(1); }
console.log('✓ Chat: primera apertura sin servidor, sugerencias de los 3 flujos, error con «Reintentar», reintento y pasos en ES/EN sin mezcla');
fin(0);
