// Captura del banco de piezas (scripts/cadenas/piezas.html). Uso: npx vite --port <p> y node scripts/cadenas/piezas-captura.mjs <p> salida.jpg
import {chromium} from 'playwright-core';
import {existsSync} from 'node:fs';
const [puerto = '5873', salida = '.tmp/piezas.jpg', solo] = process.argv.slice(2);
const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium'].find((p) => existsSync(p));
const nav = await chromium.launch({executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const pag = await nav.newPage({viewport: {width: 1920, height: 1080}});
pag.on('pageerror', (e) => console.log('error:', e.message));
await pag.goto(`http://127.0.0.1:${puerto}/scripts/cadenas/piezas.html?${solo ? `solo=${solo}` : ''}&modo=${process.env.MODO ?? ''}`, {timeout: 600000});
await pag.waitForFunction(() => window.listo === true, null, {timeout: 600000});
await pag.screenshot({path: salida, type: 'jpeg', quality: 88});
console.log(salida);
await nav.close();
