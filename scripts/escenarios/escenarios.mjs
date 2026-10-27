// Trece escenarios precargados de Electric Eye: guion editorial + elementos en el formato del conector MCP
// (planos_de_camara y anadir_elementos), con el motor de épocas y frentes (src/epocas.ts). Coordenadas [lon, lat].
// Los genera scripts/escenarios/generar.mjs (npm run escenarios) en public/escenarios/.
//
// Bandos (servidor/direccion.mjs): adversario (naranja, el foco del conflicto), aliado (verde, EE. UU./Occidente/el que
// defiende), bloque (rojo: dianas, amenaza, líneas), neutro (gris pardo: tercero con papel), neutral (gris claro: sin papel).
//
// Convenciones de este archivo:
//  · plano: {tipo, dur, centro, zoom, rumbo, …, cuenta (qué cuenta), locucion (voz en off sugerida), v: {…} (9:16)}
//  · elemento: forma del conector + `v` (cambios en 9:16) + `solo` ('h' | 'v') + `frente` (el generador calcula
//    hasta_fraccion para que el frente recto pase por ese punto) + `mar` (el generador comprueba que no pise tierra).
//  · Épocas: {tipo: 'epoca', anio} y países con `epoca` y nombre de entonces (`pais: 'Imperio alemán'`); `bando` es el
//    texto de la leyenda. Frente con datos: {tipo: 'frente', datos: 'ocupado-serie'}. Rótulo de fecha: {tipo: 'fecha'}.
//  · {tipo: 'unidad'}: buque o avión 3D (ficha con forma 'unidad'); {tipo: 'lider'}: sin retrato de dominio público
//    disponible sin conexión, sale como ficha de emblema con el apellido.
//  · `inciertos`: lo que depende del momento o es esquemático (nunca una cifra sin fuente). `verificacion`: dato y fuente donde comprobarlo.
//    Ninguna cifra sin fuente: lo aproximado lo dice en pantalla («≈», «aprox.», «esquema»).

const OTAN_2026 = ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'PRT', 'BEL', 'NLD', 'LUX', 'DNK', 'NOR', 'ISL', 'TUR', 'GRC',
  'POL', 'CZE', 'HUN', 'SVK', 'SVN', 'HRV', 'ROU', 'BGR', 'EST', 'LVA', 'LTU', 'ALB', 'MNE', 'MKD', 'FIN', 'SWE'];
// OTAN en 1955 (nato.int): los 12 de 1949, Grecia y Turquía (1952) y la RFA (1955). Nombres de las fronteras de 1956.
const OTAN_1955 = ['Canadá', 'Reino Unido', 'Francia', 'Italia', 'Portugal', 'Bélgica', 'Países Bajos', 'Luxemburgo', 'Dinamarca',
  'Noruega', 'Islandia', 'Grecia', 'Turquía', 'RFA'];
// Pacto de Varsovia (14-5-1955), sin la URSS.
const PACTO_1955 = ['Polonia', 'Checoslovaquia', 'Hungría', 'Rumania', 'Bulgaria', 'Albania', 'RDA'];
const EX_URSS = ['Ucrania', 'Bielorrusia', 'Estonia', 'Letonia', 'Lituania', 'Moldavia', 'Georgia', 'Armenia', 'Azerbaiyán', 'Kazajistán',
  'Uzbekistán', 'Turkmenistán', 'Kirguistán', 'Tayikistán'];

/** Varios países del mismo bando, entrando escalonados. */
const paises = (isos, color, desde, extra = {}, paso = 0.08) =>
  isos.map((iso, i) => ({tipo: 'pais', pais: iso, color, desde: +(desde + i * paso).toFixed(2), ...extra}));

/** Rótulos de fecha que cambian en cada corte: [[desde, hasta, texto], …]. */
const fechas = (tramos, extra = {}) => tramos.map(([desde, hasta, texto]) => ({tipo: 'fecha', texto, desde, hasta, fundido: 0.25, ...extra}));

const R = Math.PI / 180;
/** Línea paralela a otra, a `km` kilómetros a su derecha (negativo: a la izquierda), para hileras a cada lado de un frente. */
const paralela = (linea, km) => linea.map((p, i) => {
  const a = linea[Math.max(0, i - 1)];
  const b = linea[Math.min(linea.length - 1, i + 1)];
  const k = Math.cos(p[1] * R);
  const [dx, dy] = [(b[0] - a[0]) * k, b[1] - a[1]];
  const n = Math.hypot(dx, dy) || 1;
  const d = km / 111.32;
  return [+(p[0] + ((dy / n) * d) / k).toFixed(3), +(p[1] - (dx / n) * d).toFixed(3)];
});

// Frente del Donbás el 17-10-2026 (DeepStateMap, public/data/historico/frente-2026-10-17.geojson), de Pokrovsk a Lyman
// (los ocho puntos de la línea publicada: se movió menos de 1 km desde el 13-10).
const FRENTE_DONBAS = [[37.103, 48.396], [37.249, 48.46], [37.437, 48.488], [37.64, 48.526], [37.782, 48.628], [37.827, 48.747], [37.88, 48.839], [37.966, 48.938]];
// Línea germano-soviética del 28-9-1939, trazada a mano y APROXIMADA (±10–15 km): Pisa, Narew hasta el Bug, Bug aguas
// arriba hasta Krystynopol, de ahí al San y San aguas arriba hasta los Cárpatos. Lugares de paso: Nowogród, Pułtusk,
// Serock, Brok, Drohiczyn, Brest, Włodawa, Sokal, Krystynopol, Radymno, Przemyśl, Sanok, Lesko.
const LINEA_1939 = [[21.85, 53.5], [21.88, 53.23], [21.57, 53.08], [21.4, 52.88], [21.08, 52.7], [21.05, 52.52], [21.46, 52.59],
  [21.86, 52.69], [22.03, 52.7], [22.66, 52.4], [23.2, 52.25], [23.65, 52.08], [23.6, 51.75], [23.55, 51.55], [23.8, 51.17],
  [23.9, 50.8], [24.15, 50.6], [24.28, 50.48], [24.23, 50.38], [23.7, 50.3], [23.2, 50.15], [22.85, 50.0], [22.77, 49.78],
  [22.5, 49.8], [22.23, 49.78], [22.2, 49.56], [22.33, 49.47], [22.55, 49.25], [22.67, 49.02]];

// Línea de demarcación militar provisional de 1954 (río Ben Hai; vietnam-1956.geojson, trazado aproximado ±3 km).
const LINEA_17 = [[107.1378, 17.005], [107.05, 17.0], [106.95, 16.99], [106.85, 16.98], [106.75, 16.99], [106.62, 17.0], [106.4091, 17.0]];

/** Pieza 3D del catálogo con la pintura de su país: {tipo: 'modelo'} (el generador la valida contra servidor/catalogo3d.json). */
// En 9:16 (303 px de ancho de encuadre) las piezas miden la mitad: v.tamano = 0,55 × el de 16:9, salvo que se diga otra cosa.
const modelo = (clave, pais, en, rumbo, color, desde, hasta, {vk = 0.55, ...extra} = {}) => ({tipo: 'modelo', modelo: clave, pais, en, rumbo, color, desde, hasta,
  v: {tamano: +((extra.tamano ?? 1) * vk).toFixed(2)}, ...extra});
/** Punto desplazado (grados) respecto de otro: para rótulos de 9:16 que no deben tapar la pieza a la que nombran. */
const sobre = (pt, dLat, dLon = 0) => [+(pt[0] + dLon).toFixed(3), +(pt[1] + dLat).toFixed(3)];
/** Punto del frente del Donbás (índice) desplazado `km` hacia el sureste (positivo, lado ruso) o el noroeste (negativo, lado ucraniano). */
const lado = (i, km) => paralela(FRENTE_DONBAS, km)[i];

export const ESCENARIOS = [
  // ───────────────────────────────────────────────────────────────────────────── 1
  {
    id: 'mundo-2026', numero: 1, titulo: 'El mundo en 2026', subtitulo: 'Cinco estrechos sostienen el comercio mundial',
    tesis: 'En 2026 la rivalidad entre bloques se juega en cinco estrechos por donde pasa el comercio mundial.',
    opciones: {globo: true, ciudades: false},
    inclinacionH: 45, inclinacionV: 50, deltaZoomV: -0.3,
    momento: 10,
    fuente: 'Natural Earth · OTAN: nato.int',
    fuenteV: 'Natural Earth',
    paleta: {occidente_aliado: 'OTAN (32)', occidente_esfera: 'Aliados de EE. UU. en Asia', adversario: 'Rusia e Irán; territorio ocupado de Ucrania', comunista: 'China', bloque: 'Estrechos (dianas)'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [30, 36], zoom: 2.2, rumbo: 0, cuenta: 'Planeta: entran las rutas marítimas principales.',
        locucion: 'Más del ochenta por ciento del comercio mundial, en volumen, viaja por mar…', v: {centro: [40, 30], zoom: 1.8}},
      {tipo: 'orbita', dur: 6, centro: [28, 52], zoom: 3.2, rumbo: -15, velocidad: 0.6, cuenta: 'Europa: la OTAN (32) frente a Rusia; la guerra de Ucrania.',
        locucion: 'En Europa, una alianza de treinta y dos países frente a una Rusia en guerra.', v: {centro: [30, 50]}},
      {tipo: 'deriva', dur: 6, centro: [46, 21], zoom: 3.9, rumbo: 10, cuenta: 'Oriente Medio: Suez, Bab el-Mandeb y Ormuz.',
        locucion: 'Tres estrechos en una sola región: Suez, Bab el-Mandeb y Ormuz.', v: {centro: [42.8, 23.5], zoom: 2.6}},  // a 2,9 Suez y Ormuz rozaban los bordes
      {tipo: 'establecer', dur: 6, centro: [114, 14], zoom: 3.5, rumbo: -10, cuenta: 'Asia-Pacífico: China, Taiwán y Malaca.',
        locucion: 'En Asia, el estrecho de Taiwán y el de Malaca concentran la rivalidad entre Pekín y Washington.', v: {centro: [107.5, 12], zoom: 2.1}},  // 9:16 (juez 19-10): en [110,5, 15] Malaca quedaba en el borde izquierdo y su rótulo, a 290 px
      {tipo: 'establecer', dur: 5, centro: [-82, 18], zoom: 3.4, rumbo: 12, cuenta: 'Américas: el canal de Panamá.',
        locucion: 'Y en América, un canal por el que pasan los barcos entre dos océanos.', v: {centro: [-80, 14]}},
      // Cierre más cerca (antes zoom 2,15 → 1,9): el globo ocupaba medio cuadro y el resto era cielo vacío, con el título
      // encima. Centrado entre Suez y Malaca.
      {tipo: 'alejar', dur: 7, centro: [66, 16], zoom: 2.55, zoom_final: 2.35, rumbo: -5, cuenta: 'Dónde vive la gente: densidad de población y las dianas.',
        locucion: 'Cinco pasos estrechos entre los lugares donde vive casi toda la humanidad.', v: {centro: [66, 16], zoom: 1.95, zoom_final: 1.8}},
      // 9:16: a zoom 1,35 el globo ocupaba el tercio de abajo y el resto era cielo vacío.
    ],
    elementos: [
      {tipo: 'titulo', texto: 'El mundo en 2026', subtitulo: 'Cinco estrechos sostienen el comercio mundial', desde: 0.4, hasta: 4.9, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: 'OCT 2026', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 6.3},
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal']}, estilo: {flechas: true, ritmo: 1.4}, revela: 2.5, desde: 0.9, hasta: 30.4,
        v: {desde: 4.2}},
      ...paises(OTAN_2026, 'occidente_aliado', 6.3, {bando: 'OTAN (32 países)'}, 0.04),
      {tipo: 'pais', pais: 'RUS', color: 'adversario', bando: 'Rusia e Irán', desde: 7.8},
      // Territorio de Ucrania ocupado el 17-10-2026 (DeepStateMap): del mismo color que Rusia, con su línea de frente.
      {tipo: 'frente', datos: 'ocupado-serie', fechas: ['2026-10-17'], avance: 0, color: 'adversario', bando: 'Rusia e Irán',
        linea: true, dentado: true, pais: 'UKR', rotuloFecha: false, desde: 8.2},
      {tipo: 'texto', en: [33.4, 43.6], texto: 'Guerra en Ucrania', tamano: 18, desde: 9.0, hasta: 12, v: {tamano: 12, en: [31.0, 48.8]}},  // en [35.5, 46.5] salía cortado por la derecha
      {tipo: 'pais', pais: 'IRN', color: 'adversario', bando: 'Rusia e Irán', desde: 12.4},
      {tipo: 'zona', en: [32.35, 30.45], estilo: 'objetivo', radioKm: 120, desde: 12.8},
      {tipo: 'zona', en: [43.4, 12.6], estilo: 'objetivo', radioKm: 120, desde: 13.4},
      {tipo: 'zona', en: [56.45, 26.55], estilo: 'objetivo', radioKm: 120, desde: 14.0},
      {tipo: 'texto', en: [34.6, 28.2], texto: 'Suez', tamano: 18, desde: 13.0, hasta: 16.8, v: {tamano: 12, en: [36.2, 31.0]}},
      {tipo: 'texto', en: [45.6, 11.3], texto: 'Bab el-Mandeb', tamano: 18, desde: 13.6, hasta: 18, v: {tamano: 12, en: [41.2, 15.2]}},  // 9:16: encima de la diana, en el mar Rojo (debajo no cabía en la franja del mapa)
      {tipo: 'texto', en: [58.6, 24.4], texto: 'Ormuz', tamano: 18, desde: 14.2, hasta: 18, v: {tamano: 12, en: [58.2, 24.6]}},  // 9:16 (reel, 18-10): en el golfo de Omán; en [56, 28,6] pisaba IRÁN
      {tipo: 'pais', pais: 'CHN', color: 'comunista', bando: 'China', desde: 18.4},
      ...paises(['TWN', 'JPN', 'KOR', 'PHL', 'AUS'], 'occidente_esfera', 19.0, {bando: 'Aliados de EE. UU. en Asia'}, 0.15),
      {tipo: 'zona', en: [119.6, 24.3], estilo: 'objetivo', radioKm: 120, desde: 20.2},
      {tipo: 'zona', en: [100.6, 3.4], estilo: 'objetivo', radioKm: 120, desde: 20.8},
      {tipo: 'texto', en: [123.6, 22.0], texto: 'Estrecho de Taiwán', tamano: 18, desde: 20.4, hasta: 24, solo: 'h'},  // En 9:16 lo nombra el rótulo de TAIWÁN
      {tipo: 'texto', en: [104.0, 1.5], texto: 'Malaca', tamano: 18, desde: 21.0, hasta: 24, v: {tamano: 12, en: [100.0, 2.4]}},
      {tipo: 'zona', en: [-79.68, 9.08], estilo: 'objetivo', radioKm: 120, desde: 24.4},
      {tipo: 'texto', en: [-79.7, 6.6], texto: 'Canal de Panamá', tamano: 18, desde: 24.7, hasta: 29, v: {tamano: 12, en: [-79.7, 5.4]}},  // 9:16: más abajo, libre de la diana (en el corte girado el motor lo descartaba)
      // Cierre: dónde vive la gente (GHS-POP 2025) bajo las cinco dianas.
      {tipo: 'capa', capa: 'densidad', estilo: {rampa: 'ambar', alcance: 1.2}, opacidad: 0.75, revela: 1.6, direccion: 90, desde: 29.6},
      {tipo: 'titulo', texto: 'Cinco estrechos', subtitulo: 'Suez · Bab el-Mandeb · Ormuz · Malaca · Panamá', posicion: 'abajo', desde: 31.0, hasta: 35.6,
        v: {subtitulo: ''}},
    ],
    vertical: ['Globo a zoom 1,8–2,0: en 9:16 entra medio planeta; el plano de cierre se centra en el Índico (Suez, Ormuz y Malaca).',
      'Rótulos de estrecho a 12 px y solo mientras su plano está en pantalla.', 'Título sin subtítulo; el título final sin la lista (no cabe).'],
    inciertos: [
      'La guerra de Ucrania sigue activa según los datos: DeepStateMap publicó la línea de frente del 17-10-2026. Si hubiera alto el fuego, cambiar el rótulo «Guerra en Ucrania».',
      'Ataques hutíes en Bab el-Mandeb: activos en 2024–2025; el rótulo solo nombra el estrecho.',
      'BRICS ampliados: pertenencia de Arabia Saudí no confirmada, por eso NO se colorean los BRICS.'],
    datos: ['La capa rutas-maritimas es un trazado de 2012 (CIA World Oceans georreferenciado): vale como contexto, no como tráfico de 2026.'],
    verificacion: [{dato: 'OTAN: 32 miembros (Suecia, 7-3-2024)', fuente: 'nato.int · Member countries'},
      {dato: 'Población: GHS-POP R2023A, estimación 2025', fuente: 'JRC, Comisión Europea (CC BY 4.0)'},
      {dato: 'Territorio ocupado de Ucrania al 17-10-2026', fuente: 'DeepStateMap vía cyterat/deepstate-map-data (GPL-3.0); términos de uso: deepstatemap.live/license-en.html'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 2
  {
    id: 'urss-vs-eeuu', numero: 2, titulo: 'URSS contra EE. UU.', subtitulo: 'Cuarenta años de pulso, 1947–1991',
    tesis: 'Durante cuarenta años dos superpotencias se enfrentaron en todos los continentes sin llegar nunca a una guerra abierta entre ellas.',
    opciones: {globo: true, ciudades: false, archivo: 0.3}, inclinacionV: 50, deltaZoomV: 0,
    momento: 9,
    fuente: 'Natural Earth · OTAN: nato.int · Afganistán: avance esquemático',
    fuenteV: 'Natural Earth · OTAN: nato.int',
    paleta: {comunista: 'URSS', comunista_aliado: 'Pacto de Varsovia y aliados', occidente: 'EE. UU.', occidente_aliado: 'OTAN y aliados', neutro: 'Yugoslavia (no alineada)', bloque: 'Crisis'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [-25, 62], zoom: 1.7, rumbo: 0, inclinacion: 45, cuenta: 'Las dos superpotencias, a ambos lados del Atlántico.',
        locucion: 'Mil novecientos cuarenta y siete. Dos vencedores de la guerra se miran a través del Atlántico.',
        v: {centro: [-25, 52], zoom: 0.95}},
      // 9:16: con centro [-62, 44] a zoom 1,3 solo salía EE. UU. (la URSS, fuera de cuadro). A zoom 0,95 el globo entero
      // cabe a lo ancho: EE. UU. a un lado del Atlántico y la URSS al otro.
      {tipo: 'establecer', dur: 6, centro: [16, 50], zoom: 4.0, rumbo: -10, cuenta: 'Europa partida: OTAN (1949) y Pacto de Varsovia (1955).',
        locucion: 'Europa se parte en dos alianzas: la OTAN en 1949 y el Pacto de Varsovia en 1955.', v: {centro: [18, 50]}},
      {tipo: 'acercar', dur: 5, centro: [13.4, 52.5], zoom: 6.6, hasta_centro: [13.4, 52.5], zoom_final: 6.9, rumbo: 20,
        cuenta: 'Berlín, isla occidental dentro de la RDA; el Muro (1961–1989).', locucion: 'En Berlín, la frontera se vuelve un muro en 1961.'},
      {tipo: 'establecer', dur: 6, centro: [-80, 25], zoom: 4.6, rumbo: -15, cuenta: 'Cuba, octubre de 1962: misiles soviéticos a unos 150 km de Florida.',
        locucion: 'Octubre de 1962: misiles soviéticos en Cuba, a un paso de Florida.', v: {centro: [-81, 24]}},
      // Plano fijo, más abierto y con la inclinación mínima del atlas (antes una deriva desde [118, 26] a zoom 3,8 y 58°,
      // que a este zoom recorría 17° hacia el Pacífico): Corea caía en la franja borrosa del horizonte y Vietnam bajo la
      // leyenda. En 9:16, rumbo 40: el eje Vietnam–Corea en vertical.
      {tipo: 'establecer', dur: 6, centro: [114.5, 27], zoom: 3.3, rumbo: 15, inclinacion: 50, cuenta: 'Guerras por delegación en Asia: Corea y Vietnam.',
        locucion: 'Las guerras calientes se libran lejos: Corea, Vietnam…', v: {centro: [114, 23], zoom: 2.3, rumbo: 40}},
      // 9:16: a zoom 3,0 Vietnam caía bajo la leyenda y «Corea» en la franja borrosa de arriba.
      {tipo: 'acercar', dur: 5, centro: [67.5, 35.0], zoom: 5.4, hasta_centro: [68.5, 34.5], zoom_final: 5.7, rumbo: -20,
        cuenta: 'Afganistán, 1979–1989: la intervención soviética.', locucion: '…y Afganistán, donde la URSS se desangra una década.'},
      {tipo: 'alejar', dur: 7, centro: [45, 52], zoom: 3.0, zoom_final: 2.7, rumbo: -5, inclinacion: 45,
        cuenta: '1991: la URSS se disuelve en quince repúblicas.', locucion: 'En diciembre de 1991, la Unión Soviética deja de existir.',
        v: {zoom: 2.3, zoom_final: 2.1}},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'URSS contra EE. UU.', subtitulo: 'Cuarenta años de pulso · 1947–1991', desde: 0.4, hasta: 4.6, v: {subtitulo: '1947–1991'}},
      // Fronteras de 1956 (RFA y RDA, Pacto de Varsovia, Corea y Vietnam partidos) hasta 1991; después, las de 1994.
      {tipo: 'epoca', anio: 1956, desde: 0, hasta: 35.2, fundido: 1.2},
      {tipo: 'epoca', anio: 1994, desde: 35.2, fundido: 1.5},
      ...fechas([[4.0, 6, '1947'], [6, 12, '1955'], [12, 17, '1961'], [17, 23, '1962'], [23, 29, '1950–1975'], [29, 34, '1979'], [34, 41, '1991']]),
      {tipo: 'leyenda', desde: 1.0},
      {tipo: 'pais', pais: 'Estados Unidos', epoca: 1956, color: 'occidente', bando: 'EE. UU. y OTAN', desde: 0.8, hasta: 35.2},
      {tipo: 'pais', pais: 'URSS', epoca: 1956, color: 'comunista', bando: 'URSS y Pacto de Varsovia', desde: 1.6, hasta: 35.2},
      ...paises(OTAN_1955, 'occidente_aliado', 6.4, {epoca: 1956, bando: 'EE. UU. y OTAN', hasta: 35.2}, 0.05),
      ...paises(PACTO_1955, 'comunista_aliado', 7.4, {epoca: 1956, bando: 'URSS y Pacto de Varsovia', hasta: 35.2}, 0.08),
      {tipo: 'pais', pais: 'Yugoslavia', epoca: 1956, color: 'neutro', bando: 'Yugoslavia (no alineada)', desde: 8.6, hasta: 35.2},
      {tipo: 'zona', en: [13.3, 52.5], estilo: 'area', radioKm: 14, color: 'occidente_aliado', desde: 12.4, hasta: 17},
      {tipo: 'texto', en: [13.4, 52.05], texto: 'Muro de Berlín · 1961–1989', tamano: 20, desde: 12.8, hasta: 17, v: {tamano: 13, texto: 'Muro · 1961–89'}},
      {tipo: 'pais', pais: 'Cuba', epoca: 1956, color: 'comunista_aliado', bando: 'URSS y Pacto de Varsovia', desde: 17.3, hasta: 35.2},
      {tipo: 'ficha', en: [-82.9, 22.6], icono: 'misil', color: 'comunista_aliado', desde: 17.8, hasta: 23},
      {tipo: 'ruta', puntos: [[-81.65, 23.17], [-81.8, 24.55]], color: 'bloque', discontinua: true, flecha: false, forma: 'recta', trazo: 1.2, desde: 18.4, hasta: 23},
      {tipo: 'texto', en: [-80.2, 23.95], texto: '≈ 150 km', tamano: 20, desde: 20.6, hasta: 23, v: {tamano: 13, en: [-80.7, 23.9]}},
      {tipo: 'texto', en: [-85.6, 25.3], texto: 'Crisis de los misiles, 1962', tamano: 20, desde: 18.6, hasta: 21, v: {tamano: 13, texto: 'Octubre de 1962', en: [-82.2, 26.0]}},
      {tipo: 'pais', pais: 'Corea del Norte', epoca: 1956, color: 'comunista_aliado', bando: 'URSS y Pacto de Varsovia', desde: 23.4, hasta: 35.2},
      {tipo: 'pais', pais: 'Corea del Sur', epoca: 1956, color: 'occidente_aliado', bando: 'EE. UU. y OTAN', desde: 23.6, hasta: 35.2},
      {tipo: 'pais', pais: 'Vietnam del Norte', epoca: 1956, color: 'comunista_aliado', bando: 'URSS y Pacto de Varsovia', desde: 24.0, hasta: 35.2},
      {tipo: 'pais', pais: 'Vietnam del Sur', epoca: 1956, color: 'occidente_aliado', bando: 'EE. UU. y OTAN', desde: 24.2, hasta: 35.2},
      {tipo: 'zona', en: [127.5, 38.0], estilo: 'objetivo', radioKm: 90, desde: 24.4, hasta: 29},
      {tipo: 'texto', en: [128.6, 37.0], texto: 'Corea · 1950–1953', tamano: 18, desde: 24.6, hasta: 29, v: {tamano: 12, en: [129.5, 37.0]}},
      {tipo: 'zona', en: [106.5, 15.8], estilo: 'objetivo', radioKm: 90, desde: 25.4, hasta: 29},
      {tipo: 'texto', en: [109.0, 19.0], texto: 'Vietnam · 1955–1975', tamano: 18, desde: 25.6, hasta: 29, v: {tamano: 12, en: [113.5, 19.5]}},
      {tipo: 'pais', pais: 'Afganistán', epoca: 1956, color: 'neutral', desde: 29.2, hasta: 35.2},
      {tipo: 'ruta', puntos: [[67.28, 37.22], [68.0, 35.6], [69.18, 34.53]], estilo: 'ataque', anchoKm: 60, color: 'comunista_aliado', trazo: 2.2, desde: 29.6, hasta: 34},
      {tipo: 'texto', en: [64.0, 32.2], texto: 'Afganistán · 1979–1989', tamano: 20, desde: 30.2, hasta: 34, v: {tamano: 13, en: [68.0, 33.3]}},
      // 1991: Rusia sigue en naranja; las otras catorce repúblicas, en gris.
      {tipo: 'pais', pais: 'Rusia', epoca: 1994, color: 'neutro', bando: 'Rusia (ya no comunista)', desde: 35.2},
      ...paises(EX_URSS, 'comunista_esfera', 35.2, {epoca: 1994, bando: 'Las otras 14 repúblicas'}, 0),
      {tipo: 'titulo', texto: '26 de diciembre de 1991', subtitulo: 'La URSS se disuelve en quince repúblicas', posicion: 'abajo', desde: 37.4, hasta: 42.6,
        v: {subtitulo: 'La URSS se disuelve'}},
    ],
    vertical: ['Plano 1 a zoom 1,9: EE. UU. y Europa no caben a la vez → centrado en el Atlántico norte; los dos colosos asoman por los bordes.',
      'Rótulos acortados («Muro · 1961–89», «Octubre de 1962»); Corea y Vietnam a 12 px.',
      'Europa (plano 2) en columna: la frontera RFA/RDA vertical en el tercio central.'],
    inciertos: ['«Sin guerra abierta entre ellas»: hubo choques encubiertos (pilotos soviéticos en Corea); la locución habla de guerra abierta.',
      'Fronteras de 1956 de historical-basemaps (escala mundial): bordes aproximados.',
      'China no se colorea: aliada de la URSS en los cincuenta y enfrentada a ella desde la ruptura de los sesenta.',
      'La flecha de 1979 (Termez → Kabul) es esquemática.'],
    datos: ['Bandera soviética: no hay; la ficha del misil va sin bandera.'],
    verificacion: [{dato: 'OTAN 1949 (12) + Grecia y Turquía 1952 + RFA 1955', fuente: 'nato.int'}, {dato: 'Pacto de Varsovia: 14-5-1955', fuente: 'Office of the Historian (history.state.gov)'},
      {dato: 'Muro de Berlín: 13-8-1961 a 9-11-1989', fuente: 'Stiftung Berliner Mauer'}, {dato: 'Cayo Hueso–Cuba ≈ 150 km (90 millas)', fuente: 'medido sobre Natural Earth (154 km)'},
      {dato: 'Disolución de la URSS: 26-12-1991', fuente: 'Declaración 142-N del Sóviet de las Repúblicas'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 3
  {
    id: 'china-vs-eeuu', numero: 3, titulo: 'China contra EE. UU.', subtitulo: 'La batalla por el Pacífico occidental',
    tesis: 'China necesita salir de la primera cadena de islas; EE. UU. y sus aliados necesitan mantenerla cerrada.',
    momento: 9.5,
    fuente: 'Natural Earth · Gasto militar: SIPRI (2025) · Bases: posición aprox.',
    fuenteV: 'Natural Earth · Gasto: SIPRI (2025)',
    paleta: {comunista: 'China', occidente: 'EE. UU.', occidente_aliado: 'Aliados de tratado de EE. UU.', bloque: 'Primera cadena de islas'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [122, 24], zoom: 3.6, rumbo: -10, cuenta: 'China y su fachada marítima.',
        locucion: 'Toda la costa china mira a un mar cerrado por islas.', v: {centro: [120, 24]}},
      {tipo: 'deriva', dur: 6, centro: [124, 22], zoom: 4.3, rumbo: 15, direccion: 200, cuenta: 'La primera cadena de islas: Japón, Taiwán, Filipinas.',
        locucion: 'Japón, Taiwán y Filipinas forman la primera cadena de islas.', v: {centro: [123, 21]}},
      {tipo: 'establecer', dur: 6, centro: [136, 23], zoom: 3.6, rumbo: -20, cuenta: 'Las bases de EE. UU. que la sostienen y la VII Flota.',
        locucion: 'Y detrás, las bases de Estados Unidos: Japón, Corea, Okinawa, Guam. Y la Séptima Flota.', v: {centro: [133, 26], zoom: 2.9}},  // 9:16: con [133, 25] a 3,1 la ficha de Yokosuka caía bajo los botones de la app
      {tipo: 'orbita', dur: 6, centro: [114, 11], zoom: 5.0, rumbo: 10, velocidad: -0.7, cuenta: 'Mar de China Meridional: las islas artificiales de las Spratly.',
        locucion: 'En el mar de China Meridional, Pekín construyó islas con pistas y puertos.'},
      {tipo: 'acercar', dur: 6, centro: [100.8, 3.0], zoom: 5.8, hasta_centro: [101.4, 2.7], zoom_final: 6.1, rumbo: -15,
        cuenta: 'Malaca: el «dilema de Malaca».', locucion: 'Y gran parte de su petróleo importado entra por un solo estrecho: Malaca.'},
      {tipo: 'acercar', dur: 5, centro: [43.1, 11.57], zoom: 8.6, hasta_centro: [43.1, 11.57], zoom_final: 8.9, rumbo: 20,
        cuenta: 'Yibuti: la primera base exterior de China, junto a la de EE. UU.', locucion: 'En Yibuti, la primera base militar de China en el extranjero, a pocos kilómetros de la estadounidense.'},
      {tipo: 'alejar', dur: 7, centro: [122, 18], zoom: 3.4, zoom_final: 3.1, rumbo: -5, cuenta: 'Cierre: gasto militar comparado (SIPRI).',
        locucion: 'Estados Unidos aún gasta tres veces más. Pero China lo concentra en una sola región.', v: {zoom: 2.6, zoom_final: 2.4}},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'China contra EE. UU.', subtitulo: 'La batalla por el Pacífico occidental', desde: 0.4, hasta: 4.9, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: '2026', desde: 4.2, hasta: 6.1, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'CHN', color: 'comunista', bando: 'China', desde: 0.9},
      ...paises(['JPN', 'TWN', 'PHL'], 'occidente_aliado', 6.5, {bando: 'EE. UU. y aliados'}, 0.3),
      {tipo: 'ruta', nombre: 'Primera cadena de islas', puntos: [[131.0, 31.0], [128.3, 27.6], [126.0, 25.4], [122.4, 23.4], [121.9, 19.4], [119.6, 12.4], [117.6, 8.2], [116.2, 5.6]],
        color: 'bloque', discontinua: true, flecha: false, forma: 'recta', trazo: 3, desde: 7.4},
      {tipo: 'texto', en: [127.4, 20.6], texto: 'Primera cadena de islas', tamano: 20, cursiva: true, desde: 8.6, hasta: 12, v: {tamano: 13, en: [129.4, 22.1]}},  // 9:16: en el mar de Filipinas (en [125,5, 19,1] pisaba TAIWÁN)
      {tipo: 'pais', pais: 'KOR', color: 'occidente_aliado', bando: 'EE. UU. y aliados', desde: 12.3},
      {tipo: 'ficha', en: [139.67, 35.28], icono: 'ancla', color: 'occidente', bandera: 'USA', desde: 12.6, hasta: 18},
      {tipo: 'ficha', en: [127.77, 26.35], icono: 'avion', color: 'occidente', bandera: 'USA', desde: 12.9, hasta: 18},
      {tipo: 'ficha', en: [127.03, 36.96], icono: 'soldado', color: 'occidente', bandera: 'USA', desde: 13.2, hasta: 18},
      {tipo: 'ficha', en: [144.93, 13.58], icono: 'avion', color: 'occidente', bandera: 'USA', desde: 13.5, hasta: 18},
      {tipo: 'unidad', icono: 'portaaviones', en: [138.6, 31.6], rumbo: 230, color: 'occidente', bandera: 'USA', tamano: 0.8, desde: 13.9, hasta: 18},
      {tipo: 'texto', en: [144.9, 15.2], texto: 'Guam', tamano: 18, desde: 13.7, hasta: 18, v: {tamano: 12, en: [137.92, 15.14]}},  // 9:16: a la izquierda de la ficha (a la derecha, en los botones de la app)
      {tipo: 'texto', en: [127.8, 24.9], texto: 'Okinawa', tamano: 18, desde: 13.2, hasta: 17.6, v: {tamano: 12, en: [130.8, 25.8], hasta: 15.4}},  // 9:16: al este de la isla, en el mar (pisaba TAIWÁN y «VII Flota»). Juez 19-10: más cerca de su ficha (debajo, al norte o al noreste) pisa siempre el nombre de TAIWÁN en este plano abierto; se queda aquí
      {tipo: 'texto', en: [138.6, 30.2], texto: 'VII Flota', tamano: 18, desde: 14.3, hasta: 18, v: {tamano: 12, en: [138.82, 26.88], desde: 15.4}},  // 9:16: bajo el portaaviones, cuando ya se ha ido «Okinawa». Juez 19-10: más cerca de él el encuadre se corre y «Okinawa» pisa TAIWÁN; el motor lo sube con línea guía (64 px de su punto)
      {tipo: 'zona', en: [114.0, 10.0], estilo: 'area', radioKm: 260, trama: true, color: 'comunista', color2: 'occidente_aliado', desde: 18.4, hasta: 24},
      {tipo: 'ficha', en: [112.89, 9.55], icono: 'avion', color: 'comunista', bandera: 'CHN', desde: 19.0, hasta: 24},
      {tipo: 'ficha', en: [114.08, 10.92], icono: 'avion', color: 'comunista', bandera: 'CHN', desde: 19.3, hasta: 24},
      {tipo: 'ficha', en: [115.53, 9.90], icono: 'ancla', color: 'comunista', bandera: 'CHN', desde: 19.6, hasta: 24},
      {tipo: 'unidad', icono: 'destructor', en: [112.6, 12.2], rumbo: 200, color: 'comunista', bandera: 'CHN', tamano: 0.7, desde: 19.9, hasta: 24},
      {tipo: 'unidad', icono: 'destructor', en: [116.4, 11.6], rumbo: 150, color: 'comunista', bandera: 'CHN', tamano: 0.7, desde: 20.2, hasta: 24},
      {tipo: 'texto', en: [116.6, 13.2], texto: 'Islas Spratly', tamano: 20, cursiva: true, desde: 19.0, hasta: 23.4, v: {tamano: 13, en: [114.54, 14.58]}},  // 9:16: al norte de las fichas
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal'], caja: [92, -8, 125, 25]}, estilo: {flechas: true}, revela: 2, desde: 24.2, hasta: 30},
      {tipo: 'trafico', puntos: [[97.6, 5.7], [99.3, 4.1], [100.6, 2.9], [101.5, 2.4], [102.5, 1.85], [103.4, 1.12], [103.85, 1.16], [104.4, 1.3]], vuelta: 26,
        anchoKm: 20, modelo: 'mixto', tamano: 0.55, desde: 24.4, hasta: 30, mar: true},
      {tipo: 'texto', en: [99.4, 4.4], texto: 'Estrecho de Malaca', tamano: 20, cursiva: true, desde: 25.0, hasta: 29.4, v: {tamano: 13, texto: 'Malaca', en: [98.9, 5.2]}},  // en 16:9, en 6° N caía en la franja borrosa; 9:16: corto y en el agua (entero, un 26 % sobre tierra)
      // Mapa de situación en gris: en carmesí, Malasia, Singapur e Indonesia parecían del bloque de China.
      {tipo: 'situacion', paises: ['MYS', 'SGP', 'IDN'], posicion: 'arriba-derecha', color: 'neutro', desde: 24.6, hasta: 29.6, solo: 'h'},
      {tipo: 'ficha', en: [43.06, 11.59], icono: 'ancla', color: 'comunista', bandera: 'CHN', tamano: 0.5, desde: 30.4, hasta: 35},
      {tipo: 'ficha', en: [43.159, 11.547], icono: 'avion', color: 'occidente', bandera: 'USA', tamano: 0.5, desde: 30.9, hasta: 35},
      {tipo: 'texto', en: [42.9, 11.7], texto: 'Base china (2017)', tamano: 18, desde: 31.0, hasta: 35, v: {tamano: 12, en: [43.12, 11.86]}},  // en [43.05, 12.15] salía cortado por la izquierda
      {tipo: 'texto', en: [43.18, 11.49], texto: 'Camp Lemonnier (EE. UU.)', tamano: 18, desde: 31.4, hasta: 35, v: {tamano: 12, en: [43.16, 11.36]}},  // más abajo: pisaba las fichas
      {tipo: 'grafico', titulo: 'Gasto militar en 2024 (miles de millones de dólares)', unidad: '', conclusion: 'EE. UU. gasta 3,2 veces más que China', prefijo: '$', sufijo: ' mil M', fuente: 'SIPRI, abril de 2025', posicion: 'derecha', desde: 36.0, crece: 1.6,
        barras: [{etiqueta: 'EE. UU.', valor: 997, color: 'occidente'}, {etiqueta: 'China (estimación)', valor: 314, color: 'comunista'}], v: {posicion: 'centro'}},
    ],
    vertical: ['Bases de EE. UU. (plano 3) a zoom 3,1: Japón arriba, Guam abajo en el tercio central.',
      'Sin mapa de situación en Malaca (la esquina la tapa la interfaz de las redes).', 'Gráfico de barras centrado.'],
    inciertos: ['Cifras SIPRI de 2024 (publicadas en abril de 2025): EE. UU. 997 000 M$, China 314 000 M$ (estimación de SIPRI). En 2026 ya hay datos de 2025: actualizar si se publica como actual.',
      'Posiciones de las bases: aproximadas a la instalación (±3 km). Posición de la VII Flota y de los destructores: esquemática.',
      '«Gran parte de su petróleo importado» por Malaca: la proporción varía según la fuente; la locución no da cifra.'],
    datos: ['Cadenas de islas como capa (hoy es una ruta dibujada a mano, trazado indicativo).'],
    verificacion: [{dato: 'Gasto militar 2024: EE. UU. 997, China 314 (est.) miles de millones de $', fuente: 'SIPRI Fact Sheet, abril de 2025'},
      {dato: 'Base de Yibuti del Ejército Popular de Liberación, abierta el 1-8-2017', fuente: 'Ministerio de Defensa de China / prensa'},
      {dato: 'Yokosuka, sede de la VII Flota', fuente: 'U.S. 7th Fleet (c7f.navy.mil)'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 4
  {
    id: 'iran', numero: 4, titulo: 'Irán', subtitulo: 'El escudo roto y la llave de Ormuz',
    tesis: 'Irán se protegía con aliados armados y con la amenaza sobre Ormuz; entre 2024 y 2025 ese escudo se resquebrajó.',
    momento: 16,
    // En 9:16 el nombre automático de SIRIA, enorme a zoom 3,5, se comía cualquier rótulo cercano: lo sustituye «Siria: cae Asad».
    opcionesV: {ocultarRotulos: ['SYR']},
    fuente: 'Natural Earth · Petróleo: EIA (2025) · Ataques y buques: esquema',
    fuenteV: 'Natural Earth · Petróleo: EIA (2025)',
    paleta: {adversario: 'Irán y su red de aliados', occidente_aliado: 'Israel, EE. UU. y bases del Golfo', occidente: 'EE. UU.', bloque: 'Instalaciones atacadas'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [53.5, 31.5], zoom: 4.6, rumbo: -10, cuenta: 'Irán, el país.', locucion: 'Irán: unos ochenta y nueve millones de habitantes entre dos mares.',
        v: {centro: [53, 31]}},
      // 16:9: más al norte y más abierto: Líbano y Siria caían en la franja borrosa de arriba.
      {tipo: 'deriva', dur: 7, centro: [40.8, 30.4], zoom: 4.0, rumbo: 15, direccion: 160, cuenta: 'El «eje»: Hezbolá, Siria (hasta 2024), milicias de Irak, hutíes.',
        locucion: 'Durante dos décadas tejió una red: Hezbolá, el régimen sirio, milicias en Irak, los hutíes. En diciembre de 2024 cayó Asad.', v: {centro: [41.5, 26.5], zoom: 3.5, rumbo: -20}},
      // 9:16: con centro [40.2, 25] Irán quedaba fuera de cuadro y «Milicias en Irak» salía cortado por la derecha.
      {tipo: 'orbita', dur: 6, centro: [56.0, 26.3], zoom: 6.6, rumbo: -20, velocidad: 0.6, cuenta: 'Ormuz: la llave del petróleo.',
        locucion: 'Y tiene una llave: Ormuz, por donde pasa una quinta parte del petróleo que consume el mundo.'},
      {tipo: 'acercar', dur: 6, centro: [51.4, 33.8], zoom: 5.9, hasta_centro: [51.3, 33.9], zoom_final: 6.2, rumbo: 10,
        cuenta: 'El programa nuclear: Natanz, Fordo, Isfahán.', locucion: 'Su programa nuclear se esconde bajo montañas: Natanz, Fordo, Isfahán.'},
      {tipo: 'establecer', dur: 6, centro: [43.5, 32.5], zoom: 4.5, rumbo: -15, cuenta: 'Junio de 2025: la guerra de los doce días.',
        locucion: 'En junio de 2025, Israel y después Estados Unidos los atacaron.', v: {centro: [44.2, 32.4], zoom: 3.3}},  // 9:16: Israel y las dianas a la vez (más al este: con 43,5 las dianas caían bajo los botones de la app)
      // 16:9: algo más al oeste (antes 54,0° E): «V Flota (Baréin)» salía cortado por la izquierda.
      {tipo: 'deriva', dur: 6, centro: [53.3, 24.9], zoom: 5.2, rumbo: 20, cuenta: 'Bases de EE. UU. en el Golfo y su flota, al alcance de Irán.',
        locucion: 'Irán respondió contra la base estadounidense de Al Udeid, en Catar.', v: {centro: [52.4, 25.2]}},
      {tipo: 'alejar', dur: 6, centro: [52, 29], zoom: 4.4, zoom_final: 4.1, rumbo: -5, cuenta: 'Cierre.',
        locucion: 'Hoy el escudo está roto, pero la llave de Ormuz sigue en sus manos.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Irán', subtitulo: 'El escudo roto y la llave de Ormuz', desde: 0.4, hasta: 4.6, v: {subtitulo: 'El escudo roto'}},
      ...fechas([[4.0, 6, '2026'], [6, 13, '2024'], [13, 19, '2024'], [19, 25, '2025'], [25, 31, 'JUN 2025'], [31, 37, '23 JUN 2025'], [37, 43, '2026']]),
      {tipo: 'leyenda', desde: 1.2, entradas: [{color: 'adversario', texto: 'Irán y su red de aliados'}, {color: 'occidente_aliado', texto: 'Israel, EE. UU. y sus bases'},
        {color: 'bloque', texto: 'Instalaciones atacadas (jun. 2025)'}]},
      {tipo: 'pais', pais: 'IRN', color: 'adversario', bando: 'Irán y su red de aliados', desde: 0.8},
      {tipo: 'pais', pais: 'SYR', color: 'adversario', bando: 'Irán y su red de aliados', desde: 6.6, hasta: 11.2, fundido: 0.9},
      {tipo: 'texto', en: [38.8, 36.9], texto: 'Siria: cae Asad (dic. 2024)', tamano: 18, desde: 10.2, hasta: 13, v: {tamano: 12, texto: 'Siria: cae Asad', en: [39.0, 35.4]}},  // 9:16: hace de nombre del país (el automático va oculto)
      {tipo: 'zona', en: [35.7, 33.6], estilo: 'area', radioKm: 45, trama: true, color: 'adversario', desde: 7.0, hasta: 13, v: {hasta: 10.4}},
      {tipo: 'texto', en: [33.4, 33.5], texto: 'Hezbolá', tamano: 18, desde: 7.2, hasta: 11.6, v: {tamano: 12, en: [33.9, 32.3], hasta: 10.1}},
      {tipo: 'zona', en: [44.0, 33.6], estilo: 'area', radioKm: 130, trama: true, color: 'adversario', desde: 7.6, hasta: 13, v: {hasta: 10.4}},
      {tipo: 'texto', en: [46.2, 31.2], texto: 'Milicias en Irak', tamano: 18, desde: 7.8, hasta: 12.2, v: {tamano: 12, en: [43.5, 28.6], hasta: 10.1}},
      {tipo: 'zona', en: [44.0, 15.6], estilo: 'area', radioKm: 230, trama: true, color: 'adversario', desde: 8.4, hasta: 13, v: {hasta: 10.4}},
      {tipo: 'texto', en: [47.0, 17.6], texto: 'Hutíes', tamano: 18, desde: 8.6, hasta: 13, v: {tamano: 12, en: [45.1, 15.0], hasta: 10.3}},
      {tipo: 'trafico', puntos: [[51.8, 27.0], [54.6, 26.3], [55.6, 26.2], [56.3, 26.6], [56.75, 26.35], [57.3, 25.6], [58.6, 24.8]], vuelta: 24, anchoKm: 14,
        modelo: 'petrolero', barcos: 12, tamano: 0.45, desde: 13.2, hasta: 25, mar: true},
      {tipo: 'texto', en: [57.3, 25.2], texto: 'Estrecho de Ormuz', tamano: 20, cursiva: true, desde: 13.6, hasta: 18, v: {tamano: 13, texto: 'Ormuz', en: [56.3, 25.9]}},
      {tipo: 'cifra', valor: 20, prefijo: '≈ ', sufijo: ' %', etiqueta: 'del petróleo que consume el mundo (EIA, 2024)', posicion: 'derecha', desde: 14.6, hasta: 19.2,
        v: {posicion: 'centro', etiqueta: 'del petróleo mundial (EIA)'}},
      {tipo: 'zona', en: [51.73, 33.72], estilo: 'objetivo', radioKm: 30, desde: 19.6, hasta: 31},
      {tipo: 'zona', en: [50.99, 34.88], estilo: 'objetivo', radioKm: 30, desde: 20.0, hasta: 31},
      {tipo: 'zona', en: [51.77, 32.62], estilo: 'objetivo', radioKm: 30, desde: 20.4, hasta: 31},
      // 9:16: Natanz caía en la banda de botones e Isfahán bajo la leyenda y el motor los quitaba (no se leían nunca):
      // Reel (18-10, centro óptico en y = 760): Natanz, arriba a la derecha de su diana; Isfahán, abajo a la izquierda de la
      // suya, lejos de Natanz (encima quedaba pegado a la diana de Natanz; a la derecha caía en la banda de botones y el motor
      // de rótulos lo descartaba). Comprobado con las cajas del motor (window.eeTextosReel) a 21, 23,5 y 24,5 s.
      {tipo: 'texto', en: [52.6, 33.95], texto: 'Natanz', tamano: 18, desde: 19.8, hasta: 24.2, v: {tamano: 12, en: [52.37, 34.39]}},
      {tipo: 'texto', en: [50.2, 35.25], texto: 'Fordo', tamano: 18, desde: 20.2, hasta: 24.6, v: {tamano: 12}},
      {tipo: 'texto', en: [52.7, 32.4], texto: 'Isfahán', tamano: 18, desde: 20.6, hasta: 25, v: {tamano: 12, en: [51.04, 32.11]}},
      {tipo: 'pais', pais: 'ISR', color: 'occidente_aliado', bando: 'Israel, EE. UU. y bases del Golfo', desde: 25.4},
      // Los ataques salen del norte de Israel (base de Ramat David, aprox.): desde el centro del país tachaban el nombre ISRAEL.
      {tipo: 'ruta', puntos: [[35.18, 32.66], [51.73, 33.72]], color: 'occidente_aliado', discontinua: true, forma: 'arco', trazo: 2.4, movil: 'avion', desde: 26.0, hasta: 31},
      {tipo: 'ruta', puntos: [[35.18, 32.66], [50.99, 34.88]], color: 'occidente_aliado', discontinua: true, forma: 'arco', trazo: 2.4, movil: 'avion', desde: 26.4, hasta: 31},
      {tipo: 'texto', en: [41.8, 29.9], texto: 'Guerra de los doce días', tamano: 20, desde: 26.6, hasta: 31, v: {tamano: 13, texto: 'Junio de 2025', en: [45.0, 29.6]}},
      {tipo: 'ficha', en: [51.315, 25.117], icono: 'avion', color: 'occidente', bandera: 'USA', desde: 31.4},
      {tipo: 'ficha', en: [50.61, 26.21], icono: 'ancla', color: 'occidente', bandera: 'USA', desde: 31.8},
      {tipo: 'unidad', icono: 'portaaviones', en: [59.6, 22.9], rumbo: 320, color: 'occidente', bandera: 'USA', tamano: 0.75, desde: 32.2, hasta: 37},
      {tipo: 'unidad', icono: 'destructor', en: [57.9, 25.0], rumbo: 300, color: 'occidente', bandera: 'USA', tamano: 0.65, desde: 32.5, hasta: 37},
      {tipo: 'ruta', puntos: [[52.0, 29.6], [51.315, 25.117]], color: 'adversario', discontinua: true, forma: 'arco', trazo: 1.6, movil: 'misil', desde: 32.6, hasta: 37},
      {tipo: 'zona', en: [51.315, 25.117], estilo: 'objetivo', radioKm: 25, desde: 34.0, hasta: 37},
      {tipo: 'texto', en: [52.3, 24.5], texto: 'Al Udeid', tamano: 18, desde: 31.6, hasta: 36, v: {tamano: 12, en: [51.6, 23.9]}},
      {tipo: 'texto', en: [51.4, 27.1], texto: 'V Flota (Baréin)', tamano: 18, desde: 32.0, hasta: 36.4, v: {tamano: 12, texto: 'V Flota', en: [50.9, 27.4], hasta: 36.4}},  // salía cortado por la izquierda
      // Cierre: el plano final no tenía nada que leer; el título dice la conclusión de la locución.
      {tipo: 'titulo', texto: 'El escudo, roto', subtitulo: 'La llave de Ormuz sigue en sus manos', posicion: 'abajo', desde: 38.4, hasta: 43.3,
        v: {subtitulo: 'Ormuz sigue en sus manos'}},
    ],
    vertical: ['El «eje» (plano 2) en columna: Líbano arriba, Yemen abajo; la deriva hacia el sur (160°) recorre la columna.',
      'Cifra de Ormuz al centro, con etiqueta corta.', 'Instalaciones nucleares en vertical, una sobre otra.'],
    inciertos: ['Coordenadas de Isfahán (Centro de Tecnología Nuclear): aproximadas (±10 km). Natanz y Fordo, ±3 km.',
      'EIA: unos 20 millones de barriles diarios por Ormuz en 2024, en torno a una quinta parte del consumo mundial de líquidos petrolíferos («Amid regional conflict, the Strait of Hormuz remains critical», EIA, junio de 2025).',
      'Junio de 2025: Israel ataca desde el 13; EE. UU., el 22 (Fordo, Natanz, Isfahán); Irán contra Al Udeid el 23; alto el fuego el 24.',
      'Rutas de ataque y posición de los buques: esquemáticas.'],
    datos: ['Retratos de líderes (Jamenei) solo con licencia válida; no se incluyen.'],
    verificacion: [{dato: 'Caída de Bashar al Asad: 8-12-2024', fuente: 'prensa internacional'},
      {dato: 'Ataques de EE. UU. a Fordo, Natanz e Isfahán: 22-6-2025; respuesta iraní contra Al Udeid: 23-6-2025', fuente: 'Departamento de Defensa de EE. UU. / prensa'},
      {dato: 'Ormuz ≈ 20 % del consumo mundial de petróleo (2024)', fuente: 'U.S. Energy Information Administration'},
      {dato: 'Población de Irán: 89 177 357 (est. 2025)', fuente: 'CIA World Factbook (dominio público), https://www.cia.gov/the-world-factbook/countries/iran/'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 5
  {
    id: 'taiwan', numero: 5, titulo: 'Taiwán', subtitulo: '≈ 133 km de agua',
    tesis: 'Un estrecho de ≈ 133 km (medidos sobre el mapa, de Pingtan a Hsinchu) separa a Taiwán de China, y de esa franja de agua depende el equilibrio del Pacífico.',
    momento: 19,
    // En vertical, el rótulo automático TAIWÁN salía enorme y cruzaba las zonas de maniobras: va uno fijo y pequeño.
    opcionesV: {ocultarRotulos: ['TWN']},
    fuente: 'Natural Earth · Maniobras y buques: esquema',
    paleta: {comunista: 'China', occidente_aliado: 'Taiwán, Japón, Filipinas', occidente: 'EE. UU.', bloque: 'Estrecho'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [120.6, 24.2], zoom: 5.5, rumbo: -10, cuenta: 'Taiwán frente a la costa de Fujian.',
        locucion: 'Más de veintitrés millones y medio de personas en una isla a la vista del continente.', v: {centro: [120.4, 24.4]}},
      {tipo: 'acercar', dur: 5, centro: [120.1, 24.9], zoom: 6.7, hasta_centro: [120.3, 24.9], zoom_final: 6.9, rumbo: 20,
        cuenta: 'El estrecho y las islas de Kinmen y Matsu.', locucion: 'Medido sobre el mapa, el estrecho tiene unos ciento treinta y tres kilómetros de agua. Y Kinmen y Matsu, de Taiwán, están pegadas a China.', v: {centro: [119.4, 24.9], hasta_centro: [119.5, 24.9]}},  // con 119,7° E Kinmen salía cortado por la izquierda
      {tipo: 'orbita', dur: 5, centro: [121.0, 24.8], zoom: 7.6, rumbo: -15, velocidad: 0.8, cuenta: 'Hsinchu: la sede de TSMC.',
        locucion: 'En Hsinchu tiene su sede TSMC, el mayor fabricante de chips por encargo del mundo.'},
      {tipo: 'establecer', dur: 7, centro: [121.0, 23.7], zoom: 5.6, rumbo: 15, cuenta: 'Maniobras del EPL alrededor de la isla.',
        locucion: 'Desde 2022, el Ejército Popular de Liberación ensaya el cerco de la isla.', v: {centro: [121.0, 23.6]}},
      {tipo: 'deriva', dur: 6, centro: [121.3, 21.5], zoom: 5.0, rumbo: -20, direccion: 120, cuenta: 'Rutas marítimas: un bloqueo cortaría el Pacífico occidental.',
        locucion: 'Un bloqueo cortaría una de las rutas marítimas más transitadas del mundo.'},
      {tipo: 'establecer', dur: 6, centro: [124.5, 24.0], zoom: 4.7, rumbo: 10, cuenta: 'Vecinos: Yonaguni (Japón) a unos 110 km, Luzón al sur.',
        locucion: 'Japón está a unos ciento diez kilómetros. Filipinas, al otro lado del canal de Bashi.', v: {centro: [123.0, 23.0]}},
      {tipo: 'alejar', dur: 6, centro: [121.5, 25.0], zoom: 4.2, zoom_final: 3.9, rumbo: -5, cuenta: 'Cierre: el estrecho como diana.',
        locucion: 'Por eso este estrecho es el punto más vigilado del Pacífico.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Taiwán', subtitulo: '≈ 133 km de agua', desde: 0.4, hasta: 4},
      {tipo: 'fecha', texto: '2026', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'TWN', color: 'occidente_aliado', bando: 'Taiwán y vecinos', desde: 0.8},
      // Fuera en el plano del estrecho (la isla queda en el borde derecho y el nombre salía cortado) y en el de Hsinchu
      // (de cerca caía bajo la leyenda).
      {tipo: 'texto', en: [120.95, 23.55], texto: 'TAIWÁN', tamano: 13, desde: 1.2, hasta: 5.6, solo: 'v'},
      {tipo: 'texto', en: [120.95, 23.55], texto: 'TAIWÁN', tamano: 13, desde: 16.2, hasta: 20.6, solo: 'v'},
      {tipo: 'pais', pais: 'CHN', color: 'comunista', bando: 'China', desde: 1.7},
      {tipo: 'ruta', puntos: [[119.8, 25.43], [120.92, 24.8]], color: 'bloque', discontinua: true, flecha: false, forma: 'recta', trazo: 1.6, desde: 6.4, hasta: 11},
      {tipo: 'texto', en: [120.55, 25.35], texto: '≈ 133 km', tamano: 22, desde: 7.4, hasta: 11, v: {tamano: 14, en: [120.76, 25.04]}},  // 9:16: bajo la línea, al este (encima pisaba «Matsu»; al oeste no dejaba sitio a «Kinmen»)
      {tipo: 'pin', en: [118.35, 24.45], texto: 'Kinmen (Taiwán)', color: 'occidente_aliado', estilo: 'punto', desde: 7.8, hasta: 11, v: {texto: 'Kinmen', en: [118.5, 24.45]}},
      {tipo: 'pin', en: [119.95, 26.16], texto: 'Matsu (Taiwán)', color: 'occidente_aliado', estilo: 'punto', desde: 8.2, hasta: 11, v: {texto: 'Matsu'}},  // entero pisaba «≈ 130 km»
      {tipo: 'emblema', icono: 'fabrica', rotulo: 'TSMC', en: [121.02, 24.78], tamano: 0.3, desde: 11.6, hasta: 16,
        v: {tamano: 0.25}},  // a tamaño 1 tapaba media pantalla en el plano cercano; a 0,45, aún un tercio (y en 9:16 más de la mitad del ancho)
      ...[[122.6, 24.6], [121.6, 26.0], [119.6, 23.2], [120.9, 21.4], [122.4, 22.6]].map((en, i) => ({tipo: 'zona', en, estilo: 'area', radioKm: 45,
        color: 'comunista', desde: +(16.6 + i * 0.25).toFixed(2), hasta: 23})),
      ...[[[122.9, 24.0], 200, 'destructor'], [[121.9, 26.3], 250, 'destructor'], [[119.3, 23.7], 70, 'destructor'], [[120.3, 21.3], 20, 'destructor'],
        [[123.4, 22.3], 330, 'portaaviones']].map(([en, rumbo, icono], i) => ({tipo: 'unidad', en, icono, rumbo, color: 'comunista', bandera: 'CHN',
        tamano: icono === 'portaaviones' ? 0.8 : 0.65, desde: +(17.4 + i * 0.3).toFixed(2), hasta: 23})),
      {tipo: 'texto', en: [123.9, 23.2], texto: 'Maniobras del EPL (esquema)', tamano: 16, cursiva: true, desde: 18.4, hasta: 22.8, v: {tipo: 'titulo', texto: 'Maniobras del EPL (esquema)', lectura: 'subtitulo', posicion: 'arriba'}},  // 9:16 (rehacer, 19-10): como rótulo de mapa el motor lo descartaba (0/4 s); va como subtítulo de pantalla  // 16:9: en 21,5° N caía en la esquina borrosa. 9:16 (juez 19-10): al suroeste, en mar libre (en [121,78, 22,56], entre anillos y buques, el motor lo descartaba)
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal', 'media'], caja: [112, 14, 132, 32]}, estilo: {flechas: true}, revela: 2, desde: 23.2},
      {tipo: 'texto', en: [121.1, 20.6], texto: 'Canal de Bashi', tamano: 18, cursiva: true, desde: 24.0, hasta: 28.4, v: {tamano: 12}},
      ...paises(['JPN', 'PHL'], 'occidente_aliado', 29.2, {bando: 'Taiwán y vecinos'}, 0.3),
      {tipo: 'ruta', puntos: [[122.93, 24.45], [121.87, 24.55]], color: 'bloque', discontinua: true, flecha: false, forma: 'recta', trazo: 1.2, desde: 29.6, hasta: 35},
      {tipo: 'pin', en: [123.0, 24.47], texto: 'Yonaguni · ≈ 110 km', color: 'occidente_aliado', estilo: 'punto', desde: 29.8, hasta: 34.7},
      {tipo: 'ficha', en: [127.77, 26.35], icono: 'avion', color: 'occidente', bandera: 'USA', desde: 30.4},
      {tipo: 'zona', en: [120.0, 24.6], estilo: 'objetivo', radioKm: 60, desde: 35.6},
      // Cierre: el plano final no tenía nada que leer más que la diana.
      {tipo: 'titulo', texto: 'El estrecho de Taiwán', subtitulo: 'entre la isla y China', posicion: 'abajo', desde: 37.2, hasta: 41.4, v: {subtitulo: ''}},
    ],
    vertical: ['La isla es vertical: encaja de forma natural en 9:16 (Taiwán en el tercio central y Fujian asomando a la izquierda).',
      'Distancia del estrecho: la línea discontinua queda casi horizontal; el rótulo «≈ 133 km» encima, a 14 px.',
      'Las cinco zonas de maniobras en anillo caben a zoom 4,8 en vertical.'],
    inciertos: ['Anchura del estrecho: «≈ 133 km» es la medida de la línea dibujada de Pingtan a la costa de Hsinchu sobre Natural Earth; no se afirma que sea el punto más estrecho.',
      'Zonas de maniobras y buques: esquemáticos (no son los polígonos oficiales de Joint Sword-2024A/B ni Strait Thunder-2025A). La fuente lo dice.',
      'Yonaguni–Taiwán: unos 110 km (la línea dibujada mide 108 km).'],
    datos: ['Polígonos oficiales de las zonas de maniobras del EPL (Mando del Teatro Oriental) como capa.'],
    verificacion: [{dato: 'Kinmen y Matsu, bajo administración de Taiwán', fuente: 'Gobierno de Taiwán'},
      {dato: 'Sede de TSMC en el Parque Científico de Hsinchu', fuente: 'tsmc.com'},
      {dato: 'Población de Taiwán: 23 600 776 (est. 2025)', fuente: 'CIA World Factbook (dominio público), https://www.cia.gov/the-world-factbook/countries/taiwan/'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 6
  {
    id: 'guerra-fria-1945', numero: 6, titulo: 'Europa, 1945', subtitulo: 'Donde se paró la guerra empezó otra',
    tesis: 'En 1945 la línea donde se encontraron los ejércitos aliados se convirtió en la frontera de Europa durante 45 años.',
    opciones: {archivo: 0.5},
    momento: 14.5,
    fuente: 'Natural Earth · Encuentro en el Elba: esquema',
    fuenteV: 'Natural Earth',
    paleta: {comunista: 'URSS y zona soviética', comunista_esfera: 'Esfera soviética', occidente_aliado: 'Aliados occidentales y sus zonas', neutro: 'Yugoslavia de Tito', bloque: 'Telón de acero'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [18, 50], zoom: 4.2, rumbo: -10, cuenta: 'Europa en mayo de 1945.', locucion: 'Mayo de 1945. Alemania se rinde.'},
      {tipo: 'acercar', dur: 6, centro: [12.7, 51.7], zoom: 6.3, hasta_centro: [12.9, 51.6], zoom_final: 6.6, rumbo: 15,
        cuenta: 'El Elba: soviéticos y estadounidenses se encuentran en Torgau.', locucion: 'El 25 de abril, soldados soviéticos y estadounidenses se dan la mano en el Elba.'},
      {tipo: 'establecer', dur: 6, centro: [10.5, 51.2], zoom: 5.3, rumbo: -20, cuenta: 'Alemania ocupada en cuatro zonas; Berlín, en cuatro sectores.',
        locucion: 'Alemania queda dividida en cuatro zonas de ocupación. Berlín, también.'},
      {tipo: 'deriva', dur: 6, centro: [18.5, 52], zoom: 5.1, rumbo: 10, cuenta: 'Polonia se desplaza al oeste: de las fronteras de 1938 a las de 1945.',
        locucion: 'Polonia se desplaza hacia el oeste: pierde el este y gana el antiguo este de Alemania.',
        v: {centro: [17.8, 52], zoom: 3.7}},  // 9:16: a zoom 4,3 no cabían las dos líneas (Oder-Neisse y Curzon) y sus rótulos salían cortados
      {tipo: 'acercar', dur: 5, centro: [34.2, 44.6], zoom: 7.0, hasta_centro: [34.16, 44.5], zoom_final: 7.3, rumbo: -15,
        cuenta: 'Yalta (febrero) y Potsdam (julio): las conferencias que trazaron el reparto.', locucion: 'El reparto se había pactado en Yalta, en Crimea, en febrero.'},
      {tipo: 'establecer', dur: 6, centro: [22, 48], zoom: 4.4, rumbo: 20, cuenta: 'La esfera soviética en Europa del Este.',
        locucion: 'El Ejército Rojo se queda en media Europa.'},
      {tipo: 'alejar', dur: 7, centro: [14, 50], zoom: 4.6, zoom_final: 4.3, rumbo: -10, cuenta: 'El telón de acero (Churchill, 1946).',
        locucion: 'Un año después, Churchill le pone nombre: un telón de acero, de Stettin a Trieste.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Europa, 1945', subtitulo: 'Donde se paró la guerra empezó otra', desde: 0.4, hasta: 4.6, v: {subtitulo: ''}},
      // Fronteras de 1945 (zonas de ocupación reales); en el plano de Polonia, un vistazo a 1938 que se funde a 1945.
      {tipo: 'epoca', anio: 1945, desde: 0, hasta: 18.4, fundido: 0.9},
      {tipo: 'epoca', anio: 1938, desde: 18.4, hasta: 20.8, fundido: 0.9},
      {tipo: 'epoca', anio: 1945, desde: 20.8, fundido: 1.6},
      {tipo: 'fecha', texto: '', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'Alemania (zonas de ocupación)', epoca: 1945, color: 'neutral', bando: 'Alemania vencida', desde: 0.9, hasta: 12.6},
      // La URSS de 1945 incluye el este de la Polonia de 1938 (Kresy): en el vistazo a 1938 se cambia por la de 1938. Con
      // las dos a la vez, el borde de la de 1945 (≈ línea Curzon) cruzaba «Polonia en 1938» como una raya interior.
      {tipo: 'pais', pais: 'URSS', epoca: 1945, color: 'comunista', bando: 'URSS y su zona', desde: 1.6, hasta: 18.4},
      {tipo: 'pais', pais: 'URSS', epoca: 1938, color: 'comunista', bando: 'URSS y su zona', desde: 18.4, hasta: 20.8},
      {tipo: 'pais', pais: 'URSS', epoca: 1945, color: 'comunista', bando: 'URSS y su zona', desde: 20.8},
      ...paises(['Reino Unido', 'Francia', 'Bélgica', 'Países Bajos', 'Luxemburgo'], 'occidente_aliado', 2.2, {epoca: 1945, bando: 'Aliados occidentales y sus zonas'}, 0.08),
      {tipo: 'hilera', puntos: [[11.5, 52.05], [12.15, 51.75], [12.85, 51.45], [13.6, 50.95]], n: 14, color: 'occidente_aliado', icono: 'soldado', bandera: 'USA', desde: 6.6, hasta: 12},
      {tipo: 'hilera', puntos: [[11.85, 52.3], [12.6, 51.95], [13.25, 51.7], [13.95, 51.2]], n: 14, color: 'comunista', icono: 'soldado', desde: 7.2, hasta: 12},
      {tipo: 'zona', en: [13.0, 51.56], estilo: 'objetivo', radioKm: 10, desde: 8.4, hasta: 12},
      {tipo: 'texto', en: [12.2, 51.2], texto: 'Torgau · 25 abr. 1945', tamano: 20, desde: 8.6, hasta: 12, v: {tamano: 13, en: [13.0, 50.75]}},  // 9:16 (juez 19-10): bajo Torgau y las hileras (encima no cabía); en [12,08, 53,25] quedaba 2° al norte y a 125 px de su punto  // 16:9: al sur de las hileras (al norte caía en la franja borrosa)
      {tipo: 'pais', pais: 'Zona soviética', epoca: 1945, color: 'comunista', bando: 'URSS y su zona', desde: 12.3},
      ...paises(['Zona británica', 'Zona estadounidense', 'Zona francesa', 'Protectorado del Sarre'], 'occidente_aliado', 12.7,
        {epoca: 1945, bando: 'Aliados occidentales y sus zonas'}, 0.2),
      // Sin textos «Zona soviética / estadounidense / francesa»: el nombre de cada zona ya lo pone el rótulo de la época y
      // salía dos veces (ZONA FRANCESA encima de «Zona francesa»).
      {tipo: 'zona', en: [13.4, 52.52], estilo: 'area', radioKm: 22, trama: true, color: 'occidente_aliado', color2: 'comunista', desde: 14.2},
      {tipo: 'texto', en: [13.9, 51.95], texto: 'Berlín · cuatro sectores', tamano: 16, desde: 14.6, hasta: 18, v: {tamano: 11, texto: 'Berlín', en: [12.4, 53.0]}},  // 16:9: al sureste; encima se mezclaba con ZONA SOVIÉTICA
      // Polonia: la de 1938 (gris) se funde con la de 1945 (esfera soviética).
      {tipo: 'pais', pais: 'Polonia', epoca: 1938, color: 'neutro', bando: 'Polonia en 1938', desde: 18.4, hasta: 20.8},
      {tipo: 'pais', pais: 'Polonia', epoca: 1945, color: 'comunista_esfera', bando: 'Esfera soviética', desde: 20.8},
      {tipo: 'ruta', puntos: [[14.3, 53.9], [14.6, 52.6], [14.75, 51.6], [14.85, 50.9]], color: 'bloque', discontinua: true, flecha: false, forma: 'recta', trazo: 1.6, desde: 21.4, hasta: 24},
      {tipo: 'texto', en: [15.4, 53.4], texto: 'Oder-Neisse', tamano: 18, cursiva: true, desde: 21.8, hasta: 24, v: {tamano: 12, en: [19.8, 53.7]}},
      {tipo: 'texto', en: [25.6, 52.6], texto: 'Línea Curzon', tamano: 18, cursiva: true, desde: 22.2, hasta: 24, v: {tamano: 12, en: [22.3, 51.3]}},
      {tipo: 'pin', en: [34.16, 44.5], texto: 'Yalta · feb. 1945', color: 'bloque', estilo: 'pulso', desde: 24.4, hasta: 28.8},
      // Fichas de líder a tamaño 0,25 y más separadas: a tamaño 1, en el plano cercano de Yalta, cada una tapaba media
      // pantalla (en 9:16 solo se veía la de Stalin, cortada); a 0,45 aún se montaban y tapaban los apellidos.
      {tipo: 'lider', nombre: 'Winston Churchill', rotulo: 'CHURCHILL', en: [33.6, 44.86], tamano: 0.25, desde: 25.0},
      {tipo: 'lider', nombre: 'Franklin D. Roosevelt', rotulo: 'ROOSEVELT', en: [34.2, 44.92], tamano: 0.25, desde: 25.3},
      {tipo: 'lider', nombre: 'Iósif Stalin', rotulo: 'STALIN', en: [34.8, 44.86], tamano: 0.25, desde: 25.6},
      ...paises(['Checoslovaquia', 'Hungría', 'Rumania', 'Bulgaria'], 'comunista_esfera', 29.4, {epoca: 1945, bando: 'Esfera soviética'}, 0.12),
      {tipo: 'pais', pais: 'Yugoslavia', epoca: 1945, color: 'neutro', bando: 'Yugoslavia (Tito)', desde: 30.4},
      {tipo: 'ruta', nombre: 'Telón de acero', puntos: [[14.55, 53.43], [13.77, 45.65]], color: 'bloque', discontinua: false, flecha: false, forma: 'recta', grosor: 5, trazo: 3, desde: 35.6},
      {tipo: 'texto', en: [6.0, 55.6], texto: '«De Stettin a Trieste»', tamano: 18, cursiva: true, desde: 37.0, hasta: 41.4,
        v: {tamano: 12, texto: '«De Stettin a Trieste»', en: [14.6, 54.7]}},  // en [17, 56.2] salía cortado por la derecha
    ],
    vertical: ['El Elba (plano 2) corre en diagonal NO-SE: en 9:16 queda bien con rumbo 15 y las dos hileras en el tercio central.',
      'Cita de Churchill acortada a «De Stettin a Trieste».'],
    inciertos: ['Fronteras de 1938 y 1945 de historical-basemaps (escala mundial): bordes aproximados. Austria también tuvo cuatro zonas de ocupación (los datos no las separan).',
      'Esfera soviética en 1945: Checoslovaquia no fue comunista hasta 1948; Hungría, Rumanía y Bulgaria, con ocupación o control soviético. Se cuenta como «esfera», no como regímenes.',
      'Líneas Oder-Neisse y Curzon: trazos de realce aproximados sobre las fronteras de 1945.',
      'Fichas de Churchill, Roosevelt y Stalin: de emblema (sin retrato). Para retratos, fotos de Yalta del U.S. Army Signal Corps (dominio público) con el conector (ficha_lider).'],
    datos: ['Bandera soviética para las fichas del Ejército Rojo (hoy van sin bandera).'],
    verificacion: [{dato: 'Encuentro en Torgau: 25-4-1945', fuente: 'U.S. Army Center of Military History'}, {dato: 'Yalta: 4–11 feb. 1945; Potsdam: 17 jul.–2 ago. 1945', fuente: 'Office of the Historian (history.state.gov)'},
      {dato: 'Discurso del telón de acero: Fulton, 5-3-1946', fuente: 'International Churchill Society'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 7
  {
    id: 'primera-guerra-mundial', numero: 7, titulo: '1914', subtitulo: 'La guerra que nadie supo parar',
    tesis: 'Un asesinato en Sarajevo activó dos bloques de alianzas y en cuatro meses Europa quedó partida por una línea de trincheras desde el mar del Norte hasta Suiza.',
    opciones: {archivo: 0.55},
    momento: 9,
    fuente: 'Natural Earth · Frente de 1914: trazado aproximado',
    fuenteV: 'Natural Earth · Frente: aprox.',
    paleta: {adversario: 'Potencias Centrales', occidente_aliado: 'Entente', occidente: 'Estados Unidos', neutral: 'Neutrales', bloque: 'Frente y batallas'},
    planos: [
      {tipo: 'acercar', dur: 5, centro: [18.4, 43.85], zoom: 7.0, hasta_centro: [18.41, 43.86], zoom_final: 7.3, rumbo: -10,
        cuenta: 'Sarajevo, 28 de junio de 1914.', locucion: 'Sarajevo, 28 de junio de 1914. Asesinan al heredero de Austria-Hungría.'},
      {tipo: 'establecer', dur: 6, centro: [22, 49], zoom: 3.9, rumbo: 15, cuenta: 'Los dos bloques: Entente y Potencias Centrales.',
        locucion: 'En cinco semanas, las alianzas arrastran a toda Europa.', v: {centro: [22, 48]}},
      {tipo: 'deriva', dur: 6, centro: [5.0, 50.2], zoom: 5.6, rumbo: -15, direccion: 230, cuenta: 'Agosto de 1914: Alemania invade Bélgica hacia París.',
        locucion: 'Alemania invade Bélgica para caer sobre París. La detienen en el Marne.'},
      {tipo: 'establecer', dur: 6, centro: [4.0, 49.7], zoom: 5.7, rumbo: 10, cuenta: 'El frente occidental se congela: del mar del Norte a Suiza.',
        locucion: 'A finales de 1914, una línea de trincheras va del mar del Norte a Suiza.'},
      {tipo: 'orbita', dur: 5, centro: [5.38, 49.16], zoom: 7.6, rumbo: -20, velocidad: 0.7, cuenta: 'Verdún, 1916.',
        locucion: 'En Verdún, durante diez meses, se lucha por unos pocos kilómetros.'},
      {tipo: 'acercar', dur: 5, centro: [26.3, 40.15], zoom: 7.4, hasta_centro: [26.3, 40.15], zoom_final: 7.7, rumbo: 15,
        cuenta: 'Galípoli, 1915: la Entente intenta abrir los Dardanelos.', locucion: 'En Galípoli, la Entente intenta forzar los Dardanelos y fracasa.'},
      {tipo: 'alejar', dur: 7, centro: [-28, 46], zoom: 2.9, zoom_final: 2.6, rumbo: -10, inclinacion: 50,
        cuenta: '1917: EE. UU. entra en la guerra; 11 de noviembre de 1918, armisticio.', locucion: 'En 1917 entra Estados Unidos. El 11 de noviembre de 1918 callan las armas.',
        v: {centro: [-38, 43], zoom: 1.75, zoom_final: 1.55}},
    ],
    elementos: [
      {tipo: 'titulo', texto: '1914', subtitulo: 'La guerra que nadie supo parar', desde: 0.4, hasta: 4, v: {subtitulo: ''}},
      {tipo: 'epoca', anio: 1914, desde: 0},
      ...fechas([[5, 11, 'AGO 1914'], [11, 17, 'AGO–SEP 1914'], [17, 23, 'DIC 1914'], [23, 28, '1916'], [28, 33, '1915'], [33, 40, '1917–1918']]),
      {tipo: 'leyenda', desde: 5.4},
      {tipo: 'zona', en: [18.41, 43.86], estilo: 'objetivo', radioKm: 12, desde: 0.9, hasta: 5},
      {tipo: 'texto', en: [18.41, 43.62], texto: '28 de junio de 1914', tamano: 20, desde: 1.4, hasta: 5, v: {tamano: 13, en: [18.41, 44.3]}},  // 16:9: bajo la diana (encima caía en la franja borrosa)
      ...paises(['Imperio alemán', 'Austria-Hungría'], 'adversario', 5.4, {epoca: 1914, bando: 'Potencias Centrales'}, 0.15),
      ...paises(['Francia', 'Reino Unido', 'Imperio ruso', 'Serbia', 'Montenegro', 'Bélgica'], 'occidente_aliado', 6.4, {epoca: 1914, bando: 'Entente'}, 0.08),
      ...paises(['España', 'Suiza', 'Países Bajos', 'Dinamarca', 'Noruega', 'Suecia'], 'neutral', 7.4, {epoca: 1914, bando: 'Neutrales'}, 0.05),
      {tipo: 'pais', pais: 'Imperio otomano', epoca: 1914, color: 'adversario', bando: 'Potencias Centrales', desde: 8.4},
      {tipo: 'texto', en: [29.2, 41.9], texto: 'Desde nov. 1914', tamano: 16, desde: 8.6, hasta: 11, solo: 'h'},  // en [31, 40.6] salía cortado en la esquina borrosa
      {tipo: 'pais', pais: 'Reino de Italia', epoca: 1914, color: 'occidente_aliado', bando: 'Entente', desde: 9.4},
      {tipo: 'texto', en: [12.5, 43.6], texto: 'Desde 1915', tamano: 16, desde: 9.4, hasta: 11, v: {tamano: 11, texto: '1915', en: [11.2, 43.5]}},  // en 13,5° E tapaba MONTENEGRO (revisor, 20-10)
      {tipo: 'ruta', puntos: [[6.2, 50.75], [5.0, 50.6], [3.6, 50.3], [2.9, 49.4]], estilo: 'ataque', anchoKm: 70, color: 'adversario', trazo: 3, desde: 11.6, hasta: 17.2},
      {tipo: 'zona', en: [3.2, 48.95], estilo: 'objetivo', radioKm: 35, desde: 14.6, hasta: 17.2},
      {tipo: 'texto', en: [3.2, 48.55], texto: 'Marne · sept. 1914', tamano: 18, desde: 14.8, hasta: 17.2, v: {tamano: 12, texto: 'Marne', en: [3.4, 48.6]}},  // entero salía cortado por la izquierda
      {tipo: 'territorio', nombre: 'Bélgica ocupada', pais: 'Bélgica', epoca: 1914, color: 'adversario', bando: 'Potencias Centrales', direccion: 270, frente: [2.9, 51],
        avance: 1.6, desde: 17.0},
      {tipo: 'ruta', nombre: 'Frente occidental', puntos: [[2.75, 51.13], [2.88, 50.85], [2.78, 50.29], [3.0, 49.58], [3.32, 49.38], [4.03, 49.26], [5.38, 49.16],
        [5.54, 48.89], [6.05, 48.9], [6.6, 48.6], [7.0, 48.1], [7.17, 47.5]], color: 'bloque', discontinua: false, flecha: false, forma: 'recta', grosor: 5, trazo: 2.4, desde: 17.4},
      {tipo: 'hilera', puntos: [[2.55, 51.05], [2.6, 50.3], [2.8, 49.55], [3.9, 49.1], [5.2, 49.0]], n: 20, color: 'occidente_aliado', icono: 'soldado', bandera: 'FRA', desde: 18.4, hasta: 23},
      {tipo: 'hilera', puntos: [[3.05, 51.05], [3.05, 50.3], [3.35, 49.6], [4.1, 49.45], [5.5, 49.35]], n: 20, color: 'adversario', icono: 'soldado', desde: 18.9, hasta: 23},
      {tipo: 'texto', en: [2.05, 49.3], texto: 'Frente occidental', tamano: 20, desde: 19.6, hasta: 23, v: {tamano: 13, en: [3.7, 48.75]}},  // en [2.05, 49.3] salía cortado por la izquierda
      {tipo: 'zona', en: [5.38, 49.16], estilo: 'objetivo', radioKm: 18, desde: 23.4, hasta: 28},
      {tipo: 'texto', en: [5.38, 48.98], texto: 'Verdún · feb.–dic. 1916', tamano: 20, desde: 23.7, hasta: 28, v: {tamano: 13, texto: 'Verdún · 1916', en: [5.3, 48.84]}},  // pisaba la diana y el frente
      {tipo: 'pais', pais: 'Bulgaria', epoca: 1914, color: 'adversario', bando: 'Potencias Centrales', desde: 28.4},
      {tipo: 'ruta', puntos: [[25.75, 39.85], [26.19, 40.05]], color: 'occidente_aliado', discontinua: true, forma: 'arco', trazo: 1.6, movil: 'barco', desde: 28.5, hasta: 33},
      {tipo: 'ruta', puntos: [[25.8, 40.05], [26.28, 40.24]], color: 'occidente_aliado', discontinua: true, forma: 'arco', trazo: 1.6, movil: 'barco', desde: 28.9, hasta: 33},
      {tipo: 'texto', en: [26.6, 39.9], texto: 'Galípoli · 1915–1916', tamano: 20, desde: 29.0, hasta: 33, v: {tamano: 13}},
      {tipo: 'pais', pais: 'Estados Unidos', epoca: 1914, color: 'occidente', bando: 'Entente', desde: 33.4},
      {tipo: 'ruta', puntos: [[-73.8, 40.4], [-4.8, 48.3]], color: 'occidente_aliado', discontinua: true, forma: 'geodesica', trazo: 3, movil: 'barco', tamanoMovil: 0.6, desde: 33.8},
      {tipo: 'texto', en: [-40, 40.5], texto: 'Abril de 1917: entra EE. UU.', tamano: 20, desde: 34.6, hasta: 38, v: {tamano: 13, texto: 'Abril de 1917'}},
      {tipo: 'titulo', texto: '11 de noviembre de 1918', subtitulo: 'Armisticio', posicion: 'abajo', desde: 37.8, hasta: 41},
    ],
    vertical: ['Plano 2 (bloques) a zoom 3,1 centrado en 22° E: Francia y Rusia rozan los bordes; lo que importa es el centro.',
      'Frente occidental en vertical: la línea va de norte a sur, encaja en 9:16; hileras de 20 fichas a cada lado.',
      'Convoy del Atlántico (plano 7) a zoom 2,0: Nueva York y Brest en diagonal.'],
    inciertos: ['Fronteras de 1914 de historical-basemaps (escala mundial): bordes aproximados.',
      'Longitud del frente occidental «unos 700 km» (tesis): cifra habitual (≈ 440 millas); confirmar fuente si se locuta.',
      'Trazado del frente de finales de 1914: 12 puntos aproximados.', 'EE. UU. entró como «potencia asociada», no como miembro de la Entente; la leyenda lo simplifica.',
      'Fichas alemanas sin bandera (la actual sería anacrónica).'],
    datos: ['Banderas históricas: Imperio alemán, Austria-Hungría, Imperio otomano, Imperio ruso.'],
    verificacion: [{dato: 'Atentado de Sarajevo: 28-6-1914', fuente: 'Imperial War Museums'}, {dato: 'Imperio otomano en guerra: nov. 1914; Italia: 23-5-1915; Bulgaria: oct. 1915', fuente: 'Imperial War Museums'},
      {dato: 'EE. UU. declara la guerra: 6-4-1917', fuente: 'National Archives (EE. UU.)'}, {dato: 'Armisticio: 11-11-1918', fuente: 'Imperial War Museums'},
      {dato: 'Verdún: 21-2 a 18-12-1916', fuente: 'Mémorial de Verdun'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 8
  {
    id: 'segunda-guerra-mundial', numero: 8, titulo: '1939–1945', subtitulo: 'La guerra que se decidió en el Este',
    tesis: 'La Segunda Guerra Mundial en Europa se decidió en el frente oriental y terminó con dos ejércitos encontrándose en el corazón de Alemania.',
    opciones: {archivo: 0.45},
    momento: 18,
    fuente: 'Natural Earth · Avances: esquema',
    paleta: {adversario: 'Eje', occidente_aliado: 'Aliados occidentales', comunista: 'URSS (aliada desde 1941)', comunista_esfera: 'URSS (1939–1941, pacto con Alemania)', bloque: 'Dianas'},
    planos: [
      {tipo: 'establecer', dur: 5, centro: [15, 50], zoom: 3.9, rumbo: -10, cuenta: 'El Eje en 1939.', locucion: 'Septiembre de 1939.'},
      {tipo: 'acercar', dur: 5, centro: [19.5, 52], zoom: 5.2, hasta_centro: [20, 52], zoom_final: 5.5, rumbo: 15, cuenta: 'Polonia, repartida.',
        locucion: 'Alemania invade Polonia. Dos semanas y media después entra la URSS por el este.',
        v: {centro: [21.5, 52], hasta_centro: [22, 52]}},  // 9:16: la parte soviética y la línea de 1939 quedaban fuera por la derecha
      {tipo: 'deriva', dur: 6, centro: [2.5, 48.5], zoom: 5.0, rumbo: -15, direccion: 250, cuenta: 'Francia cae en seis semanas (1940).',
        locucion: 'En 1940, Francia cae en seis semanas.'},
      {tipo: 'establecer', dur: 6, centro: [30, 53], zoom: 4.3, rumbo: 10, cuenta: 'Barbarroja: 22 de junio de 1941.',
        locucion: 'En junio de 1941, Hitler ataca a la Unión Soviética con tres grupos de ejércitos.', v: {centro: [30, 52]}},
      {tipo: 'orbita', dur: 6, centro: [43.6, 48.7], zoom: 6.6, rumbo: -20, velocidad: 0.7, cuenta: 'Stalingrado: el cerco (noviembre de 1942).',
        locucion: 'En Stalingrado, el Ejército Rojo cierra la tenaza sobre el Sexto Ejército.'},
      {tipo: 'acercar', dur: 6, centro: [-0.7, 49.6], zoom: 7.0, hasta_centro: [-0.7, 49.45], zoom_final: 7.3, rumbo: 15,
        cuenta: 'Normandía, 6 de junio de 1944.', locucion: 'El 6 de junio de 1944, los aliados desembarcan en Normandía.'},
      {tipo: 'alejar', dur: 7, centro: [12.5, 51.8], zoom: 5.5, zoom_final: 5.2, rumbo: -10, cuenta: 'Primavera de 1945: dos ejércitos hacia Berlín.',
        locucion: 'En la primavera de 1945, dos ejércitos avanzan hacia Berlín. El 8 de mayo, Alemania se rinde.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: '1939–1945', subtitulo: 'La guerra que se decidió en el Este', desde: 0.4, hasta: 4.6, v: {subtitulo: ''}},
      // Fronteras de 1938 (las vigentes al empezar la guerra) y, en el último plano, las de 1945.
      {tipo: 'epoca', anio: 1938, desde: 0, hasta: 34.6, fundido: 1.4},
      {tipo: 'epoca', anio: 1945, desde: 34.6, fundido: 1.4},
      ...fechas([[4.2, 10, 'SEP 1939'], [10, 16, 'MAY–JUN 1940'], [16, 22, '22 JUN 1941'], [22, 28, 'NOV 1942'], [28, 34, '6 JUN 1944'], [34, 41, 'MAY 1945']]),
      {tipo: 'leyenda', desde: 1.0},
      ...paises(['Alemania', 'Italia'], 'adversario', 0.8, {epoca: 1938, bando: 'Eje y territorio que controla', hasta: 34.6}, 0.6),
      ...paises(['Checoslovaquia', 'Albania'], 'adversario', 1.6, {epoca: 1938, bando: 'Eje y territorio que controla', hasta: 34.6}, 0.3),
      {tipo: 'pais', pais: 'URSS', epoca: 1938, color: 'comunista_esfera', bando: 'URSS (pacto con Alemania)', desde: 3.0, hasta: 16.6},
      ...paises(['Reino Unido', 'Francia'], 'occidente_aliado', 3.4, {epoca: 1938, bando: 'Aliados occidentales', hasta: 12.4}, 0.2),
      {tipo: 'pais', pais: 'Reino Unido', epoca: 1938, color: 'occidente_aliado', bando: 'Aliados occidentales', desde: 12.4, hasta: 34.6, fundido: 0},
      {tipo: 'territorio', nombre: 'Polonia ocupada por Alemania (aprox.)', pais: 'Polonia', epoca: 1938, color: 'adversario', bando: 'Eje y territorio que controla',
        direccion: 90, limite: LINEA_1939, avance: 2.0, desde: 5.4, hasta: 34.6},
      {tipo: 'territorio', nombre: 'Polonia ocupada por la URSS (aprox.)', pais: 'Polonia', epoca: 1938, color: 'comunista_esfera', bando: 'URSS (pacto con Alemania)',
        direccion: 270, limite: LINEA_1939, avance: 1.6, desde: 7.6, hasta: 16.6},
      {tipo: 'texto', en: [19.4, 50.2], texto: 'Sep. 1939 · reparto aprox.', tamano: 18, desde: 6.0, hasta: 10, v: {tamano: 12, texto: 'Sep. 1939 · reparto aprox.', en: [21.3, 50.4]}},
      {tipo: 'ruta', puntos: [[5.6, 50.1], [4.95, 49.7], [3.2, 49.9], [1.8, 50.15]], estilo: 'ataque', anchoKm: 60, color: 'adversario', trazo: 2.4, desde: 10.4, hasta: 16},
      {tipo: 'territorio', nombre: 'Francia ocupada (aprox.)', pais: 'Francia', epoca: 1938, color: 'adversario', bando: 'Eje y territorio que controla', direccion: 180,
        frente: [2.5, 46.9], avance: 2.6, desde: 12.0, hasta: 34.6},
      {tipo: 'pais', pais: 'Francia', epoca: 1938, color: 'neutral', bando: 'Francia de Vichy', desde: 12.4, hasta: 34.6},
      {tipo: 'texto', en: [3.0, 45.6], texto: 'Francia de Vichy', tamano: 16, desde: 13.8, hasta: 16, v: {tamano: 11, en: [2.5, 45.6]}},
      ...paises(['URSS', 'Estonia', 'Letonia', 'Lituania'], 'comunista', 16.4, {epoca: 1938, bando: 'URSS (aliada desde 1941)', hasta: 34.6}, 0.05),
      // El este de Polonia, soviético desde 1939, va con la URSS (antes salía en azul, con la leyenda de los aliados occidentales).
      {tipo: 'territorio', nombre: 'Este de Polonia, soviético desde 1939 (aprox.)', pais: 'Polonia', epoca: 1938, color: 'comunista', bando: 'URSS (aliada desde 1941)',
        direccion: 270, limite: LINEA_1939, avance: 0, desde: 16.4, hasta: 34.6},
      // Aliados de Alemania que firmaron el Pacto Tripartito en 1940–1941.
      ...paises(['Rumania', 'Hungría', 'Bulgaria'], 'adversario', 16.6, {epoca: 1938, bando: 'Eje y territorio que controla', hasta: 34.6}, 0.1),
      {tipo: 'ruta', puntos: [[21.6, 55.6], [24.5, 56.8], [28.3, 58.3], [30.3, 59.93]], estilo: 'ataque', anchoKm: 80, color: 'adversario', trazo: 3, desde: 17.2, hasta: 22},
      {tipo: 'ruta', puntos: [[23.7, 52.1], [27.6, 53.9], [32.0, 54.8], [36.2, 55.6]], estilo: 'ataque', anchoKm: 90, color: 'adversario', trazo: 3, desde: 17.5, hasta: 22},
      {tipo: 'ruta', puntos: [[23.0, 51.0], [26.2, 50.6], [30.3, 50.4]], estilo: 'ataque', anchoKm: 80, color: 'adversario', trazo: 3, desde: 17.8, hasta: 22},
      {tipo: 'zona', en: [44.5, 48.71], estilo: 'area', radioKm: 45, trama: true, color: 'adversario', desde: 22.4, hasta: 28},
      // La tenaza de Stalingrado es soviética: de la familia roja, no el azul de los aliados occidentales. En rosa (esfera):
      // en carmesí no se distinguiría de la URSS, que llena el plano.
      {tipo: 'ruta', puntos: [[42.7, 49.55], [43.2, 49.1], [43.55, 48.72]], estilo: 'ataque', anchoKm: 40, color: 'comunista_esfera', trazo: 2.2, desde: 23.0, hasta: 28},
      {tipo: 'ruta', puntos: [[44.6, 48.0], [44.0, 48.25], [43.6, 48.65]], estilo: 'ataque', anchoKm: 40, color: 'comunista_esfera', trazo: 2.2, desde: 23.3, hasta: 28},
      {tipo: 'texto', en: [43.4, 48.15], texto: 'Stalingrado · nov. 1942', tamano: 20, desde: 23.8, hasta: 28, v: {tamano: 13, texto: 'Stalingrado · 1942', en: [43.8, 49.4]}},  // en 44,2° E salía cortado por la derecha  // 16:9: al sur del cerco (al noreste caía en la franja borrosa)
      ...[[-1.17, 49.42], [-0.87, 49.37], [-0.57, 49.34], [-0.4, 49.33], [-0.28, 49.3]].map((en, i) => ({tipo: 'ruta', puntos: [[-0.9, 50.62], en],
        color: 'occidente_aliado', discontinua: true, forma: 'arco', trazo: 2.2, movil: 'barco', tamanoMovil: 0.8, desde: +(28.6 + i * 0.2).toFixed(2), hasta: 34})),
      ...[[-1.17, 49.39, 'USA'], [-0.87, 49.34, 'USA'], [-0.57, 49.31, 'GBR'], [-0.4, 49.3, 'CAN'], [-0.28, 49.27, 'GBR']].map(([lon, lat, b], i) => ({tipo: 'ficha',
        en: [lon, lat], icono: 'soldado', color: 'occidente_aliado', bandera: b, desde: +(30.6 + i * 0.15).toFixed(2), hasta: 34})),
      {tipo: 'texto', en: [-0.7, 49.95], texto: '6 de junio de 1944', tamano: 20, desde: 29.2, hasta: 33.6, v: {tamano: 13}},
      {tipo: 'pais', pais: 'URSS', epoca: 1945, color: 'comunista', bando: 'URSS (aliada desde 1941)', desde: 34.6},
      ...paises(['Reino Unido', 'Francia'], 'occidente_aliado', 34.6, {epoca: 1945, bando: 'Aliados occidentales'}, 0),
      {tipo: 'pais', pais: 'Alemania (zonas de ocupación)', epoca: 1945, color: 'neutral', bando: 'Alemania vencida (1945)', desde: 36.2},
      {tipo: 'ruta', puntos: [[7.0, 51.3], [9.4, 51.9], [11.6, 52.1]], estilo: 'ataque', anchoKm: 70, color: 'occidente_aliado', trazo: 2.6, desde: 34.8},
      {tipo: 'ruta', puntos: [[15.6, 52.4], [14.6, 52.5], [13.6, 52.52]], estilo: 'ataque', anchoKm: 70, color: 'comunista', trazo: 2.2, desde: 35.2},  // el Ejército Rojo, desde el Óder
      {tipo: 'titulo', texto: '8 de mayo de 1945', subtitulo: 'Fin en Europa', posicion: 'abajo', desde: 38.0, hasta: 42.9},
    ],
    vertical: ['Barbarroja (plano 4) en 9:16: las tres flechas apiladas de norte a sur.',
      'Normandía: cinco playas en horizontal no caben en 1080 de ancho → Utah y Sword rozan los bordes.', 'Rótulos de fecha a 13 px.'],
    inciertos: ['Fronteras de 1938: Bohemia y Moravia fueron protectorado alemán desde marzo de 1939 y Eslovaquia, estado cliente; Albania, ocupada por Italia en abril de 1939. Se pintan como territorio del Eje.',
      'Reparto de Polonia: la línea germano-soviética del 28-9-1939 (Pisa, Narew, Bug y San) está trazada a mano: aproximada, ±10–15 km.',
      'Francia ocupada: barrido recto hasta 46,9° N; la línea de demarcación real bajaba por la costa atlántica hasta España.',
      'Bálticos: independientes en 1939, anexionados por la URSS en 1940; aquí van con la URSS desde 1941.',
      'Color de la URSS: rosa (esfera) en 1939–41, pacto Mólotov-Ribbentrop; carmesí (aliada) desde 1941.',
      'Rumanía, Hungría y Bulgaria: se unen al Pacto Tripartito entre noviembre de 1940 y marzo de 1941; Finlandia, cobeligerante, no se colorea.'],
    datos: ['Fronteras de 1941/1942 (máxima extensión del Eje): historical-basemaps no las trae.', 'Banderas históricas (Reich, URSS, Italia monárquica).'],
    verificacion: [{dato: 'Invasión de Polonia 1-9-1939; URSS 17-9-1939', fuente: 'Imperial War Museums'}, {dato: 'Barbarroja 22-6-1941', fuente: 'Imperial War Museums'},
      {dato: 'Operación Urano 19-11-1942', fuente: 'Imperial War Museums'}, {dato: 'Día D 6-6-1944 (Utah, Omaha, Gold, Juno, Sword)', fuente: 'The National WWII Museum'},
      {dato: 'Rendición de Alemania: 8-5-1945', fuente: 'Imperial War Museums'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 9
  {
    id: 'vietnam-1956', numero: 9, titulo: 'Vietnam, 1956', subtitulo: 'Las elecciones que nunca llegaron',
    tesis: 'En 1956 Vietnam debía reunificarse en las urnas; la elección nunca se celebró y la línea provisional del paralelo 17 se convirtió en frontera.',
    // Los rótulos automáticos de la época (VIETNAM DEL NORTE / DEL SUR, por su punto de rótulo de historical-basemaps)
    // caían sobre Camboya y salían cortados en vertical: se ocultan y van como textos fijos, colocados plano a plano.
    opciones: {archivo: 0.35, ocultarRotulos: ['VNM', 'North Vietnam', 'South Vietnam']},
    momento: 16.5,
    fuente: 'Natural Earth · Línea de demarcación: trazado aprox. (±3 km)',
    fuenteV: 'Natural Earth · Línea de 1954: aprox.',
    paleta: {comunista_aliado: 'Vietnam del Norte (RDV)', comunista: 'China y la URSS', occidente_aliado: 'Vietnam del Sur y EE. UU.', neutro: 'Laos', neutral: 'Camboya e Indochina francesa', bloque: 'Línea de demarcación'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [105.5, 16.2], zoom: 4.8, rumbo: -8, cuenta: 'Indochina francesa en 1954.', locucion: 'Indochina, 1954. Francia pierde su imperio en Asia.',
        v: {centro: [106.0, 16.0]}},
      {tipo: 'acercar', dur: 6, centro: [103.0, 21.4], zoom: 7.0, hasta_centro: [103.02, 21.39], zoom_final: 7.3, rumbo: 15,
        cuenta: 'Dien Bien Phu, mayo de 1954.', locucion: 'En Dien Bien Phu, el Viet Minh derrota al ejército francés.'},
      {tipo: 'establecer', dur: 6, centro: [106.4, 17.3], zoom: 5.6, rumbo: 12, cuenta: 'Ginebra, julio de 1954: dos zonas a ambos lados del paralelo 17.',
        locucion: 'Los acuerdos de Ginebra parten el país en dos zonas. Provisionalmente: las elecciones serían en julio de 1956.',
        v: {centro: [105.9, 15.9]}},
      {tipo: 'deriva', dur: 7, centro: [107.4, 15.6], zoom: 5.2, rumbo: 20, direccion: 180, cuenta: 'El éxodo al sur, 1954–1955.',
        locucion: 'Durante trescientos días, cientos de miles de personas cruzan la línea, la mayoría hacia el sur.',
        v: {centro: [105.6, 13.4], zoom: 4.8, rumbo: 40}},
      {tipo: 'acercar', dur: 6, centro: [106.6, 10.9], zoom: 6.6, hasta_centro: [106.7, 10.8], zoom_final: 6.9, rumbo: -12,
        cuenta: 'Saigón: Diem proclama la República de Vietnam y rechaza las elecciones.', locucion: 'En Saigón, Ngo Dinh Diem proclama la República y se niega a votar.'},
      {tipo: 'establecer', dur: 6, centro: [109, 21], zoom: 4.2, rumbo: 15, cuenta: 'Quién respalda a quién.', locucion: 'China y la URSS respaldan al norte. Estados Unidos, al sur.',
        v: {centro: [107.5, 18.5]}},
      {tipo: 'alejar', dur: 7, centro: [106.2, 16.6], zoom: 5.1, zoom_final: 4.8, rumbo: -5, cuenta: 'Julio de 1956: no hay elecciones; la línea se queda.',
        locucion: 'Julio de 1956 pasa sin elecciones. La línea provisional dura unos veinte años.',
        v: {centro: [105.7, 14.6]}},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Vietnam, 1956', subtitulo: 'Las elecciones que nunca llegaron', desde: 0.4, hasta: 4, v: {subtitulo: ''}},
      // 1954: la Indochina francesa de 1945 (Tonkín, Annam, Cochinchina); desde Ginebra, las fronteras de 1956.
      {tipo: 'epoca', anio: 1945, desde: 0, hasta: 12.4, fundido: 1.2},
      {tipo: 'epoca', anio: 1956, desde: 12.4, fundido: 1.2},
      ...fechas([[4.0, 6, '1954'], [6, 12, 'MAY 1954'], [12, 18, 'JUL 1954'], [18, 25, '1954–1955'], [25, 31, 'OCT 1955'], [31, 37, '1956'], [37, 44, 'JUL 1956']]),
      {tipo: 'leyenda', desde: 1.2},
      ...paises(['Tonkín', 'Annam', 'Cochinchina'], 'neutral', 0.8, {epoca: 1945, bando: 'Indochina francesa', hasta: 12.4}, 0.1),
      {tipo: 'pais', pais: 'Laos', epoca: 1945, color: 'neutro', bando: 'Laos', desde: 1.6, hasta: 12.4},
      {tipo: 'pais', pais: 'Camboya', epoca: 1945, color: 'neutral', bando: 'Indochina francesa', desde: 2.0, hasta: 12.4},
      {tipo: 'zona', en: [103.02, 21.39], estilo: 'objetivo', radioKm: 14, desde: 6.4, hasta: 12},
      {tipo: 'texto', en: [103.02, 21.08], texto: 'Dien Bien Phu · mayo 1954', tamano: 20, desde: 6.9, hasta: 11.3, v: {tamano: 13, texto: 'Dien Bien Phu · 1954', en: [103.02, 21.05]}},  // más abajo: pisaba la diana (16:9 y 9:16)
      {tipo: 'pais', pais: 'Vietnam del Norte', epoca: 1956, color: 'comunista_aliado', bando: 'Vietnam del Norte (RDV)', desde: 12.4},
      {tipo: 'pais', pais: 'Vietnam del Sur', epoca: 1956, color: 'occidente_aliado', bando: 'Vietnam del Sur', desde: 13.0},
      {tipo: 'pais', pais: 'Laos', epoca: 1956, color: 'neutro', bando: 'Laos', desde: 12.4},
      {tipo: 'pais', pais: 'Camboya', epoca: 1956, color: 'neutral', bando: 'Camboya', desde: 12.4},
      // Rótulos de los dos Vietnam (los automáticos van ocultos: opciones.ocultarRotulos) al estrenarse la partición y en el
      // cierre: 4,4 s, el máximo de un rótulo (docs/REELS-CINE.md §6); después los nombra la leyenda. En 9:16 el cierre
      // acaba en el corte de 34 s: el plano siguiente centra la zona (regla 12, con China) y los dejaba bajo la leyenda.
      ...[13.0, 31.4].flatMap((d) => [
        {tipo: 'texto', en: [104.9, 21.85], texto: 'Vietnam\ndel Norte', mayusculas: true, espaciado: 0.18, tamano: 20, color: '#3B3226', desde: d, hasta: +(d + 4.4).toFixed(1),
          v: {tamano: 13, texto: 'Vietnam\ndel Norte', en: [106.0, 20.45], ...(d > 30 ? {hasta: 33.8} : {})}},
        {tipo: 'texto', en: [108.4, 14.7], texto: 'Vietnam\ndel Sur', mayusculas: true, espaciado: 0.18, tamano: 20, color: '#3B3226', desde: d + 0.4, hasta: +(d + 4.8).toFixed(1),
          v: {tamano: 13, texto: 'Vietnam\ndel Sur', en: [107.8, 15.84], ...(d > 30 ? {hasta: 33.8} : {})}},
      ]),
      {tipo: 'ruta', nombre: 'Línea de demarcación', puntos: LINEA_17, color: 'bloque', discontinua: false, flecha: false, forma: 'recta', grosor: 5, trazo: 1.4, desde: 14.2},
      {tipo: 'texto', en: [108.9, 17.35], texto: 'Paralelo 17 · provisional', tamano: 18, cursiva: true, desde: 14.8, hasta: 19.2, v: {tamano: 12, texto: 'Paralelo 17', en: [107.8, 17.35]}},  // en 108,2° E rozaba el borde derecho
      {tipo: 'ruta', nombre: 'Éxodo por mar', puntos: [[106.85, 20.65], [107.6, 19.6], [108.2, 17.6], [109.6, 15.0], [109.8, 12.6], [109.4, 11.1], [108.0, 10.2], [107.2, 10.25]],
        color: 'occidente_aliado', discontinua: true, flecha: true, forma: 'recta', trazo: 5, movil: 'barco', desde: 19.2, hasta: 25.5, mar: true},
      // En 9:16 el barco iba sin rótulo: nada decía qué era.
      {tipo: 'texto', en: [109.4, 12.0], texto: 'Éxodo al sur · 1954–55', tamano: 18, desde: 20.2, hasta: 24.6, v: {tamano: 12, texto: 'Éxodo al sur', en: [106.3, 11.8]}},
      {tipo: 'pin', en: [106.70, 10.78], texto: 'Saigón', color: 'occidente_aliado', estilo: 'capital', etiqueta: 'halo', desde: 25.6, hasta: 30},
      // ↑ Solo en su plano: en 9:16 el plano final aleja y el nombre pisaba «Vietnam del Sur» y Camboya; en 16:9 caía sobre
      // la línea de fuente y bajo el título final.
      {tipo: 'texto', en: [106.7, 10.25], texto: 'República de Vietnam · 1955', tamano: 18, desde: 26.2, hasta: 30.6, v: {tamano: 12, texto: 'República de Vietnam · 1955', en: [106.4, 9.95]}},  // pisaba el punto de Saigón
      {tipo: 'ficha', en: [106.95, 11.15], icono: 'mando', color: 'occidente_aliado', bandera: 'USA', desde: 27.0, hasta: 31},
      {tipo: 'texto', en: [107.35, 11.55], texto: 'Asesores de EE. UU.', tamano: 16, desde: 27.2, hasta: 31, v: {tamano: 11, texto: 'Asesores EE. UU.', en: [106.0, 12.4]}},  // en 107,2° E salía cortado; en 11,9° N pisaba «Saigón»
      {tipo: 'pais', pais: 'China', epoca: 1956, color: 'comunista', bando: 'China y la URSS (apoyo al Norte)', desde: 31.4},
      {tipo: 'ruta', puntos: [[108.3, 22.8], [106.6, 21.3]], color: 'comunista_aliado', discontinua: true, forma: 'arco', trazo: 1.6, desde: 32.2, hasta: 37},
      // Un solo rótulo de dos líneas: separados, las dos líneas se pisaban.
      {tipo: 'texto', en: [112.5, 20.0], texto: 'China y URSS → Norte', tamano: 18, desde: 32.6, hasta: 37, solo: 'h'},
      {tipo: 'texto', en: [112.5, 17.4], texto: 'EE. UU. → Sur', tamano: 18, desde: 32.9, hasta: 37, solo: 'h'},  // En 9:16 no cabe junto a los dos Vietnam: lo dicen la flecha y la leyenda.
      {tipo: 'titulo', texto: 'Julio de 1956', subtitulo: 'Sin elecciones: la línea se queda', posicion: 'abajo', desde: 38.6, hasta: 44},
    ],
    vertical: ['Vietnam es alargado de norte a sur: en 9:16 el plano general entra entero.',
      'La línea del paralelo 17 cruza el tercio central; el rótulo «Paralelo 17» a 12 px sobre el mar.', 'Éxodo por mar: la deriva hacia el sur acompaña al barco.'],
    inciertos: ['Número de desplazados al sur (1954–55): las cifras van de unos 800 000 a cerca de 1 000 000 según la fuente → la pieza no da cifra.',
      'La línea de demarcación seguía el río Ben Hai y luego una recta hasta Laos (≈ 17° N): trazado aproximado (±3 km).',
      'Fronteras de 1945 y 1956 de historical-basemaps; Vietnam del Norte y del Sur, construidos aparte (Natural Earth cortado en la línea).',
      'La ruta de apoyo chino (Nanning → Hanói) es esquemática.'],
    datos: ['Bandera de Vietnam del Sur (la actual de Vietnam vale para la RDV); no hay bandera de la URSS.'],
    verificacion: [{dato: 'Dien Bien Phu cae el 7-5-1954', fuente: 'Office of the Historian (history.state.gov)'}, {dato: 'Acuerdos de Ginebra: 21-7-1954 (elecciones en julio de 1956, Declaración final, punto 7)', fuente: 'Office of the Historian'},
      {dato: 'Proclamación de la República de Vietnam: 26-10-1955', fuente: 'Office of the Historian'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 10
  {
    id: 'ucrania-1945', numero: 10, titulo: 'Ucrania, 1945', subtitulo: 'Las fronteras que dibujó la guerra',
    tesis: 'Ucrania salió de 1945 devastada pero con casi todas sus fronteras actuales, trazadas entre 1939 y 1945; Crimea llegaría en 1954.',
    opciones: {archivo: 0.45},
    momento: 5,
    fuente: 'Natural Earth · Frontera polaco-soviética: trazado aprox.',
    fuenteV: 'Natural Earth',
    paleta: {comunista: 'RSS de Ucrania', comunista_esfera: 'Resto de la URSS', neutral: 'Vecinos', bloque: 'Fronteras y ciudades destruidas'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [31, 48.6], zoom: 4.9, rumbo: -8, cuenta: 'La RSS de Ucrania en 1945.', locucion: 'Ucrania, 1945. Una república soviética arrasada por la guerra.',
        v: {centro: [31, 48.6]}},
      {tipo: 'deriva', dur: 6, centro: [25.0, 49.6], zoom: 6.0, rumbo: 15, direccion: 150, cuenta: 'Antes de la guerra (1938) y lo que ganó al oeste entre 1939 y 1945.',
        locucion: 'Pero más grande que nunca: Galitzia y Volinia, polacas hasta 1939; Bucovina, rumana hasta 1940…'},
      {tipo: 'acercar', dur: 5, centro: [23.0, 48.5], zoom: 7.0, hasta_centro: [23.1, 48.45], zoom_final: 7.3, rumbo: -15,
        cuenta: 'Transcarpatia: de Checoslovaquia, junio de 1945.', locucion: '…y Transcarpatia, cedida por Checoslovaquia en junio de 1945.'},
      {tipo: 'establecer', dur: 6, centro: [23.6, 50.5], zoom: 6.3, rumbo: 20, cuenta: 'La frontera con Polonia (agosto de 1945) y Leópolis.',
        locucion: 'En agosto se fija la frontera con Polonia. Leópolis, polaca hasta 1939, queda del lado soviético.'},
      {tipo: 'acercar', dur: 6, centro: [34.3, 44.9], zoom: 6.6, hasta_centro: [34.2, 44.7], zoom_final: 6.9, rumbo: -12,
        cuenta: 'Crimea: Yalta, febrero de 1945; aún rusa (hasta 1954).', locucion: 'Crimea, donde se reúnen Stalin, Roosevelt y Churchill, todavía no es ucraniana.'},
      // Más abierto (antes zoom 5,0 en [32,5, 47,6]): Kiev y Járkov caían en la franja borrosa de arriba.
      {tipo: 'establecer', dur: 6, centro: [32.5, 47.8], zoom: 4.6, rumbo: 10, cuenta: 'Las ciudades liberadas y destruidas.',
        locucion: 'Kiev, Járkov, Odesa, Sebastopol: liberadas, pero en ruinas.'},
      {tipo: 'alejar', dur: 7, centro: [31, 49], zoom: 4.5, zoom_final: 4.2, rumbo: -10, cuenta: 'Octubre de 1945: miembro fundador de la ONU.',
        locucion: 'Y en octubre, la RSS de Ucrania es miembro fundador de las Naciones Unidas.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Ucrania, 1945', subtitulo: 'Las fronteras que dibujó la guerra', desde: 0.4, hasta: 4.3, v: {subtitulo: ''}},
      // 1945 → un vistazo a 1938 (antes de las anexiones) → 1945 otra vez: el oeste de Ucrania aparece al fundirse.
      {tipo: 'epoca', anio: 1945, desde: 0, hasta: 6.4, fundido: 1.0},
      {tipo: 'epoca', anio: 1938, desde: 6.4, hasta: 11.2, fundido: 1.0},
      {tipo: 'epoca', anio: 1945, desde: 11.2, fundido: 1.8},
      {tipo: 'fecha', texto: '', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      // 'URSS' incluye la RSS de Ucrania. Encima se pinta el que entra MÁS TARDE (geo.ts, pintarEncima: manda `desde`, no el
      // orden de la lista): con la URSS en 1,6 s y Ucrania en 0,8 s, Ucrania salía rosa toda la pieza, igual que el resto.
      {tipo: 'pais', pais: 'URSS', epoca: 1945, color: 'comunista_esfera', bando: 'Resto de la URSS', desde: 0.8},
      {tipo: 'pais', pais: 'RSS de Ucrania', epoca: 1945, color: 'comunista', bando: 'RSS de Ucrania', desde: 1.2},
      ...paises(['Polonia', 'Rumania', 'Hungría', 'Checoslovaquia'], 'neutral', 2.2, {epoca: 1945, bando: 'Vecinos'}, 0.1),
      {tipo: 'pais', pais: 'URSS', epoca: 1938, color: 'comunista_esfera', bando: 'Resto de la URSS', desde: 6.4, hasta: 11.2},
      ...paises(['Polonia', 'Rumania', 'Checoslovaquia'], '#C7B299', 6.4, {epoca: 1938, bando: 'Polonia, Rumanía y Checoslovaquia (1938)', hasta: 11.2}, 0),
      {tipo: 'texto', en: [24.8, 50.15], texto: 'Polonia hasta 1939', tamano: 18, desde: 7.6, hasta: 11.6, v: {tamano: 12, en: [25.4, 50.6]}},
      // ↑ 16:9: en 50,6° N caía en la franja borrosa; 9:16: en 24,6° E salía cortado por la izquierda.
      {tipo: 'texto', en: [25.9, 48.05], texto: 'Rumanía hasta 1940', tamano: 18, desde: 8.2, hasta: 11.6, v: {tamano: 12}},
      {tipo: 'texto', en: [23.25, 48.15], texto: 'De Checoslovaquia, 1945', tamano: 18, desde: 12.6, hasta: 17, v: {tamano: 12, texto: 'Checoslovaquia · 1945', en: [23.2, 47.75]}},
      {tipo: 'pin', en: [22.29, 48.62], texto: 'Úzhgorod', color: 'bloque', estilo: 'punto', desde: 13.0, hasta: 17},
      {tipo: 'pin', en: [24.03, 49.84], texto: 'Leópolis (polaca hasta 1939)', color: 'bloque', estilo: 'punto', desde: 18.6, hasta: 23, v: {texto: 'Leópolis'}},
      {tipo: 'texto', en: [21.9, 50.6], texto: 'Frontera de agosto de 1945', tamano: 18, desde: 18.2, hasta: 22.6, v: {tamano: 12, texto: 'Agosto de 1945', en: [22.8, 50.6]}},
      {tipo: 'pin', en: [34.16, 44.5], texto: 'Yalta · feb. 1945', color: 'bloque', estilo: 'pulso', desde: 23.4, hasta: 27.8},
      {tipo: 'texto', en: [34.1, 45.55], texto: 'Crimea: rusa hasta 1954', tamano: 18, desde: 24.2, hasta: 28.6, v: {tamano: 12}},
      ...[[30.52, 50.44], [36.25, 50.0], [30.71, 46.49], [33.52, 44.6]].map((en, i) => ({tipo: 'zona', en, estilo: 'objetivo', radioKm: 30,
        desde: +(29.6 + i * 0.4).toFixed(2), hasta: 35})),
      {tipo: 'texto', en: [30.52, 50.05], texto: 'Kiev', tamano: 16, desde: 29.8, hasta: 34.2, v: {tamano: 11, hasta: 32.4}},  // 9:16: hasta el corte (después, en el borde de la franja, no cabía)
      {tipo: 'texto', en: [36.25, 50.5], texto: 'Járkov', tamano: 16, desde: 30.2, hasta: 34.6, v: {tamano: 11}},
      {tipo: 'texto', en: [30.7, 46.1], texto: 'Odesa', tamano: 16, desde: 30.6, hasta: 35, v: {tamano: 11, hasta: 32.6}},  // 9:16: uno tras otro con Sebastopol (no cabían los dos sobre la leyenda)
      {tipo: 'texto', en: [33.6, 44.25], texto: 'Sebastopol', tamano: 16, desde: 31.0, hasta: 35, v: {tamano: 11, desde: 32.4}},
      {tipo: 'titulo', texto: '24 de octubre de 1945', subtitulo: 'Miembro fundador de la ONU', posicion: 'abajo', desde: 35.8, hasta: 41.2},
    ],
    vertical: ['Ucrania es horizontal: en 9:16 el plano 1 la corta por los dos lados; centrado en Kiev–Dnipró.',
      'Planos 2–4 (anexiones del oeste) encajan bien en vertical (Volinia arriba, Transcarpatia y Bucovina abajo).', 'Rótulos de anexión a 12 px.'],
    inciertos: ['Fronteras de 1938 de historical-basemaps y RSS de Ucrania de 1945 (Natural Earth sin Crimea): no recogen el canje de 1951 con Polonia ni la isla de las Serpientes (1948).',
      'Transcarpatia: tratado soviético-checoslovaco del 29-6-1945.', 'Frontera polaco-soviética: acuerdo del 16-8-1945; se ve como el borde entre Polonia y la RSS de Ucrania (fronteras de 1945 de historical-basemaps).',
      'Víctimas de la guerra en Ucrania: estimaciones muy dispares → la pieza no da cifra.'],
    datos: ['Bandera de la RSS de Ucrania (1937–1949) y de la URSS.'],
    verificacion: [{dato: 'Ucrania y Bielorrusia, miembros fundadores de la ONU (Carta en vigor 24-10-1945)', fuente: 'un.org · Member States'},
      {dato: 'Crimea pasa a la RSS de Ucrania: 19-2-1954', fuente: 'Decreto del Presídium del Sóviet Supremo'}, {dato: 'Yalta: 4–11 feb. 1945', fuente: 'history.state.gov'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 11
  {
    id: 'ucrania-2026', numero: 11, titulo: 'Ucrania, 2026', subtitulo: 'Una guerra por kilómetros',
    tesis: 'Más de cuatro años y medio después de la invasión a gran escala, la guerra se libra por kilómetros en el Donbás y por la energía en todo el país.',
    // Moscú no sale en la historia y en el plano de los drones (centro 50,4° N) quedaba cortado en el borde de arriba.
    opciones: {ocultarRotulos: ['Moscú']},
    // En 9:16 el rótulo automático «UCRANIA» caía enorme sobre el territorio ocupado y la fuente: va fijo y más arriba.
    opcionesV: {ocultarRotulos: ['Moscú', 'UKR']},
    momento: 11,
    fuente: 'Natural Earth · Drones: trayectorias esquemáticas',
    fuenteV: 'Natural Earth · Drones: esquema',
    paleta: {occidente_aliado: 'Ucrania', occidente_esfera: 'Vecinos de la OTAN', adversario: 'Rusia y territorio ocupado', neutro: 'Bielorrusia', bloque: 'Ataques e infraestructura'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [33, 48.6], zoom: 4.9, rumbo: -8, cuenta: 'Ucrania frente a Rusia.', locucion: 'Febrero de 2022: Rusia lanza la invasión a gran escala.'},
      {tipo: 'deriva', dur: 6, centro: [36.3, 47.7], zoom: 5.6, rumbo: 15, cuenta: 'Lo que controla Rusia, de julio de 2024 al 13 de octubre de 2026.',
        locucion: 'Hoy controla casi una quinta parte del país, Crimea incluida.'},
      {tipo: 'orbita', dur: 6, centro: [37.6, 48.6], zoom: 7.0, rumbo: -20, velocidad: 0.6, cuenta: 'El frente del Donbás.',
        locucion: 'En el Donbás, el frente avanza kilómetro a kilómetro.'},
      {tipo: 'establecer', dur: 6, centro: [36.0, 50.4], zoom: 6.0, rumbo: 10, cuenta: 'La guerra de drones.', locucion: 'Y por encima, drones: cada noche, en las dos direcciones.'},
      {tipo: 'acercar', dur: 6, centro: [34.2, 47.3], zoom: 6.6, hasta_centro: [34.4, 47.3], zoom_final: 6.9, rumbo: -15,
        cuenta: 'Energía: la central de Zaporiyia (ocupada) y la presa de Kajovka (destruida).', locucion: 'La energía es otro frente: la mayor central nuclear de Europa, ocupada; la presa de Kajovka, destruida.',
        v: {centro: [33.9, 47.2], hasta_centro: [34.0, 47.2]}},  // 9:16: la diana de Kajovka salía cortada por la izquierda
      {tipo: 'deriva', dur: 6, centro: [32.3, 45.0], zoom: 5.5, rumbo: 20, direccion: 200, cuenta: 'Mar Negro: el corredor del grano y la flota rusa replegada.',
        locucion: 'En el mar Negro, Ucrania reabrió su corredor de exportación y la flota rusa se replegó al este.', v: {centro: [35.2, 45.0]}},
      {tipo: 'alejar', dur: 6, centro: [27, 49.5], zoom: 4.6, zoom_final: 4.3, rumbo: -10, cuenta: 'El apoyo occidental entra por Polonia.',
        locucion: 'Y desde Polonia, la ayuda occidental que sostiene el frente.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Ucrania, 2026', subtitulo: 'Drones, energía y el mar Negro', desde: 0.4, hasta: 4.3, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: 'FEB 2022', desde: 4.2, hasta: 6.3, fundido: 0.3},
      // Sin texto: sigue a la fecha del frente que se ve (8 JUL 2024 → 13 OCT 2026).
      {tipo: 'fecha', texto: '', desde: 6.3, fundido: 0.3},
      {tipo: 'leyenda', desde: 1.2},
      // Febrero de 2022: Ucrania sin Crimea (ocupada desde 2014; Natural Earth la da a Rusia). Desde que entra el frente con
      // datos, Ucrania con sus fronteras reconocidas y el territorio ocupado encima.
      {tipo: 'pais', pais: 'UKR', color: 'occidente_aliado', bando: 'Ucrania', desde: 0.8, hasta: 6.4},
      // Solo 9:16: el nombre del país, fijo en el norte de Ucrania (el automático va oculto en vertical: opcionesV).
      {tipo: 'texto', en: [31.2, 50.6], texto: 'UCRANIA', tamano: 14, desde: 0.8, hasta: 5.2, solo: 'v'},
      {tipo: 'pais', pais: 'UKR', dejure: true, nombre: 'Ucrania (con Crimea)', color: 'occidente_aliado', bando: 'Ucrania', desde: 6.4, fundido: 0.3},
      {tipo: 'pais', pais: 'RUS', color: 'adversario', bando: 'Rusia', desde: 1.6},
      {tipo: 'pais', pais: 'BLR', color: 'neutro', bando: 'Bielorrusia', desde: 2.2},
      {tipo: 'frente', datos: 'ocupado-serie', avance: 4.6, color: '#A63A2B', bando: 'Ocupado por Rusia', linea: true, dentado: true, pais: 'UKR',
        rotuloFecha: true, desde: 6.4},
      {tipo: 'cifra', valor: 19.2, decimales: 1, prefijo: '≈ ', sufijo: ' %', etiqueta: 'del país ocupado, Crimea incluida (aprox.)', posicion: 'derecha', desde: 9.4, hasta: 13.6,
        crece: 1.0, v: {posicion: 'centro', etiqueta: 'ocupado, con Crimea (aprox.)'}},
      {tipo: 'texto', en: [35.5, 45.85], texto: 'Crimea · ocupada desde 2014', tamano: 18, desde: 8.6, hasta: 12, v: {tamano: 12, texto: 'Crimea · 2014', en: [36.1, 45.45]}},  // 16:9: más al noreste; en [34,65, 45,45] lo tapaba la leyenda
      {tipo: 'texto', en: [38.6, 48.1], texto: 'Donetsk y Lugansk', tamano: 16, desde: 12.6, hasta: 17, v: {tamano: 11, texto: 'Donbás', en: [38.31, 48.36], hasta: 15.2}}  /* 9:16: bajo las hileras de fichas (encima no cabía); deja sitio a Kramatorsk */,
      {tipo: 'hilera', puntos: paralela(FRENTE_DONBAS, 7), n: 10, color: 'adversario', icono: 'soldado', bandera: 'RUS', desde: 12.4, hasta: 18},
      {tipo: 'hilera', puntos: paralela(FRENTE_DONBAS, -7), n: 10, color: 'occidente_aliado', icono: 'soldado', bandera: 'UKR', desde: 12.8, hasta: 18},
      {tipo: 'pin', en: [37.56, 48.72], texto: 'Kramatorsk', color: 'occidente_aliado', estilo: 'punto', desde: 13.6, hasta: 18, solo: 'h'},
      // 9:16: el rótulo bajo el punto quedaba detrás de la hilera ucraniana; va al noroeste, lejos del frente.
      {tipo: 'pin', nombre: 'Kramatorsk', en: [37.56, 48.72], texto: '', etiqueta: 'ninguna', color: 'occidente_aliado', estilo: 'punto', desde: 13.6, hasta: 18, solo: 'v'},
      {tipo: 'texto', en: [37.05, 49.12], texto: 'Kramatorsk', tamano: 12, desde: 15.0, hasta: 18, solo: 'v'},  // tras «Donbás»: no cabían los dos con las hileras
      ...[[[36.6, 51.3], [36.25, 50.05]], [[37.4, 51.0], [36.5, 50.1]], [[35.6, 51.6], [34.85, 50.95]]].map((puntos, i) => ({tipo: 'ruta', puntos, color: 'adversario',
        discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'shahed', desde: +(18.4 + i * 0.35).toFixed(2), hasta: 24})),
      ...[[[35.2, 50.3], [36.6, 50.62]], [[34.9, 50.7], [36.19, 51.70]]].map((puntos, i) => ({tipo: 'ruta', puntos, color: 'occidente_aliado',
        discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'dron-ala', desde: +(19.6 + i * 0.35).toFixed(2), hasta: 24})),
      // El plano de los drones no tenía nada que leer.
      {tipo: 'texto', en: [35.1, 49.85], texto: 'Guerra de drones', tamano: 18, desde: 19.0, hasta: 23.4, v: {tamano: 12, en: [35.8, 49.75]}},
      {tipo: 'ficha', en: [34.59, 47.51], icono: 'nuclear', color: 'adversario', bandera: 'RUS', desde: 24.6, hasta: 30},
      {tipo: 'texto', en: [34.0, 47.85], texto: 'Zaporiyia · ocupada', tamano: 18, desde: 25.0, hasta: 29.4, v: {tamano: 12, texto: 'Zaporiyia · ocupada', en: [33.7, 48.15]}},  // más al norte: pisaba la ficha
      {tipo: 'zona', en: [33.37, 46.78], estilo: 'objetivo', radioKm: 18, desde: 25.8, hasta: 30},
      {tipo: 'texto', en: [33.1, 46.45], texto: 'Presa de Kajovka · 2023', tamano: 18, desde: 26.2, hasta: 30, v: {tamano: 12, texto: 'Kajovka · 2023', en: [33.37, 46.55]}}  /* 9:16: bajo la diana de la presa (juez 19-10: en [34,25, 47,17] quedaba a ~90 km de ella); el motor de rótulos lo aparta si pisa algo */,
      {tipo: 'trafico', puntos: [[30.85, 46.35], [30.75, 45.9], [30.2, 45.2], [29.7, 44.3], [29.0, 43.3], [28.9, 42.3], [29.1, 41.3]], vuelta: 26, anchoKm: 18,
        modelo: 'mixto', tamano: 0.6, desde: 30.4, hasta: 36, mar: true},
      {tipo: 'texto', en: [31.6, 44.0], texto: 'Mar Negro', tamano: 18, cursiva: true, desde: 31.0, hasta: 35.4, v: {tamano: 12, en: [33.6, 43.2]}},  // 9:16: en mar abierto, lejos de Novorosíisk
      {tipo: 'unidad', icono: 'destructor', en: [37.6, 44.4], rumbo: 60, color: 'adversario', bandera: 'RUS', tamano: 0.7, desde: 31.6, hasta: 36},
      {tipo: 'texto', en: [37.9, 44.95], texto: 'Novorosíisk', tamano: 16, desde: 31.8, hasta: 36, solo: 'h'},  // 9:16 (juez 19-10): el puerto queda fuera del cuadro vertical (la cámara sigue a los barcos al sur) y el rótulo se fundía en el borde
      ...paises(['POL', 'SVK', 'HUN', 'ROU'], 'occidente_esfera', 36.4, {opacidad: 0.55, bando: 'Vecinos de la OTAN'}, 0.15),
      {tipo: 'ficha', en: [22.02, 50.11], icono: 'avion', color: 'occidente_aliado', bandera: 'POL', desde: 37.2},
      {tipo: 'texto', en: [21.6, 50.55], texto: 'Rzeszów · nodo logístico', tamano: 16, desde: 37.4, hasta: 41.8, v: {tamano: 11, texto: 'Rzeszów'}},
    ],
    vertical: ['Ucrania es horizontal: plano 1 centrado en Dnipró (el frente), Leópolis fuera de cuadro.',
      'El Donbás (plano 3) encaja en vertical con el rótulo corto «Donbás»; las dos hileras siguen el frente real por el tercio central.', 'Mar Negro: la deriva hacia el sur (200°) sigue a los barcos hasta el Bósforo.'],
    inciertos: ['Territorio ocupado y línea de frente: DeepStateMap (17-10-2026), uso decidido por el usuario el 17-10-2026 (términos: deepstatemap.live/license-en.html); no es un dato oficial.',
      '«≈ 19 %» sale de dividir el área ocupada que cae dentro de Ucrania el 17-10-2026 (unos 114 900 km²) entre la de Ucrania con Crimea de Natural Earth (unos 597 200 km²), medidas sobre los polígonos simplificados: aproximado (otras fuentes dan 18–20 %).',
      'Estado de la guerra: la línea de frente del 17-10-2026 indica combates activos; revisar la locución en presente antes de publicar.',
      'Plano 1 (febrero de 2022): Crimea sale con Rusia (ocupada desde 2014); la parte del Donbás ocupada desde 2014 no se distingue.',
      'Rutas de drones y posición del buque ruso: esquemáticas.'],
    datos: ['Base de lugares con Pokrovsk, Bajmut, Avdiivka, Chasiv Yar (el buscador devuelve Pokrovsk de Yakutia).'],
    verificacion: [{dato: 'Territorio ocupado: 8-7-2024, 2-1-2025, 1-1-2026 y 17-10-2026', fuente: 'DeepStateMap vía cyterat/deepstate-map-data (GPL-3.0)'},
      {dato: 'Kramatorsk, bajo control ucraniano el 17-10-2026', fuente: 'DeepStateMap'},
      {dato: 'Destrucción de la presa de Kajovka: 6-6-2023', fuente: 'ONU / OIEA'}, {dato: 'Central de Zaporiyia ocupada desde marzo de 2022', fuente: 'OIEA'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 12
  {
    id: 'guerra-fria-1991', numero: 12, titulo: 'La Guerra Fría, 1991', subtitulo: 'El año en que terminó',
    tesis: 'Entre la caída del Muro (1989) y la disolución de la URSS (1991), el orden de la Guerra Fría se deshizo en poco más de dos años y sin una guerra entre bloques.',
    // El nombre automático «RDA» seguía sobre la Alemania ya unida (las fronteras de 1960 son las más cercanas con datos):
    // va oculto y un texto lo pone solo en el primer plano, cuando la RDA aún existía.
    opciones: {archivo: 0.3, ocultarRotulos: ['RDA']}, inclinacionV: 50, deltaZoomV: 0,
    momento: 14,
    fuente: 'Natural Earth · Fronteras: historical-basemaps (1960 y 1994) · OTAN: nato.int',
    fuenteV: 'Natural Earth · historical-basemaps',
    paleta: {comunista: 'URSS', comunista_aliado: 'Pacto de Varsovia', comunista_esfera: 'Antiguo Pacto de Varsovia', occidente_aliado: 'OTAN', bloque: 'Crisis'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [18, 51], zoom: 4.0, rumbo: -10, cuenta: 'Europa partida en dos bloques en 1989.',
        locucion: 'Mil novecientos ochenta y nueve. Europa sigue partida en dos bloques, como desde 1945.', v: {centro: [19, 51]}},
      {tipo: 'acercar', dur: 5, centro: [12.2, 52.2], zoom: 5.6, hasta_centro: [12.6, 52.3], zoom_final: 5.9, rumbo: 15,
        cuenta: '9 de noviembre de 1989: cae el Muro de Berlín.', locucion: 'El 9 de noviembre cae el Muro de Berlín.'},
      {tipo: 'establecer', dur: 6, centro: [10.5, 51.2], zoom: 5.3, rumbo: -15, cuenta: '3 de octubre de 1990: Alemania se reunifica, dentro de la OTAN.',
        locucion: 'Once meses después, Alemania se reunifica. Y lo hace dentro de la OTAN.'},
      {tipo: 'deriva', dur: 6, centro: [21, 49], zoom: 4.6, rumbo: 10, cuenta: '1 de julio de 1991: se disuelve el Pacto de Varsovia.',
        locucion: 'En julio de 1991 se disuelve el Pacto de Varsovia: el bloque del Este deja de existir como alianza.'},
      {tipo: 'acercar', dur: 5, centro: [33.0, 53.5], zoom: 3.7, hasta_centro: [34.5, 54.0], zoom_final: 4.0, rumbo: -10,
        cuenta: 'Agosto de 1991: el golpe fallido en Moscú.', locucion: 'En agosto, un golpe de Estado en Moscú fracasa en tres días.',
        v: {centro: [35.5, 54.0], hasta_centro: [36.5, 54.3]}},  // en 9:16 Moscú quedaba en el borde y su rótulo, cortado
      {tipo: 'alejar', dur: 7, centro: [50, 52], zoom: 3.0, zoom_final: 2.7, rumbo: -5, inclinacion: 45,
        cuenta: '26 de diciembre de 1991: la URSS se disuelve; termina la Guerra Fría.', locucion: 'Y el 26 de diciembre, la Unión Soviética deja de existir. La Guerra Fría ha terminado.',
        v: {zoom: 2.3, zoom_final: 2.1}},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'La Guerra Fría, 1991', subtitulo: 'El año en que terminó', desde: 0.4, hasta: 4.6, v: {subtitulo: ''}},
      // Fronteras de 1960 (RFA y RDA, URSS entera) hasta la disolución; después, las de 1994 (las más cercanas con datos).
      {tipo: 'epoca', anio: 1960, desde: 0, hasta: 28, fundido: 1.0},
      {tipo: 'epoca', anio: 1994, desde: 28, fundido: 1.5},
      ...fechas([[4.0, 6, '1989'], [6, 11, '9 NOV 1989'], [11, 17, '3 OCT 1990'], [17, 23, '1 JUL 1991'], [23, 28, 'AGO 1991'], [28, 35, '26 DIC 1991']]),
      {tipo: 'leyenda', desde: 1.0},
      {tipo: 'pais', pais: 'URSS', epoca: 1960, color: 'comunista', bando: 'URSS y Pacto de Varsovia', desde: 1.6, hasta: 28},
      ...paises([...OTAN_1955, 'España'], 'occidente_aliado', 2.2, {epoca: 1960, bando: 'OTAN', hasta: 28}, 0.05),
      // Pacto de Varsovia en 1989 (sin Albania, que lo dejó en 1968). La RDA, aparte: entra en la OTAN al reunificarse.
      ...paises(['Polonia', 'Checoslovaquia', 'Hungría', 'Rumania', 'Bulgaria'], 'comunista_aliado', 3.0, {epoca: 1960, bando: 'URSS y Pacto de Varsovia', hasta: 17.2}, 0.08),
      {tipo: 'pais', pais: 'RDA', epoca: 1960, color: 'comunista_aliado', bando: 'URSS y Pacto de Varsovia', desde: 3.4, hasta: 11.4},
      {tipo: 'texto', en: [12.39, 52.31], texto: 'RDA', tamano: 16, desde: 0, hasta: 4.4, solo: 'h'},  // en 9:16 la RDA queda al borde del primer plano
      {tipo: 'zona', en: [13.4, 52.5], estilo: 'area', radioKm: 14, color: 'occidente_aliado', desde: 6.6, hasta: 11},
      {tipo: 'texto', en: [13.4, 52.05], texto: 'Cae el Muro', tamano: 20, desde: 7.0, hasta: 11, v: {tamano: 13, texto: 'Cae el Muro', en: [12.5, 52.0]}},
      {tipo: 'pais', pais: 'RDA', epoca: 1960, color: 'occidente_aliado', bando: 'OTAN', desde: 11.4, hasta: 28},
      {tipo: 'texto', en: [10.6, 50.1], texto: 'Alemania reunificada', tamano: 18, desde: 12.0, hasta: 16.4, v: {tamano: 12}},
      ...paises(['Polonia', 'Checoslovaquia', 'Hungría', 'Rumania', 'Bulgaria'], 'comunista_esfera', 17.2, {epoca: 1960, bando: 'Antiguo Pacto de Varsovia', hasta: 28}, 0.1),
      {tipo: 'texto', en: [21.5, 46.4], texto: 'Fin del Pacto de Varsovia', tamano: 18, desde: 18.0, hasta: 22.4, v: {tamano: 12, texto: 'Fin del Pacto', en: [22.5, 51.3]}},
      {tipo: 'pin', en: [37.62, 55.75], texto: 'Moscú · golpe fallido', color: 'bloque', estilo: 'pulso', desde: 23.4, hasta: 27.8, v: {texto: 'Moscú'}},
      // 9:16: en dos líneas, el rótulo del pin rodeaba el punto; «Golpe fallido» va aparte, al suroeste.
      {tipo: 'texto', en: [35.0, 53.4], texto: 'Golpe fallido', tamano: 13, desde: 23.8, hasta: 28, solo: 'v'},
      // Tras la disolución, Rusia ya no es comunista: el rojo desaparece del mapa (gris pardo, como un país sin bloque).
      {tipo: 'pais', pais: 'Rusia', epoca: 1994, color: 'neutro', bando: 'Rusia (ya no comunista)', desde: 28},
      ...paises(EX_URSS, 'comunista_esfera', 28, {epoca: 1994, bando: 'Las otras 14 repúblicas'}, 0),
      {tipo: 'titulo', texto: 'Fin de la Guerra Fría', subtitulo: 'La URSS se disuelve', posicion: 'abajo', desde: 30.4, hasta: 35.8,
        v: {subtitulo: 'La URSS se disuelve'}},
    ],
    vertical: ['Europa (planos 1 y 4) en columna: los dos bloques uno sobre otro en el tercio central.', 'Rótulos acortados («Cae el Muro», «Fin del Pacto de Varsovia»).'],
    inciertos: ['Fronteras de 1960 y 1994 de historical-basemaps (escala mundial): bordes aproximados. No hay datos de 1989–1991: Checoslovaquia y Yugoslavia salen con las de 1960 hasta el último plano.',
      'Tras la reunificación, la RDA se pinta como OTAN sobre las fronteras de 1960: la raya RFA/RDA sigue visible.',
      'Albania dejó el Pacto de Varsovia en 1968 (no sale en el bloque de 1989).'],
    datos: ['Fronteras de 1990–1991 (Alemania unida, URSS aún entera).'],
    verificacion: [{dato: 'Caída del Muro: 9-11-1989', fuente: 'Stiftung Berliner Mauer'}, {dato: 'Reunificación: 3-10-1990', fuente: 'Bundesregierung'},
      {dato: 'Disolución del Pacto de Varsovia: 1-7-1991 (Praga)', fuente: 'Office of the Historian (history.state.gov)'},
      {dato: 'Golpe de agosto: 19–21-8-1991', fuente: 'Office of the Historian'}, {dato: 'Disolución de la URSS: 26-12-1991', fuente: 'Declaración 142-N del Sóviet de las Repúblicas'},
      {dato: 'España entra en la OTAN en 1982', fuente: 'nato.int'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 13
  {
    id: 'urss-1991', numero: 13, titulo: 'La Unión Soviética, 1991', subtitulo: 'Quince repúblicas, un último año',
    tesis: 'En 1991 las quince repúblicas de la URSS se separaron una a una: en diciembre, tres acuerdos firmados en dos semanas pusieron fin al Estado soviético.',
    opciones: {archivo: 0.3}, inclinacionV: 50, deltaZoomV: 0,
    momento: 20,
    fuente: 'Natural Earth · Fronteras: historical-basemaps (1994) · Referéndum de Ucrania: Comisión Electoral Central (1991)',
    fuenteV: 'Natural Earth · historical-basemaps',
    paleta: {comunista: 'Unión Soviética', comunista_esfera: 'Repúblicas ya independientes', bloque: 'Momentos clave'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [75, 55], zoom: 2.4, rumbo: 0, inclinacion: 40, cuenta: 'La URSS en enero de 1991: quince repúblicas.',
        locucion: 'Enero de 1991. La Unión Soviética son quince repúblicas gobernadas desde Moscú.', v: {centro: [62, 52], zoom: 1.8}},
      {tipo: 'acercar', dur: 6, centro: [33.0, 53.5], zoom: 3.7, hasta_centro: [34.5, 54.0], zoom_final: 4.0, rumbo: -10,
        cuenta: 'Agosto de 1991: el golpe fallido en Moscú.', locucion: 'En agosto, un golpe contra Gorbachov fracasa en tres días. El centro se hunde.',
        v: {centro: [35.5, 54.0], hasta_centro: [36.5, 54.3]}},  // en 9:16 Moscú quedaba en el borde y su rótulo, cortado
      {tipo: 'establecer', dur: 5, centro: [24.5, 57], zoom: 5.6, rumbo: 10, cuenta: 'Septiembre de 1991: Moscú reconoce la independencia de los países bálticos.',
        locucion: 'En septiembre, Moscú reconoce la independencia de Estonia, Letonia y Lituania.'},
      {tipo: 'deriva', dur: 6, centro: [31.5, 48.8], zoom: 5.0, rumbo: -10, cuenta: '1 de diciembre de 1991: Ucrania vota la independencia.',
        locucion: 'El 1 de diciembre, Ucrania vota por la independencia.'},
      {tipo: 'acercar', dur: 5, centro: [27.5, 53.3], zoom: 5.7, hasta_centro: [27.0, 53.1], zoom_final: 6.0, rumbo: 10,
        cuenta: '8 de diciembre: Rusia, Ucrania y Bielorrusia firman en Belavezha el fin de la URSS.', locucion: 'Una semana después, en Belavezha, Rusia, Ucrania y Bielorrusia declaran que la URSS ha dejado de existir.',
        v: {centro: [24.9, 53.0], hasta_centro: [24.7, 52.9]}},
      {tipo: 'establecer', dur: 6, centro: [66, 44], zoom: 4.2, rumbo: 0, cuenta: '21 de diciembre: en Alma-Ata, once repúblicas fundan la CEI.',
        locucion: 'El 21 de diciembre, en Alma-Ata, once repúblicas fundan la Comunidad de Estados Independientes.', v: {centro: [74, 44.5]}},
      {tipo: 'alejar', dur: 7, centro: [65, 54], zoom: 2.8, zoom_final: 2.5, rumbo: 0, inclinacion: 40,
        cuenta: '26 de diciembre de 1991: la URSS deja de existir; quedan quince Estados.', locucion: 'El 26 de diciembre, la Unión Soviética deja de existir. En su lugar, quince Estados.',
        v: {centro: [62, 52], zoom: 2.0, zoom_final: 1.8}},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'La Unión Soviética, 1991', subtitulo: 'Quince repúblicas, un último año', desde: 0.4, hasta: 4.6, v: {subtitulo: ''}},
      // Fronteras de 1994: son las de las quince repúblicas soviéticas, que pasaron a ser fronteras de Estado.
      {tipo: 'epoca', anio: 1994, desde: 0, fundido: 1.0},
      ...fechas([[4.0, 6, 'ENE 1991'], [6, 12, 'AGO 1991'], [12, 17, 'SEP 1991'], [17, 23, '1 DIC 1991'], [23, 28, '8 DIC 1991'], [28, 34, '21 DIC 1991'], [34, 41, '26 DIC 1991']]),
      {tipo: 'leyenda', desde: 1.0},
      {tipo: 'pais', pais: 'Rusia', epoca: 1994, color: 'comunista', bando: 'Unión Soviética', desde: 0.8, hasta: 34.2},
      ...paises(['Estonia', 'Letonia', 'Lituania'], 'comunista', 1.0, {epoca: 1994, bando: 'Unión Soviética', hasta: 12.4}, 0.04),
      ...paises(['Ucrania'], 'comunista', 1.1, {epoca: 1994, bando: 'Unión Soviética', hasta: 17.4}),
      ...paises(['Bielorrusia'], 'comunista', 1.15, {epoca: 1994, bando: 'Unión Soviética', hasta: 23.4}),
      ...paises(['Moldavia', 'Georgia', 'Armenia', 'Azerbaiyán', 'Kazajistán', 'Uzbekistán', 'Turkmenistán', 'Kirguistán', 'Tayikistán'], 'comunista', 1.2,
        {epoca: 1994, bando: 'Unión Soviética', hasta: 28.4}, 0.04),
      {tipo: 'pin', en: [37.62, 55.75], texto: 'Moscú · golpe fallido', color: 'bloque', estilo: 'pulso', desde: 6.6, hasta: 11, v: {texto: 'Moscú'}},  // «Golpe fallido» ya lo dice el texto de abajo
      {tipo: 'texto', en: [30.5, 51.6], texto: 'Golpe contra Gorbachov', tamano: 20, desde: 7.4, hasta: 11.8, v: {tamano: 13, texto: 'Golpe fallido', en: [35.8, 53.0]}},
      ...paises(['Estonia', 'Letonia', 'Lituania'], 'comunista_esfera', 12.4, {epoca: 1994, bando: 'Repúblicas ya independientes'}, 0.15),
      {tipo: 'texto', en: [21.2, 57.6], texto: 'Independencia reconocida', tamano: 18, desde: 13.2, hasta: 17, v: {tamano: 12, texto: 'Independientes', en: [25.2, 57.75]}},  // en 23,8° E salía cortado por la izquierda
      ...paises(['Ucrania'], 'comunista_esfera', 17.4, {epoca: 1994, bando: 'Repúblicas ya independientes'}),
      {tipo: 'texto', en: [31.2, 49.6], texto: 'Referéndum · 1 dic. 1991', tamano: 18, desde: 18.4, hasta: 22.6, v: {tamano: 12}},
      ...paises(['Bielorrusia'], 'comunista_esfera', 23.4, {epoca: 1994, bando: 'Repúblicas ya independientes'}),
      {tipo: 'pin', en: [23.85, 52.6], texto: 'Belavezha · 8 dic. 1991', color: 'bloque', estilo: 'pulso', desde: 23.8, hasta: 28, v: {texto: 'Belavezha'}},
      {tipo: 'texto', en: [28.6, 52.4], texto: '«La URSS deja de existir»', tamano: 20, cursiva: true, desde: 24.4, hasta: 28,
        v: {tamano: 12, texto: 'Fin de la URSS', en: [25.9, 54.2]}},
      ...paises(['Moldavia', 'Georgia', 'Armenia', 'Azerbaiyán', 'Kazajistán', 'Uzbekistán', 'Turkmenistán', 'Kirguistán', 'Tayikistán'], 'comunista_esfera', 28.4,
        {epoca: 1994, bando: 'Repúblicas ya independientes'}, 0.06),
      {tipo: 'pin', en: [76.95, 43.25], texto: 'Alma-Ata · 21 dic. 1991', color: 'bloque', estilo: 'pulso', desde: 28.8, hasta: 33.2, v: {texto: 'Alma-Ata'}},
      {tipo: 'texto', en: [65.5, 45.0], texto: 'Nace la CEI', tamano: 22, desde: 29.4, hasta: 33.8, v: {tamano: 12, en: [72.5, 47.5]}},
      {tipo: 'pais', pais: 'Rusia', epoca: 1994, color: 'neutro', bando: 'Rusia, heredera (ya no comunista)', desde: 34.2},
      {tipo: 'titulo', texto: '26 de diciembre de 1991', subtitulo: 'La URSS se disuelve en quince Estados', posicion: 'abajo', desde: 36.4, hasta: 41.8,
        v: {subtitulo: 'Quince Estados'}},
    ],
    vertical: ['Plano 1: la URSS es muy ancha; en 9:16 se centra en Kazajistán y Rusia asoma por arriba.', 'Rótulos acortados («Belavezha», «Nace la CEI»).'],
    inciertos: ['Fronteras de 1994 de historical-basemaps como fronteras de las repúblicas soviéticas de 1991: coinciden a escala mundial; bordes aproximados.',
      'Las repúblicas se pintan «independientes» en el plano en que se cuenta su paso, no en la fecha exacta de su declaración (casi todas la declararon entre agosto y diciembre de 1991).',
      'Coordenadas de Belavezha (Viskuli) aproximadas.'],
    datos: ['Fechas de declaración de independencia de cada república para un plano por república.'],
    verificacion: [{dato: 'Golpe de agosto: 19–21-8-1991', fuente: 'Office of the Historian (history.state.gov)'},
      {dato: 'Reconocimiento soviético de la independencia báltica: 6-9-1991', fuente: 'Office of the Historian'},
      {dato: 'Referéndum de independencia de Ucrania: 1-12-1991', fuente: 'Comisión Electoral Central de Ucrania'},
      {dato: 'Acuerdos de Belavezha: 8-12-1991', fuente: 'Texto del acuerdo (Rusia, Ucrania, Bielorrusia)'},
      {dato: 'Protocolo de Alma-Ata: 21-12-1991, once repúblicas', fuente: 'Texto del protocolo'},
      {dato: 'Disolución de la URSS: 26-12-1991', fuente: 'Declaración 142-N del Sóviet de las Repúblicas'}],
  },
  // ───────────────────────────────────────────────────────────────────────────── 14
  {
    id: 'bloqueo-taiwan', numero: 14, titulo: 'Bloqueo de Taiwán', subtitulo: 'Cómo se cerraría la isla, pieza a pieza',
    tesis: 'Un bloqueo de Taiwán no empezaría con una invasión, sino con un cerco de misiles, buques y aviones al que la isla respondería con su defensa antiaérea, sus cazas y sus submarinos.',
    momento: 14.5,
    // El nombre automático TAIWÁN cae sobre Chiayi y las baterías: va fijo y pequeño, y solo donde no tapa piezas.
    opciones: {ocultarRotulos: ['TWN']},
    fuente: 'Natural Earth · Piezas y posiciones: esquema (no son despliegues reales)',
    fuenteV: 'Natural Earth · Posiciones: esquema',
    paleta: {comunista: 'China (EPL)', occidente_aliado: 'Taiwán', bloque: 'Estrecho'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [120.7, 24.2], zoom: 5.6, rumbo: -10, cuenta: 'Taiwán frente a la costa de Fujian.',
        locucion: 'Un bloqueo no necesita un solo desembarco: basta con cerrar el mar y el aire alrededor de la isla.', v: {centro: [120.4, 24.4]}},
      {tipo: 'acercar', dur: 5.5, centro: [119.2, 25.2], zoom: 7.2, hasta_centro: [119.0, 25.2], zoom_final: 7.5, rumbo: 25,
        cuenta: 'Primera pieza: los misiles de la costa de Fujian.', locucion: 'Primero, los misiles: lanzadores DF-17, con planeador hipersónico, en la costa de enfrente.',
        v: {centro: [119.0, 25.3], hasta_centro: [118.9, 25.3], zoom: 6.6, zoom_final: 6.9}},
      {tipo: 'orbita', dur: 5.5, centro: [122.7, 24.6], zoom: 6.0, rumbo: -20, velocidad: 0.5, cuenta: 'Segunda pieza: el cerco naval.',
        locucion: 'Después, el mar: destructores Type 055 y el portaaviones Fujian cierran los accesos orientales.', v: {centro: [122.0, 24.4], zoom: 5.3}},
      {tipo: 'establecer', dur: 5.5, centro: [120.0, 24.1], zoom: 7.0, rumbo: 15, cuenta: 'Tercera pieza: el aire; el J-20 frente al F-16V.',
        locucion: 'Y el aire: cazas furtivos J-20 sobre el estrecho, y los F-16V taiwaneses despegando a su encuentro.', v: {centro: [120.0, 24.0], zoom: 6.3, rumbo: 35}},
      {tipo: 'acercar', dur: 6, centro: [121.0, 24.55], zoom: 7.5, hasta_centro: [120.35, 23.0], zoom_final: 7.5, rumbo: -15, cuenta: 'La respuesta: Sky Bow III y el submarino Hai Kun.',
        locucion: 'Taiwán responde con defensa antiaérea Sky Bow III y con su primer submarino de fabricación propia, el Hai Kun.', v: {centro: [120.8, 24.15], hasta_centro: [120.35, 23.0], zoom: 6.7, zoom_final: 6.7, rumbo: 0}},
      {tipo: 'deriva', dur: 5.5, centro: [121.2, 22.6], zoom: 5.3, rumbo: 20, direccion: 20, cuenta: 'Lo que está en juego: las rutas del Pacífico occidental.',
        locucion: 'Lo que se juega no es solo la isla: es una de las rutas marítimas más transitadas del mundo.'},
      {tipo: 'alejar', dur: 6, centro: [121.0, 24.4], zoom: 4.8, zoom_final: 4.4, rumbo: -5, cuenta: 'Cierre.',
        locucion: 'Cada pieza de este cerco se puede ver desde lejos. Por eso el estrecho es el punto más vigilado del Pacífico.'},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'Bloqueo de Taiwán', subtitulo: 'Cómo se cerraría la isla, pieza a pieza', desde: 0.4, hasta: 5.3, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: 'ESQUEMA · 2026', desde: 4.2, fundido: 0.4},
      {tipo: 'cifra', valor: 133, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de agua, Pingtan–Hsinchu (medido)', posicion: 'derecha', desde: 2.4, hasta: 7.3,
        v: {posicion: 'centro', etiqueta: 'de agua, medidos sobre el mapa', desde: 6.1, hasta: 10.9}},
      {tipo: 'leyenda', desde: 1.2, entradas: [{color: 'comunista', texto: 'China: piezas del cerco (esquema)'}, {color: 'occidente_aliado', texto: 'Taiwán y su defensa'}]},
      {tipo: 'pais', pais: 'TWN', color: 'occidente_aliado', bando: 'Taiwán y su defensa', desde: 0.8},
      {tipo: 'texto', en: [121.0, 23.7], texto: 'TAIWÁN', tamano: 20, desde: 1.2, hasta: 5.6, v: {tamano: 13}},
      {tipo: 'texto', en: [121.0, 23.7], texto: 'TAIWÁN', tamano: 20, desde: 29.0, hasta: 30.6, v: {tamano: 13}},
      {tipo: 'pais', pais: 'CHN', color: 'comunista', bando: 'China: piezas del cerco (esquema)', desde: 1.7},
      // Plano 2 · misiles de la costa de Fujian (posición esquemática: el EPL no publica sus despliegues).
      modelo('df-17-tel', 'CHN', [118.55, 25.15], 95, 'comunista', 6.4, 11.5, {tamano: 2.2}),
      modelo('df-17-tel', 'CHN', [119.05, 25.55], 95, 'comunista', 6.8, 11.5, {tamano: 2.2}),
      {tipo: 'texto', en: [118.5, 26.3], texto: 'Costa de Fujian', tamano: 18, desde: 7.0, hasta: 11.4, solo: 'h'},
      {tipo: 'texto', en: [119.2, 25.0], texto: 'DF-17', tamano: 18, desde: 7.6, hasta: 11.5, v: {tamano: 11, en: [119.0, 25.0]}},
      // Plano 3 · cerco naval (esquema, como las zonas de maniobras de la galería).
      ...[[122.6, 24.6], [121.6, 26.0], [120.9, 21.6]].map((en, i) => ({tipo: 'zona', en, estilo: 'area', radioKm: 50, color: 'comunista',
        desde: +(12.0 + i * 0.25).toFixed(2), hasta: 17})),
      modelo('type-055', 'CHN', [122.9, 24.0], 200, 'comunista', 12.0, 17, {tamano: 1.7}),
      modelo('type-055', 'CHN', [121.9, 26.3], 250, 'comunista', 12.3, 17, {tamano: 1.7}),
      modelo('fujian', 'CHN', [123.4, 22.5], 330, 'comunista', 12.6, 17, {tamano: 1.5}),
      {tipo: 'texto', en: [124.3, 23.6], texto: 'Cerco naval', tamano: 18, desde: 13.0, hasta: 17, v: {tamano: 11, texto: 'Cerco', en: [121.6, 25.0]}},
      // Plano 4 · aire: J-20 contra F-16V.
      modelo('f-16', 'TWN', [120.39, 23.46], 290, 'occidente_aliado', 17.8, 22.5, {tamano: 2.4}),
      {tipo: 'ruta', puntos: [[118.4, 24.9], [119.6, 24.2]], color: 'comunista', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'j-20', paisMovil: 'CHN',
        tamanoMovil: 2.2, v: {tamanoMovil: 1.21}, desde: 17.8, hasta: 22.5},
      {tipo: 'ruta', puntos: [[118.7, 25.4], [119.9, 24.5]], color: 'comunista', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'j-20', paisMovil: 'CHN',
        tamanoMovil: 2.2, v: {tamanoMovil: 1.21}, desde: 18.3, hasta: 22.5},
      {tipo: 'ruta', puntos: [[120.45, 23.5], [119.3, 24.3]], color: 'occidente_aliado', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'f-16', paisMovil: 'TWN',
        tamanoMovil: 2.2, v: {tamanoMovil: 1.21}, desde: 19.5, hasta: 22.5},
      {tipo: 'ruta', puntos: [[120.39, 23.46], [119.5, 23.95]], color: 'occidente_aliado', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'f-16', paisMovil: 'TWN',
        tamanoMovil: 2.2, v: {tamanoMovil: 1.21}, desde: 19.0, hasta: 22.5},
      {tipo: 'texto', en: [120.6, 22.95], texto: 'Chiayi · F-16V', tamano: 18, desde: 18.4, hasta: 22.5, solo: 'h'},
      // Plano 5 · la respuesta de Taiwán.
      modelo('sky-bow-3', 'TWN', [120.9, 24.7], 270, 'occidente_aliado', 23.6, 28.5, {tamano: 2.4}),
      modelo('sky-bow-3', 'TWN', [120.75, 24.1], 270, 'occidente_aliado', 23.9, 28.5, {tamano: 2.4}),
      modelo('hai-kun', 'TWN', [120.05, 22.45], 200, 'occidente_aliado', 24.4, 28.5, {tamano: 2.0}),
      {tipo: 'texto', en: [119.65, 22.85], texto: 'Hai Kun', tamano: 18, desde: 26.0, hasta: 28.5, v: {tamano: 12, en: [120.35, 22.7]}},
      {tipo: 'texto', en: [121.6, 24.45], texto: 'Sky Bow III', tamano: 18, desde: 24.4, hasta: 27, v: {tamano: 11, texto: 'Sky Bow III', en: [120.8, 23.85], desde: 23.7, hasta: 25.5, junto: false}},  // 9:16: bajo el segundo lanzador (bajo el primero chocaba con el segundo; a la derecha no cabía en la zona) (bajo su lanzador chocaba con el otro y el motor lo descartaba: juez 19-10)
      // Plano 6 · rutas marítimas.
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal', 'media'], caja: [112, 14, 132, 32]}, estilo: {flechas: true}, revela: 2, desde: 29.0},
      {tipo: 'trafico', puntos: [[121.7, 26.9], [120.9, 25.6], [120.0, 24.4], [119.4, 23.4], [118.6, 22.4]], vuelta: 22, anchoKm: 16, modelo: 'portacontenedores', barcos: 8,
        tamano: 0.5, desde: 29.4, hasta: 40, mar: true},
      {tipo: 'texto', en: [120.1, 23.35], texto: 'Tráfico del estrecho', tamano: 16, cursiva: true, desde: 30.6, hasta: 34, v: {tamano: 11, en: [119.6, 23.0]}},
      {tipo: 'cifra', valor: 880, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de costa de la isla (Natural Earth, simplificado)', posicion: 'derecha', desde: 30.4, hasta: 34.6,
        v: {posicion: 'centro', etiqueta: 'de costa de la isla (aprox.)'}},
      {tipo: 'zona', en: [120.0, 24.6], estilo: 'objetivo', radioKm: 60, desde: 34.3},
      {tipo: 'titulo', texto: 'El estrecho más vigilado', subtitulo: 'del Pacífico occidental', posicion: 'abajo', desde: 35.8, hasta: 39.4, v: {subtitulo: ''}},
    ],
    vertical: ['La isla es vertical y encaja en 9:16 con Fujian asomando a la izquierda.', 'Rótulos a 11–12 px; el nombre de Taiwán fijo y pequeño.'],
    inciertos: [
      'Hipótesis, no una crónica: no hay ningún bloqueo en curso. Las piezas están donde ilustran el papel de cada una; el EPL y las Fuerzas Armadas de Taiwán no publican sus despliegues.',
      'Lanzadores DF-17: posición esquemática en la costa de Fujian (el DF-17 está en servicio desde 2020 según el Departamento de Defensa de EE. UU.; las bases exactas no son públicas).',
      'Fujian (Type 003): portaaviones entregado en noviembre de 2025 con base en Sanya; su presencia al este de Taiwán es ilustrativa.',
      'Hai Kun: primer submarino taiwanés de construcción propia, en pruebas de mar desde 2025 y sin entrega confirmada a la Armada; posición ilustrativa en el sur.',
      'Sky Bow III (Tien Kung III): baterías en posiciones esquemáticas (las reales no son públicas). F-16V: base de Chiayi.',
      'Trayectorias de los J-20 y los F-16V, y zonas del cerco: esquemáticas.',
      '«≈ 133 km»: distancia medida sobre Natural Earth entre Pingtan y Hsinchu (no se afirma que sea el punto más estrecho). «≈ 880 km de costa»: perímetro del polígono simplificado de Natural Earth; la costa real es mayor.'],
    datos: ['Polígonos oficiales de zonas de maniobras del EPL (Mando del Teatro Oriental) como capa.'],
    verificacion: [{dato: 'Fujian (Type 003) en servicio en noviembre de 2025', fuente: 'Ministerio de Defensa de China / prensa internacional'},
      {dato: 'DF-17 en servicio desde 2020', fuente: 'Departamento de Defensa de EE. UU., China Military Power Report'},
      {dato: 'F-16V de Taiwán: base de Chiayi', fuente: 'Ministerio de Defensa Nacional de Taiwán'},
      {dato: 'Hai Kun: pruebas de mar iniciadas en 2025', fuente: 'CSBC / Ministerio de Defensa Nacional de Taiwán'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 15
  {
    id: 'ormuz-flota', numero: 15, titulo: 'Ormuz', subtitulo: 'La flota, los drones y el paso del petróleo',
    tesis: 'Por el estrecho de Ormuz pasa en torno a una quinta parte del petróleo que consume el mundo, y Irán lo vigila con lanchas, drones y misiles frente a las flotas de EE. UU.',
    momento: 14,
    opcionesV: {ocultarRotulos: ['IRN', 'OMN']},
    fuente: 'Natural Earth · Petróleo: EIA (2024) · Piezas y posiciones: esquema',
    fuenteV: 'Natural Earth · EIA · Posiciones: esquema',
    paleta: {adversario: 'Irán (CGRI)', occidente: 'EE. UU. (flota)', neutro: 'Estados del Golfo', bloque: 'Ormuz'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [54.6, 26.4], zoom: 5.4, rumbo: -10, cuenta: 'El Golfo Pérsico y el estrecho de Ormuz.',
        locucion: 'Ormuz: la única salida marítima del golfo Pérsico.', v: {centro: [55.8, 26.4], zoom: 4.8}},
      {tipo: 'orbita', dur: 5.5, centro: [56.4, 26.5], zoom: 7.4, rumbo: -20, velocidad: 0.5, cuenta: 'El paso: ≈ 34 km (21 millas) en su punto más estrecho.',
        locucion: 'En su punto más estrecho mide unos treinta y cuatro kilómetros, y por ahí pasa una quinta parte del petróleo del mundo.', v: {zoom: 6.5}},
      {tipo: 'acercar', dur: 5.5, centro: [56.0, 26.5], zoom: 7.0, hasta_centro: [56.3, 26.6], zoom_final: 7.4, rumbo: 15, cuenta: 'El CGRI: el enjambre de lanchas rápidas.',
        locucion: 'La Guardia Revolucionaria patrulla el paso con enjambres de lanchas rápidas, baratas y difíciles de seguir.', v: {zoom: 6.4, zoom_final: 6.7}},
      {tipo: 'establecer', dur: 5.5, centro: [56.9, 26.7], zoom: 7.0, rumbo: -15, cuenta: 'Shahed y Kheibar Shekan desde la costa iraní.',
        locucion: 'Y desde la costa, drones Shahed y misiles balísticos Kheibar Shekan, con el alcance del golfo entero.', v: {zoom: 6.2}},
      {tipo: 'deriva', dur: 6, centro: [58.4, 25.0], zoom: 6.6, rumbo: 15, direccion: 160, cuenta: 'La respuesta: destructor Arleigh Burke y portaaviones Ford.',
        locucion: 'Enfrente, la flota de Estados Unidos: destructores Arleigh Burke y, cuando se despliega, un portaaviones de la clase Ford.', v: {centro: [57.9, 25.0], zoom: 5.8}},
      {tipo: 'acercar', dur: 5.5, centro: [55.0, 26.3], zoom: 5.6, hasta_centro: [56.0, 26.4], zoom_final: 5.9, rumbo: -10, cuenta: 'Lo que se juega: el tráfico de petroleros.',
        locucion: 'Cada petrolero que cruza depende de que este equilibrio de fuerzas se mantenga.', v: {zoom: 5.0, zoom_final: 5.3}},
      {tipo: 'alejar', dur: 6, centro: [55.5, 25.8], zoom: 5.0, zoom_final: 4.7, rumbo: 5, cuenta: 'Cierre.',
        locucion: 'Treinta y tres kilómetros de agua que sostienen buena parte de la energía del planeta.', v: {zoom: 4.3, zoom_final: 4.0}},
    ],
    elementos: [
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal', 'media'], caja: [52, 5, 75, 27]}, estilo: {flechas: true}, revela: 2, desde: 1.0},
      {tipo: 'titulo', texto: 'Ormuz', subtitulo: 'La flota, los drones y el paso del petróleo', desde: 0.4, hasta: 4.9, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: '2026', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'IRN', color: 'adversario', bando: 'Irán (CGRI)', desde: 0.8},
      ...paises(['OMN', 'ARE', 'SAU', 'QAT', 'BHR', 'KWT'], 'neutro', 1.4, {bando: 'Estados del Golfo'}, 0.2),
      {tipo: 'pin', en: [56.3, 26.6], texto: 'Estrecho de Ormuz', color: 'bloque', estilo: 'pulso', desde: 3.4, hasta: 6, solo: 'h'},
      // Plano 2 · el paso y su tráfico.
      {tipo: 'trafico', puntos: [[51.8, 27.0], [54.6, 26.3], [55.6, 26.2], [56.3, 26.6], [56.75, 26.35], [57.3, 25.6], [58.6, 24.8]], vuelta: 24, anchoKm: 14,
        modelo: 'petrolero', barcos: 12, tamano: 0.45, desde: 6.4, hasta: 36, mar: true},
      {tipo: 'texto', en: [57.15, 26.05], texto: 'Ormuz', tamano: 20, cursiva: true, desde: 6.8, hasta: 11.2, v: {tamano: 13, en: [57.1, 25.95]}},
      {tipo: 'cifra', valor: 20, prefijo: '≈ ', sufijo: ' %', etiqueta: 'del petróleo que consume el mundo (EIA, 2024)', posicion: 'derecha', desde: 7.4, hasta: 12,
        v: {posicion: 'centro', etiqueta: 'del petróleo mundial (EIA)'}},
      // Plano 3 · el CGRI.
      modelo('enjambre-irgc', 'IRN', [56.45, 26.62], 300, 'adversario', 12.0, 17.2, {tamano: 3.2, vk: 0.75}),
      {tipo: 'texto', en: [55.0, 27.15], texto: 'Qeshm', tamano: 16, desde: 12.6, hasta: 17, v: {tamano: 11, en: [55.7, 27.0]}},
      {tipo: 'texto', en: [57.6, 26.05], texto: 'Enjambre del CGRI', tamano: 16, desde: 12.8, hasta: 17.2, v: {tamano: 11, texto: 'CGRI', en: [56.85, 26.2]}},
      // Plano 4 · Shahed y Kheibar Shekan (posiciones esquemáticas).
      modelo('kheibar-shekan-tel', 'IRN', [56.35, 27.35], 180, 'adversario', 17.8, 22.5, {tamano: 2.6, vk: 0.75}),
      {tipo: 'ruta', puntos: [[57.0, 27.2], [57.2, 25.8]], color: 'adversario', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'shahed', paisMovil: 'IRN',
        tamanoMovil: 1.1, v: {tamanoMovil: 0.61}, desde: 18.0, hasta: 22.5},
      {tipo: 'ruta', puntos: [[57.3, 27.1], [56.9, 26.0]], color: 'adversario', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'shahed', paisMovil: 'IRN',
        tamanoMovil: 1.1, v: {tamanoMovil: 0.61}, desde: 18.5, hasta: 22.5},
      {tipo: 'texto', en: [57.9, 26.3], texto: 'Shahed', tamano: 18, desde: 18.4, hasta: 22.5, v: {tamano: 11, en: [57.6, 26.55]}},
      {tipo: 'texto', en: [55.5, 27.7], texto: 'Kheibar Shekan', tamano: 16, desde: 18.6, hasta: 22.5, v: {tamano: 11, en: [57.0, 27.35]}},
      // Plano 5 · la flota de EE. UU. (posiciones ilustrativas).
      modelo('arleigh-burke-iii', 'USA', [57.65, 25.4], 300, 'occidente', 23.6, 28.5, {tamano: 2.0, vk: 0.75}),
      modelo('ford', 'USA', [58.95, 24.35], 320, 'occidente', 24.0, 28.5, {tamano: 1.8, vk: 0.75}),
      {tipo: 'texto', en: [60.0, 25.0], texto: 'Flota de EE. UU. (esquema)', tamano: 18, cursiva: true, desde: 24.4, hasta: 28.5, v: {tamano: 12, texto: 'EE. UU.', en: [58.9, 23.85]}},
      // Plano 6 · lo que se juega.
      {tipo: 'texto', en: [53.4, 26.75], texto: 'Tráfico de petroleros', tamano: 16, cursiva: true, desde: 29.2, hasta: 33.6, v: {tamano: 11, en: [54.4, 26.6]}},
      {tipo: 'zona', en: [56.3, 26.6], estilo: 'objetivo', radioKm: 40, desde: 34.3},
      {tipo: 'titulo', texto: '34 kilómetros de agua', subtitulo: 'Una quinta parte del petróleo del mundo', posicion: 'abajo', desde: 36.0, hasta: 40.9, v: {subtitulo: ''}},
    ],
    vertical: ['El golfo se ve en vertical con Ormuz en el centro; rótulos acortados a 11–12 px.', 'Sin subtítulos en los títulos.'],
    inciertos: [
      'Ancho del paso: 21 millas ≈ 34 km en su punto más estrecho según la EIA (https://www.eia.gov/todayinenergy/detail.php?id=32352); las rutas de tráfico son dos carriles de unos 3 km.',
      'EIA: unos 20 millones de barriles diarios por Ormuz en 2024, en torno a una quinta parte del consumo mundial de líquidos petrolíferos.',
      'Posición del enjambre del CGRI, de los lanzadores y de la flota de EE. UU.: ilustrativa. Ni Irán ni EE. UU. publican despliegues en tiempo real.',
      'La flota de EE. UU. (destructor y portaaviones clase Ford) es ilustrativa y se rotula como esquema: no representa un despliegue real.',
      'Alcance de Shahed y Kheibar Shekan: no se dibuja ningún radio porque no hay una cifra pública fiable.'],
    datos: ['Posición real de buques en tiempo real (AIS) como capa.'],
    verificacion: [{dato: 'Ormuz ≈ 20 % del consumo mundial de petróleo (2024), 34 km (21 millas) en el punto más estrecho', fuente: 'U.S. Energy Information Administration'},
      {dato: 'Quinta Flota de EE. UU. con base en Baréin', fuente: 'U.S. Naval Forces Central Command'}],
  },

  // ───────────────────────────────────────────────────────────────────────────── 16
  {
    id: 'frente-ucrania', numero: 16, titulo: 'El frente de Ucrania', subtitulo: 'Carros, artillería y drones en el Donbás',
    tesis: 'En el Donbás, a octubre de 2026, el frente se sostiene con carros y artillería occidentales de un lado, y con carros rusos, lanzacohetes y drones merodeadores del otro.',
    momento: 9,
    opciones: {ocultarRotulos: ['Moscú']},
    opcionesV: {ocultarRotulos: ['Moscú', 'UKR']},
    fuente: 'Natural Earth · Frente: DeepStateMap (17-10-2026) · Piezas y posiciones: esquema',
    fuenteV: 'Natural Earth · Piezas: esquema',
    paleta: {occidente_aliado: 'Ucrania', adversario: 'Rusia y territorio ocupado', bloque: 'Objetivos'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [36.6, 48.6], zoom: 5.6, rumbo: -8, cuenta: 'Ucrania, Rusia y la línea del frente.',
        locucion: 'A mediados de octubre de 2026 la guerra se decide en el este, a lo largo de unos mil trescientos kilómetros de frente.', v: {centro: [36.8, 48.5]}},
      {tipo: 'acercar', dur: 5.5, centro: [37.4, 48.65], zoom: 7.6, hasta_centro: [37.6, 48.6], zoom_final: 8.0, rumbo: -20,
        cuenta: 'Carros: Leopard 2 y Bradley frente a T-90M.', locucion: 'Del lado ucraniano, carros Leopard y vehículos Bradley. Del ruso, los T-90M.',
        v: {zoom: 7.0, zoom_final: 7.4}},
      {tipo: 'orbita', dur: 5.5, centro: [37.5, 48.55], zoom: 7.4, rumbo: 10, velocidad: 0.5, cuenta: 'Artillería: HIMARS y Bohdana frente a TOS-1A.',
        locucion: 'Detrás de los carros, la artillería: HIMARS y Bohdana contra los lanzacohetes termobáricos TOS-1A.', v: {zoom: 6.6}},
      {tipo: 'establecer', dur: 5.5, centro: [37.8, 48.4], zoom: 7.0, rumbo: -15, cuenta: 'Iskander y drones Lancet.',
        locucion: 'Y de largo alcance, los misiles Iskander y los drones Lancet que persiguen a la artillería.', v: {zoom: 6.3}},
      {tipo: 'deriva', dur: 6, centro: [37.0, 49.15], zoom: 7.0, rumbo: 15, direccion: 160, cuenta: 'La línea de frente, kilómetro a kilómetro.',
        locucion: 'Una línea que se mueve por kilómetros, no por provincias.', v: {centro: [37.3, 48.85], zoom: 6.4}},
      {tipo: 'alejar', dur: 6, centro: [35.5, 48.3], zoom: 5.4, zoom_final: 5.0, rumbo: -5, cuenta: 'Cierre.',
        locucion: 'Cada pieza de esta guerra se ve en el mapa; ninguna decide sola dónde queda el frente.', v: {zoom: 4.7, zoom_final: 4.4}},
    ],
    elementos: [
      {tipo: 'titulo', texto: 'El frente de Ucrania', subtitulo: 'Carros, artillería y drones en el Donbás', desde: 0.4, hasta: 5.3, v: {subtitulo: ''}},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'UKR', color: 'occidente_aliado', bando: 'Ucrania', desde: 0.8},
      {tipo: 'texto', en: [35.6, 50.0], texto: 'UCRANIA', tamano: 14, desde: 0.8, hasta: 5.2, solo: 'v'},
      {tipo: 'pais', pais: 'RUS', color: 'adversario', bando: 'Rusia y territorio ocupado', desde: 1.6},
      {tipo: 'frente', datos: 'ocupado-serie', fechas: ['2026-10-17'], avance: 0, color: 'adversario', bando: 'Rusia y territorio ocupado',
        linea: true, dentado: true, pais: 'UKR', rotuloFecha: true, desde: 2.4},
      // Plano 2 · carros. Lado ucraniano = noroeste de la línea (negativo); ruso = sureste (positivo).
      modelo('leopard-2a7', 'UKR', lado(1, -15), 135, 'occidente_aliado', 6.4, 11.5, {tamano: 1.9, vk: 0.65}),
      modelo('m2-bradley', 'UKR', lado(3, -15), 135, 'occidente_aliado', 6.7, 11.5, {tamano: 1.9, vk: 0.65}),
      modelo('t-90m', 'RUS', lado(2, 15), 315, 'adversario', 7.0, 11.5, {tamano: 1.9, vk: 0.65}),
      {tipo: 'texto', en: [37.3, 48.88], texto: 'Leopard 2 · Bradley', tamano: 16, desde: 7.2, hasta: 11.5, solo: 'h'},
      {tipo: 'texto', en: [36.93, 48.584], texto: 'Leopard 2', tamano: 11, desde: 7.2, hasta: 9.4, solo: 'v', v: {junto: false}},  // reel: a la izquierda de su ficha (juez 19-10: debajo chocaba con las otras piezas y se descartaba; en [37,27, 48,98] quedaba a 45 km)
      {tipo: 'texto', en: sobre(lado(3, -15), 0.3, 0.12), texto: 'Bradley', tamano: 11, desde: 9.4, hasta: 11.5, solo: 'v'},  // reel: uno tras otro con Leopard 2 (los dos a la vez no cabían)
      {tipo: 'texto', en: [37.8, 48.28], texto: 'T-90M', tamano: 16, desde: 7.6, hasta: 11.5, v: {tamano: 11, en: sobre(lado(2, 15), -0.16, 0.1), junto: false}},
      // Plano 3 · artillería.
      modelo('himars', 'UKR', lado(2, -32), 135, 'occidente_aliado', 12.0, 17, {tamano: 1.9, v: {tamano: 1.2, en: lado(1, -36)}}),
      modelo('bohdana', 'UKR', lado(4, -20), 135, 'occidente_aliado', 12.3, 17, {tamano: 1.9, vk: 0.65}),
      modelo('tos-1a', 'RUS', lado(3, 16), 315, 'adversario', 12.6, 17, {tamano: 1.9, v: {tamano: 1.2, en: lado(4, 20)}}),
      {tipo: 'texto', en: [37.15, 48.98], texto: 'HIMARS · Bohdana', tamano: 16, desde: 12.8, hasta: 17, solo: 'h'},
      {tipo: 'texto', en: [36.76, 48.56], texto: 'HIMARS', tamano: 11, desde: 12.8, hasta: 14.9, solo: 'v'},  // reel: bajo su ficha (encima el motor lo descartaba) y uno tras otro con Bohdana
      {tipo: 'texto', en: [37.4, 48.716], texto: 'Bohdana', tamano: 11, desde: 14.9, hasta: 17, solo: 'v', v: {junto: false}},  // rehacer (19-10): a la izquierda de su ficha (encima se descartaba a 15,5 s)  // reel: encima de su ficha (juez 19-10: debajo pisaba TOS-1A)
      {tipo: 'texto', en: [38.2, 48.3], texto: 'TOS-1A', tamano: 16, desde: 13.2, hasta: 17, v: {tamano: 11, en: sobre(lado(4, 20), 0.12, 0.06), junto: false}},  // rehacer 2 (19-10): encima de su ficha; debajo el motor lo descartaba (1 de 2,5 s)  // reel: bajo su ficha (rehacer, 19-10: más abajo quedaba a 199 px de ella)  // reel: más abajo (a la derecha caía en los botones)
      // Plano 4 · largo alcance (esquemas).
      modelo('iskander', 'RUS', [37.8, 48.15], 300, 'adversario', 17.8, 22.5, {tamano: 1.8, vk: 0.65}),
      {tipo: 'ruta', puntos: [lado(3, 22), lado(2, -32)], color: 'adversario', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'lancet', paisMovil: 'RUS',
        tamanoMovil: 3, v: {tamanoMovil: 1.65}, desde: 18.0, hasta: 22.5},
      {tipo: 'ruta', puntos: [lado(4, 22), lado(4, -20)], color: 'adversario', discontinua: true, flecha: false, forma: 'arco', trazo: 2.4, movil: 'lancet', paisMovil: 'RUS',
        tamanoMovil: 3, v: {tamanoMovil: 1.65}, desde: 18.6, hasta: 22.5},
      {tipo: 'texto', en: [38.3, 48.05], texto: 'Iskander', tamano: 16, desde: 18.4, hasta: 22.5, v: {tamano: 11, en: sobre([37.8, 48.15], -0.32, 0.05)}},
      {tipo: 'texto', en: [36.7, 48.85], texto: 'Lancet', tamano: 16, desde: 18.8, hasta: 22.5, v: {tamano: 11, en: [37.4, 48.82]}},
      // Plano 5 · la línea.
      {tipo: 'cifra', valor: 117, prefijo: '≈ ', sufijo: ' mil km²', etiqueta: 'ocupados al 17-10-2026 (DeepStateMap)', posicion: 'derecha', desde: 29.2, hasta: 33.8,
        v: {posicion: 'centro', etiqueta: 'ocupados al 17-10-2026'}},
      {tipo: 'cifra', valor: 1200, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de línea de frente (DeepStateMap, 17-10-2026)', posicion: 'derecha', desde: 2.8, hasta: 6.6,
        v: {posicion: 'centro', etiqueta: 'de línea de frente (DeepStateMap)', desde: 6.1, hasta: 10.9}},
      {tipo: 'hilera', puntos: paralela(FRENTE_DONBAS, 11), n: 9, color: 'adversario', icono: 'soldado', bandera: 'RUS', desde: 23.6, hasta: 28.5},
      {tipo: 'hilera', puntos: paralela(FRENTE_DONBAS, -11), n: 9, color: 'occidente_aliado', icono: 'soldado', bandera: 'UKR', desde: 24.0, hasta: 28.5},
      {tipo: 'pin', en: [37.56, 48.72], texto: 'Kramatorsk', color: 'occidente_aliado', estilo: 'punto', desde: 24.4, hasta: 28.5, solo: 'h'},
      {tipo: 'zona', en: [37.56, 48.72], estilo: 'objetivo', radioKm: 22, desde: 28.6, hasta: 34.4},
      {tipo: 'texto', en: [39.2, 48.2], texto: 'Donbás', tamano: 20, desde: 28.9, hasta: 33.3, v: {tamano: 13, en: [38.3, 48.2]}},
      {tipo: 'titulo', texto: 'Kilómetro a kilómetro', subtitulo: 'El frente del Donbás, octubre de 2026', posicion: 'abajo', desde: 30.6, hasta: 35.1, v: {subtitulo: ''}},
    ],
    vertical: ['El Donbás es compacto: el frente cruza el tercio central en diagonal.', 'Rótulos a 11 px; sin subtítulos.'],
    inciertos: [
      'Línea de frente y territorio ocupado: DeepStateMap (17-10-2026); uso decidido por el usuario el 17-10-2026 (términos: deepstatemap.live/license-en.html).',
      'Posiciones de carros, artillería y lanzadores: esquemáticas (a unos 9–22 km de la línea); no son despliegues reales.',
      'Leopard 2: Ucrania opera Leopard 2A4, 2A5 y 2A6; la pieza 3D del catálogo es la 2A7, de la misma familia. HIMARS, Bradley y Bohdana: en servicio en Ucrania.',
      'T-90M, TOS-1A, Iskander-M y Lancet: en servicio en Rusia y usados en la guerra; trayectorias de los Lancet y alcance de los Iskander, esquemáticos.',
      'Estado de la guerra: la línea del 17-10-2026 indica combates activos; revisar la locución en presente antes de publicar.',
      'Longitud del frente: ≈ 1 200 km, medida sobre la línea de DeepStateMap del 17-10-2026 (el archivo da 1 181 km, sin los tramos de frontera y costa); varía cada día.'],
    datos: ['Base de lugares del Donbás con Pokrovsk, Kostiantynivka y Chasiv Yar.'],
    verificacion: [{dato: 'Territorio ocupado: 17-10-2026', fuente: 'DeepStateMap vía cyterat/deepstate-map-data (GPL-3.0)'},
      {dato: 'HIMARS, Bradley, Bohdana y Leopard 2 en servicio en Ucrania', fuente: 'Oryx / Ministerio de Defensa de Ucrania'},
      {dato: 'T-90M, TOS-1A, Iskander-M y Lancet en uso por Rusia', fuente: 'Oryx / Ministerio de Defensa de Rusia'}],
  },
  // ───────────────────────────────────────────────────────────────────────────── 17
  {
    id: 'corea-fuego', numero: 17, titulo: 'Corea', subtitulo: 'Misiles al norte, carros y artillería al sur',
    tesis: 'A unos 40 km de la frontera está Seúl: el Norte la amenaza con misiles balísticos y el Sur responde con carros, artillería y defensa antiaérea propios.',
    momento: 9,
    fuente: 'Natural Earth · Piezas y posiciones: esquema (no son despliegues reales)',
    fuenteV: 'Natural Earth · Posiciones: esquema',
    paleta: {comunista_aliado: 'Corea del Norte', occidente_aliado: 'Corea del Sur', bloque: 'Seúl y Pionyang'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [127.2, 38.3], zoom: 6.0, rumbo: -10, cuenta: 'La península: Corea del Norte y Corea del Sur.',
        locucion: 'Seúl está a unos cuarenta kilómetros de la frontera con el Norte.', v: {centro: [127.2, 38.0]}},
      {tipo: 'acercar', dur: 5.5, centro: [125.9, 38.65], zoom: 7.4, hasta_centro: [125.9, 38.85], zoom_final: 7.7, rumbo: 20,
        cuenta: 'El Norte: KN-23 y Hwasong-18.', locucion: 'Al norte, misiles balísticos: el KN-23, de corto alcance, y el Hwasong-18, un intercontinental de combustible sólido.',
        v: {zoom: 6.8, zoom_final: 7.1}},
      {tipo: 'orbita', dur: 5.5, centro: [127.15, 37.95], zoom: 7.5, rumbo: -20, velocidad: 0.5, cuenta: 'El Sur: K2 y K9 en la frontera.',
        locucion: 'Al sur, la respuesta en tierra: carros K2 Black Panther y obuses autopropulsados K9 Thunder.', v: {zoom: 6.7}},
      {tipo: 'establecer', dur: 5.5, centro: [127.0, 37.65], zoom: 7.7, rumbo: 15, cuenta: 'Seúl: la defensa antiaérea KM-SAM.',
        locucion: 'Y sobre Seúl, la defensa antiaérea KM-SAM Cheongung.', v: {zoom: 6.9}},
      {tipo: 'deriva', dur: 6, centro: [126.5, 37.9], zoom: 6.4, rumbo: -10, direccion: 350, cuenta: 'De Seúl a Pionyang: unos 190 km.',
        locucion: 'De una capital a otra hay unos ciento noventa kilómetros: minutos para un misil balístico.', v: {centro: [126.6, 38.0], zoom: 5.7}},
      {tipo: 'alejar', dur: 6, centro: [127.3, 38.3], zoom: 5.7, zoom_final: 5.3, rumbo: 5, cuenta: 'Cierre.',
        locucion: 'Dos ejércitos, una línea y una capital a cuarenta kilómetros.', v: {centro: [126.5, 38.3], zoom: 4.9, zoom_final: 4.5}},
    ],
    elementos: [
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal', 'media'], caja: [118, 28, 140, 42]}, estilo: {flechas: true}, revela: 2, desde: 1.0},
      {tipo: 'titulo', texto: 'Corea', subtitulo: 'Misiles al norte, carros y artillería al sur', desde: 0.4, hasta: 4.6, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: 'ESQUEMA · 2026', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'PRK', color: 'comunista_aliado', bando: 'Corea del Norte', desde: 0.8},
      {tipo: 'pais', pais: 'KOR', color: 'occidente_aliado', bando: 'Corea del Sur', desde: 1.6},
      {tipo: 'cifra', valor: 38, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de Seúl a la frontera (medido, Natural Earth)', posicion: 'derecha', desde: 2.4, hasta: 6.6,
        v: {posicion: 'centro', etiqueta: 'de Seúl a la frontera (medido)'}},
      // Plano 2 · el Norte (posiciones esquemáticas: Pionyang y alrededores).
      modelo('kn-23-tel', 'PRK', [125.75, 38.5], 200, 'comunista_aliado', 6.4, 11.5, {tamano: 2.2, vk: 0.6}),
      modelo('hwasong-18-tel', 'PRK', [125.95, 39.15], 200, 'comunista_aliado', 6.8, 11.5, {tamano: 2.2, vk: 0.6}),
      {tipo: 'texto', en: [126.35, 38.55], texto: 'KN-23', tamano: 18, desde: 7.2, hasta: 11.5, v: {tamano: 12, en: sobre([125.75, 38.5], 0.25, -0.55)}},  // 9:16: al oeste (debajo caía bajo la leyenda)
      {tipo: 'texto', en: [126.6, 39.2], texto: 'Hwasong-18', tamano: 18, desde: 7.6, hasta: 11.5, v: {tamano: 12, en: sobre([125.95, 39.15], 0.42, 0.1)}},
      // Plano 3 · el Sur, en la frontera.
      modelo('k2', 'KOR', [127.0, 37.85], 20, 'occidente_aliado', 12.0, 17, {tamano: 1.9, vk: 0.6}),
      modelo('k9-thunder', 'KOR', [127.6, 38.08], 20, 'occidente_aliado', 12.3, 17, {tamano: 1.9, vk: 0.6}),
      {tipo: 'texto', en: [126.45, 37.72], texto: 'K2 Black Panther', tamano: 16, desde: 12.8, hasta: 17, v: {tamano: 11, texto: 'K2', en: sobre([127.0, 37.85], -0.3, -0.1)}},
      {tipo: 'texto', en: [128.2, 38.15], texto: 'K9 Thunder', tamano: 16, desde: 13.2, hasta: 17, v: {tamano: 11, texto: 'K9', en: sobre([127.6, 38.08], 0.4, 0.12)}},
      // Plano 4 · Seúl.
      modelo('km-sam', 'KOR', [127.3, 37.5], 0, 'occidente_aliado', 17.8, 22.5, {tamano: 2.6, vk: 0.7}),
      {tipo: 'texto', en: [127.85, 37.7], texto: 'KM-SAM', tamano: 18, desde: 18.2, hasta: 22.5, v: {tamano: 12, en: sobre([127.3, 37.5], 0.42, 0.05)}},
      {tipo: 'pin', en: [126.98, 37.57], texto: 'Seúl', color: 'occidente_aliado', estilo: 'punto', desde: 18.4, hasta: 22.5, solo: 'h'},
      // Plano 5 · de Seúl a Pionyang.
      {tipo: 'ruta', puntos: [[126.98, 37.57], [125.75, 39.02]], color: 'bloque', discontinua: true, flecha: false, forma: 'recta', trazo: 2.0, desde: 23.0, hasta: 34.2, v: {hasta: 28.5}},
      {tipo: 'cifra', valor: 194, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de Seúl a Pionyang (medido, Natural Earth)', posicion: 'derecha', desde: 23.6, hasta: 28.2,
        v: {posicion: 'centro', etiqueta: 'de Seúl a Pionyang (medido)'}},
      {tipo: 'zona', en: [125.75, 39.02], estilo: 'objetivo', radioKm: 25, desde: 24.2, hasta: 34.2, v: {hasta: 28.5}},
      {tipo: 'zona', en: [126.98, 37.57], estilo: 'objetivo', radioKm: 25, desde: 24.6, hasta: 34.2, v: {hasta: 28.5}},
      {tipo: 'pin', en: [125.75, 39.02], texto: 'Pionyang', color: 'comunista_aliado', estilo: 'punto', desde: 28.8, hasta: 33.2, solo: 'h'},
      {tipo: 'pin', en: [126.98, 37.57], texto: 'Seúl', color: 'occidente_aliado', estilo: 'punto', desde: 29.1, hasta: 33.5, solo: 'h'},
      {tipo: 'pin', nombre: 'Pionyang', en: [125.75, 39.02], texto: '', etiqueta: 'ninguna', color: 'comunista_aliado', estilo: 'punto', desde: 28.8, hasta: 34.2, solo: 'v'},
      {tipo: 'pin', nombre: 'Seúl', en: [126.98, 37.57], texto: '', etiqueta: 'ninguna', color: 'occidente_aliado', estilo: 'punto', desde: 29.1, hasta: 34.2, solo: 'v'},
      {tipo: 'texto', en: sobre([125.75, 39.02], -0.55, -0.9), texto: 'Pionyang', tamano: 11, desde: 28.8, hasta: 33.2, solo: 'v'},
      {tipo: 'texto', en: sobre([126.98, 37.57], 0.1, 1.0), texto: 'Seúl', tamano: 11, desde: 29.1, hasta: 33.5, solo: 'v'},
      {tipo: 'titulo', texto: 'Una capital a 40 km', subtitulo: 'de la zona desmilitarizada', posicion: 'abajo', desde: 30.4, hasta: 34.6, v: {subtitulo: ''}},
    ],
    vertical: ['La península es vertical y encaja en 9:16; rótulos de pieza sobre cada unidad, a 11–12 px.', 'Sin subtítulos en los títulos.'],
    inciertos: [
      'Hipótesis ilustrativa, no una crónica: ni el Ejército Popular de Corea ni el de la República de Corea publican sus despliegues. Todas las posiciones son esquemáticas.',
      'KN-23 y Hwasong-18: misiles balísticos norcoreanos probados en vuelo (el Hwasong-18, de combustible sólido, el 13-4-2023 según prensa internacional); las plataformas aparecen en las cercanías de Pionyang como esquema.',
      'K2, K9 y KM-SAM Cheongung: en servicio en el ejército surcoreano; se colocan junto a la frontera y Seúl solo como ilustración.',
      '«≈ 38 km» de Seúl a la frontera y «≈ 194 km» de Seúl a Pionyang: medidos sobre Natural Earth (polígonos simplificados); la frontera es la línea de demarcación militar, no una línea recta.',
      ],
    datos: ['Línea de demarcación militar y zona desmilitarizada (DMZ) con su trazado oficial como capa.'],
    verificacion: [{dato: 'Hwasong-18: primer lanzamiento, 13-4-2023', fuente: 'Prensa internacional / Estado Mayor Conjunto de Corea del Sur'},
      {dato: 'K2 Black Panther, K9 Thunder y KM-SAM en servicio en Corea del Sur', fuente: 'Ministerio de Defensa de Corea del Sur / IISS Military Balance'},
      {dato: 'Distancias Seúl–frontera y Seúl–Pionyang', fuente: 'Medido sobre Natural Earth (public/data/paises-50m.geojson)'}],
  },
  // ───────────────────────────────────────────────────────────────────────────── 17
  {
    id: 'mar-china-meridional', numero: 18, titulo: 'Mar de China Meridional', subtitulo: 'Arrecifes, bases y buques en disputa',
    tesis: 'En el mar de China Meridional, China, Filipinas y Vietnam se disputan arrecifes y bancos a cientos de kilómetros de sus costas, con buques, aviones y misiles de cada bando alrededor.',
    momento: 20.5,
    fuente: 'Natural Earth · Piezas y posiciones: esquema (no son despliegues reales)',
    fuenteV: 'Natural Earth · Posiciones: esquema',
    paleta: {comunista: 'China', occidente_aliado: 'Filipinas', neutro: 'Vietnam', occidente: 'EE. UU.', bloque: 'Arrecifes en disputa'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [114.8, 12.6], zoom: 5.1, rumbo: -10, cuenta: 'El mar y sus tres vecinos principales.',
        locucion: 'Un mar rodeado de países que reclaman sus arrecifes.', v: {centro: [114.8, 12.4]}},
      {tipo: 'acercar', dur: 5.5, centro: [112.9, 10.0], zoom: 6.8, hasta_centro: [113.9, 10.2], zoom_final: 7.2, rumbo: 20,
        cuenta: 'China: bases en arrecifes y destructores.', locucion: 'China convirtió arrecifes como Fiery Cross, Subi y Mischief en bases con pista, a mil kilómetros de su costa.',
        v: {centro: [114.3, 10.4], hasta_centro: [114.4, 10.4], zoom: 5.0, zoom_final: 5.2}},
      {tipo: 'orbita', dur: 5.5, centro: [116.0, 10.0], zoom: 7.4, rumbo: -15, velocidad: 0.5, cuenta: 'Segundo Thomas (Ayungin): a 200 km de Filipinas.',
        locucion: 'Segundo Thomas, a unos doscientos kilómetros de Palawan, donde Filipinas mantiene un buque varado desde 1999.', v: {centro: [115.6, 10.2], zoom: 6.5}},
      {tipo: 'establecer', dur: 5.5, centro: [119.4, 15.4], zoom: 7.2, rumbo: 15, cuenta: 'Filipinas: Scarborough, cazas FA-50 y misiles BrahMos.',
        locucion: 'Filipinas responde con cazas FA-50 y misiles BrahMos, y vigila Scarborough, a 230 kilómetros de su costa.', v: {centro: [120.0, 15.6], zoom: 6.2}},
      {tipo: 'deriva', dur: 6, centro: [111.8, 12.2], zoom: 6.2, rumbo: -15, direccion: 200, cuenta: 'Vietnam y EE. UU.: la fragata Gepard y el destructor.',
        locucion: 'Vietnam patrulla sus aguas con fragatas Gepard, y Estados Unidos navega por el mar para defender la libertad de navegación.', v: {centro: [111.6, 12.6], zoom: 5.0}},
      {tipo: 'alejar', dur: 6, centro: [114.8, 12.6], zoom: 5.2, zoom_final: 4.8, rumbo: 5, cuenta: 'Cierre: el laudo de 2016.',
        locucion: 'En 2016 un tribunal de La Haya dio la razón a Filipinas; China no lo reconoce.', v: {zoom: 4.4, zoom_final: 4.0}},
    ],
    elementos: [
      {tipo: 'capa', capa: 'rutas-maritimas', filtro: {categorias: ['principal', 'media'], caja: [100, -2, 125, 25]}, estilo: {flechas: true}, revela: 2, desde: 1.0},
      {tipo: 'titulo', texto: 'Mar de China Meridional', subtitulo: 'Arrecifes, bases y buques en disputa', desde: 0.4, hasta: 4.9, v: {subtitulo: ''}},
      {tipo: 'fecha', texto: 'ESQUEMA · 2026', desde: 4.2, fundido: 0.4},
      {tipo: 'leyenda', desde: 1.2},
      {tipo: 'pais', pais: 'CHN', color: 'comunista', bando: 'China', desde: 0.8},
      {tipo: 'pais', pais: 'PHL', color: 'occidente_aliado', bando: 'Filipinas', desde: 1.6},
      {tipo: 'pais', pais: 'VNM', color: 'neutro', bando: 'Vietnam', desde: 2.2},
      // Plano 2 · China en los arrecifes (Spratly): posiciones de los arrecifes reales; los buques son esquemáticos.
      {tipo: 'pin', en: [112.89, 9.55], texto: 'Fiery Cross', color: 'comunista', estilo: 'punto', desde: 6.6, hasta: 11, v: {hasta: 8.6}},
      {tipo: 'pin', en: [114.08, 10.92], texto: 'Subi', color: 'comunista', estilo: 'punto', desde: 6.9, hasta: 11.3, v: {desde: 8.7, hasta: 10.3}},
      {tipo: 'pin', en: [115.53, 9.92], texto: 'Mischief', color: 'comunista', estilo: 'punto', desde: 7.2, hasta: 11.5, v: {hasta: 11.9, desde: 10.3}},
      modelo('type-055', 'CHN', [113.2, 10.5], 330, 'comunista', 7.6, 11.5, {tamano: 1.7, v: {tamano: 1.2, en: [113.1, 9.7]}}),
      {tipo: 'cifra', valor: 1000, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de Fiery Cross a China (medido, Natural Earth)', posicion: 'izquierda', desde: 8.0, hasta: 12.9,
        v: {posicion: 'centro', etiqueta: 'de Fiery Cross a China (medido)'}},
      // Plano 3 · Segundo Thomas.
      {tipo: 'pin', en: [115.85, 9.73], texto: 'Segundo Thomas', color: 'occidente_aliado', estilo: 'pulso', desde: 12.0, hasta: 16.4},
      modelo('type-052d', 'CHN', [115.0, 10.6], 120, 'comunista', 12.3, 17, {tamano: 1.7, vk: 0.8}),
      {tipo: 'cifra', valor: 200, prefijo: '≈ ', sufijo: ' km', etiqueta: 'de Segundo Thomas a Filipinas (medido, Natural Earth)', posicion: 'derecha', desde: 13.0, hasta: 17.2,
        v: {posicion: 'centro', etiqueta: 'de Segundo Thomas a Filipinas'}},
      // Plano 4 · Filipinas.
      {tipo: 'pin', en: [117.76, 15.19], texto: 'Scarborough', color: 'bloque', estilo: 'pulso', desde: 17.8, hasta: 22.2, solo: 'h'},
      modelo('fa-50', 'PHL', [120.49, 15.0], 270, 'occidente_aliado', 18.1, 22.5, {tamano: 2.4, vk: 0.7}),
      modelo('brahmos', 'PHL', [119.9, 15.9], 270, 'occidente_aliado', 18.4, 22.5, {tamano: 2.6, vk: 0.7}),
      {tipo: 'texto', en: [121.0, 15.5], texto: 'FA-50', tamano: 16, desde: 18.6, hasta: 22.5, v: {tamano: 11, en: sobre([120.49, 15.0], -0.35, -0.15)}},
      {tipo: 'texto', en: [119.2, 16.6], texto: 'BrahMos', tamano: 16, desde: 18.9, hasta: 22.5, v: {tamano: 11, en: [118.9, 15.9]}},  // 9:16: en el mar (pisaba FILIPINAS)
      // Plano 5 · Vietnam y EE. UU.
      modelo('gepard-39', 'VNM', [109.6, 11.7], 100, 'neutro', 23.0, 28.5, {tamano: 1.8, vk: 0.8}),
      modelo('arleigh-burke-iii', 'USA', [113.0, 13.5], 250, 'occidente', 23.4, 28.5, {tamano: 1.8, v: {tamano: 1.4, en: [111.9, 13.3]}}),
      {tipo: 'texto', en: [109.2, 12.9], texto: 'Cam Ranh', tamano: 16, desde: 23.6, hasta: 28, v: {tamano: 11, en: sobre([109.6, 11.7], 1.5, 0.5)}},
      {tipo: 'texto', en: [114.5, 14.4], texto: 'EE. UU. (ilustrativo)', tamano: 16, desde: 23.9, hasta: 28.3, v: {tamano: 11, texto: 'EE. UU.', en: [112.5, 12.24]}},  // reel: bajo la flota (encima no cabía)
      // Plano 6 · el laudo.
      {tipo: 'zona', en: [115.0, 10.5], estilo: 'objetivo', radioKm: 120, desde: 29.0, hasta: 34.2},
      {tipo: 'titulo', texto: 'Laudo de La Haya, 2016', subtitulo: 'China no lo reconoce', posicion: 'abajo', desde: 30.4, hasta: 34.6, v: {subtitulo: ''}},
    ],
    vertical: ['El mar es ancho: en 9:16 cada plano se centra en un grupo de piezas; rótulos a 11–12 px sobre cada una.', 'Sin subtítulos en los títulos.'],
    inciertos: [
      'Hipótesis ilustrativa, no una crónica: las posiciones de buques, aviones y misiles son esquemáticas (ninguna armada publica sus despliegues). Las coordenadas de los arrecifes son reales (±5 km).',
      'Fiery Cross, Subi y Mischief: bases con pista construidas por China según la Iniciativa de Transparencia Marítima de Asia (AMTI, CSIS).',
      'Segundo Thomas: el buque BRP Sierra Madre está varado allí desde 1999; no hay modelo 3D, por eso solo se marca el arrecife.',
      'FA-50: caza en servicio en Filipinas; BrahMos: misil de crucero en servicio con la Infantería de Marina filipina desde 2024 (posición esquemática).',
      'Gepard 3.9: fragatas de Vietnam; el destructor de EE. UU. es ilustrativo (patrullas de libertad de navegación, sin fecha ni lugar concretos).',
      'Laudo del 12-7-2016 (Tribunal Permanente de Arbitraje): China lo rechaza; el mapa no dibuja la línea de los nueve trazos porque no tiene un trazado oficial único.',
      '«≈ 1 000 km», «≈ 200 km», «≈ 230 km» (Scarborough): medidos sobre Natural Earth (polígonos simplificados).'],
    datos: ['Capa de zonas económicas exclusivas y de la línea de los nueve trazos con su origen y licencia.'],
    verificacion: [{dato: 'Laudo de arbitraje: 12-7-2016', fuente: 'Permanent Court of Arbitration (pca-cpa.org), caso 2013-19'},
      {dato: 'Bases chinas con pista en Fiery Cross, Subi y Mischief', fuente: 'AMTI (CSIS), Asia Maritime Transparency Initiative'},
      {dato: 'BRP Sierra Madre varado en Segundo Thomas desde 1999', fuente: 'Gobierno de Filipinas / prensa internacional'},
      {dato: 'Distancias entre arrecifes y costas', fuente: 'Medido sobre Natural Earth (public/data/paises-50m.geojson)'}],
  },
  // ───────────────────────────────────────────────────────────────────────────── 19
  {
    id: 'ferrocarril-1804-1846', numero: 19, titulo: 'El nacimiento del ferrocarril', subtitulo: '1804–1846',
    tesis: 'Tras 1815, con Francia vencida y Gran Bretaña como primera potencia industrial, el ferrocarril nace en Gales y el norte de Inglaterra, cruza a Estados Unidos y llega a los Estados alemanes; en 1846 Gran Bretaña fija por ley su ancho de vía.',
    opciones: {archivo: 0.5, capaHistorica: {estilo: 'politico'}},
    momento: 20,
    fuente: 'Fronteras de 1815: historical-basemaps',
    fuenteV: 'historical-basemaps',
    paleta: {occidente: 'Reino Unido', neutro: 'Francia', adversario: 'Estados alemanes', occidente_aliado: 'Estados Unidos', bloque: 'Ferrocarril'},
    planos: [
      {tipo: 'establecer', dur: 6, centro: [5, 50], zoom: 3.6, rumbo: 0, cuenta: '1815: tras Waterloo, el Congreso de Viena reordena Europa.',
        locucion: 'Mil ochocientos quince. Napoleón cae en Waterloo y el Congreso de Viena reordena Europa. Gran Bretaña sale como primera potencia.', v: {centro: [6, 49], zoom: 3.0}},
      {tipo: 'acercar', dur: 6, centro: [-3.37, 51.75], zoom: 8.2, hasta_centro: [-3.37, 51.75], zoom_final: 8.6, rumbo: 0,
        cuenta: '1804: la locomotora de Trevithick en Penydarren (Gales).', locucion: 'Pero todo empezó antes: en 1804, en Gales, Trevithick hace rodar la primera locomotora sobre raíles.'},
      {tipo: 'establecer', dur: 6, centro: [-1.5, 54.6], zoom: 8.6, rumbo: 0, cuenta: '1825: Stockton–Darlington.',
        locucion: 'En 1825 abre el Stockton–Darlington, con la Locomotion de Stephenson.'},
      {tipo: 'deriva', dur: 7, centro: [-2.6, 53.45], zoom: 8.6, rumbo: 0, direccion: 90, cuenta: '1829: Rainhill. 1830: Liverpool–Manchester.',
        locucion: 'En 1829 la Rocket gana las pruebas de Rainhill. Un año después abre el Liverpool–Manchester, el primer ferrocarril de pasajeros con locomotoras.'},
      {tipo: 'establecer', dur: 4, centro: [-2.2, 53.4], zoom: 5.6, rumbo: 0, cuenta: '1837–1838: Grand Junction y Londres–Birmingham.',
        locucion: 'En pocos años, las líneas unen Londres, Birmingham y Mánchester.', v: {zoom: 5.0}},
      {tipo: 'establecer', dur: 4, centro: [-2.3, 53.0], zoom: 4.9, rumbo: 15, cuenta: '1846: Bristol, Brighton, Dover, Escocia; Gauge Act.',
        locucion: 'En 1846 llegan a Bristol, Dover y Escocia, y una ley fija el ancho de vía.', v: {zoom: 4.9}},
      {tipo: 'establecer', dur: 8, centro: [-77.5, 39.5], zoom: 4.6, rumbo: 0, cuenta: 'Estados Unidos, 1830–1846.',
        locucion: 'Al otro lado del Atlántico, Estados Unidos copia y adapta: Best Friend, DeWitt Clinton, John Bull. En 1846 su red ya es la más larga.', v: {centro: [-77.5, 38.5], zoom: 4.0}},
      {tipo: 'acercar', dur: 7, centro: [11.5, 50.3], zoom: 6.2, hasta_centro: [11.6, 50.3], zoom_final: 6.5, rumbo: 0, cuenta: 'Estados alemanes: Núremberg–Fürth (1835), Leipzig–Dresde (1839).',
        locucion: 'En los Estados alemanes, el Adler une Núremberg y Fürth en 1835; en 1839, Leipzig y Dresde. Una potencia empieza a formarse sobre raíles.', v: {zoom: 5.6, zoom_final: 5.9}},
      {tipo: 'alejar', dur: 7, centro: [-35, 46], zoom: 2.8, zoom_final: 2.5, rumbo: 0, cuenta: '1846: dos redes con datos libres, un continente sin ellos.',
        locucion: 'En 1846 el ferrocarril ya ha cambiado la geografía de dos países. Y apenas empieza.', v: {centro: [-35, 44], zoom: 1.8, zoom_final: 1.6}},
    ],
    elementos: [
      {tipo: 'epoca', anio: 1815, desde: 0},
      {tipo: 'titulo', texto: 'El nacimiento del ferrocarril', subtitulo: '1804–1846', desde: 0.4, hasta: 5.6, v: {subtitulo: ''}},
      ...fechas([[0.4, 6, '1815'], [6, 12, '1804'], [12, 18, '1825'], [18, 25, '1829–1830'], [25, 29, '1838'], [29, 33, '1846'], [33, 41, '1830–1846'], [41, 48, '1835–1839'], [48, 55, '1846']]),
      {tipo: 'leyenda', desde: 1.2, hasta: 6},
      {tipo: 'pais', pais: 'Reino Unido', epoca: 1815, color: 'occidente', bando: 'Reino Unido', desde: 1.0, hasta: 6},
      {tipo: 'pais', pais: 'Francia', epoca: 1815, color: 'neutro', bando: 'Francia', desde: 1.3, hasta: 6},
      ...paises(['Prusia', 'Baviera', 'Sajonia', 'Hannover', 'Wurtemberg', 'Baden'], 'adversario', 1.6, {epoca: 1815, bando: 'Estados alemanes', hasta: 6}, 0.06),
      {tipo: 'texto', en: [16.37, 48.21], texto: 'Congreso de Viena · 1815', tamano: 18, desde: 2.0, hasta: 6, v: {tamano: 12}},
      {tipo: 'pin', en: [4.41, 50.68], texto: 'Waterloo', color: 'bloque', estilo: 'punto', desde: 2.4, hasta: 6, solo: 'h'},
      // 1804 · Penydarren (Merthyr Tydfil): tranvía de placas.
      {tipo: 'pin', en: [-3.37, 51.75], texto: 'Penydarren', color: 'bloque', estilo: 'punto', desde: 6.4, hasta: 12},
      {tipo: 'modelo', modelo: 'loco-penydarren-1804', anio: 1804, en: [-3.30, 51.70], rumbo: 200, color: 'occidente', tamano: 2.2, desde: 6.8, hasta: 12, v: {tamano: 1.3}},
      {tipo: 'texto', en: [-3.37, 51.62], texto: '21 feb. 1804 · Trevithick', tamano: 18, desde: 7.2, hasta: 12, v: {tamano: 12}},
      // 1825 · Stockton–Darlington.
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1825}, color: '#3B2416', opacidad: 1, estilo: {grosor: 4}, revela: 2, direccion: 90, desde: 12.2, hasta: 18},
      {tipo: 'modelo', modelo: 'loco-locomotion-1825', anio: 1825, en: [-1.43, 54.62], rumbo: 120, color: 'occidente', tamano: 2.2, desde: 12.8, hasta: 18, v: {tamano: 1.3}},
      {tipo: 'modelo', modelo: 'puente-skerne-1825', anio: 1825, en: [-1.548, 54.53], rumbo: 30, color: 'occidente', tamano: 0.9, desde: 13.4, hasta: 18, v: {tamano: 0.9}},
      {tipo: 'texto', en: [-1.45, 54.43], texto: '27 sept. 1825', tamano: 18, desde: 13.2, hasta: 18, v: {tamano: 12}},
      // 1829–1830 · Rainhill y Liverpool–Manchester.
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1830}, color: '#3B2416', opacidad: 1, estilo: {grosor: 4}, revela: 2, direccion: 90, desde: 18.2, hasta: 25},
      {tipo: 'modelo', modelo: 'loco-rocket-1829', anio: 1829, en: [-2.79, 53.47], rumbo: 100, color: 'occidente', tamano: 2.8, desde: 18.6, hasta: 25, v: {tamano: 1.2}},
      {tipo: 'texto', en: [-2.79, 53.36], texto: 'Rainhill · oct. 1829', tamano: 16, desde: 19.0, hasta: 25, v: {tamano: 11}},
      {tipo: 'modelo', modelo: 'viaducto-sankey-1830', anio: 1830, en: [-2.651, 53.447], rumbo: 95, color: 'occidente', tamano: 0.8, desde: 20.4, hasta: 25, v: {tamano: 1.0}},
      {tipo: 'modelo', modelo: 'estacion-liverpool-road-1830', anio: 1830, en: [-2.255, 53.477], rumbo: 0, color: 'occidente', tamano: 0.9, desde: 21.0, hasta: 25, v: {tamano: 0.9}},
      {tipo: 'texto', en: [-2.40, 53.55], texto: 'Liverpool–Mánchester · 15 sept. 1830', tamano: 16, desde: 21.4, hasta: 25, v: {tamano: 11, texto: '15 sept. 1830'}},
      // 1838–1846 · la red británica.
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1838, categorias: ['GBR']}, color: '#3B2416', opacidad: 1, estilo: {grosor: 3}, revela: 2, direccion: 180, desde: 25.2, hasta: 29},
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1846, categorias: ['GBR']}, color: '#3B2416', opacidad: 1, estilo: {grosor: 3}, revela: 2, direccion: 180, desde: 29, hasta: 33},
      {tipo: 'texto', en: [-6.2, 51.4], texto: 'Gauge Act · 18 ago. 1846: 4 ft 8½ in', tamano: 16, desde: 29.6, hasta: 33, v: {tamano: 11, texto: 'Gauge Act · 1846', en: [-2.2, 50.4]}},
      // 1830–1846 · Estados Unidos.
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1835, categorias: ['USA']}, color: '#3B2416', opacidad: 1, estilo: {grosor: 2.5}, revela: 1.6, direccion: 270, desde: 33.2, hasta: 36},
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1840, categorias: ['USA']}, color: '#3B2416', opacidad: 1, estilo: {grosor: 2.5}, revela: 1.6, direccion: 270, desde: 36, hasta: 38.5},
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1846, categorias: ['USA']}, color: '#3B2416', opacidad: 1, estilo: {grosor: 2.5}, revela: 1.6, direccion: 270, desde: 38.5, hasta: 41},
      {tipo: 'pais', pais: 'Estados Unidos', epoca: 1815, color: 'occidente_aliado', bando: 'Estados Unidos', opacidad: 0.25, desde: 33.0, hasta: 41},
      {tipo: 'modelo', modelo: 'loco-best-friend-1830', anio: 1830, en: [-79.93, 32.78], rumbo: 290, color: 'occidente_aliado', tamano: 1.6, desde: 33.6, hasta: 41, v: {tamano: 1.0}},
      {tipo: 'modelo', modelo: 'loco-dewitt-clinton-1831', anio: 1831, en: [-73.9, 42.75], rumbo: 290, color: 'occidente_aliado', tamano: 1.6, desde: 34.2, hasta: 41, v: {tamano: 1.0}},
      {tipo: 'modelo', modelo: 'loco-john-bull-1831', anio: 1833, en: [-74.5, 40.3], rumbo: 230, color: 'occidente_aliado', tamano: 1.6, desde: 34.8, hasta: 41, v: {tamano: 1.0}},
      {tipo: 'modelo', modelo: 'viaducto-thomas-1835', anio: 1835, en: [-76.712, 39.222], rumbo: 60, color: 'occidente_aliado', tamano: 1.4, desde: 35.6, hasta: 41, v: {tamano: 0.8}},
      // 1835–1839 · Estados alemanes: sin trazado libre con fecha, solo los puntos.
      ...paises(['Baviera', 'Sajonia', 'Prusia'], 'adversario', 41.2, {epoca: 1815, bando: 'Estados alemanes', hasta: 48, opacidad: 0.35}, 0.1),
      {tipo: 'pin', en: [11.08, 49.45], texto: 'Núremberg–Fürth · 7 dic. 1835', color: 'bloque', estilo: 'punto', desde: 41.6, hasta: 48},
      {tipo: 'modelo', modelo: 'loco-adler-1835', anio: 1835, en: [10.6, 49.7], rumbo: 250, color: 'adversario', tamano: 1.8, desde: 42.0, hasta: 48, v: {tamano: 1.1}},
      {tipo: 'pin', en: [12.37, 51.34], texto: 'Leipzig–Dresde · 1839', color: 'bloque', estilo: 'punto', desde: 43.0, hasta: 48},
      {tipo: 'texto', en: [11.6, 48.6], texto: 'Sin trazado libre: solo las ciudades', tamano: 14, desde: 43.6, hasta: 48, v: {tamano: 10}},
      // 1846 · cierre.
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1846}, color: '#3B2416', opacidad: 1, estilo: {grosor: 2.5}, revela: 0, desde: 48, hasta: 55},
      {tipo: 'titulo', texto: '1846', subtitulo: 'Gran Bretaña fija su ancho de vía por ley', posicion: 'abajo', desde: 49.5, hasta: 54.6, v: {subtitulo: ''}},
    ],
    vertical: ['Cada plano se centra en una línea o una ciudad; rótulos a 11–12 px. Gran Bretaña es vertical y cabe en 9:16.'],
    inciertos: [
      'Fronteras: la instantánea de 1815 (historical-basemaps) se usa para todo 1815–1846; no muestra la independencia de Bélgica (1830–1839).',
      'Líneas británicas: geometría de la red de 1851 (camino más corto entre estaciones de paso); la fecha es la de apertura completa de cada línea. Leeds–Selby (1834) y Lancaster–Carlisle (1846) no se dibujan: la red de 1851 tiene huecos en su trazado.',
      'EE. UU.: Atack da el año exacto solo en parte de los tramos; el resto, «en servicio hacia» (tramos de 5 años).',
      'Estados alemanes y Francia: no hay SIG libre fechado de sus primeras líneas; no se dibujan (docs/ferrocarriles/FUENTES.md).',
      'Piezas 3D: proporciones medidas sobre las fotos de referencia citadas (±10 %); John Bull se muestra como en el Smithsonian, con el avantrén de 1833.'],
    datos: ['SIG libre fechado de los ferrocarriles de los Estados alemanes y de Francia (1835–1850).'],
    verificacion: [{dato: 'Railway Regulation (Gauge) Act 1846: 18-8-1846', fuente: 'legislation.gov.uk (9 & 10 Vict c. 57)'},
      {dato: 'Penydarren, 21-2-1804; Stockton–Darlington, 27-9-1825; Rainhill, oct. 1829; Liverpool–Manchester, 15-9-1830', fuente: 'Science Museum Group / National Railway Museum'},
      {dato: 'Núremberg–Fürth, 7-12-1835 (Adler)', fuente: 'DB Museum Núremberg'},
      {dato: 'Red de EE. UU. por año', fuente: 'J. Atack, Historical GIS database of U.S. Railroads (Vanderbilt)'},
      {dato: 'Red británica (geometría)', fuente: 'UK Data Service ReShare 852991 (CC BY)'}],
  },
  // ───────────────────────────────────────────────────────────────────────────── 20
  {
    id: 'ferrocarril-1825-hoy', numero: 20, titulo: 'El ferrocarril de 1825 a hoy', subtitulo: 'Dos siglos sobre raíles',
    tesis: 'De la primera línea pública en Inglaterra a la alta velocidad china: el ferrocarril cruzó continentes en el siglo XIX y volvió a reinventarse con la alta velocidad desde 1964.',
    opciones: {archivo: 0.35},
    momento: 18,
    fuente: 'Fronteras: historical-basemaps / Natural Earth',
    fuenteV: 'historical-basemaps / Natural Earth',
    paleta: {occidente: 'Reino Unido', adversario: 'Estados alemanes', occidente_aliado: 'Estados Unidos', bloque: 'Ferrocarril'},
    planos: [
      {tipo: 'establecer', dur: 7, centro: [-2.3, 53.2], zoom: 5.3, rumbo: 0, cuenta: '1825–1846: Gran Bretaña tiende la primera red.',
        locucion: 'Entre 1825 y 1846, Gran Bretaña tiende la primera red de ferrocarriles del mundo.', v: {zoom: 4.9}},
      {tipo: 'acercar', dur: 6, centro: [12.2, 50.6], zoom: 6.4, hasta_centro: [12.2, 50.6], zoom_final: 6.8, rumbo: 0, cuenta: '1851: el viaducto del Göltzschtal (Sajonia).',
        locucion: 'En 1851, Sajonia termina el mayor puente de ladrillo del mundo, el viaducto del Göltzschtal.'},
      {tipo: 'establecer', dur: 5, centro: [-96, 39], zoom: 3.5, rumbo: 0, cuenta: 'EE. UU., 1850–1869: 1869, Promontory Summit.',
        locucion: 'En Estados Unidos la red cruza el continente: el 10 de mayo de 1869 se une el primer transcontinental en Promontory Summit.', v: {zoom: 2.7}},
      {tipo: 'establecer', dur: 5, centro: [-95, 39], zoom: 2.9, rumbo: 15, cuenta: 'EE. UU., 1880–1911: la red más densa del mundo.',
        locucion: 'Hacia 1911 la red cubre todo el país.', v: {zoom: 2.3}},
      {tipo: 'establecer', dur: 6, centro: [120, 52], zoom: 3.3, rumbo: 0, cuenta: '1916: el Transiberiano completa su ruta por Rusia.',
        locucion: 'En 1916 el puente del Amur en Jabárovsk completa el Transiberiano por territorio ruso.', v: {zoom: 2.8}},
      {tipo: 'establecer', dur: 6, centro: [137.5, 35.3], zoom: 6.2, rumbo: 0, cuenta: '1964: Tōkaidō Shinkansen.',
        locucion: 'El 1 de octubre de 1964 Japón inaugura el Shinkansen entre Tokio y Osaka: nace la alta velocidad.', v: {zoom: 5.6}},
      {tipo: 'establecer', dur: 6, centro: [3.6, 47.3], zoom: 6.0, rumbo: 0, cuenta: '1981: TGV París–Lyon.',
        locucion: 'En 1981 Francia abre el TGV entre París y Lyon.', v: {zoom: 5.4}},
      {tipo: 'establecer', dur: 6, centro: [116.8, 39.5], zoom: 7.0, rumbo: 0, cuenta: '2008: Pekín–Tianjin.',
        locucion: 'En 2008 China abre la línea Pekín–Tianjin, la primera de su red de alta velocidad.', v: {zoom: 6.4}},
      {tipo: 'alejar', dur: 7, centro: [40, 30], zoom: 1.9, zoom_final: 1.7, rumbo: 0, cuenta: 'Hoy: la red ferroviaria mundial.',
        locucion: 'Hoy los raíles cubren todos los continentes habitados.', v: {zoom: 1.2, zoom_final: 1.1}},
    ],
    elementos: [
      {tipo: 'epoca', anio: 1846, fronteras: 1815, desde: 0},
      {tipo: 'titulo', texto: 'El ferrocarril de 1825 a hoy', subtitulo: 'Dos siglos sobre raíles', desde: 0.4, hasta: 6.6, v: {subtitulo: ''}},
      {tipo: 'leyenda', desde: 1.0},
      ...fechas([[0.4, 7, '1825–1846'], [7, 13, '1851'], [13, 18, '1850–1869'], [18, 23, '1880–1911'], [23, 29, '1916'], [29, 35, '1964'], [35, 41, '1981'], [41, 47, '2008'], [47, 54, 'HOY']]),
      {tipo: 'capa', capa: 'ferrocarriles-1825-1846', filtro: {hasta: 1846, categorias: ['GBR']}, color: '#3B2416', opacidad: 1, estilo: {grosor: 3}, revela: 3, direccion: 180, desde: 0.8, hasta: 7},
      {tipo: 'modelo', modelo: 'loco-rocket-1829', anio: 1830, en: [-2.79, 53.47], rumbo: 100, color: 'occidente', tamano: 2.2, desde: 2.0, hasta: 7, v: {tamano: 1.3}},
      {tipo: 'epoca', anio: 1851, fronteras: 1815, desde: 7},
      {tipo: 'modelo', modelo: 'viaducto-goltzschtal-1851', anio: 1851, en: [12.24, 50.62], rumbo: 20, color: 'adversario', tamano: 1.6, desde: 7.6, hasta: 13, v: {tamano: 1.0}},
      {tipo: 'texto', en: [12.24, 50.35], texto: 'Göltzschtal · 1851', tamano: 18, desde: 8.0, hasta: 13, v: {tamano: 12}},
      {tipo: 'epoca', anio: 1869, fronteras: 1880, desde: 13},
      {tipo: 'capa', capa: 'ferrocarriles-eeuu-1826-1911', filtro: {hasta: 1850}, color: '#3B2416', opacidad: 1, estilo: {grosor: 1.6}, revela: 1.2, direccion: 270, desde: 13.2, hasta: 15},
      {tipo: 'capa', capa: 'ferrocarriles-eeuu-1826-1911', filtro: {hasta: 1860}, color: '#3B2416', opacidad: 1, estilo: {grosor: 1.6}, revela: 1.2, direccion: 270, desde: 15, hasta: 17},
      {tipo: 'capa', capa: 'ferrocarriles-eeuu-1826-1911', filtro: {hasta: 1869}, color: '#3B2416', opacidad: 1, estilo: {grosor: 1.6}, revela: 1.2, direccion: 270, desde: 17, hasta: 18},
      {tipo: 'pin', en: [-112.551, 41.618], texto: 'Promontory Summit · 10 may. 1869', color: 'bloque', estilo: 'pulso', desde: 16.4, hasta: 18.6},
      {tipo: 'epoca', anio: 1911, fronteras: 1914, desde: 18},
      {tipo: 'capa', capa: 'ferrocarriles-eeuu-1826-1911', filtro: {hasta: 1890}, color: '#3B2416', opacidad: 1, estilo: {grosor: 1.4}, revela: 1.2, direccion: 270, desde: 18, hasta: 20.5},
      {tipo: 'capa', capa: 'ferrocarriles-eeuu-1826-1911', filtro: {hasta: 1911}, color: '#3B2416', opacidad: 1, estilo: {grosor: 1.4}, revela: 1.2, direccion: 270, desde: 20.5, hasta: 23},
      {tipo: 'epoca', anio: 1916, fronteras: 1914, desde: 23},
      {tipo: 'pin', en: [135.04, 48.52], texto: 'Jabárovsk · puente del Amur, 5 oct. 1916', color: 'bloque', estilo: 'pulso', desde: 23.6, hasta: 29},
      {tipo: 'texto', en: [104, 47.5], texto: 'Sin trazado libre fechado: solo el hito', tamano: 14, desde: 24.4, hasta: 29, v: {tamano: 10}},
      {tipo: 'epoca', anio: 1964, fronteras: 1960, desde: 29},
      {tipo: 'pin', en: [139.767, 35.681], texto: 'Tokio', color: 'bloque', estilo: 'punto', desde: 29.6, hasta: 35},
      {tipo: 'pin', en: [135.5, 34.733], texto: 'Shin-Ōsaka', color: 'bloque', estilo: 'punto', desde: 29.9, hasta: 35},
      {tipo: 'texto', en: [137.6, 34.1], texto: 'Tōkaidō Shinkansen · 1 oct. 1964', tamano: 18, desde: 30.4, hasta: 35, v: {tamano: 12}},
      {tipo: 'epoca', anio: 1981, fronteras: 1960, desde: 35},
      {tipo: 'pin', en: [2.373, 48.845], texto: 'París', color: 'bloque', estilo: 'punto', desde: 35.6, hasta: 41},
      {tipo: 'pin', en: [4.826, 45.761], texto: 'Lyon', color: 'bloque', estilo: 'punto', desde: 35.9, hasta: 41},
      {tipo: 'texto', en: [5.6, 47.3], texto: 'TGV Sud-Est · 27 sept. 1981', tamano: 18, desde: 36.4, hasta: 41, v: {tamano: 12}},
      {tipo: 'epoca', anio: 2008, desde: 41},
      {tipo: 'pin', en: [116.379, 39.865], texto: 'Pekín', color: 'bloque', estilo: 'punto', desde: 41.6, hasta: 47},
      {tipo: 'pin', en: [117.21, 39.136], texto: 'Tianjin', color: 'bloque', estilo: 'punto', desde: 41.9, hasta: 47},
      {tipo: 'texto', en: [116.8, 38.6], texto: 'Pekín–Tianjin · 1 ago. 2008', tamano: 18, desde: 42.4, hasta: 47, v: {tamano: 12}},
      {tipo: 'epoca', anio: 2026, desde: 47},
      {tipo: 'capa', capa: 'ferrocarriles', color: '#3B2416', opacidad: 0.9, estilo: {grosor: 1.2}, revela: 2.5, direccion: 90, desde: 47.2},
      {tipo: 'titulo', texto: 'Hoy', subtitulo: 'La red ferroviaria mundial (Natural Earth)', posicion: 'abajo', desde: 49, hasta: 53.6, v: {subtitulo: ''}},
    ],
    vertical: ['Planos centrados en cada hito; rótulos a 11–12 px.'],
    inciertos: [
      'Fronteras: 1846 y 1851 con la instantánea de 1815; 1869 con la de 1880; 1911–1916 con la de 1914; 1964 y 1981 con la de 1960 (historical-basemaps).',
      'Líneas dibujadas solo donde hay datos libres fechados: Gran Bretaña 1825–1846 (red de 1851, UK Data Service 852991, CC BY) y EE. UU. 1826–1911 (J. Atack). Las instantáneas británicas de 1861 y 1881 tienen licencia de usuario final (UKDA EUL), no libre.',
      'Transiberiano, Shinkansen, TGV y Pekín–Tianjin: sin trazado libre fechado accesible (OpenStreetMap, ODbL, no respondió); solo los hitos y sus extremos.',
      'Transiberiano: 5-10-1916 es la fecha de apertura del puente de Jabárovsk que dan las fuentes consultadas; no aclaran el calendario (juliano o gregoriano).',
      'Hoy: Natural Earth 10m railroads (dominio público), red principal; no es exhaustiva.'],
    datos: ['SIG libre fechado de las redes europeas (Francia, Alemania, Rusia) y de Asia; trazados de alta velocidad de OSM con fecha de apertura.'],
    verificacion: [{dato: 'Promontory Summit: 10-5-1869', fuente: 'National Park Service (Golden Spike NHP)'},
      {dato: 'Puente de Jabárovsk: 5-10-1916', fuente: 'Structurae / Khabarovsk Bridge'},
      {dato: 'Tōkaidō Shinkansen: 1-10-1964', fuente: 'JR Central'}, {dato: 'TGV Sud-Est: 27-9-1981', fuente: 'SNCF'},
      {dato: 'Pekín–Tianjin: 1-8-2008', fuente: 'China State Railway Group'},
      {dato: 'Red de EE. UU. por año', fuente: 'J. Atack, Historical GIS database of U.S. Railroads (Vanderbilt)'}],
  },
];
