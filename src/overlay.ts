import {medir, perfilActivo, renderClasico} from './perfil';

const medirPaso = <T>(clave: string, ctx: CanvasRenderingContext2D, f: () => T): T =>
  medir(clave, () => {
    const r = f();
    if (perfilActivo) ctx.getImageData(0, 0, 1, 1);
    return r;
  });
import {balanceBlanco} from './balance-blanco';
import {pintarEsquema} from './esquema';
import type {pintarOrbitaAcople} from './vista-espacial';
import {pintarEspacio} from './espacio/escena';
import {vidaEnPlanos, visibilidad} from './geo';
import {esFormatoMovil, LETRA_MOVIL, zonaSeguraDe} from './formatos';
import {cortesDe, vistaEn} from './camara';
import {fraccionCentroOptico} from '../servidor/reencuadre.mjs';
import {contornosPaises, imagenCargada} from './capas';
import {ESTILOS_FOTO, esHiperreal, hayImagenAlta, paletaDe} from './estilos';
import {acabadoLenteMapa, acabadoMapaDe, granoTesela, lutsPelicula, peliculaDe, peliculaMapa} from './lente-mapa';
import {componerGL, compositorGLPedido, type PlanComposicion} from './compositor-gl';
import {degradadoPerspectiva, perspectivaTrasPelicula, pintarPerspectivaAerea} from './perspectiva-aerea';
import {solMapa, type SolMapa} from './sol-mapa';
import {CLASES_COBERTURA} from './coberturas';
import {anotarBajoPanel, panelesOverlay, ultimasCajas} from './capas';
import {capaEnPantalla, type FilaLeyenda, type Leyenda, leyendaDe, fuenteDeCapasEn} from './tematicas';
import {silueta} from './iconos';
import {pintarDetalle} from './plano-detalle';
import {pintarCapaHistorica} from './capa-historica';
import {conCreditosEpocas, filtroArchivo, granoArchivo, pintarEpocas} from './epocas';
import {anotarTexto, avanzarLeyenda, cerrarOverlay, colocarEnZonaSegura, reservarZona, zonasFotograma, type CandidataLeyenda, type EntradaReel, esReel, LETRA_REEL, pintarLeyendaReel, REJILLA, textosFotograma} from './reel';
import {conCreditoCiudad, type LonLat} from './proyecto';
import type {ElemCifra, ElemGrafico, ElemRecorte, ElemSituacion, ElemTitulo, EstiloId, OpcionesEstilo, Proyecto} from './proyecto';
import {pintarPersonaje} from './personaje';
import {cabezaPaso, colocarGuia, decimalesCifra, dobleUnidad, esTituloPaso, formatoNumero, TITULO_PASO, type Caja, type Guia} from './cine-graficos';
import {textoOrbitaEnIdioma} from './orbita-acople';
import {fuenteEnIngles, fuenteEnEspanol} from './personajes-catalogo';
import * as LG from './lenguaje-grafico';

// Capa 2D encima del mapa: títulos, fuente, grano de película y viñeta.
// La misma función pinta la vista previa y cada fotograma exportado.

let ruido: HTMLCanvasElement | null = null;
const texturaRuido = () => {
  if (ruido) return ruido;
  ruido = document.createElement('canvas');
  ruido.width = ruido.height = 256;
  const ctx = ruido.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  // Generador determinista: el grano sale igual en cada exportación.
  let s = 1234567;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const v = 128 + ((s >> 8) % 128) - 64;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return ruido;
};

/**
 * Lienzos de trabajo de la lente, reutilizados entre fotogramas (en 4K cada uno pesa ~35 MB: crearlos en cada
 * fotograma disparaba la memoria). Se rehacen solo si cambia el tamaño.
 */
const lienzosLente = new Map<string, HTMLCanvasElement>();
const lienzo = (clave: string, w: number, h: number) => {
  let c = lienzosLente.get(clave);
  if (!c || c.width !== w || c.height !== h) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    lienzosLente.set(clave, c);
  }
  return c;
};

type Paradas = [number, number][];
/**
 * Lente del atlas (CaspianReport). Medida en 8 fotogramas (f_0058, 59, 77, 87, 155, 156, 161, 219): para cada franja
 * de 45 px, el σ que hay que aplicar a las franjas nítidas del mismo fotograma para igualar su nitidez. Sale una V casi
 * recta centrada en el 46–48 % del alto: σ ≈ 1,6 px (a 960) arriba del todo, 1,0 al 20 %, 0,4 al 38 %, ~0 en
 * 42–58 %, 0,6 al 63 %, 1,1 al 80 % y 1,4–1,7 abajo del todo (abajo desenfoca tanto como arriba).
 * Se aproxima con tres niveles: lejos σ = s, primer plano σ = s y uno medio de 0,45·s que solo cubre las transiciones
 * para que la nitidez caiga de forma gradual. Ajustado simulando la composición sobre renders sin óptica (error medio
 * 0,12 px por franja; con las rampas cortas 0,18–0,30 y 0,60–0,75 salía 0,26 y una meseta en vez de la V).
 */
const LENTE_ATLAS: {sigma: number; paradas: Paradas}[] = [
  {sigma: 0.45, paradas: [[0, 0], [0.12, 0], [0.22, 1], [0.3, 1], [0.4, 0], [0.56, 0], [0.64, 1], [0.7, 1], [0.8, 0], [1, 0]]},
  {sigma: 1, paradas: [[0, 1], [0.08, 1], [0.3, 0], [1, 0]]},
  {sigma: 1, paradas: [[0, 0], [0.62, 0], [0.92, 1], [1, 1]]},
];

/**
 * Lente del acabado hiperreal: la franja nítida ocupa casi todo el cuadro y solo el fondo lejano (arriba) y el borde de
 * abajo se van, con un σ menor. En el atlas la V de CaspianReport desenfocaba casi medio reel (auditoría hiperreal,
 * defecto 7) y parecía un fallo, no cine. En vertical, nítido del 17 % al 86 % del alto.
 */
const LENTE_HIPER_VERTICAL: {sigma: number; paradas: Paradas}[] = [
  {sigma: 0.5, paradas: [[0, 0], [0.06, 0], [0.12, 1], [0.17, 1], [0.24, 0], [0.86, 0], [0.94, 1], [1, 1]]},
  {sigma: 1, paradas: [[0, 1], [0.04, 1], [0.14, 0], [1, 0]]},
];
const LENTE_HIPER_APAISADO: {sigma: number; paradas: Paradas}[] = [
  {sigma: 0.5, paradas: [[0, 0], [0.08, 0], [0.16, 1], [0.22, 1], [0.3, 0], [0.74, 0], [0.86, 1], [1, 1]]},
  {sigma: 1, paradas: [[0, 1], [0.05, 1], [0.2, 0], [1, 0]]},
];
/**
 * σ de la lente del atlas en px de salida: con desenfoque 0,6 (el del estilo) da 1,62 px a 960 de ancho, lo medido
 * arriba en la referencia. La fórmula general d·h/110 daba el doble (2,9 px): arriba quedaba hecho papilla.
 */
const sigmaAtlas = (d: number, h: number) => (d * h) / 200;

/**
 * Profundidad de campo en tres niveles (LENTE_ATLAS). Todos se desenfocan desde la misma copia nítida (si se desenfocara el
 * lienzo que ya lleva el nivel anterior, el σ se encadenaría: 1,10·s arriba en vez de s). La copia se amplía por
 * los bordes repitiendo la última fila y columna, para que el desenfoque no mezcle con transparente y deje un
 * filo nítido arriba del todo.
 */
const lenteAtlas = (ctx: CanvasRenderingContext2D, w: number, h: number, s: number, src: CanvasImageSource = ctx.canvas, serie = '',
  foco = 0.5, niveles = LENTE_ATLAS) => {
  const m = Math.ceil(3 * s);
  const W = w + 2 * m;
  const H = h + 2 * m;
  const nitida = lienzo(serie + 'nitida', W, H);
  const n = nitida.getContext('2d')!;
  n.clearRect(0, 0, W, H);
  n.drawImage(src, m, m, w, h); // la fuente puede tener otro tamaño (el lienzo del mapa en la vista previa)
  // Bordes estirados sin suavizado: el bilineal mezclaría la fila de al lado (vacía o del fotograma anterior).
  n.imageSmoothingEnabled = false;
  n.drawImage(nitida, m, m, w, 1, m, 0, w, m); // arriba
  n.drawImage(nitida, m, m + h - 1, w, 1, m, m + h, w, m); // abajo
  n.drawImage(nitida, m, 0, 1, H, 0, 0, m, H); // izquierda (ya con las esquinas)
  n.drawImage(nitida, m + w - 1, 0, 1, H, m + w, 0, m, H); // derecha
  n.imageSmoothingEnabled = true;
  const tmp = lienzo(serie + 'capa', W, H);
  const t = tmp.getContext('2d')!;
  for (const nivel of niveles) {
    t.save();
    t.globalCompositeOperation = 'copy';
    t.filter = `blur(${nivel.sigma * s}px)`;
    t.drawImage(nitida, 0, 0);
    t.restore();
    t.save();
    t.globalCompositeOperation = 'destination-in';
    const g = t.createLinearGradient(0, m, 0, m + h);
    for (const [y, a] of desplazarParadas(nivel.paradas, foco - 0.5)) g.addColorStop(y, `rgba(0,0,0,${a})`);
    t.fillStyle = g;
    t.fillRect(0, 0, W, H);
    t.restore();
    ctx.drawImage(tmp, m, m, w, h, 0, 0, w, h);
  }
};

/**
 * Profundidad de campo sobre ctx: niveles desenfocados de `src` con su máscara de alto. Con src = ctx.canvas (el
 * vídeo) se dibuja encima del mapa ya compuesto; con un ctx vacío y src = el lienzo del mapa (la vista previa) quedan
 * solo las capas desenfocadas, que tapan al mapa nítido de debajo con el mismo resultado (la mezcla «over» es asociativa).
 * `serie`: prefijo de los lienzos de trabajo (la vista previa y el vídeo tienen tamaños distintos y no se los quitan).
 * Los bordes se amplían repitiendo la última fila y columna: nada de reflejos ni de mezcla con transparente.
 */
/**
 * Mueve la franja nítida de la lente: las paradas de la máscara se desplazan `d` (fracción del alto) y se recortan a
 * [0, 1] con el valor que la máscara tiene en el borde. Sirve para el centro óptico del reel (la franja nítida, en
 * y = 760 de 1920 y no en el centro) y para el cambio de foco (rack_focus, servidor/planos-cine.mjs).
 */
const desplazarParadas = (paradas: Paradas, d: number): Paradas => {
  if (Math.abs(d) < 1e-4) return paradas;
  const valorEn = (y: number) => {
    const q = y - d;
    if (q <= paradas[0][0]) return paradas[0][1];
    for (let i = 1; i < paradas.length; i++) {
      const [y1, a1] = paradas[i];
      if (q <= y1) {
        const [y0, a0] = paradas[i - 1];
        return a0 + ((a1 - a0) * (q - y0)) / Math.max(1e-6, y1 - y0);
      }
    }
    return paradas[paradas.length - 1][1];
  };
  const dentro = paradas.map(([y, a]) => [y + d, a] as [number, number]).filter(([y]) => y > 0 && y < 1);
  return [[0, valorEn(0)], ...dentro, [1, valorEn(1)]];
};

/**
 * Encuadre del mapa en el fotograma (para la óptica de la ciudad 3D) y la óptica del plano: `foco` (fracción del alto
 * donde cae la franja nítida; por defecto el centro óptico: 0,5, o 760/1920 en el reel) y `apertura` (multiplica el
 * desenfoque fuera de la franja; rack_focus). src/camara.ts las interpola entre tomas.
 */
export type VistaOptica = {zoom: number; inclinacion: number; ciudad3d?: boolean; foco?: number; apertura?: number;
  /** Número de fotograma (t·fps): semilla del grano del acabado hiperreal. Sin él, 0. */
  fotograma?: number;
  /** Latitud del centro de la vista: el sol del etalonaje de cine de los estilos de foto (src/sol-mapa.ts). */
  lat?: number;
  /** Rumbo de la cámara (°) y alto del mapa en px CSS: la perspectiva aérea (src/perspectiva-aerea.ts). */
  rumbo?: number; altoCss?: number};

/** Desenfoque efectivo: el del estilo por la apertura del plano (un cambio de foco sin desenfoque en el estilo usa 0,6). */
const desenfoqueEfectivo = (o: OpcionesEstilo, v?: VistaOptica) => {
  const base = o.desenfoque ?? 0;
  if (v?.apertura == null || v.apertura <= 1) return base;
  return Math.max(base, 0.6) * v.apertura;
};

/**
 * Óptica a escala de calle: con la ciudad 3D a partir de z12,5 la profundidad de campo del atlas baja al 30 % (a escala
 * de país es la firma del estilo; sobre una ciudad hace de «maqueta» y lava el primer plano) y, con la cámara muy
 * inclinada, una bruma de lejanía suave solo arriba, en el horizonte. Devuelve el factor de la profundidad de campo.
 */
const factorCiudad = (o: OpcionesEstilo, v?: VistaOptica) => {
  if (!v || !(v.ciudad3d ?? o.ciudad3d)) return 1;
  const k = Math.min(1, Math.max(0, (v.zoom - 12.5) / 1.2));
  return 1 - 0.7 * k;
};
const brumaCiudad = (ctx: CanvasRenderingContext2D, w: number, h: number, o: OpcionesEstilo, v?: VistaOptica, estilo?: EstiloId) => {
  if (!v || !(v.ciudad3d ?? o.ciudad3d) || v.zoom < 12.5) return;
  const fuerza = Math.min(1, Math.max(0, (v.inclinacion - 52) / 22)) * Math.min(1, (v.zoom - 12.5) / 1.2);
  if (fuerza <= 0) return;
  const noche = o.ciudadNoche ?? (estilo === 'noche' || estilo === 'luces' || estilo === 'noche-dramatica');
  const [r, g, b] = noche ? [14, 18, 28] : [232, 228, 220];
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.3);
  grad.addColorStop(0, `rgba(${r},${g},${b},${0.42 * fuerza})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${0.14 * fuerza})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h * 0.3);
  ctx.restore();
};

const profundidadDeCampo = (ctx: CanvasRenderingContext2D, w: number, h: number, d: number, estilo?: EstiloId,
  src: CanvasImageSource = ctx.canvas, serie = '', foco = fraccionCentroOptico(w, h), hiper = false) => {
  if (d <= 0) return;
  if (estilo === 'atlas' && hiper) {
    // σ más corto (en vertical, más aún) y franja nítida ancha: se ve el lugar entero, el desenfoque solo da escala.
    lenteAtlas(ctx, w, h, sigmaAtlas(d, h) * (h > w ? 0.55 : 0.75), src, serie, foco,
      h > w ? LENTE_HIPER_VERTICAL : LENTE_HIPER_APAISADO);
    return;
  }
  if (estilo === 'atlas') {
    lenteAtlas(ctx, w, h, sigmaAtlas(d, h), src, serie, foco);
    return;
  }
  const tmp = lienzo(serie + 'capa-simple', w, h);
  const t = tmp.getContext('2d')!;
  // El fondo (arriba) se desenfoca, pero la franja de foco es ancha y la acción, en el tercio central, queda nítida.
  // El foco del plano (rack_focus) la desplaza.
  const paradas = desplazarParadas([[0, 1], [0.12, 0.7], [0.26, 0], [0.86, 0], [1, 0.45]], foco - 0.5);
  const sigma = (d * h) / 110;
  t.save();
  t.globalCompositeOperation = 'copy';
  t.filter = `blur(${sigma}px)`;
  t.drawImage(src, 0, 0, w, h);
  t.restore();
  t.save();
  t.globalCompositeOperation = 'destination-in';
  const g = t.createLinearGradient(0, 0, 0, h);
  for (const [y, a] of paradas) g.addColorStop(y, `rgba(0,0,0,${a})`);
  t.fillStyle = g;
  t.fillRect(0, 0, w, h);
  t.restore();
  ctx.drawImage(tmp, 0, 0);
};

/**
 * Etalonaje del acabado hiperreal, en una sola pasada por píxel sobre el mapa ya compuesto (debajo de rótulos y títulos,
 * que quedan limpios). Todo depende solo del tamaño, la inclinación y el número de fotograma: determinista.
 * 1. Perspectiva aérea: con la cámara inclinada lo lejano (arriba) se aclara, se desatura y se enfría hacia el aire.
 * 2. Curva en S con separación de tonos (sombras algo frías, luces cálidas): negros firmes sin aplastar, más rango.
 * 3. Viñeta suave y redonda, que solo baja la luz en las esquinas.
 * 4. Grano de película: ruido de valor medio por píxel, semilla = fotograma, más fuerte en los medios tonos.
 */
const curvaHiper = (() => {
  const s = (x: number, k: number) => { // curva S logística normalizada a [0, 1]
    const f = (v: number) => 1 / (1 + Math.exp(-k * (v - 0.5)));
    return (f(x) - f(0)) / (f(1) - f(0));
  };
  const t = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const y = 0.8 * s(x ** 1.12, 7.5) + 0.2 * x ** 1.12; // medios algo más bajos: más densidad // contraste medio, sin quemar luces
    const sombra = (1 - x) ** 2;
    const luz = x * x;
    t[0][i] = Math.round(255 * (y + 0.018 * luz - 0.012 * sombra));
    t[1][i] = Math.round(255 * (y + 0.006 * luz - 0.002 * sombra));
    t[2][i] = Math.round(255 * (y - 0.022 * luz + 0.02 * sombra));
  }
  return t;
})();
let vinetaHiper: {w: number; h: number; m: Float32Array} | null = null;
const mascaraHiper = (w: number, h: number) => {
  if (vinetaHiper && vinetaHiper.w === w && vinetaHiper.h === h) return vinetaHiper.m;
  const m = new Float32Array(w * h);
  const cx = w / 2;
  const cy = h * 0.47;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / (w / 2), (y - cy) / (h / 2)) * 0.7071;
      const q = Math.min(1, Math.max(0, (d - 0.3) / 0.8)); // smootherstep (C2): sin anillo de Mach (ver FRAG_ETAL)
      m[y * w + x] = 1 - 0.26 * q * q * q * (q * (q * 6 - 15) + 10);
    }
  }
  vinetaHiper = {w, h, m};
  return m;
};
/** Ruido determinista por píxel y fotograma (hash entero, sin Math.random): [-1, 1]. */
const ruidoPx = (x: number, y: number, f: number) => {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(f, 1103515245)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return ((n & 0xffff) / 32767.5) - 1;
};
/**
 * Etalonaje hiperreal en la GPU (WebGL2): la misma cuenta que etalonajeCPU en un sombreador de fragmentos (curva como
 * textura de 256, viñeta, aire, vibrancia y grano por hash entero de píxel y fotograma). En el bucle por píxel de la CPU
 * 1080×1920 costaba demasiado por fotograma; aquí es una pasada de textura. Si no hay WebGL2, la CPU.
 */
type GlEtal = {c: HTMLCanvasElement; gl: WebGL2RenderingContext; prog: WebGLProgram; tex: WebGLTexture; lut: WebGLTexture;
  u: Record<string, WebGLUniformLocation | null>};
let glEtal: GlEtal | null | undefined;
const FRAG_ETAL = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D img;
uniform sampler2D lut;
uniform vec2 tam;
uniform float aire;
uniform int fot;
uniform float amp;
in vec2 uv;
out vec4 col;
float ruido(int x, int y, int f) {
  uint n = uint(x) * 374761393u + uint(y) * 668265263u + uint(f) * 1103515245u;
  n = (n ^ (n >> 13u)) * 1274126177u;
  n ^= n >> 16u;
  return float(n & 65535u) / 32767.5 - 1.0;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x - 0.5, tam.y - gl_FragCoord.y - 0.5); // y hacia abajo, como el lienzo 2D
  vec3 c = texture(img, uv).rgb * 255.0;
  float lej = aire > 0.0 ? aire * pow(max(0.0, 1.0 - px.y / (tam.y * 0.42)), 1.8) : 0.0;
  float mezcla = 0.24 * lej;
  if (mezcla > 0.0) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += (vec3(l) - c) * (0.25 * lej);
    c += (vec3(214.0, 225.0, 234.0) - c) * mezcla;
  }
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(vec3(l0) + (c - vec3(l0)) * (1.08 - 0.5 * sat), 0.0, 255.0);
  vec2 ctr = vec2(tam.x * 0.5, tam.y * 0.47);
  float d = length((px - ctr) / (tam * 0.5)) * 0.7071; // elíptica: igual en las cuatro esquinas, en 16:9 y 9:16
  // Curva C2 (smootherstep) y entrada ancha: con el smoothstep a partir de d = 0,55 la segunda derivada saltaba y el
  // ojo veía una banda de Mach, un anillo alrededor del centro sobre los fondos lisos (Necoclí → ISS, 10-11).
  float q = clamp((d - 0.3) / 0.8, 0.0, 1.0);
  float v = 1.0 - 0.26 * q * q * q * (q * (q * 6.0 - 15.0) + 10.0);
  vec3 i = floor(c);
  c = vec3(texture(lut, vec2((i.r + 0.5) / 256.0, 0.5)).r, texture(lut, vec2((i.g + 0.5) / 256.0, 0.5)).g,
    texture(lut, vec2((i.b + 0.5) / 256.0, 0.5)).b) * 255.0 * v;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) / 255.0;
  c += ruido(int(px.x), int(px.y), fot) * amp * (0.45 + 2.2 * l * (1.0 - l));
  col = vec4(clamp(c, 0.0, 255.0) / 255.0, 1.0);
}`;
const prepararGlEtal = (): GlEtal | null => {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', {premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false});
    if (!gl) return null;
    const sh = (t: number, src: string) => {
      const x = gl.createShader(t)!;
      gl.shaderSource(x, src);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'sombreador');
      return x;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG_ETAL));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'programa');
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const textura = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      return t;
    };
    const tex = textura();
    const lut = textura();
    const datos = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) datos.set([curvaHiper[0][i], curvaHiper[1][i], curvaHiper[2][i], 255], i * 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, datos);
    const u = Object.fromEntries(['img', 'lut', 'tam', 'aire', 'fot', 'amp'].map((k) => [k, gl.getUniformLocation(prog, k)]));
    gl.uniform1i(u.img, 0);
    gl.uniform1i(u.lut, 1);
    return {c, gl, prog, tex, lut, u};
  } catch (e) {
    console.warn('[hiperreal] sin WebGL2: etalonaje en la CPU', e);
    return null;
  }
};
export const etalonajeHiperreal = (ctx: CanvasRenderingContext2D, w: number, h: number, inclinacion: number, fotograma: number) => {
  if (glEtal === undefined) glEtal = prepararGlEtal();
  if (!glEtal) return etalonajeCPU(ctx, w, h, inclinacion, fotograma);
  const {c, gl, tex, lut, u} = glEtal;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, lut);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
  gl.uniform2f(u.tam, w, h);
  gl.uniform1f(u.aire, Math.min(1, Math.max(0, (inclinacion - 15) / 45)));
  gl.uniform1i(u.fot, Math.round(fotograma) | 0);
  gl.uniform1f(u.amp, 7.5 * Math.min(1.4, Math.max(0.7, Math.min(w, h) / 1080)));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  ctx.save();
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(c, 0, 0, w, h);
  ctx.restore();
};
export const etalonajeCPU = (ctx: CanvasRenderingContext2D, w: number, h: number, inclinacion: number, fotograma: number) => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const [tr, tg, tb] = curvaHiper;
  const vin = mascaraHiper(w, h);
  const u = Math.min(w, h) / 1080;
  const amp = 7.5 * Math.min(1.4, Math.max(0.7, u)); // grano en valores de 0–255
  const aire = Math.min(1, Math.max(0, (inclinacion - 15) / 45)); // 0 en planta, 1 desde 60°
  const f = Math.round(fotograma) | 0;
  const [ar, ag, ab] = [214, 225, 234]; // aire limpio de tarde
  for (let y = 0; y < h; y++) {
    // Lejanía por fila: arriba del todo es el fondo del plano inclinado.
    const lej = aire > 0 ? aire * Math.max(0, 1 - y / (h * 0.42)) ** 1.8 : 0;
    const mezcla = 0.24 * lej;
    const desat = 0.25 * lej;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      if (mezcla > 0) {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r += (l - r) * desat; g += (l - g) * desat; b += (l - b) * desat;
        r += (ar - r) * mezcla; g += (ag - g) * mezcla; b += (ab - b) * mezcla;
      }
      { // Vibrancia: los tonos apagados (mar, tierra) ganan algo de cuerpo y los ya saturados (el naranja o el azul de
        // un bando) se desaturan lo que la curva en S les añade: siguen en el tono de la paleta del atlas.
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        const sat = mx > 0 ? (mx - mn) / mx : 0;
        const k = 1.08 - 0.5 * sat;
        const l0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = l0 + (r - l0) * k; g = l0 + (g - l0) * k; b = l0 + (b - l0) * k;
        r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
      }
      const v = vin[y * w + x];
      r = tr[r | 0] * v; g = tg[g | 0] * v; b = tb[b | 0] * v;
      const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const n = ruidoPx(x, y, f) * amp * (0.45 + 2.2 * l * (1 - l));
      d[i] = r + n; d[i + 1] = g + n; d[i + 2] = b + n;
    }
  }
  ctx.putImageData(img, 0, 0);
};

/**
 * Etalonaje de cine de los estilos de foto (Hiperreal: textura EOX Sentinel-2), directives/estilo-cine-realista.md
 * reglas 2–3. La foto de satélite salía plana, oscura y fría (10-11: contraste 0,14, lum 0,23, R/B 0,78). Capa
 * cinematográfica POSTERIOR a la textura (el ΔE frente a EOX de scripts/prueba-hiperreal-bachas.mjs mide la textura
 * base con `etalonajeFoto: false`). Debe seguir pareciendo una foto aérea bien expuesta, no un filtro HDR (revisión
 * 11-11 de la primera versión: verdes en bloque, mar con bloques JPEG, pueblo quemado a amarillo). Por eso:
 *  · Una sola curva GLOBAL suave sobre la luminancia (niveles p2–p99,5 con ganancia ≤ 2,6, gamma hacia lum 0,33 y S
 *    suave), con techo de contraste: p95−p5 nunca pasa de 0,58 (0,48 hasta el 11-11: con el relieve más fuerte la nieve quedaba gris rosada y el contraste bajaba de 0,55 a 0,52). Nada local ni ganancia canal a canal.
 *  · Agua (oscura, azul ≥ rojo y ≥ 0,9·verde): solo el 15 % del cambio y suavizado 3×3 para no revelar los
 *    bloques JPEG de la textura.
 *  · Luces: hombro desde 0,62 hasta 0,88 como mucho (0,72–0,90 hasta el 12-11), y el calor de las luces se apaga entre 0,62 y 0,82 (la arena y los
 *    tejados no viran a amarillo).
 *  · Temperatura: balance suave hacia el sol de la hora (R/B objetivo 1,0 + 0,2·calidez, ganancias de −8 % a +10 %), luces algo
 *    cálidas y sombras algo frías. Saturación sin tocar.
 */
/**
 * Niveles de cámara para Satélite y Tierra (11-11, «más brutal»): las sombras del relieve encima de la foto oscurecen la
 * nieve y los glaciares al sol bajo y la luz no puede pasar del blanco, así que el p95 bajaba (Alpes: contraste 0,87 →
 * 0,79) aunque el relieve se leyera mejor. Como la exposición de una cámara: lleva p2 y p95 de la luminancia (muestra 320×180) a 0,025 y
 * 0,98 (lo más claro, nieve al sol, llega al blanco como en la foto de antes) con una sola recta igual en los tres canales (sin
 * curva, sin tocar el tono ni la saturación) y ganancia ≤ 1,25 (la viñeta y el acabado de lente de después bajan ~4 % el p95 medido). Nada local. Con p1/p99,5 no hacía nada (ya iba de 0 a 1).
 */
let muestraNiveles: HTMLCanvasElement | null = null;
/** Tabla de niveles (la misma recta en los tres canales) medida en `src` (w×h), o null si no hace falta. */
export const lutNiveles = (src: CanvasImageSource, w: number, h: number): Uint8ClampedArray | null => {
  const MW = 320, MH = 180;
  muestraNiveles ??= Object.assign(document.createElement('canvas'), {width: MW, height: MH});
  const mc = muestraNiveles.getContext('2d', {willReadFrequently: true})!;
  mc.drawImage(src, 0, 0, w, h, 0, 0, MW, MH);
  const md = mc.getImageData(0, 0, MW, MH).data;
  const n = MW * MH, lums = new Float32Array(n);
  for (let i = 0; i < n; i++) lums[i] = (0.2126 * md[i * 4] + 0.7152 * md[i * 4 + 1] + 0.0722 * md[i * 4 + 2]) / 255;
  lums.sort();
  const lo = lums[Math.floor(n * 0.02)], hi = lums[Math.floor(n * 0.95)];
  const gan = Math.min(1.25, (0.98 - 0.025) / Math.max(0.05, hi - lo));
  if (gan <= 1.01) return null;
  const off = 0.025 - lo * gan; // salida = entrada·gan + off (0–1)
  const T = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) T[v] = Math.round((v / 255 * gan + off) * 255);
  return T;
};
export const nivelesFoto = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const T = lutNiveles(ctx.canvas, w, h);
  if (!T) return;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = T[d[i]]; d[i + 1] = T[d[i + 1]]; d[i + 2] = T[d[i + 2]]; }
  ctx.putImageData(img, 0, 0);
};
// Etalonaje de foto en la GPU (WebGL2). El bucle por píxel en la CPU, con getImageData/putImageData del cuadro entero,
// costaba 147 ms por fotograma a 640×360 en SwiftShader (≈1,3 s a 1920×1080): era la etapa más cara de componerMapa
// (perfil del reel «De Necoclí a la ISS», 12-11). Mismo cálculo, mismo orden y mismas constantes que la versión CPU.
const FRAG_FOTO = `#version 300 es
precision highp float;
#define OCRE 0.0 // OCRE_TIERRA
precision highp int;
uniform sampler2D img;
uniform sampler2D curva;
uniform ivec2 tam;
uniform vec2 fRB;
uniform vec3 luz;
uniform float aguaAire;
out vec4 o;
// Croma alta de agua y verdes (ver cromaFoto en TS): mismo cálculo.
vec3 cromaFoto(vec3 C) {
  float mx = max(C.r, max(C.g, C.b)), mn = min(C.r, min(C.g, C.b));
  if (mx <= 0.0) return C;
  float q = clamp(((mx - mn) / mx - 0.3) / 0.45, 0.0, 1.0);
  float aW = clamp((C.b - max(C.r, 0.9 * C.g)) / 8.0, 0.0, 1.0);
  float k = 1.0 - 0.5 * q * q * (3.0 - 2.0 * q) * clamp((max(C.g, C.b) - C.r) / 8.0, 0.0, 1.0) * (1.0 - (1.0 - aguaAire) * aW);
  float l = 0.2126 * C.r + 0.7152 * C.g + 0.0722 * C.b;
  // Croma y tono de la tierra (ver cromaTierra, pesoTierra y OCRE_TIERRA en TS): mismo cálculo.
  float s = (mx - mn) / mx;
  float w = clamp((C.r - C.b) / 8.0, 0.0, 1.0) * clamp((C.g / max(1.0, C.r) - 0.5) / 0.15, 0.0, 1.0) * clamp((0.85 - l / 255.0) / 0.12, 0.0, 1.0)
    * (1.0 - clamp((C.r - 170.0) / 30.0, 0.0, 1.0) * clamp((s - 0.4) / 0.15, 0.0, 1.0));
  if (s > 0.16) k *= 1.0 - w * (1.0 - (0.16 + (s - 0.16) * 0.45) / s);
  vec3 D = vec3(l) + (C - vec3(l)) * k;
  float t = OCRE * w * max(0.0, D.g - D.r);
  return vec3(D.r + t, D.g - 0.297 * t, D.b);
}
// Agua somera clara (ver aguaSomera en TS): mismo cálculo.
float aguaSomera(float r0, float g0, float b0, float L0) {
  return (b0 >= r0 + 12.0 && g0 >= r0 + 12.0 && L0 < 0.6) ? min(1.0, (min(b0, g0) - r0 - 12.0) / 16.0) * min(1.0, (0.6 - L0) / 0.1) : 0.0;
}
vec3 px(ivec2 p) { return floor(texelFetch(img, p, 0).rgb * 255.0 + 0.5); }
void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), tam.y - 1 - int(gl_FragCoord.y));
  vec4 t = texelFetch(img, p, 0);
  vec3 c = floor(t.rgb * 255.0 + 0.5);
  float r0 = c.r, g0 = c.g, b0 = c.b;
  if (r0 > 140.0 && r0 > 2.2 * g0 && r0 > 2.2 * b0) { o = t; return; }
  float L0 = (0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0) / 255.0;
  float agua = (L0 < 0.36 && b0 >= r0 && b0 >= 0.9 * g0) ? min(1.0, (0.36 - L0) / 0.08) * min(1.0, (b0 - 0.9 * g0 + 2.0) / 6.0) : 0.0;
  agua = max(agua, aguaSomera(r0, g0, b0, L0));
  if (agua > 0.0 && p.x > 0 && p.y > 0 && p.x < tam.x - 1 && p.y < tam.y - 1) {
    vec3 s = vec3(0.0);
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) s += px(p + ivec2(dx, dy));
    r0 += (s.r / 9.0 - r0) * agua; g0 += (s.g / 9.0 - g0) * agua; b0 += (s.b / 9.0 - b0) * agua;
  }
  float gr = g0 / max(1.0, r0), rb = r0 / max(1.0, b0);
  float wa = clamp((1.02 - gr) / 0.1, 0.0, 1.0) * clamp((rb - 1.15) / 0.2, 0.0, 1.0) * clamp((L0 - 0.3) / 0.15, 0.0, 1.0);
  if (wa > 0.0 && g0 > 0.87 * r0) g0 -= (g0 - 0.87 * r0) * wa * 0.75;
  float r = r0 * mix(fRB.x, 1.0 / 255.0, agua), g = g0 / 255.0, b = b0 * mix(fRB.y, 1.0 / 255.0, agua); // el agua sin viraje (ver etalonajeFoto)
  float L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  float L2 = texelFetch(curva, ivec2(int(min(1023.0, floor(L * 1023.0 + 0.5))), 0), 0).r;
  L2 = L2 + (L - L2) * 0.93 * agua;
  float kk = L > 1e-4 ? L2 / L : 0.0;
  float wl = L2 > 0.35 ? min(1.0, (L2 - 0.35) / 0.15) * max(0.0, min(1.0, (0.82 - L2) / 0.2)) : 0.0;
  bool calido = r0 > 1.25 * b0 + 4.0;
  float neu = L2 > 0.55 ? min(1.0, (L2 - 0.55) / 0.15) * (calido ? 0.08 : 0.35) : 0.0;
  float ws = L2 < 0.3 ? (0.3 - L2) / 0.3 : 0.0;
  float tt = 255.0 * L2;
  vec3 C0 = vec3(r, g, b) * kk * 255.0;
  vec3 C = C0 + (vec3(tt) - C0) * neu + tt * (luz * wl + vec3(-0.03, -0.005, 0.04) * ws);
  C = cromaFoto(C);
  o = vec4(clamp(min(C, vec3(232.0)), 0.0, 255.0) / 255.0, t.a);
}`;
type GlFoto = {c: HTMLCanvasElement; gl: WebGL2RenderingContext; tx: WebGLTexture; cv: WebGLTexture; u: Record<string, WebGLUniformLocation | null>};
let glFoto: GlFoto | null | false = null;
const etalonajeFotoGPU = (ctx: CanvasRenderingContext2D, w: number, h: number, curva: Float32Array, fR: number, fB: number,
  luz: number[], aguaAire = 1): boolean => {
  if (glFoto === false) return false;
  if (!glFoto) {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2', {premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance'});
      if (!gl) throw new Error('sin WebGL2');
      const sh = (tipo: number, src: string) => {
        const x = gl.createShader(tipo)!;
        gl.shaderSource(x, src);
        gl.compileShader(x);
        if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'sombreador');
        return x;
      };
      const pr = gl.createProgram()!;
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG_FOTO));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) ?? 'programa');
      gl.useProgram(pr);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const textura = (unidad: number) => {
        const t = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0 + unidad);
        gl.bindTexture(gl.TEXTURE_2D, t);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        return t;
      };
      const tx = textura(0), cv = textura(1);
      const u = Object.fromEntries(['img', 'curva', 'tam', 'fRB', 'luz', 'aguaAire'].map((k) => [k, gl.getUniformLocation(pr, k)]));
      gl.uniform1i(u.img, 0);
      gl.uniform1i(u.curva, 1);
      glFoto = {c, gl, tx, cv, u};
    } catch (x) {
      console.warn('[etalonajeFoto] sin GPU, por la CPU:', x);
      glFoto = false;
      return false;
    }
  }
  const {c, gl, tx, cv, u} = glFoto;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  gl.viewport(0, 0, w, h);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, cv);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, curva.length, 1, 0, gl.RED, gl.FLOAT, curva);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tx);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
  gl.uniform2i(u.tam, w, h);
  gl.uniform2f(u.fRB, fR, fB);
  gl.uniform3f(u.luz, luz[0], luz[1], luz[2]);
  gl.uniform1f(u.aguaAire, aguaAire);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (gl.getError() !== gl.NO_ERROR) { glFoto = false; return false; }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'copy'; ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.drawImage(c, 0, 0, w, h, 0, 0, w, h);
  ctx.restore();
  return true;
};

let muestraFoto: HTMLCanvasElement | null = null;
/** Parámetros del etalonaje de foto medidos en `src` (w×h): curva de luminancia, balance R/B y tinte de las luces. */
export const parametrosFoto = (src: CanvasImageSource, w: number, h: number, sol: SolMapa, inclinacion = 60) => {
  const MW = 192, MH = 108;
  muestraFoto ??= Object.assign(document.createElement('canvas'), {width: MW, height: MH});
  const mc = muestraFoto.getContext('2d', {willReadFrequently: true})!;
  mc.imageSmoothingQuality = 'high';
  mc.drawImage(src, 0, 0, w, h, 0, 0, MW, MH);
  const md = mc.getImageData(0, 0, MW, MH).data;
  let n = MW * MH;
  const todas = new Float32Array(n);
  let sr = 0, sb = 0, nt = 0;
  for (let i = 0; i < n; i++) {
    const r = md[i * 4] / 255, g = md[i * 4 + 1] / 255, b = md[i * 4 + 2] / 255;
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Balance medido sin el agua (12-11, mar): el golfo verde azulado a L 0,25 (color de la foto por región) bajaba el R/B
    // del cuadro y el balance calentaba al tope (×1,1 / ×0,92) también la tierra: QUEMADO 1,54 en t27 frente a 1,34 con el
    // agua casi negra de antes, que apenas pesaba en la suma. Misma regla de agua que el etalonaje de abajo.
    const aguaB = L < 0.32 && md[i * 4 + 2] >= md[i * 4] && md[i * 4 + 2] >= 0.9 * md[i * 4 + 1];
    // Agua que refleja el cielo (13-11): el mar de agua viva visto en oblicuo (Fresnel, src/agua-viva.ts) sale gris cian
    // claro (L 0,36–0,7, rojo 12–15 niveles bajo verde y azul) y no es ni agua oscura ni somera (la oscura sigue en la
    // curva: sacarla subía el punto negro y Urabá caía a contraste 0,24); medida como tierra, su
    // franja junto al horizonte ponía el p99,5 de la curva y el balance, y la tierra del ascenso de Necoclí quedaba sin
    // abrir (contraste 0,41 → 0,38, luces R/B 1,11 → 1,07; bisección: fusión de mar-claro). Solo sale de la MEDIDA.
    const aguaCielo = md[i * 4 + 2] >= md[i * 4] + 6 && md[i * 4 + 1] >= md[i * 4] + 6 && L >= 0.36 && L < 0.7;
    if (!aguaB && !aguaCielo && aguaSomera(md[i * 4], md[i * 4 + 1], md[i * 4 + 2], L) < 0.5) { sr += r; sb += b; }
    // La curva se mide sin el agua somera clara (aguaSomera, que el etalonaje casi no toca): con el golfo turquesa en el
    // p95 la tierra de Urabá quedaba sin abrir (contraste 0,38 tras protegerla).
    if (!aguaCielo && aguaSomera(md[i * 4], md[i * 4 + 1], md[i * 4 + 2], L) < 0.5) todas[nt++] = L;
  }
  const lums = nt >= n * 0.2 ? todas.subarray(0, nt) : (() => {
    for (let i = 0; i < n; i++) todas[i] = (0.2126 * md[i * 4] + 0.7152 * md[i * 4 + 1] + 0.0722 * md[i * 4 + 2]) / 255;
    return todas;
  })();
  n = lums.length;
  const orden = lums.slice().sort();
  // Punto negro como mucho a 0,1: en un cuadro muy claro (desierto) el 2 % más oscuro estaba a ~0,3 y todo lo que bajaba
  // de ahí se aplastaba a NEGRO: el pin rojo, las calles y los rótulos (ronda 2 del barrido global, Tamanrasset).
  const lo = Math.min(0.1, orden[Math.floor(n * 0.02)]), hi = orden[Math.floor(n * 0.995)];
  const k = sol.calidez;
  const [gR, gB] = balanceBlanco(sr, sb, k); // src/balance-blanco.ts: nunca enfría una escena cálida
  const gan = Math.min(2.6, 0.82 / Math.max(0.05, hi - lo));
  const nivel = (x: number) => Math.max(0, (x - lo) * gan + 0.04 + (x < lo ? 0 : 0));
  let m = 0;
  for (let i = 0; i < n; i += 3) m += nivel(lums[i]);
  m /= Math.ceil(n / 3);
  const gam = Math.min(1.15, Math.max(0.6, Math.log(0.33) / Math.log(Math.min(0.9, Math.max(0.08, m)))));
  const S = (y: number) => y + 0.35 * y * (1 - y) * (y - 0.4); // S suave alrededor del gris medio
  // Hombro largo (12-11): desde 0,72 con techo 0,90 los tejados, la arena y los campos claros se apilaban en 0,84–0,86 sin
  // textura (y en 9:16 los campos crema cruzaban el umbral de «sujeto claro» del crítico, ESCALA t33–34). Desde 0,62 y más
  // lento (techo 0,88): 0,9 → 0,79 y 1,1 → 0,84 (antes 0,83 y 0,86), como el rolloff de una película.
  const hombro = (y: number) => (y < 0.62 ? y : 0.62 + 0.26 * (1 - Math.exp(-(y - 0.62) / 0.26)));
  // Sin techo en 1 antes del hombro (12-11): todo lo que pasaba del p99,5 (los tejados y la arena de un pueblo que ocupa
  // más del 0,5 % del cuadro) se aplastaba en el mismo valor y el pueblo salía en una meseta crema sin textura. Hasta 1,4
  // (la S sigue creciente) y el hombro largo lo redondea.
  const base = (x: number) => S(Math.min(1.4, nivel(x)) ** gam);
  // Techo de contraste: si p95−p5 pasara de 0,58, se cierra alrededor de 0,36; por debajo de 0,46 se abre (×1,45 como mucho).
  const c0 = base(orden[Math.floor(n * 0.95)]) - base(orden[Math.floor(n * 0.05)]);
  // Abre hasta 0,5 (0,46 hasta el 13-11): con la tierra sin croma de más ni luces crema del sombreado, Urabá bajaba de 0,43 a
  // 0,40 de contraste (prueba-perfil-luz); el contraste vuelve por la curva global, no por el relieve.
  const cierra = c0 > 0.58 ? 0.58 / c0 : Math.min(1.45, Math.max(1, 0.5 / Math.max(0.05, c0)));
  const tono = (x: number) => hombro(Math.max(0.02, 0.36 + (base(x) - 0.36) * cierra));
  const TT = 1024;
  const curva = new Float32Array(TT);
  for (let i = 0; i < TT; i++) curva[i] = tono(i / (TT - 1));
  // Luces de la tarde: más quitando azul que sumando rojo (13-11, 3.ª vuelta: con +10 % de rojo la selva de Urabá perdía
  // su verde frente al Sentinel-2 del sitio, G/R 1,0 frente a 1,54).
  const luz = [0.025 + 0.025 * k, 0.008 * k, -(0.045 + 0.055 * k)];
  return {curva, fR: gR / 255, fB: gB / 255, luz, aguaAire: aguaAire(inclinacion)};
};
/**
 * Cuánta de la compresión de croma de cromaFoto recibe el agua azul (13-11, «mar claro»): esa compresión imita decenas de
 * km de aire entre la cámara y un paisaje lejano (planos oblicuos de AI Telly), pero con la cámara en planta no hay ese
 * aire y el Mediterráneo salía azul pizarra (saturación 0,83 del Sentinel-2 → 0,45; ortofoto IGN de Marsella: 0,69).
 * En planta el agua recibe el 30 % de la compresión y desde 60° de inclinación (la misma rampa que la perspectiva aérea
 * del etalonaje hiperreal) toda. La tierra y la vegetación no cambian.
 */
export const aguaAire = (inclinacion: number) => 0.3 + 0.7 * Math.min(1, Math.max(0, (inclinacion - 15) / 45));
/**
 * Agua somera clara (12-11, 2.ª vuelta): la capa de agua viva cubre a escala regional el mar de 6–30 m (src/agua-viva.ts)
 * con un turquesa claro (L 0,3–0,55) que la protección del agua de arriba (solo agua oscura, L < 0,32) no reconocía: la
 * curva lo levantaba como si fuera tierra y el golfo de Urabá salía turquesa fosforito, el más claro del cuadro (las luces
 * de prueba-perfil-luz bajaban de R/B 1,20 a 0,84; bisección: commit 80931b27). Cian claro = el rojo es el canal más bajo
 * con 12 niveles de margen frente al verde y al azul: la selva (azul < rojo), la arena y los tejados no entran.
 */
export const aguaSomera = (r0: number, g0: number, b0: number, L0: number) =>
  b0 >= r0 + 12 && g0 >= r0 + 12 && L0 < 0.6 ? Math.min(1, (Math.min(b0, g0) - r0 - 12) / 16) * Math.min(1, (0.6 - L0) / 0.1) : 0;
/**
 * Croma alta del agua y los verdes (12-11, brecha medida con AI Telly): sus planos aéreos dan saturación HSV 0,17–0,33 y el
 * reel de Necoclí 0,37–0,61 (el golfo de Urabá a 0,72, azul de tinta, y la selva verde neón vista desde 100 km). Un
 * paisaje visto a través de decenas de km de aire nunca llega a esa pureza. Por encima de saturación 0,3 se comprime
 * hacia el gris de su misma luminancia (×0,5 como mucho desde 0,75; a 0,45 ×0,87, a 0,6 ×0,63). El orden de los canales no cambia
 * (el agua sigue con azul ≥ rojo) y lo que domina el rojo (llamas, pins, arena, tejados) no se toca.
 */
export const cromaFoto = (R: number, G: number, B: number, agua = 1): [number, number, number] => {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  if (mx <= 0) return [R, G, B];
  const q = Math.min(1, Math.max(0, ((mx - mn) / mx - 0.3) / 0.45));
  // Agua azul (azul por encima del rojo y de 0,9·verde): solo la parte de la compresión que da el aire (aguaAire).
  const aW = Math.min(1, Math.max(0, (B - Math.max(R, 0.9 * G)) / 8));
  // Entra en rampa según cuánto le saca el verde o el azul al rojo (0–8 niveles): con un corte seco en R = máx(G, B) la
  // CPU y la GPU caían a lados distintos por redondeo (hasta 29 niveles en ocres, prueba-render-rapido f0030).
  const l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const k = (1 - 0.5 * q * q * (3 - 2 * q) * Math.min(1, Math.max(0, (Math.max(G, B) - R) / 8)) * (1 - (1 - agua) * aW)) * cromaTierra(R, G, B, l);
  const r = l + (R - l) * k, g = l + (G - l) * k;
  const t = OCRE_TIERRA * pesoTierra(R, G, B, l) * Math.max(0, g - r);
  return [r + t, g - 0.297 * t, l + (B - l) * k];
};
/**
 * Tono ocre de la tierra (12-11, 2.ª vuelta): calentar con la película subía la saturación (índice QUEMADO 1,42) y sin ella
 * la tierra quedaba fría (R/B 1,14 < 1,25). AI Telly es más ocre que verde (G/R de la tierra 0,91; el reel 1,0–1,05):
 * en la familia verde-amarilla el rojo sube hacia el verde (el 40 % de la diferencia; con el 80 % Urabá se volvía sabana seca) y el verde baja lo que mantiene la
 * luminancia (−0,297·t). La saturación (máx − mín)/máx casi no cambia y el R/B sube: calor sin croma.
 */
// 13-11, 3.ª vuelta: 0 (era 0,4–0,8). Girar hacia ocre volvía Urabá una sabana parda (G/R de la tierra 1,0–1,05 frente a
// 1,54 del Sentinel-2 real del sitio, scripts/critico/calibracion/tierra-uraba-s2.jpg): el tono se calibra con el satélite del
// mismo lugar, no con los paisajes áridos de AI Telly. El calor de la hora dorada lo pone la película quitando azul.
export const OCRE_TIERRA = 0;
/** Peso de la familia verde-amarilla de la tierra (rojo ≥ azul, verde ≥ 0,78·rojo, luz < 0,85), en rampas. */
// Desde G/R 0,5 (los ocres y pardos de la tierra también: con el corte en 0,78 la tierra ocre seguía a saturación 0,30–0,34)
// y sin las llamas: lo rojo-naranja muy claro y saturado (R > 170 y saturación > 0,4: el penacho, capa 3D en el mismo lienzo).
export const pesoTierra = (R: number, G: number, B: number, l: number) => {
  const mx = Math.max(R, G, B), s = mx > 0 ? (mx - Math.min(R, G, B)) / mx : 0;
  return Math.min(1, Math.max(0, (R - B) / 8)) * Math.min(1, Math.max(0, (G / Math.max(1, R) - 0.5) / 0.15))
    * Math.min(1, Math.max(0, (0.85 - l / 255) / 0.12))
    * (1 - Math.min(1, Math.max(0, (R - 170) / 30)) * Math.min(1, Math.max(0, (s - 0.4) / 0.15)));
};
/**
 * Croma de la tierra (12-11, queja del usuario «está quemado… que siempre se vea cálido, armónico»): la tierra verde y
 * amarilla del reel salía ácida (saturación mediana 0,34–0,40 y croma de los amarillo-verdes 0,13–0,19) frente a los planos
 * aéreos de AI Telly (0,22–0,33 y 0,06–0,10; execution/critico_video.py, QUEMADO). Por encima de saturación 0,16 se
 * comprime ×0,45 (0,38 → 0,26; 0,5 → 0,31): el verde sigue verde, no gris. Solo en la tierra (pesoTierra: rojo ≥ azul,
 * verde ≥ 0,5·rojo, sin las llamas ni las luces ≥ 0,85). Todo en rampas: la CPU y la GPU (FRAG_FOTO y src/compositor-gl.ts)
 * caen al mismo lado aunque redondeen distinto. Devuelve el factor sobre la croma (C − l).
 */
export const cromaTierra = (R: number, G: number, B: number, l: number) => {
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const s = mx > 0 ? (mx - mn) / mx : 0;
  if (s <= 0.16) return 1;
  return 1 - pesoTierra(R, G, B, l) * (1 - (0.16 + (s - 0.16) * 0.45) / s);
};
export const etalonajeFoto = (ctx: CanvasRenderingContext2D, w: number, h: number, sol: SolMapa, inclinacion = 60) => {
  const {curva, fR, fB, luz, aguaAire: aA} = parametrosFoto(ctx.canvas, w, h, sol, inclinacion);
  const TT = curva.length;
  const sombra = [-0.03, -0.005, 0.04];
  // Lo de cada píxel, en la GPU (mismo cálculo; ver etalonajeFotoGPU). La CPU queda de respaldo y para la prueba de imagen.
  if (!renderClasico() && etalonajeFotoGPU(ctx, w, h, curva, fR, fB, luz, aA)) return;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  // Suavizado 3×3 de la textura solo donde es agua (copia del original para leer vecinos).
  const src = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r0 = src[i], g0 = src[i + 1], b0 = src[i + 2];
      const L0 = (0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0) / 255;
      // Rojo de señal (pins, flechas, marcas: R > 2,2·G y > 2,2·B) no es terreno: sin curva ni viraje (el pin salía negro
      // sobre el desierto, cuyo punto negro estaba alto).
      if (r0 > 140 && r0 > 2.2 * g0 && r0 > 2.2 * b0) continue;
      // Agua: oscura (< 0,36; 0,32 hasta el 13-11: con la foto menos recortada el agua de Urabá pasaba del umbral, recibía
      // la curva entera y salía con 1,37× el detalle fino de la base), azul ≥ rojo y azul ≥ 0,9·verde (la selva < 0,8·verde).
      const agua = Math.max(L0 < 0.36 && b0 >= r0 && b0 >= 0.9 * g0 ? Math.min(1, (0.36 - L0) / 0.08) * Math.min(1, (b0 - 0.9 * g0 + 2) / 6) : 0, aguaSomera(r0, g0, b0, L0));
      if (agua > 0 && x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        let sr2 = 0, sg2 = 0, sb2 = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = i + (dy * w + dx) * 4;
          sr2 += src[j]; sg2 += src[j + 1]; sb2 += src[j + 2];
        }
        r0 += (sr2 / 9 - r0) * agua; g0 += (sg2 / 9 - g0) * agua; b0 += (sb2 / 9 - b0) * agua;
      }
      // Arena: EOX 2016 da el Sahara crema-amarillo (G/R 0,96 medido en Tamanrasset z6; un desierto real visto desde el
      // aire va de 0,80 a 0,88: ocre). En píxeles claros y cálidos de la familia amarilla (R ≥ G, R > 1,25·B) el verde baja
      // hacia 0,87·R; la vegetación (G > R), el agua y los grises no se tocan (barrido global 11-11).
      // Pesos suaves (con umbrales duros salían motas verdes donde G apenas pasaba de R): familia amarilla hasta G/R 1,02 (1,12 hasta el 13-11: también
      // ocreaba los potreros verde-amarillos de Urabá al sol de la tarde; la arena del Sahara está en 0,96),
      // cálido desde R/B 1,15, claro desde L 0,3.
      const gr = g0 / Math.max(1, r0), rb = r0 / Math.max(1, b0);
      const wa = Math.min(1, Math.max(0, (1.02 - gr) / 0.1)) * Math.min(1, Math.max(0, (rb - 1.15) / 0.2)) * Math.min(1, Math.max(0, (L0 - 0.3) / 0.15));
      if (wa > 0 && g0 > 0.87 * r0) g0 -= (g0 - 0.87 * r0) * wa * 0.75;
      // El viraje de la hora dorada no tiñe el agua (13-11, relevo de la órbita): con las ganancias enteras el Caribe hondo
      // (Sentinel-2 R/B 0,29–0,40, execution/preparar_agua_color.py) salía a 0,61, «agua turbia casi negra» del crítico a
      // z7,6. Como la película (lN), el agua conserva su color medido; su calor lo pone el reflejo del sol en agua-viva.
      const r = r0 * (fR + (1 / 255 - fR) * agua), g = g0 / 255, b = b0 * (fB + (1 / 255 - fB) * agua);
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      let L2 = curva[Math.min(TT - 1, Math.round(L * (TT - 1)))];
      // En el agua, casi sin cambio (7 % de la curva; 15 % hasta el 13-11: con la foto menos recortada, raster-contrast 0,18, la
      // curva abría más y el agua de Urabá salía con 1,37× el detalle fino de la base, prueba-perfil-luz ≤ 1,3).
      L2 = L2 + (L - L2) * 0.93 * agua;
      const kk = L > 1e-4 ? L2 / L : 0;
      // Calor de las luces hasta 0,82 (antes se apagaba en 0,74): con el mar de agua viva (azul petróleo y cabrilleo, 12-11)
      // las luces de Urabá quedaban en R/B 1,13 (perfil ≥ 1,15; referente de hora dorada 1,25–1,6). Por encima de 0,82
      // (el 1 % más claro: arena, tejados) sigue sin viraje, así no vira a amarillo.
      const wl = L2 > 0.35 ? Math.min(1, (L2 - 0.35) / 0.15) * Math.max(0, Math.min(1, (0.82 - L2) / 0.2)) : 0;
      // Luces altas (arena, tejados): un 35 % hacia el neutro, que no viren a amarillo.
      // Protección de tonos cálidos: la arena y la roca rojiza (R > 1,25·B) solo un 8 %: al 35 % el Sahara salía oliva.
      const calido = r0 > 1.25 * b0 + 4;
      const neu = L2 > 0.55 ? Math.min(1, (L2 - 0.55) / 0.15) * (calido ? 0.08 : 0.35) : 0;
      const ws = L2 < 0.3 ? (0.3 - L2) / 0.3 : 0;
      const t = 255 * L2;
      const R0 = r * kk * 255, G0 = g * kk * 255, B0 = b * kk * 255;
      const R = R0 + (t - R0) * neu + t * (luz[0] * wl + sombra[0] * ws);
      const G = G0 + (t - G0) * neu + t * (luz[1] * wl + sombra[1] * ws);
      const B = B0 + (t - B0) * neu + t * (luz[2] * wl + sombra[2] * ws);
      const [Rc, Gc, Bc] = cromaFoto(R, G, B, aA);
      d[i] = Rc > 232 ? 232 : Rc; d[i + 1] = Gc > 232 ? 232 : Gc; d[i + 2] = Bc > 232 ? 232 : Bc;
    }
  }
  ctx.putImageData(img, 0, 0);
};

/** Lo mismo que hace la ruta clásica de componerMapa, como datos para el compositor de la GPU (src/compositor-gl.ts). */
const planComposicion = (o: OpcionesEstilo, w: number, h: number, estilo: EstiloId | undefined, vista: VistaOptica | undefined,
  fuente: CanvasImageSource, hiper: boolean): PlanComposicion => {
  const plan: PlanComposicion = {medir: perfilActivo ? medir : undefined};
  const sol = solMapa(o, vista?.lat);
  // Profundidad de campo (profundidadDeCampo / lenteAtlas).
  const d = desenfoqueEfectivo(o, vista) * factorCiudad(o, vista);
  const foco = vista?.foco ?? fraccionCentroOptico(w, h);
  if (d > 0) {
    if (estilo === 'atlas') {
      const s = sigmaAtlas(d, h) * (hiper ? (h > w ? 0.55 : 0.75) : 1);
      const niveles = hiper ? (h > w ? LENTE_HIPER_VERTICAL : LENTE_HIPER_APAISADO) : LENTE_ATLAS;
      plan.dof = {bordeTransparente: false, niveles: niveles.map((n) => ({sigma: n.sigma * s, paradas: desplazarParadas(n.paradas, foco - 0.5)}))};
    } else {
      plan.dof = {bordeTransparente: true, niveles: [{sigma: (d * h) / 110,
        paradas: desplazarParadas([[0, 1], [0.12, 0.7], [0.26, 0], [0.86, 0], [1, 0.45]], foco - 0.5)}]};
    }
  }
  // Bruma de ciudad (brumaCiudad).
  if (vista && (vista.ciudad3d ?? o.ciudad3d) && vista.zoom >= 12.5) {
    const fuerza = Math.min(1, Math.max(0, (vista.inclinacion - 52) / 22)) * Math.min(1, (vista.zoom - 12.5) / 1.2);
    if (fuerza > 0) {
      const noche = o.ciudadNoche ?? (estilo === 'noche' || estilo === 'luces' || estilo === 'noche-dramatica');
      plan.bruma = {color: noche ? [14, 18, 28] : [232, 228, 220], alto: h * 0.3, paradas: [[0, 0.42 * fuerza], [0.45, 0.14 * fuerza], [1, 0]]};
    }
  }
  plan.perspectiva = degradadoPerspectiva(h, vista, estilo, o, sol) ?? undefined;
  plan.perspectivaTras = perspectivaTrasPelicula(estilo);
  if (estilo === 'satelite' || estilo === 'tierra') plan.niveles = lutNiveles;
  if (hiper) {
    const lut = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) lut.set([curvaHiper[0][i], curvaHiper[1][i], curvaHiper[2][i], 255], i * 4);
    plan.hiper = {lut, aire: Math.min(1, Math.max(0, ((vista?.inclinacion ?? 0) - 15) / 45)), fotograma: vista?.fotograma ?? 0,
      amp: 7.5 * Math.min(1.4, Math.max(0.7, Math.min(w, h) / 1080))};
  }
  if (estilo && ESTILOS_FOTO.includes(estilo) && o.etalonajeFoto !== false) plan.foto = (src, ww, hh) => parametrosFoto(src, ww, hh, sol, vista?.inclinacion ?? 0);
  const e = o.etalonaje ?? 0;
  if (e > 0) plan.sepia = e;
  const sinLente = (globalThis as unknown as {eeSinLente?: boolean}).eeSinLente;
  const peli = o.pelicula !== false && !sinLente ? peliculaDe(estilo, sol.calidez) : null;
  if (peli) {
    const g = globalThis as unknown as {eeDepurarMascara3d?: (c: CanvasImageSource) => void};
    g.eeDepurarMascara3d?.(fuente); // pruebas: scripts/prueba-dorada-piezas3d.mjs
    plan.pelicula = {luts: (src, ww, hh) => lutsPelicula(src, ww, hh, peli), mascara: fuente, halation: peli.halation};
  }
  if (o.lenteCine !== false && !sinLente) {
    const a = acabadoMapaDe(estilo);
    plan.lente = {vineta: a.vineta, grano: a.grano, fotograma: vista?.fotograma ?? 0, tesela: granoTesela()};
  }
  return plan;
};

/**
 * Dibuja el mapa con la óptica del proyecto: etalonaje (saturación y contraste más bajos,
 * negros levantados en tono cálido) y desenfoque de profundidad arriba y, más suave, abajo.
 * La vista previa usa la misma profundidad de campo (pintarDesenfoquePrevia) y el etalonaje en CSS (aplicarOpticaPrevia).
 */
export const componerMapa = (
  ctx: CanvasRenderingContext2D, fuente: CanvasImageSource, w: number, h: number, o: OpcionesEstilo, estilo?: EstiloId,
  vista?: VistaOptica,
) => {
  const e = o.etalonaje ?? 0;
  // Perfil (?perfil=1): cada paso espera a que el lienzo termine, para que su coste no caiga en la lectura del siguiente.
  const medir = <T>(clave: string, f: () => T): T => medirPaso(clave, ctx, f);
  ctx.save();
  // Épocas: etalonaje de archivo (sepia suave) encadenado al del estilo (src/epocas.ts).
  const filtro = [e > 0 ? `saturate(${1 - 0.18 * e}) contrast(${1 - 0.14 * e})` : '', filtroArchivo(o)].filter(Boolean).join(' ');
  ctx.filter = filtro || 'none';
  ctx.imageSmoothingQuality = 'high'; // el mapa puede venir al doble de resolución (supermuestreo)
  medir('cm.dibujarMapa', () => ctx.drawImage(fuente, 0, 0, w, h));
  ctx.restore();
  const hiper = esHiperreal(estilo, o);
  // Todo lo demás en un solo contexto WebGL2 (src/compositor-gl.ts): misma imagen, sin leer ni filtrar el cuadro entero
  // en el lienzo 2D. ?renderClasico=1 (o sin WebGL2) sigue por la ruta de siempre, la de referencia de la prueba.
  // EXPERIMENTAL (12-11): solo con ?compositorGL=1 o globalThis.eeCompositorGL. En SwiftShader a 1920×1080 aún tarda ×12 la
  // ruta clásica y difiere hasta 19 niveles en píxeles sueltos (agua): no va por defecto hasta medirlo en una GPU real.
  if (!renderClasico() && compositorGLPedido() && componerGL(ctx, w, h, planComposicion(o, w, h, estilo, vista, fuente, hiper))) return;
  medir('cm.profundidad', () => profundidadDeCampo(ctx, w, h, desenfoqueEfectivo(o, vista) * factorCiudad(o, vista), estilo, ctx.canvas, '',
    vista?.foco ?? fraccionCentroOptico(w, h), hiper));
  medir('cm.bruma', () => brumaCiudad(ctx, w, h, o, vista, estilo));
  // Perspectiva aérea: en los estilos de foto va DESPUÉS del etalonaje y la película (perspectivaTrasPelicula): el aire
  // lejano no lo calienta la hora dorada. Antes del etalonaje, su ganancia R/B (hasta ×1,5) volvía la bruma blanca
  // azulada en una franja melocotón a contraluz (12-11); en AI Telly el aire lejano da R/B 0,85–0,96 y 1,01–1,05 de cara al sol.
  const perspTras = perspectivaTrasPelicula(estilo);
  if (!perspTras) medir('cm.perspectiva', () => pintarPerspectivaAerea(ctx, w, h, vista, estilo, o, solMapa(o, vista?.lat)));
  if (estilo === 'satelite' || estilo === 'tierra') medir('cm.niveles', () => nivelesFoto(ctx, w, h));
  if (hiper) medir('cm.etalonajeHiperreal', () => etalonajeHiperreal(ctx, w, h, vista?.inclinacion ?? 0, vista?.fotograma ?? 0));
  if (estilo && ESTILOS_FOTO.includes(estilo) && o.etalonajeFoto !== false) medir('cm.etalonajeFoto', () => etalonajeFoto(ctx, w, h, solMapa(o, vista?.lat), vista?.inclinacion ?? 0));
  if (e > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(46,34,22,${0.8 * e})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(255,231,196,${0.35 * e})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  // Película (src/lente-mapa.ts): curva fílmica, hora dorada medida y halation, solo en los estilos de foto.
  const peli = o.pelicula !== false && !(globalThis as unknown as {eeSinLente?: boolean}).eeSinLente ? peliculaDe(estilo, solMapa(o, vista?.lat).calidez) : null;
  if (peli) medir('cm.pelicula', () => peliculaMapa(ctx, w, h, peli, fuente as CanvasImageSource)); // alfa 254 = piezas 3D (src/luz-piezas3d.ts)
  if (perspTras) medir('cm.perspectiva', () => pintarPerspectivaAerea(ctx, w, h, vista, estilo, o, solMapa(o, vista?.lat)));
  // Lente de cine en todos los estilos (src/lente-cine.ts): viñeta y grano en los de foto; en los gráficos, solo luz.
  if (o.lenteCine !== false && !(globalThis as unknown as {eeSinLente?: boolean}).eeSinLente)
    medir('cm.lente', () => acabadoLenteMapa(ctx, w, h, acabadoMapaDe(estilo), vista?.fotograma ?? 0));
};

/**
 * Etalonaje de la vista previa en CSS (filtro del lienzo del mapa y capas .optica lift/calido).
 * La profundidad de campo ya no va en CSS: antes eran capas con backdrop-filter dentro del mapa escalado, y Chromium
 * con tarjeta gráfica y escala de Windows al 150 % capturaba el fondo a 1/1,5 de su tamaño y rellenaba el resto con
 * su borde en espejo: abajo salía el mapa reflejado (Taiwán al revés, dos Taipéi). Ver pintarDesenfoquePrevia.
 */
export const aplicarOpticaPrevia = (marco: HTMLElement, o: OpcionesEstilo) => {
  const e = o.etalonaje ?? 0;
  const filtro = [e > 0 ? `saturate(${1 - 0.18 * e}) contrast(${1 - 0.14 * e})` : '', filtroArchivo(o),
    o.acabado === 'hiperreal' ? 'contrast(1.1) saturate(1.06)' : ''].filter(Boolean).join(' ');
  marco.style.setProperty('--mm-filtro', filtro || 'none');
  marco.style.setProperty('--mm-lift', String(0.8 * e));
  marco.style.setProperty('--mm-calido', String(0.35 * e));
};

/** Píxeles máximos del lienzo de desenfoque de la vista previa: lo desenfocado no necesita más y así va fluido. */
const MAX_PX_DOF_PREVIA = 1.2e6;

/**
 * Profundidad de campo de la vista previa: la misma que el vídeo (profundidadDeCampo), pintada en un lienzo 2D encima
 * del mapa a partir de su lienzo WebGL. Hay que llamarla en el evento 'render' del mapa (el búfer aún es válido).
 * El lienzo solo lleva las capas desenfocadas (transparente donde el mapa está nítido).
 */
export const pintarDesenfoquePrevia = (dof: HTMLCanvasElement, fuente: HTMLCanvasElement, o: OpcionesEstilo, estilo?: EstiloId,
  vista?: VistaOptica) => {
  const d = desenfoqueEfectivo(o, vista) * factorCiudad(o, vista);
  const bruma = Boolean(vista && (((vista.ciudad3d ?? o.ciudad3d) && vista.zoom >= 12.5 && vista.inclinacion > 52) || vista.inclinacion >= 20));
  if ((d <= 0 && !bruma) || !fuente.width || !fuente.height) {
    if (dof.width) dof.width = 0; // libera la memoria y no tapa nada
    return;
  }
  const k = Math.min(1, Math.sqrt(MAX_PX_DOF_PREVIA / (fuente.width * fuente.height)));
  const w = Math.max(1, Math.round(fuente.width * k));
  const h = Math.max(1, Math.round(fuente.height * k));
  if (dof.width !== w || dof.height !== h) {
    dof.width = w;
    dof.height = h;
  }
  const ctx = dof.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  profundidadDeCampo(ctx, w, h, d, estilo, fuente, 'previa-', vista?.foco ?? fraccionCentroOptico(w, h), esHiperreal(estilo, o));
  brumaCiudad(ctx, w, h, o, vista, estilo);
  pintarPerspectivaAerea(ctx, w, h, vista, estilo, o, solMapa(o, vista?.lat));
};

/**
 * Viñeta del atlas: solo oscurece las esquinas, en tono pardo. Ajustada al perfil medido en la diagonal de
 * f_0156 y f_0219 (×0,50–0,59 a 2 px de la esquina, ×0,74–0,79 a 40 px, ×0,94 a 80 px y nada a 120 px de 960;
 * el centro de los bordes, ×0,95–0,98). Se calcula una vez por tamaño a ¼ de resolución y se amplía al pintar.
 */
let vinetaCache: {w: number; h: number; c: HTMLCanvasElement} | null = null;
const mascaraVineta = (w: number, h: number) => {
  if (vinetaCache && vinetaCache.w === w && vinetaCache.h === h) return vinetaCache.c;
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w / 4));
  c.height = Math.max(2, Math.ceil(h / 4));
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    const ny = Math.abs((2 * (y + 0.5)) / c.height - 1);
    for (let x = 0; x < c.width; x++) {
      const nx = Math.abs((2 * (x + 0.5)) / c.width - 1);
      const rho = Math.hypot(nx, ny);
      const a = 0.45 * Math.pow(Math.min(1, Math.max(0, (rho - 0.95) / 0.46)), 1.6);
      const k = 4 * (y * c.width + x);
      img.data[k] = 24;
      img.data[k + 1] = 12;
      img.data[k + 2] = 0;
      img.data[k + 3] = Math.round(255 * a);
    }
  }
  g.putImageData(img, 0, 0);
  vinetaCache = {w, h, c};
  return c;
};

const SANS = '"Inter", "Helvetica Neue", Arial, sans-serif';
// La Times del atlas (Tinos negrita, OFL; public/fuentes) para los títulos de la leyenda.
const SERIFA = '"Tinos", "Times New Roman", "Liberation Serif", serif';
// Titulares de documental: Oswald (condensada). Las dos fuentes viajan con Electric Eye (public/fuentes, licencia
// OFL), así el vídeo sale igual en cualquier ordenador y no cae en Arial.
const TITULAR = '"Oswald", "Bebas Neue", Impact, sans-serif';

let fuentes: Promise<unknown> | null = null;
/** Carga Inter, Oswald y Tinos una vez. Hay que esperarla antes de pintar el primer fotograma. */
export const cargarFuentes = () => {
  if (fuentes || typeof FontFace === 'undefined') return fuentes ?? Promise.resolve();
  const base = new URL('fuentes/', document.baseURI).href;
  const caras = [new FontFace('Inter', `url(${base}Inter.ttf)`, {weight: '100 900'}),
    new FontFace('Oswald', `url(${base}Oswald.ttf)`, {weight: '200 700'}),
    new FontFace('Tinos', `url(${base}Tinos-Bold.woff2)`, {weight: '700'}),
    new FontFace('Tinos', `url(${base}Tinos-Regular.woff2)`, {weight: '400'}),
    new FontFace('Tinos', `url(${base}Tinos-Italic.woff2)`, {weight: '400', style: 'italic'})];
  fuentes = Promise.all(caras.map((f) => f.load().then((c) => document.fonts.add(c)).catch(() => undefined)));
  return fuentes;
};

/** Lo que el overlay puede pedir al mapa: cuántos datos hay en una caja (fracciones 0–1 del cuadro) y una memoria. */
/** Anota los rótulos de la pieza que caen bajo un panel del overlay (caja en px del lienzo de salida). */
/** Alto del lienzo que se está pintando (pintarOverlay): para pasar las cajas de los paneles a fracciones. */
let altoLienzo = 1;
const rotulosBajo = (w: number, caja: [number, number, number, number], panel: string, t: number) => {
  const k = w / ultimasCajas.ancho;
  // `frac`: la caja en fracciones del cuadro (no depende de que el mapa haya medido su ancho; capas.ts, encajarRotulos).
  panelesOverlay.set(panel, {caja: caja.map((v) => v / k) as [number, number, number, number], t,
    frac: [caja[0] / w, caja[1] / altoLienzo, caja[2] / w, caja[3] / altoLienzo]});
  ultimasCajas.cajas.forEach((b, i) => {
    const [x0, y0, x1, y1] = b.map((v) => v * k);
    // Un 10 % del rótulo bajo el panel ya se lee mordido («BRA…» bajo la tarjeta de Lula): al informe del revisor.
    const ix = Math.max(0, Math.min(x1, caja[2]) - Math.max(x0, caja[0]));
    const iy = Math.max(0, Math.min(y1, caja[3]) - Math.max(y0, caja[1]));
    if (ix * iy > 0.1 * (x1 - x0) * (y1 - y0)) anotarBajoPanel(ultimasCajas.nombres[i], panel, t);
  });
};

export type ApoyoOverlay = {
  datosEn?: (x0: number, y0: number, x1: number, y1: number) => number;
  /** Cuánto del foco (países y piezas resaltados, rótulos de la pieza) cubre una caja, de 0 a 1 (fracciones 0–1 del cuadro). */
  focoEn?: (x0: number, y0: number, x1: number, y1: number) => number;
  /** Esquina elegida para la leyenda: se decide una vez por render y no salta de un fotograma a otro. */
  memoria?: Map<string, string>;
  /** Editor: leer el lienzo (color de los créditos) no se hace en el mismo pintado, porque espera a todo el dibujo pendiente
   *  (2–3 s tras cargar la Demo con la CPU cargada). Se pide aquí una lectura para más tarde y se pinta con lo que devuelva
   *  (el último color leído, '1' tinta oscura / '0' blanca); el editor repinta en reposo sin esta opción y lee de verdad. */
  pedirLectura?: () => string;
  /** Lo que se ve de la historia en el encuadre, por elemento (exportar.ts, presenciaEnMapa): leyenda viva del reel. */
  presenciaEn?: (p?: Proyecto, t?: number) => {porId: Map<string, number>; porColor: Map<string, number>};
  /** Estilo «coberturas»: fracción de la tierra visible de cada clase (src/coberturas.ts), para la leyenda viva. */
  coberturasEn?: () => Map<number, number>;
  /** Rótulos del mapa dentro de una caja (fracciones 0–1 del cuadro; exportar.ts, rotulosEnMapa): las leyendas los esquivan. */
  rotulosEn?: (x0: number, y0: number, x1: number, y1: number) => number;
  /** Punto del mapa en píxeles del lienzo (el plano de detalle baja desde ahí, src/plano-detalle.ts; el ancla de las tarjetas de personaje). */
  proyectar?: (en: LonLat) => [number, number] | null;
};

/** Segundo del cuadro que se está pintando (para los registros del informe de calidad). */
let tActual = 0;

/** Idioma de los textos que pone el propio overlay (fuente, unidades, cifras): el del proyecto (opciones.idioma). */
let idiomaVideo: 'es' | 'en' = 'es';
const LOCALE = () => (idiomaVideo === 'en' ? 'en-US' : 'es-ES');

// Vista espacial de la llegada a órbita (src/vista-espacial.ts, con Three.js y modelos): se carga solo cuando un proyecto
// la usa, para no frenar el arranque del editor ni de Objetos.
let pintorOrbita: typeof pintarOrbitaAcople | null = null;
let pintorEtiqueta: ((ctx: CanvasRenderingContext2D) => void) | null = null;
let hudEnVidaOrbita: ((ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t0: number, t1: number) => Caja | null) | null = null;
let cargaOrbita: Promise<typeof import('./vista-espacial')> | null = null;
export const conOrbita = (p: Proyecto) => p.elementos.some((e) => e.tipo === 'ataque' && Boolean((e as {orbita?: unknown}).orbita));
export const cargarOrbitaAcople = () => (cargaOrbita ??= import('./vista-espacial').then((m) => {
  pintorOrbita = m.pintarOrbitaAcople;
  pintorEtiqueta = m.pintarEtiquetaObjetivo;
  hudEnVidaOrbita = m.hudEnVida;
  return m;
}));
export const pintarOverlay = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number,
  opts: ApoyoOverlay = {}) => {
  // Zonas seguras y cajas de texto del fotograma: se vacían ANTES de la vista espacial, que reserva su HUD primero.
  zonasFotograma.length = 0;
  textosFotograma.length = 0;
  // Vista espacial de un lanzamiento con llegada a órbita (src/vista-espacial.ts): a cuadro completo, bajo los textos.
  if (conOrbita(p)) {
    if (pintorOrbita) pintorOrbita(ctx, w, h, p, t);
    else void cargarOrbitaAcople();
    // Títulos y cifras que viven a la vez que el panel de la vista espacial lo esquivan DESDE QUE ENTRAN, aunque el panel
    // aún no esté (entra con el título ya en pantalla): se quedan donde entran (9:16 «PASO 4», y 290 → 537 en t 38→39).
    if (hudEnVidaOrbita && !zonasFotograma.some((z) => z.capa === 'hud-espacio')) {
      for (const e of p.elementos) {
        if (e.oculto || (e.tipo !== 'titulo' && e.tipo !== 'cifra')) continue;
        const [ini, fin] = vidaEnPlanos(e, cortesDe(p.camara));
        if (visibilidad(t, ini, fin, e.fundido) <= 0) continue;
        const caja = hudEnVidaOrbita(ctx, w, h, p, ini, fin ?? p.duracion);
        if (caja) { reservarZona('hud-espacio', caja, 2); break; }
      }
    }
  }
  pintarOverlayBase(ctx, w, h, p, t, opts);
  // La etiqueta del objetivo de la vista espacial, después de los títulos: se aparta de ellos (src/reel.ts, zonas seguras).
  if (conOrbita(p)) pintorEtiqueta?.(ctx);
  pintarSubtitulos(ctx, w, h, p, t);
  // Reservas de este fotograma: las placas de las capas WebGL (telemetría de la misión) las esquivan (src/reel.ts).
  cerrarOverlay(t, w, h);
};

/**
 * Subtítulos quemados (p.subtitulos, servidor/subtitulos.mjs): blanco sobre placa negra al 62 %, Inter seminegrita,
 * centrados. 9:16 (reel): en la franja D de la rejilla (bajo la caja segura y la leyenda viva, y 1262–1530, por encima de
 * la zona de la interfaz de la app, MARGEN_VERTICAL.abajo). 16:9 y demás: abajo, por encima de la línea de fuente, en el
 * 58 % central (las leyendas van en las esquinas); con un título de abajo en pantalla (`arriba`) suben bajo la zona de
 * títulos de arriba. La letra se reduce si una línea no cabe en el ancho, nunca por debajo de 30 px de 1080.
 */
export const pintarSubtitulos = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number) => {
  const sub = p.subtitulos;
  if (!sub?.quemar || !sub.cues?.length) return;
  const c = sub.cues.find((x) => t >= x.desde && t < x.hasta);
  if (!c?.lineas?.length) return;
  const u = Math.min(w, h) / 1080;
  const reel = esReel(w, h);
  const vertical = h > w;
  const s = w / 1080;
  let tam = (reel ? 40 * s : vertical ? 38 * u : 46 * u);
  const anchoMax = reel ? (REJILLA.caja.x1 - REJILLA.caja.x0) * s : vertical
    ? w - (MARGEN_VERTICAL.izquierda + MARGEN_VERTICAL.derecha + 40) * u : w * 0.58;
  const pad = 0.42;
  ctx.save();
  const fuente = () => { ctx.font = `600 ${tam}px ${SANS}`; };
  fuente();
  const ancho = () => Math.max(...c.lineas.map((l) => ctx.measureText(l).width)) + 2 * pad * tam;
  while (ancho() > anchoMax && tam > 30 * u) { tam -= 1 * u; fuente(); }
  const alto = tam * 1.3;
  const altoBloque = c.lineas.length * alto + 2 * pad * tam * 0.6;
  // Borde de abajo del bloque.
  const fondo = reel ? Math.min(h - MARGEN_VERTICAL.abajo * s - 12 * s, 1530 * s)
    : vertical ? h - MARGEN_VERTICAL.abajo * u - 12 * u : h - 92 * u;
  const y0 = c.arriba ? (reel ? REJILLA.mapa.y0 * s : vertical ? (MARGEN_VERTICAL.arriba + 20) * u : h * 0.1) : fondo - altoBloque;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  c.lineas.forEach((l, i) => {
    const wl = ctx.measureText(l).width + 2 * pad * tam;
    const yl = y0 + pad * tam * 0.6 + i * alto;
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - wl / 2, yl - (i ? 0 : pad * tam * 0.6), wl, alto + (i ? 0 : pad * tam * 0.6) + (i === c.lineas.length - 1 ? pad * tam * 0.6 : 0), 6 * u);
    ctx.fill();
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 3 * u;
  c.lineas.forEach((l, i) => ctx.fillText(l, w / 2, y0 + pad * tam * 0.6 + i * alto + alto / 2));
  ctx.restore();
};

/** Atribución de la imagen de alta resolución (Esri World Imagery; obligatoria en el vídeo). */
export const CREDITO_IMAGEN_ALTA = {es: 'Imagen: Esri, Maxar, Earthstar Geographics y comunidad GIS',
  en: 'Imagery: Esri, Maxar, Earthstar Geographics and the GIS User Community'};

const pintarOverlayBase = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number,
  opts: ApoyoOverlay = {}) => {
  tActual = t;
  idiomaVideo = p.opciones?.idioma === 'en' ? 'en' : 'es';
  const reel = esReel(w, h);
  // Reel: la leyenda de bandos (epocas.ts) y las de las capas se juntan en una sola, en el hueco fijo (src/reel.ts).
  const entradasReel: EntradaReel[] = [];
  // Épocas: los créditos de fronteras históricas y frentes que la pieza usa van a la línea de fuente.
  p = conCreditosEpocas(p);
  // Plano de ciudad automático a escala urbana: el crédito de OpenStreetMap (src/proyecto.ts, conCreditoCiudad).
  p = conCreditoCiudad(p);
  // Imagen de alta resolución (Esri World Imagery por defecto, servidor/imagen-alta.mjs): atribución obligatoria en el
  // vídeo cuando algún plano llega a z ≥ 15 (donde entra). ES/EN sin mezclar.
  if (hayImagenAlta() && p.estilo === 'hiperreal' && p.camara.some((k) => k.zoom >= 15) && !/Esri/.test(p.fuente ?? '')) {
    p = {...p, fuente: [p.fuente, idiomaVideo === 'en' ? CREDITO_IMAGEN_ALTA.en : CREDITO_IMAGEN_ALTA.es].filter(Boolean).join(' · ')};
  }
  // Personajes: el crédito «Foto de …» de los retratos, en inglés en un vídeo en inglés.
  const fuenteOriginal = p.fuente ?? '';
  if (p.fuente) p = {...p, fuente: idiomaVideo === 'en' ? fuenteEnIngles(fuenteDeCapasEn(p.fuente, p.elementos)) : fuenteEnEspanol(p.fuente)};
  // Misión orbital (src/orbita-acople.ts): la fuente del perfil típico y «sitio hipotético» en el idioma del vídeo.
  if (p.fuente && conOrbita(p)) p = {...p, fuente: textoOrbitaEnIdioma(p.fuente, idiomaVideo === 'en')};
  const pal = paletaDe(p.estilo, p.preset);
  altoLienzo = h;
  const u = Math.min(w, h) / 1080; // unidad relativa: escala con el lado corto (vale para 16:9 y 9:16)
  const vertical = h > w;
  // En vertical, la interfaz de Reels/TikTok tapa ~14 % arriba y ~22 % abajo: se respeta esa zona.
  const base = vertical ? h * 0.78 : h - 30 * u;
  // La fuente es letra pequeña: en vertical va abajo del todo para no tapar la acción del centro.
  const baseFuente = vertical ? h - 40 * u : base;

  // Plano de detalle (src/plano-detalle.ts): la pieza en primer plano tapa el mapa; encima siguen la viñeta, el grano y los
  // títulos, pero no la leyenda ni los rótulos del mapa (docs/APRENDIZAJES.md, regla 2: la leyenda solo lo que se ve).
  const tapa = pintarDetalle(ctx, w, h, p, t, opts.proyectar);
  if (tapa > 0.5) opts = {...opts, presenciaEn: () => ({porId: new Map(), porColor: new Map()})};

  const atlas = p.estilo === 'atlas';
  // Viñeta
  // Hiperreal: la viñeta va en el etalonaje (elíptica y uniforme); la máscara parda del atlas encima hacía manchas.
  const hiperVineta = esHiperreal(p.estilo, p.opciones);
  if (hiperVineta) {
    // nada
  } else if (p.opciones.vineta > 0 && atlas) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.opciones.vineta / 0.45); // la máscara está calibrada para vineta 0,45
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(mascaraVineta(w, h), 0, 0, w, h);
    ctx.restore();
  } else if (p.opciones.vineta > 0) {
    ctx.save();
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${0.55 * p.opciones.vineta})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Grano: textura desplazada por fotograma para que "viva".
  const grano = granoArchivo(p.opciones); // con etalonaje de archivo, un grano mínimo
  if (grano > 0) {
    const tex = texturaRuido();
    const f = Math.floor(t * 24);
    const dx = (f * 73) % 256;
    const dy = (f * 151) % 256;
    ctx.save();
    ctx.globalAlpha = 0.16 * grano;
    ctx.globalCompositeOperation = 'overlay';
    const pat = ctx.createPattern(tex, 'repeat')!;
    const escala = Math.max(1, u * 1.2);
    pat.setTransform(new DOMMatrix().translate(-dx, -dy).scale(escala));
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Viaje al espacio (src/espacio/escena.ts): sale del mapa con un fundido y lo tapa entero; títulos y fuente van encima.
  pintarEspacio(ctx, w, h, p, t);

  // Esquema sin mapa (cadenas de valor, src/esquema.ts): tapa el mapa entero; títulos y fuente van encima.
  for (const e of p.elementos) {
    if (e.oculto || e.tipo !== 'esquema') continue;
    const [ini, fin] = vidaEnPlanos(e, cortesDe(p.camara));
    const op = visibilidad(t, ini, fin, e.fundido);
    if (op > 0) pintarEsquema(ctx, w, h, e, t, op, ini);
  }

  // Recortes de archivo y gráficos (debajo de los títulos)
  for (const e of p.elementos) {
    if (e.oculto || (e.tipo !== 'recorte' && e.tipo !== 'grafico')) continue;
    const op = visibilidad(t, ...vidaEnPlanos(e, cortesDe(p.camara)), e.fundido);
    if (op <= 0) continue;
    if (e.tipo === 'recorte') pintarRecorte(ctx, w, h, u, e, op);
    else pintarGrafico(ctx, w, h, u, e, op, t);
  }

  // Mapa de situación (las cifras, después de los títulos: se apartan de ellos y no los empujan).
  for (const e of p.elementos) {
    if (e.oculto || e.tipo !== 'situacion') continue;
    const op = visibilidad(t, ...vidaEnPlanos(e, cortesDe(p.camara)), e.fundido);
    if (op <= 0) continue;
    pintarSituacion(ctx, w, h, u, e, op, p, t);
  }

  // Personajes: tarjeta de cada líder junto a su ancla (src/personaje.ts). Los rótulos del mapa se apartan de ella.
  const cajasPersonajes: [number, number, number, number][] = [];
  // Los lugares de los que habla el vídeo (chinchetas, textos con lugar y las anclas de las otras tarjetas): ninguna
  // tarjeta los tapa (Yalta, Londres, Moscú en un plano de Yalta 1945).
  const lugares: {id: string; caja: [number, number, number, number]}[] = [];
  if (opts.proyectar) {
    for (const x of p.elementos) {
      if (x.oculto || !(x.tipo === 'pin' || x.tipo === 'texto' || x.tipo === 'personaje') || !x.en) continue;
      if (visibilidad(t, ...vidaEnPlanos(x, cortesDe(p.camara)), x.fundido) <= 0) continue;
      const f = opts.proyectar(x.en);
      if (!f || !Number.isFinite(f[0]) || !Number.isFinite(f[1])) continue;
      // La chincheta y su nombre (a un lado u otro del punto): un margen generoso alrededor.
      const rx = (x.tipo === 'personaje' ? 30 : 110) * u;
      const ry = (x.tipo === 'personaje' ? 30 : 46) * u;
      lugares.push({id: x.id, caja: [f[0] - rx, f[1] - ry, f[0] + rx, f[1] + ry]});
    }
  }
  for (const e of p.elementos) {
    if (e.oculto || e.tipo !== 'personaje') continue;
    const [ini, fin] = vidaEnPlanos(e, cortesDe(p.camara));
    const op = visibilidad(t, ini, fin, e.fundido);
    if (op <= 0) continue;
    const s = t - ini;
    // Entra por fases (no con el fundido); el fundido solo recoge la tarjeta al salir.
    const salida = s < 1.2 ? 1 : op;
    let ancla: [number, number] | null = null;
    if (e.en && opts.proyectar) {
      const f = opts.proyectar(e.en);
      if (f && Number.isFinite(f[0]) && Number.isFinite(f[1]) && f[0] > -0.02 * w && f[0] < 1.02 * w && f[1] > -0.02 * h && f[1] < 1.02 * h) ancla = f;
    }
    const d = pintarPersonaje(ctx, w, h, u, e, s, salida, ancla, pal.acento, idiomaVideo,
      [...cajasPersonajes, ...lugares.filter((l) => l.id !== e.id).map((l) => l.caja)],
      fuenteOriginal.includes(`Foto de ${e.persona}:`));
    if (d) {
      cajasPersonajes.push(d.caja);
      rotulosBajo(w, d.caja, `la tarjeta de ${e.persona}`, t);
      if (d.textos.length) anotarTexto({tipo: 'cartela', texto: d.textos.join(' · '), caja: d.caja, px: 22 * u}, w);
    }
  }

  // Para las pruebas (scripts/prueba-video-idiomas.mjs): cajas de las tarjetas y de los lugares del último cuadro.
  (globalThis as {eeCajasPersonajes?: unknown}).eeCajasPersonajes = {tarjetas: cajasPersonajes, lugares};

  // Épocas: rótulo de fecha y leyenda de bandos (src/epocas.ts).
  pintarEpocas(ctx, w, h, tapa > 0.5 ? {...p, elementos: p.elementos.filter((e) => e.tipo !== 'leyenda')} : p, t, MARGEN_VERTICAL, {...opts, panel: (n, c) => rotulosBajo(w, c, n, t),
    ...(reel ? {leyendaReel: (x: EntradaReel[]) => entradasReel.push(...x)} : {})});
  // Capa histórica: leyenda del Paleolítico (src/capa-historica.ts).
  pintarCapaHistorica(ctx, w, h, p, {vertical: h > w, margenAbajo: MARGEN_VERTICAL.abajo, ...(reel ? {leyendaReel: (x: EntradaReel[]) => entradasReel.push(...x)} : {})});

  // Títulos
  for (const e of p.elementos) {
    if (e.tipo !== 'titulo' || e.oculto) continue;
    const [iniT, finT] = vidaEnPlanos(e, cortesDe(p.camara));
    const op = visibilidad(t, iniT, finT, e.fundido);
    if (op > 0 && esTituloPaso(e)) pintarTituloPaso(ctx, w, h, e, op, t - iniT, p.elementos, pal.acento);
    else if (op > 0) (reel ? pintarTituloReel : pintarTitulo)(ctx, w, h, u, e, op, p.estilo === 'documental' || p.estilo === 'minimal', pal.acento);
  }
  // Cifras: después de los títulos y del panel de la vista espacial, en zona segura (13-11: la cifra «121 m» de 9:16 tapaba la
  // telemetría y no estaba en las cajas del fotograma; «28 000 km/h» no cabía junto al panel y se quitó del 9:16).
  for (const e of p.elementos) {
    if (e.oculto || e.tipo !== 'cifra') continue;
    const op = visibilidad(t, ...vidaEnPlanos(e, cortesDe(p.camara)), e.fundido);
    if (op <= 0) continue;
    pintarCifra(ctx, w, h, u, e, op, t, globoArriba(p, w, h), LG.esEstiloPapel(p.estilo));
  }
  // Rótulos con línea guía en codo: después de títulos y cifras, para esquivarlos. En 9:16, después de la leyenda viva
  // (pueden bajar hasta el final de la caja segura y esquivan lo que ocupa la leyenda en este fotograma).
  if (!reel) pintarGuias(ctx, w, h, p, t, opts);

  // Leyenda de las capas temáticas (áreas, calor, burbujas, flujos, líneas, puertos): todas las visibles en un panel, en la esquina con
  // menos datos debajo (si el que llama sabe medirlo) y sin moverse después.
  const leyendas: {ley: Leyenda; op: number}[] = [];
  for (const e of p.elementos) {
    if (e.oculto || e.tipo !== 'capa') continue;
    const tituloAbajo = Math.max(0, ...p.elementos.filter((x) => x.tipo === 'titulo' && !x.oculto && x.posicion === 'abajo')
      .map((x) => visibilidad(t, x.desde, x.hasta, x.fundido)));
    const op = visibilidad(t, ...vidaEnPlanos(e, cortesDe(p.camara)), e.fundido) * e.opacidad * (reel ? 1 : 1 - tituloAbajo) * (tapa > 0.5 ? 0 : 1);
    const ley = op > 0 && capaEnPantalla(e.id) ? leyendaDe(e, p) : null;
    if (ley) leyendas.push({ley, op});
  }
  if (reel) {
    // Leyenda viva (src/reel.ts): cada entrada solo está si lo que la produce se ve en el encuadre (≥ 1,2 % del cuadro, o
    // una pieza suya en pantalla), medido por IDENTIDAD: los elementos de la entrada (exportar.ts, presenciaEnMapa). Por
    // color solo cuentan los rellenos de épocas y frentes del mismo color (casi exacto), nunca la base ni otra pieza de
    // color parecido. Filas de capas: si la capa tiene rasgos en pantalla (capaEnPantalla). Sin medida del mapa
    // (miniaturas), todo cuenta como visible.
    const pres = opts.presenciaEn?.(p, t);
    const rgb = (c: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(c.trim()); const n = m ? parseInt(m[1], 16) : -1;
      return n < 0 ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const mismoColor = (a: string, b: string) => { const x = rgb(a), y = rgb(b);
      return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 24 : a.trim().toLowerCase() === b.trim().toLowerCase(); };
    const areaDe = (x: EntradaReel) => {
      if (!pres) return 1;
      let a = 0;
      for (const id of x.ids ?? []) a += pres.porId.get(id) ?? 0;
      for (const [c, v] of pres.porColor) if (mismoColor(c, x.color)) a += v;
      return a;
    };
    const cand: CandidataLeyenda[] = entradasReel.map((x) => {
      const area = x.cubre ? 1 : areaDe(x);
      return {...x, area, relevante: x.op > 0.5 && area >= 0.012};
    });
    for (const {ley, op} of leyendas.filter((l) => !l.ley.compacta)) for (const f of ley.filas) {
      if (!cand.some((x) => x.texto === f.texto)) cand.push({texto: f.texto, color: f.color, op, area: 1, relevante: op > 0.5,
        tipo: f.tipo === 'linea' || f.tipo === 'flujo' ? 'linea' : 'caja'});
    }
    const items = avanzarLeyenda(t, cand, cortesDe(p.camara));
    // En vertical el gráfico de barras ocupa el mismo hueco que la leyenda (abajo a la izquierda): mientras se ve, la
    // leyenda se aparta (caso real, 19-10: «Patriotas» y «PPE» sobre las barras de escaños de las elecciones europeas).
    const graficoEnPantalla = p.elementos.some((e) => !e.oculto && e.tipo === 'grafico' &&
      visibilidad(t, ...vidaEnPlanos(e, cortesDe(p.camara)), e.fundido) > 0);
    const caja = graficoEnPantalla ? null : pintarLeyendaReel(ctx, w, t, items);
    // Grupos con año (Ferrocarriles): su rejilla compacta también en el reel (la leyenda viva no la enseñaba en un fotograma suelto).
    const compactas = leyendas.filter((l) => l.ley.compacta);
    if (compactas.length && !graficoEnPantalla) pintarLeyendaCompacta(ctx, w, h, u, p, t, compactas, opts, Boolean(caja));
    // Los rótulos del mapa se apartan de lo que ocupa la leyenda en este fotograma (nada si no hay).
    if (caja) rotulosBajo(w, caja, 'la leyenda', t);
  } else if (leyendas.length) {
    // Grupos con año (Ferrocarriles 1800–2000): una rejilla compacta con solo los nombres; el resto, el panel de siempre.
    const compactas = leyendas.filter((l) => l.ley.compacta);
    const otras = leyendas.filter((l) => !l.ley.compacta);
    if (otras.length) pintarLeyendas(ctx, w, h, u, p, t, otras, Boolean(p.marca?.imagen), opts);
    if (compactas.length) pintarLeyendaCompacta(ctx, w, h, u, p, t, compactas, opts, otras.length > 0);
  }
  if (reel) pintarGuias(ctx, w, h, p, t, opts);

  // Reel: la fuente va en su franja D (y 1206), sobre una placa (se lee sobre mar o papel claros).
  if (reel && p.fuente) {
    // Placa en TODOS los estilos: blanca al 70 % sobre el atlas claro no se leía (QA 12-11, Energía y Elecciones 9:16).
    pintarFuenteReel(ctx, w, p.fuente, true);
    p = {...p, fuente: ''};
  }
  // Marca de agua (logo) abajo a la izquierda; con logo, la fuente pasa a la derecha.
  const logo = p.marca?.imagen ? imagenCargada(p.marca.imagen) : undefined;
  if (atlas) {
    // En vertical, la fuente sube por encima de la zona del pie de texto de Reels/TikTok (380 px de 1920).
    pintarCreditosAtlas(ctx, w, h, u, p, logo, vertical ? base : h - 40 * u, vertical ? h - MARGEN_VERTICAL.abajo * u : h - 54 * u, opts);
    return;
  }
  if (logo && p.marca) {
    const alto = h * 0.11 * (p.marca.tamano || 1);
    const ancho = (logo.width / logo.height) * alto;
    ctx.save();
    ctx.globalAlpha = p.marca.opacidad;
    ctx.drawImage(logo, 36 * u, base - alto, ancho, alto);
    ctx.restore();
  }
  if (p.fuente && logo) {
    ctx.save();
    ctx.font = `italic 600 ${Math.round(22 * u)}px ${SANS}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6 * u;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(p.fuente, w - 36 * u, baseFuente);
    ctx.restore();
  }
  if (p.estilo === 'coberturas' && opts.coberturasEn) {
    const caja = pintarLeyendaCoberturas(ctx, u, opts.coberturasEn(), vertical ? h * 0.78 - 24 * u : base - 34 * u, w, h, opts.rotulosEn);
    // Como toda leyenda, se apunta como panel: los rótulos del mapa (países, ciudades, textos) no quedan debajo
    // (caso real, 20-10: «Cali» asomando bajo la leyenda de coberturas en 9:16).
    if (caja) rotulosBajo(w, caja, 'la leyenda de coberturas', t);
  }
  // Fuente (abajo a la izquierda)
  if (p.fuente && !logo) {
    ctx.save();
    ctx.font = `600 ${Math.round(15 * u)}px ${SANS}`;
    ctx.letterSpacing = `${2 * u}px`;
    ctx.fillStyle = pal.etiquetaPais;
    ctx.globalAlpha = 0.75;
    ctx.shadowColor = pal.haloPais;
    ctx.shadowBlur = 4 * u;
    ctx.textBaseline = 'bottom';
    ctx.fillText(p.fuente.toUpperCase(), 36 * u, baseFuente);
    ctx.restore();
  }
};

/**
 * Zona segura del formato vertical (px sobre 1080 de ancho): arriba la cabecera de la aplicación, abajo el pie de texto
 * y a la derecha la columna de botones de Reels/TikTok (que cae a media altura).
 */
export const MARGEN_VERTICAL = {arriba: 220, abajo: 380, derecha: 140, izquierda: 40};
/** Aplica una zona segura de src/formatos.ts (la del proyecto) al margen vertical; el render y el editor la leen de aquí. */
export const fijarZonaSegura = (id?: string | null) => {
  const z = zonaSeguraDe(id);
  MARGEN_VERTICAL.arriba = z.arriba;
  MARGEN_VERTICAL.abajo = z.abajo;
  MARGEN_VERTICAL.derecha = z.derecha;
  MARGEN_VERTICAL.izquierda = z.izquierda;
};

// Leyenda de atlas: papel opaco, esquinas rectas, filete de 1 px y sin sombra; títulos en versalitas de la Times del
// atlas (Tinos), como una cartela impresa y no como una tarjeta de interfaz.
// Leyendas de marca: panel de tinta translúcido y texto crema (igual que la leyenda de bandos y la gráfica).
const PAPEL_LEYENDA = LG.tinta(0.82);
const TINTA_LEYENDA = LG.CREMA;

/**
 * Leyenda compacta de un grupo con año: título («Ferrocarriles en 1950»), nombres cortos en 2–3 columnas y una nota del
 * trazo discontinuo. Las fuentes y licencias van solo a la línea de créditos. Objetivo: ≤ 20 % del cuadro en 16:9 y 9:16.
 */
const pintarLeyendaCompacta = (ctx: CanvasRenderingContext2D, w: number, h: number, u0: number, p: Proyecto, t: number,
  leyendas: {ley: Leyenda; op: number}[], opts: ApoyoOverlay, otraLeyenda: boolean, ajuste = 1): void => {
  const vertical = h > w;
  const u = u0 * (esFormatoMovil(w, h) ? LETRA_MOVIL.leyenda / 15 : 1) * ajuste;
  const INTER = '"Inter", "Helvetica Neue", Arial, sans-serif';
  const filas = leyendas.flatMap(({ley, op}) => ley.filas.map((f) => ({f, op})));
  // Varias colecciones con año a la vez: un título por colección («Railways in 1900 · Network in 1990»).
  const titulo = [...new Set(leyendas.map((l) => l.ley.titulo).filter(Boolean))].join(' · ');
  const nota = filas.some(({f}) => f.guion) ? leyendas[0].ley.compacta?.nota ?? '' : '';
  const n = filas.length;
  const cols = n <= 3 ? 1 : 2; // como mucho 2 columnas: compacta y sin cruzar medio mapa
  const porCol = Math.ceil(n / cols);
  const pad = 12 * u, celda = 22 * u, muestra = 26 * u, hueco = 18 * u;
  const fFila = `600 ${Math.round(13 * u)}px ${INTER}`, fTit = `700 ${Math.round(13 * u)}px ${INTER}`, fNota = `500 ${Math.round(11 * u)}px ${INTER}`;
  ctx.save();
  ctx.font = fFila;
  ctx.letterSpacing = `${1 * u}px`;
  // Ancho de cada columna por su texto más largo (con uno común, la tercera quedaba lejos de la segunda).
  const anchos = Array.from({length: cols}, (_, k) => Math.max(0, ...filas.slice(k * porCol, (k + 1) * porCol)
    .map(({f}) => muestra + 8 * u + ctx.measureText(f.texto.toUpperCase()).width)));
  const xCol = anchos.map((_, k) => anchos.slice(0, k).reduce((a, b) => a + b + hueco, 0));
  ctx.font = fTit;
  ctx.letterSpacing = `${1.6 * u}px`;
  const aTit = ctx.measureText(titulo.toUpperCase()).width;
  ctx.font = fNota;
  ctx.letterSpacing = '0px';
  const aNota = nota ? ctx.measureText(nota).width : 0;
  const ancho = pad * 2 + Math.max(anchos.reduce((a, b) => a + b, 0) + (cols - 1) * hueco, aTit, aNota);
  const alto = pad * 2 + (titulo ? 20 * u : 0) + porCol * celda + (nota ? 18 * u : 0);
  const mv = MARGEN_VERTICAL;
  const disponible = vertical ? w - (mv.izquierda + mv.derecha) * u0 : w * 0.6;
  if ((ancho > disponible || ancho * alto > 0.2 * w * h) && ajuste > 0.5) {
    ctx.restore();
    return pintarLeyendaCompacta(ctx, w, h, u0, p, t, leyendas, opts, otraLeyenda, ajuste * 0.9);
  }
  const m = 44 * u0;
  const candidatas: [string, number, number][] = vertical
    ? [['abajo-izq', mv.izquierda * u0, h - mv.abajo * u0 - 60 * u0 - alto], ['arriba-izq', mv.izquierda * u0, mv.arriba * u0]]
    : [['abajo-izq', m, h - 70 * u0 - alto], ['abajo-der', w - m - ancho, h - 96 * u0 - alto], ['arriba-der', w - m - ancho, m], ['arriba-izq', m, m]];
  // Si el panel de siempre ya ocupa una esquina (otras capas), esta va a la opuesta.
  const lista = otraLeyenda ? candidatas.filter(([c]) => c !== (opts.memoria?.get('leyenda') ?? 'abajo-izq')) : candidatas;
  let elegida = opts.memoria?.get('leyenda-compacta');
  if (!elegida || !lista.some(([c]) => c === elegida)) {
    elegida = lista[0][0];
    if (opts.datosEn) {
      let menos = Infinity;
      for (const [c, x, y] of lista) {
        const d = opts.datosEn(Math.max(0, x / w), Math.max(0, y / h), Math.min(1, (x + ancho) / w), Math.min(1, (y + alto) / h));
        if (d < menos - 0.5) [menos, elegida] = [d, c];
      }
    }
    opts.memoria?.set('leyenda-compacta', elegida);
  }
  const [, x, y] = lista.find(([c]) => c === elegida) ?? lista[0];
  rotulosBajo(w, [x, y, x + ancho, y + alto], 'la leyenda', t);
  ctx.globalAlpha = Math.max(...leyendas.map((l) => l.op));
  ctx.fillStyle = PAPEL_LEYENDA;
  ctx.beginPath();
  ctx.roundRect(x, y, ancho, alto, 6 * u);
  ctx.fill();
  ctx.textBaseline = 'middle';
  let yy = y + pad;
  if (titulo) {
    ctx.font = fTit;
    ctx.letterSpacing = `${1.6 * u}px`;
    ctx.fillStyle = 'rgba(243,236,224,0.7)';
    ctx.fillText(titulo.toUpperCase(), x + pad, yy + 8 * u);
    yy += 20 * u;
  }
  ctx.font = fFila;
  ctx.letterSpacing = `${1 * u}px`;
  filas.forEach(({f, op}, i) => {
    const cx = x + pad + xCol[Math.floor(i / porCol)];
    const cy = yy + (i % porCol) * celda + celda / 2;
    ctx.globalAlpha = op;
    ctx.lineCap = 'round';
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 4 * u;
    ctx.beginPath();
    ctx.moveTo(cx + 2 * u, cy);
    ctx.lineTo(cx + muestra - 2 * u, cy);
    ctx.stroke();
    if (f.guion) {
      ctx.strokeStyle = '#F3EADC';
      ctx.lineWidth = 1.6 * u;
      ctx.setLineDash([4 * u, 3 * u]);
      ctx.beginPath();
      ctx.moveTo(cx + 2 * u, cy);
      ctx.lineTo(cx + muestra - 2 * u, cy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = TINTA_LEYENDA;
    ctx.fillText(f.texto.toUpperCase(), cx + muestra + 8 * u, cy);
  });
  if (nota) {
    ctx.globalAlpha = Math.max(...leyendas.map((l) => l.op)) * 0.75;
    ctx.font = fNota;
    ctx.letterSpacing = '0px';
    ctx.fillStyle = TINTA_LEYENDA;
    ctx.fillText(nota, x + pad, yy + porCol * celda + 9 * u);
  }
  ctx.restore();
};

const pintarLeyendas = (ctx: CanvasRenderingContext2D, w: number, h: number, u0: number, p: Proyecto, t: number,
  leyendas: {ley: Leyenda; op: number}[], hayLogo: boolean, opts: ApoyoOverlay, ajuste = 1): void => {
  // En móvil (9:16, 4:5, 1:1) la letra de 15 px sube a LETRA_MOVIL.leyenda (28 px sobre 1080 de ancho) y todo el panel
  // con ella; si así no cabe entre los márgenes, se vuelve a medir más pequeño (ajuste), nunca saliéndose del cuadro.
  const u = u0 * (esFormatoMovil(w, h) ? LETRA_MOVIL.leyenda / 15 : 1) * ajuste;
  const pad = 16 * u;
  const fila = 30 * u;
  const tit = 24 * u;
  const muestra = 34 * u;
  const anchoBarra = 190 * u;
  // Misma letra que la leyenda de bandos (epocas.ts): Inter en mayúsculas espaciadas. Con la Times en una y la Inter en
  // la otra, dos leyendas del mismo vídeo parecían de dos programas distintos.
  const INTER = '"Inter", "Helvetica Neue", Arial, sans-serif';
  const fTitulo = `700 ${Math.round(15 * u)}px ${INTER}`;
  const fFila = `600 ${Math.round(15 * u)}px ${INTER}`;
  const ESP_TIT = `${2 * u}px`;
  const ESP_FILA = `${1.4 * u}px`;
  // Burbujas al tamaño del mapa: su radio está en px CSS de un cuadro de 540 de alto.
  const escBurbuja = h / 540;
  const altoFila = (f: FilaLeyenda) => (f.tipo === 'circulo' ? Math.max(fila, 2 * (f.radio ?? 6) * escBurbuja + 8 * u) : fila);
  const anchoMuestra = (ley: Leyenda) => Math.max(muestra, ...ley.filas.map((f) => (f.tipo === 'circulo' ? 2 * (f.radio ?? 6) * escBurbuja : 0)));
  ctx.save();
  // Medidas: ancho del texto más largo y alto de cada sección.
  let ancho = 0;
  let alto = pad;
  const secciones = leyendas.map(({ley}, i) => {
    ctx.font = fTitulo;
    ctx.letterSpacing = ESP_TIT;
    const aTit = ley.titulo ? ctx.measureText(ley.titulo.toUpperCase()).width : 0;
    ctx.font = fFila;
    ctx.letterSpacing = ESP_FILA;
    const am = anchoMuestra(ley);
    const aFil = Math.max(0, ...ley.filas.map((f) => am + 12 * u + ctx.measureText(f.texto.toUpperCase()).width));
    ancho = Math.max(ancho, aTit, aFil, ley.degradado ? anchoBarra : 0);
    const altoFilas = ley.filas.reduce((a, f) => a + altoFila(f), 0);
    const altoSec = (ley.titulo ? tit + 8 * u : 0) + altoFilas + (ley.degradado ? 46 * u : 0) - (ley.filas.length ? 8 * u : 0);
    const y = alto + (i ? 14 * u : 0);
    alto = y + altoSec;
    return {y, altoSec};
  });
  alto += pad;
  ancho += pad * 2;
  const disponible = w - 44 * u0 - (h > w ? MARGEN_VERTICAL.derecha : 44) * u0;
  if (ancho > disponible && ajuste > 0.55) {
    ctx.restore();
    return pintarLeyendas(ctx, w, h, u0, p, t, leyendas, hayLogo, opts, ajuste * Math.max(0.55, disponible / ancho) * 0.99);
  }
  // Esquina: la de menos datos debajo (medido una vez y recordado). Sin medida, abajo a la izquierda (sobre el logo).
  const vertical = h > w;
  const m = 44 * u0;
  const abajoIzq = h - (hayLogo ? (p.estilo === 'atlas' ? 250 : 200) : 70) * u0 - alto;
  const mv = MARGEN_VERTICAL;
  const candidatas: [string, number, number][] = vertical
    ? [['arriba-izq', m, mv.arriba * u0], ['arriba-der', w - mv.derecha * u0 - ancho, mv.arriba * u0],
      ['abajo-izq', m, h - mv.abajo * u0 - 60 * u0 - alto]]
    : [['abajo-izq', m, abajoIzq], ['arriba-izq', m, m], ['arriba-der', w - m - ancho, m], ['abajo-der', w - m - ancho, h - 96 * u0 - alto]];
  // Fuera las esquinas con un mapa de situación.
  const ocupadas = new Set(p.elementos.filter((e) => !e.oculto && e.tipo === 'situacion' && visibilidad(t, e.desde, e.hasta, e.fundido) > 0)
    .map((e) => String((e as {posicion?: string}).posicion ?? '').replace('derecha', 'der').replace('izquierda', 'izq')));
  // Y las del rótulo de fecha y la leyenda de bandos (src/epocas.ts), en toda la pieza: la esquina no salta de un plano a otro.
  for (const e of p.elementos) {
    if (e.oculto) continue;
    if (e.tipo === 'fecha') ocupadas.add(String(e.posicion ?? 'arriba-izquierda').replace('derecha', 'der').replace('izquierda', 'izq'));
    if (e.tipo === 'frente' && e.rotuloFecha) ocupadas.add('arriba-izq');
    if (e.tipo === 'leyenda') ocupadas.add('abajo-izq');
  }
  const libres = candidatas.filter(([n]) => !ocupadas.has(n));
  const lista = libres.length ? libres : candidatas;
  let elegida = opts.memoria?.get('leyenda');
  if (!elegida || !lista.some(([n]) => n === elegida)) {
    elegida = lista[0][0];
    if (opts.datosEn) {
      let menos = Infinity;
      for (const [n, x, y] of lista) {
        // Un poco más que la caja: lo que asoma por el borde también molesta. Empate: la primera (abajo a la izquierda).
        const d = opts.datosEn(Math.max(0, (x - 12 * u) / w), Math.max(0, (y - 12 * u) / h),
          Math.min(1, (x + ancho + 12 * u) / w), Math.min(1, (y + alto + 12 * u) / h));
        if (d < menos - 0.5) [menos, elegida] = [d, n];
      }
    }
    opts.memoria?.set('leyenda', elegida);
  }
  const [, x, y0] = lista.find(([n]) => n === elegida) ?? lista[0];
  // En una esquina de arriba, se aparta mientras está el título de arriba: en un reel lo tapaba («LA PUERTA DE LAS
  // LÁGRIMAS» bajo «RUTAS MARÍTIMAS», 16-10).
  const tituloArriba = elegida.startsWith('arriba') ? Math.max(0, ...p.elementos.filter((e) => e.tipo === 'titulo' && !e.oculto &&
    (e.posicion ?? 'arriba') === 'arriba').map((e) => visibilidad(t, e.desde, e.hasta, e.fundido))) : 0;
  if (tituloArriba >= 1) return;
  if (tituloArriba > 0) leyendas = leyendas.map((l) => ({...l, op: l.op * (1 - tituloArriba)}));
  rotulosBajo(w, [x, y0, x + ancho, y0 + alto], 'la leyenda', t);
  ctx.globalAlpha = Math.max(...leyendas.map((l) => l.op));
  ctx.fillStyle = PAPEL_LEYENDA;
  ctx.beginPath();
  ctx.roundRect(x, y0, ancho, alto, 6 * u);
  ctx.fill();
  leyendas.forEach(({ley, op}, i) => {
    ctx.globalAlpha = op;
    let yy = y0 + secciones[i].y;
    if (i) {
      // Filete fino entre secciones.
      ctx.fillStyle = 'rgba(243,236,224,0.18)';
      ctx.fillRect(x + pad, yy - 8 * u, ancho - pad * 2, Math.max(1, u));
    }
    if (ley.titulo) {
      ctx.fillStyle = TINTA_LEYENDA;
      ctx.textBaseline = 'top';
      ctx.font = fTitulo;
      ctx.letterSpacing = ESP_TIT;
      ctx.fillStyle = 'rgba(243,236,224,0.62)';
      ctx.fillText(ley.titulo.toUpperCase(), x + pad, yy);
      yy += tit + 8 * u;
    }
    ctx.font = fFila;
    ctx.letterSpacing = ESP_FILA;
    ctx.textBaseline = 'middle';
    const am = anchoMuestra(ley);
    for (const f of ley.filas) {
      const altoF = altoFila(f);
      const alto2 = altoF - 8 * u;
      if (f.tipo && f.tipo !== 'caja') {
        pintarMuestra(ctx, f, x + pad, yy, am, alto2, u, escBurbuja);
        ctx.fillStyle = 'rgba(243,236,224,0.9)';
        ctx.fillText(f.texto.toUpperCase(), x + pad + am + 12 * u, yy + alto2 / 2 + u);
        yy += altoF;
        continue;
      }
      ctx.fillStyle = f.color;
      ctx.fillRect(x + pad, yy, muestra, alto2);
      if (f.trama) {
        // Rayado a 45° como el del mapa.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + pad, yy, muestra, alto2);
        ctx.clip();
        ctx.strokeStyle = f.trama;
        ctx.lineWidth = 1.4 * u;
        for (let d = -alto2; d < muestra; d += 6 * u) {
          ctx.beginPath();
          ctx.moveTo(x + pad + d, yy + alto2);
          ctx.lineTo(x + pad + d + alto2, yy);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(243,236,224,0.3)';
      ctx.lineWidth = Math.max(1, u);
      ctx.strokeRect(x + pad, yy, muestra, alto2);
      ctx.fillStyle = 'rgba(243,236,224,0.9)';
      ctx.fillText(f.texto.toUpperCase(), x + pad + am + 12 * u, yy + alto2 / 2 + u);
      yy += altoF;
    }
    if (ley.degradado) {
      const g = ctx.createLinearGradient(x + pad, 0, x + pad + anchoBarra, 0);
      ley.degradado.colores.forEach((c, k, a) => g.addColorStop(a.length > 1 ? k / (a.length - 1) : 0, c));
      ctx.fillStyle = g;
      ctx.fillRect(x + pad, yy, anchoBarra, 14 * u);
      ctx.strokeStyle = 'rgba(243,236,224,0.3)';
      ctx.strokeRect(x + pad, yy, anchoBarra, 14 * u);
      ctx.fillStyle = 'rgba(243,236,224,0.9)';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(ley.degradado.bajo, x + pad, yy + 20 * u);
      ctx.textAlign = 'right';
      ctx.fillText(ley.degradado.alto, x + pad + anchoBarra, yy + 20 * u);
      ctx.textAlign = 'left';
    }
  });
  ctx.restore();
};

/** Muestra de una fila que no es una caja de color: trazo, ruta con flecha, burbuja o símbolo. */
const pintarMuestra = (ctx: CanvasRenderingContext2D, f: FilaLeyenda, x: number, y: number, am: number, alto: number, u: number,
  escBurbuja: number) => {
  ctx.save();
  const cy = y + alto / 2;
  if (f.tipo === 'linea') {
    ctx.lineCap = 'round';
    ctx.strokeStyle = f.color;
    ctx.lineWidth = (f.ancho ?? 2.4) * u;
    ctx.beginPath();
    ctx.moveTo(x + 2 * u, cy);
    ctx.lineTo(x + am - 2 * u, cy);
    ctx.stroke();
    if (f.guion) {
      // Traviesas de papel, como el signo de vía del mapa.
      ctx.lineCap = 'butt';
      ctx.strokeStyle = '#F3EADC';
      ctx.lineWidth = (f.ancho ?? 2.4) * 0.45 * u;
      ctx.setLineDash([4 * u, 4 * u]);
      ctx.beginPath();
      ctx.moveTo(x + 4 * u, cy);
      ctx.lineTo(x + am - 4 * u, cy);
      ctx.stroke();
    }
  } else if (f.tipo === 'flujo') {
    // Un trozo de mar (la ruta crema solo se lee sobre él) y la ruta con su punta de flecha.
    ctx.fillStyle = '#9DC3C7';
    ctx.fillRect(x, y, am, alto);
    ctx.strokeStyle = 'rgba(243,236,224,0.35)';
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(x, y, am, alto);
    const lw = (f.ancho ?? 3) * u;
    ctx.strokeStyle = f.color;
    ctx.fillStyle = f.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = lw;
    const xf = x + am - 6 * u;
    ctx.beginPath();
    ctx.moveTo(x + 5 * u, cy);
    ctx.lineTo(xf - 4 * u, cy);
    ctx.stroke();
    const k = Math.max(4 * u, lw * 1.3);
    ctx.beginPath();
    ctx.moveTo(xf + 1 * u, cy);
    ctx.lineTo(xf - k, cy - k * 0.8);
    ctx.lineTo(xf - k, cy + k * 0.8);
    ctx.closePath();
    ctx.fill();
  } else if (f.tipo === 'circulo') {
    const r = (f.radio ?? 6) * escBurbuja;
    ctx.beginPath();
    ctx.arc(x + am / 2, cy, r, 0, Math.PI * 2);
    ctx.globalAlpha *= 0.92;
    ctx.fillStyle = f.color;
    ctx.fill();
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeStyle = f.borde ?? 'rgba(243,236,224,0.5)';
    ctx.stroke();
  } else if (f.tipo === 'icono') {
    const r = Math.min(alto, am) / 2;
    const cx = x + am / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = f.color;
    ctx.fill();
    ctx.lineWidth = 1.5 * u;
    ctx.strokeStyle = '#FFF8EE';
    ctx.stroke();
    const s = f.icono ? silueta(f.icono) : null;
    if (s) {
      ctx.translate(cx, cy);
      const k = (r * 2 * 0.76) / 100;
      ctx.scale(k, k);
      ctx.translate(-50, -50);
      ctx.fillStyle = '#FFF8EE';
      ctx.fill(s);
    }
  }
  ctx.restore();
};

/**
 * Créditos del atlas, medidos en f_0156: logo propio abajo a la izquierda (caja 22–97 × 438–520 a 960: alto 0,154
 * del lado corto) y la línea de fuente SIEMPRE abajo a la derecha, cursiva blanca con una sombra mínima (caja 724–944 ×
 * 501–516: «P» de 11 px de alto a 540, margen derecho 16 px). Abajo a la izquierda nunca va texto.
 */
/** Caja [x, y, ancho, alto] de la placa de créditos del último fotograma hiperreal (scripts/prueba-hiperreal.mjs). */
export let placaCreditos: [number, number, number, number] | null = null;
const pintarCreditosAtlas = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, p: Proyecto,
  logo: HTMLImageElement | undefined, baseLogo: number, baseFuente: number, opts: ApoyoOverlay = {}) => {
  if (logo && p.marca) {
    const alto = Math.min(w, h) * 0.154 * (p.marca.tamano || 1);
    const ancho = (logo.width / logo.height) * alto;
    ctx.save();
    ctx.globalAlpha = p.marca.opacidad;
    ctx.drawImage(logo, 44 * u, baseLogo - alto, ancho, alto);
    ctx.restore();
  }
  placaCreditos = null;
  // En vertical, fuera de la columna de botones de la derecha.
  const derecha = (h > w ? MARGEN_VERTICAL.derecha : 32) * u;
  if (p.fuente) {
    ctx.save();
    // Tinos cursiva, la Times del atlas (antes Inter: otra familia junto a la de los rótulos y la leyenda).
    // Una fuente larga (créditos de capas, épocas y frentes) se encoge hasta el 78 % y, si aún no cabe, se parte en dos
    // líneas por los « · » (la de arriba sube): antes se salía del cuadro por la izquierda, sobre todo en 9:16.
    // En horizontal la leyenda de bandos va abajo a la izquierda, a la altura de la fuente: se le deja su hueco.
    const conLeyenda = w > h && p.elementos.some((e) => e.tipo === 'leyenda' && !e.oculto);
    const disponible = w - derecha - (conLeyenda ? 470 : 44) * u;
    // Marca de agua: versalitas pequeñas y espaciadas, semitransparentes (antes cursiva Tinos de 32 px: pesaba demasiado).
    // En móvil (9:16, 4:5, 1:1), LETRA_MOVIL.fuente (24 px sobre 1080 de ancho): a 15 px no se leía en un teléfono.
    // Ahí se parte en dos líneas antes de encoger.
    const movil = esFormatoMovil(w, h);
    let tam = (movil ? LETRA_MOVIL.fuente : 15) * u;
    const letra = () => {
      ctx.font = `500 ${Math.round(tam)}px ${SANS}`;
      ctx.letterSpacing = `${tam * 0.1}px`;
    };
    letra();
    const fuente = p.fuente.toUpperCase();
    let lineas = [fuente];
    const ancho0 = ctx.measureText(fuente).width;
    if (movil && ancho0 > disponible) {
      lineas = partirFuente(ctx, fuente);
      const mayor = Math.max(...lineas.map((l) => ctx.measureText(l).width));
      if (mayor > disponible) {
        tam *= disponible / mayor;
        letra();
      }
    } else if (ancho0 > disponible) {
      tam *= Math.max(0.78, disponible / ancho0);
      letra();
      if (ctx.measureText(fuente).width > disponible) lineas = partirFuente(ctx, fuente);
      const mayor = Math.max(...lineas.map((l) => ctx.measureText(l).width));
      if (mayor > disponible) {
        tam *= disponible / mayor;
        letra();
      }
    }
    const interlinea = tam * 1.18;
    // Sobre un fondo claro (tierra crema de Sudamérica o del Nilo, luminancia media > 0,7) la cursiva blanca no se lee:
    // pasa a tinta oscura. Se mide una vez por render (memoria), para que no cambie de un fotograma a otro.
    let oscuro = opts.memoria?.get('credito');
    if (oscuro == null && opts.pedirLectura) oscuro = opts.pedirLectura();
    if (oscuro == null) {
      const ancho = Math.min(w, Math.max(...lineas.map((l) => ctx.measureText(l).width)));
      const alto = (lineas.length - 1) * interlinea + 34 * u;
      oscuro = luminanciaMedia(ctx, w - derecha - ancho, baseFuente - alto + 4 * u, ancho, alto) > 0.7 ? '1' : '0';
      opts.memoria?.set('credito', oscuro);
    }
    const placa = esHiperreal(p.estilo, p.opciones);
    if (placa) {
      // Hiperreal: los créditos van en una placa oscura semitransparente, por encima de todo (sobre islas o relieve
      // nítido la línea suelta no se leía: «RUTAS… ENDEN» sobre Penghu).
      const anchoP = Math.min(w, Math.max(...lineas.map((l) => ctx.measureText(l).width)));
      const altoP = (lineas.length - 1) * interlinea + tam;
      const caja: [number, number, number, number] = [w - derecha - anchoP - 12 * u, baseFuente - altoP - 8 * u, anchoP + 24 * u, altoP + 16 * u];
      ctx.fillStyle = LG.tinta(0.66);
      ctx.beginPath();
      ctx.roundRect(...caja, 5 * u);
      ctx.fill();
      placaCreditos = caja;
      oscuro = '0';
    }
    const tinta = oscuro === '1';
    ctx.fillStyle = tinta ? '#2B231C' : '#FFFFFF';
    ctx.globalAlpha = tinta ? 0.62 : placa ? 0.92 : 0.72;
    // Sombra de 1 px muy suave: sobre tierra clara la cursiva blanca se perdía (no se nota sobre el mar).
    ctx.shadowColor = tinta ? 'rgba(255,248,236,0.5)' : 'rgba(30,20,10,0.45)';
    ctx.shadowBlur = 3 * u;
    ctx.shadowOffsetY = 1 * u;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    lineas.forEach((l, i) => ctx.fillText(l, w - derecha, baseFuente - (lineas.length - 1 - i) * interlinea));
    // Un rótulo de la pieza debajo de la línea de créditos no se lee (VIETNAM · 1955–1975 en un reel).
    const anchoC = Math.min(w, Math.max(...lineas.map((l) => ctx.measureText(l).width)));
    rotulosBajo(w, [w - derecha - anchoC, baseFuente - (lineas.length - 1) * interlinea - 14 * u, w - derecha, baseFuente + 4 * u],
      'los créditos', tActual);
    ctx.restore();
  }
};

/** Parte la línea de fuente en dos por el « · » que deja las dos mitades más parejas. */
const partirFuente = (ctx: CanvasRenderingContext2D, fuente: string) => {
  const trozos = fuente.split(' · ');
  if (trozos.length < 2) return [fuente];
  let mejor = [fuente];
  let peor = Infinity;
  for (let k = 1; k < trozos.length; k++) {
    const par = [trozos.slice(0, k).join(' · '), trozos.slice(k).join(' · ')];
    const m = Math.max(...par.map((l) => ctx.measureText(l).width));
    if (m < peor) {
      peor = m;
      mejor = par;
    }
  }
  return mejor;
};

/** Luminancia media (0–1) de una caja del lienzo, muestreada en una rejilla gruesa. */
const luminanciaMedia = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  const [x0, y0] = [Math.max(0, Math.round(x)), Math.max(0, Math.round(y))];
  const [ww, hh] = [Math.min(ctx.canvas.width - x0, Math.round(w)), Math.min(ctx.canvas.height - y0, Math.round(h))];
  if (ww <= 0 || hh <= 0) return 0;
  let d: Uint8ClampedArray;
  try {
    d = ctx.getImageData(x0, y0, ww, hh).data;
  } catch {
    return 0;
  }
  let suma = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4 * 7) {
    suma += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    n++;
  }
  return n ? suma / n : 0;
};

/**
 * Título de paso/fase (directives/estilo-cine-realista.md, regla 10; referente us-space-force, «STEP 1 / SURVEILLANCE»):
 * «PASO n» en condensada negrita (~7 % del alto en 16:9) y el subtítulo en condensada fina (~3,5 %) debajo, centrados
 * arriba, blancos con sombra suave y sin placa. Entra subiendo con una línea fina que se abre desde el centro; sale
 * fundiéndose. Numeración automática (cine-graficos.ts, numeroPaso). En 9:16, dentro de la cabecera de la rejilla.
 */
const pintarTituloPaso = (ctx: CanvasRenderingContext2D, w: number, h: number, e: ElemTitulo, op: number, s: number,
  elementos: Proyecto['elementos'], acento: string) => {
  const reel = esReel(w, h);
  const k = w / 1080;
  const vertical = h > w;
  // 16:9: 7 % y 3,5 % del alto; 9:16: 96 y 44 px de 1080 (el 7 % de 1920 se salía de la caja segura).
  const tamC = reel ? 96 * k : vertical ? 0.05 * h : TITULO_PASO.cabeza * h;
  const tamS = reel ? 48 * k : vertical ? 0.028 * h : TITULO_PASO.sub * h;
  const cabeza = cabezaPaso(e, elementos, idiomaVideo);
  const sub = String(e.texto ?? '').toUpperCase();
  const anchoMax = reel ? (REJILLA.caja.x1 - REJILLA.caja.x0) * k : w * 0.7;
  const y0Pedido = reel ? REJILLA.cabecera.y0 * k : vertical ? MARGEN_VERTICAL.arriba * Math.min(w, h) / 1080 + 0.02 * h : 0.075 * h;
  const ent = suaveSalida(s / TITULO_PASO.entra);
  const lin = suaveSalida((s - 0.1) / TITULO_PASO.linea);
  const subE = suaveSalida((s - 0.18) / TITULO_PASO.entra);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.round(tamC)}px ${TITULAR}`;
  ctx.letterSpacing = `${0.02 * tamC}px`;
  let fC = tamC;
  while (ctx.measureText(cabeza).width > anchoMax && fC > tamC * 0.6) { fC -= 2 * k; ctx.font = `700 ${Math.round(fC)}px ${TITULAR}`; }
  const anchoC = ctx.measureText(cabeza).width;
  ctx.font = `400 ${Math.round(tamS)}px ${TITULAR}`;
  ctx.letterSpacing = `${0.12 * tamS}px`;
  let fS = tamS;
  while (sub && ctx.measureText(sub).width > anchoMax && fS > tamS * 0.6) { fS -= 1 * k; ctx.font = `400 ${Math.round(fS)}px ${TITULAR}`; }
  const anchoS = sub ? ctx.measureText(sub).width : 0;
  const altoC = fC * 1.02;
  const alto = altoC + fS * 0.25 + (sub ? fS * 1.15 : 0);
  const ancho = Math.max(anchoC, anchoS);
  const sitio = colocarEnZonaSegura('titulo-paso', [w / 2 - ancho / 2, y0Pedido, w / 2 + ancho / 2, y0Pedido + alto], w, h, {clave: e.id, t: tActual});
  if (!sitio) { ctx.restore(); return; }
  const y0 = sitio[1];
  const ySub = y0 + altoC + fS * 0.25;
  const caja: [number, number, number, number] = [w / 2 - ancho / 2, y0, w / 2 + ancho / 2, y0 + alto];
  if (op > 0.5) rotulosBajo(w, caja, 'el título de paso', tActual);
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14 * k;
  ctx.shadowOffsetY = 3 * k;
  ctx.fillStyle = '#FFFFFF';
  // Cabeza: sube 0,4 alto de letra con recorte (aparece «desde la línea»).
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0 - 4 * k, w, altoC + 8 * k);
  ctx.clip();
  ctx.globalAlpha = op * ent;
  ctx.font = `700 ${Math.round(fC)}px ${TITULAR}`;
  ctx.letterSpacing = `${0.02 * fC}px`;
  ctx.fillText(cabeza, w / 2, y0 + (1 - ent) * altoC * 0.6);
  ctx.restore();
  // Línea fina de acento entre cabeza y subtítulo, abriéndose desde el centro.
  ctx.globalAlpha = op * 0.9;
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = acento;
  const lw = ancho * 0.9 * lin;
  ctx.fillRect(w / 2 - lw / 2, y0 + altoC + fS * 0.06, lw, Math.max(1, 2 * k));
  if (sub) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10 * k;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.globalAlpha = op * subE;
    ctx.font = `400 ${Math.round(fS)}px ${TITULAR}`;
    ctx.letterSpacing = `${0.12 * fS}px`;
    ctx.fillText(sub, w / 2, ySub + (1 - subE) * fS * 0.4);
  }
  ctx.restore();
  if (op > 0.3) anotarTexto({tipo: 'titulo', texto: `${cabeza} · ${sub}`, caja, px: fC / k}, w);
};

/** Último cuadrante de cada rótulo con guía (no salta de lado al moverse la cámara). */
const ladoGuia = new Map<string, [number, number]>();
/** Rótulos con guía del último fotograma (pruebas: scripts/prueba-cine-graficos.mjs). */
export const guiasFotograma: (Guia & {id: string; texto: string; objeto: Caja; vehiculos: Caja[]; evitar?: Caja[]})[] = [];

/**
 * Rótulos de cine con línea guía en codo (regla 9; referente: «BOUNTY HUNTER»): punto amarillo sobre el objeto, diagonal
 * a 45° hasta el codo y horizontal bajo el texto en condensada cursiva blanca. Sigue al punto (proyectado en cada
 * fotograma) y elige el cuadrante libre que no tapa la caja del objeto ni otro texto (cine-graficos.ts, colocarGuia).
 * La línea se traza en 0,4 s y el texto aparece al acabar; sale con el fundido.
 */
const pintarGuias = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number, opts: ApoyoOverlay) => {
  guiasFotograma.length = 0;
  if (!opts.proyectar) return;
  const reel = esReel(w, h);
  const k = w / 1080;
  const u = Math.min(w, h) / 1080;
  // Zona segura: 9:16 la franja del mapa y la de la leyenda hasta el final de la caja segura (y 470–1248; la leyenda de
  // este fotograma y la banda de botones son obstáculos), para que los rótulos de la plataforma y la torre de Necoclí
  // quepan bajo el cohete y la telemetría; otros verticales, sin las bandas de la app; 16:9, el 90 % del
  // título (5 % a los lados, 10 % arriba) y sin la banda de fuente y subtítulos de abajo.
  const zona: Caja = reel ? [REJILLA.caja.x0 * k, REJILLA.mapa.y0 * k, REJILLA.caja.x1 * k, REJILLA.caja.y1 * k]
    : h > w ? [MARGEN_VERTICAL.izquierda * u, MARGEN_VERTICAL.arriba * u, w - MARGEN_VERTICAL.derecha * u, h - MARGEN_VERTICAL.abajo * u]
    : [w * 0.05, h * 0.1, w * 0.95, h * 0.86];
  const obst: Caja[] = [...panelesOverlay.values()].filter((x) => Math.abs(x.t - t) < 0.5 && x.frac)
    .map((x) => [x.frac![0] * w, x.frac![1] * h, x.frac![2] * w, x.frac![3] * h] as Caja);
  if (reel) obst.push([REJILLA.botones.x0 * k, REJILLA.botones.y0 * k, w, REJILLA.botones.y1 * k]);
  // Placas de telemetría de una misión de Starship en vuelo (src/mision-starship.ts): el rótulo no las pisa.
  const vehiculosCajas = new Set<Caja>();
  const placas = (globalThis as {eePlacasMision?: Map<object, Caja>}).eePlacasMision;
  if (placas && p.elementos.some((e) => e.tipo === 'ataque' && !e.oculto && t >= e.desde && (e.hasta == null || t <= e.hasta))) {
    for (const c of placas.values()) obst.push([c[0] * w, c[1] * h, c[2] * w, c[3] * h]);
    // Y la caja viva de cada vehículo en vuelo: si el cohete sube sobre el rótulo, este se recoloca o no se pinta.
    const veh = (globalThis as {eeVehiculosMision?: Map<object, Caja>}).eeVehiculosMision;
    for (const c of veh?.values() ?? []) {
      const b: Caja = [c[0] * w, c[1] * h, c[2] * w, c[3] * h];
      vehiculosCajas.add(b);
      obst.push(b);
    }
  }
  for (const c of textosFotograma) obst.push(c.caja.map((v) => v * k) as Caja);
  const obstVehiculos = obst.filter((c) => vehiculosCajas.has(c));
  const porId = new Map(p.elementos.map((x) => [x.id, x]));
  for (const e of p.elementos) {
    if (e.oculto || e.tipo !== 'texto' || e.guia !== 'codo' || !String(e.texto ?? '').trim()) continue;
    const [ini, fin] = vidaEnPlanos(e, cortesDe(p.camara));
    const op = visibilidad(t, ini, fin, e.fundido);
    if (op <= 0) continue;
    const anc = e.ancla ? porId.get(e.ancla) as {en?: LonLat; tipo?: string; estilo?: string} | undefined : undefined;
    const en = anc?.en ?? e.en;
    const f = opts.proyectar(en);
    if (!f || !Number.isFinite(f[0]) || !Number.isFinite(f[1]) || f[0] < 0 || f[0] > w || f[1] < 0 || f[1] > h) continue;
    // Caja del objeto: una pieza 3D se levanta sobre su punto; un lugar es un punto con su marca.
    const pieza = anc && (anc.estilo === 'modelo' || anc.estilo === 'ficha' || anc.tipo === 'columna' || anc.tipo === 'ataque');
    const r = (e.radioObjeto ?? (pieza ? 70 : 28)) * u;
    // Un cohete en la plataforma es una columna alta (≈ 3 radios sobre su base): el rótulo no la cruza.
    const alto = anc?.tipo === 'ataque' ? 3 : 1.8;
    let objeto: Caja = pieza ? [f[0] - r, f[1] - alto * r, f[0] + r, f[1] + 0.35 * r] : [f[0] - r, f[1] - r, f[0] + r, f[1] + r];
    // Un vehículo en vuelo que toca el punto (la pila sobre la plataforma, el propulsor en la torre) es parte del objeto:
    // la caja crece hasta cubrirlo y el rótulo se coloca fuera de ella (o no se pinta si no cabe).
    for (const v of obstVehiculos) {
      if (v[0] < objeto[2] && v[2] > objeto[0] && v[1] < objeto[3] && v[3] > objeto[1]) {
        objeto = [Math.min(objeto[0], v[0]), Math.min(objeto[1], v[1]), Math.max(objeto[2], v[2]), Math.max(objeto[3], v[3])];
      }
    }
    const texto = e.mayusculas === false ? e.texto : e.texto.toUpperCase();
    const tam = reel ? LETRA_REEL.rotulo * k : Math.max(30 * u, 0.035 * h);
    ctx.save();
    // Estilo común de rótulos (recto); cursiva solo si el elemento la pide expresamente (crítico 11-11).
    ctx.font = `${e.cursiva === true ? 'italic ' : ''}600 ${Math.round(tam)}px ${TITULAR}`;
    ctx.letterSpacing = `${0.04 * tam}px`;
    // Primero un sitio sin rótulos del mapa debajo; si no hay, basta con no tapar el objeto ni otro texto del overlay.
    // Si en una línea no cabe (9:16 estrecho: Necoclí, el cohete en medio y la telemetría debajo), en dos líneas
    // equilibradas, más estrecho, junto al objeto.
    const buscar = (ls: string[]) => {
      const an = Math.max(...ls.map((x) => ctx.measureText(x).width)) + 8 * u, al = tam * 1.15 * ls.length;
      return colocarGuia(f, objeto, an, al, zona, obst, u, {preferido: ladoGuia.get(e.id),
        libre: opts.rotulosEn ? (c) => !opts.rotulosEn!(c[0] / w, c[1] / h, c[2] / w, c[3] / h) : undefined})
        ?? colocarGuia(f, objeto, an, al, zona, obst, u, {preferido: ladoGuia.get(e.id)});
    };
    let lineas = [texto];
    let g = buscar(lineas);
    const palabras = texto.split(' ');
    if (!g && palabras.length > 1) {
      let mejor = 1;
      for (let i = 1; i < palabras.length; i++) {
        const dif = (a: number) => Math.abs(ctx.measureText(palabras.slice(0, a).join(' ')).width - ctx.measureText(palabras.slice(a).join(' ')).width);
        if (dif(i) < dif(mejor)) mejor = i;
      }
      lineas = [palabras.slice(0, mejor).join(' '), palabras.slice(mejor).join(' ')];
      g = buscar(lineas);
    }
    if (!g) { ctx.restore(); continue; }
    ladoGuia.set(e.id, g.lado);
    // Lo que esquivó (telemetría, leyenda, botones, otros textos): la prueba comprueba que no lo pisa.
    const evitar = obst.map((c) => [...c] as Caja);
    obst.push(g.caja);
    const s = t - ini;
    const traza = Math.min(1, Math.max(0, s / 0.4));
    const opTxt = Math.min(1, Math.max(0, (s - 0.3) / 0.25)) * op;
    const lin = Math.max(1.5, 2 * u);
    ctx.globalAlpha = op;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = lin;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 4 * u;
    // Diagonal (primer 45 % de la traza) y horizontal (el resto).
    const d1 = Math.min(1, traza / 0.45), d2 = Math.max(0, (traza - 0.45) / 0.55);
    ctx.beginPath();
    ctx.moveTo(g.punto[0], g.punto[1]);
    ctx.lineTo(g.punto[0] + (g.codo[0] - g.punto[0]) * d1, g.punto[1] + (g.codo[1] - g.punto[1]) * d1);
    if (d2 > 0) ctx.lineTo(g.codo[0] + (g.fin[0] - g.codo[0]) * d2, g.codo[1]);
    ctx.stroke();
    // Punto en el extremo (amarillo, con aro blanco).
    ctx.fillStyle = '#FFD23F';
    ctx.beginPath();
    ctx.arc(g.punto[0], g.punto[1], 5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, 1.5 * u);
    ctx.stroke();
    if (opTxt > 0) {
      ctx.globalAlpha = opTxt;
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'left';
      // Halo oscuro: blanco sobre el crema del atlas no se leía (captura del 10-11).
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6 * u;
      ctx.strokeStyle = LG.tinta(0.78);
      ctx.lineWidth = Math.max(2, 3.2 * u);
      ctx.lineJoin = 'round';
      lineas.forEach((x, i) => {
        const y = g!.caja[3] - (lineas.length - 1 - i) * tam * 1.15;
        ctx.strokeText(x, g!.caja[0] + 4 * u, y);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(x, g!.caja[0] + 4 * u, y);
      });
    }
    ctx.restore();
    if (opTxt > 0.3) anotarTexto({tipo: 'rotulo', texto: e.texto, caja: g.caja, px: tam / k,
      desvio: +(Math.hypot((g.caja[0] + g.caja[2]) / 2 - f[0], (g.caja[1] + g.caja[3]) / 2 - f[1]) / k).toFixed(1)}, w);
    guiasFotograma.push({...g, id: e.id, texto: e.texto, objeto, evitar, vehiculos: obstVehiculos.map((c) => [...c] as Caja)});
  }
};
(globalThis as {eeGuias?: () => unknown}).eeGuias = () => guiasFotograma.map((x) => ({...x}));


const pintarTitulo = (
  ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemTitulo, op: number, papel: boolean, acento: string,
) => {
  const entrada = Math.min(1, op);
  const desliz = (1 - entrada) * 24 * u;
  ctx.save();
  ctx.globalAlpha = op;
  // En vertical (Reel) el título manda: letra más grande; abajo se limita al 88 % del ancho.
  let tam = (h > w ? 92 : 74) * u;
  let tamSub = (h > w ? 36 : 28) * u;
  const texto = e.texto.toUpperCase();
  const pad = 26 * u;
  const medir = () => {
    ctx.font = `600 ${tam}px ${TITULAR}`;
    ctx.letterSpacing = `${3 * u}px`;
    const a = ctx.measureText(texto).width;
    ctx.font = `500 ${tamSub}px ${SANS}`;
    ctx.letterSpacing = '0px';
    return [a, e.subtitulo ? ctx.measureText(e.subtitulo).width : 0];
  };
  let [anchoT, anchoS] = medir();
  // Si no cabe (típico en 9:16), la letra se reduce hasta ocupar como mucho el 88 % del ancho.
  const k = Math.min(1, (w * 0.88 - pad * 2) / Math.max(1, anchoT, anchoS));
  if (k < 1) {
    tam *= k;
    tamSub *= k;
    [anchoT, anchoS] = medir();
  }
  const anchoCaja = Math.max(anchoT, anchoS) + pad * 2;
  const altoCaja = tam * 1.15 + (e.subtitulo ? tamSub * 1.6 : 0) + pad * 1.4;
  const x = (w - anchoCaja) / 2;
  const vertical = h > w;
  const y0 = e.posicion === 'arriba' ? h * (vertical ? 0.15 : 0.08)
    : e.posicion === 'abajo' ? h * (vertical ? 0.76 : 0.92) - altoCaja : (h - altoCaja) / 2;
  // Zona segura: sin pisar el HUD de la vista espacial ni otro texto reservado; si no cabe, no se pinta.
  const sitio = colocarEnZonaSegura('titulo', [x, y0, x + anchoCaja, y0 + altoCaja], w, h, {clave: e.id, t: tActual});
  if (!sitio) { ctx.restore(); return; }
  const y = sitio[1];
  if (op > 0.3) anotarTexto({tipo: 'titulo', texto: e.texto, caja: [x, y, x + anchoCaja, y + altoCaja], px: tam / u}, w);

  ctx.translate(w / 2, y + altoCaja / 2 + (e.posicion === 'abajo' ? desliz : -desliz));
  if (papel) ctx.rotate((-1.2 * Math.PI) / 180);
  ctx.translate(-w / 2, -(y + altoCaja / 2));

  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 22 * u;
  ctx.shadowOffsetY = 8 * u;
  ctx.fillStyle = LG.placa(papel).fondo;
  if (op > 0.5) rotulosBajo(w, [x, y, x + anchoCaja, y + altoCaja], 'el título', tActual);
  ctx.fillRect(x, y, anchoCaja, altoCaja);
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = papel ? LG.TINTA_PAPEL : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  // Barra de acento bajo la caja, en el color de la pieza (como los rótulos de documental).
  ctx.fillStyle = acento;
  ctx.fillRect(x, y + altoCaja - 6 * u, anchoCaja, 6 * u);
  ctx.fillStyle = papel ? LG.TINTA_PAPEL : '#FFFFFF';
  ctx.font = `600 ${tam}px ${TITULAR}`;
  ctx.letterSpacing = `${3 * u}px`;
  ctx.fillText(texto, w / 2, y + pad * 0.7);
  if (e.subtitulo) {
    ctx.font = `500 ${tamSub}px ${SANS}`;
    ctx.letterSpacing = '0px';
    ctx.fillStyle = LG.placa(papel).texto2;
    ctx.fillText(e.subtitulo, w / 2, y + pad * 0.7 + tam * 1.2);
  }
  ctx.restore();
};

/**
 * Título en modo reel: siempre en la franja A (cabecera, bajo la fecha), 72 px con interlínea 80, máximo 2 líneas
 * dentro de la caja segura (x 120 a 960). Así el rótulo de cierre ya no baja sobre la leyenda ni sobre la fuente.
 */
const pintarTituloReel = (
  ctx: CanvasRenderingContext2D, w: number, _h: number, _u: number, e: ElemTitulo, op: number, papel: boolean, acento: string,
) => {
  const s = w / 1080;
  const C = REJILLA.caja;
  const pad = 22 * s;
  const anchoMax = (C.x1 - C.x0) * s - pad * 2;
  ctx.save();
  ctx.globalAlpha = op;
  const texto = e.texto.toUpperCase();
  // Subtítulo de pantalla (lectura «subtitulo»: un hecho en mitad del desarrollo): la misma caja, a 44 px.
  const sub = e.lectura === 'subtitulo';
  let tam: number = sub ? LETRA_REEL.subtitulo : LETRA_REEL.titulo;
  let lineas: string[] = [];
  const partir = () => {
    ctx.font = `600 ${tam * s}px ${TITULAR}`;
    ctx.letterSpacing = `${2 * s}px`;
    const out: string[] = [];
    let actual = '';
    for (const pal of texto.split(/\s+/)) {
      const prueba = actual ? `${actual} ${pal}` : pal;
      if (actual && ctx.measureText(prueba).width > anchoMax) { out.push(actual); actual = pal; } else actual = prueba;
    }
    return [...out, actual];
  };
  // 72 px; si no cabe en 2 líneas, se reduce poco a poco (nunca bajo 48) en vez de cortarse.
  for (;;) {
    lineas = partir();
    if ((lineas.length <= 2 && lineas.every((l) => ctx.measureText(l).width <= anchoMax)) || tam <= (sub ? 40 : 48)) break;
    tam -= 4;
  }
  const inter = tam * s * (LETRA_REEL.interTitulo / LETRA_REEL.titulo);
  const anchoT = Math.max(...lineas.map((l) => ctx.measureText(l).width));
  let anchoS = 0;
  const tamSub = 40;
  if (e.subtitulo) { ctx.font = `500 ${tamSub * s}px ${SANS}`; ctx.letterSpacing = '0px'; anchoS = Math.min(anchoMax, ctx.measureText(e.subtitulo).width); }
  const anchoCaja = Math.max(anchoT, anchoS) + pad * 2;
  const altoCaja = inter * lineas.length + (e.subtitulo ? tamSub * 1.4 * s : 0) + pad * 1.2;
  const x = (w - anchoCaja) / 2;
  // Bajo la fecha (40 px en y 290, placa hasta ~y 352) con 20 px de aire.
  const sitio = colocarEnZonaSegura('titulo', [x, (REJILLA.cabecera.y0 + 82) * s, x + anchoCaja, (REJILLA.cabecera.y0 + 82) * s + altoCaja], w, _h, {clave: e.id, t: tActual});
  if (!sitio) { ctx.restore(); return; }
  const y = sitio[1];
  ctx.fillStyle = LG.placa(papel).fondo;
  if (op > 0.5) rotulosBajo(w, [x, y, x + anchoCaja, y + altoCaja], 'el título', tActual);
  ctx.fillRect(x, y, anchoCaja, altoCaja);
  ctx.fillStyle = acento;
  ctx.fillRect(x, y + altoCaja - 6 * s, anchoCaja, 6 * s);
  ctx.fillStyle = papel ? LG.TINTA_PAPEL : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${tam * s}px ${TITULAR}`;
  ctx.letterSpacing = `${2 * s}px`;
  lineas.forEach((l, i) => ctx.fillText(l, w / 2, y + pad * 0.6 + i * inter));
  if (e.subtitulo) {
    ctx.font = `500 ${tamSub * s}px ${SANS}`;
    ctx.letterSpacing = '0px';
    ctx.fillStyle = LG.placa(papel).texto2;
    // Sin cortes: si no cabe, la letra baja lo justo (mínimo 36).
    const a = ctx.measureText(e.subtitulo).width;
    if (a > anchoMax) ctx.font = `500 ${Math.max(36, tamSub * anchoMax / a) * s}px ${SANS}`;
    ctx.fillText(e.subtitulo, w / 2, y + pad * 0.6 + lineas.length * inter + 4 * s);
  }
  if (op > 0.3) anotarTexto({tipo: 'titulo', texto: e.texto, caja: [x, y, x + anchoCaja, y + altoCaja], px: tam}, w);
  ctx.restore();
};

/**
 * Línea de fuente del reel: 30 px, una sola línea pequeña arriba a la izquierda, sobre la cabecera (docs/APRENDIZAJES.md,
 * regla 4), blanca al 70 % con una sombra mínima. Solo los nombres que quepan entre x 120 y 780 (resumirFuente); la
 * lista completa queda en el proyecto.
 */
const pintarFuenteReel = (ctx: CanvasRenderingContext2D, w: number, fuente: string, placa = false) => {
  const s = w / 1080;
  const tam = LETRA_REEL.fuente * s;
  const anchoMax = (REJILLA.botones.x0 - REJILLA.caja.x0) * s;
  ctx.save();
  ctx.font = `500 ${Math.round(tam)}px ${SANS}`;
  ctx.letterSpacing = '0px';
  ctx.globalAlpha = 0.85;
  const linea = resumirFuente(fuente, (t) => ctx.measureText(t).width <= anchoMax, idiomaVideo);
  const x = REJILLA.caja.x0 * s;
  // Arriba a la izquierda, justo encima de la cabecera (y 290) y dentro de la zona segura oficial (TikTok deja 240
  // arriba; Meta, el 14 % = 269): pequeño y fuera del recorrido de lectura (decisión del usuario, 19-10).
  // 14 px por encima de la cabecera: a 4 px, la placa del año (y 296) parecía montada sobre la línea (épocas, 20-10).
  const y = (REJILLA.fuente.y1 + 2) * s - tam * 1.25;
  ctx.textBaseline = 'top';
  const ancho = ctx.measureText(linea).width;
  if (placa) {
    // Hiperreal: el relieve nítido y con luz de arriba se comía la línea; va en una placa oscura como la del año.
    ctx.globalAlpha = 1;
    ctx.fillStyle = LG.tinta(0.62);
    ctx.beginPath();
    ctx.roundRect(x - 10 * s, y - 6 * s, ancho + 20 * s, tam * 1.25 + 10 * s, 6 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 3 * s;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
  }
  ctx.fillText(linea, x, y);
  anotarTexto({tipo: 'fuente', texto: linea, caja: [x, y, x + ancho, y + tam * 1.25], px: LETRA_REEL.fuente}, w);
  ctx.restore();
};

/**
 * Crédito corto del reel: solo los nombres de las fuentes (sin «Rutas:», licencias entre paréntesis ni las notas
 * «esquema» / «medido sobre el mapa»), en una línea; si no cabe, se quitan las últimas y se cierra con «y otras».
 * La lista completa sigue en el proyecto (p.fuente) y en el 16:9.
 */
export const resumirFuente = (fuente: string, cabe: (t: string) => boolean, idioma: 'es' | 'en' = 'es') => {
  const en = idioma === 'en';
  // Una entrada puede listar varias («SpaceX (…), NASA (…) e IDSS»): sin los paréntesis quedaba «SpaceX , NASA  and IDSS»
  // (reel Necoclí → ISS, 9:16, 12-11). Se separa por comas y por «y/e/and» y se limpian los espacios.
  const nombres = fuente.split(/\s*·\s*/)
    .map((t) => t.replace(/\([^)]*\)/g, '').replace(/^[^:]*:\s*/, ''))
    .flatMap((t) => t.split(/\s*,\s*|\s+(?:y|e|and)\s+/))
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter((t) => t && !/esquema|medido|aprox|diagram|measured|hipot[eé]tic|hypothetical/i.test(t))
    .filter((t, i, a) => a.indexOf(t) === i);
  for (let n = nombres.length; n > 0; n--) {
    const t = `${en ? 'Sources' : 'Fuentes'}: ${nombres.slice(0, n).join(', ')}${n < nombres.length ? (en ? ' and others' : ' y otras') : ''}`;
    if (cabe(t) || n === 1) return t;
  }
  return en ? 'Sources in the description' : 'Fuentes en la descripción';
};

const suaveSalida = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

const rectRedondo = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};

/** Foto de archivo en un marco (televisor antiguo, papel o limpio) que entra deslizándose sobre el mapa. */
const pintarRecorte = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemRecorte, op: number) => {
  const img = imagenCargada(e.imagen);
  if (!img) return;
  const vertical = h > w;
  const anchoMax = w * (vertical ? Math.max(e.ancho, 0.72) : e.ancho);
  let W = anchoMax;
  let H = (W * img.height) / img.width;
  if (H > h * 0.5) {
    H = h * 0.5;
    W = (H * img.width) / img.height;
  }
  const margen = w * 0.06;
  const x = e.posicion === 'izquierda' ? margen : e.posicion === 'derecha' ? w - W - margen : (w - W) / 2;
  const y = vertical ? h * 0.2 : h * 0.16;
  const k = suaveSalida(op);
  const lado = e.posicion === 'derecha' ? 1 : e.posicion === 'izquierda' ? -1 : 0;
  ctx.save();
  ctx.globalAlpha = Math.min(1, op * 1.4);
  ctx.translate(x + W / 2 + lado * (1 - k) * 80 * u, y + H / 2 + (lado === 0 ? (1 - k) * 40 * u : 0));
  ctx.rotate(((e.marco === 'papel' ? 2 : e.marco === 'crt' ? -1.2 : 0) * Math.PI) / 180);
  ctx.scale(0.94 + 0.06 * k, 0.94 + 0.06 * k);
  ctx.translate(-W / 2, -H / 2);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 30 * u;
  ctx.shadowOffsetY = 12 * u;
  if (e.marco === 'crt') {
    // Carcasa de televisor: marco oscuro redondeado, pantalla con líneas y viñeta.
    const b = 26 * u;
    const carcasa = ctx.createLinearGradient(0, -b, 0, H + b);
    carcasa.addColorStop(0, '#3A352E');
    carcasa.addColorStop(1, '#16130F');
    rectRedondo(ctx, -b, -b, W + 2 * b, H + 2 * b, 26 * u);
    ctx.fillStyle = carcasa;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save();
    rectRedondo(ctx, 0, 0, W, H, 34 * u);
    ctx.clip();
    ctx.filter = 'saturate(0.75) contrast(1.08) sepia(0.15)';
    ctx.drawImage(img, 0, 0, W, H);
    ctx.filter = 'none';
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    for (let yy = 0; yy < H; yy += 4 * u) ctx.fillRect(0, yy, W, 1.6 * u);
    const vin = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vin.addColorStop(0, 'rgba(0,0,0,0)');
    vin.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vin;
    ctx.fillRect(0, 0, W, H);
    const brillo = ctx.createLinearGradient(0, 0, W, H);
    brillo.addColorStop(0, 'rgba(255,255,255,0.12)');
    brillo.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = brillo;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else {
    const b = e.marco === 'papel' ? 14 * u : 5 * u;
    ctx.fillStyle = e.marco === 'papel' ? '#FBF7EE' : '#FFFFFF';
    ctx.fillRect(-b, -b, W + 2 * b, H + 2 * b + (e.marco === 'papel' && e.pie ? 44 * u : 0));
    ctx.shadowColor = 'transparent';
    ctx.drawImage(img, 0, 0, W, H);
  }
  if (e.pie) {
    ctx.shadowColor = 'transparent';
    ctx.font = `600 ${Math.round(24 * u)}px ${SANS}`;
    ctx.textBaseline = 'top';
    if (e.marco === 'papel') {
      ctx.fillStyle = '#2B2722';
      ctx.textAlign = 'left';
      ctx.fillText(e.pie, 0, H + 12 * u, W);
    } else {
      // Rótulo oscuro bajo la imagen.
      const tw = Math.min(W, ctx.measureText(e.pie).width + 28 * u);
      const yy = H + (e.marco === 'crt' ? 40 : 14) * u;
      ctx.fillStyle = LG.tinta();
      ctx.fillRect(0, yy, tw, 40 * u);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.fillText(e.pie, 14 * u, yy + 8 * u, W - 28 * u);
    }
  }
  ctx.restore();
};

/** Gráfico de barras sobre papel (barras marrones como en los documentales), que crecen al entrar. */
/** Aclara un color hex hacia el blanco (cifras sobre fondo oscuro). */
const aclararHex = (hex: string, k: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

const pintarGrafico = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemGrafico, op: number, t: number) => {
  if (!e.barras.length) return;
  // Tarjeta editorial para redes, animada por fases desde que aparece (s = segundos desde `desde`):
  //  0,00–0,45 la tarjeta se despliega de izquierda a derecha · 0,25–0,8 el titular sube · 0,5→ barras escalonadas que
  //  crecen con un leve rebote y cifras que cuentan · al llegar, destello en la mayor · la fuente aparece al final.
  // Arriba: qué se mide y en qué unidad; titular: la conclusión; cada cifra con su prefijo/sufijo; fuente al pie.
  const vertical = h > w;
  const s = Math.max(0, t - e.desde);
  const fase = (a: number, d: number) => Math.min(1, Math.max(0, (s - a) / d));
  const rebote = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(1 - x, 3) * Math.cos(x * Math.PI * 1.15));
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(e.titulo.trim());
  const base = (m ? m[1] : e.titulo).trim();
  const unidadTit = (m ? m[2] : e.unidad || '').trim();
  const titular = (e.conclusion || base).trim();
  // El antetítulo dice qué se mide y en qué unidad; nunca repite el titular.
  const unidadLeida = unidadTit === '%' ? (idiomaVideo === 'en' ? 'Percentage of total' : 'Porcentaje del total') : unidadTit;
  const queMide = (e.conclusion ? [base, unidadLeida] : [unidadLeida]).filter(Boolean).join(' · ');
  // Unidad corta sin sufijo ('%', 'MW', 'GW', 'km'…): va pegada a cada cifra, que si no se lee «70» sin saber de qué.
  const sufijo = e.sufijo ?? (unidadTit && unidadTit.length <= 4 ? (unidadTit === '%' ? '%' : ` ${unidadTit}`) : undefined);
  const n = e.barras.length;
  const s1 = vertical ? 1.05 : 1;
  const pad = 32 * u * s1;
  const fila = 96 * u * s1;
  const W = vertical ? w * 0.88 : Math.min(w * 0.42, 760 * u);
  const fTit = `700 ${Math.round(46 * u * s1)}px ${TITULAR}`;
  // El titular puede ocupar dos líneas.
  ctx.save();
  ctx.font = fTit;
  const palabras = titular.toUpperCase().split(/\s+/);
  const lineas: string[] = [];
  for (const p of palabras) {
    const prueba = lineas.length ? `${lineas[lineas.length - 1]} ${p}` : p;
    if (lineas.length && ctx.measureText(prueba).width > W - 2 * pad) lineas.push(p);
    else if (lineas.length) lineas[lineas.length - 1] = prueba;
    else lineas.push(p);
  }
  ctx.restore();
  const altoTit = lineas.length * 52 * u * s1;
  const altoPie = e.fuente ? 40 * u * s1 : 14 * u;
  const H = pad + 28 * u * s1 + altoTit + 24 * u * s1 + n * fila + altoPie + pad * 0.4;
  const margen = w * 0.045;
  const x = vertical ? (w - W) / 2 : e.posicion === 'izquierda' ? margen : e.posicion === 'derecha' ? w - W - margen : (w - W) / 2;
  const y = vertical ? h * 0.38 : Math.max(h * 0.12, (h - H) / 2 - h * 0.03);
  const crema = LG.CREMA;
  const fmt = new Intl.NumberFormat(LOCALE(), {maximumFractionDigits: 1, useGrouping: 'always'} as Intl.NumberFormatOptions);
  const cifra = (v: number) => `${e.prefijo ?? ''}${fmt.format(v)}`;
  ctx.save();
  ctx.globalAlpha = Math.min(1, op * 1.6);
  // Despliegue: recorte que crece de izquierda a derecha.
  const abre = suaveSalida(fase(0, 0.45));
  ctx.beginPath();
  ctx.rect(x - 40 * u, y - 40 * u, (W + 80 * u) * abre, H + 80 * u);
  ctx.clip();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 30 * u;
  ctx.shadowOffsetY = 12 * u;
  ctx.fillStyle = LG.tinta(0.94);
  ctx.beginPath();
  ctx.roundRect(x, y, W, H, 6 * u);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Filete de acento a la izquierda, en el color de la barra mayor.
  const mayor = e.barras.reduce((a, b) => (b.valor > a.valor ? b : a));
  ctx.fillStyle = mayor.color ?? '#C88A55';
  ctx.fillRect(x, y, 6 * u, H);
  let cy = y + pad;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  // Qué se mide (antetítulo dorado espaciado).
  const k1 = suaveSalida(fase(0.2, 0.5));
  ctx.globalAlpha = Math.min(1, op * 1.6) * k1;
  ctx.font = `600 ${Math.round(16 * u * s1)}px ${SANS}`;
  ctx.letterSpacing = `${2.8 * u}px`;
  ctx.fillStyle = LG.ORO;
  ctx.fillText(queMide.toUpperCase(), x + pad, cy, W - 2 * pad);
  ctx.letterSpacing = '0px';
  cy += 28 * u * s1;
  // Titular: sube y aparece.
  const k2 = suaveSalida(fase(0.3, 0.55));
  ctx.globalAlpha = Math.min(1, op * 1.6) * k2;
  ctx.font = fTit;
  ctx.fillStyle = crema;
  lineas.forEach((l, i) => ctx.fillText(l, x + pad, cy + i * 52 * u * s1 + (1 - k2) * 18 * u, W - 2 * pad));
  cy += altoTit + 24 * u * s1;
  ctx.globalAlpha = Math.min(1, op * 1.6);
  // Filas.
  const max = Math.max(...e.barras.map((b) => b.valor), 1e-9);
  const fValor = `700 ${Math.round(48 * u * s1)}px ${TITULAR}`;
  const fSufijo = `600 ${Math.round(22 * u * s1)}px ${SANS}`;
  ctx.font = fValor;
  const anchoCifra = Math.max(...e.barras.map((b) => ctx.measureText(cifra(b.valor)).width));
  ctx.font = fSufijo;
  const anchoSuf = sufijo ? ctx.measureText(sufijo).width : 0;
  const largo = W - 2 * pad - anchoCifra - anchoSuf - 22 * u;
  const grueso = 24 * u * s1;
  const dur = Math.max(0.6, e.crece);
  e.barras.forEach((b, i) => {
    const inicio = 0.55 + i * 0.22;
    const r = rebote(fase(inicio, dur));
    const fy = cy + i * fila;
    const col = b.color ?? '#C88A55';
    ctx.globalAlpha = Math.min(1, op * 1.6) * suaveSalida(fase(inicio - 0.15, 0.3));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `600 ${Math.round(18 * u * s1)}px ${SANS}`;
    ctx.letterSpacing = `${1.8 * u}px`;
    ctx.fillStyle = 'rgba(243,236,224,0.82)';
    ctx.fillText(b.etiqueta.toUpperCase(), x + pad, fy, W - 2 * pad);
    ctx.letterSpacing = '0px';
    const by = fy + 34 * u * s1;
    ctx.fillStyle = 'rgba(243,236,224,0.08)';
    ctx.beginPath();
    ctx.roundRect(x + pad, by, largo, grueso, grueso / 2);
    ctx.fill();
    const lb = Math.max(grueso, (b.valor / max) * largo * Math.max(0, r));
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(x + pad, by, lb, grueso, grueso / 2);
    ctx.fill();
    // Destello en la mayor al terminar de crecer.
    const llegada = fase(inicio + dur, 0.6);
    if (b === mayor && llegada > 0 && llegada < 1) {
      ctx.save();
      ctx.globalAlpha *= Math.sin(llegada * Math.PI) * 0.55;
      ctx.shadowColor = aclararHex(col, 0.5);
      ctx.shadowBlur = 22 * u;
      ctx.fillStyle = aclararHex(col, 0.35);
      ctx.beginPath();
      ctx.roundRect(x + pad, by, lb, grueso, grueso / 2);
      ctx.fill();
      ctx.restore();
    }
    const cuenta = Math.min(1, Math.max(0, r));
    if (cuenta > 0.01) {
      const vx = x + pad + lb + 14 * u;
      const vy = by + grueso / 2;
      ctx.textBaseline = 'middle';
      ctx.font = fValor;
      ctx.fillStyle = aclararHex(col, 0.22);
      const txt = cifra(Number.isInteger(b.valor) ? Math.round(b.valor * cuenta) : Math.round(b.valor * cuenta * 10) / 10);
      ctx.fillText(txt, vx, vy + 2 * u);
      if (sufijo) {
        const ax = vx + ctx.measureText(txt).width + 4 * u;
        ctx.font = fSufijo;
        ctx.fillStyle = 'rgba(243,236,224,0.7)';
        ctx.fillText(sufijo.trim(), ax, vy + 6 * u);
      }
    }
  });
  // Fuente al pie, al final de la animación.
  if (e.fuente) {
    ctx.globalAlpha = Math.min(1, op * 1.6) * suaveSalida(fase(0.55 + n * 0.22 + dur * 0.6, 0.5));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `italic 400 ${Math.round(16 * u * s1)}px ${SANS}`;
    ctx.fillStyle = 'rgba(243,236,224,0.55)';
    ctx.fillText(`${idiomaVideo === 'en' ? 'Source' : 'Fuente'}: ${e.fuente}`, x + pad, y + H - pad * 0.45, W - 2 * pad);
  }
  ctx.restore();
};

/** Lienzo con los países del globo de situación ya dibujados (ver pintarSituacion). */
let globoCache: {clave: string; cv: HTMLCanvasElement} | null = null;
const pintarPaisesGlobo = (ctx: CanvasRenderingContext2D, e: ElemSituacion, u: number,
  proy: (lon: number, lat: number) => [number, number, boolean]) => {
  const resaltados = new Set(e.paises);
  for (const [iso, mp] of contornosPaises()) {
    ctx.beginPath();
    let alguno = false;
    for (const pol of mp) {
      const anillo = pol[0];
      if (anillo.length < 4) continue;
      let primero = true;
      for (let i = 0; i < anillo.length; i += anillo.length > 400 ? 3 : 1) {
        const [x, y, visible] = proy(anillo[i][0], anillo[i][1]);
        if (!visible) {
          primero = true;
          continue;
        }
        alguno = true;
        if (primero) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        primero = false;
      }
      ctx.closePath();
    }
    if (!alguno) continue;
    ctx.fillStyle = resaltados.has(iso) ? e.color : '#F2DFCF';
    ctx.fill();
    ctx.lineWidth = 0.6 * u;
    ctx.strokeStyle = 'rgba(110,95,80,0.5)';
    ctx.stroke();
  }
};

/**
 * Mapa de situación: globo pequeño (proyección ortográfica) centrado donde mira la cámara, con los países de la
 * historia resaltados y el encuadre marcado en rojo. Le dice al espectador "dónde estamos" en el mundo.
 */
const pintarSituacion = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemSituacion, op: number,
  p: Proyecto, t: number) => {
  const v = vistaEn(p.camara, t, 960);
  if (!v) return;
  const vertical = h > w;
  const R = (vertical ? 120 : 105) * u;
  const margen = 48 * u + R;
  const derecha = e.posicion.endsWith('derecha');
  const arriba = e.posicion.startsWith('arriba');
  const cx = derecha ? w - margen : margen;
  // En vertical se respeta la zona segura de las apps (arriba 14 %, abajo 22 %).
  const cy = arriba ? (vertical ? h * 0.16 + R : margen) : (vertical ? h * 0.76 - R : h - margen - 40 * u);
  const rad = Math.PI / 180;
  const l0 = v.centro[0] * rad;
  const f0 = Math.max(-60, Math.min(60, v.centro[1])) * rad;
  const proy = (lon: number, lat: number): [number, number, boolean] => {
    const l = lon * rad - l0;
    const f = lat * rad;
    const cosc = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(l);
    return [cx + R * Math.cos(f) * Math.sin(l), cy - R * (Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l)), cosc >= 0];
  };
  const k = suaveSalida(op);
  ctx.save();
  ctx.globalAlpha = Math.min(1, op * 1.3);
  ctx.translate(cx, cy);
  ctx.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k);
  ctx.translate(-cx, -cy);
  // Disco: sombra, mar y borde blanco, como una pieza impresa sobre el mapa.
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 22 * u;
  ctx.shadowOffsetY = 8 * u;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 6 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#FBF7EE';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  const mar = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
  mar.addColorStop(0, '#BFD6D6');
  mar.addColorStop(1, '#86AEB4');
  ctx.fillStyle = mar;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Los países del globo se dibujan en un lienzo aparte y se reutilizan mientras no cambie nada (centro, tamaño,
  // color, países): recorrer todos los contornos en cada fotograma era lo más caro del overlay con la cámara quieta.
  const clave = `${l0}|${f0}|${R}|${e.color}|${e.paises.join(',')}|${contornosPaises().size}`;
  if (globoCache?.clave !== clave) {
    const lado = Math.max(1, Math.ceil(2 * R));
    const cv = globoCache?.cv ?? document.createElement('canvas');
    cv.width = lado;
    cv.height = lado;
    // En CPU (willReadFrequently), como el lienzo del overlay del editor al que se copia: un lienzo de GPU copiado en uno
    // de CPU obliga a esperar a la GPU, y con el mapa por software detrás eso bloqueaba el editor 30–45 s tras «Abrir»
    // una batalla con globo de situación (los créditos leen luego el lienzo: getImageData).
    const g = cv.getContext('2d', {willReadFrequently: true})!;
    g.clearRect(0, 0, lado, lado);
    g.translate(R - cx, R - cy);
    pintarPaisesGlobo(g, e, u, proy);
    globoCache = {clave, cv};
  }
  ctx.drawImage(globoCache.cv, cx - R, cy - R);
  // Sombreado de esfera: luz del noroeste.
  const luz = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.2, cx, cy, R * 1.05);
  luz.addColorStop(0, 'rgba(255,255,255,0.18)');
  luz.addColorStop(0.7, 'rgba(0,0,0,0)');
  luz.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = luz;
  ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  ctx.restore();
  // Encuadre de la cámara: rectángulo rojo del tamaño de lo que se ve.
  const anchoRef = 540 * (w / h);
  const grados = (360 * (anchoRef / 512)) / Math.pow(2, v.zoom);
  const lado = Math.max(7 * u, Math.min(R * 0.9, R * Math.sin(Math.min(Math.PI / 2, (grados / 2) * rad))));
  const alto = lado * (h / w);
  ctx.lineWidth = 3 * u;
  ctx.strokeStyle = '#C74227';
  ctx.strokeRect(cx - lado, cy - alto, lado * 2, alto * 2);
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.lineWidth = 1.5 * u;
  ctx.strokeStyle = 'rgba(60,50,40,0.6)';
  ctx.stroke();
  ctx.restore();
};

/** Medidas de la tarjeta de una cifra (px del lienzo de salida). Las usa también capas.ts para no poner ahí un nombre. */
/**
 * Caja del globo de situación de arriba en vertical (px del cuadro), o null: la tarjeta de cifra va centrada a 0,2 del
 * alto y el globo (0,16 del alto + su diámetro, a la derecha o la izquierda) le quedaba encima (QA fase 1, Azincourt
 * 9:16). Se mira la pieza entera, no el segundo: así la tarjeta no salta. Regla: cartelas sin solaparse.
 */
export const globoArriba = (p: Proyecto, w: number, h: number): [number, number, number, number] | null => {
  const g = h > w ? p.elementos.find((e) => e.tipo === 'situacion' && !e.oculto && e.posicion.startsWith('arriba')) : undefined;
  if (!g || g.tipo !== 'situacion') return null;
  const u = Math.min(w, h) / 1080, R = 120 * u, ext = R + 6 * u, cx = g.posicion.endsWith('derecha') ? w - 48 * u - R : 48 * u + R;
  return [cx - ext, h * 0.16, cx + ext, h * 0.16 + 2 * R + 6 * u];
};
/** Cifra con doble unidad (src/cine-graficos.ts): la principal según el idioma, en la cifra grande. */
const textoCifra = (e: ElemCifra, v: number) => {
  const d = e.unidad ? dobleUnidad(v, e.unidad, idiomaVideo, e.decimales, e.valorOtro != null ? e.valorOtro * v / (e.valor || 1) : undefined) : null;
  if (d) {
    const dec = decimalesCifra(e.valor, e.unidad!, idiomaVideo, e.decimales, e.valorOtro);
    return `${e.prefijo && !/\d/.test(e.prefijo) ? e.prefijo : ''}${formatoNumero(d.principal.valor, idiomaVideo, dec)} ${d.principal.unidad}`;
  }
  const fmt = new Intl.NumberFormat(LOCALE(), {minimumFractionDigits: e.decimales, maximumFractionDigits: e.decimales});
  return `${e.prefijo}${fmt.format(v)}${e.sufijo}`;
};
/** La otra medida de la doble unidad, ya con el valor final («≈ 16 800 MPH»), o null. */
// Con `v` (el valor que cuenta) la otra medida cuenta a la vez: «109 m ≈ 397 FT» decía 397 ft (= 121 m) mientras la cifra
// grande aún iba por 109 (auditoría del 13-11). La caja se mide con el valor final (sin `v`): no baila.
const segundaCifra = (e: ElemCifra, v = e.valor) => {
  const parcial = v !== e.valor;
  const d = e.unidad ? dobleUnidad(v, e.unidad, idiomaVideo, parcial ? 0 : e.decimales,
    e.valorOtro != null ? (parcial ? Math.round((e.valorOtro * v) / (e.valor || 1)) : e.valorOtro) : undefined) : null;
  if (!d) return null;
  const final = dobleUnidad(e.valor, e.unidad!, idiomaVideo, e.decimales, e.valorOtro)!;
  const dec = d.secundaria.unidad === e.unidad ? e.decimales : Number.isInteger(final.secundaria.valor) ? 0 : 1;
  return `≈\u00a0${formatoNumero(d.secundaria.valor, idiomaVideo, dec)}\u00a0${d.secundaria.unidad}`.toUpperCase();
};
/** Línea de fuente de la tarjeta: la del elemento o la del sello de dato_con_fuente. */
const fuenteCifra = (e: ElemCifra) => {
  const f = e.fuente ?? e.fuenteDato?.fuente;
  return f ? `${idiomaVideo === 'en' ? 'Source' : 'Fuente'}: ${f}` : '';
};

const geometriaCifra = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemCifra, globo: [number, number, number, number] | null = null) => {
  const vertical = h > w;
  const textoFinal = textoCifra(e, e.valor);
  const tam = (vertical ? 120 : 104) * u;
  ctx.save();
  ctx.font = `600 ${Math.round(tam)}px ${TITULAR}`;
  // El ancho se fija con el valor final: así la tarjeta no "baila" mientras cuenta.
  const anchoNum = ctx.measureText(textoFinal).width;
  ctx.font = `500 ${Math.round(26 * u)}px ${SANS}`;
  // La etiqueta se parte en líneas para que la tarjeta no pase de ~36 % del ancho (60 % en vertical) ni del ancho de la
  // cifra si es mayor: una etiqueta larga hacía una tarjeta de lado a lado que tapaba Europa y el origen de la ruta.
  const medir = (x: string) => ctx.measureText(x).width + 3 * u * x.length;
  const maxEtq = Math.max(anchoNum, w * (vertical ? 0.6 : 0.36));
  const lineasEtq: string[] = [];
  // Una cifra no se parte entre líneas («50 / 000–250 000» en Gaugamela): los grupos de miles y el «≈» van pegados.
  // Doble unidad: la otra medida va como primera línea de la etiqueta («≈ 16 800 MPH»).
  const otra = segundaCifra(e);
  const pegada = (e.etiqueta ?? '').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/([≈~<>≥≤+]) (?=\d)/g, '$1\u00a0');
  for (const palabra of pegada.toUpperCase().split(/[ \t\n]+/).filter(Boolean)) {
    const ultima = lineasEtq[lineasEtq.length - 1];
    if (ultima && medir(`${ultima} ${palabra}`) <= maxEtq) lineasEtq[lineasEtq.length - 1] = `${ultima} ${palabra}`;
    else lineasEtq.push(palabra);
  }
  if (otra) lineasEtq.unshift(otra); // línea propia, nunca pegada a la etiqueta
  const anchoEtq = lineasEtq.length ? Math.max(...lineasEtq.map(medir)) : 0;
  ctx.restore();
  const pad = 30 * u;
  let W = Math.max(anchoNum, anchoEtq) + pad * 2;
  const fuente = fuenteCifra(e);
  ctx.save();
  ctx.font = `500 ${Math.round(18 * u)}px ${SANS}`;
  const anchoFuente = fuente ? ctx.measureText(fuente).width : 0;
  ctx.restore();
  W = Math.max(W, Math.min(anchoFuente + pad * 2, w * 0.42));
  const H = tam * 1.05 + (lineasEtq.length ? 46 * u + (lineasEtq.length - 1) * 34 * u : 0) + pad * 1.4 + (fuente ? 30 * u : 0);
  const margen = w * 0.06;
  const x = vertical ? (w - W) / 2 : e.posicion === 'izquierda' ? margen : e.posicion === 'derecha' ? w - W - margen : (w - W) / 2;
  let y = vertical ? h * 0.2 : h * 0.3;
  let xx = x;
  // Con el globo arriba: primero se aparta a lo ancho (pegada al otro lado); si no cabe, baja bajo el globo.
  if (globo) {
    const sep = 20 * u, pisa = (a: number) => a < globo[2] + sep && a + W > globo[0] - sep && y < globo[3] + sep && y + H > globo[1] - sep;
    if (pisa(xx)) xx = globo[0] > w / 2 ? margen : w - W - margen;
    if (pisa(xx)) { xx = x; y = globo[3] + sep; }
  }
  return {tam, anchoNum, lineasEtq, pad, W, H, x: xx, y, fuente};
};
let lienzoMedidas: CanvasRenderingContext2D | null = null;
/**
 * Caja de la tarjeta de una cifra en un cuadro de w×h (las mismas unidades que w y h). capas.ts la reserva al elegir el
 * rótulo extra de un plano: IRÁN, en el plano del estrecho de Ormuz del reel de Irán, caía justo bajo «≈ 20 %».
 */
export const cajaCifra = (w: number, h: number, e: ElemCifra, globo: [number, number, number, number] | null = null): [number, number, number, number] | null => {
  lienzoMedidas ??= document.createElement('canvas').getContext('2d');
  if (!lienzoMedidas) return null;
  // Se mide en un cuadro de 1080 de lado corto (la letra mínima del navegador no deforma la medida) y se escala.
  const k = Math.min(w, h) / 1080;
  const g = geometriaCifra(lienzoMedidas, w / k, h / k, 1, e, globo && (globo.map((v) => v / k) as [number, number, number, number]));
  return [g.x * k, g.y * k, (g.x + g.W) * k, (g.y + g.H) * k];
};

/** Cifra grande que cuenta hasta su valor, sobre una tarjeta de papel. */
const pintarCifra = (ctx: CanvasRenderingContext2D, w: number, h: number, u: number, e: ElemCifra, op: number, t: number, globo: [number, number, number, number] | null = null, papel = false) => {
  // Mismo registro que el título y la leyenda (src/lenguaje-grafico.ts): placa de tinta con letra crema sobre la imagen;
  // papel solo en los estilos de papel. La tarjeta blanca sobre la foto rompía el lenguaje del reel (QA 12-11).
  const pl = LG.placa(papel, 0.9);
  const k = suaveSalida(op);
  // Cuenta con frenada fuerte al final (exponencial): rápido al principio y se asienta en el valor.
  const x0 = e.crece > 0 ? Math.min(1, Math.max(0, (t - e.desde) / e.crece)) : 1;
  const avance = x0 >= 1 ? 1 : 1 - Math.pow(2, -10 * x0);
  const texto = textoCifra(e, e.valor * avance);
  const {tam, anchoNum, lineasEtq, pad, W, H, x, y: yPedido, fuente} = geometriaCifra(ctx, w, h, u, e, globo);
  // Zona segura: sin pisar títulos, el panel de la vista espacial ni la fuente; si no cabe, no se pinta.
  const sitio = colocarEnZonaSegura('cifra', [x, yPedido, x + W, yPedido + H], w, h, {margen: 12 * u, clave: e.id, t});
  if (!sitio) return;
  const y = sitio[1];
  if (op > 0.3) anotarTexto({tipo: 'cifra', texto: `${textoCifra(e, e.valor)} ${e.etiqueta ?? ''}`.trim(), caja: [x, y, x + W, y + H], px: tam / u}, w);
  // La otra medida (primera línea de la etiqueta) cuenta con la cifra grande: las dos dicen lo mismo en cada fotograma.
  const otraFinal = segundaCifra(e);
  if (otraFinal && lineasEtq[0] === otraFinal && avance < 1) lineasEtq[0] = segundaCifra(e, e.valor * avance) ?? otraFinal;
  ctx.save();
  // Como la leyenda y el título: lo que quede debajo va al informe y los vecinos y ciudades tapados no se pintan.
  if (op >= 0.6) rotulosBajo(w, [x, y, x + W, y + H], 'la cifra', t);
  ctx.globalAlpha = Math.min(1, op * 1.4);
  ctx.translate(0, (1 - k) * 30 * u);
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 26 * u;
  ctx.shadowOffsetY = 10 * u;
  ctx.fillStyle = pl.fondo;
  ctx.fillRect(x, y, W, H);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = pl.filo;
  ctx.lineWidth = Math.max(1, u);
  ctx.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
  ctx.fillStyle = e.color;
  ctx.fillRect(x, y, 8 * u, H);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${Math.round(tam)}px ${TITULAR}`;
  ctx.fillStyle = papel ? pl.texto : '#FFFFFF';
  ctx.fillText(texto, x + pad + anchoNum, y + pad * 0.7);
  if (lineasEtq.length) {
    ctx.textAlign = 'left';
    ctx.font = `500 ${Math.round(26 * u)}px ${SANS}`;
    ctx.letterSpacing = `${3 * u}px`;
    ctx.fillStyle = papel ? pl.texto2 : LG.ORO;
    lineasEtq.forEach((l, i) => ctx.fillText(l, x + pad, y + pad * 0.7 + tam * 1.08 + i * 34 * u));
    ctx.letterSpacing = '0px';
  }
  if (fuente) {
    ctx.textAlign = 'left';
    ctx.font = `500 ${Math.round(18 * u)}px ${SANS}`;
    ctx.fillStyle = papel ? '#6E6556' : 'rgba(243,236,224,0.55)';
    ctx.fillText(fuente, x + pad, y + H - pad * 0.5 - 20 * u, W - 2 * pad);
  }
  ctx.restore();
};

/** Leyenda viva de «Coberturas del suelo»: solo las clases que ocupan algo del encuadre, de mayor a menor. */
const pintarLeyendaCoberturas = (ctx: CanvasRenderingContext2D, u: number, vis: Map<number, number>,
  abajo: number, w = 0, h = 0, rotulosEn?: ApoyoOverlay['rotulosEn']): [number, number, number, number] | null => {
  const filas = [...vis].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => CLASES_COBERTURA[k]).filter(Boolean)
    .map((c) => ({...c, nombre: idiomaVideo === 'en' ? c.nombre_en : c.nombre}));
  if (!filas.length) return null;
  ctx.save();
  const fs = Math.round(19 * u);
  ctx.font = `600 ${fs}px ${SANS}`;
  const lh = 30 * u;
  const anchoTexto = Math.max(...filas.map((f) => ctx.measureText(f.nombre).width));
  const W = anchoTexto + 64 * u;
  const H = filas.length * lh + 22 * u;
  const x = 36 * u;
  // Nunca encima de un rótulo del mapa («Cali» bajo la leyenda en 9:16, 20-10): sube a saltos hasta un hueco libre
  // (con aire alrededor); si no hay ninguno, se queda en su sitio.
  let y = abajo - H;
  if (rotulosEn && w && h) {
    const m = 10 * u;
    const libre = (yy: number) => !rotulosEn((x - m) / w, (yy - m) / h, (x + W + m) / w, (yy + H + m) / h);
    for (let k = 0; k <= 12 && !libre(y); k++) {
      const yy = abajo - H - k * 30 * u;
      if (yy < h * 0.2) break;
      if (libre(yy)) { y = yy; break; }
    }
  }
  ctx.fillStyle = LG.tinta(0.72);
  ctx.beginPath();
  ctx.roundRect(x, y, W, H, 10 * u);
  ctx.fill();
  ctx.textBaseline = 'middle';
  filas.forEach((f, i) => {
    const cy = y + 11 * u + lh * (i + 0.5);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.roundRect(x + 16 * u, cy - 9 * u, 22 * u, 18 * u, 4 * u);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1 * u;
    ctx.stroke();
    ctx.fillStyle = '#F4F1EA';
    ctx.fillText(f.nombre, x + 48 * u, cy + 1 * u);
  });
  ctx.restore();
  return [x - 6 * u, y - 6 * u, x + W + 6 * u, y + H + 6 * u];
};
