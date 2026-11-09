// Herramienta «Personaje» del editor: buscador sobre el catálogo de líderes (public/data/personajes.json, generado por
// scripts/personajes/catalogo.mjs desde Wikidata y Wikimedia Commons) y la tarjeta que se añade al elegir uno. La misma
// búsqueda y los mismos datos de tarjeta que el conector (servidor/personajes.mjs).

import {buscarPersonajes, datosTarjeta, limpiarCreditosFoto, datosTarjetaEn, nombreEnIngles, urlRetrato, type CatalogoPersonajes, type FichaPersonaje} from '../servidor/personajes.mjs';
import type {ElemPersonaje, LonLat, Proyecto} from './proyecto';

/** Nombre inglés por Q-id y por nombre español (tarjetas antiguas sin personaEn y el crédito «Foto de …» de la fuente). */
const enPorQid = new Map<string, string>();
const enPorNombre = new Map<string, string>();
let catalogo: Promise<CatalogoPersonajes | null> | null = null;
export const cargarPersonajes = () => (catalogo ??= fetch(new URL('data/personajes.json', document.baseURI).href)
  .then((r) => (r.ok ? r.json() as Promise<CatalogoPersonajes> : null)).catch(() => null)
  .then((c) => {
    for (const p of c?.personas ?? []) {
      const en = nombreEnIngles(p);
      enPorQid.set(p.qid, en);
      enPorNombre.set(p.nombre, en);
    }
    return c;
  }));

/** Nombre inglés de un personaje del catálogo (síncrono: el catálogo ya cargado); `porDefecto` si aún no está. */
export const nombreEnDeQid = (qid: string, porDefecto: string) => enPorQid.get(qid) ?? porDefecto;

/** Un proyecto en inglés con tarjetas antiguas (sin personaEn) necesita el catálogo antes de pintar: el render lo espera. */
export const precargarPersonajes = async (p: Proyecto) => {
  if (p.opciones?.idioma === 'en' && (/Foto de /.test(p.fuente ?? '') || p.elementos.some((e) => e.tipo === 'personaje' && !e.personaEn))) {
    await cargarPersonajes();
  }
};

/** Línea de fuente en inglés: «Foto de Iósif Stalin: autor (licencia), Wikimedia Commons» → «Photo of Joseph Stalin: …». */
export const fuenteEnIngles = (fuente: string) => limpiarCreditosFoto(fuente)
  .replace(/Foto de ([^:·]+?):/g, (_m, n: string) => `Photo of ${enPorNombre.get(n.trim()) ?? n.trim()}:`)
  .replace(/autor en Wikimedia Commons/g, 'author on Wikimedia Commons')
  .replace(/foto propia/g, 'own photo')
  .replace(/\(dominio público\)/g, '(public domain)');

/** Línea de fuente en español: proyectos guardados antes con la licencia de Commons en inglés («(Public domain)»). */
export const fuenteEnEspanol = (fuente: string) => limpiarCreditosFoto(fuente).replace(/\(Public domain\)/gi, '(dominio público)');

export const buscarEnCatalogo = async (consulta: string, anio?: number | null) => {
  const c = await cargarPersonajes();
  return c ? buscarPersonajes(c.personas, consulta, {anio: anio ?? null, limite: 14}) : [];
};

/** Foto del retrato como data URL (el proyecto se guarda entero, sin depender de la red al renderizar). */
const comoDataUrl = async (url: string) => {
  // Con un plazo: sin red hacia Commons (o con un proxy que no responde) la petición se quedaba colgada y la tarjeta
  // nunca llegaba al proyecto; a los 12 s va con silueta y su aviso.
  const r = await fetch(url, {signal: AbortSignal.timeout(12000)});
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
export const tarjetaDe = async (p: FichaPersonaje, desde: number, en?: LonLat | null, idioma: 'es' | 'en' = 'es'):
  Promise<{e: Omit<ElemPersonaje, 'id'>; aviso: string | null}> => {
  const c = await cargarPersonajes();
  // En un vídeo en inglés, cargo, años y crédito se guardan ya en inglés (lo que enseña el inspector y lo que entra en la
  // línea de fuente); el overlay los pinta igual (cargoEnIngles de un cargo inglés lo deja como está).
  const d = idioma === 'en' ? datosTarjetaEn(p) : datosTarjeta(p);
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
    e: {tipo: 'personaje', nombre: p.nombre, persona: d.persona, personaEn: nombreEnIngles(p), cargo: d.cargo, anios: d.anios, ...(d.pais ? {pais: d.pais} : {}),
      ...(ancla ? {en: ancla} : {}), ...(imagen ? {imagen, credito: d.credito} : {}), qid: d.qid, lado: 'auto',
      desde, hasta: null, fundido: 0.4},
    aviso,
  };
};
