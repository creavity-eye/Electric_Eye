// Render en paralelo por tramos (12-11, queja del usuario: el reel Necoclí → ISS a 1920×1080 iba a 0,34 fotogramas/s,
// ~1 h 40 min, y la barra de progreso volvía atrás en cada reintento).
// El vídeo se parte en PIEZAS contiguas de ~10 s (múltiplo de la hoja de contactos: 2 s) y N páginas (cada una en su
// navegador, con su propio proceso de GPU) las dibujan a la vez. Cada pieza es un MP4 que empieza en fotograma clave; al
// final se unen SIN recodificar (se copian los paquetes H.264 con mediabunny en node: funciona igual en Windows, sin ffmpeg).
// Aquí está lo que no depende del navegador: el reparto, cuántos tramos, el progreso monótono, combinar el control de
// calidad de todas las piezas y unir los MP4. Pruebas: scripts/prueba-render-tramos.mjs.
import {cpus, freemem, totalmem} from 'node:os';

import {analizarCambios, combinarCalidad, fotogramasPorHoja, medirHervor} from './calidad-video.mjs';
import {qpVideo} from './h264-qp.mjs';
import {DISOLVER_ESPACIO, PRELUDIO_ESPACIO, planMision} from './regreso-propulsor.mjs';

export {analizarCambios, combinarCalidad, fotogramasPorHoja, medirHervor};

/**
 * Codificador del render (29-11, juez del PC: el render del 23-11 16:50 salió a 6,5 Mbps, yuvj420p, con UNA página y por
 * tanto con el codificador de la tarjeta, Media Foundation en Windows, cuyo QP no se sabe). Siempre el de la CPU (OpenH264 del
 * navegador, el mismo en Windows y Linux): las piezas casan, el vídeo es igual en el PC y aquí, sale en rango de vídeo
 * (yuv420p, no el completo) y su calidad está medida: con el máster de 21,8 Mbps pedido topa en QP 12 (casi sin pérdidas;
 * servidor/h264-qp.mjs), así que si da menos tasa es que la imagen no la necesita. Codificar es ~1 % del fotograma.
 * EE_RENDER_CODIFICADOR=auto|software lo fija (auto: el de la tarjeta si el navegador lo ofrece).
 */
export const codificadorRender = (entorno = process.env) => (entorno.EE_RENDER_CODIFICADOR === 'auto' ? 'auto' : 'software');

/** Bitrate de máster (bit/s): 0,35 bits por píxel y fotograma, entre 20 y 100 Mbps (= bitrateMaestro de src/formatos.ts). */
export const bitrateMaestro = (px, fps) => Math.round(Math.min(100e6, Math.max(20e6, px * fps * 0.35)));

/**
 * Tasa del vídeo unido: Mbps, bits por píxel y fotograma, el máster que se pidió y el QP por fotograma (mediana, p90) leído
 * de las cabeceras H.264 (servidor/h264-qp.mjs). Es lo que juzga el juez de entrega (execution/juez_entrega.py: tasa ≥ la de
 * YouTube, o QP mediano ≤ QP_TECHO).
 */
export const tasaVideo = async (buffer, duracion, ancho, alto, fps) => {
  const bits = buffer.length * 8;
  const qp = await qpVideo(buffer).catch(() => null);
  return {mbps: +(bits / Math.max(duracion, 1e-3) / 1e6).toFixed(2), bpp: +(bits / Math.max(duracion, 1e-3) / (ancho * alto * fps)).toFixed(3),
    maestroMbps: +(bitrateMaestro(ancho * alto, fps) / 1e6).toFixed(1), qp};
};

/** Segundos de vídeo por pieza: lo que se pierde como mucho si una página se cuelga (se repite solo esa pieza). */
export const SEGUNDOS_PIEZA = Number(process.env.EE_RENDER_PIEZA_S) || 10;

/**
 * Segundos por pieza para `n` páginas: ~4 piezas por página (si una acaba antes, roba trabajo a las demás), entre 2 s
 * (una hoja de contactos) y SEGUNDOS_PIEZA.
 */
export const segundosPieza = (total, fps, n) => Math.min(SEGUNDOS_PIEZA, Math.max(2, total / fps / (Math.max(1, n) * 4)));

/**
 * Parte `total` fotogramas en piezas contiguas [desde, hasta) cuyos bordes caen en múltiplos de la hoja de contactos
 * (así cada pieza llena sus propias hojas y las hojas del vídeo unido son las mismas que con una sola página).
 */
export const repartirPiezas = (total, fps, segundos = SEGUNDOS_PIEZA) => {
  const hoja = fotogramasPorHoja(fps);
  const tam = Math.max(hoja, Math.round((segundos * fps) / hoja) * hoja);
  const piezas = [];
  for (let desde = 0, k = 0; desde < total; desde += tam, k++) piezas.push({k, desde, hasta: Math.min(total, desde + tam)});
  return piezas;
};

/**
 * Coste de un fotograma con el mapa tapado por la vista espacial frente a uno con mapa (src/exportar.ts, mapaInvisible:
 * no coloca, no espera ni dibuja el mapa; solo el overlay con la escena 3D). Medido en SwiftShader (13-11, reel Necoclí →
 * ISS a 640 px ×2, scripts/prueba-render-veloz.mjs y scripts/perfil-render.mjs): 0,47 s frente a 4,75 s (0,10). En la
 * RTX 4050 del usuario el mapa pesa menos y la escena 3D ~0,6 s de ~2,9 s (0,2–0,25, ESTIMADO): se toma 0,25. Solo sirve
 * para repartir: un error aquí no cambia la imagen, solo cuánto roban unas páginas a otras.
 */
export const PESO_MAPA_TAPADO = 0.25;

/**
 * ¿La vista espacial de un lanzamiento con órbita tapa el mapa entero en t? La misma cuenta que src/orbita-tramo.ts
 * (orbitaTapaMapa), con planMision de servidor/regreso-propulsor.mjs; scripts/prueba-render-veloz.mjs comprueba en la
 * página que las dos dicen lo mismo en cada fotograma del reel.
 */
export const mapaTapadoEn = (p, t) => {
  for (const e of p?.elementos ?? []) {
    if (e.tipo !== 'ataque' || e.modo !== 'lanzamiento' || e.oculto || !e.orbita) continue;
    const s0 = e.desde + (planMision(e.fases).en.orbita - 0.5);
    const D = e.orbita.duracion || 30;
    const sp = s0 - PRELUDIO_ESPACIO;
    if (t >= sp && t <= s0 + D + 0.5) {
      const k = Math.min(1, Math.max(0, (t - sp) / DISOLVER_ESPACIO));
      return k * k * (3 - 2 * k) >= 1;
    }
  }
  return false;
};

/** Peso de cada fotograma del vídeo para repartirlo entre páginas (1 = con mapa). */
export const pesosFotogramas = (p, total, fps) => {
  const pesos = new Float32Array(total).fill(1);
  try {
    for (let i = 0; i < total; i++) if (mapaTapadoEn(p, i / fps)) pesos[i] = PESO_MAPA_TAPADO;
  } catch {
    pesos.fill(1); // fases que no entiende: reparto por fotogramas, como antes
  }
  return pesos;
};

/** Peso de una pieza [desde, hasta) con los pesos por fotograma (sin pesos: sus fotogramas). */
export const pesoPieza = (pz, pesos) => {
  if (!pesos) return pz.hasta - pz.desde;
  let s = 0;
  for (let i = pz.desde; i < pz.hasta; i++) s += pesos[i] ?? 1;
  return s;
};

/**
 * Reparto inicial: a cada trabajador un bloque CONTIGUO de piezas con un TRABAJO parecido (así cada página sigue de una
 * pieza a la siguiente sin recalentar). Con `pesos` (pesosFotogramas) el trabajo es el coste estimado, no los fotogramas:
 * en el reel Necoclí → ISS la segunda mitad es órbita, ~3 veces más barata, y repartir por fotogramas dejaba a las páginas
 * de la órbita robando piezas (cada una con 1 s de calentamiento) a las del mapa. Luego, quien acaba antes roba piezas
 * del final del que más tiene.
 */
export const repartirTrabajadores = (piezas, n, pesos = null) => {
  const peso = (pz) => pesoPieza(pz, pesos);
  const total = piezas.reduce((s, x) => s + peso(x), 0);
  const colas = Array.from({length: Math.max(1, Math.min(n, piezas.length))}, () => []);
  let w = 0, acumulado = 0;
  for (const pz of piezas) {
    // Pasa al siguiente trabajador cuando este ya tiene su parte (sin dejar a ninguno vacío).
    const objetivo = ((w + 1) * total) / colas.length;
    if (w < colas.length - 1 && colas[w].length && acumulado + peso(pz) / 2 > objetivo) w++;
    colas[w].push(pz);
    acumulado += peso(pz);
  }
  for (let i = colas.length - 1; i > 0; i--) if (!colas[i].length) colas[i].push(colas[i - 1].pop()); // nunca vacíos
  return colas.filter((c) => c.length);
};

/**
 * Cuántas páginas a la vez. EE_RENDER_TRAMOS lo fija (1 = como antes: una sola página, el vídeo de un tirón). Si no:
 * la mitad de los hilos de la CPU (cada página usa también hilos del navegador y del proceso de GPU), como mucho 6 (cada
 * página lleva su mapa a 4K en la GPU: 8 podían agotar los 6 GB de VRAM de una RTX 4050 portátil; sin medir aún), y
 * lo que quepa en memoria (~3 GB por página con el mapa a 4K por el supermuestreo y sus teselas). En el PC del usuario
 * (Ryzen 7 7840HS, 16 hilos, 31 GB, RTX 4050 Laptop) salen 6; EE_RENDER_TRAMOS=8 si la GPU aguanta.
 * Sin tarjeta gráfica (SwiftShader) el dibujo ya usa todos los núcleos: una sola página. Nunca más que piezas.
 */
export const tramosAutomaticos = ({total = Infinity, fps = 30, gpu = true, nucleos = cpus().length, memoriaGB = totalmem() / 2 ** 30,
  libreGB = Number(process.env.EE_LIBRE_GB) || freemem() / 2 ** 30,
  forzado = process.env.EE_RENDER_TRAMOS} = {}) => {
  const piezas = Math.ceil((Number.isFinite(total) ? total : 1e6) / fotogramasPorHoja(fps)); // piezas de 2 s como mínimo
  if (forzado != null && forzado !== '' && Number(forzado) >= 1) return Math.max(1, Math.min(16, Math.floor(Number(forzado)), piezas));
  const porCpu = Math.max(1, Math.floor(nucleos / 2));
  // Con la memoria LIBRE al empezar (no la total: el usuario tiene Brave y más abiertos), 4 GB de reserva y ~3,5 GB por
  // página (12-11: con la total salían 6 páginas y el PC se quedó sin memoria).
  const porMemoria = Math.max(1, Math.min(Math.floor(memoriaGB / 3), Math.floor((libreGB - 4) / 3.5)));
  return Math.max(1, Math.min(gpu === false ? 1 : 6, porCpu, porMemoria, piezas));
};

/**
 * Progreso de un trabajo con varias piezas a la vez: fotogramas hechos = suma de todas. NUNCA baja: si una pieza falla
 * y se repite, lo mostrado se queda donde estaba hasta que lo rehecho lo supera (la barra no vuelve atrás).
 */
export class ProgresoTramos {
  constructor(total) {
    this.total = total;
    this.porPieza = new Map(); // k → fotogramas hechos de esa pieza (en el intento en curso)
    this.terminadas = new Set();
    this.mostrado = 0;
  }
  /** La pieza k lleva `hechos` fotogramas. Devuelve lo que se muestra (monótono). */
  pieza(k, hechos) {
    // El máximo del intento en curso: con una pieza duplicada en dos páginas cuenta la que va más adelantada.
    if (!this.terminadas.has(k)) this.porPieza.set(k, Math.max(this.porPieza.get(k) ?? 0, hechos));
    return this.actualizar();
  }
  terminar(k, fotogramas) {
    this.terminadas.add(k);
    this.porPieza.set(k, fotogramas);
    return this.actualizar();
  }
  /** La pieza k falló: lo suyo se pierde (se rehará), pero lo mostrado no baja. */
  fallar(k) {
    if (!this.terminadas.has(k)) this.porPieza.set(k, 0);
    return this.actualizar();
  }
  get real() {
    let s = 0;
    for (const v of this.porPieza.values()) s += v;
    return Math.min(this.total, s);
  }
  actualizar() {
    this.mostrado = Math.max(this.mostrado, this.real);
    return this.mostrado;
  }
}

/**
 * Une los MP4 (o WebM) de las piezas, en orden, en un solo archivo SIN recodificar: se copian los paquetes de vídeo y
 * se recolocan sus tiempos en `desde / fps` de cada pieza. Todas deben tener el mismo códec y la misma configuración de
 * decodificación (mismo codificador, mismo tamaño): si no, se avisa en vez de hacer un vídeo que no se reproduce.
 * Devuelve {buffer, fotogramas, duracion, extension, mime}.
 */
export const unirPiezas = async (piezas, fps) => {
  const mb = await import('mediabunny');
  const {Input, BufferSource, ALL_FORMATS, EncodedPacketSink, Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, EncodedVideoPacketSource} = mb;
  let salida = null, fuente = null, config0 = null, codec0 = null, fotogramas = 0, webm = false;
  const igualConfig = (a, b) => {
    const da = a?.description ? Buffer.from(a.description instanceof ArrayBuffer ? new Uint8Array(a.description) : a.description) : null;
    const db = b?.description ? Buffer.from(b.description instanceof ArrayBuffer ? new Uint8Array(b.description) : b.description) : null;
    return a?.codec === b?.codec && a?.codedWidth === b?.codedWidth && a?.codedHeight === b?.codedHeight &&
      (da == null) === (db == null) && (!da || da.equals(db));
  };
  for (const pz of piezas) {
    const entrada = new Input({source: new BufferSource(pz.buffer), formats: ALL_FORMATS});
    const pista = await entrada.getPrimaryVideoTrack();
    if (!pista) throw new Error(`La pieza ${pz.desde}–${pz.hasta} no tiene vídeo`);
    const codec = await (pista.getCodec?.() ?? pista.codec);
    const config = await pista.getDecoderConfig();
    if (!salida) {
      webm = /webm/i.test((await entrada.getMimeType?.()) ?? '');
      codec0 = codec;
      config0 = config;
      salida = new Output({format: webm ? new WebMOutputFormat() : new Mp4OutputFormat({fastStart: 'in-memory'}), target: new BufferTarget()});
      fuente = new EncodedVideoPacketSource(codec);
      salida.addVideoTrack(fuente, {frameRate: fps});
      await salida.start();
    } else if (codec !== codec0 || !igualConfig(config, config0)) {
      throw new Error(`Las piezas no casan (códec ${codec0} → ${codec} o configuración distinta en ${pz.desde / fps} s): no se pueden unir sin recodificar`);
    }
    const sink = new EncodedPacketSink(pista);
    const inicio = pz.desde / fps;
    let primero = null, n = 0, primeraVez = fotogramas === 0;
    for await (const pk of sink.packets()) {
      // La pieza puede empezar en 0 o en su tiempo real (según el contenedor): se ancla a su primer fotograma.
      if (primero == null) primero = pk.timestamp;
      const ts = Math.round((inicio + (pk.timestamp - primero)) * fps) / fps;
      await fuente.add(pk.clone({timestamp: ts, duration: 1 / fps}), primeraVez ? {decoderConfig: config} : undefined);
      primeraVez = false;
      n++;
    }
    if (n !== pz.hasta - pz.desde) throw new Error(`La pieza ${pz.desde}–${pz.hasta} trae ${n} fotogramas en vez de ${pz.hasta - pz.desde}`);
    fotogramas += n;
  }
  await salida.finalize();
  const buffer = Buffer.from(salida.target.buffer);
  return {buffer, fotogramas, duracion: fotogramas / fps, extension: webm ? 'webm' : 'mp4', mime: webm ? 'video/webm' : 'video/mp4', codec: codec0};
};
