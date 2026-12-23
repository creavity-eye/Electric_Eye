import type {
  ExpressionSpecification,
  LayerSpecification,
  SourceSpecification,
  SymbolLayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import type {EstiloId, OpcionesEstilo, PresetEstilo} from './proyecto';
import {mezclaEscalones} from './geo';
import {FUENTE_GEBCO, ID_GEBCO_DATOS, ID_GEBCO_TIERRA, SOL} from './agua-viva';
import {TINTAS_MAR, tintasMar} from './tintas-mar';
import {solMapa} from './sol-mapa';
import {CATALOGO_ESTILOS} from '../servidor/catalogo-estilos.mjs';
import {ALTO_REFERENCIA, anchoReferencia} from './camara';
import {integrarCiudad, type ParamsCiudad} from './ciudad2d';
import {arbolesDeAspecto, capasCiudad3d, FUENTE_CIUDAD, FUENTE_TIERRA_OSM, fuenteCiudad, fuenteTierraOsm, luzCiudad, sueloRecortado} from './ciudad3d';
import {configurarArboles} from './arboles3d';
import {configurarEdificios} from './ciudad-edificios3d';
import {configurarVida} from './ciudad-vida3d';
import {prepararHitos} from './hitos3d';
import {AJUSTES_COBERTURA, integrarCobertura, reubicarCobertura} from './cobertura-suelo';
import {brilloBlackMarble, capasLucesCiudad, capasLuna, conLuces, esNoche, FUENTE_LUZ_URBANA, LADO_LUZ_URBANA, opacidadBlackMarble, opacidadCiudadesNE, productoRampas, rutaLuzUrbana} from './luces-noche';

// ── Fuentes externas (gratuitas, sin clave). Cada una con su atribución. ──────────
/** Filtro: el elemento trae texto que pintar (una cartela, chip o placa sin texto sería un cuadro vacío). */
const CON_TEXTO: ExpressionSpecification = ['>', ['length', ['to-string', ['coalesce', ['get', 'texto'], '']]], 0];

export const FUENTES = {
  // Elevación Terrarium (Mapzen/Joerd) en AWS Open Data. Sin clave.
  terreno: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  // Sentinel-2 cloudless 2016 de EOX: CC BY 4.0 (uso comercial permitido con atribución).
  satelite: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
  // Tierra de noche: mosaico Black Marble (VIIRS) de la NASA servido por GIBS, sin clave. Se prueban varias
  // direcciones (el servicio ha cambiado de nombres) y se usa la primera que responde.
  luces: [
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlackMarble_2016/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg',
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
    'https://gitc.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
  ],
  // OpenFreeMap: teselas vectoriales de OpenStreetMap, gratis y sin clave.
  calles: 'https://tiles.openfreemap.org/styles/liberty',
};

export const ATRIBUCION = {
  ne: 'Natural Earth',
  terreno: 'Relieve: Mapzen/Joerd, AWS Terrain Tiles',
  satelite: 'Sentinel-2 cloudless 2016 by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)',
  calles: '© OpenMapTiles © OpenStreetMap contributors · OpenFreeMap',
  luces: 'Luces nocturnas: NASA Black Marble 2016 (VIIRS), NASA GIBS · ciudades: Natural Earth',
  hipsometrico: 'Tintas hipsométricas: Natural Earth II (Tom Patterson), dominio público',
  tierra: 'Imagen: NASA Blue Marble Next Generation (2004), NASA GIBS',
  nocheDramatica: 'Luces nocturnas: NASA Black Marble 2016 (VIIRS), NASA GIBS',
  coberturas: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0)',
  grabado: 'Relieve grabado: AWS Terrain Tiles (Mapzen/Joerd) · costas: Natural Earth',
  copernicus: 'Relieve: Copernicus GLO-30 DEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA · AWS Terrain Tiles',
  gebco: 'Batimetría: GEBCO_2025 Grid (GEBCO Compilation Group 2025), dominio público',
  hiperreal: 'Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), CC BY 4.0',
};

/** Primera dirección del Black Marble que responde en este ordenador (o null sin conexión). */
let urlLuces: Promise<string | null> | null = null;
const buscarLuces = () => {
  urlLuces ??= (async () => {
    for (const u of FUENTES.luces) {
      try {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 5000);
        const r = await fetch(u.replace('{z}', '2').replace('{y}', '1').replace('{x}', '2'), {signal: c.signal});
        clearTimeout(t);
        if (r.ok && (r.headers.get('content-type') ?? '').startsWith('image/')) return u;
      } catch {
        /* siguiente dirección */
      }
    }
    return null;
  })();
  return urlLuces;
};

export type Paleta = {
  espacio: string;
  oceano: string;
  tierra: string;
  frontera: string;
  costa: string;
  provincia: string;
  rio: string;
  lago: string;
  etiquetaPais: string;
  haloPais: string;
  ciudad: string;
  ciudadTexto: string;
  haloCiudad: string;
  mar: string;
  sombra: string;
  luz: string;
  intensidadRelieve: number;
  politico: string[];
  acento: string;
};

export const PALETAS: Record<EstiloId, Paleta> = {
  // Atlas 3D: colores medidos en los fotogramas de CaspianReport (parches de 9×9 en llano, sin viñeta).
  // Crema #F5E2D1; plataforma marina, lagos y ríos #C6D1CB (es la crema multiplicada por 0,81/0,92/0,97);
  // fronteras negras al 10 % (oscurecen ×0,90); rótulos negros sin halo; punto de ciudad amarillo limón.
  atlas: {
    espacio: '#E8DCCB', oceano: '#C6D1CB', tierra: '#F5E2D1', frontera: 'rgba(0,0,0,0.10)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(120,104,90,0.35)', rio: '#C6D1CB', lago: '#C6D1CB',
    etiquetaPais: '#000000', haloPais: 'rgba(0,0,0,0)', ciudad: '#FAFF0A', ciudadTexto: '#0D0D0D',
    haloCiudad: 'rgba(0,0,0,0)', mar: '#4F7F88', sombra: '#6A5A4C', luz: '#FFFDF8', intensidadRelieve: 0.55,
    politico: ['#F5E2D1'],
    acento: '#E29D64',
  },
  // Papel de escritorio: crema, azul grisáceo, tinta marrón. El registro documental.
  documental: {
    espacio: '#E8DFCB', oceano: '#AFC3C3', tierra: '#EFE6D1', frontera: '#5E5242', costa: '#6E6250',
    provincia: 'rgba(94,82,66,0.35)', rio: '#8EA9AC', lago: '#AFC3C3',
    etiquetaPais: '#3B3226', haloPais: 'rgba(239,230,209,0.85)', ciudad: '#2B241B', ciudadTexto: '#2B241B',
    haloCiudad: 'rgba(239,230,209,0.9)', mar: '#5F7C80', sombra: '#5A4B36', luz: '#FFFFFF', intensidadRelieve: 0.35,
    politico: ['#E9D9B6', '#DCCBA6', '#E6D3C0', '#D8D2B0', '#E3DCC2', '#D9C9B0', '#E8DCC8'],
    acento: '#9E1B32',
  },
  // Geopolítico: mar azul profundo, tierra con relieve marcado, etiquetas blancas.
  geopolitico: {
    espacio: '#0B121B', oceano: '#1E3248', tierra: '#B3AB8C', frontera: '#F4EFE3', costa: '#132235',
    provincia: 'rgba(244,239,227,0.35)', rio: '#4D6E8C', lago: '#1E3248',
    etiquetaPais: '#FFFFFF', haloPais: 'rgba(15,22,32,0.75)', ciudad: '#F2C230', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(15,22,32,0.8)', mar: '#8FB0CF', sombra: '#2B2416', luz: '#FFF8E8', intensidadRelieve: 0.6,
    politico: ['#B9A97F', '#A9AE86', '#BFA58D', '#9FA78D', '#B4B08A', '#AE9D7E', '#C1B193'],
    acento: '#E0402B',
  },
  // Realista: color por altitud (verde → ocre → roca → nieve) y batimetría, sobre relieve fuerte.
  realista: {
    espacio: '#070B12', oceano: '#2C5A7C', tierra: '#6E8A55', frontera: 'rgba(255,250,235,0.9)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(255,250,235,0.4)', rio: '#4F87AE', lago: '#3E7398',
    etiquetaPais: '#FFFFFF', haloPais: 'rgba(10,16,24,0.75)', ciudad: '#F2C230', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(10,16,24,0.8)', mar: '#CFE3F2', sombra: '#1E1A14', luz: '#FFFDF5', intensidadRelieve: 0.75,
    politico: ['rgba(0,0,0,0)'],
    acento: '#E0402B',
  },
  // Noche: Warm Black de MacroWise, acentos en oro.
  noche: {
    espacio: '#0F0F0D', oceano: '#161614', tierra: '#2A2924', frontera: '#5A574D', costa: '#3A3832',
    provincia: 'rgba(255,255,255,0.08)', rio: '#2F3A3E', lago: '#161614',
    etiquetaPais: '#D8D3C4', haloPais: 'rgba(15,15,13,0.8)', ciudad: '#C9A84C', ciudadTexto: '#E9E4D6',
    haloCiudad: 'rgba(15,15,13,0.85)', mar: '#5E5B52', sombra: '#000000', luz: '#6B675C', intensidadRelieve: 0.4,
    politico: ['#34332C', '#2F2E28', '#3A382F', '#2C2B26', '#36342D', '#31302A', '#3B3931'],
    acento: '#C9A84C',
  },
  // Tierra de noche: negro azulado y las luces de las ciudades en ámbar.
  luces: {
    espacio: '#020308', oceano: '#03060C', tierra: '#090C13', frontera: 'rgba(125,145,175,0.35)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(125,145,175,0.12)', rio: 'rgba(0,0,0,0)', lago: '#03060C',
    etiquetaPais: '#C9D2E3', haloPais: 'rgba(2,3,8,0.85)', ciudad: '#FFD27A', ciudadTexto: '#E9EDF5',
    haloCiudad: 'rgba(2,3,8,0.85)', mar: '#5C6B86', sombra: '#000000', luz: '#3A4256', intensidadRelieve: 0.15,
    politico: ['rgba(0,0,0,0)'],
    acento: '#FFB347',
  },
  // Minimal: limpio, tipo explicador.
  // Agua de Positron real (OpenFreeMap, rgb(194, 200, 202), 16-11): con #DDE3E8 el agua de Nueva York y Marsella a z10 salía
  // tan clara o más que la tierra sombreada (−0,09…0,00 de luminancia), y en Positron, Bright, National Geographic y el relieve
  // de Esri la tierra va 0,09–0,17 por encima del agua (execution/referentes_contraste.py): sin eso no se lee la costa.
  minimal: {
    espacio: '#F4F2EE', oceano: '#C2C8CA', tierra: '#FFFFFF', frontera: '#B8BCC2', costa: '#B3BABE',
    provincia: 'rgba(0,0,0,0.08)', rio: '#B9C1C6', lago: '#C2C8CA',
    etiquetaPais: '#4A4F57', haloPais: 'rgba(255,255,255,0.9)', ciudad: '#2E3238', ciudadTexto: '#2E3238',
    haloCiudad: 'rgba(255,255,255,0.9)', mar: '#8A99A8', sombra: '#5A6470', luz: '#FFFFFF', intensidadRelieve: 0.2,
    politico: ['#F3F0E8', '#EEF1F4', '#F1EEF3', '#EEF3EF', '#F4F1EC', '#EFEFF1', '#F2EFEA'],
    acento: '#E0402B',
  },
  satelite: {
    espacio: '#05070A', oceano: '#0B1A2A', tierra: '#3A4A35', frontera: 'rgba(255,255,255,0.85)', costa: 'rgba(255,255,255,0)',
    provincia: 'rgba(255,255,255,0.35)', rio: 'rgba(0,0,0,0)', lago: 'rgba(0,0,0,0)',
    etiquetaPais: '#FFFFFF', haloPais: 'rgba(0,0,0,0.7)', ciudad: '#FFFFFF', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(0,0,0,0.75)', mar: '#BFD6EA', sombra: '#000000', luz: '#FFFFFF', intensidadRelieve: 0.25,
    politico: ['rgba(0,0,0,0)'],
    acento: '#FF4A2E',
  },
  // Hipsométrico clásico: tintas de atlas (Natural Earth II) con su sombreado y el fondo del mar. Rótulos de tinta
  // oscura con halo crema: sobre los verdes de llanura y los ocres de meseta se leen igual (como el documental).
  hipsometrico: {
    espacio: '#0E1A24', oceano: '#9FC1D3', tierra: '#A9B98A', frontera: 'rgba(60,48,36,0.75)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(60,48,36,0.3)', rio: '#6F9DB8', lago: '#9FC1D3',
    etiquetaPais: '#2A2219', haloPais: 'rgba(246,241,226,0.88)', ciudad: '#2A2219', ciudadTexto: '#2A2219',
    haloCiudad: 'rgba(246,241,226,0.9)', mar: '#3F6A86', sombra: '#3A2C1E', luz: '#FFFFFF', intensidadRelieve: 0.35,
    politico: ['rgba(0,0,0,0)'],
    acento: '#B3261E',
  },
  // Tierra real: Blue Marble sin nubes, relieve suave encima y el mar en degradado de profundidad (azul noche).
  tierra: {
    espacio: '#03060B', oceano: '#0E2C4A', tierra: '#4A5A3A', frontera: 'rgba(255,255,255,0.8)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(255,255,255,0.3)', rio: 'rgba(0,0,0,0)', lago: '#123A5C',
    etiquetaPais: '#FFFFFF', haloPais: 'rgba(0,0,0,0.72)', ciudad: '#FFFFFF', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(0,0,0,0.75)', mar: '#A9C6E0', sombra: '#000000', luz: '#FFFFFF', intensidadRelieve: 0.3,
    politico: ['rgba(0,0,0,0)'],
    acento: '#FF4A2E',
  },
  // Hiperreal: la paleta de Tierra real (la imagen trae tierra y mar).
  hiperreal: {
    espacio: '#03060B', oceano: '#0E2C4A', tierra: '#4A5A3A', frontera: 'rgba(255,255,255,0.8)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(255,255,255,0.3)', rio: 'rgba(0,0,0,0)', lago: '#123A5C',
    etiquetaPais: '#F6EEDD', haloPais: 'rgba(18,14,8,0.78)', ciudad: '#FFFFFF', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(0,0,0,0.75)', mar: '#BCD6EC', sombra: '#000000', luz: '#FFFFFF', intensidadRelieve: 0.3,
    politico: ['rgba(0,0,0,0)'],
    acento: '#FF4A2E',
  },
  // Noche dramática: relieve gris azulado, mar casi negro con la batimetría apenas insinuada y las luces de la NASA.
  'noche-dramatica': {
    espacio: '#010204', oceano: '#04070C', tierra: '#232C38', frontera: 'rgba(150,170,200,0.45)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(150,170,200,0.15)', rio: 'rgba(0,0,0,0)', lago: '#05090F',
    etiquetaPais: '#DCE3EE', haloPais: 'rgba(1,2,6,0.88)', ciudad: '#FFD27A', ciudadTexto: '#EEF2F8',
    haloCiudad: 'rgba(1,2,6,0.88)', mar: '#6A7A94', sombra: '#000000', luz: '#9AA8BE', intensidadRelieve: 0.5,
    politico: ['rgba(0,0,0,0)'],
    acento: '#FFB347',
  },
  // Coberturas del suelo: ESA WorldCover con paleta propia (bosque musgo, cultivo trigo, desierto arena) sobre mar azul
  // noche; rótulos blancos con halo oscuro, que se leen sobre la arena y sobre el bosque.
  coberturas: {
    espacio: '#0B1220', oceano: '#24344D', tierra: '#C4BE76', frontera: 'rgba(30,30,30,0.6)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(30,30,30,0.25)', rio: 'rgba(0,0,0,0)', lago: '#24344D',
    etiquetaPais: '#FFFFFF', haloPais: 'rgba(14,20,30,0.82)', ciudad: '#FFFFFF', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(14,20,30,0.85)', mar: '#9FB4D2', sombra: '#000000', luz: '#FFFFFF', intensidadRelieve: 0.4,
    politico: ['rgba(0,0,0,0)'],
    acento: '#E2462F',
  },
  // Grabado / papel antiguo: papel marfil, relieve a normales en sepia, costa de buril y el mar con líneas de agua.
  grabado: {
    espacio: '#CDBE9C', oceano: '#D6C7A4', tierra: '#EEE3C8', frontera: 'rgba(74,48,28,0.7)', costa: 'rgba(74,48,28,0.9)',
    provincia: 'rgba(74,48,28,0.3)', rio: '#6E5A44', lago: '#D6C7A4',
    etiquetaPais: '#3A2716', haloPais: 'rgba(238,227,200,0.9)', ciudad: '#3A2716', ciudadTexto: '#3A2716',
    haloCiudad: 'rgba(238,227,200,0.92)', mar: '#5C4A36', sombra: '#4A301C', luz: '#FFF8E8', intensidadRelieve: 0.3,
    politico: ['rgba(0,0,0,0)'],
    acento: '#9E2A1C',
  },
  // Videojuego (estrategia en tiempo real): mar turquesa de juego, hierba saturada, roca cálida y rótulos blancos
  // gruesos con halo negro, legibles sobre cualquier relieve. Acento oro de interfaz de juego.
  videojuego: {
    espacio: '#9CC3E6', oceano: '#1F7FA6', tierra: '#6FA04A', frontera: 'rgba(255,236,170,0.95)', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(255,236,170,0.35)', rio: '#3FA4D0', lago: '#2A8DB8',
    etiquetaPais: '#FFFFFF', haloPais: 'rgba(8,12,6,0.9)', ciudad: '#FFD24A', ciudadTexto: '#FFFFFF',
    haloCiudad: 'rgba(8,12,6,0.9)', mar: '#D8F3FF', sombra: '#1C2410', luz: '#FFF4DA', intensidadRelieve: 0.8,
    politico: ['rgba(0,0,0,0)'],
    acento: '#FFB020',
  },
  calles: {
    espacio: '#E9E6DF', oceano: '#A0C8F0', tierra: '#F8F4F0', frontera: '#8C7FA6', costa: 'rgba(0,0,0,0)',
    provincia: 'rgba(140,127,166,0.4)', rio: 'rgba(0,0,0,0)', lago: 'rgba(0,0,0,0)',
    etiquetaPais: '#334', haloPais: 'rgba(255,255,255,0.9)', ciudad: '#333', ciudadTexto: '#333',
    haloCiudad: 'rgba(255,255,255,0.9)', mar: '#5D80A6', sombra: '#473B24', luz: '#FFFFFF', intensidadRelieve: 0.25,
    politico: ['rgba(0,0,0,0)'],
    acento: '#E0402B',
  },
};

export const NOMBRES_ESTILO = Object.fromEntries(CATALOGO_ESTILOS.map((e) => [e.id, e.es])) as Record<EstiloId, string>; // servidor/catalogo-estilos.mjs

/** Estilos de imagen fija (relieve/<estilo>, scripts/generar-teselas-estilos.py y generar-coberturas/grabado.py): sin fronteras salvo que las pida un elemento. */
export const ESTILOS_IMAGEN: EstiloId[] = ['hipsometrico', 'tierra', 'noche-dramatica', 'coberturas', 'grabado', 'hiperreal'];
const esImagen = (id: EstiloId) => ESTILOS_IMAGEN.includes(id);

/** Paleta efectiva: la del estilo base con lo que sobrescriba el preset. */
export const paletaDe = (id: EstiloId, preset?: PresetEstilo | null): Paleta =>
  preset && preset.base === id ? ({...PALETAS[id], ...(preset.paleta ?? {})} as Paleta) : PALETAS[id];

const abs = (ruta: string) => new URL(ruta, document.baseURI).href;

export const FUENTE_MEDIA = ['Noto Sans Medium'];
/** Letra de los rótulos en placa (la de las demás placas del vídeo). */
export const FUENTE_PLACA = ['Inter SemiBold'];
export const FUENTE_PLACA_CURSIVA = ['Inter SemiBold Italic'];
export const FUENTE_REGULAR = ['Noto Sans Regular'];
export const FUENTE_CURSIVA = ['Noto Sans Italic'];
// Serifas generadas con scripts/generar-glifos.py (Cinzel, EB Garamond y Tinos, OFL).
export const FUENTE_ROMANA = ['Cinzel Bold'];
export const FUENTE_SERIFA = ['EB Garamond Medium'];
export const FUENTE_SERIFA_CURSIVA = ['EB Garamond Italic'];
// Atlas: Times en negrita (países) y negrita cursiva (ciudades), como en CaspianReport. Tinos es la Times abierta
// (misma métrica que Times New Roman). Una sola fuente por pila: el servidor de glifos no combina pilas.
export const FUENTE_TIMES = ['Tinos Bold'];
export const FUENTE_TIMES_CURSIVA = ['Tinos Bold Italic'];

/**
 * Juegos de letra de los rótulos de la pieza (textos libres y cartelas de papel): opciones.tipografia. `escala` iguala
 * el ancho de la Tinos (medido con «EE. UU. BOMBARDEA IRÁN 1.900 km»), para que los encuadres de la galería no se
 * descoloquen al cambiar de juego. Glifos en public/fonts (scripts/generar-glifos.py).
 */
export type TipografiaId = 'clasica' | 'editorial' | 'moderna' | 'tecnologia';
export type Tipografia = {nombre: string; recta: string[]; cursiva: string[]; escala: number};
// Elegidas entre 15 candidatas OFL con fotogramas reales (docs/img/tipografias-muestra.jpg): mayúsculas espaciadas,
// tumbadas sobre el relieve, en blanco sobre el naranja de Irán y el carmesí soviético. Las anchas (Libre Caslon,
// Libre Baskerville, Spectral, Montserrat) partían «EE. UU. BOMBARDEA» en dos líneas; las finas (Rajdhani, Playfair)
// se deshacían a 16 px.
export const TIPOGRAFIAS: Record<TipografiaId, Tipografia> = {
  // Times del atlas (CaspianReport): historia, guerras, épocas. La de siempre.
  clasica: {nombre: 'Clásica (Times)', recta: FUENTE_TIMES, cursiva: FUENTE_TIMES_CURSIVA, escala: 1},
  // Serifa de revista, más abierta y nítida que la Times: política, sociedad, reportaje.
  editorial: {nombre: 'Editorial (Source Serif)', recta: ['Source Serif 4 SemiBold'], cursiva: ['Source Serif 4 SemiBold Italic'], escala: 1},
  // Palo limpio (la Inter de las leyendas): economía, comercio, energía, actualidad. Un 3 % más ancha que la Tinos.
  moderna: {nombre: 'Moderna (Inter)', recta: ['Inter SemiBold'], cursiva: ['Inter SemiBold Italic'], escala: 0.97},
  // Palo geométrico: tecnología, IA, chips, espacio. Sin cursiva: la variante va en Medium.
  tecnologia: {nombre: 'Tecnología (Space Grotesk)', recta: ['Space Grotesk SemiBold'], cursiva: ['Space Grotesk Medium'], escala: 1},
};
/** Juego de letra de los rótulos de la pieza; null si el proyecto no elige (cada estilo pone el suyo). */
export const tipografiaDe = (o: Partial<OpcionesEstilo>): Tipografia | null => {
  const t = o.tipografia;
  return t && t in TIPOGRAFIAS ? TIPOGRAFIAS[t as TipografiaId] : null;
};

/**
 * Colores que da la elección de estilo a los elementos nuevos (bandos), medidos en la referencia. `neutro` y
 * `tercero` son el gris de Laos; `neutral` (alias `neutral_claro` en el MCP), la crema grisácea de Camboya.
 */
export const BANDOS: Record<string, string> = {adversario: '#E29D64', aliado: '#679759', bloque: '#DD2736',
  neutro: '#9A9084', tercero: '#9A9084', neutral: '#D2C3B4',
  // Comunistas frente a Occidente (Guerra Fría): rojos y azules con variaciones (servidor/direccion.mjs).
  comunista: '#9E1B32', comunista_aliado: '#C8424F', comunista_esfera: '#E3A1A3',
  occidente: '#1F4B8E', occidente_aliado: '#4F7DBA', occidente_esfera: '#A9C2E3'};

const nombre = (o: OpcionesEstilo): ExpressionSpecification =>
  o.idioma === 'es'
    ? ['coalesce', ['get', 'nombre'], ['get', 'nombre_en'], '']
    : ['coalesce', ['get', 'nombre_en'], ['get', 'nombre'], ''];

/** Abreviaturas de atlas para los nombres de país más largos (solo en español: los ingleses ya vienen cortos). */
export const CORTOS_ES: Record<string, string> = {
  COD: 'RD del Congo', CAF: 'Rep. Centroafricana', COG: 'Rep. del Congo', ARE: 'EAU', CYN: 'Chipre del Norte',
  FSM: 'Micronesia', VCT: 'San Vicente', KNA: 'San Cristóbal', BIH: 'Bosnia', DOM: 'Rep. Dominicana',
};
const nombreCorto = (o: OpcionesEstilo): ExpressionSpecification => o.idioma === 'es'
  ? ['match', ['get', 'iso'], ...Object.entries(CORTOS_ES).flat(), nombre(o)] as unknown as ExpressionSpecification
  : nombre(o);

/** Fuentes de datos propias del portal (Natural Earth local + capas del proyecto). */
const fuentesBase = (): Record<string, SourceSpecification> => ({
  'ne-paises': {type: 'geojson', data: abs('data/paises.geojson'), promoteId: 'iso', tolerance: 0.1},
  // Mar en terrazas por profundidad (scripts/preparar-batimetria.py) y fronteras solo en tierra (sin costa).
  // Tolerancia 0,1: con 0,4 la simplificación de la tesela hacía que islas-agujero cruzaran su costa (z3 en el Caribe)
  // y earcut pintaba terrazas falsas. Los datos ya vienen simplificados (~5 km) y en celdas de 5°: apenas pesa más.
  'ne-batimetria': {type: 'geojson', data: abs('data/batimetria.geojson'), tolerance: 0.1},
  'ne-fronteras': {type: 'geojson', data: abs('data/fronteras-tierra.geojson'), tolerance: 0.3},
  // Relieve fijo (scripts/generar-relieve.py): una imagen de atlas que solo se escala. El sombreado en vivo cambiaba
  // de nivel de detalle al acercar la cámara y la tierra "hervía".
  'relieve-fijo': {type: 'raster', tiles: [abs('relieve/') + '{z}/{x}/{y}.webp'], tileSize: 256, minzoom: 0, maxzoom: 7,
    attribution: ATRIBUCION.terreno},
  // Teselas fijas de los estilos de imagen (niveles 0–6; más cerca se escalan).
  'img-hipsometrico': {type: 'raster', tiles: [abs('relieve/hipsometrico/') + '{z}/{x}/{y}.webp'], tileSize: 256, maxzoom: 6,
    attribution: ATRIBUCION.hipsometrico},
  'img-tierra': {type: 'raster', tiles: [abs('relieve/tierra/') + '{z}/{x}/{y}.webp'], tileSize: 256, maxzoom: 6,
    attribution: ATRIBUCION.tierra},
  'img-coberturas': {type: 'raster', tiles: [abs('relieve/coberturas/') + '{z}/{x}/{y}.webp'], tileSize: 256, maxzoom: 7,
    attribution: ATRIBUCION.coberturas},
  // Hasta z6 (16-11): con z5, a z7 (el «z6» de un vídeo a 1080) los trazos salían ampliados ×4, comas de 9 px en sello.
  'img-grabado': {type: 'raster', tiles: [abs('relieve/grabado/') + '{z}/{x}/{y}.webp'], tileSize: 256, maxzoom: 6,
    attribution: ATRIBUCION.grabado},
  // Hiperreal (servidor/hiperreal-teselas.mjs): EOX 2016 desde la caché local, que el servidor llena bajo demanda (o
  // scripts/hiperreal/preparar-textura.py, sin red). Base mundial hasta z5 (se escala) y detalle z6–12; sin red y sin
  // caché, la tesela de detalle sale transparente y debajo asoma la base.
  'img-hiperreal-base': {type: 'raster', tiles: [abs('hiperreal/') + '{z}/{x}/{y}.jpg'], tileSize: 256, maxzoom: 5,
    attribution: ATRIBUCION.hiperreal},
  // Hasta z14 (≈ 10 m/px, la resolución nativa de Sentinel-2): a z12 el despegue salía blando.
  'img-hiperreal': {type: 'raster', tiles: [abs('hiperreal/') + '{z}/{x}/{y}.jpg'], tileSize: 256, minzoom: 6, maxzoom: 14,
    attribution: ATRIBUCION.hiperreal},
  'img-luces': {type: 'raster', tiles: [abs('relieve/luces-noche/') + '{z}/{x}/{y}.webp'], tileSize: 256, maxzoom: 6,
    attribution: ATRIBUCION.nocheDramatica},
  // Una sola tesela para todo el mundo (z0, sobreescalada): los rótulos de país compiten por el sitio en el orden de
  // symbol-sort-key solo dentro de una tesela, y el ecuador (o cualquier borde de tesela) partía África en dos: el
  // CONGO perdía contra GABÓN o KENIA, colocados antes en la tesela de al lado. Son ~250 puntos: no pesa.
  // promoteId: cada rótulo lleva el estado 'borde' (capas.ts lo apaga si se saldría del cuadro).
  'ne-etiquetas': {type: 'geojson', data: abs('data/paises-etiquetas.geojson'), maxzoom: 0, promoteId: 'iso'},
  'ne-ciudades': {type: 'geojson', data: abs('data/ciudades.geojson'), generateId: true},
  'ne-rios': {type: 'geojson', data: abs('data/rios.geojson'), tolerance: 0.5},
  // Cada lago lleva el iso del país en el que cae (scripts/lagos-por-pais.py): el resaltado del país le pone estado.
  'ne-lagos': {type: 'geojson', data: abs('data/lagos.geojson'), promoteId: 'iso'},
  'ne-mares': {type: 'geojson', data: abs('data/mares-etiquetas.geojson')},
  'ne-provincias': {type: 'geojson', data: abs('data/provincias-lineas.geojson'), tolerance: 0.5},
  'mm-zonas': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-rutas': {type: 'geojson', data: {type: 'FeatureCollection', features: []}, lineMetrics: true},
  'mm-flechas': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-flechas3d': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-ataques': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-moviles': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-foco': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-tramas': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-carriles': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-pins': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-textos': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-guias': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-borrador': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-territorios': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-columnas': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
  'mm-apagones': {type: 'geojson', data: {type: 'FeatureCollection', features: []}},
});

/** Uniones redondas en los bordes (la costa dentada no forma picos). ?antes=1 vuelve a las de antes (solo pruebas). */
const UNIONES = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('antes') === '1'
  ? {} : {'line-join': 'round', 'line-cap': 'round'}) as {'line-join'?: 'round'; 'line-cap'?: 'round'};

const fuentesRelieve = (): Record<string, SourceSpecification> => ({
  // Relieve suave y estable: con más detalle, al acercar la cámara el sombreado cambia de nivel cada pocos
  // fotogramas y la tierra parece que "hierve". Con nivel 6 el dibujo es el mismo de principio a fin.
  'dem-sombra': {type: 'raster-dem', tiles: [FUENTES.terreno], encoding: 'terrarium', tileSize: 256, maxzoom: 5,
    attribution: ATRIBUCION.terreno},
  'dem-3d': {type: 'raster-dem', tiles: [FUENTES.terreno], encoding: 'terrarium', tileSize: 256, maxzoom: 13},
  // Relieve nítido estilo atlas grabado (como CaspianReport): sombreado calculado de la elevación real, con teselas
  // de 128 px CSS (un nivel de detalle más que el mapa). Al exportar se fija un solo nivel de detalle: no hierve.
  // Por el servidor (servidor/dem-teselas.mjs, 17-11): el mismo Terrarium sin la «cota» falsa que pone en el mar por encima
  // de 60° N (fiordo de Nuuk: 5–26 m donde OSM dice mar), que el sombreado dibujaba como bloques blandos en el agua.
  'dem-detalle': {type: 'raster-dem', tiles: [abs('dem-detalle/') + '{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: tamanoTeselaDetalle(),
    maxzoom: 12, attribution: ATRIBUCION.terreno},
});

/**
 * Tamaño de tesela del relieve nítido: 128 px CSS a cualquier densidad, en el editor y en el vídeo (así coinciden).
 * Da 1–2 datos de altura por píxel CSS (a 960 de ancho): las crestas salen de 1–3 px, como en la referencia. Con 64
 * (antes, a densidad 2) había 4 datos por píxel CSS y el relieve se volvía ruido de grano fino.
 */
export const tamanoTeselaDetalle = (_densidad?: number) => 128;

// Rampa hipsométrica (m): fondo marino, costa, llanura, meseta, montaña, nieve.
const RAMPA_ALTITUD: [number, string][] = [
  // Mar con los tonos de la foto en color real (Blue Marble NG / EOX Sentinel-2): fondo azul noche, talud cobalto y la
  // plataforma verde petróleo apagada (golfo Pérsico, mar del Norte, Caribe somero), no el celeste brillante de antes.
  [-8000, '#0A1D33'], [-4000, '#0F2D4C'], [-1000, '#173E60'], [-150, '#24546A'], [-40, '#2D6670'], [-1, '#3A7676'],
  [0, '#5E7F4C'], [150, '#6E8A55'], [500, '#8E9A62'], [1000, '#B3A673'], [1800, '#A88C66'],
  [2600, '#8B7460'], [3500, '#9C8F84'], [4600, '#ADA398'], [5300, '#D6D1CA'], [6200, '#FFFFFF'],
];

// Rampa del estilo videojuego: colores de mapa de estrategia en tiempo real, más saturados y con escalones más
// marcados (agua turquesa, hierba viva, tierra ocre, roca rojiza y nieve limpia).
const RAMPA_VIDEOJUEGO: [number, string][] = [
  [-8000, '#0B3B5C'], [-3000, '#11577E'], [-500, '#1A75A0'], [-80, '#2596BE'], [-1, '#3DB4D2'],
  [0, '#7DB04E'], [200, '#6FA04A'], [600, '#93A64E'], [1100, '#C2A55A'], [1800, '#B07E4E'],
  [2700, '#8E6650'], [3600, '#A39A90'], [4600, '#D9D4CC'], [5400, '#FFFFFF'],
];

// Terrazas del atlas, medidas en la referencia (golfo Pérsico, Atlántico de f_0143, mar de China de f_0098): la
// plataforma es el mismo gris verdoso de los lagos y cada escalón más hondo vira a verde agua y luego a petróleo.
// Plataforma algo más saturada y fondos algo menos que lo medido: con el salto entero, el golfo Pérsico gris pálido
// chocaba con el mar Arábigo celeste (corte brusco en el golfo de Omán y en el estrecho de Taiwán).
const TERRAZAS_ATLAS = ['#C3D2CD', 200, '#ABCBCC', 1000, '#9DC3C7', 2000, '#86B5BC', 3000, '#77ABB4', 4000, '#65A0AD',
  5000, '#5698A7', 6000, '#5194A5'];
/**
 * Mar casi plano para cuando hay una capa temática a la vista: dos tonos poco separados (plataforma y fondo). Con los
 * cinco escalones saturados, las manchas del Atlántico o del Caribe competían con la leyenda de la capa.
 */
/**
 * Juegos de color del atlas: la misma estructura (relieve que solo oscurece, terrazas del mar, rótulos negros) con otra
 * tierra y otro mar, para no calcar los colores de la referencia. 'crema' es la medida en CaspianReport.
 * Las terrazas van de la plataforma (orilla) al fondo en 8 escalones, como las originales.
 */
type JuegoAtlas = {tierra: string; orilla: string; fondo: string; sombra: string; espacio: string};
export const PALETAS_ATLAS: Record<string, JuegoAtlas & {nombre: string}> = {
  crema: {nombre: 'Crema (original)', tierra: '#F5E2D1', orilla: '#C3D2CD', fondo: '#5194A5', sombra: 'rgba(35,16,0,0.93)', espacio: '#E8DCCB'},
  pizarra: {nombre: 'Pizarra', tierra: '#ECE8E1', orilla: '#C8D1D6', fondo: '#45657E', sombra: 'rgba(18,22,30,0.9)', espacio: '#E2DFD8'},
  oliva: {nombre: 'Oliva', tierra: '#ECE6CB', orilla: '#C8D4C2', fondo: '#3F7469', sombra: 'rgba(30,28,6,0.9)', espacio: '#E1DCC3'},
  terracota: {nombre: 'Terracota', tierra: '#F1D3B8', orilla: '#CAD5CE', fondo: '#386879', sombra: 'rgba(48,14,0,0.93)', espacio: '#E8D1BD'},
  marfil: {nombre: 'Marfil y azul', tierra: '#F6F0E3', orilla: '#BBD1DF', fondo: '#265A8A', sombra: 'rgba(18,18,34,0.9)', espacio: '#EAE5DA'},
};
const mezclar = (a: string, b: string, k: number) => {
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};
/**
 * Tintas por profundidad de un estilo gráfico a partir de su color de mar: plataforma aclarada (hacia blanco en mares
 * claros, hacia el propio tono en mares oscuros), luego 7 escalones (200…6000 m) que se oscurecen con curva suave.
 */
const terrazasDe = (j: JuegoAtlas): (string | number)[] => {
  const prof = [200, 1000, 2000, 3000, 4000, 5000, 6000];
  // Curva suave: los primeros escalones cambian poco (como en la referencia) y el fondo se oscurece al final.
  return [j.orilla, ...prof.flatMap((m, i) => [m, mezclar(j.orilla, j.fondo, ((i + 1) / 7) ** 1.15)])];
};
/** Juego activo (lo fija construirEstilo). */
let juegoAtlas: JuegoAtlas = PALETAS_ATLAS.crema;
let terrazasActivas: (string | number)[] = TERRAZAS_ATLAS;
export const juegoAtlasDe = (o: {paletaAtlas?: string}) => PALETAS_ATLAS[o.paletaAtlas ?? 'crema'] ?? PALETAS_ATLAS.crema;

export const TERRAZAS_TEMATICA = ['#C3D2CD', 200, '#B3CCCC', 2000, '#A9C6C8'];
/**
 * Expresión de color de las terrazas del atlas: normal (0), temática (1) o mezcla de las dos (0–1, con la opacidad de la
 * capa que entra). 23-12, crítico de los reels de la galería (ormuz-flota 9:16 t1,25 y bloqueo-taiwan t29,25): el mar
 * cambiaba de golpe al mar temático en el primer fotograma de la capa de rutas, aunque la capa entrase con 0,6 s de
 * fundido; a 1 fps el crítico lo veía como un corte (plano de 1 s). Ahora pasa en ≥ 1,5 s (tematicas.ts haloPaises).
 */
export const colorTerrazas = (tematica: boolean | number = false) => {
  const k = typeof tematica === 'number' ? tematica : tematica ? 1 : 0;
  return ['step', ['get', 'prof'], ...mezclaEscalones(terrazasActivas, TERRAZAS_TEMATICA, k)] as unknown as ExpressionSpecification;
};

// Batimetría del atlas (medida): plataforma gris verdosa, talud verde agua, fondo azul petróleo.
const RAMPA_BATIMETRIA: [number, string][] = [
  [-7000, '#4E8E9C'], [-4500, '#5E9FAD'], [-3000, '#72AAB5'], [-1800, '#8AB7BF'],
  [-800, '#A0C3C6'], [-150, '#B4CBC8'], [-1, '#C4CEC8'], [0, '#F2DFCF'], [9000, '#F2DFCF'],
];

/**
 * Relieve del atlas como el de CaspianReport: un grabado que solo oscurece. En la referencia las luces no pasan de
 * +1–3 % sobre el llano y las sombras más hondas bajan a ×0,62 en rojo y ×0,47 en azul (pardas sobre el naranja).
 * 'igor' de MapLibre da sombra = pendiente × orientación y luz = pendiente × (1 − orientación): con la luz casi
 * transparente queda un sombreado que solo oscurece, sin las "ampollas" de luz y sombra de 'combined'.
 * La exageración crece ×1,231 por nivel de zoom porque el sombreador de preparación escala la pendiente por
 * 2^(−0,3·z de la tesela): sin compensarlo, el mismo Zagros sale ×0,66 más plano en Kuwait (teselas z9) que en
 * Irán (teselas z7). La luz va fija en el mapa (noroeste): al girar la cámara las sombras no cambian.
 * Calibrado en el vídeo de 1920 reducido a 960, en el Zagros (z5,35 y z5,7) frente a f_0059/f_0058: p5/llano 0,62–0,63
 * (ref. 0,62–0,64), p98/llano 1,00 y desviación de luminancia 20–21 (ref. 20–23). Renderizado a 960 directamente sale
 * algo más marcado (el sombreado no se promedia). Sombra parda oscura y poco cálida: MapLibre usa un solo color de sombra
 * para cualquier fondo, y uno más rojo (60,22,0) clava el naranja pero vuelve oliva el relieve del verde (que en la
 * referencia es neutro); este reparte el error (ΔE ≤ 5,7 en naranja, verde, crema y gris, frente a 11,4).
 */
const relieveAtlas = (): LayerSpecification => {
  const exag = (z: number) => +(1.5 * 1.231 ** (z - 5.7)).toFixed(3);
  return {id: 'relieve-detalle', type: 'hillshade', source: 'dem-detalle', paint: {
    'hillshade-method': 'igor',
    // De cerca (z ≥ 8) se suaviza: con la exageración que sigue creciendo, el relieve de los planos de buques, Bengala o
    // Birmania salía arrugado y con grano.
    // Y sigue bajando a escala de ciudad (z 11–12, donde llegan las teselas de 30 m): en llanuras costeras (Lagos,
    // Bengala) el ruido del modelo de elevación (copas de árboles, edificios, bandas del SRTM) salía como sierras que no
    // existen; las montañas de verdad (Andes en Bogotá) tienen pendientes diez veces mayores y siguen marcadas.
    // Más allá de z12 el modelo de elevación (teselas z12 de Terrarium, ~38 m por dato; exportar.ts no pasa de ese nivel)
    // se AMPLÍA: a z14 un dato cubre ~8 px y su sombra es una mancha blanda del tamaño de un cerro (14-11, barrido global
    // completo, Komodo atlas z14: nitidez 2,5 frente a 15 de un plano impreso real). Cada nivel de ampliación le quita
    // ×1/√2 de fuerza: el relieve sigue leyéndose, pero el detalle nítido lo da la cobertura a su resolución.
    'hillshade-exaggeration': ['interpolate', ['exponential', 1.231], ['zoom'], 3, exag(3), 7.5, exag(7.5), 9, exag(7.5) * 0.8,
      10, exag(7.5) * 0.7, 11, exag(7.5) * 0.5, 12, exag(7.5) * 0.36, 13, exag(7.5) * 0.36 * 0.71, 14, exag(7.5) * 0.36 * 0.5,
      16, exag(7.5) * 0.36 * 0.25],
    'hillshade-shadow-color': juegoAtlas.sombra,
    'hillshade-highlight-color': 'rgba(255,255,255,0.04)',
    'hillshade-illumination-direction': 315,
    'hillshade-illumination-anchor': 'map',
  }} as LayerSpecification;
};

/**
 * Relieve nítido a escala de región y ciudad para los estilos cuyo relieve es una imagen fija (15-11, «si sube el nivel,
 * debe subir todo»; barrido de los 16 estilos a z10). Su relieve llega a z5–7 (Natural Earth II, grabado, relieve fijo,
 * altitud de Terrarium z5) y a z10 se amplía ×8–×32: un velo blando (selva del Congo 3,1–4,9 de nitidez frente al umbral
 * 6,5, Cusco 4,5–6,1). Regla de los datos (CLAUDE.md 14-11): lo ampliado se ATENÚA (relieveFijoHasta) y entra la elevación
 * de 30–38 m (dem-detalle, Terrarium z12) con el mismo sombreado «que solo oscurece» del atlas (igor, luz del noroeste fija
 * en el mapa, exageración que compensa el 2^(−0,3·z) de MapLibre y se apaga ×1/√2 por nivel ampliado más allá de z12), en
 * la tinta de sombra de cada estilo. Entra de z6,5 a z8: los planos de continente (z ≤ 6) no cambian.
 */
export const ESTILOS_RELIEVE_NITIDO: EstiloId[] = ['hipsometrico', 'coberturas', 'grabado', 'realista', 'calles', 'minimal'];
/**
 * Fuerza del sombreado de 30 m por estilo (1 = la del atlas). «calles» y «minimal» (16-11, selva del Congo): su relieve era el
 * fijo de z7 ampliado ×16–×256 (a z14–17 un velo sin nada más; nitidez 0,4–2,7) y solo la luz del relieve; los estilos claros
 * lo llevan más suave para no salirse de su registro (Liberty y Positron reales: luz 0,87–0,94).
 */
const FUERZA_NITIDO: Partial<Record<EstiloId, number>> = {calles: 0.6, minimal: 0.45};
const ENTRA_NITIDO: [number, number] = [6.5, 8];
/**
 * Coberturas: sus clases son tinta plana por naturaleza (en la selva del Congo, WorldCover es «árboles» en el ~100 % de
 * cada píxel de 1,2 km) y lo que da forma al mapa es el relieve; el fijo (z7, ~1,2 km, al 50 % y en gris) se apagaba justo
 * en los planos de continente y a z7 la selva era una lámina verde lisa (barrido del 16-11: liso 0,56). Su relieve nítido
 * entra ya a escala de continente.
 */
const ENTRA_NITIDO_ESTILO: Partial<Record<EstiloId, [number, number]>> = {coberturas: [4.5, 6]};
const entraNitido = (id?: EstiloId): [number, number] => (id && ENTRA_NITIDO_ESTILO[id]) || ENTRA_NITIDO;
const relieveNitido = (c: Paleta, fuerza = 1, id?: EstiloId): LayerSpecification => {
  const ENTRA = entraNitido(id);
  const exag = (z: number) => +(1.5 * 1.231 ** (z - 5.7) * fuerza).toFixed(3);
  const s = c.sombra.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.sombra.slice(i, i + 2), 16)) : [30, 24, 16];
  return {id: 'relieve-nitido', type: 'hillshade', source: 'dem-detalle', paint: {
    'hillshade-method': 'igor',
    'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], ENTRA[0], 0, ENTRA[1], exag(7.5) * 0.85,
      10, exag(7.5) * 0.7, 11, exag(7.5) * 0.5, 12, exag(7.5) * 0.36, 13, exag(7.5) * 0.36 * 0.71, 14, exag(7.5) * 0.36 * 0.5,
      16, exag(7.5) * 0.36 * 0.25] as unknown as ExpressionSpecification,
    'hillshade-shadow-color': `rgba(${s.join(',')},0.9)`,
    'hillshade-highlight-color': 'rgba(255,255,255,0.04)',
    'hillshade-illumination-direction': 315,
    'hillshade-illumination-anchor': 'map',
  }} as LayerSpecification;
};
/** Opacidad de una capa de relieve ampliado que se apaga mientras entra el relieve nítido. */
const relieveFijoHasta = (op: number, id?: EstiloId): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], entraNitido(id)[0], op, entraNitido(id)[1] + 0.5, 0] as unknown as ExpressionSpecification;

/**
 * Acabado «Hiperreal» del atlas (docs/MAPA-HIPERREAL.md, paso 1): luz de relieve al estilo suizo (Imhof).
 * - Tinte hipsométrico suave (color-relief): llanos casi intactos (el color de cada país manda), laderas ocres y cumbres
 *   gris claro; transparente bajo 200 m para no ensuciar el resaltado de los países.
 * - Oclusión ambiental (sky-view aproximado): 8 direcciones casi cenitales que solo oscurecen, en azul frío; los valles
 *   y gargantas se cierran, las crestas no.
 * - Luz principal multidireccional (noroeste fuerte + oeste y norte de relleno): ACLARA las laderas al sol en cálido
 *   (luz de tarde) y oscurece en frío las de sombra. La luz va fija en el mapa: no cambia con el rumbo de la cámara.
 * Todo es estático (sin tiempo): el mismo fotograma da los mismos píxeles.
 */
export const NOMBRES_ACABADO = {atlas: {es: 'Atlas', en: 'Atlas'}, hiperreal: {es: 'Hiperreal', en: 'Hyperreal'}} as const;
export const esHiperreal = (id: EstiloId | undefined, o: Partial<OpcionesEstilo>) => id === 'atlas' && o.acabado === 'hiperreal';
const relieveHiperreal = (): LayerSpecification[] => {
  const exag = (z: number) => +(1.5 * 1.231 ** (z - 5.7)).toFixed(3);
  const exagZoom = (k: number) => ['interpolate', ['exponential', 1.231], ['zoom'], 3, exag(3) * k, 7.5, exag(7.5) * k,
    9, exag(7.5) * 0.8 * k, 10, exag(7.5) * 0.7 * k] as unknown as ExpressionSpecification;
  return [
    {id: 'relieve-hipso', type: 'color-relief', source: 'dem-detalle', paint: {
      'color-relief-color': ['interpolate', ['linear'], ['elevation'],
        150, 'rgba(214,196,150,0)', 400, 'rgba(206,186,138,0.20)', 900, 'rgba(190,160,112,0.32)',
        1600, 'rgba(168,138,100,0.40)', 2600, 'rgba(160,146,128,0.42)', 3800, 'rgba(206,202,196,0.50)',
        5000, 'rgba(244,244,246,0.70)'],
      'color-relief-opacity': 1,
    }} as unknown as LayerSpecification,
    {id: 'relieve-ao', type: 'hillshade', source: 'dem-detalle', paint: {
      'hillshade-method': 'multidirectional',
      'hillshade-exaggeration': exagZoom(0.45),
      'hillshade-illumination-direction': [0, 45, 90, 135, 180, 225, 270, 315],
      'hillshade-illumination-altitude': [62, 62, 62, 62, 62, 62, 62, 62],
      'hillshade-highlight-color': Array(8).fill('rgba(0,0,0,0)'),
      'hillshade-shadow-color': Array(8).fill('rgba(44,40,50,0.2)'),
      'hillshade-illumination-anchor': 'map',
    }} as unknown as LayerSpecification,
    {id: 'relieve-detalle', type: 'hillshade', source: 'dem-detalle', paint: {
      'hillshade-method': 'multidirectional',
      'hillshade-exaggeration': exagZoom(1.15),
      'hillshade-illumination-direction': [315, 270, 350],
      'hillshade-illumination-altitude': [38, 45, 50],
      'hillshade-highlight-color': ['rgba(255,222,160,0.7)', 'rgba(255,238,210,0.2)', 'rgba(255,236,205,0.16)'],
      'hillshade-shadow-color': ['rgba(50,42,44,0.85)', 'rgba(54,46,50,0.3)', 'rgba(54,46,50,0.24)'],
      'hillshade-illumination-anchor': 'map',
    }} as unknown as LayerSpecification,
  ];
};

/**
 * Lagos del atlas: el agua multiplica el color de debajo por (0,81; 0,92; 0,97). Sobre la crema da #C6D1CB (el color
 * de lagos y plataforma) y dentro de un país resaltado, su color teñido: #B79061 en el naranja (medido #B69061) y
 * #538C57 en el verde (medido #548A58). MapLibre no mezcla por multiplicación, así que se calcula con el color y la
 * opacidad que el resaltado deja como estado en los lagos de ese país (capas.ts).
 */
const TINTE_LAGO = [0.81, 0.92, 0.97];
const colorLagoAtlas = (lago: string): ExpressionSpecification => {
  const op: ExpressionSpecification = ['coalesce', ['feature-state', 'op'], 0];
  const pais: ExpressionSpecification = ['to-rgba', ['to-color', ['coalesce', ['feature-state', 'color'], lago]]];
  const base = [1, 3, 5].map((i) => parseInt(lago.slice(i, i + 2), 16));
  const canal = (i: number): ExpressionSpecification =>
    ['+', ['*', base[i], ['-', 1, op]], ['*', TINTE_LAGO[i], ['at', i, pais], op]];
  return ['rgb', canal(0), canal(1), canal(2)];
};

/**
 * Mar en degradado de profundidad sobre la imagen: el mar con la costa exacta de los países (ne-oceano) y sus terrazas
 * (ne-terrazas), igual que el atlas. pasos: color de la plataforma y luego [prof, color]… como en 'step'.
 */
const marDegradado = (pasos: (string | number)[], op: number | ExpressionSpecification): LayerSpecification[] => [
  {id: 'mar-encima', type: 'fill', source: 'ne-oceano', paint: {'fill-color': pasos[0] as string, 'fill-opacity': op, 'fill-antialias': true}},
  {id: 'mar-terrazas', type: 'fill', source: 'ne-terrazas', paint: {
    'fill-color': ['step', ['get', 'prof'], ...pasos] as unknown as ExpressionSpecification, 'fill-opacity': op, 'fill-antialias': true}},
];
/** Estilos que llevan además el mar continuo de GEBCO (marContinuo) sobre las terrazas. */
const MAR_CONTINUO: EstiloId[] = ['noche', 'noche-dramatica'];
/**
 * Mar continuo por profundidad (GEBCO_2025) con los mismos colores de las terrazas (pasos de marDegradado), como el del
 * atlas: a escala de región las terrazas de ~5 km eran escalones de borde recto (barrido 15-11, Nueva York en noche a z6:
 * borde recto 0,59 en el talud). Solo dentro del mar (encima del relleno ne-oceano: la tierra la recorta la rampa, que a
 * partir de 0 m es transparente) y hasta escala de ciudad, donde las celdas de ~450 m harían escaleras.
 */
const marContinuo = (pasos: (string | number)[]): LayerSpecification => {
  const pares: [number, string][] = [[0, pasos[0] as string]];
  for (let k = 1; k + 1 < pasos.length; k += 2) pares.push([-(pasos[k] as number), pasos[k + 1] as string]);
  return {id: 'mar-continuo', type: 'color-relief', source: FUENTE_GEBCO, paint: {
    'color-relief-color': ['interpolate', ['linear'], ['elevation'], -11000, pares.at(-1)![1],
      ...pares.slice().reverse().flatMap(([m, col]) => [m, col]), 1, 'rgba(0,0,0,0)'] as unknown as ExpressionSpecification,
    'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0, 6, 1, 10.5, 1, 12, 0] as unknown as ExpressionSpecification}} as LayerSpecification;
};

/**
 * Rampa continua del mar hiperreal (m → color), de la orilla a la fosa. Tonos de las fotos de satélite en color real y de
 * los globos de Google Earth/NASA: turquesa lechoso en los bajos (arena y arrecife), cian verdoso en la plataforma,
 * azul cobalto en el talud y azul noche en las llanuras abisales. Sin escalones: se interpola píxel a píxel.
 * La transparencia de la plataforma deja ver los bajos reales de la imagen (Bahamas, golfo Pérsico, Mar de China).
 */
export const RAMPA_MAR_HIPERREAL: [number, string][] = [
  // Sólo el mar abierto lleva color sintético: en la plataforma (0 a −200 m) manda la propia foto de EOX, que ya trae la
  // turbidez real (el golfo de Urabá es pardo verdoso, no turquesa); el color de GEBCO entra con la profundidad, sin
  // escalones. Antes la rampa pintaba turquesa claro hasta la orilla y su borde de celdas de ~450 m dentaba la costa
  // (referente EOX lado a lado, 10-11). Tonos del mar profundo de las fotos de EOX/Sentinel-2.
  [-11000, 'rgba(6,14,32,1)'], [-7000, 'rgba(7,17,38,1)'], [-5000, 'rgba(9,22,46,1)'], [-3500, 'rgba(11,27,54,1)'],
  [-2200, 'rgba(13,33,62,0.95)'], [-1200, 'rgba(15,38,68,0.8)'], [-600, 'rgba(17,42,72,0.55)'], [-250, 'rgba(18,45,74,0.2)'],
  [-120, 'rgba(18,45,74,0)'], [9000, 'rgba(18,45,74,0)'],
];

/**
 * Mar del estilo Hiperreal (rama de agua): el mar de EOX es un sombreado sintético con escalones, así que se tapa con un
 * velo liso (la costa exacta de los países) y encima va el color continuo por profundidad de GEBCO_2025, el relieve del
 * fondo y, ya en src/agua-viva.ts, el agua viva. Sin teselas GEBCO (204) queda el velo: un mar azul liso, nunca escalones.
 */
// A escala de ciudad (z ≥ 10) la costa de Natural Earth (1:10 millones) y las celdas de GEBCO (~450 m) son líneas rectas
// que cortan la foto: en Dubái a z 12 una cuña azul tapaba la orilla y medio Deira (cazador de errores, 09-11). Ahí la
// foto de EOX ya dibuja el agua real: velo, color y relieve del fondo se funden a 0 entre z 10 y 11,5.
const VELO_MAR_ZOOM = ['interpolate', ['linear'], ['zoom'], 10, 1, 11.5, 0] as unknown as ExpressionSpecification;
export const capasMarHiperreal = (acimutSol: number = SOL.acimut): LayerSpecification[] => [
  // Velo liso de antes: apagado (la costa la da la foto; sin batimetría, el servidor la baja de AWS). Se deja la capa
  // porque otras piezas se ordenan respecto a ella.
  {id: 'mar-encima', type: 'fill', source: 'ne-oceano', layout: {visibility: 'none'}, paint: {'fill-color': '#1D6488', 'fill-antialias': false, 'fill-opacity': VELO_MAR_ZOOM}},
  {id: 'mar-profundidad', type: 'color-relief', source: FUENTE_GEBCO, paint: {
    'color-relief-color': ['interpolate', ['linear'], ['elevation'],
      ...RAMPA_MAR_HIPERREAL.flatMap(([m, col]) => [m, col])] as unknown as ExpressionSpecification,
    'color-relief-opacity': VELO_MAR_ZOOM}} as LayerSpecification,
  // Relieve del fondo: cañones, dorsales y montes submarinos. La tierra de la tesela es plana (+2 m): no se sombrea.
  {id: 'mar-relieve', type: 'hillshade', source: FUENTE_GEBCO, paint: {
    'hillshade-method': 'combined',
    'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 1, 0.55, 4, 0.45, 7, 0.3, 9, 0.15, 10.5, 0] as unknown as ExpressionSpecification,
    'hillshade-shadow-color': 'rgba(0,6,20,0.55)',
    'hillshade-highlight-color': 'rgba(150,200,230,0.16)',
    'hillshade-accent-color': 'rgba(0,6,20,0.2)',
    'hillshade-illumination-direction': Math.round(acimutSol), // el mismo sol real que el reflejo del agua viva
    'hillshade-illumination-anchor': 'map',
  }} as LayerSpecification,
  // Islotes de Natural Earth (< 60 km², scripts: public/data/islotes-hiperreal.geojson): el velo del mar los deja como
  // agujeros por los que asomaba el agua oscura de EOX (un punto negro en Ormuz). Se pintan de tierra.
  // A media opacidad y en tono tierra apagado: donde la foto trae la isla (Penghu) se sigue viendo, solo tapa el agua
  // oscura de los islotes que EOX no resuelve; desaparece de cerca, donde la foto ya los dibuja.
  {id: 'mar-islotes', type: 'fill', source: 'hiper-islotes', paint: {'fill-color': '#8A7A5A', 'fill-antialias': false,
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.5, 6.5, 0.35, 8, 0]}},
];

/**
 * Hiperreal: foto real (EOX 2016) con gradación de cine y relieve real encima.
 *  · Gradación: los desiertos de Sentinel-2 salían quemados (amarillo lavado sin dunas): techo de luces al 60 %,
 *    contraste +0,32 (devuelve dunas y wadis) y saturación +0,16 (Sáhara ocre, no blanco). Negros levantados al 11 %: los
 *    bosques oscuros (cordillera de Taiwán) se leían casi negros.
 *  · Relieve multidireccional (cuatro luces, MapLibre 'multidirectional') con la elevación real: luces cálidas y sombras
 *    frías, más fuerte con el zoom; marca Taurus, Zagros y Líbano. Encima, muy suave, el relieve fijo (sin red).
 */
/**
 * «Tierra» a escala de región (15-11, barrido de los 16 estilos a z10): su imagen es el Blue Marble NG de la NASA (500 m,
 * teselas hasta z6) y a z10 se ampliaba ×16: Nueva York y Marsella en un pardo liso sin ciudad (nitidez 5,0 y 4,8 frente
 * a 6,5) y la selva del Congo casi negra. De z7 a z8,5 entra la misma foto en color real del hiperreal (EOX Sentinel-2
 * cloudless 2016, 10 m, hasta z14) graduada hacia el Blue Marble: saturación, contraste, techo de luces y giro de tono
 * ajustados por mínimos cuadrados en Lab sobre 20 teselas z6 de tierra de todos los biomas (ΔE medio 18,8 → 16,1; lo que
 * queda es el azul de la vegetación, casi 0 en el Blue Marble, que MapLibre no puede quitar canal a canal).
 */
const TIERRA_FOTO: [number, number] = [7, 8.5];
const fotoTierraRegional = (): LayerSpecification[] => [
  {id: 'imagen-detalle', type: 'raster', source: 'img-hiperreal', minzoom: TIERRA_FOTO[0], paint: {
    'raster-fade-duration': 0, 'raster-resampling': 'linear',
    // La gradación hacia el Blue Marble solo a escala de región: a escala de barrio la foto va con su color y su luz (la
    // saturación y el giro de z7 volvían verde neón los campos de Járkov a z14 y el techo de luces dejaba la selva del Congo
    // a la mitad de luz que la foto real del sitio: (15, 33, 25) frente a (29, 50, 48), 15-11).
    'raster-saturation': ['interpolate', ['linear'], ['zoom'], 9, 0.2, 11.5, 0] as unknown as ExpressionSpecification,
    'raster-hue-rotate': ['interpolate', ['linear'], ['zoom'], 9, -10, 11.5, 0] as unknown as ExpressionSpecification,
    'raster-contrast': ['interpolate', ['linear'], ['zoom'], 9, 0.1, 11.5, 0] as unknown as ExpressionSpecification,
    'raster-brightness-min': 0,
    'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 11.5, 1] as unknown as ExpressionSpecification,
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], TIERRA_FOTO[0], 0, TIERRA_FOTO[1], 1] as unknown as ExpressionSpecification}},
];
/** Hay imagen de alta resolución configurada (/imagen-alta/estado); lo fija construirEstilo antes de montar las capas. */
let imagenAltaActiva = false;
/**
 * Estilos de foto que montan la imagen de alta resolución cuando está configurada (17-11): la foto EOX es de 10 m y a z14–17
 * (×2–×16) era un borrón en satélite y Tierra (Járkov: nitidez 2,3 y 0,6 frente a 13,4 y 8,7 de la foto real de Esri en la
 * misma geometría, execution/detector_bache.py). Sin clave, el detalle lo pone la cobertura (grano de foto aérea).
 */
export const ESTILOS_IMAGEN_ALTA: EstiloId[] = ['hiperreal', 'satelite', 'tierra'];
/** Capa de la imagen de alta resolución (z15–19) encima de la foto de 10 m, con la misma pintura que ella. */
const capaImagenAlta = (paint: Record<string, unknown> = {}): LayerSpecification[] => imagenAltaActiva
  ? [{id: 'imagen-alta', type: 'raster', source: 'img-alta', minzoom: 14.8, paint: {'raster-fade-duration': 0, 'raster-resampling': 'linear',
    ...paint, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 14.8, 0, 15.6, 1]}} as LayerSpecification]
  : [];
/** ¿El último estilo de foto (hiperreal, satélite, Tierra) montó la imagen de alta resolución? (crédito obligatorio). */
export const hayImagenAlta = () => imagenAltaActiva;
const capasHiperreal = (o: OpcionesEstilo): LayerSpecification[] => {
  const sol = solMapa(o);
  const k = sol.calidez;
  const img = {'raster-fade-duration': 0, 'raster-resampling': 'linear'} as const;
  // Sin saturación extra (+0,16 hasta el 12-11): la tierra de Urabá salía ácida, saturación mediana 0,34–0,40 frente a
  // 0,22–0,33 de los planos aéreos de AI Telly (execution/critico_video.py, QUEMADO). Contraste 0,22 (0,26 hasta el 13-11;
  // con 0,18 el agua de Urabá salía con 1,41× el detalle fino de la base: la base perdía contraste en el agua):
  // MapLibre estira (c − 0,5)/(1 − contraste) y RECORTA antes del etalonaje (con 0,26, todo lo que pasa de 0,87 de la foto);
  // el etalonaje abre luego el contraste con su curva sin recortar (Urabá 0,40 → ≥ 0,43, prueba-perfil-luz).
  const foto = {...img, 'raster-brightness-max': 0.7, 'raster-brightness-min': 0.1, 'raster-contrast': 0.22} as const;
  return [
    {id: 'imagen', type: 'raster', source: 'img-hiperreal-base', paint: {...foto}},
    {id: 'imagen-detalle', type: 'raster', source: 'img-hiperreal', minzoom: 5.5, paint: {...foto,
      'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 0, 6.2, 1] as unknown as ExpressionSpecification}},
    // Imagen de alta resolución z15–19 (servidor/imagen-alta.mjs: proveedor y clave en .env, la fuente la decide el
    // usuario). Sin configurar, el servidor responde 204 y queda la foto EOX con el detalle de WorldCover.
    ...capaImagenAlta(foto),
    {id: 'relieve', type: 'raster', source: 'relieve-fijo', paint: {...img, 'raster-opacity': 0.18, 'raster-saturation': -1}},
    // Luz del sol real del lugar, la fecha y la hora (src/sol-mapa.ts; regla 1 de directives/estilo-cine-realista.md):
    // la luz principal entra desde el azimut del sol y a su altura (con sol bajo, laderas de sombra largas y oscuras
    // del lado contrario), con dos luces de relleno suaves a ±90° que conservan la lectura de las crestas. Luces
    // cálidas, más cuanto más bajo está el sol; sombras neutras (el frío de las sombras lo pone el etalonaje de cine,
    // src/overlay.ts etalonajeFoto: en azul aquí teñían el mar somero y lo alejaban de EOX, ΔE 10,2).
    // Contraste de foto, no de filtro de nitidez (12-11, «quemado»): con la luz a 8° y luces crema al 58 % las crestas de
    // la serranía de Abibe salían en rayas crema/negro (paso-banda σ 0,078 frente a ≤ 0,062 en AI Telly). La luz del
    // sombreado baja como mucho a 18° (las sombras largas las da la capa de sombras proyectadas, luz-relieve), las luces
    // cálidas al 28–36 % (aclaran la ladera al sol sin volverla crema), las sombras como antes (40–52 %: con 32–42 % el
    // contraste de la región de Urabá bajaba de 0,43 a 0,40, prueba-perfil-luz) y la exageración a escala
    // regional 0,55–0,5 (0,65–0,6). Más bajo (0,45–0,4 con la luz-relieve al 40 %) el paso-banda apenas bajaba (0,066 →
    // 0,064) y el contraste de Urabá caía a 0,39 (prueba-perfil-luz ≥ 0,40): el detalle fino es de la foto, no del sombreado.
    {id: 'relieve-detalle', type: 'hillshade', source: 'dem-detalle', paint: {
      'hillshade-method': 'multidirectional',
      'hillshade-illumination-direction': [sol.azimut, (sol.azimut + 90) % 360, (sol.azimut + 270) % 360].map(Math.round),
      'hillshade-illumination-altitude': [Math.round(Math.max(18, sol.elevacion)), 40, 40],
      'hillshade-highlight-color': [`rgba(255,${Math.round(230 - 16 * k)},${Math.round(192 - 30 * k)},${(0.28 + 0.08 * k).toFixed(2)})`,
        'rgba(255,236,206,0.1)', 'rgba(255,236,206,0.1)'],
      'hillshade-shadow-color': [`rgba(18,22,${Math.round(32 + 6 * k)},${(0.4 + 0.12 * k).toFixed(2)})`, 'rgba(18,22,34,0.1)', 'rgba(18,22,34,0.1)'],
      'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 5, 0.85, 7, 0.65, 9, 0.55, 12, 0.5] as unknown as ExpressionSpecification,
      'hillshade-illumination-anchor': 'map',
    } as unknown as NonNullable<LayerSpecification['paint']>} as LayerSpecification,
    // El mar va ENCIMA del relieve: el DEM trae el fondo marino y su sombreado teñía el agua de violeta.
    ...capasMarHiperreal(sol.azimut),
  ];
};

/** Suelo real de una batalla bien formado (img y límites [oeste, sur, este, norte]). */
export const sueloValido = (x: OpcionesEstilo['suelo']): x is NonNullable<OpcionesEstilo['suelo']> =>
  !!x && typeof x.img === 'string' && Array.isArray(x.limites) && x.limites.length === 4 && x.limites.every(Number.isFinite)
  && x.limites[0] < x.limites[2] && x.limites[1] < x.limites[3];

/** Capas cartográficas del mapa base (debajo de las anotaciones). */
const capasBase = (id: EstiloId, c: Paleta, o: OpcionesEstilo, rampa: [number, string][], hayLucesNasa = false): LayerSpecification[] => {
  const capas: LayerSpecification[] = [];
  const esVectorPropio = id !== 'calles';

  if (esVectorPropio) {
    capas.push({id: 'oceano', type: 'background', paint: {'background-color': c.oceano}});
    if (id === 'satelite') {
      capas.push({id: 'satelite', type: 'raster', source: 'sat', paint: {'raster-saturation': -0.1, 'raster-contrast': 0.08}});
      capas.push(...capaImagenAlta({'raster-saturation': -0.1, 'raster-contrast': 0.08}));
      // Agua viva a escala de calle (17-11, Nuuk z17: el mar era la foto EOX de 10 m ampliada ×16, borrón 3,35 y borde recto
      // 0,43 con los bloques del mosaico): la batimetría de GEBCO solo como DATO para src/agua-viva.ts (no pinta: opacidad 0),
      // y la capa de agua entra por metros por píxel (AGUA_SOLO_CALLE). A escala de región el mar sigue siendo la foto.
      capas.push({id: ID_GEBCO_DATOS, type: 'color-relief', source: FUENTE_GEBCO, minzoom: 11, paint: {
        'color-relief-color': ['interpolate', ['linear'], ['elevation'], -100, 'rgba(0,0,0,0)', 0, 'rgba(0,0,0,0)'] as unknown as ExpressionSpecification,
        'color-relief-opacity': 0}} as LayerSpecification);
    } else if (id === 'luces') {
      capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra}});
      // Luna (src/luces-noche.ts): el suelo real a la luz de la luna releva al del Black Marble a escala de región, y el
      // mar encima con la costa exacta de los países (sin él, la foto pintaba el océano de gris).
      capas.push(...capasLuna(id, lunaRegion([[7, 0], [8.8, 1]], o)));
      capas.push({id: 'mar-encima', type: 'fill', source: 'ne-oceano', minzoom: 6.9, paint: {'fill-color': c.oceano,
        'fill-antialias': true, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0, 8.8, 1] as unknown as ExpressionSpecification}});
      if (hayLucesNasa) {
        // Luces reales (Black Marble) tal cual: con contraste 0,2 el suelo del propio Black Marble (Congo 0,044, Andes 0,07, su
        // luna) se recortaba a negro (0,037, NEGRO en el barrido 15-11). Su dato llega a ~500 m: entero a z7; más cerca es
        // la envolvente de la luz (src/luces-noche.ts), con el brillo comprimido; ampliado ×16 quemaba Nueva York a blanco.
        capas.push({id: 'luces-nasa', type: 'raster', source: 'luces', paint: {'raster-saturation': 0.15,
          'raster-brightness-min': 0, 'raster-brightness-max': brilloBlackMarble(), 'raster-fade-duration': 0, 'raster-resampling': 'linear',
          'raster-opacity': opacidadBlackMarble()}});
      }
      // Luces de las ciudades (Natural Earth), con brillo según la población: el halo y el núcleo. Sin conexión
      // son las únicas luces; con el Black Marble, solo un toque que da vida a las grandes ciudades.
      const radio = (k: number) => ['interpolate', ['linear'], ['zoom'],
        2, ['*', k, ['interpolate', ['linear'], ['get', 'pob'], 0, 0.6, 1000000, 3, 10000000, 7, 30000000, 11]],
        7, ['*', k, ['interpolate', ['linear'], ['get', 'pob'], 0, 3, 1000000, 14, 10000000, 34, 30000000, 55]]];
      capas.push({id: 'luces-halo', type: 'circle', source: 'ne-ciudades', paint: {
        'circle-color': '#FF9E3D', 'circle-radius': radio(2.2) as unknown as ExpressionSpecification, 'circle-blur': 1,
        'circle-opacity': opacidadCiudadesNE(hayLucesNasa ? 0.12 : 0.28), 'circle-pitch-alignment': 'map'}});
      capas.push({id: 'luces-nucleo', type: 'circle', source: 'ne-ciudades', paint: {
        'circle-color': '#FFE3A3', 'circle-radius': radio(0.55) as unknown as ExpressionSpecification, 'circle-blur': 0.7,
        'circle-opacity': opacidadCiudadesNE(hayLucesNasa ? 0.25 : 0.85), 'circle-pitch-alignment': 'map'}});
      // Apagones: el país se oscurece por encima de sus luces.
      capas.push({id: 'mm-apagones', type: 'fill', source: 'mm-apagones', paint: {'fill-color': c.tierra, 'fill-opacity': ['get', 'op']}});
    } else if (id === 'atlas') {
      // Mar en terrazas escalonadas por profundidad, con los colores medidos en la referencia.
      // Con antialias: los escalones tienen borde suave de 1–2 px en la referencia; sin él salían dientes de sierra.
      capas.push({id: 'batimetria', type: 'fill', source: 'ne-batimetria', paint: {
        'fill-color': ['step', ['get', 'prof'], ...terrazasActivas] as unknown as ExpressionSpecification,
        'fill-antialias': true}});
      capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra}});
      // Batallas: la cobertura real del suelo alrededor del campo (cultivo, pastizal, bosque, matorral, desierto, ríos de
      // OSM) en vez de la crema uniforme. Solo de cerca: en los planos de contexto manda el atlas (y la época).
      if (sueloValido(o.suelo)) {
        capas.push({id: 'suelo-real', type: 'raster', source: 'suelo-real', paint: {
          'raster-opacity': ['interpolate', ['linear'], ['zoom'], 8.5, 0, 10, 0.92] as unknown as ExpressionSpecification,
          'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      }
    } else if (id === 'hipsometrico') {
      // La imagen trae tierra y mar (fondo oceánico suave de Natural Earth). De cerca, el relieve fijo afina las crestas.
      capas.push({id: 'imagen', type: 'raster', source: 'img-hipsometrico', paint: {
        'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-contrast': 0.04, 'raster-saturation': 0.05}});
      // El relieve fijo llega a z7: entra hasta z6,5 y cede ante el relieve nítido de 30 m (relieveNitido).
      capas.push({id: 'relieve', type: 'raster', source: 'relieve-fijo', paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0, ENTRA_NITIDO[0], 0.35, ENTRA_NITIDO[1] + 0.5, 0] as unknown as ExpressionSpecification,
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      // El agua de Natural Earth II ampliada ×16 eran manchas celestes blandas que se salían a la tierra (bahía de Nueva York,
      // golfo de León, 15-11): de región para abajo, el mar en tintas del estilo con la costa de los países, y encima la
      // cobertura entera (su tierra de 10 m dibuja la orilla real; el agua de OSM entra a escala de ciudad).
      capas.push(...marDegradado(tintasMar(c.oceano),
        ['interpolate', ['linear'], ['zoom'], ENTRA_NITIDO[0] + 1, 0, ENTRA_NITIDO[1] + 1, 1] as unknown as ExpressionSpecification));
    } else if (id === 'tierra') {
      capas.push({id: 'imagen', type: 'raster', source: 'img-tierra', paint: {
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      capas.push(...fotoTierraRegional(), ...capaImagenAlta());
      // Relieve suave encima (el fijo, en gris): da volumen a los Andes o al Zagros sin ensuciar las llanuras. Llega a z7:
      // de región para abajo cede (la foto trae su relieve y la luz del relieve de 30 m pone las sombras).
      capas.push({id: 'relieve', type: 'raster', source: 'relieve-fijo', paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], TIERRA_FOTO[0], 0.4, TIERRA_FOTO[1], 0.12] as unknown as ExpressionSpecification,
        'raster-saturation': -1, 'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      // Mar de Natural Earth (costa de 1:10 millones, bordes rectos a z10) hasta la región; luego el de la foto con el color
      // por profundidad de GEBCO solo mar adentro, como el hiperreal (capasMarHiperreal).
      capas.push(...marDegradado(['#1B4F78', 200, '#164369', 1000, '#123A5D', 2000, '#0F3152', 3000, '#0C2947',
        4000, '#0A223D', 5000, '#081C34', 6000, '#06162B'],
        ['interpolate', ['linear'], ['zoom'], TIERRA_FOTO[0] + 1, 1, TIERRA_FOTO[1] + 1, 0] as unknown as ExpressionSpecification));
      capas.push({id: ID_GEBCO_TIERRA, type: 'color-relief', source: FUENTE_GEBCO, minzoom: TIERRA_FOTO[0] + 1, paint: {
        'color-relief-color': ['interpolate', ['linear'], ['elevation'],
          ...RAMPA_MAR_HIPERREAL.flatMap(([m, col]) => [m, col])] as unknown as ExpressionSpecification,
        'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], TIERRA_FOTO[0] + 1, 0, TIERRA_FOTO[1] + 1, 1, 10, 1, 11.5, 0] as unknown as ExpressionSpecification,
      }} as LayerSpecification);
    } else if (id === 'hiperreal') {
      capas.push(...capasHiperreal(o));
    } else if (id === 'coberturas') {
      capas.push({id: 'imagen', type: 'raster', source: 'img-coberturas', paint: {
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      // Relieve fijo en gris encima: las coberturas son planas y sin él los Andes o el Zagros desaparecen.
      capas.push({id: 'relieve', type: 'raster', source: 'relieve-fijo', paint: {
        'raster-opacity': relieveFijoHasta(0.5, id), 'raster-saturation': -1, 'raster-contrast': 0.15, 'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      capas.push({id: 'lagos', type: 'fill', source: 'ne-lagos', paint: {'fill-color': c.lago}});
    } else if (id === 'grabado') {
      // Líneas de agua de los grabados: trazos paralelos a la costa que se apagan mar adentro. Se trazan a los dos lados
      // del contorno de los países (el sentido de los anillos no importa) y la tierra tapa los de dentro y las fronteras.
      [[3, 0.32, 0.6], [7, 0.2, 0.5], [12, 0.12, 0.5]].forEach(([d, op, an], i) => {
        for (const s of [1, -1]) {
          capas.push({id: `agua-${i}-${s > 0 ? 'a' : 'b'}`, type: 'line', source: 'ne-paises', layout: UNIONES, paint: {
            'line-color': c.sombra, 'line-opacity': op, 'line-width': an,
            'line-offset': ['interpolate', ['linear'], ['zoom'], 1, s * d * 0.5, 4, s * d * 0.8, 8, s * d * 1.3] as unknown as ExpressionSpecification}});
        }
      });
      // Costa de buril: trazo grueso bajo la tierra, solo asoma la mitad de fuera (las fronteras quedan tapadas).
      capas.push({id: 'costa-buril', type: 'line', source: 'ne-paises', layout: UNIONES, paint: {
        'line-color': c.costa, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.6, 5, 2.6, 9, 3.6] as unknown as ExpressionSpecification}});
      capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra}});
      capas.push({id: 'lagos', type: 'fill', source: 'ne-lagos', paint: {'fill-color': c.lago}});
      capas.push({id: 'lagos-borde', type: 'line', source: 'ne-lagos', paint: {'line-color': c.costa, 'line-width': 1}});
      // A zoom bajo los trazos del grabado son pocos y finos (los Alpes casi no se veían a z3,6): debajo, el relieve fijo
      // como aguada sepia que se apaga al acercarse, cuando ya mandan los trazos.
      capas.push({id: 'relieve-aguada', type: 'raster', source: 'relieve-fijo', paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0.7, 4, 0.55, 6, 0.15, ENTRA_NITIDO[1] + 0.5, 0] as unknown as ExpressionSpecification,
        'raster-saturation': -0.5, 'raster-contrast': 0.45,
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      // Los trazos del grabado llegan a z6: a z10 eran manchas ×16 (borrón). Ceden ante el sombreado de 30 m en sepia.
      capas.push({id: 'relieve', type: 'raster', source: 'img-grabado', paint: {'raster-opacity': relieveFijoHasta(1),
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
    } else if (id === 'noche-dramatica') {
      capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra}});
      // Relieve gris azulado: el fijo sin color, aclarado (las luces de ladera hacen de luna) sobre la tierra pizarra.
      // El relieve fijo llega a z7 (~1,2 km): más cerca era un borrón; la luna (foto real del suelo en gris) lo releva y el
      // relieve nítido lo pone la luz del relieve (Copernicus 30 m, capa luz-relieve).
      capas.push({id: 'relieve', type: 'raster', source: 'relieve-fijo', paint: {
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], 6.5, 0.85, 8.5, 0.2] as unknown as ExpressionSpecification,
        'raster-saturation': -1, 'raster-brightness-max': 0.82, 'raster-brightness-min': 0.04,
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      capas.push(...capasLuna(id, lunaRegion([[6.5, 0], [8.5, 0.8]], o)));
      capas.push({id: 'lagos', type: 'fill', source: 'ne-lagos', paint: {'fill-color': c.lago}});
      // Mar casi negro, con la batimetría apenas insinuada (la plataforma un punto más clara).
      const marNoche = ['#0B1320', 200, '#081019', 1000, '#070D16', 2000, '#060B13', 3000, '#050A11', 4000, '#05090F', 5000, '#04080D', 6000, '#04070C'];
      capas.push(...marDegradado(marNoche, 1), marContinuo(marNoche));
      // Luces de la NASA hasta donde llega su dato; de cerca, las de OSM (capasLucesCiudad).
      capas.push({id: 'luces-nasa', type: 'raster', source: 'img-luces', paint: {
        'raster-fade-duration': 0, 'raster-resampling': 'linear', 'raster-brightness-max': brilloBlackMarble(), 'raster-opacity': opacidadBlackMarble()}});
      capas.push({id: 'mm-apagones', type: 'fill', source: 'mm-apagones', paint: {'fill-color': c.tierra, 'fill-opacity': ['get', 'op']}});
    } else if (id === 'realista' || id === 'videojuego') {
      // Sin red, al menos se ve la tierra; con red, la altitud colorea mar y montaña.
      capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra}});
      capas.push({id: 'altitud', type: 'color-relief', source: 'dem-sombra', paint: {
        'color-relief-color': ['interpolate', ['linear'], ['elevation'],
          ...rampa.flatMap(([m, col]) => [m, col])] as unknown as ExpressionSpecification,
        'color-relief-opacity': 1,
      }} as LayerSpecification);
      // La altitud de dem-sombra llega a z5 (estable en los planos de continente): de región para abajo, la misma rampa sobre
      // la elevación de 30–38 m en TIERRA (a z10 la de z5 se ampliaba ×32 y el Cusco salía en manchas blandas de color). El
      // mar sigue con la de z5: el fondo de Terrarium en alta mar es un dato grueso remuestreado y a z10 dibujaba bordes
      // rectos de tesela en el Pacífico (borde recto 0,30, 15-11); el fondo marino real es suave a esa escala.
      capas.push({id: 'altitud-detalle', type: 'color-relief', source: 'dem-detalle', minzoom: ENTRA_NITIDO[0], paint: {
        // Desde 1 m: Terrarium da 0 m exactos en mares sin batimetría (mar de Flores, Komodo) y a 0 m la rampa ya es tierra.
        'color-relief-color': ['interpolate', ['linear'], ['elevation'], 0.5, 'rgba(0,0,0,0)',
          1, rampa.find(([m]) => m >= 0)?.[1] ?? '#5E7F4C',
          ...rampa.filter(([m]) => m > 1).flatMap(([m, col]) => [m, col])] as unknown as ExpressionSpecification,
        'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], ENTRA_NITIDO[0], 0, ENTRA_NITIDO[1], 1] as unknown as ExpressionSpecification,
      }} as LayerSpecification);
    } else {
      // Tintas planas por profundidad, como un atlas clásico (GEBCO vía data/terrazas.geojson, costa exacta de los
      // países en data/oceano.geojson): la plataforma (< 200 m) un punto más clara que el mar del estilo y cada escalón
      // más hondo un poco más oscuro. Antes era un velo negro sobre la batimetría tosca (~5 km) y sin antialias: dientes.
      if (esNoche(id)) {
        // Noche: la tierra, la luna encima (foto real del suelo en gris, src/luces-noche.ts) y el mar después, con la costa
        // exacta de los países (ne-oceano es su complemento): así la foto no tiñe el mar.
        capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra, 'fill-antialias': true}});
        capas.push(...capasLuna(id, lunaRegion([[4.5, 0], [6, 0.5], [8, 0.85], [12.5, 0.85], [14, 0]], o)));
        capas.push(...marDegradado(tintasMar(c.oceano), 1), marContinuo(tintasMar(c.oceano)));
      } else {
        capas.push(...marDegradado(tintasMar(c.oceano), 1));
        capas.push({id: 'tierra', type: 'fill', source: 'ne-paises', paint: {'fill-color': c.tierra, 'fill-antialias': true}});
      }
      if (o.colorearPaises) {
        const pal = c.politico;
        capas.push({id: 'tierra-politica', type: 'fill', source: 'ne-paises', paint: {
          'fill-color': ['match', ['%', ['coalesce', ['get', 'mc7'], 1], pal.length],
            ...pal.flatMap((col, i) => [i, col]), pal[0]] as unknown as ExpressionSpecification,
        }});
      }
    }
  }

  // Sombra desplazada bajo el país resaltado: parece que sobresale del mapa. El atlas no la lleva: en la referencia,
  // al otro lado del filo la crema está limpia desde el primer píxel.
  // Uniones redondas: con las esquinas en punta (por defecto), la costa dentada dibujaba picos largos que
  // cambiaban de forma de un fotograma a otro y la costa parecía hervir.
  if (id !== 'atlas') {
    capas.push({id: 'mm-pais-sombra', type: 'line', source: 'ne-paises', layout: UNIONES, paint: {
      'line-color': '#2A1C10',
      'line-opacity': ['*', 0.18, ['coalesce', ['feature-state', 'opBorde'], 0]],
      'line-width': ['interpolate', ['linear'], ['zoom'], 2, 2, 6, 4, 9, 7],
      'line-blur': ['interpolate', ['linear'], ['zoom'], 2, 2, 6, 4, 9, 6],
      'line-translate': [2, 5], 'line-translate-anchor': 'viewport',
    }});
  }
  // Resaltado de países por feature-state: color y opacidad cambian por fotograma.
  capas.push({id: 'mm-pais-relleno', type: 'fill', source: 'ne-paises', paint: {
    'fill-color': ['coalesce', ['feature-state', 'color'], '#000000'],
    'fill-opacity': ['coalesce', ['feature-state', 'op'], 0],
  }});

  // Control territorial: debajo del relieve, como los países resaltados.
  capas.push({id: 'mm-territorio', type: 'fill', source: 'mm-territorios', paint: {
    'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'op']}});
  // Relieve nítido de los estilos de imagen: aquí, como el del atlas, y no junto a su imagen. El suelo del plano de ciudad
  // y la cobertura del suelo (opaca en «coberturas», al 90 % en el grabado) se insertan antes de mm-pais-sombra: junto a la
  // imagen quedaba debajo de ellos y a z10 la selva del Congo seguía lisa (15-11).
  if (esImagen(id) && ESTILOS_RELIEVE_NITIDO.includes(id)) capas.push(relieveNitido(c, 1, id));

  if (esVectorPropio && id !== 'satelite' && !esImagen(id)) {
    capas.push({id: 'lagos', type: 'fill', source: 'ne-lagos', paint: {
      'fill-color': id === 'atlas' ? colorLagoAtlas(c.lago) : c.lago}});
  }

  if ((o.relieve || id === 'realista' || id === 'videojuego' || id === 'atlas') && !esImagen(id)) {
    // Relieve fijo (imagen de atlas pre-calculada): solo marca las montañas y es idéntico en cada fotograma.
    // El atlas no lo usa: llega solo a z7 (borroso de cerca), tiñe de pardo y mete grano en las llanuras.
    if (id !== 'atlas') {
      capas.push({id: 'relieve', type: 'raster', source: 'relieve-fijo', paint: {
        // De cerca (zoom 7+) el relieve se suaviza: su grano fino de colinas, en movimiento, parecía hervir.
        'raster-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, Math.min(1, 0.35 + c.intensidadRelieve),
          7, Math.min(1, 0.35 + c.intensidadRelieve) * 0.55, 8.5, Math.min(1, 0.35 + c.intensidadRelieve) * 0.3,
          // Lo ampliado cede del todo donde ya hay sombreado de 30 m (relieve nítido o el propio del documental): a z10 el
          // relieve fijo de z7 dejaba manchas blandas de luz sobre el agua (bahía de Nueva York, documental, 15-11).
          ...(ESTILOS_RELIEVE_NITIDO.includes(id) || id === 'documental' ? [ENTRA_NITIDO[1] + 1, 0] : [])] as unknown as ExpressionSpecification,
        'raster-fade-duration': 0, 'raster-resampling': 'linear'}});
      if (ESTILOS_RELIEVE_NITIDO.includes(id)) capas.push(relieveNitido(c, FUERZA_NITIDO[id] ?? 1));
    }
    if (id === 'atlas') capas.push(...(o.acabado === 'hiperreal' ? relieveHiperreal() : [relieveAtlas()]));
    // Encima, el relieve nítido: sombras pardas y luces cálidas que tiñen el color del país sin taparlo.
    else if (id === 'videojuego') {
      // Relieve de juego: sombras duras y frías, luces cálidas, el sol desde el noroeste como en los RTS.
      capas.push({id: 'relieve-detalle', type: 'hillshade', source: 'dem-detalle', paint: {
        'hillshade-method': 'combined',
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 3, 0.85, 6, 1, 9, 1],
        'hillshade-shadow-color': 'rgba(20,28,60,0.9)',
        'hillshade-highlight-color': 'rgba(255,236,190,0.55)',
        'hillshade-accent-color': 'rgba(20,28,60,0.4)',
        'hillshade-illumination-direction': 315,
      }} as LayerSpecification);
    } else if (id === 'documental' || id === 'geopolitico') {
      capas.push({id: 'relieve-detalle', type: 'hillshade', source: 'dem-detalle', paint: {
        'hillshade-method': 'combined',
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 6, 0.9, 9, 1],
        'hillshade-shadow-color': 'rgba(48,28,12,0.95)',
        'hillshade-highlight-color': 'rgba(255,250,240,0.5)',
        'hillshade-accent-color': 'rgba(48,28,12,0.35)',
        'hillshade-illumination-direction': 315,
      }} as LayerSpecification);
    }
    // El relieve es solo de tierra: el mar se vuelve a pintar encima (terrazas lisas, como en la referencia).
    // El mar de encima tiene EXACTAMENTE la costa de los países (scripts/preparar-oceano.mjs: mundo menos la unión de
    // paises.geojson, y las terrazas de ≥200 m recortadas a ese mar). Con la costa de la batimetría (más tosca), el mar
    // mordía la tierra y la línea del borde quedaba separada del color del país, con huecos.
    if (id === 'atlas') {
      capas.push({id: 'mar-encima', type: 'fill', source: 'ne-oceano', paint: {
        'fill-color': terrazasActivas[0] as string, 'fill-antialias': true}});
      capas.push({id: 'mar-terrazas', type: 'fill', source: 'ne-terrazas', paint: {
        'fill-color': ['step', ['get', 'prof'], ...terrazasActivas] as unknown as ExpressionSpecification,
        'fill-antialias': true}});
      // Mar continuo por profundidad (GEBCO) con los mismos colores del atlas, desde escala de región (crítico 11-11, PC
      // t=20: los polígonos de terrazas de Natural Earth se leían como cortes rectos a z ≥ 6). De lejos, las terrazas
      // clásicas; de cerca, el mismo degradado sin escalones. Sin teselas GEBCO (204) quedan las terrazas.
      const pares: [number, string][] = [[0, terrazasActivas[0] as string]];
      for (let k = 1; k + 1 < terrazasActivas.length; k += 2) pares.push([-(terrazasActivas[k] as number), terrazasActivas[k + 1] as string]);
      capas.push({id: 'mar-atlas-continuo', type: 'color-relief', source: FUENTE_GEBCO, paint: {
        'color-relief-color': ['interpolate', ['linear'], ['elevation'], -11000, pares.at(-1)![1],
          ...pares.slice().reverse().flatMap(([m, col]) => [m, col]), 1, 'rgba(0,0,0,0)'] as unknown as ExpressionSpecification,
        // Y se va a escala de ciudad: GEBCO tiene celdas de ~450 m y a z14 su línea de 0 m dibujaba la costa en ESCALERA de
        // 40 px (barrido global 11-11, Nuuk atlas); ahí la costa la dan el mar de Natural Earth y el agua de OSM.
        'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0, 6, 1, 10.5, 1, 12, 0] as unknown as ExpressionSpecification}} as LayerSpecification);
      // Los lagos, otra vez encima del mar (y de las capas temáticas de áreas, que van justo debajo de él): si no, la
      // lluvia de África tapaba el Victoria y el Tanganica salía como una mancha de «2000 a 3000 mm».
      if (esVectorPropio) {
        capas.push({id: 'lagos-encima', type: 'fill', source: 'ne-lagos', paint: {'fill-color': colorLagoAtlas(c.lago)}});
      }
    }
  }

  if (esVectorPropio) {
    // Atlas sin la capa de ríos: aun así los GRANDES (rango ≤ 3 de Natural Earth: Amazonas, Nilo, Misisipi, Danubio…)
    // se ven, finos y del color del agua del atlas (barrido global 11-11: Manaos a z6 sin el Amazonas).
    if (!o.rios && id === 'atlas') {
      capas.push({id: 'rios-mayores', type: 'line', source: 'ne-rios', minzoom: 3.5, filter: ['<=', ['coalesce', ['get', 'rank'], 9], 3],
        layout: UNIONES, paint: {'line-color': c.rio, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3.5, 0, 4.5, 0.85] as unknown as ExpressionSpecification,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 6, 1.4, 9, 2.4] as unknown as ExpressionSpecification}});
    }
    const hidroOsm = o.rios && HIDRO_OSM.includes(id);
    if (o.rios && id !== 'satelite' && id !== 'tierra') {
      capas.push({id: 'rios', type: 'line', source: 'ne-rios', minzoom: 2.5, layout: UNIONES, paint: {
        'line-color': c.rio,
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 6, 1.2, 9, 2.2],
        // Con la red de OSM, los ríos de Natural Earth (1:10 millones) ceden: los dos trazos del mismo río, desplazados, se
        // leían dobles.
        ...(hidroOsm ? {'line-opacity': ['interpolate', ['linear'], ['zoom'], HIDRO_OSM_Z[0], 1, HIDRO_OSM_Z[1], 0]} : {}),
      }} as LayerSpecification);
    }
    if (hidroOsm) capas.push(...capasHidroOsm(id, c));
    if (o.provincias) {
      capas.push({id: 'provincias', type: 'line', source: 'ne-provincias', minzoom: 3, paint: {
        'line-color': c.provincia, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 8, 1.2],
        'line-dasharray': [3, 2],
      }});
    }
    // Solo fronteras en tierra: la costa no lleva trazo, el contraste lo da el mar (como en la referencia).
    // Atlas: 1–2 px a 960 que oscurecen ×0,90, casi igual de finas cerca y lejos.
    // Estilos de imagen: sin divisiones políticas. La capa existe (épocas y capas temáticas se anclan a ella) pero
    // oculta; las fronteras que hagan falta las dibuja el elemento que las pide (país resaltado, época…).
    capas.push({id: 'fronteras', type: 'line', source: 'ne-fronteras',
      layout: esImagen(id) ? {...UNIONES, visibility: 'none'} : UNIONES, paint: {
      'line-color': c.frontera,
      'line-width': id === 'atlas' ? ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.5, 9, 2]
        : ['interpolate', ['linear'], ['zoom'], 1, 0.5, 4, 1, 7, 1.8, 10, 2.6],
    }});
  } else if (o.provincias) {
    capas.push({id: 'provincias', type: 'line', source: 'ne-provincias', minzoom: 3, paint: {
      'line-color': c.provincia, 'line-width': 1, 'line-dasharray': [3, 2]}});
  }
  return capas;
};
/**
 * Red hidrográfica de OpenStreetMap a escala de región (16-11, «minimal» en la selva del Congo a z6: nitidez de detalle 1,3
 * frente a 3,8 de Positron real del mismo encuadre). Positron dibuja los ríos y el agua de OSM (OpenMapTiles) desde z4; nuestro
 * «minimal» solo llevaba los ríos de Natural Earth (el Congo, el Lomami y poco más) y su selva era papel en blanco. Mismas
 * teselas que el plano de ciudad (FUENTE_CIUDAD), en las tintas del estilo; el agua del mar no (la ponen sus tintas por
 * profundidad). Entra de z4,5 a z5,5 mientras ceden los ríos de Natural Earth: nunca los dos trazos del mismo río.
 * Desde el 16-11 (encargo cartografia-rotulos) en todos los estilos de carta con ríos: Liberty, Bright, National Geographic,
 * Esri Topo y OpenTopoMap REALES nombran y dibujan la red de OSM a z6–12 (Marsella: el Huveaune, el Arc y el étang de Berre;
 * Nueva York: el Passaic, el Hackensack y el Bronx River); nuestros estilos solo los ríos de 1:10 millones. Con el río y el
 * ancho de cada estilo (ANCHO_HIDRO). Fuera: los de foto y noche (la imagen y la luz son el dato), «calles» (Liberty real ya
 * los trae), «coberturas» (sus ríos son transparentes: el agua la pone WorldCover) y el videojuego.
 */
export const HIDRO_OSM: EstiloId[] = ['minimal', 'documental', 'atlas', 'geopolitico', 'hipsometrico', 'realista', 'grabado'];
const HIDRO_OSM_Z: [number, number] = [4.5, 5.5];
/** Ancho de la red de OSM por estilo (× el de Positron): el atlas, fino como sus ríos mayores; el grabado, de buril. */
const ANCHO_HIDRO: Partial<Record<EstiloId, number>> = {atlas: 0.85, grabado: 0.8};
const capasHidroOsm = (id: EstiloId, c: Paleta): LayerSpecification[] => {
  const entra = ['interpolate', ['linear'], ['zoom'], HIDRO_OSM_Z[0], 0, HIDRO_OSM_Z[1], 1] as unknown as ExpressionSpecification;
  const k = ANCHO_HIDRO[id] ?? 1;
  return [
    {id: 'hidro-osm-agua', type: 'fill', source: FUENTE_CIUDAD, 'source-layer': 'water', minzoom: HIDRO_OSM_Z[0],
      filter: ['!=', ['get', 'class'], 'ocean'], paint: {'fill-color': c.lago, 'fill-opacity': entra, 'fill-antialias': true}},
    {id: 'hidro-osm-rios', type: 'line', source: FUENTE_CIUDAD, 'source-layer': 'waterway', minzoom: HIDRO_OSM_Z[0],
      filter: ['!=', ['get', 'brunnel'], 'tunnel'], layout: UNIONES, paint: {'line-color': c.rio, 'line-opacity': entra,
        // Ríos de 1–2 px como Positron; arroyos y canales finos y solo desde escala de región.
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'class'], 'river', 0.9 * k, 0.5 * k],
          10, ['match', ['get', 'class'], 'river', 1.6 * k, 0.8 * k], 14, ['match', ['get', 'class'], 'river', 2.6 * k, 1.3 * k]]}},
  ] as LayerSpecification[];
};

/** Zonas de pantalla de los rótulos del estilo Hiperreal (src/rotulos-hiperreal.ts). */
export const ZONAS_H = ['izq', 'cen', 'der'] as const;
export const ZONAS_V = ['arr', 'med', 'aba'] as const;

/** Anotaciones del proyecto: países resaltados (borde), zonas, rutas, pines y textos. */
const capasAnotacion = (id: EstiloId, c: Paleta): LayerSpecification[] => [
  // Foco: todo lo que no es la historia, oscurecido (los países protagonistas quedan iluminados).
  // Velo gris cálido y claro (no negro): apaga lo que no es la historia sin ensuciar el atlas.
  {id: 'mm-foco', type: 'fill', source: 'mm-foco', paint: {'fill-color': '#8C8379', 'fill-opacity': ['get', 'op']}},
  // Rayado de zonas en disputa o con guerrilla.
  {id: 'mm-tramas', type: 'fill', source: 'mm-tramas', paint: {'fill-pattern': ['get', 'img'], 'fill-opacity': ['get', 'op']}},
  // Corredores de tráfico: franja ancha y difusa con un filo fino en el centro (como la densidad de AIS).
  {id: 'mm-carriles-halo', type: 'line', source: 'mm-carriles', filter: ['==', ['get', 'estela'], 0], layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
    'line-color': ['get', 'color'], 'line-opacity': ['*', 0.22, ['get', 'op']], 'line-blur': 14,
    'line-width': ['interpolate', ['exponential', 2], ['zoom'], 3, 10, 6, 34, 9, 120]}},
  {id: 'mm-carriles', type: 'line', source: 'mm-carriles', filter: ['==', ['get', 'estela'], 0],
    layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
    'line-color': ['get', 'color'], 'line-opacity': ['*', 0.55, ['get', 'op']], 'line-width': 1.5, 'line-dasharray': [3, 3]}},
  // Estelas de los barcos: espuma blanca detrás de cada uno.
  {id: 'mm-estelas', type: 'line', source: 'mm-carriles', filter: ['==', ['get', 'estela'], 1],
    layout: {'line-cap': 'round'}, paint: {'line-color': '#FFFFFF', 'line-opacity': ['*', 0.55, ['get', 'op']],
    'line-width': ['interpolate', ['exponential', 2], ['zoom'], 4, 1.5, 7, 4, 9, 9], 'line-blur': 2}},
  // Atlas: filo casi negro (el color del país ×0,2) de 2–3 px a 960, igual de visible cerca y lejos.
  {id: 'mm-pais-borde', type: 'line', source: 'ne-paises', layout: UNIONES, paint: {
    'line-color': ['coalesce', ['feature-state', 'borde'], c.frontera],
    'line-opacity': ['coalesce', ['feature-state', 'opBorde'], 0],
    'line-width': id === 'atlas' ? ['interpolate', ['linear'], ['zoom'], 1, 1.2, 5, 2, 9, 3]
      : ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.3, 9, 2.2],
  }},
  // Entre zonas de control el atlas no traza línea: el frente se lee solo por el cambio de color.
  ...(id === 'atlas' ? [] : [{id: 'mm-territorio-borde', type: 'line', source: 'mm-territorios', layout: UNIONES, paint: {
    'line-color': ['get', 'borde'], 'line-opacity': ['get', 'op'],
    'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1, 6, 2.2, 9, 3.5]}} as LayerSpecification]),
  {id: 'mm-zonas-relleno', type: 'fill', source: 'mm-zonas', paint: {
    'fill-color': ['get', 'color'], 'fill-opacity': ['*', ['coalesce', ['get', 'relleno'], 0.18], ['get', 'op']]}},
  {id: 'mm-zonas-borde', type: 'line', source: 'mm-zonas', filter: ['==', ['get', 'disc'], 1], paint: {
    'line-color': ['get', 'color'], 'line-opacity': ['get', 'op'], 'line-width': 2.5, 'line-dasharray': [2, 1.5]}},
  {id: 'mm-zonas-borde-continuo', type: 'line', source: 'mm-zonas', filter: ['==', ['get', 'disc'], 0], paint: {
    'line-color': ['get', 'color'], 'line-opacity': ['get', 'op'], 'line-width': 2.5}},
  // Resplandor suave bajo las rutas (se leen sobre cualquier fondo, como las líneas de luz de los documentales).
  {id: 'mm-rutas-halo', type: 'line', source: 'mm-rutas', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
    'line-color': ['get', 'color'], 'line-width': ['*', ['get', 'grosor'], 3.5], 'line-blur': ['*', ['get', 'grosor'], 2.5],
    'line-opacity': ['*', 0.28, ['get', 'op']]}},
  {id: 'mm-rutas-sombra', type: 'line', source: 'mm-rutas', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
    // Sombra proyectada del lado contrario al sol de las fotos de atlas (luz del noroeste): desplazada abajo-derecha,
    // más ancha y difusa con el grosor, como una cinta levantada sobre el relieve.
    'line-color': 'rgba(0,0,0,0.42)', 'line-width': ['+', ['get', 'grosor'], 3], 'line-blur': ['+', 2, ['*', ['get', 'grosor'], 0.5]],
    'line-opacity': ['get', 'op'], 'line-translate': [2.5, 3.5], 'line-translate-anchor': 'viewport'}},
  {id: 'mm-rutas', type: 'line', source: 'mm-rutas', filter: ['==', ['get', 'disc'], 0],
    layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
      'line-color': ['get', 'color'], 'line-width': ['get', 'grosor'], 'line-opacity': ['get', 'op']}},
  // Filo de luz: cinta clara fina desplazada hacia el sol sobre la ruta continua (volumen de tubo, no trazo plano).
  {id: 'mm-rutas-filo', type: 'line', source: 'mm-rutas', filter: ['==', ['get', 'disc'], 0],
    layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
      'line-color': '#FFFFFF', 'line-width': ['*', ['get', 'grosor'], 0.3], 'line-blur': ['*', ['get', 'grosor'], 0.15],
      'line-opacity': ['*', 0.35, ['get', 'op']], 'line-translate': [-0.6, -0.8], 'line-translate-anchor': 'viewport'}},
  // Brillo de avance: la cabeza del trazo (último 18 %) se enciende hacia el blanco, como la punta de luz de las rutas
  // de los documentales; con el trazo animado, el brillo viaja con la punta (line-progress se recalcula cada fotograma).
  {id: 'mm-rutas-avance', type: 'line', source: 'mm-rutas', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
    'line-width': ['*', ['get', 'grosor'], 1.6], 'line-blur': ['*', ['get', 'grosor'], 0.6], 'line-opacity': ['get', 'op'],
    'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(255,255,255,0)', 0.82, 'rgba(255,255,255,0)',
      0.97, 'rgba(255,250,235,0.55)', 1, 'rgba(255,255,255,0.85)']}},
  {id: 'mm-rutas-disc', type: 'line', source: 'mm-rutas', filter: ['==', ['get', 'disc'], 1],
    layout: {'line-cap': 'butt', 'line-join': 'round'}, paint: {
      'line-color': ['get', 'color'], 'line-width': ['get', 'grosor'], 'line-opacity': ['get', 'op'],
      'line-dasharray': [2, 1.4]}},
  // Flechas de ataque gruesas: sombra suave, relleno y filo claro.
  {id: 'mm-ataques-sombra', type: 'line', source: 'mm-ataques', paint: {
    'line-color': '#000000', 'line-width': 10, 'line-blur': 10, 'line-opacity': ['*', 0.28, ['get', 'op']], 'line-translate': [4, 6]}},
  // Flecha en 3D: placa extruida con canto sombreado (se ve en perspectiva al inclinar la cámara).
  {id: 'mm-ataques', type: 'fill-extrusion', source: 'mm-ataques', paint: {
    'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'altura'], 'fill-extrusion-base': 0,
    'fill-extrusion-opacity': 0.96, 'fill-extrusion-vertical-gradient': true}},
  // Flecha de maniobra antigua: filo de tinta sepia (como en los atlas de batallas del s. XIX).
  {id: 'mm-ataques-tinta', type: 'line', source: 'mm-ataques', filter: ['==', ['get', 'antigua'], 1], layout: {'line-join': 'miter'}, paint: {
    'line-color': '#2B2118', 'line-width': 2.2, 'line-opacity': ['*', 0.9, ['get', 'op']]}},
  // Unidades que viajan por una ruta (drones, aviones, misiles): tumbadas sobre el mapa y orientadas al rumbo.
  {id: 'mm-moviles', type: 'symbol', source: 'mm-moviles', layout: {
    'icon-image': ['get', 'img'], 'icon-rotate': ['get', 'rumbo'], 'icon-rotation-alignment': 'map',
    'icon-pitch-alignment': 'map', 'icon-size': ['*', 0.95, ['get', 'tam']], 'icon-allow-overlap': true,
    'icon-ignore-placement': true}, paint: {'icon-opacity': ['get', 'op']}},
  // Cabeza de flecha 3D (src/capas.ts, cabezaFlecha3d): sombra difusa sobre el relieve y cuña extruida con canto.
  {id: 'mm-flechas3d-sombra', type: 'fill', source: 'mm-flechas3d', paint: {
    'fill-color': '#000000', 'fill-opacity': ['*', 0.3, ['get', 'op']], 'fill-translate': [3, 4], 'fill-translate-anchor': 'viewport',
    'fill-antialias': true}},
  {id: 'mm-flechas3d', type: 'fill-extrusion', source: 'mm-flechas3d', paint: {
    'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'altura'], 'fill-extrusion-base': 0,
    'fill-extrusion-opacity': 0.97, 'fill-extrusion-vertical-gradient': true}},
  {id: 'mm-flechas', type: 'symbol', source: 'mm-flechas', layout: {
    'icon-image': 'mm-flecha', 'icon-rotate': ['get', 'rumbo'], 'icon-rotation-alignment': 'map',
    'icon-pitch-alignment': 'map', 'icon-size': ['/', ['get', 'grosor'], 7], 'icon-allow-overlap': true,
    'icon-ignore-placement': true}, paint: {'icon-color': ['get', 'color'], 'icon-opacity': ['get', 'op']}},
  {id: 'mm-pins-pulso', type: 'circle', source: 'mm-pins', filter: ['==', ['get', 'estilo'], 'pulso'], paint: {
    'circle-color': ['get', 'color'], 'circle-radius': ['get', 'radioPulso'], 'circle-opacity': ['get', 'opPulso'],
    'circle-pitch-alignment': 'map'}},
  {id: 'mm-pins-punto', type: 'circle', source: 'mm-pins', filter: ['!', ['in', ['get', 'estilo'], ['literal', ['ficha', 'modelo']]]], paint: {
    'circle-color': ['get', 'color'], 'circle-radius': ['*', ['get', 'escala'], ['match', ['get', 'estilo'], 'capital', 9, 8]],
    'circle-opacity': ['get', 'op'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': ['*', ['get', 'escala'], 3],
    'circle-stroke-opacity': ['get', 'op']}},
];

/**
 * Espaciado de los rótulos de país del atlas, en em. Medido en el render: con 0,12 el paso entre letras es ≈2,1 veces
 * la altura de mayúscula en pantalla (KUWAIT de f_0156: 2,2–2,3; IRAN de f_0059: ≈2,0). Con 0,3 salía 2,5.
 */
export const ESPACIADO_PAIS = 0.12;

/**
 * Posiciones del rótulo de país del atlas, en orden: centrado y, si choca con una capital (que se coloca antes), media
 * línea, una línea o línea y media más abajo o más arriba. Un desplazamiento lateral leería raro.
 */
export const ANCLAS_PAIS = ['literal', ['center', [0, 0], 'top', [0, 0.15], 'bottom', [0, -0.15], 'top', [0, 0.7], 'bottom', [0, -0.7],
  'top', [0, 1.3], 'bottom', [0, -1.3], 'top', [0, 2], 'bottom', [0, -2]]] as unknown as ExpressionSpecification;

/** Radio del punto de ciudad del atlas (px a 960): capital y ciudad a z4, capital y ciudad a z8 (×1,42 por nivel). */
const RADIO_PUNTO = [3.9, 2.6, 15.9, 10.5];

/**
 * Tamaño del rótulo de país del atlas: crece con el mapa (×1,37 por nivel) y se reduce con el rango del país (1 los
 * grandes, ~0,55 los micro: LIECHTENSTEIN no puede medir lo que FRANCIA) y con su holgura (el diámetro del mayor círculo
 * que cabe en el país, en km, de scripts/mejorar-etiquetas.mjs) frente al largo del nombre: el país crece ×2 por nivel
 * y el rótulo ×1,37, así que ISRAEL o BARÉIN van pequeños en un plano general y enteros de cerca. Los de la historia
 * (pleno) no se reducen por rango, pero sí por holgura: PALESTINA a tamaño pleno tapaba Israel, Líbano y Jordania.
 */
/** Estado 'borde' del rótulo de país (capas.ts): 0 si se saldría del cuadro (un «KINA FASO» cortado no se pinta). */
// 'duplicado': el país tiene en este plano un rótulo extra en su parte visible (capas.ts, rotulosExtra); el de su punto
// de siempre se apaga para que no salgan dos (RUSIA dos veces en Irán vertical).
export const BORDE_PAIS: ExpressionSpecification = ['*', ['coalesce', ['feature-state', 'borde'], 1],
  ['case', ['boolean', ['feature-state', 'duplicado'], false], 0, 1],
  // 'tapado': pisa una cartela o un texto de la pieza (capas.ts, apagarPaisesTapados).
  ['case', ['boolean', ['feature-state', 'tapado'], false], 0, 1]];
/** Opacidad de los rótulos de la historia del atlas (0,56; 0,8 sobre una capa de áreas), con su estado de borde. */
// Sobre un relleno oscuro (feature-state 'oscuro', capas.ts) el nombre va en crema casi opaco.
export const OSCURO_PAIS: ExpressionSpecification = ['boolean', ['feature-state', 'oscuro'], false];
export const opacidadHistoriaAtlas = (base = 0.56): ExpressionSpecification => ['*', ['case', OSCURO_PAIS, 0.95, base], BORDE_PAIS];
/** Halo del rótulo de la historia: pardo sobre relleno oscuro, el dado (crema o color de la tierra) en lo demás. */
export const haloHistoriaAtlas = (claro: string): ExpressionSpecification => ['case', OSCURO_PAIS, 'rgba(40,30,20,0.45)', claro];

/** Lo mismo que tamanoPaisAtlas, en JS: tamaño en px del rótulo de un país (capas.ts mide si cabe en el cuadro). */
export const tamanoPaisPx = (q: Record<string, unknown>, zoom: number, esc = 1, pleno = false) => {
  const tramo = (x: number, pts: number[]) => {
    if (x <= pts[0]) return pts[1];
    for (let i = 2; i < pts.length; i += 2) {
      if (x <= pts[i]) return pts[i - 1] + ((pts[i + 1] - pts[i - 1]) * (x - pts[i - 2])) / (pts[i] - pts[i - 2]);
    }
    return pts[pts.length - 1];
  };
  const num = (v: unknown, d: number) => (v == null || !Number.isFinite(Number(v)) ? d : Number(v));
  const rango = Math.min(tramo(num(q.rank, 5), [3, 1, 4, 0.86, 5, 0.72, 6, 0.6, 8, 0.55]),
    tramo(num(q.min_label, 5), [2, 1, 3, 0.8, 4, 0.7, 5, 0.6, 6, 0.55]));
  const letras = Math.max(3, String(q.nombre ?? 'xxxxxx').length);
  const holgura = (k: number) => Math.max(pleno ? 0.5 : 0.45, Math.min(1, (k * num(q.holgura, 2000)) / letras));
  const f = (k: number) => (pleno ? holgura(k) : Math.min(rango, holgura(k)));
  // 'escala': el rótulo extra de un país que no cabe a tamaño pleno en su parte visible se escribe más pequeño (capas.ts).
  const k = num(q.escala, 1);
  const [a, b] = [25.5 * esc * f(0.035) * k, 92 * esc * f(0.159) * k];
  const z = Math.min(8, Math.max(4, zoom));
  return a + (b - a) * ((1.37 ** (z - 4) - 1) / (1.37 ** 4 - 1));
};

/**
 * Tamaño en px del rótulo de país de los estilos que no son el atlas (de pie, mirando a cámara): el mismo tramo lineal
 * que su 'text-size' en capasEtiquetas (12 − rango/2 a z1, 18 − rango/2 a z4, 26 − 2·rango a z7). Sin rango, la
 * expresión de MapLibre falla y usa su valor por defecto (16 px). capas.ts mide con él si un texto de la pieza lo tapa.
 */
export const tamanoPaisPlanoPx = (q: Record<string, unknown>, zoom: number, esc = 1) => {
  const r = Number(q.rank);
  if (q.rank == null || !Number.isFinite(r)) return 16;
  const pts: [number, number][] = [[1, 12 - r / 2], [4, 18 - r / 2], [7, 26 - 2 * r]];
  const z = Math.min(7, Math.max(1, zoom));
  const i = z <= 4 ? 0 : 1;
  const [[z0, a], [z1, b]] = [pts[i], pts[i + 1]];
  return esc * (a + ((b - a) * (z - z0)) / (z1 - z0));
};

export const tamanoPaisAtlas = (esc = 1, pleno = false): ExpressionSpecification => {
  // El menor de dos factores: por rango y por min_label (RUANDA tiene rango 3, pero entra tarde: es pequeña).
  const rango = ['min',
    ['interpolate', ['linear'], ['coalesce', ['get', 'rank'], 5], 3, 1, 4, 0.86, 5, 0.72, 6, 0.6, 8, 0.55],
    ['interpolate', ['linear'], ['coalesce', ['get', 'min_label'], 5], 2, 1, 3, 0.8, 4, 0.7, 5, 0.6, 6, 0.55]];
  // Holgura por letra × k: k medido para que a z4 ISRAEL (84 km, 6 letras) quede a la mitad y EGIPTO entero.
  const holgura = (k: number) => ['max', pleno ? 0.5 : 0.45, ['min', 1, ['*', k,
    ['/', ['coalesce', ['get', 'holgura'], 2000], ['max', 3, ['length', ['coalesce', ['get', 'nombre'], 'xxxxxx']]]]]]];
  const f = (k: number) => (pleno ? holgura(k) : ['min', rango, holgura(k)]);
  const k = ['coalesce', ['get', 'escala'], 1];
  return ['interpolate', ['exponential', 1.37], ['zoom'], 4, ['*', 25.5 * esc, f(0.035), k], 8, ['*', 92 * esc, f(0.159), k]] as unknown as ExpressionSpecification;
};

/**
 * Opacidad del rótulo de país del atlas: cada país entra de golpe (0 o 0,56, sin estados intermedios) cuando el mapa
 * llega a su min_label de Natural Earth + 0,25. Así un plano general no amontona LUXEMBURGO sobre REPÚBLICA CHECA, y al
 * acercarse los pequeños aparecen. (Los países de la historia van en su propia capa y se rotulan siempre.)
 */
export const opacidadPaisAtlas = (base = 0.56): ExpressionSpecification => {
  const paradas: unknown[] = [];
  for (let z = 0; z <= 11; z += 0.25) {
    paradas.push(z, ['case', ['<=', ['coalesce', ['get', 'min_label'], 5], z + 0.25], ['*', base, BORDE_PAIS], 0]);
  }
  // Escalón, no fundido: con zoom fraccionario y cámara fija, un fundido por zoom dejaba LIBERIA o SUIZA a medias
  // (blanquecinos al 10–30 %), que parecía un error. Si hace falta un fundido, sale del tiempo, no del zoom.
  return ['step', ['zoom'], paradas[1], ...paradas.slice(2)] as unknown as ExpressionSpecification;
};

/**
 * Filtro que deja fuera los rótulos de opciones.ocultarRotulos: países (ISO de Natural Earth, o id/nombre de la entidad
 * de una época) y ciudades del mapa base (por nombre: 'Moscú' o 'Moscow'; se van el punto y el nombre). `true` si no
 * hay ninguno.
 */
export const filtroSinOcultos = (o: Partial<OpcionesEstilo>): ExpressionSpecification | true => {
  const lista = (o.ocultarRotulos ?? []).map((x) => String(x).trim()).filter(Boolean);
  if (!lista.length) return true;
  const lit = ['literal', lista];
  return ['!', ['any', ...['iso', 'id', 'nombre', 'nombre_en'].map((k) => ['in', ['to-string', ['coalesce', ['get', k], '']], lit])]] as unknown as ExpressionSpecification;
};

const capasEtiquetas = (id: EstiloId, c: Paleta, o: OpcionesEstilo, rot: NonNullable<PresetEstilo['rotulos']> = {},
  escPuntos = 1): LayerSpecification[] => {
  const capas: LayerSpecification[] = [];
  if (id === 'calles') return capas;
  // Atlas: serifas y rótulos tumbados sobre el plano del mapa (se ven en perspectiva).
  // Hiperreal usa la colocación del atlas (países de la historia y vecinos, capitales fijas); la pintura se adapta al
  // final (crema con halo oscuro sobre la foto).
  const atlas = id === 'atlas' || id === 'hiperreal';
  // Hiperreal: la misma letra que el atlas (serifas; ciudades y mares en cursiva), en crema con halo oscuro sobre la foto.
  const serif = atlas;
  const fPais = serif ? FUENTE_TIMES : FUENTE_MEDIA;
  const fCiudad = serif ? FUENTE_TIMES_CURSIVA : FUENTE_REGULAR;
  const fCapital = serif ? FUENTE_TIMES_CURSIVA : FUENTE_MEDIA;
  const fMar = serif ? FUENTE_SERIFA_CURSIVA : FUENTE_CURSIVA;
  const plano = atlas ? {'text-pitch-alignment': 'map', 'text-rotation-alignment': 'map'} as const : {};
  if (o.mares) {
    capas.push({id: 'mares', type: 'symbol', source: 'ne-mares', minzoom: 1.5,
      filter: ['<=', ['coalesce', ['get', 'rank'], 9], 4],
      layout: {...plano, 'text-field': nombre(o), 'text-font': fMar, 'symbol-placement': 'point',
        'text-size': ['interpolate', ['linear'], ['zoom'], 2, 11, 6, 17], 'text-letter-spacing': 0.15,
        'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 9]},
      ...(id === 'hiperreal' ? {filter: ['all', ['<=', ['coalesce', ['get', 'rank'], 9], 4], ['!=', ['get', 'nombre_en'], 'Luzon Strait']]} : {}),
      paint: id === 'hiperreal' ? {'text-color': c.mar, 'text-halo-color': 'rgba(4,14,28,0.55)', 'text-halo-width': 1.2, 'text-halo-blur': 0.8}
        // Legible sobre cualquier fondo (relieve, satélite): halo fino del papel, apenas visible sobre el mar liso.
        : {'text-color': c.mar, 'text-halo-color': c.haloPais, 'text-halo-width': 0.8, 'text-halo-blur': 0.6}});
  }
  // Ciudades en su propia lista: en el atlas van encima de los países (se colocan antes y les ganan el sitio).
  const ciudades: LayerSpecification[] = [];
  if (o.ciudades) {
    const esCapital: ExpressionSpecification = ['==', ['get', 'capital'], 1];
    // Anclas del nombre en orden de preferencia (la primera es la habitual en la referencia: debajo a la izquierda),
    // cada una con su desfase en em (positivo = derecha y abajo) para no pisar el punto de radio r em.
    // Una sola posición: con varias, al moverse la cámara el nombre saltaba de un lado a otro del punto. Si no cabe, se
    // apaga (punto y nombre juntos), que en vídeo se nota menos que un salto.
    const anclasCiudad = (r: number) => ['top-right', [-0.15, r]];
    // Punto y nombre en el MISMO símbolo (icono + texto, sin icon-optional ni text-optional): si el nombre no cabe, el
    // punto tampoco sale. Con un círculo aparte quedaban puntos amarillos sin nombre (el círculo no entra en las
    // colisiones). El icono es un disco con filo dibujado en capas.ts ('mm-punto|relleno|filo|grosor', 15 px de radio).
    const radioIcono = 15;
    const tamIcono = (k: number) => ['interpolate', ['exponential', 1.42], ['zoom'],
      4, ['case', esCapital, RADIO_PUNTO[0] * k / radioIcono, RADIO_PUNTO[1] * k / radioIcono],
      8, ['case', esCapital, RADIO_PUNTO[2] * k / radioIcono, RADIO_PUNTO[3] * k / radioIcono],
      // A escala urbana el punto se encoge (sobre el plano de calles un disco de 40 px era tosco, Bogotá a z12, 09-11).
      9.5, ['case', esCapital, RADIO_PUNTO[2] * k / radioIcono, RADIO_PUNTO[3] * k / radioIcono],
      11.5, ['case', esCapital, 0.4 * RADIO_PUNTO[2] * k / radioIcono, 0.4 * RADIO_PUNTO[3] * k / radioIcono]];
    // A escala de calle (z ≥ 12) el punto se apaga y queda el nombre: el punto de Natural Earth yerra cientos de metros y
    // sobre el plano de OSM caía en el agua (Lagos, en la laguna) o en un barrio cualquiera (09-11).
    const tapada: ExpressionSpecification = ['-', 1, ['to-number', ['coalesce', ['feature-state', 'tapada'], 0]]];
    const opacidadPunto = ['interpolate', ['linear'], ['zoom'], 11.4, tapada, 12, 0];
    // Cada tramo de importancia entra a su zoom; los rangos no se solapan (si no, se duplican).
    const capa = (sufijo: string, minzoom: number, minRank: number, maxRank: number): LayerSpecification[] => [
      atlas
        // Atlas: Times negrita cursiva casi negra, sin halo, tumbada y pegada al punto. Lo más frecuente en la
        // referencia es debajo a la izquierda ('top-right' del texto en el punto). Las capitales no compiten por el
        // sitio (siempre salen, en la misma posición): en vídeo, un nombre que salta de ancla o se apaga se ve.
        // Ocupan su caja: los rótulos de país, que se colocan después, se apartan.
        // Tamaño medido como el de los países: «Kuwait City» tiene 21–22 px de mayúscula a z≈7,25 en f_0156, ya en
        // escorzo; de ahí 1,5 veces lo que daría esa altura de pie. El texto cuelga justo bajo el punto, con su borde
        // derecho en el centro del punto (como Kuwait City, Tehran o Hanoi): el desfase vertical cubre el radio del
        // punto (0,36–0,48 em en la capital, 0,24–0,32 en las demás).
        // Punto amarillo limón con filo negro que crece con el mapa (×1,42 por nivel); la capital es 1,5 veces una
        // ciudad; en vertical todo se multiplica por escPuntos (lado corto / 540).
        ? {id: `ciudades-texto-${sufijo}`, type: 'symbol', source: 'ne-ciudades', minzoom,
          filter: ['all', ['>=', ['get', 'rank'], minRank], ['<=', ['get', 'rank'], maxRank], filtroSinOcultos(o)],
          layout: {...plano, 'text-field': ['coalesce', nombre(o), ['get', 'nombre_local']], 'text-font': fCapital,
            'text-size': ['interpolate', ['exponential', 1.33], ['zoom'], 4, 13 * escPuntos, 8, 40 * escPuntos],
            'text-variable-anchor-offset': ['case', esCapital, ['literal', anclasCiudad(0.66)], ['literal', anclasCiudad(0.46)]],
            'text-max-width': 6, 'text-justify': 'auto',
            'symbol-sort-key': ['get', 'rank'], 'text-padding': 2,
            'icon-image': `mm-punto|${c.ciudad}|#000000|2.2`, 'icon-size': tamIcono(escPuntos),
            'icon-pitch-alignment': 'map', 'icon-rotation-alignment': 'map', 'icon-padding': 1,
            // Las capitales siempre salen, pero ocupan su sitio: el rótulo de país no puede pasarles por encima.
            // Debajo de un rótulo de la pieza, la ciudad se apaga (feature-state 'tapada', medido en capas.ts).
            'text-allow-overlap': maxRank <= 1, 'icon-allow-overlap': maxRank <= 1,
            'text-ignore-placement': false, 'icon-ignore-placement': false},
          paint: {'text-color': c.ciudadTexto, 'text-halo-color': c.haloCiudad, 'text-halo-width': 1, 'text-halo-blur': 0.6,
            'text-opacity': ['-', 1, ['to-number', ['coalesce', ['feature-state', 'tapada'], 0]]],
            'icon-opacity': opacidadPunto}} as unknown as LayerSpecification
        : {id: `ciudades-texto-${sufijo}`, type: 'symbol', source: 'ne-ciudades', minzoom,
          filter: ['all', ['>=', ['get', 'rank'], minRank], ['<=', ['get', 'rank'], maxRank], filtroSinOcultos(o)],
          layout: {'text-field': ['coalesce', nombre(o), ['get', 'nombre_local']], 'text-font': ['case', esCapital, ['literal', fCapital], ['literal', fCiudad]],
            'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 8, 16],
            'text-anchor': 'left',
            'text-offset': [0.6, 0], 'symbol-sort-key': ['get', 'rank'], 'text-padding': 4,
            'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
            'icon-image': `mm-punto|${c.ciudad}|${c.haloCiudad}|5`, 'icon-size': ['case', esCapital, 4.2 / radioIcono, 3 / radioIcono]},
          // Como en el atlas: bajo un rótulo de la pieza la ciudad se apaga, punto y nombre (feature-state 'tapada').
          paint: {'text-color': c.ciudadTexto, 'text-halo-color': c.haloCiudad, 'text-halo-width': 1.4,
            'text-opacity': ['-', 1, ['to-number', ['coalesce', ['feature-state', 'tapada'], 0]]],
            'icon-opacity': opacidadPunto}} as unknown as LayerSpecification,
    ];
    // El atlas es sobrio: solo capitales y grandes ciudades, como en la referencia.
    // A escala urbana (z ≥ ZOOM_URBANO) también la ciudad del sitio aunque sea mediana (rango 4–7): Necoclí, Boca Chica…
    if (atlas) ciudades.push(...capa('a', 2.5, 0, 1), ...capa('b', 5, 2, 3), ...capa('u', ZOOM_URBANO, 4, 7));
    // Los demás estilos, igual de contenidos: al acercarse, las ciudades pequeñas (Zhongli, Hsinchu…) tapaban el objetivo.
    else ciudades.push(...capa('a', 2.5, 0, 1), ...capa('b', 4.5, 2, 3), ...capa('c', 7, 4, 5), ...capa('u', ZOOM_URBANO, 6, 8));
  }
  // Fuera del atlas los países van después: las capas de arriba se colocan primero y ganan las colisiones. En el atlas,
  // al revés: el punto y el nombre de la capital mandan y el rótulo de país se aparta (Riad ya no cae sobre SAUDITA).
  if (!atlas) capas.push(...ciudades);
  if (o.etiquetasPaises) {
    const esc = rot.escala ?? 1;
    const layout = {
      ...plano,
      'text-field': rot.mayusculas === false ? nombre(o) : ['upcase', nombre(o)], 'text-font': fPais,
      // Atlas: el rótulo crece con el mapa (×1,37 por nivel), como en la referencia: altura de mayúscula en pantalla
      // ≈ 13,5·1,37^(z−4,84) px a 960. Tumbado, el escorzo de la cámara (55–60°) lo deja en ~0,6 de su alto, así que el
      // tamaño es 1,7 veces el que daría esa altura de pie (medido: KUWAIT de f_0156 tiene 31 px de mayúscula a
      // z≈7,25; con 54 a z8 salía de 20 px a z7,6). Los vecinos, además, según su rango (tamanoPaisAtlas).
      // La escala va dentro de cada parada: "zoom" solo puede ir en el interpolate de primer nivel.
      'text-size': atlas ? tamanoPaisAtlas(esc, true)
        : ['interpolate', ['linear'], ['zoom'],
          1, ['*', esc, ['-', 12, ['/', ['get', 'rank'], 2]]],
          4, ['*', esc, ['-', 18, ['/', ['get', 'rank'], 2]]],
          // A zoom alto, los países pequeños (Taiwán, Hong Kong) no deben tapar la isla con un rótulo enorme.
          7, ['*', esc, ['-', 26, ['*', 2, ['get', 'rank']]]]],
      'text-letter-spacing': rot.espaciado ?? (atlas ? ESPACIADO_PAIS : 0.14), 'text-max-width': atlas ? 30 : 7,
      'symbol-sort-key': ['coalesce', ['get', 'min_label'], 5], 'text-padding': 6,
    } as SymbolLayerSpecification['layout'];
    // Fuera bases militares, glaciares y territorios diminutos (min_label ≥ 6 en Natural Earth).
    const filtro = ['all', ['<', ['coalesce', ['get', 'min_label'], 5], 6], filtroSinOcultos(o)] as unknown as ExpressionSpecification;
    if (atlas) {
      // Atlas, en dos capas. Los vecinos (todos los que no son de la historia) entran según su min_label y el zoom, a
      // tamaño según su rango, y compiten por el sitio: un plano general ya no amontona LUXEMBURGO sobre REPÚBLICA
      // CHECA ni RUANDA sobre el CONGO. src/capas.ts deja aquí solo los que no son de la historia.
      capas.push({id: 'paises-etiquetas-vecinos', type: 'symbol', source: 'ne-etiquetas',
        // Fuera los microestados (holgura < 10: Vaticano, Mónaco, San Marino, Liechtenstein): su nombre no cabe y, al
        // apartarse de la capital vecina, «CIUDAD DEL VATICANO» acababa en el mar frente a la Toscana y echaba a Roma.
        filter: ['all', filtro, ['!=', ['coalesce', ['get', 'dependencia'], 0], 1], ['>=', ['coalesce', ['get', 'holgura'], 200], 10]],
        // Los nombres largos de vecinos, abreviados como en los atlas (RD DEL CONGO): enteros ocupaban media África y
        // echaban a los demás; y si aún no caben, en dos líneas.
        // Margen de colisión mínimo: la caja de un rótulo tumbado ya es más grande que sus letras.
        // Orden: min_label, adelantando a los países con más sitio (JORDANIA antes que PALESTINA).
        // Como los de la historia, se apartan de las capitales en vez de desaparecer (AFGANISTÁN junto a Kabul).
        // Margen de 8: con 1 (y aún con 4, en la parte lejana de un plano inclinado) SIRIA e IRAK quedaban pegados y se
        // leían como un solo rótulo.
        layout: {...layout, 'text-size': tamanoPaisAtlas(esc), 'text-max-width': 18, 'text-padding': 8,
          'text-variable-anchor-offset': ANCLAS_PAIS,
          'symbol-sort-key': ['-', ['coalesce', ['get', 'min_label'], 5],
            ['*', 0.6, ['ln', ['/', ['max', 5, ['coalesce', ['get', 'holgura'], 200]], 100]]]],
          'text-field': rot.mayusculas === false ? nombreCorto(o) : ['upcase', nombreCorto(o)]},
        paint: {'text-color': c.etiquetaPais, 'text-opacity': opacidadPaisAtlas(), 'text-halo-color': c.haloPais, 'text-halo-width': 1, 'text-halo-blur': 0.6}});
    }
    // Los de la historia (en el atlas; en los demás estilos, todos): siempre se pintan, a tamaño pleno, y apartan a los
    // vecinos. Un rótulo protagonista que se apaga y enciende al moverse la cámara se vería mucho en vídeo.
    capas.push({id: 'paises-etiquetas', type: 'symbol', source: 'ne-etiquetas',
      filter: atlas ? ['in', ['get', 'iso'], ['literal', []]] : filtro,
      // Atlas: sin pisar el punto ni el nombre de la capital, que se colocan antes: si el centro choca, se aparta
      // (ANCLAS_PAIS).
      // Atlas: fijos en su sitio. Antes competían con las capitales y, al moverse la cámara, saltaban de ancla o se
      // apagaban (COLOMBIA, VENEZUELA): en vídeo se veía amateur. Ahora siempre salen, centrados en su punto de rótulo,
      // y no echan a nadie (las capitales se colocan antes y tampoco se mueven). Pero sí reservan su sitio: un vecino que
      // chocaría con ellos no se pinta (MAURITANIA salía encima de MALÍ y NIGERIA cruzando BURKINA FASO).
      layout: {...layout, ...(atlas ? {'text-allow-overlap': true, 'text-ignore-placement': false, 'text-padding': 2,
        'text-anchor': 'center'} : {})},
      // Atlas: negro al 56 %, que oscurece los tres canales por igual (×0,44, como en la referencia), sin halo.
      paint: atlas
        // Con un halo crema suave: sobre el verde oscuro con relieve (TAIWÁN, FILIPINAS) el negro sin halo no se leía.
        // Sobre un relleno oscuro (feature-state 'oscuro', capas.ts) el nombre va en crema con halo pardo.
        ? {'text-color': ['case', OSCURO_PAIS, '#F7EFE3', c.etiquetaPais], 'text-opacity': opacidadHistoriaAtlas(),
          'text-halo-color': haloHistoriaAtlas('rgba(245,236,220,0.6)'),
          'text-halo-width': 1.5, 'text-halo-blur': 0.5}
        // Los demás estilos también llevan el estado 'borde': un texto de la pieza encima apaga el nombre (regla 16).
        : {'text-color': c.etiquetaPais, 'text-halo-color': c.haloPais, 'text-halo-width': 1.4, 'text-halo-blur': 0.5,
          'text-opacity': BORDE_PAIS}});
  }
  if (id === 'hiperreal') {
    // Países en el área visible (src/rotulos-hiperreal.ts) y estrechos clave (solo Hiperreal). Van DEBAJO de las
    // ciudades: MapLibre coloca primero lo de arriba, así las capitales (Amán, Nicosia) ganan el sitio y el nombre de
    // país, que comparte la colisión, se aparta o cede.
    capas.push({id: 'hiper-paises', type: 'symbol', source: 'hiper-etiquetas',
      filter: ['all', ['<', ['coalesce', ['get', 'min_label'], 5], 6], filtroSinOcultos(o)] as unknown as ExpressionSpecification,
      layout: {'text-field': ['upcase', nombreCorto(o)], 'text-font': FUENTE_TIMES, 'text-letter-spacing': 0.14,
        'text-size': ['interpolate', ['linear'], ['zoom'],
          2, ['*', ['coalesce', ['get', 'escala'], 1], ['-', 15, ['get', 'rank']]],
          5, ['*', ['coalesce', ['get', 'escala'], 1], ['-', 22, ['get', 'rank']]],
          8, ['*', ['coalesce', ['get', 'escala'], 1], ['-', 30, ['*', 1.5, ['get', 'rank']]]]],
        // Si en su punto choca (ISRAEL junto a Amán), se pone al lado, sin tapar a nadie.
        'text-variable-anchor': ['center', 'left', 'right', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
        'text-radial-offset': 0.9,
        'text-max-width': 9, 'text-padding': 3, 'text-allow-overlap': false, 'text-ignore-placement': false,
        'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'visible'], 0]]} as unknown as SymbolLayerSpecification['layout'],
      // A escala de ciudad (z ≥ 10) el nombre del país sobra y tapaba la ciudad («ESTADOS UNIDOS» partido sobre el puerto
      // de Honolulu, «EAU» sobre Deira: cazador de errores, 09-11): se funde entre z 9,5 y 10,5.
      paint: {'text-color': c.etiquetaPais, 'text-halo-color': c.haloPais, 'text-halo-width': 1.8, 'text-halo-blur': 0.6,
        'text-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 1, 10.5, 0]}, maxzoom: 10.5} as SymbolLayerSpecification);
    capas.push({id: 'hiper-estrechos', type: 'symbol', source: 'hiper-estrechos', minzoom: 3.5,
      layout: {'text-field': nombre(o), 'text-font': FUENTE_SERIFA_CURSIVA, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 13, 8, 20],
        'text-letter-spacing': 0.08, 'text-max-width': 8, 'text-padding': 3} as unknown as SymbolLayerSpecification['layout'],
      paint: {'text-color': c.mar, 'text-halo-color': 'rgba(4,14,28,0.6)', 'text-halo-width': 1.3, 'text-halo-blur': 0.6}});
  }
  if (atlas) capas.push(...ciudades);
  if (id === 'hiperreal') {
    // Las ciudades van encima (se colocan primero) y los países, ya sin solaparse, se apartan de ellas (IRAK pisaba a
    // Bagdad). Tamaño de país contenido (el del atlas crece ×1,37 por nivel: a z6–7 IRÁN u OMÁN no cabían y no salía
    // ninguno). Países en crema a plena opacidad con halo oscuro (en gris al 56 % del atlas no se leían sobre la foto),
    // margen de colisión menor y algo más pequeños para que entren todos los vecinos (SIRIA, JORDANIA, EGIPTO…).
    for (const l of capas) {
      if (l.type !== 'symbol' || !l.paint) continue;
      const pt = l.paint as Record<string, unknown>;
      const lay = (l.layout ?? {}) as Record<string, unknown>;
      const pais = l.id.startsWith('paises-etiquetas');
      // Nada se monta: ni las capitales (en el atlas siempre salen) pisan a un país ni al revés (IRAK y Bagdad).
      // Las ciudades, con cuatro posiciones para el nombre: si una choca, prueba otra antes de apagarse.
      // Capitales menores (Damasco, Amán, Nicosia: rango 2–3) desde z3,5 (en el atlas, desde 5).
      if (l.id === 'ciudades-texto-b') (l as {minzoom?: number}).minzoom = 3.5;
      if (l.id.startsWith('ciudades-')) Object.assign(lay, {'text-allow-overlap': false, 'icon-allow-overlap': false, 'text-optional': true});
      // Los rótulos de Natural Earth (un punto fijo por país) se apagan: los sustituye hiper-paises.
      if (l.id.startsWith('paises-etiquetas')) lay.visibility = 'none';
      if (pais) Object.assign(lay, {'text-padding': 2, 'text-allow-overlap': false,
        'text-size': ['interpolate', ['linear'], ['zoom'], 2, ['-', 15, ['get', 'rank']], 5, ['-', 22, ['get', 'rank']],
          8, ['-', 30, ['*', 1.5, ['get', 'rank']]]]});
      if ('text-color' in pt) Object.assign(pt, {'text-color': l.id === 'mares' ? c.mar : pais ? c.etiquetaPais : c.ciudadTexto,
        'text-halo-color': c.haloPais, 'text-halo-width': pais ? 1.8 : 1.4, 'text-halo-blur': 0.6, ...(pais ? {'text-opacity': BORDE_PAIS} : {})});
    }
  }
  if (id === 'hiperreal') {
    // Nombres siempre HACIA DENTRO del cuadro: cada capa de ciudades y la de estrechos se reparte en 9 copias por zona de
    // la pantalla (izquierda/centro/derecha × arriba/medio/abajo; src/rotulos-hiperreal.ts les pone el filtro de su zona
    // en cada fotograma). Cerca del borde derecho el texto va a la izquierda del punto, cerca del de abajo, encima…
    // Así nada se corta y no hace falta esconder ciudades junto al borde (Taipéi, Ciudad de Kuwait).
    const zonas: LayerSpecification[] = [];
    for (const l of capas) {
      if (!(l.id.startsWith('ciudades-texto') || l.id === 'hiper-estrechos')) {
        zonas.push(l);
        continue;
      }
      const d = l.id === 'hiper-estrechos' ? 0 : 0.15;
      const v = l.id === 'hiper-estrechos' ? 0 : 0.5;
      for (const h of ZONAS_H) for (const vv of ZONAS_V) {
        const anclas: unknown[] = [];
        const lados = h === 'izq' ? ['left'] : h === 'der' ? ['right'] : ['right', 'left'];
        const alturas = vv === 'arr' ? ['top'] : vv === 'aba' ? ['bottom'] : ['top', 'bottom'];
        for (const al of alturas) for (const la of lados) {
          // 'top-left' = el texto cuelga a la derecha y debajo del punto.
          anclas.push(`${al}-${la}`, [la === 'left' ? d : -d, al === 'top' ? v : -v]);
        }
        const lay = {...(l.layout ?? {}), 'text-variable-anchor-offset': anclas} as Record<string, unknown>;
        delete lay['text-anchor'];
        delete lay['text-offset'];
        delete lay['text-variable-anchor'];
        delete lay['text-radial-offset'];
        zonas.push({...l, id: `${l.id}~${h}-${vv}`, layout: lay} as LayerSpecification);
      }
    }
    return zonas;
  }
  return capas;
};

/** Etiquetas de pines y textos libres: siempre arriba del todo. */
const capasTextoProyecto = (serifa = false, atlas = false, tipo: Tipografia | null = null, placa = false): LayerSpecification[] => {
  // Letra de los rótulos: la del juego elegido o, si no hay, la del estilo (Times en el atlas, Garamond en el documental).
  // Con placa (cartela oscura de cara a la cámara) el rótulo es un gráfico del vídeo, no un nombre del mapa: va en la letra
  // de las demás placas (Inter de la telemetría, la leyenda y las cifras; src/lenguaje-grafico.ts). La Times dentro de la
  // placa oscura mezclaba dos registros en el mismo plano (QA 12-11: «CORDILLERA DE LOS ANDES» junto a «UN PAÍS DE…»).
  const recta = tipo?.recta ?? (placa ? FUENTE_PLACA : atlas ? FUENTE_TIMES : serifa ? FUENTE_SERIFA : FUENTE_MEDIA);
  const cursiva = tipo?.cursiva ?? (placa ? FUENTE_PLACA_CURSIVA : atlas ? FUENTE_TIMES_CURSIVA : serifa ? FUENTE_SERIFA_CURSIVA : FUENTE_CURSIVA);
  const esc = tipo?.escala ?? 1;
  return [
  // Figuras 3D extruidas.
  {id: 'mm-columnas', type: 'fill-extrusion', source: 'mm-columnas', paint: {
    'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'altura'],
    'fill-extrusion-base': ['get', 'base'], 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': true}},
  // Fichas de pie: sombra en el suelo y la ficha mirando a cámara.
  {id: 'mm-fichas-sombra', type: 'circle', source: 'mm-pins', filter: ['==', ['get', 'estilo'], 'ficha'], paint: {
    'circle-color': '#1A120A', 'circle-radius': ['*', 13, ['get', 'tam'], ['get', 'escala']], 'circle-blur': 0.9,
    'circle-opacity': ['*', 0.45, ['get', 'op']], 'circle-pitch-alignment': 'map', 'circle-translate': [6, 2]}},
  {id: 'mm-fichas', type: 'symbol', source: 'mm-pins', filter: ['==', ['get', 'estilo'], 'ficha'], layout: {
    'icon-image': ['get', 'ficha'], 'icon-anchor': 'bottom', 'icon-size': ['*', 0.9, ['get', 'tam'], ['get', 'escala']],
    'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport'},
  paint: {'icon-opacity': ['get', 'op']}},
  // Atlas: la cartela de papel va en la Times del resto (Tinos), un cuarto más pequeña: con letra de palo a 20 px se
  // leía como un rótulo de interfaz y no como la cartela impresa de la leyenda.
  // Sin texto no hay cartela: con icon-text-fit, un texto vacío dejaba el papel solo, un cuadro blanco (extremos de la
  // ruta medida de Tunja, 20-10; docs/APRENDIZAJES.md, regla 18). Igual en el halo, el chip y la placa.
  {id: 'mm-pins-papel', type: 'symbol', source: 'mm-pins', filter: ['all', ['==', ['get', 'etiqueta'], 'papel'], CON_TEXTO], layout: {
    'text-field': ['get', 'texto'], 'text-font': atlas || tipo ? recta : FUENTE_MEDIA, 'text-size': (atlas ? 15 : 20) * esc,
    'text-letter-spacing': atlas ? 0.02 : 0.06,
    // Con piezas 3D la etiqueta va debajo de la pieza (encima la taparía, porque la pieza tiene altura).
    'text-anchor': ['case', ['==', ['get', 'estilo'], 'modelo'], 'top', 'bottom'],
    // offset: el que fija capas.ts (encajarRotulos) para que la cartela quepa en el cuadro.
    'text-offset': ['case', ['has', 'offset'], ['array', 'number', 2, ['get', 'offset']], ['==', ['get', 'estilo'], 'ficha'], ['literal', [0, -5.4]],
      ['==', ['get', 'estilo'], 'modelo'], ['literal', [0, 1.5]], ['literal', [0, -1.6]]], 'text-max-width': 30, 'text-allow-overlap': true, 'text-ignore-placement': true,
    'icon-image': 'mm-papel', 'icon-text-fit': 'both', 'icon-text-fit-padding': [8, 14, 6, 14],
    'icon-allow-overlap': true, 'icon-ignore-placement': true},
  paint: {'text-color': '#1A1A17', 'text-opacity': ['get', 'op'], 'icon-opacity': ['get', 'op']}},
  {id: 'mm-pins-halo', type: 'symbol', source: 'mm-pins', filter: ['all', ['==', ['get', 'etiqueta'], 'halo'], CON_TEXTO], layout: {
    'text-field': ['get', 'texto'], 'text-font': FUENTE_MEDIA, 'text-size': 20, 'text-letter-spacing': 0.06,
    'text-anchor': ['case', ['==', ['get', 'estilo'], 'modelo'], 'top', 'bottom'],
    'text-offset': ['case', ['has', 'offset'], ['array', 'number', 2, ['get', 'offset']], ['==', ['get', 'estilo'], 'ficha'], ['literal', [0, -5]],
      ['==', ['get', 'estilo'], 'modelo'], ['literal', [0, 1.3]], ['literal', [0, -1.1]]], 'text-max-width': 30, 'text-allow-overlap': true, 'text-ignore-placement': true},
  paint: {'text-color': '#FFFFFF', 'text-halo-color': 'rgba(0,0,0,0.8)', 'text-halo-width': 2, 'text-opacity': ['get', 'op']}},
  // Etiquetas con dato (columnas): ficha oscura de cara a la cámara, texto crema; nunca tumbadas ni tapadas por la pieza.
  // Líneas guía de los rótulos que encajarRotulos (capas.ts) ha tenido que apartar de su punto para que quepan en el cuadro.
  {id: 'mm-guias', type: 'line', source: 'mm-guias', filter: ['==', ['geometry-type'], 'LineString'], layout: {'line-cap': 'round'},
    paint: {'line-color': atlas ? '#2A2520' : '#FFFFFF', 'line-width': 1.4, 'line-opacity': ['*', 0.85, ['get', 'op']]}},
  {id: 'mm-guias-punto', type: 'circle', source: 'mm-guias', filter: ['==', ['geometry-type'], 'Point'], paint: {
    'circle-color': atlas ? '#2A2520' : '#FFFFFF', 'circle-radius': 2.4, 'circle-opacity': ['*', 0.9, ['get', 'op']],
    'circle-stroke-color': atlas ? 'rgba(250,245,236,0.9)' : 'rgba(0,0,0,0.6)', 'circle-stroke-width': 1}},
  {id: 'mm-rotulos-chip', type: 'symbol', source: 'mm-textos', filter: ['all', ['==', ['get', 'chip'], 1], CON_TEXTO], layout: {
    'text-field': ['get', 'texto'], 'text-font': FUENTE_MEDIA, 'text-size': ['get', 'tamano'], 'text-letter-spacing': 0.06,
    // Encima de la columna: el desplazamiento (en ems) lo calcula capas.ts con el alto de la columna en pantalla.
    'text-anchor': 'bottom', 'text-offset': ['get', 'subir'], 'text-line-height': 1.25, 'text-max-width': 30,
    'text-pitch-alignment': 'viewport', 'text-rotation-alignment': 'viewport',
    'text-allow-overlap': true, 'text-ignore-placement': true,
    'icon-image': 'mm-chip', 'icon-text-fit': 'both', 'icon-text-fit-padding': [6, 10, 5, 10],
    'icon-allow-overlap': true, 'icon-ignore-placement': true},
  paint: {'text-color': ['get', 'color'], 'text-opacity': ['get', 'op'], 'icon-opacity': ['get', 'op']}},
  {id: 'mm-textos', type: 'symbol', source: 'mm-textos', filter: ['all', ['!=', ['get', 'chip'], 1], CON_TEXTO], layout: {
    'text-field': ['get', 'texto'],
    // En el atlas, los rótulos de la pieza van en serifa (como los de la referencia), no en letra de palo: la misma
    // Times que los países y las ciudades, tumbada sobre el mapa como ellos.
    'text-font': ['case', ['==', ['get', 'cursiva'], 1], ['literal', cursiva], ['literal', recta]],
    // Tamaño mínimo legible (rótulos de 12 px tumbados sobre el relieve no se leían), igualado al ancho de la Tinos.
    // tamPx / maxAncho: el cuerpo y el ancho que fija capas.ts (encajarRotulos) para que el rótulo quepa en el cuadro.
    'text-size': ['coalesce', ['get', 'tamPx'], esc === 1 ? ['max', ['get', 'tamano'], 16] : ['*', esc, ['max', ['get', 'tamano'], 16]]],
    'text-letter-spacing': ['get', 'espaciado'], 'text-max-width': ['coalesce', ['get', 'maxAncho'], 14],
    // Siempre sale; las ciudades que tapa de verdad se apagan (capas.ts, ciudadesTapadas).
    'text-allow-overlap': true, 'text-ignore-placement': true,
    // Placa (16-10): ni el halo crema ni el blanco con halo de tinta se leían sobre relieves cargados. Placa oscura de
    // cara a la cámara con letra clara: se lee igual sobre cualquier fondo, como las cartelas de los documentales.
    ...(placa ? {'text-pitch-alignment': 'viewport', 'text-rotation-alignment': 'viewport',
      // Sin placa (sinPlaca: 1) el rótulo de un país sobre ese mismo país en vertical: la caja tapaba la isla entera (capas.ts).
      'icon-image': ['case', ['==', ['get', 'sinPlaca'], 1], '', 'mm-placa'],
      'icon-text-fit': 'both', 'icon-text-fit-padding': [5, 11, 4, 11], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport'} as const
      : atlas ? {'text-pitch-alignment': 'map', 'text-rotation-alignment': 'map'} as const : {'text-pitch-alignment': 'viewport'} as const)},
  // Atlas: halo crema suave para que el rótulo de la pieza se lea sobre el relieve y el mar (sin halo se perdía).
  // Halo más ancho y casi opaco (16-10): sobre relieves intensos («EE. UU. BOMBARDEA» en Irán) el de 1,8 px no despegaba.
  paint: placa ? {'text-color': ['case', ['==', ['get', 'sinPlaca'], 1], ['get', 'color'], '#F7F1E6'], 'text-opacity': ['get', 'op'], 'icon-opacity': ['get', 'op'],
    'text-halo-color': ['case', ['==', ['get', 'invertido'], 1], ['get', 'halo'], 'rgba(250,245,236,0.97)'],
    'text-halo-width': ['case', ['==', ['get', 'sinPlaca'], 1], 2.6, 0]}
    : {'text-color': ['get', 'color'], 'text-opacity': ['get', 'op'], 'text-halo-color': atlas ? ['case', ['==', ['get', 'invertido'], 1], ['get', 'halo'], 'rgba(250,245,236,0.97)'] : ['get', 'halo'],
    'text-halo-width': atlas ? ['case', ['==', ['get', 'invertido'], 1], 3, 2.6] : 1.6, 'text-halo-blur': atlas ? 0.3 : 0}},
  // Borrador mientras se dibuja una ruta.
  {id: 'mm-borrador-linea', type: 'line', source: 'mm-borrador', paint: {
    'line-color': '#FF5A36', 'line-width': 3, 'line-dasharray': [1, 1]}},
  {id: 'mm-borrador-puntos', type: 'circle', source: 'mm-borrador', filter: ['==', ['geometry-type'], 'Point'], paint: {
    'circle-color': '#FFFFFF', 'circle-radius': 5, 'circle-stroke-color': '#FF5A36', 'circle-stroke-width': 2}},
  ];
};

let estiloCallesCache: StyleSpecification | null = null;

/** Capas de liberty que van ENCIMA del suelo (agua, vías, edificios, límites): el relieve de «calles» va justo debajo. */
const ENCIMA_DEL_SUELO = new Set(['waterway', 'water', 'transportation', 'aeroway', 'building', 'boundary']);
/**
 * «Calles» (16-11): capasBase deja el relieve (fijo y de 30 m) al final de la base, encima de las vías, los ríos y el agua de
 * liberty; aquí baja entre sus cubiertas de suelo y lo que va encima, como en los demás estilos (la luz del relieve, después).
 */
const relieveAlSueloCalles = (capas: LayerSpecification[]) => {
  const rel = capas.filter((l) => l.id === 'relieve' || l.id === 'relieve-nitido');
  for (const l of rel) capas.splice(capas.indexOf(l), 1);
  const k = capas.findIndex((l) => ENCIMA_DEL_SUELO.has((l as {'source-layer'?: string})['source-layer'] ?? '')
    || l.type === 'symbol' || l.id.startsWith('mm-'));
  capas.splice(k < 0 ? capas.length : k, 0, ...rel);
};
/**
 * Con la cobertura de WorldCover (10 m) en «calles», los polígonos de bosque y pasto de OSM ceden en el mismo fundido en que
 * ella entra: en la selva del Congo esos polígonos tienen huecos de borde recto (el blanco entre bosques de su captura real a
 * z10) y, encima de la cobertura, doblaban el verde con sus bordes.
 */
const cederCubiertasOsm = (capas: LayerSpecification[]) => {
  const desde = AJUSTES_COBERTURA.calles?.desde;
  if (desde == null || !capas.some((l) => l.id === 'cobertura-suelo')) return;
  capas.forEach((l, i) => {
    if (l.id !== 'landcover_wood' && l.id !== 'landcover_grass') return;
    // Copia: las capas vienen de la caché del estilo de OpenFreeMap (estiloCallesCache), que no se toca.
    const p = (l as {paint?: Record<string, unknown>}).paint ?? {};
    const v = typeof p['fill-opacity'] === 'number' ? p['fill-opacity'] : 1;
    capas[i] = {...l, paint: {...p, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], desde - 0.2, v, desde + 1.3, 0]}} as LayerSpecification;
  });
};

/** Construye el estilo completo. El mismo estilo se usa en el editor y en la exportación. */
/**
 * Escala de los puntos y nombres de ciudad según el formato: lado corto del encuadre CSS (alto de referencia 540) / 540.
 * 1 en 16:9; 0,5625 en vertical 9:16.
 */
export const escalaPuntos = (ancho: number, alto: number) => Math.min(1, Math.min(anchoReferencia(ancho, alto), ALTO_REFERENCIA) / ALTO_REFERENCIA);

/** Estilos sobre los que se superpone el plano de ciudad ('calles' ya es OSM; el satélite lleva su foto). */
export const admitePlanoCiudad = (id: EstiloId) => id !== 'calles' && id !== 'satelite';
/**
 * Estilos cuya base es una foto de satélite real (Hiperreal: EOX Sentinel-2): a escala urbana la ciudad ya está en la
 * imagen. Nada de rellenos planos encima (mancha urbana, suelo y agua del plano de OSM): eran las «bachas» lisas que
 * tapaban la foto en el despegue de Necoclí (10-11). scripts/prueba-hiperreal-bachas.mjs lo vigila.
 */
export const ESTILOS_FOTO: EstiloId[] = ['hiperreal'];
/**
 * Estilos con foto de satélite a escala de región (EOX, 10 m): sin mancha urbana de Natural Earth encima (su trama tapaba la
 * ciudad real de la foto). «Tierra» desde el 15-11 (fotoTierraRegional). A escala de ciudad «tierra» sigue con su plano: con
 * el suelo de foto (relevo del hiperreal) la estepa de Járkov a z14 salía blanda y rayada (detalle 7,0 y rayas 6,9 frente a
 * 27,6 del plano; la foto EOX sola a esa escala mide 2,2).
 */
export const ESTILOS_SIN_MANCHA: EstiloId[] = ['hiperreal', 'tierra'];
/**
 * ¿Lleva el estilo la mancha urbana? Todos menos los que ya traen la ciudad (calles, satélite, foto), los de foto de región
 * (ESTILOS_SIN_MANCHA) y los de luces de noche (luces, noche-dramatica): allí la ciudad es su luz, de OSM
 * (src/luces-noche.ts), no un polígono de 1:10 millones.
 */
export const manchaUrbanaActiva = (id: EstiloId, o: OpcionesEstilo) =>
  Boolean(o.manchaUrbana) && id !== 'calles' && id !== 'satelite' && !conLuces(id) && !ESTILOS_FOTO.includes(id)
  && !ESTILOS_SIN_MANCHA.includes(id);
/** Escala urbana: desde este zoom salen también los nombres de las ciudades medianas del sitio (capa 'ciudades-texto-u'). */
export const ZOOM_URBANO = 9;
/** Zoom desde el que se ve la mancha urbana (entra en un nivel: z7,5 → z8,5). */
export const ZOOM_MANCHA = 7.5;
const rgbHex = (h: string) => /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
/** Mezcla dos colores hex (k = 0 → a, 1 → b); si alguno no es hex, devuelve b. */
const mezclarHex = (a: string, b: string, k: number) => {
  const [x, y] = [rgbHex(a), rgbHex(b)];
  if (!x || !y) return b;
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('').toUpperCase();
};
/**
 * Capas de la mancha urbana: relleno del color de la tierra oscurecido hacia la tinta de las ciudades, y un filo fino
 * (sin trama de manzanas inventadas). Con el plano de OSM encendido se aclara al llegar sus
 * calles (z10,5–12) para no ensuciarlas; sin él (o sin internet) se queda.
 */
const capasMancha = (id: EstiloId, c: Paleta, conPlano: boolean): LayerSpecification[] => {
  const oscuro = ['noche', 'noche-dramatica'].includes(id) || (rgbHex(c.tierra) ?? [200]).reduce((a, b) => a + b, 0) / 3 < 90;
  const tinta = oscuro ? '#E8D9B0' : (rgbHex(c.ciudadTexto) ? c.ciudadTexto : '#2B2420');
  // Sobre el suelo urbano, no sobre el verde de vegetación del estilo (realista: la mancha de Madrid salía verde).
  const suelo = sueloCiudad(c.tierra);
  const relleno = mezclarHex(suelo, tinta, oscuro ? 0.22 : 0.2);
  const filo = mezclarHex(suelo, tinta, 0.5);
  const z = ZOOM_MANCHA;
  // Con el plano, la trama (manzanas de mentira) se va del todo al llegar las calles reales (z11,5) y el relleno se queda
  // en un tono que marca dónde acaba la ciudad.
  // Con cobertura del suelo gráfica (WorldCover 10 m: su clase «urbano» ya dibuja la ciudad con su forma real), la mancha
  // de Natural Earth se va antes de verse tosca: a z10 eran polígonos grises de lados rectos sobre las montañas
  // (barrido global 11-11, Chamonix y Cusco en atlas). Entra de lejos, donde la cobertura aún no está.
  const cob = AJUSTES_COBERTURA[id];
  const relevo = cob?.modo === 'g' && cob.desde <= 9 ? Math.max(z + 1.2, cob.desde + 1.3) : null;
  const op = (max: number, fin = 0.4): ExpressionSpecification => (relevo != null
    ? ['interpolate', ['linear'], ['zoom'], z, 0, z + 1, max, relevo, max, relevo + 0.8, 0]
    : conPlano
    ? ['interpolate', ['linear'], ['zoom'], z, 0, z + 1, max, 10.5, max, 11.5, max * fin]
    : ['interpolate', ['linear'], ['zoom'], z, 0, z + 1, max]) as unknown as ExpressionSpecification;
  return [
    {id: 'urbano-relleno', type: 'fill', source: 'ne-urbano', minzoom: z, paint: {'fill-color': relleno, 'fill-opacity': op(0.75), 'fill-antialias': true}},
    // Sin trama de manzanas: era un azulejo de 64 px de cuadraditos inventados que, repetido, se leía como una rejilla
    // de cuadros sobre las llanuras urbanas (Taiwán occidental, lámina de relieve 11-11). La ciudad real la pone el plano
    // de OSM; de lejos basta el relleno y el filo.
    {id: 'urbano-filo', type: 'line', source: 'ne-urbano', minzoom: z, paint: {'line-color': filo, 'line-opacity': op(0.7, 0.5),
      'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 12, 1.4] as unknown as ExpressionSpecification}},
  ] as LayerSpecification[];
};
/** Colores y letra del plano de ciudad: la tierra y el agua del juego activo, rótulos con la letra del estilo. */
/**
 * Suelo del plano de ciudad: la tierra del estilo, salvo si es verde de vegetación (realista, videojuego, tierra…): con
 * ella una ciudad entera salía verde, como un parque (Madrid en realista, 09-11). Allí el suelo urbano es hormigón y
 * asfalto claros (un gris cálido con un poco del tono del estilo) y el verde queda para parques y jardines de OSM.
 */
export const sueloCiudad = (tierra: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(tierra);
  if (!m) return tierra;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  if (!(g > r + 8 && g > b + 8)) return tierra;
  const base = [0xBD, 0xB5, 0xA6];
  return '#' + [r, g, b].map((v, i) => Math.round(v * 0.2 + base[i] * 0.8).toString(16).padStart(2, '0')).join('');
};

/**
 * Estilos que nombran los lugares de OSM a escala de región (src/ciudad2d.ts capasLugaresOsm; 16-11): los de carta, que en su
 * género real (Positron, Liberty, National Geographic, Esri Topo, OpenTopoMap) nombran pueblos y aldeas a z8–12. Fuera: los
 * de foto (la imagen es el dato), «calles» (Liberty ya los trae), los de noche (la ciudad es su luz) y el videojuego.
 * Solo con las ciudades encendidas; con «solo la historia» se ocultan (src/capas.ts rotulosDeLaHistoria).
 */
export const LUGARES_OSM: EstiloId[] = ['minimal', 'documental', 'atlas', 'geopolitico', 'hipsometrico', 'realista', 'coberturas', 'grabado'];
const paramsCiudad = (id: EstiloId, c: Paleta, o: OpcionesEstilo, esc: number): ParamsCiudad => ({
  lugares: LUGARES_OSM.includes(id) && o.ciudades,
  // Atlas: sus ciudades van en Times negrita cursiva (CaspianReport); sus pueblos, en la misma letra, más pequeña.
  letraLugares: id === 'atlas' ? {ciudad: FUENTE_TIMES_CURSIVA, pueblo: FUENTE_TIMES_CURSIVA} : undefined,
  // Sobre la foto (Hiperreal) los rótulos van en claro con halo oscuro: se calculan como sobre una tierra oscura.
  tierra: ESTILOS_FOTO.includes(id) ? '#2A2E26' : sueloCiudad(c.tierra),
  foto: ESTILOS_FOTO.includes(id),
  fotoAlta: imagenAltaActiva,
  conCobertura: AJUSTES_COBERTURA[id]?.modo === 'g' && (o as {texturasSuelo?: boolean}).texturasSuelo !== false,
  sobreFoto: id === 'tierra',
  lanzamiento: Boolean((o as {planoLanzamiento?: boolean}).planoLanzamiento),
  noche: esNoche(id),
  luces: conLuces(id),
  agua: id === 'atlas' ? juegoAtlas.orilla : c.lago,
  aguaFondo: id === 'atlas' ? juegoAtlas.fondo : undefined,
  tinta: c.ciudadTexto.startsWith('#') && c.ciudadTexto.length === 7 ? c.ciudadTexto : '#333333',
  // Minimal en los grises de positron (parque y bosque de OSM), como su cobertura (pal=positron).
  verdes: id === 'minimal' ? {verde: '#E6E9E5', bosque: '#DCE0DC'} : undefined,
  grises: id === 'minimal' ? {urbano: '#EAEAE6', edificio: '#EAEAE5', edificioBorde: '#DBDBDA'} : undefined,
  idioma: o.idioma,
  letra: id === 'atlas' || id === 'documental'
    ? {recta: FUENTE_REGULAR, media: FUENTE_MEDIA, cursiva: FUENTE_SERIFA_CURSIVA, serifa: FUENTE_TIMES}
    : {recta: FUENTE_REGULAR, media: FUENTE_MEDIA, cursiva: FUENTE_CURSIVA, serifa: FUENTE_MEDIA},
  esc,
});

// ── Luz del relieve en TODOS los estilos (servidor/relieve-luz.mjs) ───────────────────────────────────────────────
// Sombreado multidireccional + sombras proyectadas del sol real (src/sol-mapa.ts: lugar, fecha y hora) + oclusión del
// cielo, precalculados por tesela en el servidor desde Copernicus GLO-30 (30 m; Terrarium de reserva). Sombra fría y luz
// cálida con alfa (terreno llano transparente): los gráficos ganan profundidad sin volverse foto; los de foto, la sombra
// larga de la hora. Encima del suelo y del sombreado propio de cada estilo, debajo de fronteras, calles y rótulos.
export const FUENTE_LUZ = 'luz-relieve';
/** Opacidad de la capa por estilo: foto, moderada (la imagen ya trae su luz); noche, solo un poco; gráficos, plena. */
// «Más brutal» (11-11): ~+30 % de presencia del relieve en todos los estilos (crestas y valles que se leen, sombras
// proyectadas del sol bajo visibles); el llano sigue transparente, así que no es un filtro: solo pesa donde hay relieve.
// «minimal» 0,65 → 0,45 y «calles» 0,6 → 0,5 (16-11): con el sombreado de 30 m ya debajo, la luz entera oscurecía la selva del
// Congo a escala de calle (luz 0,71 frente a 0,82 a z10; Positron y Liberty reales: 0,87–0,94 a todos los zooms).
export const OPACIDAD_LUZ: Record<string, number> = {hiperreal: 0.5, satelite: 0.45, tierra: 0.5, noche: 0.5, luces: 0.4,
  'noche-dramatica': 0.45, minimal: 0.45, calles: 0.5, videojuego: 0.7, grabado: 0.65, documental: 0.68, atlas: 0.78,
  geopolitico: 0.78, realista: 0.78, hipsometrico: 0.72, coberturas: 0.75};
export const opacidadLuz = (id: EstiloId, o: Partial<OpcionesEstilo>) =>
  (esHiperreal(id, o) ? OPACIDAD_LUZ.hiperreal : OPACIDAD_LUZ[id] ?? 0.78);
/** URL de las teselas de luz para el sol del mapa (cuantizado como el servidor: misma caché). */
/** Estilos con sombreado propio: la capa solo añade sombras proyectadas y oclusión del cielo (sin doble sombreado). */
export const SOLO_SOMBRAS_LUZ = new Set(['atlas', 'geopolitico', 'realista', 'hiperreal', 'satelite', 'tierra', 'documental', 'videojuego', 'coberturas', 'grabado']);
export const modoLuz = (id: EstiloId, o: Partial<OpcionesEstilo>) => (SOLO_SOMBRAS_LUZ.has(id) || esHiperreal(id, o) ? 's' : 'c');
/**
 * Azimut de la luz propia del estilo cuando no es el sol: los gráficos sombrean desde el noroeste (315°,
 * convención cartográfica y referencia medida). Sus sombras proyectadas van con ESA luz (si no, la sombra caería sobre
 * las caras que el sombreado del estilo ilumina y aclararía las oscuras: el contraste bajaba de 0,48 a 0,41).
 */
export const azimutPropio = (id: EstiloId, o: Partial<OpcionesEstilo>) =>
  (['hiperreal', 'satelite', 'tierra'].includes(id) || esHiperreal(id, o) ? null : 315);
export const urlLuzRelieve = (o: Partial<OpcionesEstilo>, base = '', modo = 'c', azFijo: number | null = null) => {
  const sol = solMapa(o as OpcionesEstilo);
  const az = ((Math.round((azFijo ?? sol.azimut) / 5) * 5) % 360 + 360) % 360;
  const el = sol.elevacion < 20 ? Math.round(sol.elevacion) : Math.round(sol.elevacion / 5) * 5;
  return `${base}luz-relieve/{z}/{x}/{y}.png?az=${az}&el=${el}&m=${modo}`;
};
/**
 * Luz del relieve a escala de calle en los estilos claros (16-11): en la selva del Congo la luz entera de z14–17 hundía «minimal»
 * de 0,83 de luz a z10 a 0,72 (otro estilo; Positron real: 0,87–0,94 a todos los zooms). De z12 a z15 baja a este factor.
 */
const LUZ_CERCA: Partial<Record<EstiloId, number>> = {minimal: 0.6};
export const capaLuzRelieve = (id: EstiloId, o: Partial<OpcionesEstilo>): LayerSpecification => ({
  id: 'luz-relieve', type: 'raster', source: FUENTE_LUZ, minzoom: 3,
  paint: {'raster-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0, 4, opacidadLuz(id, o),
    ...(LUZ_CERCA[id] != null ? [12, opacidadLuz(id, o)] : []), 15, opacidadLuz(id, o) * (LUZ_CERCA[id] ?? 1),
    17, opacidadLuz(id, o) * (LUZ_CERCA[id] ?? 1) * 0.6] as unknown as ExpressionSpecification,
    'raster-resampling': 'linear', 'raster-fade-duration': 0},
});
/** Dónde va: tras el último sombreado (o relleno de suelo) antes de la primera línea; si no, al final de la base. */
/**
 * Líneas que son SUELO y no trazo (16-11, «calles» en la selva del Congo a z14: retazos de relieve con bandas lisas entre
 * ellos): el margen de tierra de sueloRecortado es una línea de ~1,8 km de ancho, opaca y del color del suelo, que también se
 * traza por los bordes de recorte de cada tesela del GeoJSON; con la luz del relieve DEBAJO de ella, esas franjas tapaban el
 * relieve tesela a tesela. Y el contorno de los parques de liberty va entre sus rellenos de suelo.
 */
const lineaDeSuelo = (l: LayerSpecification) =>
  l.id.endsWith('suelo-margen') || (l as {'source-layer'?: string})['source-layer'] === 'park';
export const indiceLuzRelieve = (capas: LayerSpecification[]) => {
  const linea = capas.findIndex((l) => (l.type === 'line' && !lineaDeSuelo(l)) || l.type === 'symbol');
  const tope = linea < 0 ? capas.length : linea;
  let i = -1;
  for (let k = 0; k < tope; k++) if (capas[k].type === 'hillshade' || capas[k].type === 'fill' || capas[k].type === 'raster' || capas[k].type === 'background') i = k;
  // Nunca debajo del sombreado propio del estilo (15-11): en el grabado la primera línea son las líneas de agua (2.ª capa) y
  // la luz quedaba bajo la tierra opaca, sin verse en ningún plano.
  const sombreado = Math.max(...['relieve-nitido', 'relieve-detalle'].map((id) => capas.findIndex((l) => l.id === id)));
  return Math.max(i, sombreado) + 1;
};

/**
 * Noche a escala de ciudad: la luna también bajo el plano de ciudad (su suelo es opaco desde z10,4: sin esto, de cerca
 * volvía la tierra plana) y las luces de la ciudad de OSM, encima del plano y debajo de las anotaciones y los rótulos.
 */
/** Con plano de ciudad, la luna de región cede a la de ciudad (integrarNoche) donde entra el suelo opaco del plano. */
const lunaRegion = (op: [number, number][], o: OpcionesEstilo): [number, number][] =>
  (o.ciudad ? productoRampas(op, [[10.4, 1], [11, 0]]) : op);
const integrarNoche = (capas: LayerSpecification[], sources: Record<string, SourceSpecification>, id: EstiloId, o: OpcionesEstilo) => {
  const idx = (x: string) => capas.findIndex((l) => l.id === x);
  // Encima del suelo del plano y de la cobertura de clases (lisa por clase a escala de región), debajo del grano y los usos.
  const iSuelo = Math.max(idx('plano-suelo-margen'), idx('plano-suelo-margen') >= 0 ? idx('cobertura-suelo') : -1);
  if (iSuelo >= 0) {
    const luna = capasLuna(id, id === 'noche' ? [[10.4, 0], [11, 0.85], [12.5, 0.85], [14, 0]] : [[10.4, 0], [11, 0.8], [13, 0.8], [14.2, 0]])
      .filter((l) => l.id === 'luna-suelo').map((l) => ({...l, id: 'luna-ciudad', minzoom: 10.3}) as LayerSpecification);
    capas.splice(iSuelo + 1, 0, ...luna);
  }
  if (!conLuces(id) || (!o.ciudad && !o.ciudad3d) || (o as {lucesCiudad?: boolean}).lucesCiudad === false) return;
  sources[FUENTE_CIUDAD] ??= fuenteCiudad();
  // Luz urbana a escala de región (servidor/luces-teselas.mjs): calles de dos niveles más abajo × Black Marble.
  // Teselas de 512 px declaradas a 256 (23-11, encargo noche-luz-iss): MapLibre pide las del nivel siguiente y las ve a 2:1. A
  // 1:1, con el centro en cualquier fracción de píxel, el remuestreo lineal promediaba cada píxel con sus vecinos (medio
  // píxel en los dos ejes) y la trama de calles salía blanda: detalle fino de la ciudad 7,0 en el navegador frente a 10,2
  // de la tesela y 12,1 de ISS035 en el mismo encuadre.
  sources[FUENTE_LUZ_URBANA] = {type: 'raster', tiles: [`${abs('./')}${rutaLuzUrbana(id)}`], tileSize: LADO_LUZ_URBANA, minzoom: 8, maxzoom: 12,
    attribution: '© OpenStreetMap · NASA Black Marble · GHSL © UE'};
  const i3d = capas.findIndex((l) => l.id.startsWith('ee-ciudad-'));
  const iFoco = idx('mm-foco');
  capas.splice(i3d >= 0 ? i3d : iFoco >= 0 ? iFoco : capas.length, 0, ...capasLucesCiudad(FUENTE_CIUDAD, id === 'luces' ? 1 : 0.85));
};

export const construirEstilo = async (id: EstiloId, o: OpcionesEstilo, preset?: PresetEstilo | null, escPuntos = 1): Promise<StyleSpecification> => {
  let c = paletaDe(id, preset);
  if (id === 'atlas') {
    juegoAtlas = juegoAtlasDe(o);
    terrazasActivas = juegoAtlas === PALETAS_ATLAS.crema ? TERRAZAS_ATLAS : terrazasDe(juegoAtlas);
    if (juegoAtlas !== PALETAS_ATLAS.crema) {
      c = {...c, tierra: juegoAtlas.tierra, espacio: juegoAtlas.espacio, oceano: juegoAtlas.orilla, lago: juegoAtlas.orilla,
        rio: juegoAtlas.orilla, politico: [juegoAtlas.tierra]};
    }
  }
  const propio = preset && preset.base === id ? preset : null;
  const rampa = propio?.rampaAltitud?.length ? propio.rampaAltitud : id === 'videojuego' ? RAMPA_VIDEOJUEGO : RAMPA_ALTITUD;
  const sources: Record<string, SourceSpecification> = {...fuentesBase()};
  if (o.relieve || o.terreno3d || id === 'realista' || id === 'videojuego' || id === 'atlas' || id === 'hiperreal'
    || ESTILOS_RELIEVE_NITIDO.includes(id)) Object.assign(sources, fuentesRelieve());
  // Hiperreal también: su mar por profundidad (capasMarHiperreal) usa el océano y las terrazas.
  if (id === 'hiperreal') {
    sources['hiper-etiquetas'] = {type: 'geojson', data: {type: 'FeatureCollection', features: []}};
    sources['hiper-estrechos'] = {type: 'geojson', data: abs('data/estrechos-hiperreal.geojson')};
    sources['hiper-islotes'] = {type: 'geojson', data: abs('data/islotes-hiperreal.geojson'), tolerance: 0.2};
  }
  if (id === 'tierra' || id === 'noche-dramatica' || id === 'luces' || id === 'hiperreal' || id === 'hipsometrico' || TINTAS_MAR.includes(id)) {
    sources['ne-oceano'] = {type: 'geojson', data: abs('data/oceano.geojson'), tolerance: 0.1};
    sources['ne-terrazas'] = {type: 'geojson', data: abs('data/terrazas.geojson'), tolerance: 0.3};
  }
  if (id === 'atlas') {
    // Misma tolerancia de simplificación que 'ne-paises': así la costa del mar y la del país se simplifican igual.
    // El mar y las terrazas vienen partidos en celdas de 5° (scripts/rejilla-poligonos.mjs): de una pieza (un polígono
    // con miles de agujeros), earcut fallaba a zoom bajo y pintaba caras planas (un triángulo de mar sobre Brasil a
    // zoom 2, una astilla de agua de lado a lado de la India). Comprobación: scripts/comprobar-teselas.mjs.
    sources['ne-oceano'] = {type: 'geojson', data: abs('data/oceano.geojson'), tolerance: 0.1};
    sources['ne-terrazas'] = {type: 'geojson', data: abs('data/terrazas.geojson'), tolerance: 0.3};
    // Suelo real del campo de batalla (public/batallas/lugar/<id>.webp, scripts/batallas-lugar.py): una imagen anclada.
    if (sueloValido(o.suelo)) {
      const [w, s, e, n] = o.suelo.limites;
      sources['suelo-real'] = {type: 'image', url: abs(o.suelo.img), coordinates: [[w, n], [e, n], [e, s], [w, s]]};
    }
  }
  imagenAltaActiva = false;
  if (ESTILOS_IMAGEN_ALTA.includes(id)) {
    try {
      const r = await fetch(abs('imagen-alta/estado'));
      const e = r.ok ? await r.json() as {activa?: boolean; credito?: string} : {};
      if (e.activa) {
        imagenAltaActiva = true;
        sources['img-alta'] = {type: 'raster', tiles: [abs('imagen-alta/') + '{z}/{x}/{y}.jpg'], tileSize: 256, minzoom: 13, maxzoom: 19,
          attribution: e.credito ?? 'Imagen de satélite'};
      }
    } catch { /* sin servidor (página estática): sin capa de alta resolución */ }
  }
  if (id === 'hiperreal' || id === 'atlas' || id === 'tierra' || id === 'satelite' || MAR_CONTINUO.includes(id)) {
    // Batimetría continua (scripts/preparar-gebco.py → datos-grandes/gebco, servida en /gebco/): Terrarium z0–7. Sin las
    // teselas el servidor responde 204 y se ve el mar de la propia imagen.
    sources[FUENTE_GEBCO] = {type: 'raster-dem', tiles: [abs('gebco/') + '{z}/{x}/{y}.png'], encoding: 'terrarium',
      tileSize: 256, maxzoom: 7, attribution: ATRIBUCION.gebco};
  }
  if (id === 'satelite') {
    sources.sat = {type: 'raster', tiles: [FUENTES.satelite], tileSize: 256, maxzoom: 15, attribution: ATRIBUCION.satelite};
  }
  const urlNasa = id === 'luces' ? await buscarLuces() : null;
  if (urlNasa) sources.luces = {type: 'raster', tiles: [urlNasa], tileSize: 256, maxzoom: 8, attribution: ATRIBUCION.luces};

  let capasCalles: LayerSpecification[] = [];
  const glyphs = abs('fonts/') + '{fontstack}/{range}.pbf';
  if (id === 'calles') {
    if (!estiloCallesCache) {
      const r = await fetch(FUENTES.calles);
      if (!r.ok) throw new Error('No se pudo cargar el estilo de calles (OpenFreeMap).');
      estiloCallesCache = (await r.json()) as StyleSpecification;
    }
    Object.assign(sources, estiloCallesCache.sources);
    // Su fondo es tierra opaca y el mar sale del agua de las teselas: sin tesela (lejos, con inclinación) quedaba un
    // bloque beige de borde recto sobre el mar. Fondo de agua + tierra real ensanchada (sueloRecortado, 10-11).
    const aguaCalles = estiloCallesCache.layers.find((l) => l.id === 'water' && l.type === 'fill') as {paint?: {'fill-color'?: unknown}} | undefined;
    // Letras locales también aquí (15-11, barrido de los 16 estilos: CONSOLA 404 en los 4 sitios): el servidor de
    // OpenFreeMap no tiene «Noto Sans Medium», la de nuestros rótulos, y con sus glifos cada rótulo propio fallaba. Sus capas
    // usan Regular, Italic y Bold; las dos primeras están en public/fonts y su Bold pasa a nuestra Medium.
    const fuenteLocal = (l: LayerSpecification): LayerSpecification => {
      const lay = (l as {layout?: Record<string, unknown>}).layout;
      const f = lay?.['text-font'];
      return Array.isArray(f) && f.includes('Noto Sans Bold')
        ? {...l, layout: {...lay, 'text-font': f.map((x) => (x === 'Noto Sans Bold' ? FUENTE_MEDIA[0] : x))}} as LayerSpecification : l;
    };
    capasCalles = estiloCallesCache.layers.map(fuenteLocal).flatMap((l) => l.type !== 'background' ? [l]
      : sueloRecortado('calles-', String((l.paint as {'background-color'?: unknown} | undefined)?.['background-color'] ?? '#F8F4F0'),
        typeof aguaCalles?.paint?.['fill-color'] === 'string' ? aguaCalles.paint['fill-color'] : '#9ECAE1', 1, 0));
  }

  // Ciudad real en 3D (OpenStreetMap, src/ciudad3d.ts) entre el mapa base y las anotaciones, con sus monumentos.
  let capasCiudad: LayerSpecification[] = [];
  const nocheCiudad = o.ciudadNoche ?? (id === 'noche' || id === 'luces' || id === 'noche-dramatica');
  if (o.ciudad3d) {
    sources[FUENTE_CIUDAD] = fuenteCiudad();
    const ocultas = await prepararHitos({hitos3d: o.hitos3d, hitosFuera: o.hitosFuera, noche: nocheCiudad});
    // Edificios Three.js también con relieve 3D (se apoyan en el terreno: src/terreno-ciudad.ts); puentes en volumen si
    // hay vida de calle (la que los planta).
    capasCiudad = capasCiudad3d({tierra: sueloCiudad(c.tierra), agua: c.lago, noche: nocheCiudad, ocultas, aspecto: o.ciudadAspecto,
      edificios3d: true, puentes3d: o.vida3d !== false});
    // Árboles de parques y avenidas (src/arboles3d.ts), con la densidad y los verdes del aspecto de la ciudad.
    // Edificios Three.js a escala de calle (src/ciudad-edificios3d.ts): sombras reales, fachadas y cubiertas con forma.
    // Antes que árboles y vida de calle: fija el sol que comparten (src/sol-ciudad.ts).
    configurarEdificios({activo: true, noche: nocheCiudad, aspecto: o.ciudadAspecto, ocultas,
      hora: o.ciudadHora, horaDorada: o.ciudadHoraDorada});
    configurarArboles({activo: o.arboles3d !== false, noche: nocheCiudad, aspecto: o.ciudadAspecto, ...arbolesDeAspecto(o.ciudadAspecto)});
    // Vida de calle y suelo a escala de calle (src/ciudad-vida3d.ts): tráfico, calzada, agua, peatones…
    configurarVida({activo: o.vida3d !== false, noche: nocheCiudad, aspecto: o.ciudadAspecto ?? 'europa', tierra: sueloCiudad(c.tierra), agua: c.lago,
      trafico: true, movimiento: true, peatones: true});
  } else {
    await prepararHitos({hitos3d: false});
    configurarArboles({activo: false});
    configurarVida({activo: false});
    configurarEdificios({activo: false, noche: false});
  }

  // ── Mancha urbana (Natural Earth 10m urban areas, dominio público) ─────────────────────────────────────────
  // A escala urbana la ciudad se ve en cualquier estilo: su huella real con una trama de manzanas, de z7,5 en adelante,
  // debajo del plano de OSM (que la afina con calles y edificios) y sin internet también. Ver opcionesDeEstilo.
  const mancha = manchaUrbanaActiva(id, o);
  if (mancha) sources['ne-urbano'] = {type: 'geojson', data: abs('data/tematicas/areas-urbanas.geojson'), tolerance: 0.2};
  const base = [...capasCalles.filter((l) => l.type !== 'symbol'), ...capasBase(id, c, o, rampa, Boolean(urlNasa))];
  if (id === 'calles') relieveAlSueloCalles(base);
  if (base.some((l) => l.id.startsWith('hidro-osm-'))) sources[FUENTE_CIUDAD] ??= fuenteCiudad();
  if (o.luzRelieve !== false) {
    sources[FUENTE_LUZ] = {type: 'raster', tiles: [urlLuzRelieve(o, abs('./'), modoLuz(id, o), azimutPropio(id, o))], tileSize: 256, minzoom: 3, maxzoom: 14,
      attribution: ATRIBUCION.copernicus};
    base.splice(indiceLuzRelieve(base), 0, capaLuzRelieve(id, o));
  }
  const capas = [
    ...base,
    ...(mancha ? capasMancha(id, c, Boolean(o.ciudad && admitePlanoCiudad(id))) : []),
    ...capasCiudad,
    ...capasAnotacion(id, c),
    ...capasCalles.filter((l) => l.type === 'symbol'),
    ...capasEtiquetas(id, c, o, propio?.rotulos, escPuntos),
    ...capasTextoProyecto(id === 'atlas' || id === 'documental', id === 'atlas', tipografiaDe(o), id === 'atlas' && o.textosPlaca !== false),
  ];

  // Sin trama sobre el mar (crítico 12-11, «parece un videojuego de los 90»): el antiguo relleno repetido ee-mar-oleaje
  // dibujaba baldosas. Estilos gráficos: degradado batimétrico limpio (GEBCO); hiperreal: agua procedural en GPU
  // (src/agua-viva.ts). Prueba: execution/detector_bache.py (periodicidad) en scripts/noche/verificar.mjs.

  // Texturas del terreno según la cobertura real del suelo (ESA WorldCover, src/cobertura-suelo.ts): encima del suelo del estilo.
  // Sin imagen de alta resolución (sin ESRI_API_KEY), el detalle procedimental de WorldCover es el suelo de los planos
  // cercanos: más presente (0,7; con la mezcla suave de clases ya no hace escalones).
  // marCerca: el mar del estilo junto a la costa (plataforma de las tintas o del atlas), donde termina la franja de someras.
  // Sin orilla de someras con espuma en los de luces (de noche no hay espuma que se vea; su agua es la de OSM, que llega
  // antes que la cobertura): en Marsella a z17 la franja de 10 m de WorldCover salía en escalera junto al muelle.
  integrarCobertura(capas, sources, id, id === 'hiperreal' && !imagenAltaActiva ? {...o, coberturaOpacidad: 1} as OpcionesEstilo : o,
    c.tierra, abs, conLuces(id) ? undefined : c.oceano, conLuces(id) ? undefined : id === 'atlas' ? terrazasActivas[0] as string
      : TINTAS_MAR.includes(id) || id === 'hipsometrico' || id === 'tierra' ? tintasMar(c.oceano)[0] as string : c.oceano);
  if (id === 'calles') cederCubiertasOsm(capas);

  // ── Plano de ciudad 2D (src/ciudad2d.ts): calles, agua, parques y edificios de OSM a partir de zoom ~11. ──────
  if (o.ciudad && admitePlanoCiudad(id)) {
    sources[FUENTE_CIUDAD] = fuenteCiudad();
    integrarCiudad(capas, paramsCiudad(id, c, o, escPuntos));
    reubicarCobertura(capas, esNoche(id));
    // La foto real de alta resolución tapa el grano procedural de la cobertura (que el plano sube encima de su suelo): donde
    // hay foto de 0,3 m no se inventa suelo (17-11, Tierra con imagen alta).
    const iAlta = capas.findIndex((l) => l.id === 'imagen-alta'), iCob = capas.findIndex((l) => l.id === 'cobertura-suelo');
    if (iAlta >= 0 && iCob > iAlta) capas.splice(iCob, 0, ...capas.splice(iAlta, 1));
  }
  // ── Noche a escala de ciudad (src/luces-noche.ts) ────────────────────────────────────────────────────────────
  if (esNoche(id)) integrarNoche(capas, sources, id, o);
  // ── fin del plano de ciudad ──────────────────────────────────────────────────────────────────────────────────
  // Diagnóstico por capas (22-12, encargo tierra-desierto): `capasFuera` (expresión regular sobre el id) quita esas capas del
  // estilo para atribuir un defecto en el render real (EE_GLOBAL_OPC='{"capasFuera":"^plano-calle"}' en scripts/qa/global.mjs).
  const fuera = (o as {capasFuera?: string}).capasFuera;
  if (fuera) { const re = new RegExp(fuera); for (let i = capas.length - 1; i >= 0; i--) if (re.test(capas[i].id)) capas.splice(i, 1); }

  // Tierra de OpenStreetMap bajo el plano (src/ciudad3d.ts, capaTierraOsm): su fuente, la primera (como la costa viva:
  // teselas pequeñas que no deben esperar en la cola de imágenes detrás de las de la cobertura).
  const conTierraOsm = capas.some((l) => (l as {source?: string}).source === FUENTE_TIERRA_OSM);
  const estilo: StyleSpecification = {
    version: 8,
    glyphs,
    sources: conTierraOsm ? {[FUENTE_TIERRA_OSM]: fuenteTierraOsm(abs('costa/') + '{z}/{x}/{y}.png') as SourceSpecification, ...sources} : sources,
    layers: capas,
    // Globo en vistas amplias y plano (Mercator) al acercarse: los mapas regionales se leen mejor planos.
    projection: {type: o.globo ? ['interpolate', ['linear'], ['zoom'], 3.5, 'vertical-perspective', 5, 'mercator'] : 'mercator'},
    sky: {
      'sky-color': c.espacio,
      'horizon-color': c.oceano,
      'fog-color': c.espacio,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.8,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.8, 5, 0.6, 8, 0],
    },
  };
  if (o.terreno3d) estilo.terrain = {source: 'dem-3d', exaggeration: o.exageracion};
  // Ciudad 3D con relieve: la bruma solo en el horizonte (con 0,8 lavaba la ciudad en primer plano).
  // Videojuego: cielo de día y bruma clara y corta en el horizonte (profundidad de mapa de estrategia).
  // Cielo, horizonte y bruma del color del suelo (QA fase 1): en la órbita del choque (68°) asomaba arriba una banda
  // clara de cielo y bruma azulada que se leía como un fallo; así lo lejano se funde con el campo y no hay franja.
  if (id === 'videojuego' && estilo.sky) Object.assign(estilo.sky, {'sky-color': '#7DA85A', 'horizon-color': '#7DA85A',
    'fog-color': '#7DA85A', 'sky-horizon-blend': 1, 'fog-ground-blend': 0.9, 'horizon-fog-blend': 1, 'atmosphere-blend': 0});
  // Hiperreal: cielo y bruma de aire limpio (perspectiva aérea); con relieve 3D, MapLibre funde lo lejano en ella.
  if (esHiperreal(id, o) && estilo.sky) Object.assign(estilo.sky, {'sky-color': '#9DB8D2', 'horizon-color': '#E4E9EC',
    'fog-color': '#D9E2E8', 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.8, 'fog-ground-blend': 0.55, 'atmosphere-blend': 0});
  if (o.ciudad3d && estilo.sky) Object.assign(estilo.sky, {'fog-ground-blend': 0.96, 'horizon-fog-blend': 0.35});
  // La luz de las extrusiones, la misma que la de las piezas 3D (solo con ciudad: las columnas siguen con la suya).
  if (o.ciudad3d) estilo.light = luzCiudad(nocheCiudad);
  if (id === 'calles' && !glyphs.includes('{fontstack}')) estilo.glyphs = abs('fonts/') + '{fontstack}/{range}.pbf';
  return estilo;
};

/**
 * Relieve sin "movimiento": con la cámara inclinada, MapLibre mezcla en pantalla teselas de varios niveles de
 * detalle (nítidas cerca, borrosas lejos) y, al mover la cámara, esas franjas se desplazan sobre las montañas.
 * Con un solo nivel de detalle para el relieve, todo el relieve del encuadre es la misma imagen y solo se mueve con
 * el mapa.
 */
export const fijarDetalleRelieve = (map: import('maplibre-gl').Map) => {
  if (map.getSource('relieve-fijo')) map.setSourceTileLodParams(1, 50, 'relieve-fijo');
};
