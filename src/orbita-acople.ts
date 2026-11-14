// Llegada a órbita y acoplamiento (CONCEPTO) de la misión de Starship: datos puros, sin Three.js (se prueban en node,
// scripts/prueba-orbita-acople.mjs). La vista que los pinta es src/vista-espacial.ts.
//
// PERFIL TÍPICO, no telemetría de un vuelo concreto:
//  · Ascenso, separación en caliente y SECO: los de src/mision-starship.ts (vuelos de prueba 5 y 6 de SpaceX, oct.–nov. de
//    2024: Max-Q T+1:02, MECO T+2:36, separación en caliente T+2:41, SECO ~T+8:40). Esos vuelos fueron suborbitales; aquí el SECO se
//    toma como inserción en una órbita baja (perfil típico de una misión orbital de Starship, sin vuelo publicado aún).
//  · Encuentro y acoplamiento: fases de la NASA para los vehículos que visitan la Estación Espacial Internacional —
//    maniobras de faseo, elipsoide de aproximación (4 × 2 × 2 km), esfera de exclusión (200 m de radio), puntos de espera
//    (Dragon: 220 m y 20 m, eje de atraque) y contacto lento (~0,1 m/s, International Docking System Standard, IDSS).
//    Fuentes: NASA, «ISS Visiting Vehicle» / «Rendezvous and Proximity Operations» (blogs de misión Crew y CRS); IDSS
//    Interface Definition Document (rev. E); NASA HLS (demostración de trasvase de propelente entre dos Starship).
//  · Trasvase de propelente entre dos Starship popa con popa: según las ilustraciones de SpaceX y NASA HLS. Concepto.
// Escala real: longitudes en metros, nada agrandado (un marcador de pantalla señala lo que está lejos).

export type FaseAcople = 'insercion' | 'faseo' | 'aproximacion' | 'alineacion' | 'atraque' | 'acoplado';
export const FASES_ACOPLE: FaseAcople[] = ['insercion', 'faseo', 'aproximacion', 'alineacion', 'atraque', 'acoplado'];
/** Fracción del tramo espacial en la que empieza cada fase (el reloj es comprimido: horas en segundos). */
export const INICIO_FASE: Record<FaseAcople, number> = {
  insercion: 0, faseo: 0.16, aproximacion: 0.3, alineacion: 0.52, atraque: 0.66, acoplado: 0.86,
};

export const TEXTOS_FASE: Record<FaseAcople, {es: string; en: string; notaEs: string; notaEn: string}> = {
  insercion: {es: 'Inserción en órbita', en: 'Orbit insertion', notaEs: 'Motores apagados (SECO): órbita baja',
    notaEn: 'Engines off (SECO): low Earth orbit'},
  faseo: {es: 'Faseo', en: 'Phasing', notaEs: 'Encendidos para alcanzar al objetivo (horas)',
    notaEn: 'Burns to catch up with the target (hours)'},
  aproximacion: {es: 'Aproximación', en: 'Approach', notaEs: 'Elipsoide de 4 km → esfera de exclusión de 200 m',
    notaEn: '4 km approach ellipsoid → 200 m keep-out sphere'},
  alineacion: {es: 'Alineación', en: 'Alignment', notaEs: 'Espera a 20 m sobre el eje de atraque',
    notaEn: 'Hold at 20 m on the docking axis'},
  atraque: {es: 'Atraque', en: 'Docking', notaEs: 'Avance lento a ~0,1 m/s hasta el contacto',
    notaEn: 'Slow closing at ~0.1 m/s until contact'},
  acoplado: {es: 'Acoplados', en: 'Docked', notaEs: 'Captura firme y trasvase', notaEn: 'Hard capture and transfer'},
};

/** Hitos de distancia entre puertos (m) al empezar cada fase. Aproximación: del borde del elipsoide al punto de espera
 * de 220 m (dentro, la esfera de exclusión de 200 m); alineación: de 220 m a la espera de 20 m; atraque: de 20 m a 0. */
export const DISTANCIA_HITO: Record<FaseAcople, number> = {
  insercion: Infinity, faseo: 50000, aproximacion: 4000, alineacion: 220, atraque: 20, acoplado: 0,
};
export const ELIPSOIDE_M = 4000;
export const ESFERA_EXCLUSION_M = 200;
export const VELOCIDAD_CONTACTO = 0.1; // m/s (IDSS)

/** Fase en la fracción u (0–1) del tramo espacial y su progreso (0–1) dentro de ella. */
export const faseAcople = (u: number): {fase: FaseAcople; k: number; indice: number} => {
  const x = Math.min(Math.max(u, 0), 1);
  let i = FASES_ACOPLE.length - 1;
  while (i > 0 && x < INICIO_FASE[FASES_ACOPLE[i]]) i--;
  const fase = FASES_ACOPLE[i];
  const fin = i + 1 < FASES_ACOPLE.length ? INICIO_FASE[FASES_ACOPLE[i + 1]] : 1;
  return {fase, k: Math.min(1, (x - INICIO_FASE[fase]) / Math.max(1e-6, fin - INICIO_FASE[fase])), indice: i};
};

const suave = (k: number) => k * k * (3 - 2 * k);

/**
 * Distancia (m) entre el puerto de la nave que se acerca y el del objetivo en la fracción u, sobre el eje de atraque, y
 * desfase radial (m, la nave llega desde abajo en la aproximación y se pone en el eje antes de la alineación).
 * Infinity en la inserción (el objetivo está a cientos de km). Nunca negativa: no hay interpenetración.
 */
export const distanciaAcople = (u: number): {d: number; radial: number} => {
  const {fase, k} = faseAcople(u);
  if (fase === 'insercion') return {d: Infinity, radial: 0};
  if (fase === 'acoplado') return {d: 0, radial: 0};
  const i = FASES_ACOPLE.indexOf(fase);
  const a = DISTANCIA_HITO[fase];
  const b = DISTANCIA_HITO[FASES_ACOPLE[i + 1]];
  let d: number;
  if (fase === 'atraque') d = a * (1 - k); // velocidad constante hasta el contacto, como en la realidad
  else d = Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * suave(k)); // los tramos largos, en escala logarítmica
  const radial = fase === 'faseo' ? -0.12 * d : fase === 'aproximacion' ? -0.12 * d * (1 - suave(k)) : 0;
  return {d: Math.max(0, d), radial};
};

// ── Objetivos de acoplamiento (con punto de enganche para estaciones reales) ───────────────────────────────────────

export type ObjetivoAcople = {
  id: string;
  nombre: string;
  nombre_en: string;
  /** Extensión del cuerpo (m) detrás del puerto, a lo largo del eje de atraque (el cuerpo queda en x ≤ 0). */
  largo: number;
  /** Radio (m) de la envolvente alrededor del eje (paneles y módulos incluidos). */
  radio: number;
  /** Cómo encara la nave que llega: 'proa' (puerto en la punta, carga) o 'popa' (trasvase de propelente). */
  encara: 'proa' | 'popa';
  /** Qué se hace una vez acoplados. */
  trasvase: {es: string; en: string};
  /** Concepto (marca visible) o estación real con su fuente. */
  concepto: boolean;
  fuente?: {es: string; en: string};
  /** Puerto real en el que se acopla (estaciones reales), con su nombre. */
  puerto?: {id: string; es: string; en: string};
  /** Corredor de llegada real (R-bar / V-bar) y cierre final (m/s), para los rótulos. */
  aproximacion?: {eje: {es: string; en: string}; cierre: number};
};

/** Starship (nave): 52,1 m de alto y 9 m de diámetro (la misma pieza del catálogo, src/modelos-nuevos.ts). */
export const STARSHIP_M = {largo: 52.1, diametro: 9};

const OBJETIVOS: Record<string, ObjetivoAcople> = {
  estacion: {id: 'estacion', nombre: 'Estación genérica', nombre_en: 'Generic station', largo: 46, radio: 36, encara: 'proa',
    trasvase: {es: 'Trasvase de carga', en: 'Cargo transfer'}, concepto: true},
  deposito: {id: 'deposito', nombre: 'Starship depósito', nombre_en: 'Starship depot', largo: STARSHIP_M.largo,
    radio: STARSHIP_M.diametro / 2, encara: 'popa', trasvase: {es: 'Trasvase de propelente', en: 'Propellant transfer'}, concepto: true},
};

/**
 * Punto de enganche para estaciones reales (rama espacio-estaciones: ISS, Tiangong): registra un objetivo con sus medidas
 * reales y su fuente. Su modelo 3D se registra en src/vista-espacial.ts (registrarModeloObjetivo).
 */
export const registrarObjetivoAcople = (o: ObjetivoAcople) => {
  OBJETIVOS[o.id] = o;
};
export const objetivoAcople = (id?: string | null): ObjetivoAcople => OBJETIVOS[id ?? ''] ?? OBJETIVOS.estacion;
export const objetivosAcople = () => Object.keys(OBJETIVOS);

/**
 * Extensiones a lo largo del eje de atraque (x, m) de los dos cuerpos con el puerto del objetivo en 0 y el de la nave a
 * `d`: el objetivo ocupa [-largo, 0] y la nave [d, d + 52,1]. Solape > 0 = interpenetración.
 */
export const solapeAcople = (d: number, objetivo: ObjetivoAcople) => {
  const obj: [number, number] = [-objetivo.largo, 0];
  const nave: [number, number] = [d, d + STARSHIP_M.largo];
  return Math.max(0, Math.min(obj[1], nave[1]) - Math.max(obj[0], nave[0]));
};

// ── Órbita (física sencilla) ────────────────────────────────────────────────────────────────────────────────────

const MU = 398600.4418; // km³/s² (GM de la Tierra)
export const R_TIERRA_KM = 6371;
/** Velocidad orbital circular (km/s) a una altitud (km). */
export const velocidadOrbital = (altKm: number) => Math.sqrt(MU / (R_TIERRA_KM + altKm));
/** Periodo orbital (min). */
export const periodoOrbital = (altKm: number) => (2 * Math.PI * Math.sqrt((R_TIERRA_KM + altKm) ** 3 / MU)) / 60;

/** Opciones de la llegada a órbita de un lanzamiento (elemento ataque en modo lanzamiento, campo «orbita»). */
export type OpcionesOrbita = {
  /** 'estacion' (genérica), 'deposito' (otra Starship) o el id de una estación registrada. */
  objetivo: string;
  /** Qué lleva la nave (texto corto del rótulo), p. ej. «Carga desde Necoclí». */
  carga?: string;
  /** Segundos de vídeo del tramo espacial (inserción → acoplados). */
  duracion: number;
  /** Altitud de la órbita (km). Por defecto 400 (órbita baja típica de una estación). */
  altitudKm?: number;
};
export const DURACION_ESPACIO = 30;

/** Segundo de vídeo (desde `desde` del elemento) en que empieza la vista espacial: el SECO (fase «orbita»). */
export const inicioEspacio = (enOrbita: number) => enOrbita - 0.5;
/**
 * Subida al espacio (queja del 10-11: «el paso de la Tierra al espacio es una mierda»): la vista espacial empieza
 * PRELUDIO_ESPACIO s antes del SECO con la cámara donde estaba la del mapa (detrás de la nave, mirando 35° hacia abajo y
 * con el mismo rumbo), se funde con el mapa en DISOLVER_ESPACIO s mientras las dos miran al suelo (sin negro ni gris
 * entre medias) y sube hasta el plano de la inserción mientras la Tierra se curva con su limbo azul. La misma cifra usa
 * servidor/regreso-propulsor.mjs para que la captura del propulsor acabe antes.
 */
// 13-11 (auditoría, «corte seco Tierra → órbita»: de la torre con el propulsor capturado a la nave ya en órbita, sin el
// ascenso de la nave ni el paso por la atmósfera): la subida es ahora un tramo continuo. El mapa se eleva desde la torre
// (SUBIDA_MAPA s, hasta ZOOM_RELEVO), la vista espacial lo releva con la MISMA cámara (posición, rumbo e inclinación
// del mapa, el Sol y la Tierra real bajo ella), sigue subiendo, gira hacia la nave por el nadir y vuela hasta ella
// (pivote en la nave, distancia logarítmica), la acompaña con los motores encendidos y la telemetría hasta el SECO, y
// enlaza con el plano de la inserción. PRELUDIO_ESPACIO = segundos de ese tramo 3D antes de la inserción.
export const PRELUDIO_ESPACIO = 8;
/** Segundos de la subida del mapa (la cámara se aleja de la torre) antes de que la vista espacial la releve. */
export const SUBIDA_MAPA = 2.5;
/** Zoom de referencia del mapa en el relevo: ~0,45 km por píxel, la resolución de la tesela fina de la Tierra (0,49). */
export const ZOOM_RELEVO = 7.6;
/** Inclinación del mapa en el relevo: sin horizonte plano en cuadro (lo curvo lo pone la esfera). */
export const INCLINACION_RELEVO = 40;
/**
 * Tope de saturación por píxel del agua vista desde la órbita (14-11, «relevo cero»): el mismo en la Tierra 3D de la subida
 * (src/vista-espacial.ts, marTope) y en el mapa que sube hacia ella (src/overlay.ts, aireMarOrbita). Fotos de la ISS del
 * mismo mar (ISS054-E-44629, Caribe en oblicuo con 24 mm; ISS016-E-31969, golfo de Urabá): la mitad oscura del agua da
 * saturación 0,31–0,40 y R/B 0,61–0,69; el Caribe hondo del mapa a z8–10 daba 0,57–0,60 y R/B 0,40–0,43 (azul de tinta).
 */
export const MAR_TOPE_ORBITA = 0.45;
/**
 * Aire de la columna sobre el agua vista desde la órbita (14-11): la luz que dispersa el aire entre la cámara y el mar, que
 * el mapa no pinta (su perspectiva aérea solo cuenta la distancia horizontal). El Caribe hondo del mapa (21, 35, 53) con
 * el 15 % del tinte frío del aire de la perspectiva aérea (200, 214, 228, src/perspectiva-aerea.ts) en modo pantalla da
 * (48, 63, 80); la mitad oscura del mar en ISS054-E-44629 (Caribe, 24 mm) mide (47, 63, 78) y en el golfo de Urabá
 * (ISS016-E-31969) (46, 60, 67), luminancia 0,23–0,24 (el crítico juzga «casi negro» < 0,18; Sentinel-2 del golfo 0,24).
 */
export const AIRE_MAR_ORBITA = 0.15;
export const TINTE_AIRE_ORBITA: readonly [number, number, number] = [200, 214, 228];
/** Altura de escala de la atmósfera (km): la fracción del aire que hay bajo una cámara a h km es 1 − e^(−h/H). */
export const ALTURA_ESCALA_AIRE_KM = 8.5;
// 12-11 (render del PC del usuario): el fundido encadenado de 2 s dejaba la torre fantasma sobre la Tierra. Ahora el
// fundido solo une dos vistas con la MISMA cámara y el mismo suelo (13-11): 0,4 s (≤ 0,4 s pedido).
export const DISOLVER_ESPACIO = 0.4;

/** Rótulo de la marca de concepto (siempre visible en la vista espacial). */
export const MARCA_CONCEPTO = {es: 'CONCEPTO · perfil típico · escala real', en: 'CONCEPT · typical profile · true scale'};
export const FUENTE_ACOPLE = {
  es: 'Perfil típico: SpaceX (vuelos de prueba de Starship), NASA (encuentro y acoplamiento con la ISS; HLS) e IDSS',
  en: 'Typical profile: SpaceX (Starship test flights), NASA (ISS rendezvous and docking; HLS) and IDSS',
};

/**
 * Textos de la misión orbital que el chat y la plantilla «carga-estacion» escriben en español (la carga, «Carga desde
 * Necoclí», y la línea de fuente con FUENTE_ACOPLE y «sitio hipotético»), en el idioma del vídeo. En el reel en inglés
 * salían «Carga desde Necoclí» y «PERFIL TÍPICO: SPACEX (VUELOS DE PRUEBA…) · SITIO HIPOTÉTICO» (12-11).
 */
export const textoOrbitaEnIdioma = (texto: string, en: boolean) => {
  if (!texto) return texto;
  if (en) {
    return texto.split(FUENTE_ACOPLE.es).join(FUENTE_ACOPLE.en)
      .replace(/sitio hipotético ajustado/gi, 'hypothetical site, adjusted')
      .replace(/sitio hipotético/gi, 'hypothetical site')
      .replace(/^Carga (?:desde|de) (.+)$/i, 'Cargo from $1');
  }
  return texto.split(FUENTE_ACOPLE.en).join(FUENTE_ACOPLE.es)
    .replace(/hypothetical site, adjusted/gi, 'sitio hipotético ajustado')
    .replace(/hypothetical site/gi, 'sitio hipotético')
    .replace(/^Cargo from (.+)$/i, 'Carga desde $1');
};

/** Rótulos de datos de la vista espacial (src/vista-espacial.ts), en los dos idiomas. */
export const ROTULOS = {
  altitud: {es: 'Altitud', en: 'Altitude'},
  vuelta: {es: 'Una vuelta', en: 'One orbit'},
  distancia: {es: 'Distancia', en: 'Distance'},
  cierre: {es: 'Cierre', en: 'Closing'},
  esfera: {es: 'Esfera de exclusión: 200 m', en: 'Keep-out sphere: 200 m'},
  puerto: {es: 'Puerto', en: 'Port'},
};
