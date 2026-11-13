import {type Map as MapLibre, MercatorCoordinate} from 'maplibre-gl';
import type {Curva, Elemento, Keyframe, LonLat, ObjetivoSeguido} from './proyecto';
import {fraccionCentroOptico} from '../servidor/reencuadre.mjs';
import {ALTO_REFERENCIA, CAMPO_VERTICAL} from './camara-constantes.ts';

/**
 * Vista de la cámara. `elevacion` (m sobre el mar) levanta el punto al que mira: la cámara de seguimiento mira al
 * vehículo a su altitud, no al suelo bajo él (MapLibre lo admite en jumpTo).
 */
export type Vista = {centro: LonLat; zoom: number; rumbo: number; inclinacion: number; elevacion?: number;
  /** Profundidad de campo del plano (rack_focus): fracción del alto donde cae la franja nítida (0 arriba, 1 abajo). */
  foco?: number;
  /** Cuánto más desenfoca la lente fuera de la franja nítida (1 = la del estilo). */
  apertura?: number};

/** Punto que sigue una cámara de seguimiento en el segundo t: [lon, lat] y elevación (m). */
export type Seguido = {centro: LonLat; elevacion: number};
type Resolutor = (objetivo: ObjetivoSeguido, elemento: string | undefined, elementos: readonly Elemento[], t: number) => Seguido | null;
let resolutor: Resolutor | null = null;
/**
 * Registra quién sabe dónde está cada vehículo (src/mision-starship.ts, al cargarse). Así este módulo no arrastra Three.js
 * (scripts/prueba-camara.mjs lo empaqueta para node).
 */
/**
 * Ajuste automático de la vista en un tramo del vídeo (src/mision-starship.ts: la subida del mapa antes de la vista
 * espacial; auditoría del 13-11, «corte seco Tierra → órbita»). Recibe la vista ya resuelta y la devuelve cambiada.
 */
type AjusteVista = (v: Vista, elementos: readonly Elemento[], t: number) => Vista;
let ajusteVista: AjusteVista | null = null;
export const registrarAjusteVista = (a: AjusteVista) => {
  ajusteVista = a;
};
export const registrarSeguimiento = (r: Resolutor) => {
  resolutor = r;
};

/**
 * Pone la vista en el mapa (jumpTo) con la elevación del punto mirado (0 = el suelo). Con elevación, el centro deja de
 * pegarse al suelo: si no, MapLibre la devuelve a 0 en el siguiente pintado (sin relieve) o a la del relieve.
 */
export const ponerVista = (map: MapLibre, v: Vista, desfase: number) => {
  const elevacion = v.elevacion ?? 0;
  map.setCenterClampedToGround(!(elevacion > 0));
  map.jumpTo({center: v.centro, zoom: v.zoom + desfase, bearing: v.rumbo, pitch: v.inclinacion, elevation: elevacion,
    padding: paddingOptico(map)});
};

/**
 * Centro óptico del reel (docs/REELS-ESPECIFICACION.md §7.1): en 9:16 el centro de cada toma (el sujeto) se pinta en
 * y = 760 de 1920, el centro de la franja B, y no en el centro del cuadro, que cae sobre la leyenda fija. Se hace con un
 * desplazamiento de lente (padding de MapLibre: mueve el punto principal de la proyección, no recorta nada); la
 * perspectiva sale de ahí. En los demás formatos, sin desplazamiento. El mismo modelo usan servidor/reencuadre.mjs
 * (desfaseOptico) y el revisor.
 */
export const paddingOptico = (map: MapLibre) => {
  const cont = map.getContainer();
  const [W, H] = [cont.clientWidth, cont.clientHeight];
  const f = fraccionCentroOptico(W, H);
  // Centro de la zona con padding = (arriba + (H − abajo)) / 2 = f·H con arriba = 0 → abajo = H·(1 − 2f).
  return {top: 0, left: 0, right: 0, bottom: f < 0.5 ? Math.round(H * (1 - 2 * f) * 100) / 100 : 0};
};

/**
 * Los zooms del proyecto son "de referencia": los de un encuadre de 540 px CSS de alto.
 * Al pintar en un encuadre de otra altura (otra pantalla, vista previa, exportación) se
 * corrige con este desfase, así el proyecto se ve igual en cualquier ordenador y formato.
 */
export {ALTO_REFERENCIA} from './camara-constantes.ts';
export const desfaseZoom = (altoCss: number) => Math.log2(Math.max(1, altoCss) / ALTO_REFERENCIA);
/** Ancho CSS del encuadre de referencia para un formato (960 en 16:9). El render y el editor pintan a este tamaño. */
export const anchoReferencia = (ancho: number, alto: number) => (ALTO_REFERENCIA * ancho) / alto;

/**
 * Campo de visión vertical de la cámara (grados). El de MapLibre (36,87°) exagera la perspectiva: lo de abajo sale
 * 3,3–3,7 veces más grande que lo de arriba; CaspianReport mide 32,2° (focal de 935 px a 540 de alto) y 2,4–3,0.
 */
export {CAMPO_VERTICAL} from './camara-constantes.ts';
/**
 * Zoom al que se ve el SUELO en una vista: el de la vista, salvo con la cámara de seguimiento, que mira a un punto
 * en el aire y tiene el suelo mucho más lejos (a 70 km de altura, 3–4 niveles menos). Para el nivel de detalle de las
 * teselas (relieve, costas): con el zoom del vehículo se pedían miles de teselas de relieve z12 y se veían sus juntas.
 */
export const zoomSuelo = (v: Vista) => {
  if (!v.elevacion) return v.zoom;
  const mpp = (40075016.686 * Math.cos((v.centro[1] * Math.PI) / 180)) / (512 * 2 ** v.zoom);
  const D = (0.5 / Math.tan((CAMPO_VERTICAL * Math.PI) / 360)) * ALTO_REFERENCIA * mpp;
  // El suelo del borde de arriba del cuadro (el rayo más tendido), no el del centro: el render pide un solo nivel de
  // relieve para todo el cuadro, y con el del centro las teselas del fondo salían diminutas y se veían sus juntas.
  const rayo = Math.min(80, v.inclinacion + CAMPO_VERTICAL / 2);
  const suelo = D + v.elevacion / Math.max(0.17, Math.cos((rayo * Math.PI) / 180));
  return v.zoom - Math.log2(suelo / D) - 0.5;
};

/** Inclinación de los planos de CaspianReport (elipse de los puntos de ciudad: 56–61°). */
export const INCLINACION_POR_DEFECTO = 58;
/**
 * Por encima de esta inclinación asoma el horizonte (inclinación + campo/2 ≥ 85°) y el atlas no tiene cielo.
 * Medio grado de margen.
 */
export const INCLINACION_MAXIMA = 85 - CAMPO_VERTICAL / 2 - 0.5;

const CURVAS: Record<Curva, (x: number) => number> = {
  lineal: (x) => x,
  suave: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  entrada: (x) => x * x * x,
  salida: (x) => 1 - Math.pow(1 - x, 3),
  // Velocidad constante con rampas de entrada y salida del 20 % (pico 1,25 veces la media, frente a 1,5 de 'suave'):
  // CaspianReport mueve la cámara a ritmo fijo dentro del plano (pasos iguales ±2 % en 7 de 7 secuencias).
  crucero: (x) => (x < 0.2 ? (1.25 * x * x) / 0.4 : x > 0.8 ? 1 - (1.25 * (1 - x) ** 2) / 0.4 : 1.25 * (x - 0.1)),
};

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

const lerpAngulo = (a: number, b: number, p: number) => {
  let d = ((b - a + 540) % 360) - 180;
  return a + d * p;
};

export const ordenar = (kfs: Keyframe[]) => [...kfs].sort((a, b) => a.t - b.t);

/**
 * Planos de la pieza: las tomas agrupadas entre cortes. Una toma con `corte` empieza un plano nuevo: la cámara salta
 * a ella sin interpolar desde la anterior (como el montaje de CaspianReport, que corta cada ~5 s).
 */
export const planosDe = (kfs: Keyframe[]): Keyframe[][] => {
  const planos: Keyframe[][] = [];
  for (const k of ordenar(kfs)) {
    if (!planos.length || k.corte) planos.push([k]);
    else planos[planos.length - 1].push(k);
  }
  return planos;
};

/** Segundos de cada corte, de menor a mayor. */
export const cortesDe = (kfs: Keyframe[]) => planosDe(kfs).slice(1).map((pl) => pl[0].t);

/** Índice del plano que se ve en el segundo `t` (0 antes del primer corte). */
export const planoEn = (cortes: number[], t: number) => {
  let i = 0;
  while (i < cortes.length && t >= cortes[i]) i++;
  return i;
};

/**
 * Deriva tras la última toma de un plano: la cámara no se queda muerta, sigue acercándose 0,03 niveles/s y girando
 * 0,6°/s, como un operador que mantiene el plano vivo. Entra con una rampa de 1,5 s para no pasar de golpe de la
 * velocidad cero de la toma a la de la deriva (s = dt²/3 empalma en valor y en velocidad con dt − 0,75).
 */
export const derivaTras = (dt: number) => {
  const s = dt < 1.5 ? (dt * dt) / 3 : dt - 0.75;
  // Acotada: pasados DERIVA_LIBRE «segundos de deriva» frena poco a poco (empalma en valor y velocidad) hacia un tope
  // de DERIVA_LIBRE + DERIVA_FRENO. Un plano largo sin tomas al final no acaba girado ni acercado sin límite.
  return s <= DERIVA_LIBRE ? s : DERIVA_LIBRE + DERIVA_FRENO * (1 - Math.exp(-(s - DERIVA_LIBRE) / DERIVA_FRENO));
};
/** Deriva a velocidad de crucero: 6 s (zoom +0,18, giro 3,6°); luego frena hacia un tope de 9 (zoom +0,27, giro 5,4°). */
const DERIVA_LIBRE = 6;
const DERIVA_FRENO = 3;

/**
 * Sentido del giro de la deriva: el del último tramo del plano (si la cámara venía girando a la derecha, sigue a la
 * derecha; invertirlo daba un tirón al final). Sin giro en el plano (o una sola toma), el de siempre: −0,6°/s.
 */
const sentidoDeriva = (kfs: Keyframe[]) => {
  if (kfs.length < 2) return -1;
  const d = kfs[kfs.length - 1].rumbo - kfs[kfs.length - 2].rumbo;
  return Math.abs(d) > 0.5 ? Math.sign(d) : -1;
};

/**
 * Vista de la cámara en el segundo `t`. El centro se interpola en Mercator (lo que
 * el ojo percibe como línea recta en el mapa) y el zoom de forma lineal, que ya es
 * logarítmico respecto a la escala. Con `vuelo`, el zoom baja a mitad de trayecto
 * lo justo para que origen y destino quepan en pantalla. Los cortes separan planos:
 * nunca se interpola a través de un corte.
 */
export const vistaEn = (kfsDesordenados: Keyframe[], t: number, anchoPx: number, elementos?: readonly Elemento[]): Vista | null => {
  const planos = planosDe(kfsDesordenados);
  if (planos.length === 0) return null;
  let i = 0;
  while (i + 1 < planos.length && t >= planos[i + 1][0].t) i++;
  const k0 = planos[i][0];
  // Plano rasante (Keyframe.rasante, por plano): hasta 80° con el cielo y la bruma del estilo en el horizonte. Solo
  // se respeta a ras de suelo (punto seguido < 1,5 km) y en estilos con cielo (src/estilos.ts: Hiperreal); fuera, el
  // tope de siempre (sin cielo asomaba el borde del mapa).
  const rasante = Boolean(k0.rasante);
  const v = {...limitarInclinacion(vistaEnPlano(planos[i], t, anchoPx), rasante ? INCLINACION_RASANTE : INCLINACION_MAXIMA), ...opticaEnPlano(planos[i], t)};
  // Cámara de seguimiento: el plano entero mira al vehículo (centro y elevación), con el zoom, el rumbo y la
  // inclinación de sus tomas. Sin elementos (estimaciones de zoom) o sin el vehículo, se queda en las tomas.
  if (k0.pulso) {
    const d = pulsoCamara(k0.pulso, Math.max(0, t - k0.t));
    v.rumbo += d.rumbo; v.inclinacion = Math.max(0, v.inclinacion + d.inclinacion); v.zoom += d.zoom;
  }
  if (k0.seguir && elementos && resolutor) {
    const s = resolutor(k0.seguir, k0.elemento, elementos, t);
    // Inclinación tope del seguimiento: la cámara mira a un punto en el aire y a más inclinación asomaba el borde del
    // mapa con el cielo arriba (Starship desde Necoclí, 6 s a 56°). Ver INCLINACION_SEGUIR.
    // Junto al suelo (< 3 km) no asoma el horizonte: se permite el plano de lado del despegue (hasta 64°), donde la pila
    // sale por encima de su nube (crítico 11-11: a 48° el humo tapaba cohete y torre).
    // 12-11: el tope cambiaba de golpe (64° → 48° al cruzar 3 km): un cabeceo seco de la cámara en mitad del plano.
    // Ahora pasa en rampa con la altura (topeSeguimiento).
    if (s) {
      // Con la torre en cuadro (Keyframe.conTorre): el centro va del vehículo hacia la plataforma (media torre, 73 m).
      const w = Math.min(1, Math.max(0, Number(k0.conTorre) || 0));
      const lz = w ? elementos.find((e) => e.tipo === 'ataque' && e.modo === 'lanzamiento' && (!k0.elemento || e.id === k0.elemento)) : null;
      const o = lz && lz.tipo === 'ataque' ? lz.origen : null;
      const centro: LonLat = o ? [s.centro[0] + (o[0] - s.centro[0]) * w, s.centro[1] + (o[1] - s.centro[1]) * w] : s.centro;
      const elevacion = o ? s.elevacion + (ALTURA_MEDIA_TORRE - s.elevacion) * w : s.elevacion;
      const vs = {...v, centro, elevacion, inclinacion: Math.min(v.inclinacion, topeSeguimiento(elevacion, rasante))};
      return ajusteVista ? ajusteVista(vs, elementos, t) : vs;
    }
  }
  return ajusteVista && elementos ? ajusteVista(v, elementos, t) : v;
};

/**
 * Pulso de cámara (Keyframe.pulso): suma de senos de frecuencias inconmensurables (no se repite a la vista), determinista
 * en el tiempo del vídeo. Amplitudes medidas a ojo en planos de dron y de hombro de documental: el dron deriva ≤ 0,15° a
 * menos de 0,6 Hz (gimbal con viento) y el hombro tiembla ≤ 0,3° hasta 2,3 Hz. El zoom respira < 0,5 % (paso del operador).
 * Entra en 0,8 s para no dar un tirón en el corte.
 */
export const pulsoCamara = (tipo: 'mano' | 'dron', t: number) => {
  const s = (f: number, fase: number) => Math.sin(2 * Math.PI * f * t + fase);
  const entra = Math.min(1, Math.max(0, t / 0.8));
  if (tipo === 'dron') return {rumbo: entra * (0.09 * s(0.17, 0.4) + 0.05 * s(0.41, 2.1)), inclinacion: entra * (0.07 * s(0.23, 1.3) + 0.03 * s(0.57, 0.2)),
    zoom: entra * 0.003 * s(0.13, 0.9)};
  return {rumbo: entra * (0.16 * s(0.61, 0.3) + 0.07 * s(1.37, 1.9) + 0.03 * s(2.29, 4.1)),
    inclinacion: entra * (0.12 * s(0.83, 2.2) + 0.05 * s(1.71, 0.7) + 0.02 * s(2.03, 3.3)), zoom: entra * 0.004 * s(0.47, 1.1)};
};

/**
 * Óptica de las tomas (rack_focus, servidor/planos-cine.mjs): foco y apertura interpolados con la curva de cada tramo.
 * Sin tomas con foco en el plano, nada (la lente del estilo).
 */
const opticaEnPlano = (kfs: Keyframe[], t: number): Pick<Vista, 'foco' | 'apertura'> => {
  const con = kfs.filter((k) => k.foco != null || k.apertura != null);
  if (!con.length) return {};
  if (t <= con[0].t) return {foco: con[0].foco, apertura: con[0].apertura};
  const ult = con[con.length - 1];
  if (t >= ult.t) return {foco: ult.foco, apertura: ult.apertura};
  let j = 0;
  while (j + 1 < con.length && t > con[j + 1].t) j++;
  const a = con[j], b = con[j + 1];
  const p = (CURVAS[b.curva] ?? CURVAS.suave)((t - a.t) / Math.max(1e-6, b.t - a.t));
  const mezcla = (x?: number, y?: number) => (x == null ? y : y == null ? x : lerp(x, y, p));
  return {foco: mezcla(a.foco, b.foco), apertura: mezcla(a.apertura, b.apertura)};
};

/** Media altura de la torre de lanzamiento (Mechazilla, ~146 m): centro del encuadre con `conTorre`. */
export const ALTURA_MEDIA_TORRE = 73;
/** Tope de inclinación del seguimiento según la altura del punto seguido (m): rasante hasta 1 km y 80°, de lado hasta
 *  2 km (64°) y 48° desde 4 km, con rampas suaves entre medias (sin cabeceos secos dentro de un plano). */
export const topeSeguimiento = (elevacion: number, rasante = false) => {
  const r = (a: number, b: number, x: number) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  const base = INCLINACION_SEGUIR_SUELO + (INCLINACION_SEGUIR - INCLINACION_SEGUIR_SUELO) * r(2000, 4000, elevacion);
  return rasante ? INCLINACION_RASANTE + (base - INCLINACION_RASANTE) * r(1000, 2000, elevacion) : base;
};

/** Inclinación máxima de la cámara de seguimiento (medida en las hojas de Necoclí: a 56° asomaba el borde del mapa). */
export const INCLINACION_SEGUIR = 48;
/** Tope del seguimiento con el vehículo cerca del suelo (despegue, < 3 km). */
export const INCLINACION_SEGUIR_SUELO = 64;

/** La inclinación nunca deja ver el horizonte. */
export const limitarInclinacion = (v: Vista, tope = INCLINACION_MAXIMA): Vista =>
  v.inclinacion > tope ? {...v, inclinacion: tope} : v;
/** Tope de un plano rasante a ras de suelo (cielo y horizonte en cuadro; el mapa usa maxPitch 80). */
export const INCLINACION_RASANTE = 80;

const vistaEnPlano = (kfs: Keyframe[], t: number, anchoPx: number): Vista => {
  const a0 = kfs[0];
  if (t <= a0.t) return vistaDe(a0);
  const ultima = kfs[kfs.length - 1];
  if (t > ultima.t) {
    const s = derivaTras(t - ultima.t);
    const v = vistaDe(ultima);
    return {...v, zoom: v.zoom + 0.03 * s, rumbo: v.rumbo + 0.6 * sentidoDeriva(kfs) * s};
  }
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (t > b.t) continue;
    // Tramos 'suave': trayectoria continua por todas las tomas del plano (como una grúa de cine). La cámara no se
    // para en cada keyframe; solo arranca y frena al principio y al final del plano.
    if (b.curva === 'suave' && !b.vuelo) return vistaContinua(kfs, i, t);
    const p = (CURVAS[b.curva] ?? CURVAS.suave)((t - a.t) / Math.max(1e-6, b.t - a.t));

    // Longitud por el camino corto (cruzando el antimeridiano si hace falta).
    let lonB = b.centro[0];
    if (lonB - a.centro[0] > 180) lonB -= 360;
    if (lonB - a.centro[0] < -180) lonB += 360;
    const ma = MercatorCoordinate.fromLngLat(a.centro);
    const mb = MercatorCoordinate.fromLngLat([lonB, b.centro[1]]);
    const m = new MercatorCoordinate(lerp(ma.x, mb.x, p), lerp(ma.y, mb.y, p));
    const ll = m.toLngLat();
    let lon = ll.lng;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;

    let zoom = lerp(a.zoom, b.zoom, p);
    if (b.vuelo) {
      const dist = Math.hypot(mb.x - ma.x, mb.y - ma.y); // en unidades de mundo (0–1)
      const zMin = Math.min(a.zoom, b.zoom);
      // Zoom al que la distancia ocupa ~60 % del ancho del encuadre.
      const zCabe = Math.log2((0.6 * anchoPx) / Math.max(1e-9, dist * 512));
      const bajada = Math.max(0, zMin - zCabe) + 0.25;
      zoom -= bajada * Math.sin(Math.PI * p);
    }
    return {
      centro: [lon, ll.lat],
      zoom: Math.max(0, zoom),
      rumbo: lerpAngulo(a.rumbo, b.rumbo, p),
      inclinacion: lerp(a.inclinacion, b.inclinacion, p),
    };
  }
  return vistaDe(ultima);
};

/**
 * Interpolación de Hermite monótona (sin pasarse de las tomas) por todos los keyframes del plano. La velocidad en
 * cada toma intermedia es la media de los tramos vecinos; en la primera, en la última y junto a un vuelo, cero.
 */
const vistaContinua = (kfs: Keyframe[], i: number, t: number): Vista => {
  // Canales: x e y en Mercator, zoom, rumbo (desenrollado) e inclinación.
  let lonPrevia = kfs[0].centro[0];
  let rumboPrevio = kfs[0].rumbo;
  const canales = kfs.map((k) => {
    let lon = k.centro[0];
    while (lon - lonPrevia > 180) lon -= 360;
    while (lon - lonPrevia < -180) lon += 360;
    lonPrevia = lon;
    const rumbo = rumboPrevio + (((k.rumbo - rumboPrevio + 540) % 360) - 180);
    rumboPrevio = rumbo;
    const m = MercatorCoordinate.fromLngLat([lon, k.centro[1]]);
    return [m.x, m.y, k.zoom, rumbo, k.inclinacion];
  });
  const quieta = (k: number) => k <= 0 || k >= kfs.length - 1 || kfs[k].vuelo || kfs[k + 1].vuelo
    || kfs[k].curva !== 'suave' || kfs[k + 1].curva !== 'suave';
  const tangente = (k: number, c: number) => quieta(k) ? 0
    : (canales[k + 1][c] - canales[k - 1][c]) / Math.max(1e-6, kfs[k + 1].t - kfs[k - 1].t);
  const a = kfs[i];
  const b = kfs[i + 1];
  const dt = Math.max(1e-6, b.t - a.t);
  const s = Math.min(1, Math.max(0, (t - a.t) / dt));
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
  const h10 = s ** 3 - 2 * s ** 2 + s;
  const h01 = -2 * s ** 3 + 3 * s ** 2;
  const h11 = s ** 3 - s ** 2;
  const v = canales[0].map((_, c) => {
    const p1 = canales[i][c];
    const p2 = canales[i + 1][c];
    const d = (p2 - p1) / dt;
    let m1 = tangente(i, c);
    let m2 = tangente(i + 1, c);
    // Fritsch–Carlson: sin rebotes ni pasarse del valor de la toma.
    if (Math.abs(d) < 1e-12) m1 = m2 = 0;
    else {
      if (m1 / d < 0) m1 = 0;
      if (m2 / d < 0) m2 = 0;
      const al = m1 / d;
      const be = m2 / d;
      const r = al * al + be * be;
      if (r > 9) {
        const tau = 3 / Math.sqrt(r);
        m1 = tau * al * d;
        m2 = tau * be * d;
      }
    }
    return h00 * p1 + h10 * dt * m1 + h01 * p2 + h11 * dt * m2;
  });
  const ll = new MercatorCoordinate(v[0], v[1]).toLngLat();
  let lon = ll.lng;
  while (lon > 180) lon -= 360;
  while (lon < -180) lon += 360;
  return {centro: [lon, ll.lat], zoom: Math.max(0, v[2]), rumbo: ((v[3] % 360) + 540) % 360 - 180, inclinacion: v[4]};
};

const vistaDe = (k: Keyframe): Vista => ({
  centro: k.centro,
  zoom: k.zoom,
  rumbo: k.rumbo,
  inclinacion: k.inclinacion,
});
