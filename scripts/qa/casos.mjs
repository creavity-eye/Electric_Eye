// Casos del cazador de errores (scripts/qa/cazar.mjs): proyectos REALES, tal como los abre el render.
//   1. Plantillas del chat (public/plantillas-chat.json): sus proyectos montados por la receta (scripts/plantillas/proyectos,
//      16:9 y 9:16, con las variantes de batalla) en español, el idioma en que se montaron.
//   2. Escenarios de la galería (public/escenarios/indice.json): 16:9 y 9:16 en ES y en EN (src/textos-video.ts, como los
//      abre la galería con la interfaz en inglés).
//   3. Matriz de sitios: capitales grandes, ciudades fuera del catálogo, costa, desierto, montaña, islas y ártico, en
//      ES/EN, 16:9/9:16 y estilos atlas / hiperreal. Cada sitio: un descenso de zoom 5 a 12,3 con su título
//      y su ficha; y plantillas trasladadas al sitio (Starship desde Bogotá a zoom 12, el caso que encontró el usuario).
// Coordenadas: public/data/ciudades.geojson (Natural Earth populated places) salvo las marcadas «OSM» (OpenStreetMap,
// redondeadas a ~1 km): son los pueblos que NO están en el catálogo.
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {proyectoEnIngles} from '../../src/textos-video.ts';

export const RAIZ = join(import.meta.dirname, '..', '..');
const leer = (f) => JSON.parse(readFileSync(join(RAIZ, f), 'utf8'));

/** Sitios de la matriz: [id, nombre ES, nombre EN, lon, lat, tipo]. */
export const SITIOS = [
  ['bogota', 'Bogotá', 'Bogotá', -74.085, 4.598, 'capital andina (2600 m)'],
  ['mexico', 'Ciudad de México', 'Mexico City', -99.133, 19.444, 'capital grande, valle de montaña'],
  ['lagos', 'Lagos', 'Lagos', 3.39, 6.445, 'costa, megaciudad africana'],
  ['cairo', 'El Cairo', 'Cairo', 31.248, 30.052, 'desierto y Nilo'],
  ['yakarta', 'Yakarta', 'Jakarta', 106.827, -6.172, 'isla (Java), costa'],
  ['reikiavik', 'Reikiavik', 'Reykjavík', -21.937, 64.143, 'isla volcánica, capital pequeña'],
  ['honolulu', 'Honolulu', 'Honolulu', -157.858, 21.303, 'isla en mitad del Pacífico'],
  ['la-paz', 'La Paz', 'La Paz', -68.152, -16.496, 'montaña (3600 m)'],
  ['katmandu', 'Katmandú', 'Kathmandu', 85.315, 27.719, 'valle del Himalaya'],
  ['ulan-bator', 'Ulán Bator', 'Ulaanbaatar', 106.915, 47.919, 'estepa'],
  ['dubai', 'Dubái', 'Dubai', 55.287, 25.215, 'desierto y costa'],
  ['londres', 'Londres', 'London', -0.119, 51.502, 'capital grande, latitud alta'],
  ['tromso', 'Tromsø', 'Tromsø', 18.992, 69.635, 'ártico, isla'],
  ['ushuaia', 'Ushuaia', 'Ushuaia', -68.31, -54.79, 'fin del mundo, montaña y costa'],
  // Fuera del catálogo de ciudades (OSM):
  ['necocli', 'Necoclí', 'Necoclí', -76.784, 8.426, 'pueblo costero fuera del catálogo (OSM)'],
  ['san-pedro-atacama', 'San Pedro de Atacama', 'San Pedro de Atacama', -68.2, -22.911, 'desierto, pueblo fuera del catálogo (OSM)'],
];

const FORMATOS = {h: [1920, 1080], v: [1080, 1920]};
// Opciones que pone cada estilo al elegirlo (OPCIONES_DE_ESTILO de src/proyecto.ts, copiadas: ese módulo arrastra el navegador).
const OPCIONES_ESTILO = {
  atlas: {globo: false, relieve: true, rios: false, colorearPaises: false, grano: 0, vineta: 0.45, desenfoque: 0.6, etalonaje: 0},
  hiperreal: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.08, vineta: 0.45, desenfoque: 0.25, etalonaje: 0},
};
const id8 = (s) => s.replace(/[^a-z0-9]+/gi, '').slice(0, 8);

/** Proyecto del descenso sobre un sitio: zoom 5 → 9 → 12 → 12,3 en 12 s, título y ficha del sitio. */
export const proyectoSitio = (s, {formato = 'h', idioma = 'es', estilo = 'atlas'} = {}) => {
  const [id, es, en, lon, lat] = s;
  const [ancho, alto] = FORMATOS[formato];
  const nombre = idioma === 'en' ? en : es;
  const c = [lon, lat];
  const kf = (t, zoom, inclinacion, rumbo) => ({id: `k${t}`, t, centro: c, zoom, rumbo, inclinacion, curva: 'suave', vuelo: false});
  return {
    version: 1, id: `qa-${id}`, nombre, ancho, alto, fps: 30, duracion: 12, estilo, esquema: 2,
    opciones: {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: false,
      modelos3d: true, ciudades: true, rios: true, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45,
      desenfoque: 0.6, etalonaje: 0, idioma, ...OPCIONES_ESTILO[estilo]},
    fuente: 'Natural Earth · OpenStreetMap',
    camara: [kf(0, 5, 0, 0), kf(4, 9, 20, 0), kf(8, 12, 40, 10), kf(12, 12.3, 45, 14)],
    elementos: [
      {id: `t-${id8(id)}`, tipo: 'titulo', nombre: 'Título', texto: nombre,
        subtitulo: idioma === 'en' ? 'Seen from the air' : 'Vista desde el aire', posicion: 'arriba', desde: 0.3, hasta: 3.6, fundido: 0.4},
      {id: `p-${id8(id)}`, tipo: 'pin', nombre, en: c, texto: nombre.toUpperCase(), color: '#C74227', estilo: 'punto', etiqueta: 'papel',
        desde: 4.2, hasta: null, fundido: 0.3},
    ],
  };
};

/** Copia de un proyecto con todas sus coordenadas desplazadas para que `desde` caiga en `hasta`. */
export const trasladar = (p, desde, hasta) => {
  const [dx, dy] = [hasta[0] - desde[0], hasta[1] - desde[1]];
  const NO = new Set(['caja', 'escala', 'rango', 'tiempos', 'tamanos', 'colores']);
  const ir = (o, k) => {
    if (Array.isArray(o)) {
      if (o.length === 2 && o.every((v) => typeof v === 'number') && Math.abs(o[0]) <= 180 && Math.abs(o[1]) <= 90 && !NO.has(k)) {
        return [+(((o[0] + dx + 540) % 360) - 180).toFixed(5), +Math.max(-85, Math.min(85, o[1] + dy)).toFixed(5)];
      }
      return o.map((x) => ir(x, k));
    }
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([kk, v]) => [kk, ir(v, kk)]));
    return o;
  };
  return {...p, camara: ir(p.camara, 'camara'), elementos: ir(p.elementos, 'elementos')};
};

/** Momentos repartidos por el vídeo (sin el primer y el último medio segundo). */
const repartir = (dur, n) => Array.from({length: n}, (_, i) => +(0.6 + ((dur - 1.2) * (i + 0.5)) / n).toFixed(2));

/**
 * Todos los casos. Cada caso: {id, grupo, descripcion, proyecto, tiempos, idioma, reproducir, sospechosos?}.
 * `rapida`: la selección de la puerta (< 10 min): un caso de cada familia, los que más fallan.
 */
export const construirCasos = ({rapida = false, fotos = 5} = {}) => {
  const casos = [];
  const tabla = leer('public/escenarios/textos-en.json');
  // 1. Plantillas del chat.
  const plantillas = leer('public/plantillas-chat.json');
  const dirP = join(RAIZ, 'scripts/plantillas/proyectos');
  const ficheros = existsSync(dirP) ? readdirSync(dirP).filter((f) => f.endsWith('.json')) : [];
  for (const f of ficheros) {
    const [base, fmt] = f.replace(/\.json$/, '').split(/\.(?=16x9|9x16)/);
    const pl = plantillas.find((x) => base === x.id || base.startsWith(`${x.id}-`));
    const p = leer(`scripts/plantillas/proyectos/${f}`);
    casos.push({id: `plantilla-${base}-${fmt}`, grupo: 'plantillas', descripcion: `Plantilla «${pl?.titulo ?? base}» (${fmt}, ES)`,
      proyecto: p, idioma: p.opciones?.idioma ?? 'es', tiempos: repartir(p.duracion, fotos),
      reproducir: `scripts/plantillas/proyectos/${f}`});
  }
  // 2. Escenarios de la galería, ES y EN.
  const indice = leer('public/escenarios/indice.json');
  for (const e of Array.isArray(indice) ? indice : indice.escenarios) {
    for (const [fmt, ruta] of Object.entries(e.proyectos ?? {})) {
      if (!existsSync(join(RAIZ, 'public', ruta))) continue;
      const p = leer(`public/${ruta}`);
      const nom = fmt === 'h' ? '16x9' : '9x16';
      for (const idioma of ['es', 'en']) {
        const pp = idioma === 'en' ? proyectoEnIngles(p, tabla) : {...p, opciones: {...p.opciones, idioma: 'es'}};
        casos.push({id: `escenario-${e.id}-${nom}-${idioma}`, grupo: 'escenarios', descripcion: `Escenario «${e.titulo}» (${nom}, ${idioma.toUpperCase()})`,
          proyecto: pp, idioma, tiempos: repartir(p.duracion, fotos), reproducir: `public/${ruta}${idioma === 'en' ? ' (galería en inglés)' : ''}`});
      }
    }
  }
  // 3. Matriz de sitios: cada sitio en dos combinaciones de formato × idioma × estilo (cuadrado latino: entre todos
  //    los sitios salen todas las combinaciones), más Starship y la ciudad trasladadas a la mitad de los sitios.
  const starship = {h: leer('scripts/plantillas/proyectos/starship.16x9.json'), v: leer('scripts/plantillas/proyectos/starship.9x16.json')};
  const ciudad = {h: leer('scripts/plantillas/proyectos/ciudad.16x9.json'), v: leer('scripts/plantillas/proyectos/ciudad.9x16.json')};
  const combos = [['h', 'es', 'atlas'], ['v', 'en', 'hiperreal'], ['v', 'es', 'atlas'], ['h', 'en', 'hiperreal'],
    ['h', 'en', 'atlas'], ['v', 'es', 'hiperreal'], ['v', 'en', 'atlas'], ['h', 'es', 'hiperreal']];
  SITIOS.forEach((s, i) => {
    for (const [formato, idioma, estilo] of [combos[(2 * i) % 8], combos[(2 * i + 1) % 8]]) {
      const p = proyectoSitio(s, {formato, idioma, estilo});
      casos.push({id: `sitio-${s[0]}-${formato === 'h' ? '16x9' : '9x16'}-${idioma}-${estilo}`, grupo: 'sitios',
        descripcion: `${s[1]} (${s[5]}): descenso a zoom 12 · ${formato === 'h' ? '16:9' : '9:16'} · ${idioma.toUpperCase()} · ${estilo}`,
        proyecto: p, idioma, tiempos: [2, 5.5, 8.5, 11.5], reproducir: `proyectoSitio(SITIOS «${s[0]}», ${JSON.stringify({formato, idioma, estilo})}) en scripts/qa/casos.mjs`});
    }
    if (i % 2 === 0) {
      const f = i % 4 === 0 ? 'h' : 'v';
      const st = trasladar(starship[f], [-97.157, 25.997], [s[3], s[4]]);
      casos.push({id: `starship-desde-${s[0]}-${f === 'h' ? '16x9' : '9x16'}`, grupo: 'sitios',
        descripcion: `Plantilla Starship lanzada desde ${s[1]} (zoom 12,3 al despegar)`, proyecto: {...st, nombre: `Starship · ${s[1]}`},
        idioma: 'es', tiempos: [1, 4, 8, 20, 33], reproducir: `trasladar(starship.${f === 'h' ? '16x9' : '9x16'}.json, Starbase → ${s[1]})`});
    } else {
      const f = i % 4 === 1 ? 'h' : 'v';
      const c0 = ciudad[f];
      const cd = trasladar(c0, c0.camara[0].centro, [s[3], s[4]]);
      const el = cd.elementos.map((e) => (e.tipo === 'titulo' ? {...e, texto: `${s[1]} de noche`} : e.tipo === 'texto' ? {...e, texto: s[1]} : e));
      casos.push({id: `ciudad-${s[0]}-${f === 'h' ? '16x9' : '9x16'}`, grupo: 'sitios', descripcion: `Plantilla «Ciudad de noche en 3D» en ${s[1]}`,
        proyecto: {...cd, elementos: el, nombre: `${s[1]} de noche`}, idioma: 'es', tiempos: [1, 6],
        reproducir: `trasladar(ciudad.${f === 'h' ? '16x9' : '9x16'}.json, Tokio → ${s[1]})`});
    }
  });
  if (!rapida) return casos;
  // Rápida: el caso del usuario y uno de cada familia (formatos, idiomas y estilos distintos), con 2–3 fotogramas.
  const RAPIDA = {
    'starship-desde-bogota-16x9': [1, 4],
    'sitio-lagos-16x9-en-atlas': [5.5, 11.5],
    'sitio-cairo-9x16-en-atlas': [8.5],
    'escenario-frente-ucrania-16x9-en': null,
    'plantilla-ataque-9x16': null,
    'sitio-dubai-9x16-es-hiperreal': [11.5],
  };
  return casos.filter((c) => c.id in RAPIDA).map((c) => ({...c, tiempos: RAPIDA[c.id] ?? [c.tiempos[Math.floor(c.tiempos.length / 2)]]}));
};
