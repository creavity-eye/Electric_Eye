// Botón «Colocar arsenal de un país…» del editor (inspector vacío): con clic real, elige España y comprueba que entran
// sus piezas 3D (una por categoría que tiene, sin bombardero) en fila junto a Madrid, con la pintura del país, y que USA
// sí trae bombardero. Misma lógica que arsenal_de_pais (servidor/arsenales-nucleo.mjs).
// Uso: node scripts/prueba-arsenal-editor.mjs [puerto]   (necesita `npm run build` antes: sirve dist/ con vite preview)
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {arsenalDePais} from '../servidor/arsenales.mjs';

const PUERTO = Number(process.argv[2] ?? 5797);
const servidor = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], {stdio: 'ignore', detached: true});
const fin = (codigo) => { try { process.kill(-servidor.pid); } catch {} process.exit(codigo); };
const fallos = [];
try {
  for (let i = 0; i < 240; i++) {
    if (await fetch(`http://127.0.0.1:${PUERTO}/`).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
  const sw = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const nav = await chromium.launch(exe ? {executablePath: exe, args: sw} : {channel: 'chrome', args: sw});
  const pag = await nav.newPage({viewport: {width: 1440, height: 900}});
  await pag.routeWebSocket(/.*/, () => {});
  await pag.goto(`http://127.0.0.1:${PUERTO}/?puente=5699`);
  await pag.click('[data-vista=editor]');
  await pag.waitForFunction(() => typeof window.eeProyecto === 'function', null, {timeout: 120000});
  const colocar = async (iso) => {
    await pag.keyboard.press('Escape');
    await pag.click('#pest-inspector');
    await pag.waitForSelector('#b-arsenal', {state: 'attached', timeout: 10000});
    await pag.$eval('#b-arsenal', (b) => b.scrollIntoView({block: 'center'}));
    await pag.selectOption('#arsenal-pais', iso);
    await pag.click('#b-arsenal');
    await pag.waitForTimeout(400);
    return pag.evaluate((iso) => window.eeProyecto().elementos.filter((e) => e.tipo === 'pin' && e.forma === 'unidad' && e.pais === iso)
      .map((e) => ({icono: e.icono, en: e.en})), iso);
  };
  for (const iso of ['ESP', 'USA']) {
    const esperadas = arsenalDePais(iso).piezas.map((x) => x.clave);
    const r = await colocar(iso);
    if (JSON.stringify(r.map((x) => x.icono)) !== JSON.stringify(esperadas)) fallos.push(`${iso}: piezas ${r.map((x) => x.icono)} ≠ ${esperadas}`);
    const cap = arsenalDePais(iso).capital;
    if (!r.every((x) => Math.abs(x.en[1] - cap[1]) < 2 && Math.abs(x.en[0] - cap[0]) < 6)) fallos.push(`${iso}: piezas lejos de la capital`);
    if (new Set(r.map((x) => x.en[0])).size !== r.length) fallos.push(`${iso}: piezas amontonadas, no en fila`);
  }
  await nav.close();
} catch (e) { fallos.push(String(e?.stack ?? e)); }
console.log(fallos.length ? fallos.join('\n') : 'arsenal en el editor: España (sin bombardero) y EE. UU. (con bombardero) colocados en fila');
fin(fallos.length ? 1 : 0);
