// El proyecto entero es un JSON: se guarda, se carga y se versiona.
// Tiempos en segundos. Coordenadas [longitud, latitud].

import {normalizarAnim, type AnimCapa} from './anim-capas';
import {deltaZoomFormato, zonaSeguraDe} from './formatos';
import {esFormatoReel, reencuadrar} from '../servidor/reencuadre.mjs';
import {adaptarCamaraReel, REEL} from '../servidor/planos-cine.mjs';
import type {FaseOpcion} from './mision-starship';
import type {CamposEspacio} from './espacio/tipos';
import {ESPACIO_POR_DEFECTO, normalizarEspacio} from './espacio/normalizar';
import {INCLINACION_VIDEOJUEGO} from './videojuego';

export type LonLat = [number, number];

export type Curva = 'suave' | 'lineal' | 'entrada' | 'salida' | 'crucero';

export type Keyframe = {
  id: string;
  t: number;
  centro: LonLat;
  zoom: number;
  rumbo: number; // bearing, grados
  inclinacion: number; // pitch, grados
  /** Plano rasante (primera toma del plano): inclinación hasta 80° a ras de suelo con cielo y horizonte del estilo. */
  rasante?: boolean;
  /**
   * Seguimiento con la plataforma en cuadro (primera toma del plano, 0–1; regla dura 7, 12-11): el centro de la vista se
   * desplaza esa fracción del vehículo seguido hacia la torre de lanzamiento (a media altura de la torre), para que
   * propulsor y torre se vean juntos mientras baja (src/camara.ts).
   */
  conTorre?: number;
  curva: Curva;
  /** Se aleja a mitad de trayecto y vuelve a acercarse, como un avión. */
  vuelo: boolean;
  /**
   * Pulso de cámara del plano (en su primera toma): 'mano' = cámara al hombro (temblor fino de 0,6–2,3 Hz), 'dron' =
   * deriva lenta de un gimbal con viento (0,15–0,6 Hz). Determinista (suma de senos del tiempo del vídeo) y pequeño
   * (≤ 0,3° de giro): da vida sin marear. src/camara.ts, pulsoCamara.
   */
  pulso?: 'mano' | 'dron';
  /** Corte de montaje: esta toma empieza un plano nuevo y la cámara salta a ella sin interpolar desde la anterior. */
  corte?: boolean;
  /**
   * Cámara de seguimiento («chase cam»): si la primera toma de un plano la lleva, en todo el plano la cámara mira al
   * vehículo a su altitud (centro y elevación salen de él en cada fotograma; `centro` se ignora). El zoom es el del
   * vehículo (cuánto ocupa) y el rumbo y la inclinación, el ángulo desde el que se le ve. 'starship' es la nave (antes de
   * la separación, la pila entera) y 'propulsor', Super Heavy. src/camara.ts y src/mision-starship.ts.
   */
  seguir?: ObjetivoSeguido;
  /** Elemento lanzamiento al que se sigue (su id). Por defecto, el primero del proyecto. */
  elemento?: string;
  /**
   * Plano con nombre que empieza en esta toma (servidor/planos-cine.mjs): plano_general, plano_medio, detalle, cenital,
   * orbita, zoom_in, zoom_out o rack_focus. Solo informa (inspector, revisor); el movimiento está en las tomas.
   */
  plano?: string;
  /** Profundidad de campo (rack_focus): fracción del alto (0 arriba, 1 abajo) donde cae la franja nítida en esta toma. */
  foco?: number;
  /** Apertura de la lente en esta toma: cuánto más desenfoca fuera de la franja nítida (1 = la del estilo; 1–4). */
  apertura?: number;
  /** Corte de ritmo del reel: parte un plano largo (§7.6) sin estrenar nada; el sujeto sigue en cuadro. */
  ritmo?: boolean;
};

/** Vehículo al que sigue una cámara de seguimiento. */
export type ObjetivoSeguido = 'starship' | 'propulsor';

type Base = {
  id: string;
  nombre: string;
  desde: number;
  hasta: number | null;
  /** Segundos de fundido de entrada y salida. */
  fundido: number;
  oculto?: boolean;
  /** El texto sigue en el plano siguiente con la misma función a propósito (servidor/lectura.mjs, REELS-CINE §6.4.3). */
  cruza?: boolean;
  /** Fila de la leyenda a la que pertenece (ficha, pin, pieza, diana, ruta…): la leyenda viva la muestra mientras se ve. */
  bando?: string;
  /** Textos del elemento en cada idioma (proyectos de ejemplo, plantillas): ver localizarProyecto. */
  traducciones?: Traducciones;
};

/** Campos de texto que cambian con el idioma del vídeo. */
export type CampoTraducible = 'nombre' | 'texto' | 'subtitulo';
export type Traducciones = {es: Partial<Record<CampoTraducible, string>>; en: Partial<Record<CampoTraducible, string>>};

/**
 * Pone en el idioma pedido los textos que traen sus traducciones (`traducciones` del proyecto y de cada elemento). Solo
 * cambia un campo si sigue diciendo lo que traía alguno de sus idiomas: lo que el usuario reescribió no se toca, y un
 * proyecto guardado sin `traducciones` queda igual. Antes el proyecto Demo salía con «Avance en Irak», «Ficha 1»… con la
 * interfaz en inglés (10-11). Devuelve true si cambió algo.
 */
export const localizarProyecto = (q: {nombre: string; traducciones?: Traducciones; elementos: object[]}, idioma: 'es' | 'en'): boolean => {
  let cambia = false;
  const aplicar = (o: Record<string, unknown> & {traducciones?: Traducciones}) => {
    const tr = o.traducciones;
    if (!tr) return;
    for (const campo of Object.keys(tr[idioma] ?? {}) as CampoTraducible[]) {
      const nuevo = tr[idioma][campo];
      if (nuevo == null || o[campo] === nuevo) continue;
      if (o[campo] !== tr.es?.[campo] && o[campo] !== tr.en?.[campo]) continue; // reescrito a mano
      o[campo] = nuevo;
      cambia = true;
    }
  };
  aplicar(q as unknown as Record<string, unknown> & {traducciones?: Traducciones});
  for (const e of q.elementos) aplicar(e as Record<string, unknown> & {traducciones?: Traducciones});
  return cambia;
};

export type ElemPais = Base & {
  tipo: 'pais';
  iso: string;
  color: string;
  opacidad: number;
  borde: boolean;
  pulso: boolean;
  // ── Épocas (src/epocas.ts) ──
  /** Año de las fronteras con que se pinta (de -3000 a 1994; ANIOS_EPOCA de src/epocas.ts). Sin él, el de la época activa.
   * Con época, `iso` puede ser un nombre de entonces ('Imperio alemán', 'URSS', 'Alemania (zonas de ocupación)'). */
  epoca?: number;
  /** Bando en la leyenda automática ('Entente', 'Potencias Centrales'…). */
  bando?: string;
  /** Ucrania con Crimea (fronteras reconocidas internacionalmente; Natural Earth la da a Rusia). */
  dejure?: boolean;
};

export type ElemRuta = Base & {
  tipo: 'ruta';
  puntos: LonLat[];
  color: string;
  grosor: number;
  discontinua: boolean;
  flecha: boolean;
  forma: 'geodesica' | 'arco' | 'recta';
  /** Segundos que tarda en dibujarse. 0 = aparece entera. */
  trazo: number;
  /** 'linea' (por defecto), 'ataque' (flecha gruesa que se ensancha y avanza, como en los documentales) o 'antigua'
   * (flecha de maniobra de atlas histórico: plana, cola de golondrina y filo de tinta; batallas de época). */
  estilo?: 'linea' | 'ataque' | 'antigua';
  /** Ancho de la flecha de ataque, en km. */
  anchoKm?: number;
  /** Unidad que viaja por la ruta mientras se dibuja (dron, shahed, avion, misil, barco… o cualquier pieza del catálogo
   * 3D por clave, nombre o sinónimo: 'su-35', 'F-35I', 'Kheibar'; src/catalogo3d.ts), vista desde arriba. */
  movil?: string;
  /** Tamaño de la unidad que viaja (1 = normal). */
  tamanoMovil?: number;
  /** País (ISO-3) cuya pintura lleva la unidad que viaja, si es del arsenal por país. */
  paisMovil?: string;
  /** Columna: número de unidades (2–12) que recorren la ruta una tras otra (la cabeza lleva el trazo). */
  columna?: number;
  /** Separación entre unidades de la columna, en esloras (por defecto 1,9). */
  separacion?: number;
  /** Aviones: llama de postquemador en la cola. */
  postquemador?: boolean;
  /** Estilo videojuego: vida de la unidad de 0 (destruida) a 1 (intacta) que muestra su barra de vida (por defecto, 1). */
  vida?: number;
};

export type ElemPin = Base & {
  tipo: 'pin';
  en: LonLat;
  texto: string;
  color: string;
  estilo: 'punto' | 'pulso' | 'capital' | 'ficha';
  etiqueta: 'papel' | 'halo' | 'ninguna';
  /** Ficha hexagonal de pie: emoji o texto corto dentro… */
  icono?: string;
  /** …o una imagen (retrato, logo), guardada como data URL pequeña. */
  imagen?: string;
  fondo?: 'color' | 'blanco';
  tamano?: number;
  /** hexagono (ficha de pie), peana (silueta de pie sobre una base hexagonal, para frentes) o unidad
   * (barco o avión pequeño y blanco, con sombra y banderita del color del bando). */
  /** simbolo: pictograma 2D de atlas (placa redondeada del color, icono de línea) a escala de mundo o región que se funde
   * con la pieza 3D del catálogo (`icono`) al acercarse a escala de ciudad (src/capas.ts, SIMBOLO_ZOOM). */
  forma?: 'hexagono' | 'peana' | 'unidad' | 'simbolo';
  /** Rumbo de una unidad 3D (grados, 0 = norte): hacia dónde apunta el barco o el tanque. */
  rumbo?: number;
  /** Unidad 3D del arsenal por país: ISO-3 cuya pintura lleva (camuflaje, escarapela, número de costado). El modelo
   * es `icono`: clave, nombre o sinónimo de una pieza del catálogo 3D (src/catalogo3d.ts). */
  pais?: string;
  /** Estilo videojuego: vida de la unidad de 0 (destruida) a 1 (intacta) que muestra su barra de vida (por defecto, 1). */
  vida?: number;
  /** Banderita en mini-hexágono sobre la esquina de la ficha (ISO-3 del país, p. ej. "IRQ"), como en CaspianReport. */
  bandera?: string;
  /** Ficha de emblema (blanca, con pictograma azul marino): rótulo de abajo ("U.S. ARMY", "NAVY", "DEFENSE BUDGET"). */
  rotulo?: string;
  /** Ficha de líder: la cara es `imagen` (hecha con src/lider.ts) o, si `imagen` es la foto sin preparar, se estarce al
   * cargar. `rotulo` es el cargo o el apellido; `credito`, la atribución de la foto (va a la línea de fuente). */
  lider?: {nombre: string; qid?: string; credito?: string; rotulo?: string};
};

export type ElemTexto = Base & {
  tipo: 'texto';
  en: LonLat;
  texto: string;
  /** Rótulo de lugar (río, pueblo, colina, costa): discreto, sin placa, en cursiva si es agua (scripts/batallas-lugar.py). */
  lugar?: 'rio' | 'mar' | 'pueblo' | 'colina' | 'sitio' | 'marisma';
  /** Tipo de lectura (docs/REELS-CINE.md §6, servidor/lectura.mjs): rotulo, cartela, subtitulo o aviso. Sin él, rótulo,
   * o cartela si es una cifra con unidad. Fija su duración mínima y máxima en pantalla. */
  lectura?: 'rotulo' | 'cartela' | 'subtitulo' | 'aviso';
  /** Rótulo de cine con línea guía en codo y punto en el extremo (src/cine-graficos.ts, colocarGuia): lo pinta el overlay
   * sobre el punto `en` (o sobre la pieza `ancla`), sigue al objeto al mover la cámara y nunca tapa su caja. */
  guia?: 'codo';
  /** Id del elemento (pin/modelo, columna, zona…) al que apunta la guía: manda su `en` sobre el del texto. */
  ancla?: string;
  /** Radio en px de 1080 de la caja que protege el objeto (por defecto 28; 70 si apunta a una pieza 3D). */
  radioObjeto?: number;
  tamano: number;
  color: string;
  mayusculas: boolean;
  cursiva: boolean;
  espaciado: number;
};

export type ElemZona = Base & {
  tipo: 'zona';
  en: LonLat;
  radioKm: number;
  color: string;
  discontinua: boolean;
  /** area = círculo translúcido; objetivo = doble anillo que late; radar = alcance con barrido. */
  estilo?: 'area' | 'objetivo' | 'radar';
  /** Rayado diagonal (zona en disputa, presencia de guerrilla). Con color2, rayas de los dos bandos. */
  trama?: boolean;
  color2?: string;
};

/** Control territorial: el color avanza sobre el país como un frente. */
export type ElemTerritorio = Base & {
  tipo: 'territorio';
  iso: string;
  color: string;
  opacidad: number;
  /** Hacia dónde avanza el frente, en grados (0 = norte, 90 = este). */
  direccion: number;
  /** Segundos que tarda en cubrir el país. */
  avance: number;
  /** Fracción final cubierta (1 = todo el país). */
  hasta_fraccion: number;
  /** Rayado diagonal en vez de color liso (control disputado o parcial). Con color2, rayas de los dos bandos. */
  trama?: boolean;
  color2?: string;
  /** Épocas (src/epocas.ts): el barrido avanza sobre la entidad de ese año (o de la época activa). */
  epoca?: number;
  bando?: string;
  /**
   * Borde trazado a mano (lista de puntos [lon, lat], aproximado): el territorio es la parte del país que queda detrás de
   * esta línea (en sentido contrario a `direccion`) en vez de detrás de una recta. P. ej. la línea germano-soviética de
   * 1939 por el Narew, el Bug y el San.
   */
  limite?: LonLat[];
};

/** Época: el mapa se pinta y rotula con las fronteras de un año. Dos épocas seguidas se funden (fundido = transición). */
export type ElemEpoca = Base & {
  tipo: 'epoca';
  anio: number;
  /**
   * Año de las fronteras, si no vale la instantánea más cercana a «anio» (Gaugamela, 331 a. C.: la de 323 ya es el imperio
   * de Alejandro; se piden las de 400). La esquina sigue diciendo «anio».
   */
  fronteras?: number;
  /** Rotular las entidades de ese año (por defecto, sí). */
  rotulos?: boolean;
};

/** Frente con datos: territorio ocupado en varias fechas (serie) que se funde de una a otra, con su línea de frente. */
export type ElemFrente = Base & {
  tipo: 'frente';
  /** Serie de polígonos con 'fecha' en data/historico (sin .geojson): 'ocupado-serie'. */
  datos: string;
  /** Fechas (AAAA-MM-DD) que se recorren, en orden; vacías = todas las de la serie. */
  fechas?: string[];
  /** Segundos que tarda en pasar de la primera fecha a la última. */
  avance: number;
  color: string;
  opacidad: number;
  /** Línea de frente: borde del territorio dentro del país (sin costa ni frontera). */
  linea: boolean;
  /** Dentado sutil hacia el otro bando (como los mapas de frente de CaspianReport). */
  dentado?: boolean;
  /** País cuyo contorno no es frente (ISO-3): 'UKR' usa Ucrania con Crimea. */
  pais?: string;
  bando?: string;
  /** Rótulo con la fecha que se ve (cambia al pasar de una a otra). */
  rotuloFecha?: boolean;
};

/** Rótulo de fecha en una esquina: el texto, o (vacío) el año de la época o la fecha del frente que se vean. */
export type ElemFecha = Base & {
  tipo: 'fecha';
  texto: string;
  posicion?: 'arriba-izquierda' | 'arriba-derecha' | 'abajo-izquierda';
};

/** Leyenda de bandos: colores de países, territorios y frentes que llevan 'bando' (o las entradas dadas). */
export type ElemLeyenda = Base & {
  tipo: 'leyenda';
  entradas?: {color: string; texto: string}[];
};

/** Foco: oscurece todo el mapa menos los países de la historia (como un foco de teatro). */
export type ElemFoco = Base & {
  tipo: 'foco';
  paises: string[];
  /** Cuánto se oscurece el resto (0,3–0,7). */
  opacidad: number;
};

/** Tráfico: muchas unidades (barcos) que circulan sin parar por un corredor, en uno o dos sentidos. */
export type ElemTrafico = Base & {
  tipo: 'trafico';
  puntos: LonLat[];
  /** Número de unidades a la vez en el corredor. */
  barcos: number;
  /** Segundos que tarda una unidad en recorrer el corredor entero. */
  vuelta: number;
  sentido: 'ida' | 'ambos';
  color: string;
  /** Anchura del corredor (km): las unidades se reparten a lo ancho. */
  anchoKm: number;
  /** Modelo: barco, petrolero, portacontenedores, avion… o una pieza del catálogo 3D (mezcla: 'mixto'). */
  modelo: string;
  /** País (ISO-3) cuya pintura llevan las unidades, si son del arsenal por país. */
  pais?: string;
  tamano: number;
  /** Dibujar el carril (franja suave) bajo las unidades. */
  carril: boolean;
};

export type ElemTitulo = Base & {
  tipo: 'titulo';
  texto: string;
  subtitulo: string;
  posicion: 'arriba' | 'abajo' | 'centro';
  /** Tipo de lectura (servidor/lectura.mjs): titulo, subtitulo, aviso o cta (cierre). Sin él, título, o cierre si llega a
   * los 2 últimos segundos del vídeo. */
  lectura?: 'titulo' | 'subtitulo' | 'aviso' | 'cta' | 'paso';
  /** Título de paso (lectura «paso», src/cine-graficos.ts): «PASO n» o «FASE n» encima y `texto` debajo. */
  etapa?: 'paso' | 'fase';
  /** Número fijo; sin él, el orden entre los títulos de paso de la misma etapa (numeración automática). */
  numero?: number;
};

/** Recorte de archivo (foto) en un marco que entra sobre el mapa: televisor antiguo, papel o limpio. */
export type ElemRecorte = Base & {
  tipo: 'recorte';
  imagen: string;
  pie: string;
  marco: 'crt' | 'papel' | 'limpio';
  posicion: 'izquierda' | 'derecha' | 'centro';
  /** Ancho del recorte respecto al ancho del vídeo (0,2–0,7). */
  ancho: number;
};

/** Gráfico de barras sobre el mapa (cifras que da el usuario, con fuente). */
export type ElemGrafico = Base & {
  tipo: 'grafico';
  titulo: string;
  barras: {etiqueta: string; valor: number; color?: string}[];
  unidad: string;
  posicion: 'izquierda' | 'derecha' | 'centro';
  /** Segundos que tardan las barras en crecer. */
  crece: number;
  /** Titular con la conclusión («EE. UU. gasta 3,2 veces más que China»): lo que el público debe entender. */
  conclusion?: string;
  /** Delante y detrás de cada cifra («$» y « mil M»): la cifra se lee con su unidad. */
  prefijo?: string;
  sufijo?: string;
  /** Fuente de las cifras, al pie de la tarjeta («SIPRI, 2025»). */
  fuente?: string;
};

/** Figura 3D: columna extruida sobre un punto (cifras, presencia militar, producción…). */
export type ElemColumna = Base & {
  tipo: 'columna';
  en: LonLat;
  /** Altura en km, a escala real del mapa: 40–200 km se leen bien a escala de país (zoom 5–6). */
  alturaKm: number;
  radioKm: number;
  color: string;
  forma: 'cilindro' | 'prisma' | 'hexagono';
  texto: string;
  /** El dato que representa la columna: sin él no se sabe qué mide. Va en la etiqueta («2.400 MW»). */
  valor?: number;
  unidad?: string;
  /** Segundos que tarda en crecer. */
  crece: number;
};

/** Mapa de situación: globo pequeño en una esquina, centrado donde mira la cámara, con el encuadre marcado. */
export type ElemSituacion = Base & {
  tipo: 'situacion';
  posicion: 'abajo-derecha' | 'abajo-izquierda' | 'arriba-derecha' | 'arriba-izquierda';
  /** Países resaltados en el globo (ISO). */
  paises: string[];
  color: string;
};

/** Cifra grande que cuenta hasta su valor (dato del usuario, con fuente en pantalla). */
export type ElemCifra = Base & {
  tipo: 'cifra';
  valor: number;
  prefijo: string;
  sufijo: string;
  etiqueta: string;
  decimales: number;
  posicion: 'izquierda' | 'derecha' | 'centro';
  /** Segundos que tarda en contar. */
  crece: number;
  color: string;
  /** Unidad métrica del valor (km/h, km/s, km, m, t…): la cifra sale con doble unidad según el idioma
   * (src/cine-graficos.ts, dobleUnidad) y el prefijo/sufijo se ignoran. */
  unidad?: string;
  /** La otra medida tal como la da la fuente (NASA: ≈ 17 500 mph junto a ≈ 28 000 km/h): manda sobre la conversión. */
  valorOtro?: number;
  /** Fuente al pie de la tarjeta («SpaceX, 2025»); si falta, la del sello fuenteDato (dato_con_fuente). */
  fuente?: string;
  fuenteDato?: {fuente: string; url?: string};
};

/**
 * Ataque en 3D sobre el mapa (src/efectos-ataque.ts, pintado por src/capa-ataques.ts). Un solo tipo para todo lo que
 * vuela y estalla:
 * - 'balistico': arco parabólico de origen a destino con altura real e impacto.
 * - 'crucero': a ras de suelo por `paso` (puntos intermedios), subida y picado sobre el blanco, e impacto.
 * - 'interceptado': como el balístico, pero un interceptor sale de `defensa` y lo destruye en el aire.
 * - 'impacto': sólo el estallido en `destino` (sin vuelo).
 * - 'lanzamiento': misión de Starship desde `origen` (src/mision-starship.ts), con el rumbo de salida hacia `destino`:
 *   despegue, Max-Q, separación en caliente, regreso del propulsor, órbita, reingreso y amerizaje (`fases`, con su
 *   segundo de vídeo si se quiere), `regreso` del propulsor a la torre o al mar, `telemetria` e `hitos` en el mapa.
 *   También se acepta como `{tipo: 'lanzamiento', modelo: 'starship', origen, fases, desde, hasta}`.
 * - 'cupula': salva de `cantidad` cohetes de origen a destino contra una batería de la Cúpula de Hierro en `defensa`.
 * El vuelo empieza en `desde` y dura `duracion` s; el color (del bando del que dispara) tiñe la traza en el suelo.
 */
export type ElemAtaque = Base & {
  tipo: 'ataque';
  modo: 'balistico' | 'crucero' | 'interceptado' | 'impacto' | 'lanzamiento' | 'cupula';
  origen: LonLat;
  destino: LonLat;
  color: string;
  /** Segundos de vuelo (en 'lanzamiento', de toda la misión: el final de su última fase, ~64 con todas). */
  duracion: number;
  /** Apogeo en km (balístico, interceptado, cúpula). Por defecto, un cuarto del alcance (tope 300 km). */
  apogeoKm?: number;
  /** Crucero: puntos de paso entre origen y destino. */
  paso?: LonLat[];
  /** Interceptado y cúpula: dónde está la defensa. Por defecto, cerca del destino. */
  defensa?: LonLat;
  /** Cúpula: cohetes de la salva (1–12). */
  cantidad?: number;
  /** Tamaño de las piezas y del humo (1 = normal). */
  tamano: number;
  /** Proyectil: pieza del catálogo 3D (misil o dron: 'fateh-110', 'Kheibar', 'shahed', 'tomahawk'…); sin él, un cohete
   * genérico. */
  modelo?: string;
  /** País (ISO-3) cuya pintura lleva el proyectil. */
  pais?: string;
  /** Lanzamiento: fases que se cuentan (todas por defecto), con su segundo de vídeo desde `desde` si se da `en`. */
  fases?: FaseOpcion[];
  /** Lanzamiento: el propulsor vuelve a la torre y lo capturan los palillos ('torre', por defecto) o amariza y estalla. */
  regreso?: 'torre' | 'amerizaje';
  /** Lanzamiento con otro cohete (clave de servidor/espacio-infra-datos.mjs: falcon-9, cz-5, soyuz-2…); por defecto Starship. */
  vehiculo?: string;
  /** Lanzamiento: llegada a órbita y acoplamiento (CONCEPTO) con una estación o con otra Starship, en la vista espacial
   * (src/vista-espacial.ts, src/orbita-acople.ts). Sin reingreso ni amerizaje: la misión acaba acoplada. */
  orbita?: import('./orbita-acople').OpcionesOrbita;
  /** Lanzamiento: velocidad, altitud y reloj de misión junto a los vehículos (por defecto, sí). */
  telemetria?: boolean;
  /** Lanzamiento: traza en el suelo punteada con los hitos (MECO, separación, SECO…) (por defecto, sí). */
  hitos?: boolean;
  /**
   * Combate urbano (src/efectos-combate.ts): el ataque cae sobre una ciudad 3D. Medidas reales en metros (el vuelo es solo el
   * tramo final de la aproximación, de `duracion` s, desde el rumbo del origen), el impacto se ajusta al edificio más cercano al
   * destino (fachada rota, hollín, incendio nocturno) y deja humo persistente. Vale en balistico, crucero, interceptado, impacto
   * y cupula (salva contra una batería: los que no se interceptan caen sobre la ciudad).
   */
  ciudad?: boolean;
  /** Ciudad: radio de la explosión en metros (por defecto 28; el hueco ocupa ≈ 0,4 de él y el hollín ≈ 1,6). */
  radio?: number;
  /** Ciudad: hacia dónde sopla el viento que lleva el humo, en grados desde el norte (por defecto 70, al este-noreste). */
  viento?: number;
  /** Ciudad, modo cupula: batería que defiende ('cupula' = Cúpula de Hierro, por defecto; 'patriot' = Patriot PAC-3). */
  sistema?: 'cupula' | 'patriot';
};

/** Apagón: las luces de un país (estilo Tierra de noche) se apagan con su fundido; con 'hasta', vuelven. */
export type ElemApagon = Base & {
  tipo: 'apagon';
  iso: string;
  /** 1 = apagón total; 0,5 = la mitad de las luces. */
  intensidad: number;
};

/**
 * Plano de detalle (src/plano-detalle.ts): la cámara baja del mapa a una pieza 3D del catálogo que llena el cuadro y
 * vuelve. Modos: 'heroe' (cielo con mar de nubes y sol bajo con halo), 'holograma' (una parte resaltada en cian con
 * contorno y rótulo 3D), 'rayosx' (fuselaje fantasma e interior sólido) e 'ir' (vista térmica de un pod de puntería con
 * su HUD). Texturas PBR procedurales en la pieza (paneles, remaches de rugosidad, suciedad).
 */
export type ModoDetalle = 'heroe' | 'holograma' | 'rayosx' | 'ir';
export type ElemDetalle = Base & {
  tipo: 'detalle';
  /** Clave (o nombre o sinónimo) de la pieza del catálogo 3D: 'f-15', 'm1-abrams', 'tomahawk', 'starship'… */
  pieza: string;
  /** ISO-3 de la pintura (camuflaje, escarapela) si la pieza la tiene. */
  pais?: string;
  /** Color del bando. */
  color: string;
  modo: ModoDetalle;
  /** Dónde está la pieza en el mapa: la bajada sale de ese punto (si no, del centro del cuadro). */
  en?: LonLat;
  /** Holograma (y rayos X): parte resaltada ('motores', 'morro', 'radar', 'cabina', 'alas', 'cola', 'torreta', 'canon', 'aletas', 'ojiva', 'tanques'). */
  parte?: string;
  /** Rótulo 3D de la parte (por defecto, el nombre de la parte en mayúsculas). */
  rotulo?: string;
  /** IR: arma guiada que se muestra en el HUD (p. ej. «GBU-38 JDAM»); vacío = sin arma. */
  arma?: string;
  /** Cielo del plano de héroe. */
  cielo: 'nubes' | 'atardecer' | 'despejado';
  /** Grados que gira la cámara alrededor de la pieza durante el plano (signo = sentido). */
  giro: number;
  /** Segundos de la bajada desde el mapa y de la vuelta. */
  entrada: number;
  salida: number;
};

/** Forma en que se pinta una capa temática (la del catálogo, o otra si se fuerza con `como`). */
export type FormaCapa = 'lineas' | 'areas' | 'puntos' | 'flujos' | 'calor';

/** Filtro de una capa temática: solo lo que cae en unos países, en una caja o en unas categorías. */
export type FiltroCapa = {
  /** Valores del campo `categoria` del catálogo que se quedan (p. ej. ["principal"]). */
  categorias?: string[];
  /** Caja [oeste, sur, este, norte] en grados. */
  caja?: [number, number, number, number];
  /** Países (ISO-3) dentro de los que debe caer cada pieza. */
  paises?: string[];
  /** Países (ISO-3) que operan la pieza (bases militares: propiedad `operador`, la que declara Wikidata). */
  operadores?: string[];
  /** Valor mínimo del campo `valor` (p. ej. ciudades de más de 1 000 000). */
  minimo?: number;
  /** Solo las N piezas de mayor valor (en burbujas, 150 si no se dice). */
  maximo?: number;
  /** Solo lo abierto/creado hasta ese año (campo `anio` del catálogo): red ferroviaria que crece por años. */
  hasta?: number;
  /** Interno (capas animadas por año): no quitar lo retirado antes de `hasta`; la animación lo apaga en su año. */
  conRetirados?: boolean;
  /** Cables submarinos: países (ISO-3) o regiones (europa, africa, asia…) donde amarra la pieza (propiedad `amarre`). */
  amarres?: string[];
};

/** Estilo de una capa temática. Cada forma usa lo suyo; lo que falta toma el valor por defecto de la forma. */
export type EstiloCapa = {
  /** Grosor de las líneas (px a 960 de ancho) para el valor más alto; el más bajo, una cuarta parte. */
  grosor?: number;
  /** Líneas y flujos: guiones que avanzan por la línea (ríos que fluyen, rutas con tráfico). */
  fluir?: boolean;
  /** Flujos: 'guiones' (por defecto) o 'particulas' que avanzan. */
  animacion?: 'guiones' | 'particulas';
  /** Flujos: puntas de flecha finas en los guiones. */
  flechas?: boolean;
  /** Segundos que tarda un guion en recorrer el hueco entre dos guiones. */
  ritmo?: number;
  /** Áreas: rayado diagonal fino. */
  trama?: boolean;
  /** Áreas: borde fino algo más oscuro. */
  borde?: boolean;
  /** Puntos: radio (px) de la burbuja mayor. */
  radio?: number;
  /** Puntos: onda que sale de cada burbuja. */
  pulso?: boolean;
  /** Puntos: rotula las N burbujas mayores con su nombre. */
  rotulos?: number;
  /** Calor: alcance de cada punto (× el radio por defecto). */
  alcance?: number;
  /** Calor y áreas por clases: rampa de color (por defecto, la de la capa: térmica, lluvia, ámbar…). */
  rampa?: 'arena' | 'azul' | 'verde' | 'granate' | 'ambar' | 'termica' | 'lluvia';
  /** Áreas por clases: leyenda con el color de cada clase (por defecto, sí). */
  leyenda?: boolean;
  /** Líneas con color propio por pieza (cables submarinos): 'cable' (el suyo), 'anio' (rampa por año) o 'propietario'. */
  colorPor?: 'cable' | 'anio' | 'propietario';
  /** Resaltar unas piezas (id o nombre, sin distinguir mayúsculas): el resto se apaga. */
  resaltar?: string[];
};

/** Capa temática del catálogo (public/data/tematicas/catalogo.json): ríos, población, comercio, bosques… */
export type ElemCapa = Base & {
  tipo: 'capa';
  /** Id de la capa en el catálogo. */
  capa: string;
  /** Tinta de la capa ('' = la de su forma, COLOR_CAPA). */
  color: string;
  opacidad: number;
  /** Pintarla de otra forma que la del catálogo (unos puntos como mapa de calor). */
  como?: FormaCapa;
  filtro?: FiltroCapa;
  estilo?: EstiloCapa;
  /** Segundos del revelado: barrido (áreas, puntos, calor) o trazo que crece (líneas, flujos). 0 = sin revelado. */
  revela: number;
  /** Hacia dónde avanza el barrido, en grados (0 = norte, 90 = este). */
  direccion: number;
  /** Animación de entrada (src/anim-capas.ts): trazo que se dibuja, crecimiento por año, encendido, pulso de nodos.
   * Con ella, `revela` no se usa en líneas, flujos y puntos. */
  animacion?: AnimCapa;
  /** Atribución que esta capa añade a la línea de fuente (sale del catálogo al añadirla). */
  credito?: string;
  /** La misma atribución en inglés: el vídeo en inglés la pone en su lugar en la línea de fuente. */
  credito_en?: string;
};

/**
 * Personaje: tarjeta animada de un líder (retrato, nombre, cargo, años y bandera) anclada a un lugar del mapa (su
 * capital o una ciudad), con una línea fina hasta el punto. Entra por fases (punto, línea, tarjeta, retrato, textos) y
 * sale recogiéndose. El retrato es una foto de Wikimedia Commons con licencia libre (dominio público, CC0, CC BY o
 * CC BY-SA; catálogo public/data/personajes.json); sin ella, una silueta neutra. Su crédito va a la línea de fuente.
 */
export type ElemPersonaje = Base & {
  tipo: 'personaje';
  /** Nombre de la persona («Winston Churchill»). */
  persona: string;
  /** Nombre en inglés (etiqueta inglesa de Wikidata: «Joseph Stalin»), para un proyecto en inglés; el cargo y los años
   * se pasan al inglés al pintar (servidor/personajes.mjs: cargoEnIngles, aniosEnIngles). */
  personaEn?: string;
  cargo: string;
  /** Años en el cargo («1940–1945 y 1951–1955»). */
  anios: string;
  /** País (ISO-3) de la bandera. */
  pais?: string;
  /** Ancla en el mapa; sin ella, la tarjeta va abajo a la izquierda sin línea. */
  en?: LonLat;
  /** Retrato (data URL); sin él, silueta neutra. */
  imagen?: string;
  /** Atribución de la foto (autor, licencia, Wikimedia Commons): va a la línea de fuente. */
  credito?: string;
  /** Q-id de Wikidata. */
  qid?: string;
  /** Lado de la tarjeta respecto al ancla ('auto': hacia el centro del cuadro). */
  lado?: 'auto' | 'izquierda' | 'derecha';
  /** Color del filete y de los años (por defecto, el acento del estilo). */
  color?: string;
};

/**
 * Esquema (modo sin mapa de las cadenas de valor, servidor/cadenas.mjs): diagrama de flujo animado a pantalla completa
 * para procesos técnicos («cómo se hace un chip»). Cada paso entra a su tiempo con su ilustración (src/esquema.ts) y una
 * flecha con partículas lo une al siguiente. 16:9 en una fila (o dos); 9:16 en zigzag de arriba abajo.
 */
export type PasoEsquema = {
  /** Ilustración: oblea, litografia, grabado, deposicion, implante, corte, encapsulado, prueba, mineral, refino, barco, avion, fabrica, montaje, tienda, cafeto, tostado, taza… */
  pieza: string;
  texto: string;
  detalle?: string;
};
export type ElemEsquema = Base & {
  tipo: 'esquema';
  titulo: string;
  pasos: PasoEsquema[];
  /** Segundos entre la entrada de un paso y la del siguiente. */
  ritmo: number;
  color: string;
  /** Fuente del proceso, al pie del panel. */
  fuente?: string;
};

/** Viaje al espacio (src/espacio/, docs/ESPACIO.md): del mapa al globo y a las órbitas, la Luna y Marte, a escala real. */
export type ElemEspacio = Base & CamposEspacio;

export type Elemento = ElemEspacio | ElemEsquema | ElemPais | ElemRuta | ElemPin | ElemTexto | ElemZona | ElemTitulo | ElemTerritorio | ElemColumna | ElemRecorte | ElemGrafico
  | ElemFoco | ElemTrafico | ElemSituacion | ElemCifra | ElemApagon | ElemCapa
  | ElemEpoca | ElemFrente | ElemFecha | ElemLeyenda | ElemAtaque | ElemDetalle | ElemPersonaje;
export type TipoElemento = Elemento['tipo'];

export type EstiloId = 'atlas' | 'documental' | 'geopolitico' | 'realista' | 'noche' | 'luces' | 'satelite' | 'calles' | 'minimal'
  | 'hipsometrico' | 'tierra' | 'noche-dramatica' | 'coberturas' | 'grabado' | 'videojuego' | 'hiperreal';

export type OpcionesEstilo = {
  /** Costa viva a escala de ciudad (src/costa-viva.ts); false la apaga (láminas «antes»). Por defecto, encendida. */
  costaViva?: boolean;
  relieve: boolean;
  terreno3d: boolean;
  exageracion: number;
  globo: boolean;
  etiquetasPaises: boolean;
  /** Solo rótulos de la historia: nombres de los países que salen en la pieza; ciudades y mares solo si los añades. */
  soloHistoria?: boolean;
  ciudades: boolean;
  rios: boolean;
  provincias: boolean;
  mares: boolean;
  colorearPaises: boolean;
  grano: number; // 0–1
  vineta: number; // 0–1
  /** Desenfoque de profundidad (tilt-shift) en la parte alta del encuadre, 0–1. */
  desenfoque: number;
  /** Etalonaje cálido y plano (negros levantados), 0–1. */
  etalonaje: number;
  /** Atlas: juego de color de tierra y mar (misma estructura: relieve, terrazas, rótulos). Por defecto 'crema'. */
  paletaAtlas?: 'crema' | 'pizarra' | 'oliva' | 'terracota' | 'marfil';
  /**
   * Atlas: acabado. 'atlas' (por defecto) = el grabado plano de CaspianReport; 'hiperreal' = luz de relieve suiza (cálida
   * y fría, oclusión, tinte hipsométrico), etalonaje con curva, viñeta, grano determinista por fotograma, perspectiva
   * aérea en planos inclinados y desenfoque más suave en 9:16 (docs/MAPA-HIPERREAL.md, paso 1).
   */
  acabado?: 'atlas' | 'hiperreal';
  /**
   * Desenfoque de movimiento de cine (src/obturador.ts): obturador de 180°, N vistas por fotograma según lo que se mueve en
   * pantalla (1 si nada; hasta 15), acumuladas en coma flotante. Coste medido en el reel Necoclí → ISS: ×2,2 fotogramas.
   */
  desenfoqueMovimiento?: boolean;
  /** Etalonaje de archivo para épocas antiguas: sepia suave y grano mínimo, sin perder nitidez (0–1; src/epocas.ts). */
  archivo?: number;
  /**
   * Rótulos automáticos de país que no se pintan: códigos ISO (['VNM']) o, en una época, el id o el nombre de la
   * entidad ('North Vietnam', 'Vietnam del Sur'). Para poner en su lugar un rótulo propio ('texto') bien colocado.
   */
  ocultarRotulos?: string[];
  /**
   * Nombres de una época: 'limpio' (por defecto) rotula los protagonistas y sus vecinos inmediatos, sin culturas sin
   * estado; 'todos', cada entidad de la fuente (src/epocas.ts, filtrarRotulos).
   */
  nombresEpoca?: 'limpio' | 'todos';
  /**
   * Mapa político de la época (botón de Historia → Épocas): cada estado del año con su color, lo ocupado o disputado
   * rayado con su leyenda, fronteras más marcadas y sin las ciudades de hoy (src/epocas.ts).
   */
  politicaEpoca?: boolean;
  /**
   * Capa histórica (src/capa-historica.ts, panel «Capa histórica» del editor): cómo se ve la época. 'politico' = estados en
   * color (politicaEpoca); 'fronteras' = solo las fronteras del año sobre el mapa; 'superpuesta' = estados en color con
   * `opacidad` sobre el mapa actual (sus fronteras de hoy, tenues, debajo). `nombres`/`ocupados` en false los quitan.
   * `periodo: 'lgm'` = Paleolítico (Último Máximo Glacial): costa a −120 m y mantos de hielo, sin estados.
   * El año es el de la pieza (p.epoca) y los cambios de año por plano son elementos 'epoca' con fundido.
   */
  capaHistorica?: {estilo: 'politico' | 'fronteras' | 'superpuesta'; opacidad?: number; nombres?: boolean; ocupados?: boolean;
    periodo?: 'lgm'};
  /**
   * Suelo real de un campo de batalla (atlas, scripts/batallas-lugar.py): imagen de la cobertura del suelo (ESA WorldCover,
   * ríos de OSM) anclada en `limites` [oeste, sur, este, norte]; se ve de zoom 8,5 a 10 en adelante, debajo del relieve.
   */
  suelo?: {img: string; limites: [number, number, number, number]};
  /** Unidades, fichas y peanas como piezas 3D de verdad (por defecto, sí). */
  modelos3d?: boolean;
  /**
   * Piezas 3D «destacadas», NO a escala (~70 px en pantalla por tipo, como antes del 03-11). Por defecto, apagado: cada
   * pieza mide en el mapa lo que dice su ficha en metros reales (src/escala-real.ts, docs/ESCALA-REAL.md). La interfaz lo
   * marca «no a escala».
   */
  piezasNoAEscala?: boolean;
  /**
   * Juego de letra de los rótulos de la pieza (textos y cartelas): 'clasica' (Tinos, la Times del atlas), 'editorial',
   * 'moderna' o 'tecnologia' (src/estilos.ts, TIPOGRAFIAS). Sin él, la del estilo.
   */
  tipografia?: string;
  /** Atlas: textos de la pieza en placa oscura con letra clara (por defecto) o, con false, tumbados con halo. */
  textosPlaca?: boolean;
  /**
   * Ciudad real en 3D a partir de z13 (src/ciudad3d.ts): edificios de OpenStreetMap extruidos con su altura, calles,
   * puentes, agua y parques de las teselas de OpenFreeMap, y los monumentos 3D en su sitio (src/hitos3d.ts).
   */
  ciudad3d?: boolean;
  /** Ciudad 3D de noche (ventanas encendidas, alumbrado). Sin él, de noche solo en los estilos «noche» y «luces». */
  ciudadNoche?: boolean;
  /**
   * Paleta de la ciudad 3D por región (src/ciudad3d.ts, AspectoCiudad): 'paris' (caliza y zinc), 'europa', 'mediterranea',
   * 'norteamerica', 'asia', 'arido' o 'tropical'. La pone el catálogo al abrir una ciudad; sin él, 'europa'.
   */
  ciudadAspecto?: string;
  /**
   * Hora solar de la ciudad 3D (0–24, posición del sol real en su latitud): sombras y luz de los edificios a escala de
   * calle (src/ciudad-edificios3d.ts). Sin ella, sol de media tarde (suroeste, 38°).
   */
  ciudadHora?: number;
  /**
   * Latitud y fecha (ISO) del sol del mapa fotográfico (src/sol-mapa.ts): relieve sombreado y etalonaje de cine del estilo
   * Hiperreal. Sin latitud, la del primer plano de cámara (opcionesDeEstilo); sin fecha, finales de mayo.
   */
  solLat?: number;
  solFecha?: string;
  /** Luz del relieve precalculada en el servidor (servidor/relieve-luz.mjs: Copernicus GLO-30, sombras proyectadas del
   * sol real y oclusión del cielo) en todos los estilos. false la quita (por defecto, activa). */
  luzRelieve?: boolean;
  /** Perspectiva aérea (src/perspectiva-aerea.ts: bruma por distancia con la cámara inclinada). false la quita. */
  perspectivaAerea?: boolean;
  /** Etalonaje de cine de los estilos de foto (src/overlay.ts, etalonajeFoto). Por defecto, sí; `false` deja la textura tal cual. */
  etalonajeFoto?: boolean;
  /** Lente de cine en el mapa (viñeta y grano según el estilo; src/lente-cine.ts). Por defecto, sí. */
  lenteCine?: boolean;
  /** Película de cine en los estilos de foto (src/lente-mapa.ts: curva fílmica tipo AgX, hora dorada medida, halation). Por defecto, sí. */
  pelicula?: boolean;
  /** Lente 3D en GPU (bloom HDR y profundidad de campo) en los planos de detalle; por ahora a petición. */
  lenteCine3d?: boolean;
  /** Ciudad 3D en «hora dorada»: sol bajo y cálido de última hora de la tarde, sombras largas. */
  ciudadHoraDorada?: boolean;
  /** Árboles 3D en parques y avenidas de la ciudad 3D (src/arboles3d.ts; por defecto, sí). */
  arboles3d?: boolean;
  /**
   * Vida de calle de la ciudad 3D a escala de calle (src/ciudad-vida3d.ts; por defecto, sí): tráfico que se mueve con el
   * tiempo del vídeo, calzada con marcas y pasos de cebra, agua con reflejos, barcos, farolas, peatones y suelo texturado.
   */
  vida3d?: boolean;
  /** Monumentos 3D sobre la ciudad (por defecto, sí, los que tengan modelo). */
  hitos3d?: boolean;
  /** Monumentos que no se ponen (claves de src/hitos3d.ts, p. ej. ['torre-eiffel']): queda el edificio de OSM. */
  hitosFuera?: string[];
  idioma: 'es' | 'en';
  /** El usuario (o Claude, por MCP) eligió el idioma del vídeo: ya no sigue al de la interfaz. */
  idiomaElegido?: boolean;
  /**
   * Plano de ciudad (src/ciudad2d.ts): al acercarse a zoom ~11, calles, agua, parques, edificios planos, puentes y
   * nombres de OpenStreetMap con los colores del estilo. Necesita internet (teselas de OpenFreeMap). Sin valor, automático
   * (encendido salvo en mapas de época: opcionesDeEstilo); `false` lo apaga.
   */
  ciudad?: boolean;
  /**
   * Mancha urbana real (Natural Earth 10m urban areas, dominio público; public/data/tematicas/areas-urbanas.geojson) con su
   * trama de manzanas, de z7,5 en adelante. Sin valor, automática como `ciudad`; también se ve sin internet.
   */
  manchaUrbana?: boolean;
};

/**
 * Estilo a medida, normalmente sacado de analizar un vídeo de referencia
 * (ver referencias/README.md). Se apoya en un estilo base y sobrescribe lo que trae.
 */
export type PresetEstilo = {
  nombre: string;
  base: EstiloId;
  /** Vídeo o fuente de donde sale el estilo. */
  referencia?: string;
  /** Colores en hex por rol (oceano, tierra, frontera, acento, etiquetaPais…). */
  paleta?: Record<string, string | number>;
  /** Color por altitud: pares [metros, hex], de menor a mayor. */
  rampaAltitud?: [number, string][];
  rotulos?: {mayusculas?: boolean; espaciado?: number; escala?: number};
  opciones?: Partial<OpcionesEstilo>;
};

/**
 * Revisión de los ajustes por defecto. Sube cuando un ajuste cambia de significado y hay que migrar los proyectos
 * guardados (ver normalizar). 2: el atlas pasa a etalonaje 0.
 */
export const ESQUEMA = 2;

export type Proyecto = {
  version: 1;
  /** Revisión de ajustes con la que se guardó (sin ella, 1). */
  esquema?: number;
  /** Identificador del trabajo (cada pieza se guarda en D:\Electric Eye (Carpeta Madre)\Salidas\<fecha · título>/). */
  id?: string;
  /** Fecha de creación (ISO). */
  creado?: string;
  nombre: string;
  /** Nombre del proyecto en cada idioma (proyectos de ejemplo): ver localizarProyecto. */
  traducciones?: Traducciones;
  ancho: number;
  alto: number;
  fps: number;
  /** Zona segura del vídeo vertical (id de ZONAS_SEGURAS en formatos.ts); sin ella, «estandar». */
  zonaSegura?: string;
  duracion: number;
  estilo: EstiloId;
  opciones: OpcionesEstilo;
  fuente: string;
  preset?: PresetEstilo | null;
  /** Logo o marca de agua en pantalla (data URL), abajo a la izquierda. */
  marca?: {imagen: string; opacidad: number; tamano: number} | null;
  camara: Keyframe[];
  elementos: Elemento[];
  /** Año de las fronteras de toda la pieza (src/epocas.ts); los elementos 'epoca' lo cambian en su tramo. */
  epoca?: number | null;
  /**
   * Año de las capas «Ferrocarriles 1800–2000» (grupo del catálogo; src/tematicas.ts, anioFerroEn): solo lo abierto hasta
   * ese año. Con `fin`, `t0` y `t1` (segundos) el año avanza de `anio` a `fin` durante el vídeo.
   */
  anioFerro?: {anio: number; fin?: number; t0?: number; t1?: number};
  /** Año de las capas «Internet 1850–2026» (mismo esquema que `anioFerro`; src/tematicas.ts, GRUPOS_ANIO). */
  anioInternet?: {anio: number; fin?: number; t0?: number; t1?: number};
  /**
   * Narración del guion (locución o lo que cuenta cada plano), solo para la vida por guion (servidor/vida-guion.mjs):
   * un país, ruta o rótulo vive en los tramos que lo nombran. No se pinta.
   */
  narracion?: {desde: number; hasta: number; texto: string}[];
  /**
   * Subtítulos quemados en el vídeo (servidor/subtitulos.mjs, herramienta MCP `subtitulos` con quemar): bloques de ≤ 2
   * líneas de ≤ 42 caracteres, ≥ 1 s y sin solapes. `arriba`: un título de abajo está en pantalla y el subtítulo sube.
   * Los pinta src/overlay.ts (pintarSubtitulos) en el editor y en el render.
   */
  subtitulos?: {quemar: boolean; idioma?: 'es' | 'en'; cues: {desde: number; hasta: number; lineas: string[]; arriba?: boolean}[]};
};

export const uid = () => Math.random().toString(36).slice(2, 10);
/** Id de trabajo legible y ordenable: fecha y hora + sufijo aleatorio. */
export const nuevoId = () => `${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${uid().slice(0, 4)}`;

export const OPCIONES_POR_DEFECTO: OpcionesEstilo = {
  relieve: true,
  terreno3d: false,
  exageracion: 1.4,
  globo: true,
  etiquetasPaises: true,
  soloHistoria: true,
  modelos3d: true,
  ciudades: true,
  rios: true,
  provincias: false,
  mares: true,
  colorearPaises: false,
  grano: 0.35,
  vineta: 0.4,
  desenfoque: 0,
  etalonaje: 0,
  idioma: 'es',
};

/** Ajustes que trae cada estilo al elegirlo (se pueden cambiar después). */
export const OPCIONES_DE_ESTILO: Partial<Record<EstiloId, Partial<OpcionesEstilo>>> = {
  // Atlas (CaspianReport): sin etalonaje ni grano (blancos a #fdfffc y negros a #090000 en la referencia); viñeta y
  // lente calibradas con vineta 0,45 y desenfoque 0,6 (σ ≈ 1,6 px arriba y abajo a 960, lo medido; overlay.ts).
  atlas: {globo: false, relieve: true, rios: false, colorearPaises: false, grano: 0, vineta: 0.45, desenfoque: 0.6, etalonaje: 0},
  documental: {grano: 0.35, vineta: 0.4, desenfoque: 0, etalonaje: 0},
  geopolitico: {grano: 0.15, vineta: 0.45, desenfoque: 0.3, etalonaje: 0},
  realista: {grano: 0.1, vineta: 0.4, desenfoque: 0.3, etalonaje: 0},
  // Videojuego (estrategia en tiempo real, docs/referencias/ANALISIS-AI-TELLY.md): relieve 3D exagerado, sin grano,
  // viñeta marcada y tilt-shift de maqueta; cámara a 52° (normalizarToma).
  videojuego: {globo: false, relieve: true, terreno3d: true, exageracion: 2, rios: true, colorearPaises: false, grano: 0,
    vineta: 0.5, desenfoque: 0.35, etalonaje: 0},
  luces: {globo: false, relieve: false, rios: false, ciudades: false, mares: false, colorearPaises: false, grano: 0.12,
    vineta: 0.55, desenfoque: 0.3, etalonaje: 0},
  // Estilos de imagen fija (relieve/<estilo>, scripts/generar-teselas-estilos.py y generar-coberturas/grabado.py): sin divisiones políticas por defecto
  // (las fronteras solo las traen los elementos: país resaltado, época…) y el relieve ya va en la propia imagen.
  hipsometrico: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.12,
    vineta: 0.35, desenfoque: 0.3, etalonaje: 0},
  tierra: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.1,
    vineta: 0.45, desenfoque: 0.3, etalonaje: 0},
  'noche-dramatica': {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.14,
    vineta: 0.6, desenfoque: 0.3, etalonaje: 0},
  coberturas: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.08,
    vineta: 0.35, desenfoque: 0.3, etalonaje: 0},
  hiperreal: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.08,
    vineta: 0.45, desenfoque: 0.25, etalonaje: 0},
  grabado: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.3,
    vineta: 0.5, desenfoque: 0.2, etalonaje: 0},
};

export const proyectoNuevo = (): Proyecto => ({
  version: 1,
  id: nuevoId(),
  creado: new Date().toISOString(),
  nombre: 'Sin título',
  ancho: 1920,
  alto: 1080,
  fps: 30,
  duracion: 10,
  estilo: 'atlas',
  opciones: {...OPCIONES_POR_DEFECTO, ...OPCIONES_DE_ESTILO.atlas},
  // Línea de fuente corta (la de la referencia ocupa el 23 % del ancho). La lista completa de fuentes del relieve
  // (USGS, NOAA, EU-DEM… vía Mapzen/Joerd) va en la descripción del vídeo.
  fuente: 'Natural Earth · AWS Terrain Tiles',
  esquema: ESQUEMA,
  camara: [],
  elementos: [],
});

// Proyecto de muestra en estilo Atlas: Golfo Pérsico, país protagonista, frente, fichas y objetivos.
export const proyectoDemo = (idioma: 'es' | 'en' = 'es'): Proyecto => {
  const p = proyectoNuevo();
  p.nombre = 'Demo — El Golfo';
  p.traducciones = {es: {nombre: 'Demo — El Golfo'}, en: {nombre: 'Demo — The Gulf'}};
  p.duracion = 14;
  // Inclinación fija dentro de cada plano, como CaspianReport (no hay grúa: < 0,5° de cambio en 21 planos medidos).
  p.camara = [
    {id: uid(), t: 0, centro: [50.5, 27.5], zoom: 3.9, rumbo: 0, inclinacion: 58, curva: 'suave', vuelo: false},
    {id: uid(), t: 5, centro: [53.8, 27.2], zoom: 4.8, rumbo: -4, inclinacion: 58, curva: 'suave', vuelo: false},
    {id: uid(), t: 14, centro: [55.6, 26.4], zoom: 5.7, rumbo: -10, inclinacion: 58, curva: 'suave', vuelo: false},
  ];
  p.elementos = [
    {id: uid(), tipo: 'titulo', nombre: 'Título', traducciones: {es: {nombre: 'Título', texto: 'El estrecho de Ormuz', subtitulo: 'Por donde sale el petróleo del Golfo'},
      en: {nombre: 'Title', texto: 'The Strait of Hormuz', subtitulo: 'Where the Gulf\'s oil flows out'}},
      texto: 'El estrecho de Ormuz', subtitulo: 'Por donde sale el petróleo del Golfo',
      posicion: 'arriba', desde: 0.4, hasta: 3.4, fundido: 0.4},
    {id: uid(), tipo: 'pais', nombre: 'Irán', traducciones: {es: {nombre: 'Irán'}, en: {nombre: 'Iran'}}, iso: 'IRN', color: '#CB8C5B', opacidad: 0.94, borde: true, pulso: false,
      desde: 1.5, hasta: null, fundido: 0.8},
    {id: uid(), tipo: 'territorio', nombre: 'Avance en Irak', traducciones: {es: {nombre: 'Avance en Irak'}, en: {nombre: 'Advance into Iraq'}}, iso: 'IRQ', color: '#5C844E', opacidad: 0.94, direccion: 330,
      avance: 4, hasta_fraccion: 0.6, desde: 4, hasta: null, fundido: 0.3},
    {id: uid(), tipo: 'pin', nombre: 'Ficha 1', traducciones: {es: {nombre: 'Ficha 1'}, en: {nombre: 'Counter 1'}}, en: [47.9, 29.6], texto: '', color: '#5C844E', estilo: 'ficha', etiqueta: 'ninguna',
      icono: '🪖', fondo: 'color', tamano: 1, desde: 5, hasta: null, fundido: 0.2},
    {id: uid(), tipo: 'pin', nombre: 'Ficha 2', traducciones: {es: {nombre: 'Ficha 2'}, en: {nombre: 'Counter 2'}}, en: [49.2, 29.0], texto: '', color: '#5C844E', estilo: 'ficha', etiqueta: 'ninguna',
      icono: '🪖', fondo: 'color', tamano: 1, desde: 5.4, hasta: null, fundido: 0.2},
    {id: uid(), tipo: 'pin', nombre: 'Flota', traducciones: {es: {nombre: 'Flota'}, en: {nombre: 'Fleet'}}, en: [58.3, 24.6], texto: '', color: '#FFFFFF', estilo: 'ficha', etiqueta: 'ninguna',
      icono: '🚢', fondo: 'blanco', tamano: 1, desde: 7, hasta: null, fundido: 0.2},
    {id: uid(), tipo: 'zona', nombre: 'Objetivo', traducciones: {es: {nombre: 'Objetivo'}, en: {nombre: 'Target'}}, en: [56.3, 26.6], radioKm: 45, color: '#C74227', discontinua: false, estilo: 'objetivo',
      desde: 9, hasta: null, fundido: 0.4},
    {id: uid(), tipo: 'zona', nombre: 'Radar', traducciones: {es: {nombre: 'Radar'}, en: {nombre: 'Radar'}}, en: [51.5, 25.3], radioKm: 160, color: '#3FD06A', discontinua: false, estilo: 'radar',
      desde: 10, hasta: null, fundido: 0.5},
    {id: uid(), tipo: 'ruta', nombre: 'Ruta de petroleros', traducciones: {es: {nombre: 'Ruta de petroleros'}, en: {nombre: 'Tanker route'}}, puntos: [[50.2, 26.7], [54.5, 26.2], [56.4, 26.5], [57.5, 25.2], [60.5, 23]],
      color: '#C74227', grosor: 4, discontinua: true, flecha: true, forma: 'recta', trazo: 3, desde: 8, hasta: null, fundido: 0.2},
  ];
  localizarProyecto(p, idioma);
  p.opciones.idioma = idioma;
  return p;
};

/**
 * Cambia el formato del proyecto y reencuadra la cámara (servidor/reencuadre.mjs, la misma copia que usan la herramienta
 * MCP cambiar_formato y la galería). Cada plano se reencuadra con lo que se veía en el formato de antes (pins, zonas,
 * textos, rutas y el nombre de los países resaltados, `lugarPais`): centro y zoom nuevos para que todo eso quepa en la
 * zona útil del formato nuevo (en vertical, la zona segura de la app). Antes solo se restaban 0,8 de zoom y el reel
 * era el horizontal recortado por el centro (Irán 9:16, 18-10: Al Udeid y la V Flota cortados por la izquierda). Los
 * planos sin piezas (un país, un título) siguen la regla general (deltaZoomFormato: ∓0,8 entre 16:9 y 9:16). En el
 * atlas, además, la inclinación sube 4° en vertical (entre 60 y 65°: el horizonte arriba da profundidad al encuadre
 * estrecho) y baja 4° al volver (entre 52 y 60°).
 */
export const DELTA_ZOOM_ORIENTACION = 0.8;
export const DELTA_INCLINACION_ORIENTACION = 4;
export const cambiarFormato = (p: Proyecto, ancho: number, alto: number, adaptarCamara = true,
  lugarPais: ((iso: string) => LonLat | null | undefined) | null = null) => {
  const antesVertical = p.alto > p.ancho;
  const ahoraVertical = alto > ancho;
  const zoom = adaptarCamara ? deltaZoomFormato(p.ancho, p.alto, ancho, alto) : 0;
  const cambiaOrientacion = antesVertical !== ahoraVertical;
  const inclinacion = adaptarCamara && p.estilo === 'atlas' && cambiaOrientacion ? (ahoraVertical ? DELTA_INCLINACION_ORIENTACION : -DELTA_INCLINACION_ORIENTACION) : 0;
  if (!adaptarCamara || (!zoom && !inclinacion) || !p.camara.length) {
    p.ancho = ancho;
    p.alto = alto;
    return {zoom: 0, inclinacion: 0, planos: 0};
  }
  const reel = esFormatoReel(ancho, alto);
  // Reel (9:16): inclinación entre 50 y 55° (§7.9 de docs/REELS-ESPECIFICACION.md); los demás verticales, 60–65°.
  const nuevaInclinacion = (k: Keyframe) => !inclinacion ? (reel && p.estilo === 'atlas' ? Math.min(REEL.inclinacionMax, k.inclinacion) : k.inclinacion)
    : reel ? Math.min(REEL.inclinacionMax, Math.max(REEL.inclinacionMinAtlas, k.inclinacion))
      : ahoraVertical ? Math.min(65, Math.max(60, k.inclinacion + inclinacion)) : Math.min(60, Math.max(52, k.inclinacion + inclinacion));
  const r = reencuadrar(p, ancho, alto, {zona: zonaSeguraDe(p.zonaSegura), inclinacion: nuevaInclinacion, deltaSinFoco: zoom, lugarPais});
  if (reel) {
    // Reel: además, las reglas de cámara de la especificación (servidor/planos-cine.mjs): planos de 2,5–4 s, un solo
    // movimiento por plano con ease-in-out, velocidades máximas y el sujeto de cada plano centrado en x 540, y 760.
    const a = adaptarCamaraReel(p, r.camara, {ancho, alto, lugarPais, duracion: p.duracion});
    p.camara = a.camara.map((k) => ({...k, id: typeof k.id === 'string' && k.id ? k.id : uid()})) as Keyframe[];
    // Un plano partido repite el id de su primera toma en el trozo nuevo: cada toma con el suyo.
    const vistos = new Set<string>();
    for (const k of p.camara) {
      if (vistos.has(k.id)) k.id = uid();
      vistos.add(k.id);
    }
  } else {
    // Mismas tomas (mismo id y tiempo), con centro, zoom e inclinación nuevos.
    const porId = new Map(r.camara.map((k) => [k.id, k]));
    for (const k of p.camara) {
      const n = porId.get(k.id);
      if (n) Object.assign(k, {centro: n.centro, zoom: n.zoom, inclinacion: n.inclinacion});
    }
  }
  p.ancho = ancho;
  p.alto = alto;
  return {zoom, inclinacion, planos: r.planos.filter((x) => x.puntos > 0).length};
};

/** Color por defecto de cada forma de capa: tintas planas y sobrias que se leen sobre la crema del atlas. */
export const COLOR_CAPA: Record<FormaCapa, string> = {
  lineas: '#4F7EA0', areas: '#6F8F55', puntos: '#B4533A', flujos: '#2D4F6C', calor: '#B4533A',
};

/** Completa una capa temática guardada sin alguno de sus campos (proyectos de antes, o escritos a mano). */
export const normalizarCapa = (e: Partial<ElemCapa> & {tipo: 'capa'}): ElemCapa | null => {
  if (!e.capa || typeof e.capa !== 'string') return null;
  return {
    ...e,
    id: e.id ?? uid(),
    nombre: e.nombre ?? e.capa,
    capa: e.capa,
    desde: Number.isFinite(e.desde) ? e.desde! : 0,
    hasta: e.hasta ?? null,
    fundido: e.fundido ?? 0.6,
    color: typeof e.color === 'string' && /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '',
    opacidad: Math.max(0, Math.min(1, e.opacidad ?? 0.85)),
    revela: Math.max(0, e.revela ?? 2),
    direccion: e.direccion ?? 90,
    estilo: e.estilo ?? {},
    animacion: normalizarAnim(e.animacion) ?? undefined,
  } as ElemCapa;
};

/**
 * Valores por defecto de cada tipo de elemento (los mismos que pone servidor/mcp.mjs al crearlo). normalizar() los usa
 * para completar elementos guardados a medias (abrir_proyecto, JSON escrito a mano, versiones antiguas): sin ellos un
 * campo que falta llegaba como undefined/NaN a las capas del mapa.
 */
const DEFECTOS: {[T in TipoElemento]: Omit<Partial<Extract<Elemento, {tipo: T}>>, 'tipo'> & {fundido: number}} = {
  pais: {color: '#CB8C5B', opacidad: 0.55, borde: true, pulso: false, fundido: 0.6},
  ruta: {color: '#C74227', grosor: 4, discontinua: true, flecha: true, forma: 'recta', trazo: 2, fundido: 0.2},
  pin: {texto: '', color: '#C74227', estilo: 'pulso', etiqueta: 'papel', fundido: 0.3},
  texto: {texto: '', tamano: 26, color: '#3E362F', mayusculas: true, cursiva: false, espaciado: 0.2, fundido: 0.4},
  zona: {radioKm: 150, color: '#C74227', discontinua: false, estilo: 'area', fundido: 0.5},
  titulo: {texto: '', subtitulo: '', posicion: 'arriba', fundido: 0.4},
  territorio: {color: '#5C844E', opacidad: 0.92, direccion: 0, avance: 3, hasta_fraccion: 1, fundido: 0.3},
  columna: {alturaKm: 120, radioKm: 25, color: '#C74227', forma: 'hexagono', texto: '', crece: 1.2, fundido: 0.2},
  recorte: {pie: '', marco: 'crt', posicion: 'derecha', ancho: 0.36, fundido: 0.5},
  grafico: {titulo: '', barras: [], unidad: '', posicion: 'derecha', crece: 1.5, fundido: 0.5},
  foco: {paises: [], opacidad: 0.35, fundido: 0.8},
  trafico: {barcos: 8, vuelta: 24, sentido: 'ambos', color: '#2E6F8E', anchoKm: 25, modelo: 'mixto', tamano: 0.85, carril: true, fundido: 0.8},
  situacion: {posicion: 'abajo-derecha', paises: [], color: '#C74227', fundido: 0.5},
  cifra: {valor: 0, prefijo: '', sufijo: '', etiqueta: '', decimales: 0, posicion: 'derecha', crece: 1.5, color: '#C74227', fundido: 0.4},
  apagon: {intensidad: 0.9, fundido: 2},
  capa: {fundido: 0.6}, // las capas temáticas se completan en normalizarCapa
  // Épocas (src/epocas.ts): los mismos valores que ponen las herramientas 'epoca' y 'frente_con_datos' de servidor/mcp.mjs.
  epoca: {fundido: 1.5},
  frente: {datos: 'ocupado-serie', avance: 6, color: '#E29D64', opacidad: 1, linea: true, dentado: true, fundido: 0.6},
  fecha: {texto: '', fundido: 0.4},
  leyenda: {fundido: 0.5},
  ataque: {modo: 'balistico', color: '#C74227', duracion: 8, tamano: 1, fundido: 0.5},
  personaje: {persona: '', cargo: '', anios: '', lado: 'auto', fundido: 0.4},
  esquema: {titulo: '', pasos: [], ritmo: 2.2, color: '#38BDF8', fundido: 0.6},
  espacio: {...ESPACIO_POR_DEFECTO},
  detalle: {pieza: 'f-15', color: '#C74227', modo: 'heroe', cielo: 'nubes', giro: 24, entrada: 1.4, salida: 1.2, fundido: 0},
};

const NOMBRE_POR_DEFECTO: Record<TipoElemento, string> = {
  pais: 'País', ruta: 'Ruta', pin: 'Pin', texto: 'Texto', zona: 'Zona', titulo: 'Título', territorio: 'Territorio', columna: 'Columna',
  recorte: 'Recorte', grafico: 'Gráfico', foco: 'Foco', trafico: 'Tráfico', situacion: 'Situación', cifra: 'Cifra', apagon: 'Apagón', capa: 'Capa',
  epoca: 'Época', frente: 'Frente', fecha: 'Fecha', leyenda: 'Leyenda', ataque: 'Ataque', detalle: 'Plano de detalle', personaje: 'Personaje',
  esquema: 'Esquema', espacio: 'Viaje al espacio',
};

const esLonLat = (v: unknown): v is LonLat => Array.isArray(v) && v.length >= 2 && Number.isFinite(v[0]) && Number.isFinite(v[1]);
const numero = (v: unknown, defecto: number) => (typeof v === 'number' && Number.isFinite(v) ? v : defecto);

/**
 * Completa un elemento guardado: id, nombre, tiempos (desde ≥ 0, hasta > desde o null, fundido ≥ 0) y los campos de su
 * tipo que falten o no sean números válidos. Devuelve null si no se puede pintar: tipo desconocido o sin la geometría
 * que lo sitúa (punto, país o línea).
 */
export const normalizarElemento = (e: Partial<Elemento> & {tipo?: string}): Elemento | null => {
  // Misión espacial como elemento propio: {tipo: 'lanzamiento', modelo: 'starship', origen, fases, desde, hasta} es un
  // ataque en modo lanzamiento (la única pieza de lanzamiento es Starship).
  if (e && typeof e === 'object' && (e.tipo as string) === 'lanzamiento') {
    const {modelo: _m, ...resto} = e as Record<string, unknown>;
    e = {...resto, tipo: 'ataque', modo: 'lanzamiento'} as typeof e;
  }
  if (!e || typeof e !== 'object' || !e.tipo || !(e.tipo in DEFECTOS)) return null;
  const tipo = e.tipo as TipoElemento;
  if (tipo === 'capa') return normalizarCapa(e as Partial<ElemCapa> & {tipo: 'capa'});
  const q = e as Record<string, unknown>;
  // Lanzamiento sin destino: sale hacia el este con el rumbo de los vuelos desde Starbase (~97°).
  if (tipo === 'ataque' && q.modo === 'lanzamiento' && !Number.isFinite(q.duracion)) q.duracion = 64;
  if (tipo === 'ataque' && q.modo === 'lanzamiento' && esLonLat(q.origen) && !esLonLat(q.destino)) {
    const [lon, lat] = q.origen as LonLat;
    q.destino = [lon + 1, lat - 0.12];
  }
  if (['pin', 'texto', 'zona', 'columna'].includes(tipo) && !esLonLat(q.en)) return null;
  if (['pais', 'territorio', 'apagon'].includes(tipo) && (typeof q.iso !== 'string' || !q.iso)) return null;
  if (['ruta', 'trafico'].includes(tipo) && !(Array.isArray(q.puntos) && q.puntos.filter(esLonLat).length >= 2)) return null;
  if (tipo === 'recorte' && typeof q.imagen !== 'string') return null;
  // Ataque: sin origen y destino no hay vuelo (el impacto usa el destino; el lanzamiento, el origen y el rumbo).
  if (tipo === 'ataque' && !(esLonLat(q.origen) && esLonLat(q.destino))) return null;
  if (tipo === 'ataque' && !['balistico', 'crucero', 'interceptado', 'impacto', 'lanzamiento', 'cupula'].includes(q.modo as string)) {
    q.modo = 'balistico';
  }
  if (tipo === 'detalle') {
    if (typeof q.pieza !== 'string' || !q.pieza) q.pieza = typeof q.modelo === 'string' ? q.modelo : 'f-15';
    if (!['heroe', 'holograma', 'rayosx', 'ir'].includes(q.modo as string)) q.modo = 'heroe';
    if (!['nubes', 'atardecer', 'despejado'].includes(q.cielo as string)) q.cielo = 'nubes';
    if (q.en !== undefined && !esLonLat(q.en)) delete q.en;
  }
  if (tipo === 'espacio') Object.assign(q, normalizarEspacio(q as Partial<CamposEspacio>));
  if (tipo === 'epoca' && !Number.isFinite(q.anio)) return null; // sin año no hay fronteras que pintar
  if (tipo === 'personaje' && (typeof q.persona !== 'string' || !q.persona.trim())) return null;
  if (tipo === 'personaje' && q.en !== undefined && !esLonLat(q.en)) delete q.en;
  const def = DEFECTOS[tipo] as Record<string, unknown>;
  const n: Record<string, unknown> = {...q};
  for (const [k, v] of Object.entries(def)) {
    if (typeof v === 'number') n[k] = numero(q[k], v);
    else if (q[k] === undefined || q[k] === null) n[k] = Array.isArray(v) ? [...v] : v;
  }
  if (Array.isArray(q.puntos)) n.puntos = q.puntos.filter(esLonLat);
  n.id = typeof q.id === 'string' && q.id ? q.id : uid();
  n.nombre = typeof q.nombre === 'string' ? q.nombre : NOMBRE_POR_DEFECTO[tipo];
  n.desde = Math.max(0, numero(q.desde, 0));
  n.fundido = Math.max(0, n.fundido as number);
  const hasta = numero(q.hasta, NaN);
  n.hasta = Number.isFinite(hasta) && hasta > (n.desde as number) ? hasta : null;
  return n as Elemento;
};

/**
 * Objetivo de una toma de seguimiento: `seguir: 'starship' | 'propulsor'` o, como lo dice el chat,
 * `camara: 'seguir', objetivo: …` (también 'nave', 'super heavy', 'booster', 'pila'). Null si la toma no sigue a nada.
 */
export const objetivoSeguido = (k: Record<string, unknown>): ObjetivoSeguido | undefined => {
  const crudo = typeof k.seguir === 'string' ? k.seguir : k.seguir === true || k.camara === 'seguir' ? String(k.objetivo ?? 'starship') : null;
  if (!crudo) return undefined;
  const x = crudo.toLowerCase().replace(/[^a-z]/g, '');
  if (['propulsor', 'superheavy', 'booster', 'primeraetapa'].includes(x)) return 'propulsor';
  if (['starship', 'nave', 'pila', 'cohete', 'ship', 'segundaetapa', 'vehiculo'].includes(x)) return 'starship';
  return undefined;
};

/** Completa una toma de cámara guardada; null si no dice dónde mira (sin centro válido). */
export const normalizarToma = (k: Partial<Keyframe>, estilo: EstiloId): Keyframe | null => {
  if (!k || typeof k !== 'object') return null;
  const seguir = objetivoSeguido(k as Record<string, unknown>);
  // Una toma de seguimiento no necesita centro (sale del vehículo); se guarda uno de relleno.
  if (!esLonLat(k.centro) && !seguir) return null;
  const centro: LonLat = esLonLat(k.centro) ? [k.centro[0], k.centro[1]] : [0, 0];
  const curvas: Curva[] = ['suave', 'lineal', 'entrada', 'salida', 'crucero'];
  const {camara: _c, objetivo: _o, seguir: _s, ...resto} = k as Partial<Keyframe> & {camara?: unknown; objetivo?: unknown};
  return {
    ...resto,
    ...(seguir ? {seguir} : {}),
    id: typeof k.id === 'string' && k.id ? k.id : uid(),
    t: Math.max(0, numero(k.t, 0)),
    centro,
    zoom: numero(k.zoom, 4),
    rumbo: numero(k.rumbo, 0),
    // 58°: la inclinación de los planos del atlas (INCLINACION_POR_DEFECTO en src/camara.ts); 52° la cámara de
    // estrategia del estilo videojuego; en los demás, en planta.
    inclinacion: numero(k.inclinacion, estilo === 'atlas' ? 58 : estilo === 'videojuego' ? INCLINACION_VIDEOJUEGO : 0),
    curva: k.curva && curvas.includes(k.curva) ? k.curva : 'suave',
    vuelo: Boolean(k.vuelo),
    // Óptica del plano (rack_focus): solo valores con sentido.
    ...(Number.isFinite(k.foco) ? {foco: Math.min(0.95, Math.max(0.05, k.foco!))} : {foco: undefined}),
    ...(Number.isFinite(k.apertura) ? {apertura: Math.min(4, Math.max(1, k.apertura!))} : {apertura: undefined}),
    ...(typeof k.plano === 'string' && k.plano ? {plano: k.plano} : {plano: undefined}),
    ...(k.pulso === 'mano' || k.pulso === 'dron' ? {pulso: k.pulso} : {pulso: undefined}),
  };
};

export const normalizar = (p: Partial<Proyecto>): Proyecto => {
  const base = proyectoNuevo();
  // Un solo «Hiperreal» (luz + agua + textura): el antiguo atlas con acabado hiperreal pasa al estilo hiperreal, y el estilo
  // hiperreal lleva siempre su acabado (luz suiza, etalonaje y grano por fotograma de src/overlay.ts).
  const acabadoViejo = p.estilo === 'atlas' && p.opciones?.acabado === 'hiperreal';
  const estilo: EstiloId = acabadoViejo ? 'hiperreal' : p.estilo ?? base.estilo;
  if (acabadoViejo || estilo === 'hiperreal') p = {...p, estilo, opciones: {...(p.opciones ?? {}), acabado: 'hiperreal'} as OpcionesEstilo};
  else if (p.opciones?.acabado === 'hiperreal') p = {...p, opciones: {...p.opciones, acabado: 'atlas'} as OpcionesEstilo};
  const n = {
    ...base,
    ...p,
    opciones: {...base.opciones, ...(p.opciones ?? {})},
    // Tomas y elementos: se completan los campos que falten y se descartan los que no se pueden pintar.
    camara: (Array.isArray(p.camara) ? p.camara : []).map((k) => normalizarToma(k, estilo)).filter((k): k is Keyframe => Boolean(k)),
    elementos: (Array.isArray(p.elementos) ? p.elementos : []).map(normalizarElemento).filter((e): e is Elemento => Boolean(e)),
    id: p.id && /^[a-z0-9-]{4,40}$/.test(p.id) ? p.id : base.id,
    creado: p.creado ?? base.creado,
    esquema: ESQUEMA,
  } as Proyecto;
  for (const k of ['ancho', 'alto', 'fps', 'duracion'] as const) {
    if (!(Number.isFinite(n[k]) && n[k] > 0)) n[k] = base[k];
  }
  // Año de los ferrocarriles 1800–2000: sin año válido no hay filtro común (cada capa enseña todo lo suyo).
  if (n.anioFerro && !Number.isFinite(n.anioFerro.anio)) delete n.anioFerro;
  if (n.anioInternet && !Number.isFinite(n.anioInternet.anio)) delete n.anioInternet;
  // Migración (esquema 1 → 2): el atlas venía con etalonaje 0,35–0,5, que le quitaba un 24–34 % de saturación y
  // levantaba los negros. Solo una vez: si después alguien lo sube a mano, se respeta.
  if ((p.esquema ?? 1) < 2 && n.estilo === 'atlas' && n.opciones.etalonaje > 0) n.opciones.etalonaje = 0;
  return n;
};

/**
 * Opciones con las que se construye el estilo del mapa (src/estilos.ts): las del proyecto y, si no dice nada del plano de
 * ciudad, el plano de ciudad automático. A escala urbana la ciudad se ve SIEMPRE, en cualquier estilo y proyecto: la
 * mancha urbana de Natural Earth desde z7,5 y el plano de OpenStreetMap (calles, agua, parques, edificios y nombres)
 * desde z10,4. Antes el plano solo salía si se encendía a mano o desde la pestaña Ciudades, y una misión de Starship
 * desde Bogotá a z12 enseñaba solo el relieve sepia, sin ciudad (09-11). No cuesta nada a escala de país: MapLibre no
 * pide teselas de una capa por debajo de su minzoom. `ciudad: false` explícito lo apaga. Los mapas de época no lo
 * llevan (las calles de hoy no van en 1815 ni en un campo de batalla con su suelo real).
 */
/** ¿El proyecto lanza un cohete (misión de Starship u otro vehículo)? */
export const esLanzamiento = (p: Pick<Proyecto, 'elementos'>) =>
  p.elementos.some((e) => !e.oculto && e.tipo === 'ataque' && (e as {modo?: string}).modo === 'lanzamiento');
export const esMapaDeEpoca = (p: Pick<Proyecto, 'epoca' | 'opciones' | 'elementos'>) =>
  p.epoca != null || Boolean(p.opciones.politicaEpoca || p.opciones.capaHistorica || p.opciones.suelo) ||
  p.elementos.some((e) => e.tipo === 'epoca' && !e.oculto);
export const opcionesDeEstilo = (p: Pick<Proyecto, 'epoca' | 'opciones' | 'elementos'> & Partial<Pick<Proyecto, 'camara'>>): OpcionesEstilo => {
  const epoca = esMapaDeEpoca(p);
  const lat = p.camara?.[0]?.centro?.[1];
  // Lanzamientos (Starship…): el plano de ciudad sigue (una ciudad real en cuadro se ve urbana: cazador SIN_CIUDAD), pero
  // sin suelo opaco ni rótulos de calle (src/ciudad2d.ts, `lanzamiento`): el beige plano y «Arboletes-Turbo» torcido
  // tapaban el terreno real de la plataforma (crítico del 11-11, PC del usuario).
  const lanzamiento = esLanzamiento(p);
  return {...p.opciones, ciudad: p.opciones.ciudad ?? !epoca, ...(lanzamiento ? {planoLanzamiento: true} : {}), manchaUrbana: p.opciones.manchaUrbana ?? !epoca,
    ...(p.opciones.solLat === undefined && Number.isFinite(lat) ? {solLat: lat} : {})};
};
/**
 * Línea de fuente con «© OpenStreetMap contributors» cuando el plano de ciudad automático (opcionesDeEstilo) llega a
 * verse: alguna toma a z ≥ 10,4 (donde entra el plano) o una cámara de seguimiento (despegue a z12). ODbL pide la
 * atribución en la imagen; con el plano encendido a mano ya la pone quien lo enciende.
 */
export const conCreditoCiudad = <P extends Pick<Proyecto, 'epoca' | 'opciones' | 'elementos' | 'camara' | 'fuente' | 'estilo'>>(p: P): P => {
  if (p.opciones.ciudad !== undefined || p.estilo === 'calles' || p.estilo === 'satelite' || /openstreetmap/i.test(p.fuente ?? '')) return p;
  // 7,5: desde ahí entran los ríos y lagos de OSM (src/ciudad2d.ts, plano-agua-interior).
  if (!opcionesDeEstilo(p).ciudad || !p.camara.some((k) => k.seguir || k.zoom >= 7.5)) return p;
  return {...p, fuente: [p.fuente, '© OpenStreetMap contributors'].filter(Boolean).join(' · ')};
};
