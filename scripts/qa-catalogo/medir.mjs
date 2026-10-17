// Fase 1 de la prueba del catálogo 3D: mide todas las piezas dentro del editor (scripts/qa-catalogo/sonda.ts) y escribe
// .tmp/qa-catalogo/medidas.json. No pinta nada: construcción, NaN, caja, pintura por país y rotores.
// Uso: node scripts/qa-catalogo/medir.mjs [clave…]
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {abrirEditor, RAIZ} from './comun.mjs';

const {pag, cerrar, errores} = await abrirEditor();
const salida = join(RAIZ, '.tmp', 'qa-catalogo');
mkdirSync(salida, {recursive: true});
try {
  const pedidas = process.argv.slice(2);
  const claves = pedidas.length ? pedidas : await pag.evaluate(() => window.qaClaves());
  const medidas = [];
  for (const k of claves) {
    const antes = errores.length;
    const m = await pag.evaluate((k) => window.qaMedir(k), k);
    m.consola = errores.slice(antes);
    medidas.push(m);
  }
  writeFileSync(join(salida, 'medidas.json'), JSON.stringify(medidas, null, 1));
  console.log(`${medidas.length} piezas medidas → .tmp/qa-catalogo/medidas.json; errores de consola: ${errores.length}`);
  for (const e of errores) console.log('  ', e);
} finally {
  await cerrar();
}
