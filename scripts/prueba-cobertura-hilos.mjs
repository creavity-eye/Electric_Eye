#!/usr/bin/env node
// Cobertura del suelo pintada en hilos (30-11; servidor/cobertura-teselas.mjs pintarCoberturaHilos, servidor/cobertura-hilo.mjs).
// Origen: la puerta de la fusión 29 daba FALLO en prueba-costa-carga (pieza t20 → t30: 21–22 s de espera de «listo», límite
// 20 s; también en main con la máquina tranquila). Medido por fotograma: las esperas largas caían justo donde la cámara de
// seguimiento cambia de nivel de zoom (t26,5 / 27,5 / 28,5 / 29,5: 68–85 teselas z16 nuevas de /cobertura/) y cada tesela son
// ~0,35 s de CPU pintados de una en una en el hilo del servidor (mediana de la petición 2,9 s por la cola).
// Comprueba, con las 36 teselas z16 de Necoclí que pide ese tramo (mismo ?g=1&s=290,11 que el render):
//  1. byte a byte iguales pintadas en el hilo del servidor (EE_COBERTURA_HILOS=1) y en hilos;
//  2. con ≥ 3 hilos, el lote sale ≥ 1,5× más rápido que en uno (y lo imprime);
//  3. si un hilo se cae a mitad de lote, todas las teselas salen igual (se pintan en el hilo del servidor);
//  4. un proceso que pinta con hilos y termina sin process.exit SALE solo (30-11: con los hilos anclados estando libres,
//     prueba-render-veloz decía «TODO BIEN» y se quedaba colgada hasta el límite de 60 min de la puerta).
// Uso: node scripts/prueba-cobertura-hilos.mjs
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { console.log(c ? 'ok   ' : 'FALLO', m); if (!c) fallos++; };

// Cada modo en su propio proceso (el número de hilos se lee al cargar el módulo).
const hijo = String.raw`
import {pintarCoberturaHilos, _romperUnHiloCobertura} from '../../servidor/cobertura-teselas.mjs';
import {createHash} from 'node:crypto';
const q = new URLSearchParams('g=1&s=290,11');
const rutas = [];
for (let x = 18784; x < 18790; x++) for (let y = 31225; y < 31231; y++) rutas.push('/f/16/' + x + '/' + y + '.png');
// Calentamiento: los datos de disco (WorldCover, costa, OSM) a la caché del proceso y de cada hilo, fuera de la medida.
await Promise.all(rutas.slice(0, 8).map((r) => pintarCoberturaHilos(r, q)));
const romper = process.env.ROMPER === '1';
const t0 = performance.now();
const ps = rutas.map((r) => pintarCoberturaHilos(r, q));
if (romper) setTimeout(() => _romperUnHiloCobertura(), 50);
const res = await Promise.all(ps);
const ms = performance.now() - t0;
console.log(JSON.stringify({ms, hashes: res.map((r) => r.b ? createHash('sha1').update(r.b).digest('hex') : null)}));
process.exit(0);
`;
mkdirSync(join(RAIZ, '.tmp/prueba-cobertura-hilos'), {recursive: true});
const HIJO = join(RAIZ, '.tmp/prueba-cobertura-hilos/hijo.mjs');
writeFileSync(HIJO, hijo);
const SALE = join(RAIZ, '.tmp/prueba-cobertura-hilos/sale.mjs');
writeFileSync(SALE, String.raw`
import {pintarCoberturaHilos} from '../../servidor/cobertura-teselas.mjs';
const r = await pintarCoberturaHilos('/f/16/18784/31225.png', new URLSearchParams('g=1&s=290,11'));
console.log(r.b ? 'pintada' : 'vacía');
`);
const correr = (hilos, extra = {}) => JSON.parse(execFileSync(process.execPath, [HIJO],
  {cwd: RAIZ, encoding: 'utf8', env: {...process.env, EE_COBERTURA_HILOS: String(hilos), ...extra}, maxBuffer: 1 << 24}).trim().split('\n').pop());

const uno = correr(1);
const n = 3;
const varios = correr(n);
const rotos = correr(n, {ROMPER: '1'});
const iguales = (a, b) => a.hashes.length === b.hashes.length && a.hashes.every((h, i) => h && h === b.hashes[i]);
ok(uno.hashes.every(Boolean), `las ${uno.hashes.length} teselas se pintan (hilo único)`);
ok(iguales(uno, varios), `byte a byte iguales en ${n} hilos y en el hilo del servidor`);
const x = uno.ms / varios.ms;
ok(x >= 1.5, `${n} hilos: ${(varios.ms / 1000).toFixed(1)} s frente a ${(uno.ms / 1000).toFixed(1)} s en uno (×${x.toFixed(2)} ≥ 1,5)`);
ok(iguales(uno, rotos), 'con un hilo caído a mitad de lote, todas salen y byte a byte iguales');
let sale = '', salio = false;
try {
  sale = execFileSync(process.execPath, [SALE], {cwd: RAIZ, encoding: 'utf8', timeout: 60000, env: {...process.env, EE_COBERTURA_HILOS: '3'}});
  salio = true;
} catch (e) { sale = String(e.stdout ?? ''); }
ok(salio && sale.includes('pintada'), `un proceso que pinta con hilos y no llama a process.exit sale solo (${salio ? 'salió' : 'colgado > 60 s'})`);
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTODO BIEN: la cobertura se pinta en hilos, igual y más rápido');
process.exit(fallos ? 1 : 0);
