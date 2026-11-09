// Tipo del elemento «espacio» (src/proyecto.ts lo incluye en la unión de elementos). Aparte para que las otras ramas
// del espacio (lanzamiento, estaciones) lo amplíen sin tocar proyecto.ts.
import type {ElementosOrbitales, IdOrbita, ParadaEspacio, Texto} from './datos';
import type {CapaEspacio, IdCapa} from './capas';

/** Objeto cualquiera en órbita (satélite, estación, nave): lo pinta la escena con su punto, su traza y su rótulo. */
export type ObjetoOrbital = {
  id: string;
  nombre: Texto;
  color?: string;
  elementos: ElementosOrbitales;
  /** Dibujar la órbita entera (por defecto sí). */
  traza?: boolean;
};

export type CamposEspacio = {
  tipo: 'espacio';
  /** Fecha y hora UTC (ISO 8601) de las efemérides: dónde están el Sol, la Luna, Marte y el terminador. */
  fecha: string;
  /** Paradas de la cámara, en orden: 'mapa' (empalma con el mapa), 'globo', 'orbitas', 'luna', 'marte'. */
  viaje: ParadaEspacio[];
  /** Órbitas del catálogo (src/espacio/datos.ts, ORBITAS) que se dibujan. */
  orbitas: IdOrbita[];
  /** Segundos de viaje entre dos paradas. */
  tramo: number;
  /** Segundos quieto en cada parada. */
  pausa: number;
  /** Segundos simulados por segundo de vídeo (rotación de la Tierra, satélites). 600 = 10 min por segundo. */
  velocidad: number;
  rotulos: boolean;
  leyenda: boolean;
  /** Punto de partida [lon, lat] y zoom de referencia del plano 'mapa'. Sin ellos, los de la cámara del proyecto en `desde`. */
  origen?: [number, number];
  zoomOrigen?: number;
  /** Capas de la escena (src/espacio/capas.ts): Tierra, regiones orbitales, grupos de satélites reales, cielo y textos,
   *  cada una con su entrada y salida. Sin el campo, las del viaje antiguo (sin satélites reales). */
  capas?: Partial<Record<IdCapa, CapaEspacio>>;
  /** Objetos propios en órbita (API para otras ramas, docs/ESPACIO.md). */
  objetos?: ObjetoOrbital[];
};
