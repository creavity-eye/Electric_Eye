// Prueba rápida (sin navegador) de la carpeta de salidas en Windows simulado: D tiene prioridad.
//   node scripts/prueba-salidas.mjs
// Simula win32, el disco D (existe / no deja escribir / vuelve) y el config, inyectando funciones en crearSalidas.
import assert from 'node:assert/strict';
import {CARPETA_D, crearSalidas} from '../servidor/salidas.mjs';

const RAIZ = 'C:\\electric-eye';
const LOCAL = 'C:\\electric-eye\\salidas';
const TEMP = 'C:\\Temp\\Electric Eye salidas';
let fallos = 0;
const caso = (nombre, f) => {
  try {
    f();
    console.log(`  ok  ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`  MAL ${nombre}\n      ${e.message.split('\n').join('\n      ')}`);
  }
};
const montar = ({config = {}, entorno = {}, d = {existe: true, escribe: true}} = {}) => {
  let reloj = 1_000_000;
  const avisos = [];
  const sel = crearSalidas({raiz: RAIZ, local: LOCAL, temporal: TEMP, plataforma: 'win32', entorno,
    leerConfig: () => config, existeD: () => d.existe,
    probar: (dir) => (dir.toUpperCase().startsWith('D:') && !d.escribe ? 'EPERM' : null),
    ahora: () => reloj, log: (t) => avisos.push(t)});
  return {sel, d, avisos, pasar: (ms) => (reloj += ms)};
};

caso('sin config y con D → D', () => assert.equal(montar().sel.ruta(), CARPETA_D));
for (const local of ['./salidas', 'salidas', 'C:\\electric-eye\\salidas', 'c:/Electric-Eye/SALIDAS/', 'C:\\ELECTRIC-EYE\\salidas\\'])
  caso(`config local «${local}» y D existe → D`, () => assert.equal(montar({config: {salidas: local}}).sel.ruta(), CARPETA_D));
caso('EE_SALIDAS local y D existe → D', () => assert.equal(montar({entorno: {EE_SALIDAS: 'C:\\electric-eye\\salidas'}}).sel.ruta(), CARPETA_D));
caso('D no existe → C con aviso «D no disponible»', () => {
  const {sel} = montar({d: {existe: false, escribe: true}});
  assert.equal(sel.ruta(), LOCAL);
  const e = sel.estado();
  assert.equal(e.dNoDisponible, true);
  assert.equal(e.texto, `D no disponible: guardando en ${LOCAL}`);
});
caso('D no escribible → C con aviso; D vuelve → D', () => {
  const m = montar({d: {existe: true, escribe: false}});
  assert.equal(m.sel.ruta(), LOCAL);
  assert.ok(m.sel.aviso()?.texto.includes('EPERM'), 'falta el aviso');
  assert.ok(m.avisos.some((t) => t.startsWith('⚠')), 'falta el aviso en consola');
  m.d.escribe = true;
  m.pasar(20000); // pasa el plazo de reintento
  assert.equal(m.sel.ruta(), CARPETA_D);
  assert.equal(m.sel.aviso(), null);
  assert.equal(m.sel.estado().texto, `Guardando en: ${CARPETA_D}`);
});
caso('fallo al guardar en D → siguiente guardado en C; luego vuelve a D', () => {
  const m = montar();
  assert.equal(m.sel.ruta(), CARPETA_D);
  m.sel.marcarFallo(CARPETA_D, {code: 'EIO'});
  assert.equal(m.sel.ruta(), LOCAL);
  m.pasar(20000);
  assert.equal(m.sel.ruta(), CARPETA_D);
});
caso('config con otra ruta explícita → esa ruta', () => assert.equal(montar({config: {salidas: 'E:\\Vídeos\\Mapas'}}).sel.ruta(), 'E:\\Vídeos\\Mapas'));
caso('config con otra carpeta de D → esa carpeta', () => assert.equal(montar({config: {salidas: 'D:\\Otra'}}).sel.ruta(), 'D:\\Otra'));
caso('config con la antigua de D → la nueva de D', () => assert.equal(montar({config: {salidas: 'D:\\ElectricEye\\salidas'}}).sel.ruta(), CARPETA_D));
caso('EE_SIMULAR_D=no sin existeD inyectado → C', () => {
  const sel = crearSalidas({raiz: RAIZ, local: LOCAL, temporal: TEMP, plataforma: 'win32', entorno: {EE_SIMULAR_D: 'no'},
    probar: () => null, log: () => undefined});
  assert.equal(sel.ruta(), LOCAL);
});

console.log(fallos ? `\n${fallos} caso(s) mal.` : '\nCarpeta de salidas: todo bien.');
process.exit(fallos ? 1 : 0);
