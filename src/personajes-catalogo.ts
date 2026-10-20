// Herramienta «Personaje» del editor: buscador sobre el catálogo de líderes (public/data/personajes.json, generado por
// scripts/personajes/catalogo.mjs desde Wikidata y Wikimedia Commons) y la tarjeta que se añade al elegir uno. La misma
// búsqueda y los mismos datos de tarjeta que el conector (servidor/personajes.mjs).

import {buscarPersonajes, datosTarjeta, urlRetrato, type CatalogoPersonajes, type FichaPersonaje} from '../servidor/personajes.mjs';
import type {ElemPersonaje, LonLat} from './proyecto';

let catalogo: Promise<CatalogoPersonajes | null> | null = null;
export const cargarPersonajes = () => (catalogo ??= fetch(new URL('data/personajes.json', document.baseURI).href)
  .then((r) => (r.ok ? r.json() as Promise<CatalogoPersonajes> : null)).catch(() => null));

export const buscarEnCatalogo = async (consulta: string, anio?: number | null) => {
  const c = await cargarPersonajes();
  return c ? buscarPersonajes(c.personas, consulta, {anio: anio ?? null, limite: 14}) : [];
};

/** Foto del retrato como data URL (el proyecto se guarda entero, sin depender de la red al renderizar). */
const comoDataUrl = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const b = await r.blob();
  return await new Promise<string>((ok, mal) => {
    const f = new FileReader();
    f.onload = () => ok(String(f.result));
    f.onerror = () => mal(f.error);
    f.readAsDataURL(b);
  });
};

/**
 * Tarjeta de un personaje del catálogo, anclada a la capital de su país (o a `en`). Sin retrato libre (o si la foto no
 * se descarga), silueta: `aviso` lo explica.
 */
export const tarjetaDe = async (p: FichaPersonaje, desde: number, en?: LonLat | null):
  Promise<{e: Omit<ElemPersonaje, 'id'>; aviso: string | null}> => {
  const c = await cargarPersonajes();
  const d = datosTarjeta(p);
  let imagen: string | undefined;
  let aviso: string | null = null;
  const url = urlRetrato(p, 500);
  if (url) {
    try {
      imagen = await comoDataUrl(url);
    } catch (err) {
      aviso = `No se pudo descargar el retrato de ${p.nombre} (${(err as Error).message}): va con silueta.`;
    }
  } else aviso = `${p.nombre} no tiene retrato con licencia libre en Wikimedia Commons: va con silueta neutra.`;
  const ancla = en ?? (d.pais ? c?.capitales[d.pais]?.en ?? null : null);
  return {
    e: {tipo: 'personaje', nombre: p.nombre, persona: d.persona, cargo: d.cargo, anios: d.anios, ...(d.pais ? {pais: d.pais} : {}),
      ...(ancla ? {en: ancla} : {}), ...(imagen ? {imagen, credito: d.credito} : {}), qid: d.qid, lado: 'auto',
      desde, hasta: null, fundido: 0.4},
    aviso,
  };
};
