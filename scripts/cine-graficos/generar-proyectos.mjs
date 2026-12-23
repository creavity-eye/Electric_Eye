// Proyectos de muestra de los gráficos de cine (directives/estilo-cine-realista.md, reglas 9, 10 y 12): títulos de paso,
// rótulos con línea guía en codo y cifras con doble unidad, aplicados a
//   · la receta «Carga de Necoclí a la ISS» (public/plantillas-chat.json, carga-estacion), y
//   · la plantilla de combate «ataque» (scripts/plantillas/proyectos/ataque.*).
// Escribe scripts/cine-graficos/proyectos/<id>.<formato>[.antes].json (ES; las traducciones EN van en cada elemento:
// la captura y la prueba los pasan a inglés con localizar()). «antes» = el mismo proyecto sin los gráficos nuevos.
// Uso: node scripts/cine-graficos/generar-proyectos.mjs
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {completar} from '../../servidor/mcp.mjs';
import {planMision} from '../../servidor/regreso-propulsor.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SAL = join(RAIZ, 'scripts', 'cine-graficos', 'proyectos');
mkdirSync(SAL, {recursive: true});
const leer = (r) => JSON.parse(readFileSync(join(RAIZ, r), 'utf8'));
const tr = (es, en, campo = 'texto') => ({[campo]: es, traducciones: {es: {[campo]: es}, en: {[campo]: en}}});
const paso = (id, desde, hasta, es, en, etapa = 'paso') => ({id, tipo: 'titulo', nombre: `Paso: ${es}`, ...tr(es, en), subtitulo: '',
  posicion: 'arriba', lectura: 'paso', etapa, desde, hasta, fundido: 0.35, oculto: false});
const guia = (id, desde, hasta, en, es, enTxt, extra = {}) => ({id, tipo: 'texto', nombre: `Guía: ${es}`, en, ...tr(es, enTxt),
  guia: 'codo', tamano: 26, color: '#FFFFFF', mayusculas: true, cursiva: false, espaciado: 0.04, desde, hasta, fundido: 0.3,
  oculto: false, lectura: 'rotulo', ...extra});
const cifra = (id, desde, hasta, valor, unidad, es, en, fuente, posicion = 'derecha') => ({id, tipo: 'cifra', nombre: `Cifra: ${es}`,
  valor, unidad, prefijo: '', sufijo: '', ...tr(es, en, 'etiqueta'), decimales: 0, posicion, crece: 1.2, color: '#E0A526',
  fuente, desde, hasta, fundido: 0.4, oculto: false, lectura: 'cartela'});
const guardar = (nombre, p) => writeFileSync(join(SAL, `${nombre}.json`), `${JSON.stringify(p, null, 1)}\n`);

// ── Plantilla de combate: «La salva» (Irán contra Israel) ────────────────────────────────────────────────────────────
for (const f of ['16x9', '9x16']) {
  const base = leer(`scripts/plantillas/proyectos/ataque.${f}.json`);
  guardar(`ataque.${f}.antes`, base);
  const p = structuredClone(base);
  p.nombre = 'La salva · gráficos de cine';
  const el = p.elementos;
  // Cada elemento se busca por lo que es (no por su id: scripts/plantillas/prueba.mjs los crea al azar en cada pasada).
  const uno = (que, cumple) => {
    const x = el.filter(cumple);
    if (x.length !== 1) throw new Error(`ataque.${f}: ${x.length} elementos «${que}» en la plantilla (esperado 1)`);
    return x[0];
  };
  const titulo = uno('título', (e) => e.tipo === 'titulo' && e.lectura === 'titulo');
  titulo.hasta = 3.45; // deja sitio al PASO 1 en el plano siguiente (los dos van arriba al centro)
  Object.assign(titulo, {traducciones: {es: {texto: 'La salva', subtitulo: 'Irán contra Israel'}, en: {texto: 'The salvo', subtitulo: 'Iran against Israel'}}});
  const lanzador = uno('lanzador de la Cúpula', (e) => e.tipo === 'pin' && /^Cúpula de Hierro \(lanzador/.test(e.nombre ?? ''));
  const arrow = uno('lanzador de Arrow 3', (e) => e.tipo === 'pin' && /^Arrow 3/.test(e.nombre ?? ''));
  // El rótulo plano «Cúpula de Hierro» pasa a rótulo con guía en codo apuntando al lanzador (pieza 3D).
  const cupula = el.indexOf(uno('rótulo Cúpula de Hierro', (e) => e.tipo === 'texto' && e.texto === 'Cúpula de Hierro'));
  el.splice(cupula, 1, guia(el[cupula].id, 9.15, 12.4, [34.66, 31.82], 'Cúpula de Hierro', 'Iron Dome', {ancla: lanzador.id}));
  // El cierre con la cifra nombra su sistema en los dos idiomas (23-12: con el lanzador de Arrow 3 en cuadro, «Alcance: ≈ 4–70 km»
  // a secas era el alcance de Arrow 3; servidor/datos/cifras-verificadas.json, «sistema»; scripts/prueba-cifra-atribuida.mjs).
  const CIERRE_EN = {'Cúpula de Hierro: ≈ 4–70 km': 'Iron Dome: ≈ 4–70 km'};
  const cta = uno('cierre', (e) => e.tipo === 'titulo' && e.lectura === 'cta');
  if (!CIERRE_EN[cta.texto]) throw new Error(`ataque.${f}: el cierre «${cta.texto}» no tiene su traducción en CIERRE_EN`);
  cta.traducciones = {es: {texto: cta.texto, subtitulo: ''}, en: {texto: CIERRE_EN[cta.texto], subtitulo: ''}};
  const rango = uno('distancia medida', (e) => e.tipo === 'texto' && /^≈\s*[\d\s ]+km$/.test(e.texto ?? ''));
  rango.traducciones = {es: {texto: rango.texto}, en: {texto: rango.texto}};
  el.push(
    paso('cg-paso-1', 3.55, 6.45, 'Misiles balísticos', 'Ballistic missiles'),
    // Alcance del Kheibar Shekan: 1 450 km (CSIS Missile Threat, ficha «Kheibar Shekan», 2024).
    cifra('cg-cifra-1', 6.6, 8.95, 1450, 'km', 'Alcance del Kheibar Shekan', 'Kheibar Shekan range', 'CSIS Missile Threat'),
    paso('cg-paso-2', 9.05, 11.45, 'Interceptación', 'Interception'),
    guia('cg-guia-arrow', 11.65, 14.9, [34.95, 31.55], 'Arrow 3', 'Arrow 3', {ancla: arrow.id}),
  );
  p.fuente = `${p.fuente ?? ''}${p.fuente ? ' · ' : ''}CSIS Missile Threat`;
  guardar(`ataque.${f}`, p);
}

// ── Receta «Carga de Necoclí a la ISS» ───────────────────────────────────────────────────────────────────────────────
const ORIGEN = [-76.787, 8.445]; // ~330 m tierra adentro: la losa (150 m + talud) no pisa el golfo (crítico 11-11)
for (const f of ['16x9', '9x16']) {
  const vertical = f === '9x16';
  const ctx = {p: {camara: [], estilo: 'atlas', opciones: {idioma: 'es'}}, avisos: [], creditos: [], notas: []};
  const lanz = await completar({tipo: 'lanzamiento', modelo: 'starship', origen: ORIGEN, regreso: 'torre', desde: 0.5,
    orbita: {objetivo: 'iss', carga: 'Carga desde Necoclí', duracion: 30}}, ctx);
  lanz.id = 'cg-mision';
  const dz = vertical ? -0.4 : 0;
  const toma = (t, extra) => ({id: `c${String(t).replace('.', '_')}`, t, centro: ORIGEN, rumbo: -20, inclinacion: 45, curva: 'lineal', vuelo: false, ...extra});
  const camara = [
    // Apertura rasante (78°, Keyframe.rasante: cielo y horizonte del estilo) mirando al sur: pila y torre delante, el pueblo de Necoclí y la costa del golfo detrás, sol de hora
    // dorada desde el oeste (crítico 11-11, t=0: cámara alta y cuadro todo bosque).
    toma(0, {zoom: 16.5 + dz, seguir: 'starship', plano: 'seguir_vehiculo', rumbo: 175, inclinacion: 78, rasante: true}), toma(4.99, {zoom: 15.2 + dz, seguir: 'starship', rumbo: 168, inclinacion: 76}),
    // Crítica del usuario (12-11, «el cohete crece de pronto» y «cortes feos»): como en las transmisiones de SpaceX, cada
    // corte cae en una acción (la pila deja la torre, la separación, el propulsor da la vuelta, el encendido de aterrizaje),
    // gira la cámara 30–60° sin cruzar el eje (antes saltaba 158° en t = 5 s) y ningún plano cambia la escala de golpe
    // (antes, en t = 9,5 s, del z13,6 al z9,2: el agrandamiento de lectura ×21 de un fotograma a otro). Dentro de cada
    // plano la cámara se aleja o se acerca de forma continua (curva «suave») y el tamaño en pantalla lo da ella:
    // scripts/prueba-escala-cohete.mjs mide el tamaño del vehículo seguido fotograma a fotograma.
    // Ascenso: un solo plano de seguimiento que se abre mientras la pila sube (de 15 a 12,6), cabeceo a 48° antes de 2 km.
    toma(5, {zoom: 15.0 + dz, seguir: 'starship', corte: true, rumbo: 130, inclinacion: 58, curva: 'suave'}),
    toma(7.6, {zoom: 14.3 + dz, seguir: 'starship', rumbo: 124, inclinacion: 48, curva: 'suave'}),
    // Corte en acción a 9,5 s (entra la cifra de altura): la subida de 8,5 s dejaba la mediana de plano del mapa en 5,75 s
    // (objetivo 3–5 s, referente 4 s) al alargarse el ascenso (13-11). Misma escala a los dos lados (13,75), giro de 30°.
    toma(9.49, {zoom: 13.75 + dz, seguir: 'starship', rumbo: 120, inclinacion: 48, curva: 'suave'}),
    toma(9.5, {zoom: 13.75 + dz, seguir: 'starship', corte: true, rumbo: 150, inclinacion: 54, curva: 'suave'}),
    toma(13.49, {zoom: 12.6 + dz, seguir: 'starship', rumbo: 140, inclinacion: 50, curva: 'suave'}),
    // Hacia la separación en caliente (corte en acción, 38° de giro).
    toma(13.5, {zoom: 12.5 + dz, seguir: 'starship', corte: true, rumbo: 75, inclinacion: 48}), toma(17.49, {zoom: 12.3 + dz, seguir: 'starship', rumbo: 68, inclinacion: 48}),
    // Separación: corte al Super Heavy, que gira y enciende la vuelta (boostback).
    toma(17.5, {zoom: 12.4 + dz, seguir: 'propulsor', corte: true, rumbo: 110, inclinacion: 48}), toma(23.99, {zoom: 12.6 + dz, seguir: 'propulsor', rumbo: 120, inclinacion: 48}),
    // Caída de vuelta a la plataforma y encendido de aterrizaje: el agrandamiento de lectura del propulsor se apaga
    // (pesoLlegada, T+6:23 → 6:32) mientras la cámara se acerca a él (z13,1 → z16): no encoge en pantalla.
    toma(24, {zoom: 12.7 + dz, seguir: 'propulsor', corte: true, rumbo: 160, inclinacion: 48}),
    // Caída (modelo físico de arrastre, 12-11): de 32 km a 2,3 km en ~2 s de vídeo; la cámara se acerca con el propulsor
    // mientras se apaga el agrandamiento de lectura, así no encoge en pantalla.
    toma(26, {zoom: 13.0 + dz, seguir: 'propulsor', rumbo: 165, inclinacion: 48}),
    toma(27.3, {zoom: 16.1 + dz, seguir: 'propulsor', rumbo: 168, inclinacion: 48}),
    toma(27.99, {zoom: 16.5 + dz, seguir: 'propulsor', rumbo: 170, inclinacion: 48}),
    // Llegada y captura en UN plano con la torre y la mesa en cuadro desde captura − 3,5 s (regla dura 7): seguimiento a
    // medio camino de la torre (conTorre 0,5), mirando por la trayectoria de vuelta, acercándose a ritmo constante hasta
    // el primer plano de la torre (≥ 45 % del alto, como el plano fijo de la torre del IFT-5).
    toma(28, {zoom: 13.9, seguir: 'propulsor', corte: true, conTorre: 0.5, rumbo: 205, inclinacion: 48}),
    toma(30.5, {zoom: 17.0, seguir: 'propulsor', rumbo: 209, inclinacion: 58}),
    toma(31.9, {zoom: 17.05, seguir: 'propulsor', rumbo: 210, inclinacion: 60, curva: 'suave'}),
    toma(33.5, {zoom: 17.3, seguir: 'propulsor', rumbo: 213, inclinacion: 62, curva: 'suave'}),
    toma(37.9, {zoom: 17.3, seguir: 'propulsor', rumbo: 214, inclinacion: 62, curva: 'suave'}),
    // 13-11: +7,5 s para la subida al espacio (el mapa se aleja de la torre y la vista 3D vuela a la nave hasta el SECO).
    toma(76, {zoom: 17.3, seguir: 'propulsor', rumbo: 214, inclinacion: 62}),
  ];
  // Contacto del acoplamiento y duración: el vídeo acaba con ≥ 3 s acoplados (plano de cierre), no 1 s después.
  const s0 = lanz.desde + planMision(lanz.fases).en.orbita - 0.5;
  const contacto = s0 + 0.86 * 30;
  const duracion = Math.max(66, Math.ceil(contacto + 3.5));
  const base = {version: 1, id: `cg-necocli-iss-${f}`, creado: '2026-11-10T00:00:00.000Z', nombre: 'De Necoclí a la ISS',
    ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30, duracion, estilo: 'atlas',
    opciones: {relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: true, modelos3d: true,
      ciudadHoraDorada: true, // hora dorada: el calor lo pone el sol 3D y la película respeta las piezas (src/luz-piezas3d.ts)
      ciudades: true, rios: false, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45, desenfoque: 0.05, etalonaje: 0, idioma: 'es'},
    fuente: 'Perfil típico: SpaceX (vuelos de prueba de Starship), NASA (encuentro y acoplamiento con la ISS; HLS) e IDSS · sitio hipotético',
    esquema: 2, camara,
    elementos: [lanz, {id: 'cg-titulo', tipo: 'titulo', nombre: 'Título', texto: 'De Necoclí a la ISS', subtitulo: 'Starship · concepto',
      traducciones: {es: {texto: 'De Necoclí a la ISS', subtitulo: 'Starship · concepto'}, en: {texto: 'From Necoclí to the ISS', subtitulo: 'Starship · concept'}},
      posicion: 'arriba', lectura: 'titulo', desde: 0.2, hasta: 4.6, fundido: 0.4, oculto: false}]};
  guardar(`necocli-iss.${f}.antes`, base);
  const p = structuredClone(base);
  p.elementos.push(
    paso('cg-paso-1', 5.1, 8.9, 'Despegue', 'Liftoff'),
    // Sin guía «Plataforma hipotética»: anclada a la misión apuntaba al penacho, no a la mesa (crítico 11-11, t=7); el
    // carácter hipotético ya va en la línea de fuente.
    // Altura de Starship (Super Heavy + nave): 121,3 m (SpaceX, «Starship», 2025).
    cifra('cg-cifra-altura', 9.6, 13.4, 121, 'm', 'Altura de Starship', 'Starship height', 'SpaceX', vertical ? 'centro' : 'derecha'),
    paso('cg-paso-2', 13.6, 17.4, 'Separación en caliente', 'Hot staging'),
    paso('cg-paso-3', 17.6, 21.5, 'Regreso del propulsor', 'Booster return'),
    // Sin guía «Captura en la torre»: la placa del propulsor («SUPER HEAVY · CAPTURADO») y el hito ya la nombran pegados al
    // objeto; la guía en cursiva con línea larga flotaba lejos de la torre (crítico del 11-11).
    // «Órbita» entra cuando la vista espacial ya tapó el mapa (12-11: a 34,2 s salía sobre la torre con el propulsor recién
    // capturado; el plano de la captura sigue hasta ~37,7 s).
    // 13-11: el paso 4 cubre la subida al espacio (relevo del mapa a los 38 s, vuelo a la nave y SECO a los 46 s).
    paso('cg-paso-4', 38.9, 42.8, 'Ascenso a la órbita', 'Climb to orbit'),
    // Velocidad orbital: UNA cifra en todo el vídeo (auditoría del 13-11: «28 000 km/h ≈ 17 500 MPH» de la NASA, redondeada,
    // junto a «7,67 km/s» del panel = 27 612 km/h): la circular a 400 km, √(GM/r) = 7,67 km/s ≈ 27 600 km/h.
    // En los DOS formatos (auditoría 13-11): la cifra se coloca en zona segura (src/overlay.ts, pintarCifra).
    cifra('cg-cifra-orbital', 45.7, 49.9, 27600, 'km/h', 'Velocidad orbital a 400 km', 'Orbital speed at 400 km', 'NASA · v = √(GM/r) a 400 km (7,67 km/s)'),
    // El paso «Encuentro» va en LOS DOS formatos y tras la cifra: solo en 9:16 corría la cuenta (en t = 48 s el 9:16 decía
    // «STEP 6» y el 16:9 «STEP 5», 12-11). Prueba: scripts/prueba-cine-graficos.mjs (4b).
    paso('cg-paso-orbital', 50.1, 53.7, 'Encuentro', 'Rendezvous'),
    paso('cg-paso-5', 54.5, 58.3, 'Aproximación', 'Approach'),
    paso('cg-paso-6', 62.5, 66.3, 'Acoplamiento', 'Docking'),
    // «Carga entregada» DESPUÉS del contacto (auditoría 13-11: salía a 7,7 m, antes de tocar): el contacto es el inicio de
    // la fase «acoplado» del tramo espacial, s0 + 0,86·D (src/orbita-acople.ts, INICIO_FASE; s0 = desde + órbita − 0,5).
    {id: 'cg-cierre', tipo: 'titulo', nombre: 'Cierre', ...tr('Carga entregada', 'Cargo delivered'), subtitulo: '', posicion: 'arriba',
      lectura: 'cta', desde: +(contacto + 0.3).toFixed(1), hasta: duracion - 0.1, fundido: 0.4, oculto: false},
  );
  guardar(`necocli-iss.${f}`, p);
}
console.log(`Proyectos en ${SAL}`);
process.exit(0);
