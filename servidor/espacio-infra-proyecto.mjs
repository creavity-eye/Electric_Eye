// Proyectos de la infraestructura espacial (docs/INFRAESTRUCTURA-ESPACIAL.md): «Ver en el mapa» (el puerto con sus
// plataformas, cohetes y torres a escala real) y «Simular lanzamiento desde aquí» (la misión de Starship existente,
// src/mision-starship.ts, con el cohete de esa plataforma). Lo usan el panel «Cosmódromos» (src/espacio-infra/panel.ts)
// y las herramientas MCP (servidor/espacio-infra.mjs): el mismo proyecto desde el editor y desde el chat.
// Sin dependencias de Node ni del navegador.
import {destinoGC} from './rumbo-lanzamiento.mjs';

/**
 * Rumbo de ascenso típico por puerto (° desde el norte). Solo donde hay fuente; en el resto, el este (90°), que es el que
 * más regala la rotación de la Tierra, marcado como ilustrativo. El usuario puede cambiarlo en el panel o pedir otro.
 */
export const RUMBOS = {
  starbase: {rumbo: 97, fuente: {es: 'SpaceX/FAA (vuelos de prueba de Starship)', en: 'SpaceX/FAA (Starship test flights)'}},
  vandenberg: {rumbo: 180, fuente: {es: 'Fuerza Espacial (Western Range: órbitas polares hacia el sur sobre el Pacífico)', en: 'Space Force (Western Range: polar orbits south over the Pacific)'}},
  kodiak: {rumbo: 180, fuente: {es: 'Alaska Aerospace (órbitas polares hacia el sur)', en: 'Alaska Aerospace (polar orbits to the south)'}},
  'cabo-canaveral': {rumbo: 90, fuente: {es: 'Fuerza Espacial (Eastern Range: hacia el este sobre el Atlántico)', en: 'Space Force (Eastern Range: east over the Atlantic)'}},
  kennedy: {rumbo: 90, fuente: {es: 'NASA (Eastern Range: hacia el este sobre el Atlántico)', en: 'NASA (Eastern Range: east over the Atlantic)'}},
  kourou: {rumbo: 90, fuente: {es: 'CNES (lanzamientos al este, o al norte para órbitas polares)', en: 'CNES (eastward launches, or north for polar orbits)'}},
};
export const RUMBO_ESTE = {rumbo: 90, fuente: {es: 'rumbo este ilustrativo (aprovecha la rotación de la Tierra)', en: 'illustrative eastward heading (uses Earth\'s rotation)'}};
export const rumboDe = (puertoId) => RUMBOS[puertoId] ?? RUMBO_ESTE;

/** Cohete con modelo para una plataforma: el suyo si lo tiene; si no, el primero con modelo de su nación; si no, Falcon 9. */
export const coheteParaPlataforma = (datos, puerto, pad, pedido = null) => {
  const conModelo = (c) => c?.modelo && c.pieza;
  const porClave = new Map(datos.cohetes.map((c) => [c.clave, c]));
  if (pedido && conModelo(porClave.get(pedido))) return {cohete: porClave.get(pedido), sustituto: null};
  const propios = (pad?.cohetes ?? puerto.cohetes ?? []).map((k) => porClave.get(k)).filter(Boolean);
  const propio = propios.find(conModelo);
  if (propio) return {cohete: propio, sustituto: null};
  const nacion = datos.cohetes.find((c) => c.pais === puerto.pais && conModelo(c) && c.estado === 'servicio');
  return {cohete: nacion ?? porClave.get('falcon-9'), sustituto: propios[0] ?? null};
};

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const num = (x, en) => (en ? String(x) : String(x).replace('.', ','));
/** Desplaza [lon, lat] unos metros al este (dx) y al norte (dy). */
const mover = ([lon, lat], dx, dy) => [r5(lon + dx / (111320 * Math.cos((lat * Math.PI) / 180))), r5(lat + dy / 110540)];

const opciones = (idioma) => ({relieve: true, terreno3d: false, exageracion: 1.4, globo: false, etiquetasPaises: true, soloHistoria: true,
  modelos3d: true, ciudades: true, rios: false, provincias: false, mares: true, colorearPaises: false, grano: 0, vineta: 0.45,
  desenfoque: 0.6, etalonaje: 0, idioma, idiomaElegido: true});

let n = 0;
const id = (p) => `${p}-${(++n).toString(36)}`;

/**
 * Proyecto «Simular lanzamiento desde aquí». puerto y pad: de public/datos/espacio/infraestructura.json.
 * Devuelve {proyecto, cohete, sustituto, rumbo}. formato '16:9' | '9:16'.
 */
export const proyectoLanzamiento = (datos, puerto, pad, {cohete: pedido = null, rumbo = null, idioma = 'es', formato = '16:9'} = {}) => {
  const en = idioma === 'en';
  const L = (d) => (en ? d.en : d.es);
  const {cohete, sustituto} = coheteParaPlataforma(datos, puerto, pad, pedido);
  const r = rumbo != null ? {rumbo: Number(rumbo), fuente: {es: 'rumbo pedido por el usuario', en: 'heading requested by the user'}} : rumboDe(puerto.id);
  const vertical = formato === '9:16';
  const origen = pad.en;
  const destino = destinoGC(origen, r.rumbo, 150).map(r5);
  const lejos = destinoGC(origen, r.rumbo, 420).map(r5);
  const starship = cohete.clave === 'starship';
  const fases = starship ? ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'] : ['despegue', 'maxq', 'separacion', 'orbita'];
  const dur = starship ? 42 : 42;
  const tituloCohete = L(cohete.nombre);
  const medidas = cohete.alto ? `${num(cohete.alto, en)} m × ${num(cohete.diametro, en)} m` : '';
  const k = (t, centro, zoom, extra = {}) => ({id: id('k'), t, centro, zoom, rumbo: extra.rumbo ?? 0, inclinacion: extra.inclinacion ?? 50,
    curva: 'lineal', vuelo: false, ...extra});
  const camara = [
    k(0, origen, 12.3, {rumbo: -20, inclinacion: 45, seguir: 'starship', plano: 'seguir_vehiculo'}),
    k(6.99, origen, 12.35, {rumbo: -17, inclinacion: 45, seguir: 'starship'}),
    k(7, origen, 9, {rumbo: 10, inclinacion: 55, corte: true}),
    k(15.99, origen, 9.25, {rumbo: 6, inclinacion: 55}),
    k(16, destino, 7.6, {rumbo: -10, inclinacion: 50, corte: true}),
    k(27.99, destino, 7.85, {rumbo: -14, inclinacion: 50}),
    k(28, lejos, 6.2, {rumbo: 8, inclinacion: 45, corte: true}),
    k(dur, lejos, 6.45, {rumbo: 4, inclinacion: 45}),
  ];
  const fuente = [
    `${en ? 'Pad' : 'Plataforma'}: ${L(datos.fuentes.ll2)}`,
    `${en ? 'Rocket' : 'Cohete'}: ${cohete.fuentes.map(L).join('; ')}`,
    `${en ? 'Heading' : 'Rumbo'}: ${L(r.fuente)}`,
    en ? 'Simulated mission profile (Starship timeline, not the real flight of this rocket)' : 'Perfil de misión simulado (el de Starship, no el vuelo real de este cohete)',
  ].join(' · ');
  const elementos = [
    {id: id('lz'), desde: 0.5, hasta: null, oculto: false, tipo: 'ataque', nombre: `${en ? 'Launch' : 'Lanzamiento'}: ${tituloCohete}`, modo: 'lanzamiento',
      origen, destino, color: '#DD2736', duracion: dur - 1, tamano: 1, fundido: 0.5, fases, regreso: starship ? 'torre' : 'amerizaje',
      telemetria: true, hitos: true, sitio: {real: pad.id, hipotetico: false, rumbo: r.rumbo},
      ...(starship ? {} : {vehiculo: cohete.clave})},
    {id: id('ti'), desde: 0.2, hasta: 6.5, oculto: false, tipo: 'titulo', nombre: en ? 'Title' : 'Título', texto: tituloCohete,
      subtitulo: `${L(pad.nombre)} · ${L(puerto.nombre)}${medidas ? ` · ${medidas}` : ''}`, posicion: 'arriba', fundido: 0.4, lectura: 'titulo'},
  ];
  if (!starship) {
    // Plataforma y torre de servicio genéricas (ilustrativas), con el foso de llamas hacia el rumbo opuesto a la torre.
    elementos.push(
      {id: id('pl'), desde: 0, hasta: null, oculto: false, tipo: 'pin', nombre: en ? 'Launch pad' : 'Plataforma de lanzamiento', en: origen, texto: '',
        color: '#8A8F94', estilo: 'ficha', etiqueta: 'ninguna', icono: 'plataforma-lanzamiento', fondo: 'color', tamano: 1, fundido: 0, forma: 'unidad', rumbo: r.rumbo - 90},
      {id: id('to'), desde: 0, hasta: null, oculto: false, tipo: 'pin', nombre: en ? 'Service tower' : 'Torre de servicio',
        en: mover(origen, -18 * Math.sin((r.rumbo * Math.PI) / 180), -18 * Math.cos((r.rumbo * Math.PI) / 180)), texto: '',
        color: '#C4472F', estilo: 'ficha', etiqueta: 'ninguna', icono: 'torre-servicio', fondo: 'color', tamano: 1, fundido: 0, forma: 'unidad', rumbo: r.rumbo});
  }
  const proyecto = {version: 1, nombre: `${tituloCohete} · ${L(pad.nombre)}`, ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30,
    duracion: dur, estilo: 'atlas', opciones: opciones(idioma), ...(vertical ? {zonaSegura: 'estandar'} : {}), fuente, camara, elementos,
    infraestructura: {puerto: puerto.id, plataforma: pad.id, cohete: cohete.clave}};
  return {proyecto, cohete, sustituto, rumbo: r};
};

/**
 * Proyecto «Ver en el mapa»: el puerto a vista de dron, cada plataforma con su plataforma genérica y el cohete que más
 * lanza de pie (si tiene modelo), su nombre y el estado. Sitios de la Guerra Fría: una ficha con el nombre y los años.
 */
export const proyectoPuerto = (datos, puerto, {idioma = 'es', formato = '16:9'} = {}) => {
  const en = idioma === 'en';
  const L = (d) => (en ? d.en : d.es);
  const vertical = formato === '9:16';
  const pads = puerto.plataformas ?? [];
  const lons = pads.map((p) => p.en[0]);
  const lats = pads.map((p) => p.en[1]);
  const centro = pads.length ? [r5((Math.min(...lons) + Math.max(...lons)) / 2), r5((Math.min(...lats) + Math.max(...lats)) / 2)] : puerto.en;
  const extKm = pads.length > 1 ? Math.max((Math.max(...lons) - Math.min(...lons)) * 111 * Math.cos((centro[1] * Math.PI) / 180), (Math.max(...lats) - Math.min(...lats)) * 111) : 0;
  const zoom = Math.max(9.5, Math.min(14.5, 14.5 - Math.log2(Math.max(1, extKm / (vertical ? 1.2 : 2.4)))));
  const porClave = new Map(datos.cohetes.map((c) => [c.clave, c]));
  const elementos = [];
  for (const p of pads) {
    const c = p.cohetes.map((k) => porClave.get(k)).find((x) => x?.modelo && x.pieza);
    elementos.push({id: id('pl'), desde: 0, hasta: null, oculto: false, tipo: 'pin', nombre: L(p.nombre), en: p.en, texto: '', color: '#8A8F94',
      estilo: 'ficha', etiqueta: 'ninguna', icono: 'plataforma-lanzamiento', fondo: 'color', tamano: 1, fundido: 0.3, forma: 'unidad', rumbo: 0});
    if (c) elementos.push({id: id('co'), desde: 0.4, hasta: null, oculto: false, tipo: 'pin', nombre: L(c.nombre), en: p.en, texto: '', color: '#DD2736',
      estilo: 'ficha', etiqueta: 'ninguna', icono: c.pieza, fondo: 'color', tamano: 1, fundido: 0.3, forma: 'unidad', rumbo: 0});
    elementos.push({id: id('tx'), desde: 0.8, hasta: null, oculto: false, tipo: 'texto', nombre: L(p.nombre), en: mover(p.en, 0, -160),
      texto: L(p.nombre), tamano: 18, color: '#3E362F', mayusculas: false, cursiva: false, espaciado: 0.04, fundido: 0.4});
  }
  const lanz = puerto.lanzamientos ? Object.entries(puerto.lanzamientos).map(([a, v]) => `${a}: ${v}`).join(' · ') : '';
  elementos.push({id: id('ti'), desde: 0.2, hasta: 6.5, oculto: false, tipo: 'titulo', nombre: en ? 'Title' : 'Título', texto: L(puerto.nombre),
    subtitulo: [L(datos.naciones[puerto.pais]), lanz && `${en ? 'launches' : 'lanzamientos'} ${lanz}`].filter(Boolean).join(' · '), posicion: 'arriba', fundido: 0.4, lectura: 'titulo'});
  const camara = [
    {id: id('k'), t: 0, centro, zoom: +zoom.toFixed(2), rumbo: -15, inclinacion: 55, curva: 'suave', vuelo: false},
    {id: id('k'), t: 12, centro, zoom: +(zoom + 0.3).toFixed(2), rumbo: 15, inclinacion: 58, curva: 'suave', vuelo: false},
  ];
  const fuente = `${en ? 'Source' : 'Fuente'}: ${L(puerto.fuente ?? datos.fuentes.ll2)}${elementos.some((e) => e.icono === 'plataforma-lanzamiento') ? (en ? ' · Pads: generic illustrative model' : ' · Plataformas: modelo genérico ilustrativo') : ''}`;
  return {proyecto: {version: 1, nombre: L(puerto.nombre), ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30, duracion: 12,
    estilo: 'atlas', opciones: opciones(idioma), ...(vertical ? {zonaSegura: 'estandar'} : {}), fuente, camara, elementos,
    infraestructura: {puerto: puerto.id}}};
};

/** Proyecto de un sitio de la Guerra Fría: ficha con el nombre, los años y lo que pasó; cohete o misil de pie si hay modelo. */
export const proyectoSitioGuerraFria = (datos, sitio, {idioma = 'es', formato = '16:9'} = {}) => {
  const en = idioma === 'en';
  const L = (d) => (en ? d.en : d.es);
  const vertical = formato === '9:16';
  const porClave = new Map(datos.cohetes.map((c) => [c.clave, c]));
  const c = sitio.cohetes.map((k) => porClave.get(k)).find((x) => x?.modelo && x.pieza);
  const anos = `${sitio.anos[0]}–${sitio.anos[1] ?? (en ? 'today' : 'hoy')}`;
  const zoom = sitio.precision === 'plataforma' ? 14.2 : sitio.precision === 'instalacion' ? 11 : 8.5;
  const elementos = [
    {id: id('pin'), desde: 0.3, hasta: null, oculto: false, tipo: 'pin', nombre: L(sitio.nombre), en: sitio.en, texto: `${L(sitio.nombre)} · ${anos}`,
      color: sitio.pais === 'SUN' ? '#C0392B' : '#2E5C9A', estilo: 'punto', etiqueta: 'papel', tamano: 1, fundido: 0.4},
    ...(c && sitio.precision === 'plataforma' ? [{id: id('co'), desde: 0.4, hasta: null, oculto: false, tipo: 'pin', nombre: L(c.nombre), en: sitio.en, texto: '',
      color: '#DD2736', estilo: 'ficha', etiqueta: 'ninguna', icono: c.pieza, fondo: 'color', tamano: 1, fundido: 0.3, forma: 'unidad', rumbo: 0}] : []),
    {id: id('ti'), desde: 0.2, hasta: 7, oculto: false, tipo: 'titulo', nombre: en ? 'Title' : 'Título', texto: L(sitio.nombre),
      subtitulo: `${L(sitio.hecho)}`, posicion: 'arriba', fundido: 0.4, lectura: 'subtitulo'},
  ];
  const camara = [
    {id: id('k'), t: 0, centro: sitio.en, zoom, rumbo: -10, inclinacion: 50, curva: 'suave', vuelo: false},
    {id: id('k'), t: 10, centro: sitio.en, zoom: zoom + 0.3, rumbo: 10, inclinacion: 55, curva: 'suave', vuelo: false},
  ];
  return {proyecto: {version: 1, nombre: L(sitio.nombre), ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30, duracion: 10,
    estilo: 'atlas', opciones: opciones(idioma), ...(vertical ? {zonaSegura: 'estandar'} : {}), fuente: `${en ? 'Source' : 'Fuente'}: ${L(sitio.fuente)}`,
    camara, elementos, infraestructura: {sitio: sitio.id}}};
};
