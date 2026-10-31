// «To the map» (Objects · Anatomy exact): opens the editor on the railway layer of the piece's country, at the year the
// piece entered service, framed on the lines that layer shows open that year. Only when the link is real: a layer of
// the «Railways 1800–2000» group covers that country and that year, and has at least one line open by then.
import {encuadre} from '../../servidor/cadenas.mjs';
import {FERROCARRILES_HISTORICOS} from '../ferrocarriles-historicos';
import {normalizar, type Proyecto} from '../proyecto';
import {idiomaActual} from '../i18n';
import {cargarCatalogo, creditoDe, sumarCredito, type EntradaCatalogo} from '../tematicas';

/** Railway layers of each country, in the order they are tried (src: public/data/tematicas/catalogo.json). */
const CAPAS_DE_PAIS: Record<string, string[]> = {
  GBR: ['ferro-gb-troncales', 'ferro-gb-1851'],
  USA: ['ferro-eeuu'],
  DEU: ['ferro-abierta-alemania'],
  FRA: ['ferro-abierta-francia'],
  ITA: ['ferro-abierta-italia'],
  ESP: ['ferro-abierta-espana'],
  JPN: ['ferro-abierta-japon'],
};

/** Years a layer covers, read from its own English name («… 1825–1846», «… in service in 1851»). */
const rangoDe = (c: EntradaCatalogo): [number, number] | null => {
  const nombre = (c as EntradaCatalogo & {nombre_en?: string}).nombre_en ?? c.nombre;
  const r = /(\d{4})\s*[–-]\s*(\d{4})/.exec(nombre);
  if (r) return [Number(r[1]), Number(r[2])];
  const uno = /\b(1[89]\d\d)\b/.exec(nombre);
  return uno ? [Number(uno[1]), Number(uno[1])] : null;
};

export type EnlaceMapa = {capa: EntradaCatalogo; anio: number; texto: string};

const enlaces = new Map<string, Promise<EnlaceMapa | null>>();
/** The layer and year a railway piece opens on, or null when there is no real link. */
export const enlaceAlMapa = (clave: string) => {
  if (!enlaces.has(clave))
    enlaces.set(clave, (async () => {
      const pieza = FERROCARRILES_HISTORICOS[clave];
      if (!pieza) return null;
      const anio = pieza.periodo[0];
      const cat = await cargarCatalogo();
      for (const id of CAPAS_DE_PAIS[pieza.pais] ?? []) {
        const capa = cat.find((c) => c.id === id);
        const rango = capa && rangoDe(capa);
        if (!capa || !rango || anio < rango[0] || anio > rango[1]) continue;
        const nombre = (capa as EntradaCatalogo & {nombre_en?: string}).nombre_en ?? capa.nombre;
        return {capa, anio, texto: `${nombre}, in ${anio}`};
      }
      return null;
    })());
  return enlaces.get(clave)!;
};

type Linea = {geometry: {type: string; coordinates: number[][] | number[][][]}; properties: {anio?: number}};

/** The editor project: the layer from second 0, the railway year fixed to the piece's year, the camera on its lines. */
export const proyectoAlMapa = async (clave: string): Promise<Proyecto | null> => {
  const enlace = await enlaceAlMapa(clave);
  if (!enlace) return null;
  const {capa, anio} = enlace;
  const archivo = (capa as EntradaCatalogo & {archivo?: string}).archivo;
  if (!archivo) return null;
  const datos = await fetch(new URL(archivo, document.baseURI)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const abiertas = ((datos?.features ?? []) as Linea[]).filter((f) => Number.isFinite(f.properties?.anio) && f.properties.anio! <= anio);
  const puntos = abiertas.flatMap((f) => (f.geometry.type === 'MultiLineString' ? (f.geometry.coordinates as number[][][]).flat() : (f.geometry.coordinates as number[][])));
  if (!puntos.length) return null;
  const vista = encuadre(puntos.map((p) => [p[0], p[1]]), 1920, 1080, 0.7, 2, 9);
  const pieza = FERROCARRILES_HISTORICOS[clave];
  const credito = creditoDe(capa);
  const base = normalizar({});
  return normalizar({
    nombre: idiomaActual() === 'en' ? `${pieza.nombre_en} · railways in ${anio}` : `${pieza.nombre} · ferrocarriles en ${anio}`,
    anioFerro: {anio},
    // The video speaks the interface language (legend «Railways in 1855», English credits).
    opciones: {...base.opciones, idioma: idiomaActual() === 'en' ? 'en' : 'es'},
    fuente: sumarCredito(base.fuente, credito),
    camara: [{id: 'k-mapa', t: 0, centro: vista.centro as [number, number], zoom: vista.zoom, rumbo: 0, inclinacion: 0, curva: 'suave', vuelo: false}],
    elementos: [{id: 'capa-ferro', tipo: 'capa', nombre: idiomaActual() === 'en' ? (capa as EntradaCatalogo & {nombre_en?: string}).nombre_en ?? capa.nombre : capa.nombre, capa: capa.id, color: '', opacidad: 1, revela: 2, direccion: 90, estilo: {}, credito, credito_en: creditoDe(capa, 'en'),
      desde: 0, hasta: null, fundido: 0.6}],
  } as Partial<Proyecto>);
};
