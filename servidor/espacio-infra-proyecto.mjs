// Proyectos de la infraestructura espacial (docs/INFRAESTRUCTURA-ESPACIAL.md): «Ver en el mapa» (el puerto con sus
// plataformas, cohetes y torres a escala real) y «Simular lanzamiento desde aquí» (la misión de Starship existente,
// src/mision-starship.ts, con el cohete de esa plataforma). Lo usan el panel «Cosmódromos» (src/espacio-infra/panel.ts)
// y las herramientas MCP (servidor/espacio-infra.mjs): el mismo proyecto desde el editor y desde el chat.
// Sin dependencias de Node ni del navegador.
import {destinoGC} from './rumbo-lanzamiento.mjs';
import {encuadre} from './cadenas.mjs';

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

/** Nombre corto de un puerto para títulos (≤ 3 palabras). */
const CORTOS = {
  'cabo-canaveral': {es: 'Cabo Cañaveral', en: 'Cape Canaveral'}, kennedy: {es: 'Centro Espacial Kennedy', en: 'Kennedy Space Center'},
  vandenberg: {es: 'Vandenberg', en: 'Vandenberg'}, starbase: {es: 'Starbase', en: 'Starbase'}, wallops: {es: 'Wallops', en: 'Wallops'},
  'corn-ranch': {es: 'Corn Ranch', en: 'Corn Ranch'}, kodiak: {es: 'Kodiak', en: 'Kodiak'}, aire: {es: 'Lanzamiento desde avión', en: 'Air launch'},
  jiuquan: {es: 'Jiuquan', en: 'Jiuquan'}, taiyuan: {es: 'Taiyuan', en: 'Taiyuan'}, xichang: {es: 'Xichang', en: 'Xichang'},
  wenchang: {es: 'Wenchang', en: 'Wenchang'}, haiyang: {es: 'Haiyang', en: 'Haiyang'}, baikonur: {es: 'Baikonur', en: 'Baikonur'},
  plesetsk: {es: 'Plesetsk', en: 'Plesetsk'}, vostochny: {es: 'Vostochni', en: 'Vostochny'}, tanegashima: {es: 'Tanegashima', en: 'Tanegashima'},
  uchinoura: {es: 'Uchinoura', en: 'Uchinoura'}, kii: {es: 'Kii', en: 'Kii'}, naro: {es: 'Naro', en: 'Naro'}, 'jeju-mar': {es: 'Jeju', en: 'Jeju'},
  sohae: {es: 'Sohae', en: 'Sohae'}, tonghae: {es: 'Tonghae', en: 'Tonghae'}, kourou: {es: 'Kourou', en: 'Kourou'}, andoya: {es: 'Andøya', en: 'Andøya'},
  esrange: {es: 'Esrange', en: 'Esrange'}, saxavord: {es: 'SaxaVord', en: 'SaxaVord'}, sriharikota: {es: 'Sriharikota', en: 'Sriharikota'},
  kulasekarapattinam: {es: 'Kulasekarapattinam', en: 'Kulasekarapattinam'}, semnan: {es: 'Semnán', en: 'Semnan'}, shahrud: {es: 'Shahrud', en: 'Shahrud'},
  palmachim: {es: 'Palmajim', en: 'Palmachim'}, mahia: {es: 'Mahia', en: 'Mahia'}, bowen: {es: 'Bowen', en: 'Bowen'}, alcantara: {es: 'Alcântara', en: 'Alcântara'},
  etlaq: {es: 'Etlaq', en: 'Etlaq'},
};
export const puertoCorto = (puerto) => CORTOS[puerto.id] ?? {es: puerto.nombre.es.replace(/\s*\(.*?\)/g, ''), en: puerto.nombre.en.replace(/\s*\(.*?\)/g, '')};
/** Nombre corto de una plataforma: su código (SLC-40, LC-39A, OLP-2, ELA-4) o el nombre sin el paréntesis. */
export const padCorto = (pad) => {
  const f = (t) => {
    const cod = t.match(/\(((?:S?LC|OLP|LA|LP|ELA|ELV|ELS|SLP|FLP)-[\w/-]+)\)/)?.[1] ?? t.match(/^((?:ELA|ELV|ELS)-?\d*)\b/)?.[1];
    const m = t.match(/^(Space )?Launch Complex (\w+)/);
    return cod ?? (m ? `${m[1] ? 'SLC' : 'LC'}-${m[2]}` : t.replace(/\s*\(.*?\)/g, ''));
  };
  return {es: f(pad.nombre.es), en: f(pad.nombre.en)};
};
const sinParentesis = (t) => t.replace(/\s*\(.*?\)/g, '');
const W_REF = (vertical) => (vertical ? 303.75 : 960);
const texto = (t, en, txt, desde, hasta) => ({id: id('tx'), desde, hasta, oculto: false, tipo: 'texto', nombre: txt, en, texto: txt, tamano: 26,
  color: '#3E362F', mayusculas: true, cursiva: false, espaciado: 0.2, fundido: 0.4});
const titulo = (txt, sub, desde, hasta, lectura = 'titulo') => ({id: id('ti'), desde, hasta, oculto: false, tipo: 'titulo', nombre: txt, texto: txt,
  ...(sub ? {subtitulo: sub} : {}), posicion: 'arriba', fundido: 0.4, lectura});
const pieza = (nombre, en, icono, color, desde, hasta, rumbo = 0) => ({id: id('pz'), desde, hasta, oculto: false, tipo: 'pin', nombre, en, texto: '', color,
  estilo: 'ficha', etiqueta: 'ninguna', icono, fondo: 'color', tamano: 1, fundido: 0.3, forma: 'unidad', rumbo});
/**
 * Reel 9:16: planos propios de 2,5–4 s (el reel los pide así) con un empujón de zoom cada uno; cada texto entra con el
 * corte de su plano y sale con el siguiente. `planos`: [[inicio, fin, centro, zoom, extra]].
 */
const camaraReel = (planos) => planos.flatMap(([a, b, centro, zoom, extra = {}], i) => [
  {id: id('k'), t: a, centro, zoom, rumbo: (i % 2 ? 6 : -6), inclinacion: extra.inclinacion ?? 50, curva: 'suave', vuelo: false, ...(i ? {corte: true} : {}), ...extra},
  {id: id('k'), t: +(b - 0.01).toFixed(2), centro, zoom: +(zoom + 0.22).toFixed(2), rumbo: (i % 2 ? 6 : -6), inclinacion: extra.inclinacion ?? 50, curva: 'suave', vuelo: false,
    ...(extra.seguir ? {seguir: extra.seguir} : {})},
]);
const terminar = (proyecto, vertical, planosReel) => {
  if (!vertical || !planosReel) return proyecto;
  proyecto.camara = camaraReel(planosReel);
  // Título del primer plano: en 4 s de reel caben unas 4 palabras; el subtítulo se cae si no.
  for (const e of proyecto.elementos) if (e.tipo === 'titulo' && e.subtitulo && `${e.texto} ${e.subtitulo}`.split(/\s+/).length > 4) delete e.subtitulo;
  const cortes = [...planosReel.map((x) => x[0]), proyecto.duracion];
  const plano = (t) => {
    for (let i = 0; i < cortes.length - 1; i++) if (t >= cortes[i] - 0.01 && t < cortes[i + 1]) return [cortes[i], cortes[i + 1]];
    return [cortes[cortes.length - 2], cortes[cortes.length - 1]];
  };
  for (const e of proyecto.elementos) {
    if (e.tipo !== 'texto' && e.tipo !== 'titulo') continue;
    const [a, b] = e.cruza ? plano(proyecto.duracion - 0.01) : plano(e.desde + 0.3);
    e.desde = +(a === 0 ? 0.2 : a + 0.05).toFixed(2);
    e.hasta = +b.toFixed(2);
    delete e.cruza;
  }
  return proyecto;
};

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
  const dur = 42;
  const nombreCohete = sinParentesis(L(cohete.nombre));
  const k = (t, centro, zoom, extra = {}) => ({id: id('k'), t, centro, zoom, rumbo: extra.rumbo ?? 0, inclinacion: extra.inclinacion ?? 50,
    curva: 'lineal', vuelo: false, ...extra});
  const camara = [
    k(0, origen, 12.3, {rumbo: -20, inclinacion: 45, seguir: 'starship', plano: 'seguir_vehiculo'}),
    k(6.99, origen, 12.75, {rumbo: -8, inclinacion: 48, seguir: 'starship'}),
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
    ...(starship ? [] : [en ? 'Pad and tower: generic illustrative models' : 'Plataforma y torre: modelos genéricos ilustrativos']),
  ].join(' · ');
  // Un rótulo al sur del centro de cada plano (≈ 8 % del alto del cuadro), para que no tape el cohete ni la traza.
  const alSur = (c, zoom) => mover(c, 0, -((vertical ? 0.06 : 0.1) * 540 * 156543 * Math.cos((c[1] * Math.PI) / 180)) / 2 ** zoom / 2);
  const n26 = pad.lanzamientos?.[datos.anio] ?? 0;
  const n25 = pad.lanzamientos?.[datos.anio - 1] ?? 0;
  const elementos = [
    {id: id('lz'), desde: 0.5, hasta: null, oculto: false, tipo: 'ataque', nombre: `${en ? 'Launch' : 'Lanzamiento'}: ${nombreCohete}`, modo: 'lanzamiento',
      origen, destino, color: '#DD2736', duracion: dur - 1, tamano: 1, fundido: 0.5, fases, regreso: starship ? 'torre' : 'amerizaje',
      telemetria: true, hitos: true, sitio: {real: pad.id, hipotetico: false, rumbo: r.rumbo},
      ...(starship ? {} : {vehiculo: cohete.clave})},
    titulo(nombreCohete, `${L(padCorto(pad))} · ${L(puertoCorto(puerto))}`.split(/\s+/).length + nombreCohete.split(/\s+/).length > 8
      ? L(puertoCorto(puerto)) : `${L(padCorto(pad))} · ${L(puertoCorto(puerto))}`, 0.2, 5),
    texto(null, alSur(origen, 9), en ? 'Liftoff' : 'Despegue', 7.1, 11.5),
    texto(null, alSur(destino, 7.6), en ? 'Stage separation' : 'Separación de etapas', 16.1, 20.5),
    texto(null, alSur(lejos, 6.2), en ? 'Heading to orbit' : 'Rumbo a la órbita', 28.1, 32.5),
    {...titulo(en ? `${n26} launch${n26 === 1 ? '' : 'es'} in ${datos.anio}` : `${n26} lanzamiento${n26 === 1 ? '' : 's'} en ${datos.anio}`,
      vertical ? L(padCorto(pad)) : (en ? `${n25} in ${datos.anio - 1} · LL2` : `${n25} en ${datos.anio - 1} · LL2`), dur - 4.5, dur, 'subtitulo'), cruza: true},
  ];
  if (!starship) {
    // Plataforma y torre de servicio genéricas (ilustrativas) en el plano del despegue; la torre, del lado opuesto al rumbo.
    elementos.push(
      pieza(en ? 'Launch pad' : 'Plataforma de lanzamiento', origen, 'plataforma-lanzamiento', '#8A8F94', 0, 6.9, r.rumbo - 90),
      pieza(en ? 'Service tower' : 'Torre de servicio', mover(origen, -18 * Math.sin((r.rumbo * Math.PI) / 180), -18 * Math.cos((r.rumbo * Math.PI) / 180)),
        'torre-servicio', '#C4472F', 0, 6.9, r.rumbo));
  }
  const proyecto = {version: 1, nombre: `${nombreCohete} · ${L(padCorto(pad))}`, ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30,
    // Satélite (Sentinel-2 sin nubes): a zoom de plataforma el atlas sale beis en todas partes; la imagen real enseña la
    // selva de Kurú, el matorral de Florida o la estepa de Baikonur tal como son.
    duracion: dur, estilo: 'satelite', opciones: opciones(idioma), ...(vertical ? {zonaSegura: 'estandar'} : {}), fuente, camara, elementos,
    infraestructura: {puerto: puerto.id, plataforma: pad.id, cohete: cohete.clave}};
  const sg = {seguir: 'starship', inclinacion: 45};
  if (vertical) {
    proyecto.duracion = 44;
    elementos[0].duracion = 43;
  }
  const reel = [[0, 4, origen, 12.3, {...sg, plano: 'seguir_vehiculo'}], [4, 8, origen, 12.6, sg], [8, 12, origen, 9], [12, 16, origen, 8.6],
    [16, 20, destino, 7.6], [20, 24, destino, 7.4], [24, 28, destino, 7.2], [28, 32, lejos, 6.2], [32, 36, lejos, 6.3], [36, 40, lejos, 6.1], [40, 44, lejos, 6.2]];
  if (vertical) {
    // Un texto corto por plano (el reel estrena algo en cada corte), en el centro del plano.
    const T = (es, ing) => (en ? ing : es);
    const porPlano = [[4, cohete.alto ? T(`${num(cohete.alto, en)} m de alto`, `${num(cohete.alto, en)} m tall`) : nombreCohete], [8, T('Despegue', 'Liftoff')],
      [12, 'Max-Q'], [16, T('Separación de etapas', 'Stage separation')], [20, T('Segunda etapa', 'Second stage')],
      [24, T(`Rumbo ${r.rumbo}°`, `Heading ${r.rumbo}°`)], [28, T('Rumbo a la órbita', 'Heading to orbit')], [32, T('Órbita baja', 'Low Earth orbit')],
      [36, T('Perfil simulado', 'Simulated profile')]];
    const fijos = elementos.filter((e) => e.tipo !== 'texto');
    elementos.length = 0;
    elementos.push(...fijos, ...porPlano.map(([t, txt]) => texto(null, t < 16 ? origen : t < 28 ? destino : lejos, txt, t + 0.05, t + 3)));
    const ti = elementos.find((e) => e.tipo === 'titulo');
    if (ti) {
      ti.subtitulo = L(padCorto(pad));
      if (`${ti.texto} ${ti.subtitulo}`.split(/\s+/).length > 4) delete ti.subtitulo;
    }
  }
  return {proyecto: terminar(proyecto, vertical, reel), cohete, sustituto, rumbo: r};
};

/**
 * Proyecto «Ver en el mapa»: el puerto a vista de dron, cada plataforma con su plataforma genérica y el cohete que más
 * lanza de pie (si tiene modelo). Título con el nombre y cierre con los lanzamientos del año (LL2).
 */
export const proyectoPuerto = (datos, puerto, {idioma = 'es', formato = '16:9'} = {}) => {
  const en = idioma === 'en';
  const L = (d) => (en ? d.en : d.es);
  const vertical = formato === '9:16';
  const pads = puerto.plataformas ?? [];
  const v = encuadre(pads.map((p) => p.en), W_REF(vertical), 540, vertical ? 0.32 : 0.5, 2, 14.6);
  const porClave = new Map(datos.cohetes.map((c) => [c.clave, c]));
  const dur = 12;
  const elementos = [];
  for (const p of pads) {
    const c = p.cohetes.map((k) => porClave.get(k)).find((x) => x?.modelo && x.pieza);
    // Protagonistas de la toma: se quedan todo el vídeo («fijo»).
    elementos.push({...pieza(L(p.nombre), p.en, 'plataforma-lanzamiento', '#8A8F94', 0, null), fijo: true});
    // El cohete entra con el segundo plano (el reel estrena algo en cada corte).
    if (c) elementos.push({...pieza(L(c.nombre), p.en, c.pieza, '#DD2736', 4.05, null), fijo: true});
  }
  const n26 = puerto.lanzamientos?.[datos.anio] ?? 0;
  const n25 = puerto.lanzamientos?.[datos.anio - 1] ?? 0;
  elementos.push(
    titulo(L(puertoCorto(puerto)), vertical ? L(datos.naciones[puerto.pais]) : `${L(datos.naciones[puerto.pais])} · ${pads.length} ${en ? (pads.length === 1 ? 'pad' : 'pads') : (pads.length === 1 ? 'plataforma' : 'plataformas')}`, 0.2, vertical ? 3.9 : 5),
    {...titulo(en ? `${n26} launch${n26 === 1 ? '' : 'es'} in ${datos.anio}` : `${n26} lanzamiento${n26 === 1 ? '' : 's'} en ${datos.anio}`, en ? `${n25} in ${datos.anio - 1} (LL2)` : `${n25} en ${datos.anio - 1} (LL2)`, 7.5, dur, 'subtitulo'), cruza: true});
  if (vertical) elementos.push(texto(null, v.centro, `${pads.length} ${en ? (pads.length === 1 ? 'pad' : 'pads') : (pads.length === 1 ? 'plataforma' : 'plataformas')}`, 4.05, 8));
  const camara = [
    {id: id('k'), t: 0, centro: v.centro, zoom: v.zoom, rumbo: -10, inclinacion: 35, curva: 'suave', vuelo: false},
    {id: id('k'), t: dur, centro: v.centro, zoom: +(v.zoom + 0.25).toFixed(2), rumbo: 8, inclinacion: 40, curva: 'suave', vuelo: false},
  ];
  const fuente = `${en ? 'Source' : 'Fuente'}: ${L(puerto.fuente ?? datos.fuentes.ll2)} · ${en ? 'Pads: generic illustrative model' : 'Plataformas: modelo genérico ilustrativo'}`;
  const proyecto = {version: 1, nombre: L(puerto.nombre), ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30, duracion: dur,
    estilo: 'atlas', opciones: opciones(idioma), ...(vertical ? {zonaSegura: 'estandar'} : {}), fuente, camara, elementos,
    infraestructura: {puerto: puerto.id}};
  return {proyecto: terminar(proyecto, vertical, [[0, 4, v.centro, v.zoom], [4, 8, v.centro, v.zoom + 0.3], [8, dur, v.centro, v.zoom + 0.1]])};
};

/** Proyecto de un sitio de la Guerra Fría: punto con los años, título y lo que pasó; cohete o misil de pie si hay modelo. */
export const proyectoSitioGuerraFria = (datos, sitio, {idioma = 'es', formato = '16:9'} = {}) => {
  const en = idioma === 'en';
  const L = (d) => (en ? d.en : d.es);
  const vertical = formato === '9:16';
  const porClave = new Map(datos.cohetes.map((c) => [c.clave, c]));
  const c = sitio.cohetes.map((k) => porClave.get(k)).find((x) => x?.modelo && x.pieza);
  const anos = `${sitio.anos[0]}–${sitio.anos[1] ?? (en ? 'today' : 'hoy')}`;
  const zoom = sitio.precision === 'plataforma' ? 14.2 : sitio.precision === 'instalacion' ? 11 : 8.5;
  const dur = 12;
  const elementos = [
    {id: id('pin'), desde: 0.3, hasta: null, oculto: false, tipo: 'pin', nombre: L(sitio.nombre), en: sitio.en, texto: '',
      color: sitio.pais === 'SUN' ? '#C0392B' : '#2E5C9A', estilo: 'punto', etiqueta: 'ninguna', tamano: 1, fundido: 0.4, fijo: true},
    ...(c && sitio.precision === 'plataforma' ? [{...pieza(L(c.nombre), sitio.en, c.pieza, '#DD2736', 0.3, null), fijo: true}] : []),
    titulo(sinParentesis(L(sitio.nombre)), anos, 0.2, vertical ? 3.9 : 5),
    // En el reel (un plano de 5,4 s) el hecho se queda en su primera parte si es largo.
    {...titulo(L(sitio.hecho).split(/\s+/).length > (vertical ? 9 : 11) ? L(sitio.hecho).split(/[;:]/)[0].replace(/[.,]$/, '') : L(sitio.hecho), '', 6.8, dur, 'subtitulo'), cruza: true},
  ];
  const camara = [
    {id: id('k'), t: 0, centro: sitio.en, zoom, rumbo: -10, inclinacion: 45, curva: 'suave', vuelo: false},
    {id: id('k'), t: dur, centro: sitio.en, zoom: zoom + 0.3, rumbo: 10, inclinacion: 50, curva: 'suave', vuelo: false},
  ];
  const proyecto = {version: 1, nombre: L(sitio.nombre), ancho: vertical ? 1080 : 1920, alto: vertical ? 1920 : 1080, fps: 30, duracion: dur,
    estilo: 'atlas', opciones: opciones(idioma), ...(vertical ? {zonaSegura: 'estandar'} : {}), fuente: `${en ? 'Source' : 'Fuente'}: ${L(sitio.fuente)}`,
    camara, elementos, infraestructura: {sitio: sitio.id}};
  if (vertical) proyecto.duracion = 9.4;
  return {proyecto: terminar(proyecto, vertical, [[0, 4.4, sitio.en, zoom], [4.4, 9.4, sitio.en, zoom + 0.3]])};
};
