// Proyecto de ejemplo «Irán–Israel» montado con las mismas herramientas que usa el chat (completar de servidor/mcp.mjs):
// la petición «ataque de Irán a Israel con Shahed, misiles Kheibar y Cúpula de Hierro, F-35 israelíes respondiendo»
// traducida a piezas del catálogo 3D, cada una con la pintura de su país. Escribe scripts/catalogo-3d/iran-israel.16x9.json
// y lo pasa por revisarProyecto. Fotogramas: node scripts/catalogo-3d/foto-iran-israel.mjs
//
// Uso: node scripts/catalogo-3d/iran-israel.mjs   (arranca el conector MCP en puertos propios, 5876/5877, y sale)
import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

process.env.EE_PUERTO ??= '5876';
process.env.EE_PUERTO_WEB ??= '5877';
const {completar, revisarProyecto} = await import('../../servidor/mcp.mjs');

const AQUI = dirname(fileURLToPath(import.meta.url));
const KERMANSHAH = [47.07, 34.31];
const TEL_AVIV = [34.78, 32.08];
const NEVATIM = [35.01, 31.21];

const kf = (id, t, centro, zoom, rumbo, inclinacion, corte = false) =>
  ({id, t, centro, zoom, rumbo, inclinacion, curva: 'lineal', vuelo: false, ...(corte ? {corte: true} : {})});
const p = {
  version: 1, esquema: 2, id: 'ejemplo-iran-israel', creado: '2026-10-16T00:00:00.000Z', nombre: 'Irán–Israel (catálogo 3D)',
  ancho: 1920, alto: 1080, fps: 30, duracion: 24, estilo: 'atlas',
  opciones: {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: true, modelos3d: true,
    ciudades: true, rios: false, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45, desenfoque: 0.5,
    etalonaje: 0, idioma: 'es'},
  fuente: 'Natural Earth · Piezas: catálogo 3D de Electric Eye (esquema)', preset: null, marca: null,
  camara: [
    // 1. Región: los dos países y los vuelos.
    kf('k0', 0, [41.5, 32.6], 4.75, 8, 50), kf('k1', 5.99, [41.2, 32.5], 4.85, 4, 50),
    // 2. Irán: lanzadores junto a Kermanshah y los Shahed saliendo.
    kf('k2', 6, [47.0, 33.75], 6.9, -18, 58, true), kf('k3', 11.99, [46.95, 33.8], 7.0, -22, 58),
    // 3. Israel: Cúpula de Hierro, Arrow 3, Merkava y la Cúpula de la Roca en su sitio. Más cerca (z 8) y con el centro
    // al sur: las piezas quedan en la llanura costera y el Néguev, y «PALESTINA» e «ISRAEL» se leen enteros (antes las
    // piezas, pequeñas, caían encima de «PALESTINA»).
    kf('k4', 12, [34.92, 31.68], 8.0, 20, 56, true), kf('k5', 17.99, [34.94, 31.67], 8.1, 24, 56),
    // 4. Respuesta: F-35I despegando hacia el este; la corbeta Sa'ar 6 frente a la costa.
    kf('k6', 18, [36.5, 31.75], 5.95, 60, 55, true), kf('k7', 24, [36.8, 31.8], 6.05, 64, 55),
  ],
  elementos: [],
};

// Lo que el chat pediría con anadir_elementos (nombres comunes: el catálogo los resuelve).
const pedidos = [
  {tipo: 'pais', pais: 'Irán', color: 'adversario', desde: 0.3, bando: 'Irán'},
  {tipo: 'pais', pais: 'Israel', color: '#4F7DBA', desde: 0.3, bando: 'Israel'},
  {tipo: 'leyenda', desde: 0.6, entradas: [{color: '#E29D64', texto: 'Irán'}, {color: '#4F7DBA', texto: 'Israel'}]},
  // Ataques con el proyectil real: Kheibar Shekan (modelo del Fateh-110) y un Shahed-136.
  {tipo: 'ataque', modo: 'balistico', origen: KERMANSHAH, destino: TEL_AVIV, modelo: 'Kheibar', pais: 'Irán', color: 'adversario',
    desde: 0.8, duracion: 5, hasta: 12, nombre: 'Kheibar Shekan'},
  {tipo: 'ataque', modo: 'interceptado', origen: [46.6, 34.6], destino: [35.0, 31.75], defensa: [34.9, 31.6], modelo: 'Kheibar',
    pais: 'IRN', color: 'adversario', desde: 1.6, duracion: 4.4, hasta: 12, nombre: 'Kheibar interceptado'},
  // El Shahed genérico mide 0,4 desde la prueba del catálogo (un Shahed de 3,5 m era mayor que un Mohajer-6): tamanoMovil 1,35–1,45.
  {tipo: 'ruta', puntos: [KERMANSHAH, [41.0, 33.0], [35.2, 31.9]], movil: 'Shahed', color: 'adversario', trazo: 5.2, desde: 0.4, hasta: 12,
    nombre: 'Shahed-136', tamanoMovil: 1.35},
  // Irán: lanzadores (pintura iraní) y otra oleada de Shahed.
  {tipo: 'modelo', modelo: 'Fateh-110 lanzador', pais: 'Irán', en: [47.12, 33.62], rumbo: 255, desde: 6, hasta: 12},
  {tipo: 'modelo', modelo: 'Shahab-3', pais: 'Irán', en: [46.55, 33.92], rumbo: 250, desde: 6.2, hasta: 12},
  {tipo: 'modelo', modelo: 'Zulfiqar', pais: 'Irán', en: [47.5, 33.95], rumbo: 240, desde: 6.4, hasta: 12},
  {tipo: 'ruta', puntos: [[47.3, 33.45], [45.2, 33.5]], movil: 'shahed-136', color: 'adversario', trazo: 6, desde: 6.3, hasta: 12,
    nombre: 'Shahed (oleada)', tamanoMovil: 1.45},
  // Israel: defensa en capas (a 1,5: en el plano de detalle se veían pequeñas) en la llanura costera y el Néguev, fuera de
  // los rótulos, y la Cúpula de la Roca en su posición real (sin "en"). Las estelas de los Kheibar acaban con el plano 2:
  // cruzaban «PALESTINA».
  {tipo: 'modelo', modelo: 'Cúpula de Hierro', pais: 'Israel', en: [34.6, 31.5], rumbo: 60, tamano: 1.5, desde: 12, hasta: 18},
  {tipo: 'modelo', modelo: 'radar Cúpula', pais: 'Israel', en: [34.76, 31.45], rumbo: 60, tamano: 1.5, desde: 12.1, hasta: 18},
  {tipo: 'modelo', modelo: 'Arrow 3', pais: 'Israel', en: [34.62, 31.13], rumbo: 70, tamano: 1.5, desde: 12.2, hasta: 18},
  {tipo: 'modelo', modelo: 'Merkava', pais: 'Israel', en: [34.45, 31.3], rumbo: 230, tamano: 1.5, desde: 12.3, hasta: 18},
  {tipo: 'modelo', modelo: 'Dome of the Rock', tamano: 1.3, desde: 12.5, hasta: 18},
  // Respuesta: F-35I desde Nevatim hacia el este.
  {tipo: 'ruta', puntos: [NEVATIM, [39.5, 32.4]], movil: 'F-35I', paisMovil: 'Israel', color: '#4F7DBA', trazo: 5.5, desde: 18, hasta: 24,
    nombre: 'F-35I (1)', tamanoMovil: 1.2},
  {tipo: 'ruta', puntos: [[35.08, 31.32], [39.3, 31.7]], movil: 'F-35I', paisMovil: 'ISR', color: '#4F7DBA', trazo: 5.5, desde: 18.4, hasta: 24,
    nombre: 'F-35I (2)', tamanoMovil: 1.2},
  {tipo: 'texto', en: [37.4, 30.55], texto: 'F-35I responden', tamano: 18, desde: 19, hasta: 24},
  // La corbeta va en este plano y no en el de la defensa: junto a un buque, las piezas de tierra se pintan a la mitad.
  {tipo: 'modelo', modelo: "Sa'ar 6", pais: 'Israel', en: [34.5, 32.0], rumbo: 20, desde: 18, hasta: 24},
];

const ctx = {p, avisos: [], creditos: [], notas: []};
for (const e of pedidos) {
  const r = await completar(e, ctx);
  // El bando de la leyenda (completar de un país no lo copia: el chat lo fija con editar_elemento).
  if (e.bando && !Array.isArray(r)) r.bando = e.bando;
  p.elementos.push(...[r].flat());
}
// Un nombre que no existe tiene que dar un error claro, no fallar en silencio.
for (const malo of [{tipo: 'modelo', modelo: 'F-36 Raptor', pais: 'ISR', en: TEL_AVIV}, {tipo: 'ataque', modo: 'balistico',
  origen: KERMANSHAH, destino: TEL_AVIV, modelo: 'Merkava'}]) {
  try {
    await completar(malo, ctx);
    console.log('✗ ERROR: se aceptó', JSON.stringify(malo));
  } catch (e) {
    console.log(`✓ rechazado: ${e.message}`);
  }
}
// Y un país que no usa la pieza, un aviso.
await completar({tipo: 'modelo', modelo: 'portaaviones chino', pais: 'Irán', en: [56, 26]}, ctx);

const salida = join(AQUI, 'iran-israel.16x9.json');
writeFileSync(salida, `${JSON.stringify(p, null, 1)}\n`);
const piezas = p.elementos.filter((e) => e.forma === 'unidad' || e.movil || e.modelo).map((e) =>
  `${e.nombre}: ${e.icono ?? e.movil ?? e.modelo}${e.pais || e.paisMovil ? ` [${e.pais ?? e.paisMovil}]` : ''}${e.tipo === 'pin' ? ` en ${e.en}` : ''}`);
console.log(`Piezas:\n  ${piezas.join('\n  ')}`);
console.log(`Avisos:\n  ${ctx.avisos.join('\n  ') || '—'}`);
const fallos = revisarProyecto(p);
console.log(`revisarProyecto: ${fallos.length ? `\n  ${fallos.join('\n  ')}` : 'sin fallos'}`);
console.log(`→ ${salida}`);
process.exit(0);
