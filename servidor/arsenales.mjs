// Arsenal por país: índice servidor/datos/arsenales.json → piezas del catálogo 3D listas para anadir_elementos.
// La lógica es servidor/arsenales-nucleo.mjs (la misma que usa el botón del editor).
import {readFileSync} from 'node:fs';
import {PIEZAS, resolverPaisCatalogo} from './catalogo3d.mjs';
import {piezasArsenal} from './arsenales-nucleo.mjs';

export const ARSENALES = JSON.parse(readFileSync(new URL('./datos/arsenales.json', import.meta.url), 'utf8'));
const POR_CLAVE = new Map(PIEZAS.map((p) => [p.clave, p]));

export const paisesConArsenal = () => Object.entries(ARSENALES.paises).map(([iso, p]) => `${iso} (${p.nombre})`);

/** Devuelve {pais, nombre, fuente, capital, piezas:[{categoria, clave, real, nombre, aprox, falta, verificado, elemento}]} o null. */
export function arsenalDePais(pais, categorias) {
  if (!pais) return null;
  const iso = /^[A-Za-z]{3}$/.test(pais) && ARSENALES.paises[pais.toUpperCase()] ? pais.toUpperCase() : resolverPaisCatalogo(pais);
  return iso ? piezasArsenal(ARSENALES, iso, categorias, (c) => POR_CLAVE.get(c)) : null;
}
