// Captura las tomas del banco de pruebas de piezas básicas (Chromium sin GPU, SwiftShader) a docs/img/.
// Uso: npx vite --port 5797 --strictPort (desde la raíz) y luego: node scripts/piezas-basicas/capturar.mjs [antes|despues|filtro]
// También se pueden pasar tomas sueltas: "consulta=salida.jpg" (p. ej. "?vista=misiles=.tmp/m.jpg").
import {writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:5797/scripts/piezas-basicas/index.html';
const p = (o) => '?' + new URLSearchParams(o).toString();
/** Primeros planos: los mismos encuadres antes y después de subir cada pieza al listón. */
const PRIMEROS = {
  locomotora: p({vista: 'pieza', f: 't', k: 'tren-mercancias', p: '0,41,3', d: 36, az: 128, el: 18,
    titulo: 'Locomotora diésel-eléctrica', sub: 'Tren de mercancías · src/modelos-civiles-transporte.ts'}),
  grua: p({vista: 'pieza', f: 't', k: 'grua-portico', p: '0,-5,40', d: 200, az: 38, el: 18, suelo: 'costa',
    titulo: 'Grúa pórtico de muelle (STS)', sub: 'Pórtico, pluma, carro y cabina · src/modelos-civiles-transporte.ts'}),
  'grua-carro': p({vista: 'pieza', f: 't', k: 'grua-portico', p: '1.5,26,33', d: 64, az: 118, el: 10, suelo: 'costa',
    titulo: 'Grúa STS: carro, cabina y spreader', sub: 'Detalle · src/modelos-civiles-transporte.ts'}),
  terminal: p({vista: 'pieza', f: 't', k: 'terminal-contenedores', p: '-60,-60,6', d: 170, az: 28, el: 32, suelo: 'costa',
    titulo: 'Terminal de contenedores', sub: 'Patio, grúa RTG, tractoras y cantil · src/modelos-civiles-transporte.ts'}),
  metanero: p({vista: 'pieza', f: 't', k: 'metanero-moss', p: '0,-122,26', d: 150, az: -48, el: 22, suelo: 'mar',
    titulo: 'Metanero GNL (Moss): acomodación', sub: 'Superestructura a popa · src/modelos-civiles-transporte.ts'}),
  crucero: p({vista: 'pieza', f: 't', k: 'crucero', p: '0,128,22', d: 165, az: 140, el: 18, suelo: 'mar',
    titulo: 'Crucero: proa', sub: 'Proa, puente y castillo · src/modelos-civiles-transporte.ts'}),
  'metanero-energia': p({vista: 'pieza', f: 'e', k: 'metanero', p: '0,-120,26', d: 150, az: -48, el: 22, suelo: 'mar',
    titulo: 'Metanero (GNL) de energía: acomodación', sub: 'src/modelos-civiles-energia.ts'}),
  silos: p({vista: 'pieza', f: 'c', k: 'silos', p: '30,2,15', d: 115, az: 35, el: 24,
    titulo: 'Silos: elevador, secadero y camión de grano', sub: 'src/modelos-civiles-ciudad.ts'}),
  ambulancia: p({vista: 'pieza', f: 'c', k: 'hospital', p: '39,-44,1.5', d: 24, az: 150, el: 8,
    titulo: 'Hospital: ambulancias', sub: 'src/modelos-civiles-ciudad.ts'}),
  plataforma: p({vista: 'pieza', f: 'e', k: 'plataforma-petrolera', p: '0,0,40', d: 190, az: 32, el: 24, suelo: 'mar',
    titulo: 'Plataforma petrolera', sub: 'Módulos de cubierta · src/modelos-civiles-energia.ts'}),
};
let TOMAS = [];
const modo = process.argv[2] ?? 'despues';
if (modo === 'antes' || modo === 'despues') {
  for (const [k, qq] of Object.entries(PRIMEROS)) TOMAS.push({q: qq, salida: `docs/img/piezas-basicas-${k}-${modo}.jpg`});
  TOMAS.push({q: `?vista=starship&antes=${modo === 'antes' ? 1 : 0}`, salida: `docs/img/piezas-basicas-starship-mapa-${modo}.jpg`});
  if (modo === 'despues') {
    TOMAS.push({q: '?vista=misiles', salida: 'docs/img/piezas-basicas-misiles.jpg'});
    TOMAS.push({q: '?vista=misiles&claves=f-35&paises=USA,ISR,JPN,KOR,GBR,AUS,NLD,CAN,CHE', salida: 'docs/img/piezas-basicas-f35-paises.jpg'});
  }
} else if (process.argv.slice(2).some((a) => a.includes('='))) {
  TOMAS = process.argv.slice(2).map((a) => {
    const i = a.lastIndexOf('=');
    return {q: a.slice(0, i), salida: a.slice(i + 1)};
  });
} else {
  const f = process.argv.slice(3);
  for (const [k, qq] of Object.entries(PRIMEROS)) if (k.includes(modo)) TOMAS.push({q: qq, salida: `.tmp/${k}.jpg`});
  if ('starship'.includes(modo)) TOMAS.push({q: '?vista=starship', salida: '.tmp/starship.jpg'});
  if ('misiles'.includes(modo)) TOMAS.push({q: '?vista=misiles' + (f[0] ? `&pais=${f[0]}` : ''), salida: '.tmp/misiles.jpg'});
}
const nav = await chromium.launch({executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
for (const t of TOMAS) {
  const pag = await nav.newPage({viewport: {width: 800, height: 600}});
  pag.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('consola:', m.text()));
  pag.on('pageerror', (e) => console.log('error:', e.message));
  // Un módulo que no carga (error de compilación) deja la página sin window.listo: se corta a los 15 s sin respuesta.
  pag.on('response', (r) => r.status() >= 500 && console.log('FALLO del servidor:', r.url()));
  const t0 = Date.now();
  await pag.goto(BASE + t.q, {waitUntil: 'commit', timeout: 120000});
  await pag.waitForFunction(() => window.listo === true || window.error, null, {timeout: 900000});
  const err = await pag.evaluate(() => window.error);
  if (err) {
    console.log('FALLO', t.salida, err);
    await pag.close();
    continue;
  }
  const datos = await pag.evaluate(() => document.getElementById('salida').toDataURL('image/jpeg', 0.88));
  writeFileSync(t.salida, Buffer.from(datos.split(',')[1], 'base64'));
  const tri = await pag.evaluate(() => window.triangulos);
  console.log(t.salida, `${((Date.now() - t0) / 1000).toFixed(1)} s`, tri ? JSON.stringify(tri) : '');
  await pag.close();
}
await nav.close();
