// Regreso del Super Heavy en TODO lanzamiento de Starship (queja del usuario, 10-11: «en todos y cada uno de los
// lanzamientos de Starship debemos ver el regreso de la fase 1»). La misión ya lo pinta (src/mision-starship.ts:
// encendido de vuelta, caída, encendido de aterrizaje y captura con los palillos de la torre), con tiempos de los vuelos
// 5 y 6 (IFT-5, 13-10-2024: separación en caliente T+2:41, boostback ~T+2:44–3:37, encendido de aterrizaje ~T+6:29, captura ~T+6:55; NASASpaceFlight y Everyday Astronaut).
// Pero que se VEA dependía del plan de cámara que escribía el chat: en «Necoclí → ISS» la cámara seguía a la nave y el
// propulsor volvía fuera de cuadro. Aquí, de forma general para el chat, el conector y las plantillas:
//  - planMision: fases y segundo de vídeo de cada una (antes dentro de servidor/mcp.mjs; aquí se prueba sin servidor).
//  - regresoPropulsorVisible: si la cámara no enseña el encendido de vuelta, el encendido de aterrizaje y la captura,
//    inserta tres planos (seguimiento del propulsor y la torre de cerca) y devuelve la cámara de antes tras ellos.
import {planosDe, vistaAprox} from './direccion.mjs';

const limpiar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const r2 = (v) => Math.round(v * 100) / 100;
/** Segundos de subida al espacio antes del SECO (src/orbita-acople.ts, PRELUDIO_ESPACIO): ahí ya manda la vista espacial. */
export const PRELUDIO_ESPACIO = 8;
/** Segundos de la subida del mapa (se aleja de la torre) antes de la vista espacial (src/orbita-acople.ts, SUBIDA_MAPA). */
export const SUBIDA_MAPA = 2.5;
/** Segundos del fundido del mapa a la vista espacial (src/orbita-acople.ts, DISOLVER_ESPACIO). */
export const DISOLVER_ESPACIO = 0.4;
/** Si tras la captura quedan menos de estos segundos de mapa antes de la subida al espacio, la toma de la captura sigue
 *  hasta el final del fundido (12-11: volvía 1,4 s el plano general a z12 y luego se fundía: un fogonazo de mapa). */
export const HUECO_MINIMO_ESPACIO = 2.5;

/**
 * Fases de la misión de Starship (las mismas que src/mision-starship.ts, TIEMPOS_MISION): segundo de vídeo de cada
 * una desde «desde». Se aceptan nombres sueltos o {fase, en}; una fase con «en» arrastra a las siguientes.
 */
/** Segundos entre la captura del propulsor y el SECO (src/mision-starship.ts, MARGEN_CAPTURA). */
// 4 s de captura a la vista + la subida del mapa (2,5 s) + la subida 3D hasta el SECO (8 s) + 0,5 s (13-11).
export const MARGEN_CAPTURA = 15;
export const FASES_MISION = ['despegue', 'maxq', 'separacion', 'regreso', 'orbita', 'reingreso', 'amerizaje'];
const TIEMPOS_MISION = {despegue: 2.2, maxq: 9, separacion: 17, regreso: 31, orbita: 36, reingreso: 44, amerizaje: 55};
const COLA_MISION = {despegue: 12, maxq: 6, separacion: 8, regreso: 4, orbita: 6, reingreso: 9, amerizaje: 9};
const SINONIMOS_FASE = {'max-q': 'maxq', 'separacion en caliente': 'separacion', 'captura': 'regreso', 'boostback': 'regreso',
  'propulsor': 'regreso', 'seco': 'orbita', 'nave': 'orbita', 'plasma': 'reingreso', 'aterrizaje': 'amerizaje', 'final': 'amerizaje',
  'flip': 'amerizaje', 'encendido': 'despegue', 'lanzamiento': 'despegue', 'ascenso': 'maxq'};

export const planMision = (fases) => {
  const norm = (x) => {
    const k = limpiar(String(x)).replace(/[^a-z -]/g, '').trim();
    return FASES_MISION.includes(k.replace(/[ -]/g, '')) ? k.replace(/[ -]/g, '') : SINONIMOS_FASE[k] ?? null;
  };
  const lista = (Array.isArray(fases) && fases.length ? fases : FASES_MISION).map((f) => {
    const fase = norm(typeof f === 'string' ? f : f?.fase);
    if (!fase) throw new Error(`Fase de misión desconocida: ${JSON.stringify(f)}. Usa ${FASES_MISION.join(', ')}.`);
    return typeof f === 'object' && Number.isFinite(Number(f.en)) ? {fase, en: Number(f.en)} : fase;
  });
  const activas = new Set(lista.map((f) => (typeof f === 'string' ? f : f.fase)));
  activas.add('despegue');
  const en = {};
  let desfase = 0;
  let previo = -Infinity;
  for (const f of FASES_MISION) {
    const dado = lista.find((x) => typeof x === 'object' && x.fase === f)?.en;
    if (Number.isFinite(dado)) desfase = dado - TIEMPOS_MISION[f];
    en[f] = Math.max(f === 'despegue' ? 0.8 : previo + 1.5, TIEMPOS_MISION[f] + desfase);
    if (f === 'regreso') en[f] = Math.max(en[f], en.separacion + 8);
    // La captura se ve entera antes de la vista espacial (igual que src/mision-starship.ts, MARGEN_CAPTURA).
    if (f === 'orbita' && activas.has('regreso') && activas.has('separacion')) en[f] = Math.max(en[f], en.regreso + MARGEN_CAPTURA);
    previo = en[f];
  }
  const ultima = [...FASES_MISION].reverse().find((f) => activas.has(f));
  return {fases: lista, en, fin: +(en[ultima] + COLA_MISION[ultima]).toFixed(1)};
};

/**
 * Lanzamientos de Starship cuyo propulsor vuelve: los segundos de vídeo de la separación, la captura (o el amerizaje del
 * propulsor) y de la subida al espacio (donde la vista espacial ya tapa el mapa). Otro cohete (vehiculo) no tiene regreso.
 */
export const regresosDe = (p) => (p?.elementos ?? []).filter((e) => e && !e.oculto && e.tipo === 'ataque' && e.modo === 'lanzamiento' &&
  !e.vehiculo && Array.isArray(e.origen)).flatMap((e) => {
  let plan;
  try { plan = planMision(e.fases); } catch { return []; }
  const act = new Set((Array.isArray(e.fases) && e.fases.length ? plan.fases : FASES_MISION).map((f) => (typeof f === 'string' ? f : f.fase)));
  if (!act.has('separacion') || !act.has('regreso')) return [];
  const d = e.desde ?? 0;
  return [{e, torre: e.regreso !== 'amerizaje', sep: d + plan.en.separacion, captura: d + plan.en.regreso,
    espacio: e.orbita ? d + plan.en.orbita - 0.5 - PRELUDIO_ESPACIO : Infinity}];
});

const cerca = (a, b, grados) => Math.hypot(a[0] - b[0], a[1] - b[1]) < grados;
/** Plano activo en t (el último que empieza antes) y la vista en t. */
const enT = (camara, t) => {
  const pl = planosDe(camara).filter((q) => q[0].t <= t + 1e-6).at(-1);
  return pl ? {pl, k: vistaAprox(camara, t)} : null;
};
/**
 * Zoom mínimo con el que la captura se ve de verdad: torre (146 m) ≥ ~40 % del alto de un cuadro de 540 px CSS (0,68 m/px a z16,8 en el trópico). Queja del
 * 10-11 («Starship desde Necoclí», editor): seguir al propulsor a z12,3 dejaba la captura como un puntito en el mapa.
 */
export const ZOOM_CAPTURA = 16.8;
/** ¿La cámara enseña el propulsor en t? Seguimiento del propulsor, o (para la captura) la torre DE CERCA. */
export const veoPropulsor = (camara, t, r, {torre = false} = {}) => {
  const x = enT(camara, t);
  if (!x) return false;
  const s = x.pl[0];
  const sigue = s.seguir === 'propulsor' && (!s.elemento || s.elemento === r.e.id);
  if (!torre) return sigue;
  return (sigue || (!s.seguir && cerca(x.k.centro, r.e.origen, 0.02))) && x.k.zoom >= ZOOM_CAPTURA;
};

/**
 * Centro del plano de la captura: la torre y el propulsor JUNTOS (fotograma del PC del 10-11, captura-despues-2: seguir al
 * propulsor lo dejaba en el centro y la torre cortada en la esquina). Cámara fija sobre la torre, sin seguir: el centro se
 * adelanta en el rumbo de la cámara para que la base de la torre quede a ~28 % del alto bajo el centro y por encima haya
 * sitio para la torre (146 m) y el propulsor bajando hacia los palillos. Desplazamiento en suelo = px·m/px / cos(inclinación).
 */
export const centroCaptura = (origen, rumbo, inclinacion, zoom, {alto = 540, fraccion = 0.28} = {}) => {
  const lat = origen[1] * Math.PI / 180;
  const mpp = (40075016.7 * Math.cos(lat)) / (512 * 2 ** zoom);
  const d = (fraccion * alto * mpp) / Math.cos(inclinacion * Math.PI / 180);
  const b = rumbo * Math.PI / 180;
  return [r6(origen[0] + (d * Math.sin(b)) / (111320 * Math.cos(lat))), r6(origen[1] + (d * Math.cos(b)) / 111320)];
};
const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** Instantes que deben verse: encendido de vuelta, encendido de aterrizaje y la captura (o el amerizaje del propulsor). */
export const momentosRegreso = (r) => [
  {id: 'boostback', t: r.sep + 2.6},
  {id: 'aterrizaje', t: r.captura - 2.6},
  {id: 'captura', t: r.captura + 0.4, torre: r.torre},
];

/**
 * Si la cámara no enseña el regreso del propulsor, inserta los planos que faltan y devuelve la cámara de antes detrás
 * de cada uno (con corte). No toca una cámara vacía (el editor pone la suya) ni lo que ya se ve. Devuelve
 * {camara, notas}. nuevoId: generador de ids de toma; solo: ['captura'] para revisar solo algunos momentos (el editor).
 */
export const regresoPropulsorVisible = (p, {nuevoId = () => Math.random().toString(36).slice(2, 10), en = false, solo = null} = {}) => {
  let camara = [...(p?.camara ?? [])].sort((a, b) => a.t - b.t);
  const notas = [];
  if (!camara.length) return {camara, notas};
  const fin = Number.isFinite(p.duracion) ? p.duracion : Infinity;
  for (const r of regresosDe(p)) {
    const elemento = r.e.id ? {elemento: r.e.id} : {};
    const rumbo0 = Number.isFinite(r.e.sitio?.rumbo) ? r.e.sitio.rumbo : 97;
    const toma = (t, extra) => ({id: nuevoId(), t: r2(t), curva: 'lineal', vuelo: false, ...extra});
    // Llegada a la torre en UN plano (crítica del 12-11 sobre el render del PC del usuario: el encendido de aterrizaje se
    // seguía a z11,9, lejos de la plataforma, y luego un corte a la torre vacía donde el propulsor entraba en el último
    // instante; y el coordinador, regla dura 7: torre y mesa en cuadro antes de la captura). Dos planos: la caída siguiendo
    // al propulsor y, desde captura − 3 s, la llegada con la torre en cuadro hasta la captura, sin corte.
    const llegada = (a, b) => [
      // Caída siguiendo al propulsor: la cámara se acerca con él mientras se apaga su agrandamiento de lectura (caída con
      // arrastre: de ~32 km a ~2,3 km en ~2 s de vídeo)…
      toma(a, {centro: r.e.origen, zoom: 13.0, rumbo: rumbo0 + 140, inclinacion: 48, seguir: 'propulsor', ...elemento, corte: true}),
      toma(r.captura - 4.2, {centro: r.e.origen, zoom: 16.1, rumbo: rumbo0 + 143, inclinacion: 48, seguir: 'propulsor', ...elemento}),
      toma(r.captura - 3.51, {centro: r.e.origen, zoom: 16.5, rumbo: rumbo0 + 145, inclinacion: 48, seguir: 'propulsor', ...elemento}),
      // …y desde captura − 3,5 s (LLEGADA_ANTES en src/mision-starship.ts) la torre y la mesa en cuadro con el propulsor a
      // escala real (regla dura 7): seguimiento a medio camino de la torre (conTorre), mirando por la trayectoria de
      // vuelta, acercándose a ritmo constante hasta el primer plano de la torre (≥ 45 % del alto, plano fijo del IFT-5).
      toma(r.captura - 3.5, {centro: r.e.origen, zoom: 13.9, rumbo: rumbo0 + 180, inclinacion: 48, seguir: 'propulsor', ...elemento, corte: true, conTorre: 0.5}),
      toma(r.captura - 1, {centro: r.e.origen, zoom: 17.0, rumbo: rumbo0 + 184, inclinacion: 58, seguir: 'propulsor', ...elemento}),
      toma(r.captura + 0.4, {centro: r.e.origen, zoom: 17.05, rumbo: rumbo0 + 185, inclinacion: 60, seguir: 'propulsor', ...elemento, curva: 'suave'}),
      toma(r.captura + 2, {centro: r.e.origen, zoom: 17.3, rumbo: rumbo0 + 188, inclinacion: 62, seguir: 'propulsor', ...elemento, curva: 'suave'}),
      toma(Math.max(b, r.captura + 2.5), {centro: r.e.origen, zoom: 17.3, rumbo: rumbo0 + 189, inclinacion: 62, seguir: 'propulsor', ...elemento})];
    // Rumbos de cámara: el propulsor visto de lado (rumbo de la marcha ± 70–90°) y la torre de tres cuartos.
    const planes = {
      boostback: [r.sep + 1.2, r.sep + 4.8, (a, b) => [
        toma(a, {centro: r.e.origen, zoom: 12.4, rumbo: rumbo0 + 80, inclinacion: 48, seguir: 'propulsor', ...elemento, corte: true}),
        toma(b, {centro: r.e.origen, zoom: 12.5, rumbo: rumbo0 + 92, inclinacion: 48, seguir: 'propulsor', ...elemento})]],
      aterrizaje: r.torre ? [r.captura - 5.5, r.captura + 2.6, llegada] : [r.captura - 4.6, r.captura - 1.4, (a, b) => [
        toma(a, {centro: r.e.origen, zoom: 11.9, rumbo: rumbo0 - 70, inclinacion: 55, seguir: 'propulsor', ...elemento, corte: true}),
        toma(b, {centro: r.e.origen, zoom: 12.0, rumbo: rumbo0 - 60, inclinacion: 55, seguir: 'propulsor', ...elemento})]],
      captura: r.torre ? [r.captura - 5.5, r.captura + 2.6, llegada] : [r.captura - 1.4, r.captura + 2.6, (a, b) => [
        toma(a, {centro: r.e.origen, zoom: 11.9, rumbo: rumbo0 - 50, inclinacion: 55, seguir: 'propulsor', ...elemento, corte: true}),
        toma(b, {centro: r.e.origen, zoom: 11.9, rumbo: rumbo0 - 44, inclinacion: 55, seguir: 'propulsor', ...elemento})]],
    };
    // ¿Se veía la captura con la cámara original? (para anotar la que cubre el plano de llegada)
    const mCap = momentosRegreso(r).find((x) => x.id === 'captura');
    const capturaVista = veoPropulsor(camara, mCap.t, r, {torre: mCap.torre});
    for (const m of momentosRegreso(r)) {
      if (solo && !solo.includes(m.id)) continue;
      if (veoPropulsor(camara, m.t, r, {torre: m.torre})) continue;
      let [a, b, hacer] = planes[m.id];
      b = Math.min(b, r.espacio - 0.3, fin);
      if (b - a < 1.5) continue;
      // Captura justo antes de la subida al espacio: sin vuelta al plano de antes (duraría un instante); la torre sigue en
      // cuadro, el mapa se aleja de ella (SUBIDA_MAPA, src/mision-starship.ts) y la vista espacial lo releva.
      const conCaptura = m.id === 'captura' || (r.torre && m.id === 'aterrizaje');
      if (conCaptura && Number.isFinite(r.espacio) && r.espacio - b < HUECO_MINIMO_ESPACIO + SUBIDA_MAPA) b = Math.min(fin, r.espacio + Math.max(DISOLVER_ESPACIO, 1) + 0.2);
      const nuevas = hacer(a, b);
      const antes = camara.filter((k) => k.t < a - 0.02);
      const despues = camara.filter((k) => k.t > b + 0.02);
      // El plano de antes termina donde estaba (sin saltar); el de después vuelve con corte donde habría estado.
      const cierre = antes.length ? {...vistaAprox(camara, a - 0.01), id: nuevoId(), t: r2(a - 0.01)} : null;
      if (cierre) delete cierre.corte;
      const vuelta = despues.length && despues[0].corte ? null : (() => {
        const v = vistaAprox(camara, b + 0.01);
        return v ? {...v, id: nuevoId(), t: r2(b + 0.01), corte: true} : null;
      })();
      camara = [...antes, ...(cierre && cierre.t > (antes.at(-1)?.t ?? -1) ? [cierre] : []), ...nuevas,
        ...(vuelta && b + 0.01 < fin ? [vuelta] : []), ...despues].sort((x, y) => x.t - y.t);
      const qué = {boostback: en ? 'boostback burn' : 'encendido de vuelta', aterrizaje: en ? 'landing burn' : 'encendido de aterrizaje',
        captura: r.torre ? (en ? 'chopsticks catch at the tower' : 'captura con los palillos de la torre') : (en ? 'booster splashdown' : 'amerizaje del propulsor')}[m.id];
      notas.push(en
        ? `Super Heavy return (${qué}) was off camera at ${r2(m.t)} s: added a shot ${r2(a)}–${r2(b)} s.`
        : `El regreso del Super Heavy (${qué}) quedaba fuera de cámara en ${r2(m.t)} s: plano añadido ${r2(a)}–${r2(b)} s.`);
      // El plano de llegada también enseña la captura: si tampoco se veía, se anota (el bucle ya la verá en cámara).
      const mc = momentosRegreso(r).find((x) => x.id === 'captura');
      if (r.torre && m.id === 'aterrizaje' && !capturaVista && (!solo || solo.includes('captura'))) {
        const q2 = en ? 'chopsticks catch at the tower' : 'captura con los palillos de la torre';
        notas.push(en
          ? `Super Heavy return (${q2}) was off camera at ${r2(mc.t)} s: added a shot ${r2(a)}–${r2(b)} s.`
          : `El regreso del Super Heavy (${q2}) quedaba fuera de cámara en ${r2(mc.t)} s: plano añadido ${r2(a)}–${r2(b)} s.`);
      }
    }
  }
  return {camara, notas};
};

/** Zoom mínimo del seguimiento del despegue: la pila (121 m) a escala real se lee (≥ 4 % del alto) sin agrandarla. */
export const ZOOM_DESPEGUE = 14.5;
/**
 * Despegue y ascenso legibles en TODO lanzamiento de Starship (render del PC del usuario, 12-11, plan del chat: de ~4,5 a
 * ~13 s una vista amplia de la costa con el cohete como un punto blanco y, a los 13 s, un corte a seguimiento donde
 * aparecía de golpe agrandado ×60). Si entre el encendido y el Max-Q la cámara no sigue de cerca a la pila, se inserta UN
 * plano que la sigue desde el despegue y se abre poco a poco (z15 → z12,6) mientras sube: el agrandamiento de lectura
 * entra suave con la altura (src/mision-starship.ts, factorLectura) y el tamaño en pantalla lo da la cámara. Devuelve
 * {camara, notas}; idempotente; no toca una cámara vacía.
 */
export const ascensoVisible = (p, {nuevoId = () => Math.random().toString(36).slice(2, 10), en = false} = {}) => {
  let camara = [...(p?.camara ?? [])].sort((a, b) => a.t - b.t);
  const notas = [];
  if (!camara.length) return {camara, notas};
  for (const e of (p?.elementos ?? []).filter((x) => x && !x.oculto && x.tipo === 'ataque' && x.modo === 'lanzamiento' && !x.vehiculo && Array.isArray(x.origen))) {
    let plan;
    try { plan = planMision(e.fases); } catch { continue; }
    const d = e.desde ?? 0;
    const t0 = d + plan.en.despegue;
    const a = Math.max(0, r2(t0 + 2.3));
    const b = r2(d + Math.min(plan.en.maxq + 4, plan.en.separacion - 1));
    const sigue = (t) => {
      const x = enT(camara, t);
      return x && x.pl[0].seguir === 'starship' && (!x.pl[0].elemento || x.pl[0].elemento === e.id) && x.k.zoom >= 12.4;
    };
    const muestras = [t0 + 3, t0 + 5, d + plan.en.maxq];
    const cerca = enT(camara, t0 + 3)?.k.zoom >= ZOOM_DESPEGUE - 0.6;
    if (muestras.every(sigue) && cerca) continue;
    const rumbo0 = Number.isFinite(e.sitio?.rumbo) ? e.sitio.rumbo : 97;
    const elemento = e.id ? {elemento: e.id} : {};
    const toma = (t, extra) => ({id: nuevoId(), t: r2(t), curva: 'suave', vuelo: false, centro: e.origen, seguir: 'starship', ...elemento, ...extra});
    const nuevas = [toma(a, {zoom: 15.0, rumbo: rumbo0 + 105, inclinacion: 58, corte: true}),
      toma(Math.min(b - 0.5, a + 2.6), {zoom: 14.3, rumbo: rumbo0 + 99, inclinacion: 48}),
      toma(b, {zoom: 12.6, rumbo: rumbo0 + 87, inclinacion: 48})];
    const antes = camara.filter((k) => k.t < a - 0.02);
    const despues = camara.filter((k) => k.t > b + 0.02);
    const cierre = antes.length ? {...vistaAprox(camara, a - 0.01), id: nuevoId(), t: r2(a - 0.01)} : null;
    if (cierre) delete cierre.corte;
    const vuelta = despues.length && despues[0].corte ? null : (() => {
      const v = vistaAprox(camara, b + 0.01);
      return v ? {...v, id: nuevoId(), t: r2(b + 0.01), corte: true} : null;
    })();
    camara = [...antes, ...(cierre && cierre.t > (antes.at(-1)?.t ?? -1) ? [cierre] : []), ...nuevas, ...(vuelta ? [vuelta] : []), ...despues]
      .sort((x, y) => x.t - y.t);
    notas.push(en ? `Starship liftoff and ascent were not followed up close: added a tracking shot ${a}–${b} s.`
      : `El despegue y el ascenso de Starship no se seguían de cerca: plano de seguimiento añadido ${a}–${b} s.`);
  }
  return {camara, notas};
};
