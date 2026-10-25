// Arsenal por país (fase 1): índice servidor/datos/arsenales.json → piezas del catálogo 3D listas para anadir_elementos.
import {readFileSync} from 'node:fs';
import {PIEZAS, resolverPaisCatalogo} from './catalogo3d.mjs';

export const ARSENALES = JSON.parse(readFileSync(new URL('./datos/arsenales.json', import.meta.url), 'utf8'));
const POR_CLAVE = new Map(PIEZAS.map((p) => [p.clave, p]));

export const paisesConArsenal = () => Object.entries(ARSENALES.paises).map(([iso, p]) => `${iso} (${p.nombre})`);

/** Devuelve {pais, nombre, fuente, piezas:[{categoria, clave, real, nombre, aprox, falta, verificado, elemento}]} o null. */
export function arsenalDePais(pais, categorias) {
  if (!pais) return null;
  const iso = /^[A-Za-z]{3}$/.test(pais) && ARSENALES.paises[pais.toUpperCase()] ? pais.toUpperCase() : resolverPaisCatalogo(pais);
  const a = iso && ARSENALES.paises[iso];
  if (!a) return null;
  const cats = (categorias?.length ? categorias : ARSENALES.categorias).filter((c) => a[c]);
  const piezas = cats.map((c) => {
    const e = a[c], p = POR_CLAVE.get(e.pieza);
    return {categoria: c, clave: e.pieza, real: e.real, nombre: p?.nombre ?? null,
      ...(e.aprox ? {aprox: '≈ pieza parecida, no el modelo exacto'} : {}), ...(e.falta ? {falta: e.falta} : {}),
      ...(e.verificado === false ? {verificado: false} : {}),
      elemento: {tipo: 'modelo', modelo: e.pieza, pais: iso}};
  });
  return {pais: iso, nombre: a.nombre, fuente: a.fuente, piezas};
}
