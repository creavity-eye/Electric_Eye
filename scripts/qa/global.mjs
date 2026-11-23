// Barrido global de calidad (orden del usuario 11-11: «el nivel del reel de Starship en Necoclí debe valer para TODOS
// los mapas»). 12 sitios que cubren biomas y tipos de mapa × 3 estilos (hiperreal, atlas, geopolítico) × zooms 6/10/14/17.
// Cada (sitio, estilo) es un proyecto de 12 s con la cámara QUIETA en cada zoom 2 s (los fotogramas se sacan a mitad
// de cada meseta: nada de desenfoque de movimiento ni teselas a medio cargar por la transición).
// Lo usan: scripts/qa/cazar.mjs --global (puerta: 4 casos con --rapida) y el circuito del PC (ids 00-global-N).
// Coordenadas: Natural Earth populated places / OpenStreetMap (redondeadas a ~1 km); los puntos de océano y polo son
// sitios sin tierra a la vista a propósito (mar abierto y casquete).

/** [id, nombre ES, nombre EN, lon, lat, bioma] */
export const SITIOS_GLOBALES = [
  ['selva-congo', 'Selva del Congo', 'Congo rainforest', 23.6, 0.2, 'selva'],
  ['sahara-tamanrasset', 'Tamanrasset', 'Tamanrasset', 5.523, 22.785, 'desierto Sahara'],
  ['alpes-chamonix', 'Chamonix', 'Chamonix', 6.869, 45.923, 'nieve Alpes'],
  ['nueva-york', 'Nueva York', 'New York', -73.985, 40.748, 'ciudad densa'],
  ['marsella', 'Marsella', 'Marseille', 5.37, 43.296, 'costa Mediterráneo'],
  ['estepa-jarkov', 'Estepa de Járkov', 'Kharkiv steppe', 36.6, 49.7, 'estepa Ucrania'],
  ['komodo', 'Islas Komodo', 'Komodo Islands', 119.49, -8.55, 'archipiélago Indonesia'],
  ['pacifico', 'Océano Pacífico', 'Pacific Ocean', -140, -10, 'océano abierto'],
  ['cusco', 'Cusco', 'Cusco', -71.967, -13.532, 'montaña Andes'],
  ['groenlandia', 'Nuuk', 'Nuuk', -51.722, 64.175, 'polar'],
  ['manaos', 'Manaos', 'Manaus', -60.025, -3.119, 'río Amazonas'],
  ['tokio-noche', 'Tokio', 'Tokyo', 139.767, 35.681, 'noche urbana / ciudad densa'],
];
// EE_GLOBAL_ESTILOS / EE_GLOBAL_SITIOS (15-11, «si sube el nivel, debe subir todo»): barrer otros estilos o un
// subconjunto de sitios sin tocar la puerta (por defecto, los 3 estilos y 12 sitios de siempre).
export const ESTILOS_GLOBALES = process.env.EE_GLOBAL_ESTILOS ? process.env.EE_GLOBAL_ESTILOS.split(',') : ['hiperreal', 'atlas', 'geopolitico'];
const SITIOS_ELEGIDOS = process.env.EE_GLOBAL_SITIOS ? new Set(process.env.EE_GLOBAL_SITIOS.split(',')) : null;
// EE_GLOBAL_ZOOMS (23-11, encargo noche-luz-iss): otras mesetas de zoom (p. ej. «10,12» para medir la noche a z12, que el
// barrido de siempre no tiene); los tiempos siguen siendo la mitad de cada meseta (1, 4, 7…).
export const ZOOMS_GLOBALES = process.env.EE_GLOBAL_ZOOMS ? process.env.EE_GLOBAL_ZOOMS.split(',').map(Number) : [6, 10, 14, 17];
/** Mitad de cada meseta de 3 s (2 s quieta + 1 s de paso). */
export const TIEMPOS_GLOBALES = process.env.EE_GLOBAL_T ? process.env.EE_GLOBAL_T.split(',').map(Number) : ZOOMS_GLOBALES.map((_, i) => i * 3 + 1);
/** Selección rápida de la puerta: un caso por familia de fallo (selva plana, costa, ciudad, mar). */
export const RAPIDOS_GLOBALES = ['selva-congo/hiperreal', 'marsella/atlas', 'nueva-york/geopolitico', 'pacifico/hiperreal'];
/**
 * Y la noche (15-11, encargo estilos-noche-z10): Nueva York en luces (a z10 el Black Marble ampliado ×16 quemaba la ciudad a
 * blanco), Marsella en noche dramática (su mancha a z10 y el borde recto de un píxel del Black Marble a z14) y la selva en
 * noche (lámina lisa a z6/z10). Siempre en la rápida, aunque EE_GLOBAL_ESTILOS no los pida.
 */
export const RAPIDOS_NOCHE = ['nueva-york/luces', 'marsella/noche-dramatica', 'selva-congo/noche'];

const OPCIONES_ESTILO = {
  atlas: {globo: false, relieve: true, rios: false, colorearPaises: false, grano: 0, vineta: 0.45, desenfoque: 0.6, etalonaje: 0},
  geopolitico: {grano: 0.15, vineta: 0.45, desenfoque: 0.3, etalonaje: 0},
  hiperreal: {globo: false, relieve: false, rios: false, provincias: false, colorearPaises: false, grano: 0.08, vineta: 0.45, desenfoque: 0.25, etalonaje: 0},
};

/** Proyecto del barrido para un sitio y un estilo. */
export const proyectoGlobal = (s, estilo, {idioma = 'es'} = {}) => {
  const [id, es, en, lon, lat] = s;
  const nombre = idioma === 'en' ? en : es;
  const c = [lon, lat];
  const camara = [];
  ZOOMS_GLOBALES.forEach((z, i) => {
    // EE_GLOBAL_INCL (23-11): inclinación fija (0 = en planta) para comparar con una foto georreferenciada en el mismo encuadre.
    const inc = process.env.EE_GLOBAL_INCL ? Number(process.env.EE_GLOBAL_INCL) : z >= 14 ? 45 : z >= 10 ? 25 : 0;
    camara.push({id: `k${i}a`, t: i * 3, centro: c, zoom: z, rumbo: 0, inclinacion: inc, curva: 'lineal', vuelo: false});
    camara.push({id: `k${i}b`, t: i * 3 + 2, centro: c, zoom: z, rumbo: 0, inclinacion: inc, curva: 'suave', vuelo: false});
  });
  return {
    version: 1, id: `global-${id}-${estilo}`, nombre, ancho: 1920, alto: 1080, fps: 30, duracion: 12, estilo, esquema: 2,
    opciones: {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: false,
      modelos3d: true, ciudades: true, rios: true, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45,
      desenfoque: 0.6, etalonaje: 0, idioma, ...OPCIONES_ESTILO[estilo],
      // Diagnóstico por capas: EE_GLOBAL_OPC='{"etalonajeFoto":false}' apaga piezas una a una.
      ...(process.env.EE_GLOBAL_OPC ? JSON.parse(process.env.EE_GLOBAL_OPC) : {})},
    fuente: 'Natural Earth · OpenStreetMap',
    camara,
    // EE_GLOBAL_SIN_PIN=1 (17-11): sin el pin ni su cartela, para medir el color de la escena (la cartela blanca era un tercio
    // de «lo encendido» de Nueva York de noche y bajaba su R/B de 1,50 a 1,28).
    elementos: process.env.EE_GLOBAL_SIN_PIN ? [] : [
      {id: `p-${id.slice(0, 8)}`, tipo: 'pin', nombre, en: c, texto: nombre.toUpperCase(), color: '#C74227', estilo: 'punto',
        etiqueta: 'papel', desde: 0, hasta: null, fundido: 0},
    ],
  };
};

/** Todos los casos (36) como {clave, sitio, estilo, proyecto}. */
export const casosGlobales = ({rapida = false, idioma = 'es'} = {}) => {
  const todos = SITIOS_GLOBALES.filter((s) => !SITIOS_ELEGIDOS || SITIOS_ELEGIDOS.has(s[0])).flatMap((s) => ESTILOS_GLOBALES.map((e) => ({clave: `${s[0]}/${e}`, sitio: s, estilo: e,
    proyecto: proyectoGlobal(s, e, {idioma})})));
  if (!rapida) return todos;
  const noche = RAPIDOS_NOCHE.map((k) => k.split('/')).map(([s, e]) => [SITIOS_GLOBALES.find((x) => x[0] === s), e])
    .filter(([s, e]) => s && !todos.some((c) => c.clave === `${s[0]}/${e}`))
    .map(([s, e]) => ({clave: `${s[0]}/${e}`, sitio: s, estilo: e, proyecto: proyectoGlobal(s, e, {idioma})}));
  return [...todos, ...noche].filter((c) => RAPIDOS_GLOBALES.includes(c.clave) || RAPIDOS_NOCHE.includes(c.clave));
};

// CLI: `node scripts/qa/global.mjs <dir>` escribe las 36 recetas (para el circuito del PC).
if (import.meta.url === `file://${process.argv[1]}`) {
  const {mkdirSync, writeFileSync} = await import('node:fs');
  const dir = process.argv[2] || '.tmp/global';
  mkdirSync(dir, {recursive: true});
  for (const c of casosGlobales()) writeFileSync(`${dir}/${c.clave.replace('/', '--')}.json`, JSON.stringify(c.proyecto, null, 2));
  console.log(`${casosGlobales().length} recetas en ${dir}`);
}
