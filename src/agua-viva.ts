// Agua viva del estilo «Hiperreal» (docs/MAPA-HIPERREAL.md, paso 2): capa WebGL propia de MapLibre (CustomLayerInterface)
// encima del mar coloreado por GEBCO (capa 'mar-profundidad', color-relief). Técnica de three.js Water2 /
// webgl_water_flowmap: dos normal maps que se desplazan a lo largo de un flujo en dos fases que se funden; aquí sin reloj
// interno: el tiempo es SIEMPRE el del vídeo (fotograma/fps) que fija fijarAgua(map, t), así el mismo fotograma da los
// mismos píxeles en el editor, en la vista previa y en el render.
//
// - Profundidad: la misma tesela GEBCO que ya subió la capa 'mar-profundidad' (tile.demTexture): sin una segunda copia.
// - Escala coherente con el zoom: el dibujo de las olas se ancla al mundo en dos octavas que se funden según el zoom
//   (no «nada» al acercar la cámara) y su movimiento y relieve se apagan a escala continental: desde el espacio el mar es
//   un espejo en calma, no un time-lapse.
// - Luz: el sol del relieve (acimut 315°, del noroeste, como hillshade-illumination-direction) a 38° de altura; reflejo
//   especular Blinn–Phong (brillo ancho + destellos) y Fresnel del cielo según el ángulo de la cámara.
// - Espuma suave en la orilla (0–14 m de profundidad) y casi transparente sobre la plataforma continental: deja ver los
//   bajos de la imagen de debajo.
// Normal maps propios (procedurales, deterministas, sin texturas de terceros).
import type {CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre} from 'maplibre-gl';

export const ID_AGUA = 'agua-viva';
export const FUENTE_GEBCO = 'gebco';

/** Sol del relieve (mismo acimut que el hillshade de los estilos) y su altura sobre el horizonte. */
export const SOL = {acimut: 315, altura: 38};

const VERT = (prelude: string, define: string) => `#version 300 es
${prelude}
${define}
precision highp float;
in vec2 a_pos;
uniform vec2 u_dimension;
uniform vec3 u_mundo;    // origen de la tesela y su tamaño en Mercator × 1024 (variación de color a escala geográfica)
uniform vec4 u_org;      // origen del dibujo de las dos octavas (fract, en unidades de dibujo)
uniform vec2 u_esc;      // tamaño de la tesela en unidades de dibujo de cada octava
out vec2 v_dem;
out vec4 v_uv;
out vec2 v_m;
void main() {
  gl_Position = projectTile(a_pos, a_pos);
  vec2 t = clamp(a_pos / 8192.0, 0.0, 1.0);
  // Igual que la capa color-relief de MapLibre (mismo muestreo de la tesela con borde).
  float scale = (u_dimension.x - 4.0) / u_dimension.x;
  v_dem = t * scale + 2.0 / u_dimension;
  v_uv = vec4(u_org.xy + t * u_esc.x, u_org.zw + t * u_esc.y);
  v_m = u_mundo.xy + t * u_mundo.z;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v_dem;
in vec4 v_uv;
in vec2 v_m;
uniform sampler2D u_image;
uniform sampler2D u_n0;
uniform sampler2D u_n1;
uniform vec4 u_unpack;
uniform vec2 u_dimension;
uniform float u_t;
uniform float u_mezcla;    // peso de la octava gruesa (0 = fina)
uniform float u_vida;      // 0 a escala continental … 1 de cerca
uniform vec3 u_sol;
uniform vec3 u_cam;        // hacia la cámara, en el marco Mercator (x este, y sur, z arriba)
uniform vec3 u_der;
uniform vec3 u_arr;
uniform vec2 u_tanfov;
uniform vec2 u_res;
uniform float u_opacidad;
uniform float u_zoom;
uniform float u_carta;   // 1 = mar de cartografía (estilos gráficos): isobatas finas y tono de imprenta, sin olas
uniform float u_ciudad;  // 0 hasta z10 … 1 desde z11,5: solo mar hondo (la máscara GEBCO es gruesa en la orilla)
out vec4 fragColor;

float alto(vec2 c) {
  vec4 d = texture(u_image, c) * 255.0;
  d.a = -1.0;
  return dot(d, u_unpack);
}

// Ruido de valor (no periódico): rompe la rejilla de las normal maps que se repiten (crítico del 11-11, PC del usuario:
// «baldosas» claras en cuadrícula sobre el mar a z~12). Deforma el dominio y modula la fuerza a escala de varias teselas.
float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), u.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { return 0.5 * rn(p) + 0.3 * rn(p * 2.13 + 7.1) + 0.2 * rn(p * 4.37 + 3.3); }
const mat2 GIRO = mat2(0.8, 0.6, -0.6, 0.8); // 36,87°: la segunda familia de olas no se alinea con la rejilla
// Water2: dos fases del mismo flujo que se funden (sin saltos al reiniciar el ciclo).
vec3 olas(vec2 uv0, float ciclo, vec2 flujo) {
  vec2 uv = uv0 + 0.45 * vec2(fbm(uv0 * 0.31), fbm(uv0 * 0.31 + 19.7)) - 0.225;
  float f0 = fract(u_t / ciclo);
  float f1 = fract(u_t / ciclo + 0.5);
  float w = abs(0.5 - f0) / 0.5;
  vec3 a = texture(u_n0, uv + flujo * f0).xyz * 2.0 - 1.0;
  vec3 b = texture(u_n0, uv + flujo * f1).xyz * 2.0 - 1.0;
  vec2 uv2 = GIRO * uv * 1.618 + vec2(0.31, 0.17);
  vec3 c = texture(u_n1, uv2 - flujo.yx * 0.6 * f0).xyz * 2.0 - 1.0;
  vec3 d = texture(u_n1, uv2 - flujo.yx * 0.6 * f1).xyz * 2.0 - 1.0;
  float amp = 0.55 + 0.9 * fbm(uv0 * 0.17 + 5.0);
  return (mix(a, b, w) + 0.6 * mix(c, d, w)) * amp;
}

void main() {
  float h = alto(v_dem);
  float mar = smoothstep(0.6, -1.6, h);
  if (mar <= 0.0) discard;
  float prof = max(-h, 0.0);
  // Lejos de la orilla (≥ 12–30 m de fondo, a cientos de metros de la costa incluso con la máscara gruesa de GEBCO) el agua
  // cubre también a escala de ciudad hasta z15,5–17 (12-11, crítico t=27,5: el golfo de Urabá, de 20–50 m, quedaba con la
  // foto cruda desde z11,5 y se veían los rectángulos de teselas de otro brillo). La orilla fina sigue con src/costa-viva.ts.
  float lejosOrilla = smoothstep(12.0, 30.0, prof) * (1.0 - smoothstep(15.5, 17.0, u_zoom));
  float cerca = mix(1.0, max(smoothstep(25.0, 120.0, prof), lejosOrilla), u_ciudad);

  if (u_carta > 0.5) {
    // Mar de atlas impreso (referentes: National Geographic / Times Atlas, láminas de batimetría): el color lo pone el
    // degradado GEBCO de debajo; aquí solo isobatas finas (200, 1000 y cada 1000 m) y un moteado de tinta muy suave,
    // ancho y NO periódico (ruido de valor girado y anclado al mundo), más el grano del papel. Ni olas ni trama.
    float lin = 0.0;
    for (int i = 0; i < 3; i++) {
      float paso = i == 0 ? 1000.0 : i == 1 ? 200.0 : 50.0;
      float f = prof / paso;
      float d = abs(fract(f - 0.5) - 0.5) / max(fwidth(f), 1e-5);
      float peso = i == 0 ? 0.30 : i == 1 ? 0.20 * (1.0 - smoothstep(150.0, 400.0, prof)) : 0.12 * (1.0 - smoothstep(40.0, 160.0, prof));
      // Isobata que se apiña (talud muy empinado a este zoom): se apaga antes de volverse una mancha de rayas.
      peso *= 1.0 - smoothstep(0.08, 0.35, fwidth(f));
      lin = max(lin, (1.0 - smoothstep(0.35, 1.1, d)) * peso * step(paso * 0.5, prof));
    }
    vec2 w0 = mix(v_uv.xy, v_uv.zw, u_mezcla);
    float mot = fbm(GIRO * w0 * 0.9 + 3.1) - 0.5;
    // Nube del papel a media escala (dos octavas giradas y a escalas no conmensurables: sin rejilla) + grano por píxel.
    float nube = fbm(mat2(0.6, -0.8, 0.8, 0.6) * w0 * 6.37 + 11.3) - 0.5;
    float grano = hsh(floor(gl_FragCoord.xy)) - 0.5;
    float tono = mot * 0.06 + nube * 0.03 + grano * 0.02;
    vec4 tinta = vec4(vec3(0.08, 0.20, 0.30) * lin, lin);
    vec4 luz = tono > 0.0 ? vec4(vec3(0.98, 0.98, 0.95) * tono, tono) : vec4(0.0, 0.0, 0.0, -tono);
    // A escala de ciudad la máscara de GEBCO (~450 m) no casa con el muelle: su borde dibujaba una franja con lóbulos
    // junto al Vieux-Port (crítico 12-11). Ahí el mar de carta es la tinta lisa del plano, como en un atlas impreso.
    fragColor = (tinta + luz * (1.0 - lin)) * mar * u_opacidad * (1.0 - u_ciudad);
    return;
  }

  // Dos octavas ancladas al mundo, fundidas según el zoom.
  vec2 flujo = vec2(0.10, -0.06) * (0.12 + 0.88 * u_vida);
  float ciclo = mix(10.0, 6.0, u_vida);
  vec3 nf = olas(v_uv.xy, ciclo, flujo);
  vec3 ng = olas(v_uv.zw, ciclo, flujo);
  vec3 nn = mix(nf, ng, u_mezcla);
  // Aguas someras: oleaje más corto y algo más marcado; mar abierto: más largo y suave.
  float fuerza = mix(0.08, 0.34, u_vida) * (1.0 + 0.6 * u_ciudad) * mix(1.15, 1.0, smoothstep(5.0, 60.0, prof));
  vec3 N = normalize(vec3(nn.xy * fuerza, 1.0));

  // Dirección a la cámara en este píxel (cámara de perspectiva de MapLibre).
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  vec3 rayo = normalize(-u_cam + u_der * ndc.x * u_tanfov.x + u_arr * ndc.y * u_tanfov.y);
  vec3 V = -rayo;
  vec3 L = u_sol;
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float nv = max(dot(N, V), 0.0);

  // Reflejo del sol: lóbulo ancho (brillo del mar) + destellos finos (solo cuando las olas se ven).
  vec3 colSol = vec3(1.0, 0.95, 0.84);
  float esp = 0.09 * pow(nh, 80.0) + (0.22 * u_vida + 0.04) * pow(nh, 900.0);
  // Estela del sol (sunglint de satélite): lóbulo ancho con la rugosidad de las olas que no se resuelven en pantalla
  // (Cox–Munk: pendiente cuadrática media ~0,02–0,04 con viento moderado). De lejos es una mancha de brillo amplia y
  // difusa; de cerca se rompe en destellos (el término fino de arriba). Solo con el sol sobre el horizonte.
  float s2 = mix(0.06, 0.025, u_vida);
  float ct = max(nh, 1e-3);
  float tan2 = (1.0 - ct * ct) / (ct * ct);
  float glint = exp(-tan2 / s2) / (3.14159 * s2 * ct * ct * ct * ct) * step(0.0, L.z);
  esp += 0.035 * glint;
  // Fresnel (Schlick, agua n = 1,33) con el cielo de la bruma de mapa.
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  // Cielo reflejado con su degradado (horizonte claro, cenit más azul): la pendiente de cada ola cambia lo que refleja,
  // y eso es lo que dibuja el oleaje en una foto aérea (referentes: fotos aéreas de mar abierto, NOAA / USGS).
  vec3 R = reflect(rayo, N);
  vec3 cielo = mix(vec3(0.80, 0.86, 0.92), vec3(0.30, 0.45, 0.66), smoothstep(0.0, 0.9, R.z));
  // Relieve de las olas: la cara a la sombra del sol, un pelo más oscura (refuerza la dirección de la luz).
  float sombra = clamp(0.5 - 0.5 * dot(N.xy, L.xy) * 3.0, 0.0, 1.0) * 0.10 * (0.25 + 0.75 * u_vida);

  // Espuma de orilla: banda somera con el dibujo de las olas (no una línea), solo de cerca.
  float espumaZ = smoothstep(4.5, 7.5, u_zoom);
  float banda = 1.0 - smoothstep(1.5, 8.0, prof);
  float dibujo = smoothstep(0.15, 0.85, 0.5 + 0.5 * (nf.x * 0.7 + nf.y * 0.5));
  float espuma = banda * banda * (0.35 + 0.65 * dibujo) * espumaZ * 0.35;

  // Transparencia sobre la plataforma: menos capa de luz donde el agua es somera (deja ver el fondo de debajo).
  float cubre = mix(0.55, 1.0, smoothstep(20.0, 200.0, prof));
  // Cuerpo del agua (luz que sale del mar, no reflejada): turquesa en someras → azul petróleo de mar abierto
  // (referente: foto de mar abierto, RGB medio ≈ 19,68,97; Sentinel-2 en océano 15–30, 45–70, 70–100) con variación de
  // gran escala (remolinos, plancton, viento: ~10–60 km) anclada a la geografía, que es lo que se ve de lejos en satélite.
  float gran = fbm(v_m * 26.0) - 0.5;
  float med = fbm(GIRO * v_m * 110.0 + 4.7) - 0.5;
  // Mesoescala (12-11, barrido global: Pacífico hiperreal liso al 83 % a z10–17). En Sentinel-2 / Esri el mar abierto a
  // 10–150 m por píxel no es un azul plano: remolinos y manchas de plancton de 5–40 km y vetas de viento («slicks») de
  // 1–5 km, alargadas con el viento. v_m va en Mercator × 1024 (1 unidad ≈ 39 km en el ecuador). Ruido de valor, no
  // periódico: nada de trama repetida.
  float meso = fbm(v_m * 1.3 + 2.1) - 0.5;
  vec2 vv = mat2(0.94, 0.34, -0.34, 0.94) * v_m; // vetas giradas ~20° hacia el viento del noroeste
  float veta = fbm(vec2(vv.x * 6.0, vv.y * 22.0) + 8.3) - 0.5;
  float hondoVar = 0.32 * gran + 0.12 * med + 0.22 * meso + 0.16 * veta * smoothstep(7.0, 10.0, u_zoom) * (1.0 - smoothstep(12.0, 14.0, u_zoom));
  vec3 hondo = vec3(0.065, 0.255, 0.37) * (1.0 + hondoVar) + vec3(-0.01, 0.02, 0.0) * (gran + meso);
  vec3 somero = vec3(0.12, 0.50, 0.55);
  vec3 cuerpo = mix(somero, hondo, smoothstep(8.0, 160.0, prof));
  // En mar profundo la foto no aporta nada (azul uniforme con rayas de detector de Sentinel-2, que se leían como líneas
  // horizontales a z14): el cuerpo del agua la cubre más.
  float aCuerpo = 0.62 * smoothstep(3.0, 40.0, prof) + 0.26 * smoothstep(300.0, 2500.0, prof);
  // Escala regional (z < 11): la foto del mar somero (golfo de Urabá, 20–60 m) no aporta detalle y sí costuras de
  // teselas con otro brillo (render del PC del usuario 12-11: rectángulos oscuros sobre el golfo de t10 a t24). Desde
  // ~8 m de fondo el cuerpo del agua cubre el 80 %; la orilla (< 6 m) sigue con la foto y la costa viva.
  // Hasta z14,5 entero y hasta z16,5 en rampa (12-11, crítico de vídeo t=28: a z~12 el cuerpo cubría solo el ~40 % y
  // los rectángulos de teselas de otro brillo seguían sobre el golfo; Sentinel-2 da 10 m/px, nada que ganar a esa escala).
  float regional = 1.0 - smoothstep(14.5, 16.5, u_zoom);
  aCuerpo = max(aCuerpo, 0.85 * smoothstep(6.0, 30.0, prof) * regional);
  // Relieve del oleaje visto desde arriba: con la cámara casi vertical el Fresnel es ~2 % y el cielo reflejado apenas
  // cambia, así que el oleaje desaparecía en la mitad cercana del cuadro. En fotos aéreas de mar abierto (NOAA, USGS) la
  // cara de la ola que mira al sol sale más clara y la contraria más oscura: se modula el cuerpo con la pendiente hacia
  // el sol. Solo cuando las olas tienen tamaño real en pantalla (z ≥ 11; a z10 una ola de 300 px serían 45 km).
  float relieve = clamp(dot(nn.xy, normalize(L.xy + vec2(1e-4))) * fuerza * 0.9, -0.10, 0.10) * smoothstep(10.5, 13.0, u_zoom);
  cuerpo *= 1.0 + relieve;
  vec3 suma = cuerpo * aCuerpo * (1.0 - F) + colSol * esp + cielo * F * 0.8 * cubre + vec3(0.93, 0.96, 0.97) * espuma;
  float a = clamp(aCuerpo * (1.0 - F) + sombra * cubre + F * 0.7 * cubre + espuma, 0.0, 1.0);
  // Sólo mar abierto y sólo de cerca: sobre la plataforma manda la foto, y a escala de región las olas (invisibles desde
  // cientos de km) dibujaban vetas blancas en diagonal (referente EOX, 10-11).
  // En las someras, una capa tenue de oleaje y cielo (35 %): tapa los bloques de compresión de la foto en el agua lisa
  // del golfo (crítico 11-11, PC t=0) sin esconder el fondo turbio real.
  float abierto = max(max(smoothstep(120.0, 600.0, prof), 0.35 * smoothstep(2.0, 15.0, prof)),
                      0.9 * smoothstep(6.0, 30.0, prof) * regional) * smoothstep(3.5, 5.0, u_zoom); // desde escala continental: el color del cuerpo del agua y la estela del sol se ven ya a z4–6 (crítico 12-11)
  // A escala de ciudad, solo lejos de la orilla (≥ ~25–120 m de fondo): la costa fina la pone src/costa-viva.ts.
  abierto *= cerca;
  fragColor = vec4(suma, a) * mar * u_opacidad * abierto;
}`;

/** Normal map tileable de 256² a partir de una suma de ondas con vectores enteros (se repite sin costuras). Determinista. */
const normalMap = (semilla: number, ondas: number, kMax: number): Uint8Array => {
  const T = 256;
  let s = semilla >>> 0;
  const azar = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lista: [number, number, number, number][] = [];
  for (let i = 0; i < ondas; i++) {
    // Direcciones en torno al viento dominante (del noroeste), con dispersión: mar de viento, no rejilla.
    const ang = -0.6 + (azar() - 0.5) * 2.2;
    const k = 2 + Math.floor(Math.pow(azar(), 1.6) * kMax);
    const kx = Math.round(Math.cos(ang) * k), ky = Math.round(Math.sin(ang) * k);
    if (!kx && !ky) continue;
    const amp = 1 / Math.pow(Math.hypot(kx, ky), 1.35);
    lista.push([kx, ky, amp, azar() * Math.PI * 2]);
  }
  const dx = new Float32Array(T * T), dy = new Float32Array(T * T);
  let max = 1e-6;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let gx = 0, gy = 0;
    for (const [kx, ky, a, f] of lista) {
      const fase = (2 * Math.PI * (kx * x + ky * y)) / T + f;
      // Cresta algo picuda (onda trocoidal aproximada): derivada de a·(sin + 0,25·sin 2θ).
      const d = a * (Math.cos(fase) + 0.5 * Math.cos(2 * fase));
      gx += d * kx;
      gy += d * ky;
    }
    const i = y * T + x;
    dx[i] = gx;
    dy[i] = gy;
    max = Math.max(max, Math.abs(gx), Math.abs(gy));
  }
  const px = new Uint8Array(T * T * 4);
  for (let i = 0; i < T * T; i++) {
    const nx = -dx[i] / max, ny = -dy[i] / max;
    const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
    px[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
    px[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    px[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    px[i * 4 + 3] = 255;
  }
  return px;
};

/** Malla de tesela 0..8192 de 32×32 celdas (se curva bien en el globo). */
const malla = () => {
  const n = 32, v: number[] = [], i: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push((x / n) * 8192, (y / n) * 8192);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
    i.push(a, c, b, b, c, d);
  }
  return {v: new Int16Array(v), i: new Uint16Array(i)};
};

type TeselaDem = {dem?: {stride: number; getUnpackVector(): number[]; getPixels?: () => unknown; data?: unknown}; demTexture?: {texture: WebGLTexture} | null};
type TexturaMl = {texture: WebGLTexture; update(img: unknown, o: {premultiply: boolean}): void; bind(filtro: number, envoltura: number): void};
type PintorMl = {context?: unknown; emptyTexture?: object; getTileTexture?(stride: number): TexturaMl | null | undefined};
/** Sube la textura de profundidad de una tesela GEBCO con la clase Texture del propio pintor de MapLibre. */
const subirDem = (map: unknown, gl: WebGL2RenderingContext, tile: TeselaDem) => {
  const pintor = (map as {painter?: PintorMl}).painter;
  const Textura = pintor?.emptyTexture?.constructor as (new (ctx: unknown, img: unknown, formato: number, o: {premultiply: boolean}) => TexturaMl) | undefined;
  const px = tile.dem?.getPixels?.();
  if (!pintor || !Textura || !px || !tile.dem) return;
  const reciclada = pintor.getTileTexture?.(tile.dem.stride);
  if (reciclada) reciclada.update(px, {premultiply: false});
  const t = reciclada ?? new Textura(pintor.context, px, gl.RGBA, {premultiply: false});
  t.bind(gl.LINEAR, gl.CLAMP_TO_EDGE);
  tile.demTexture = t;
};
type GestorTeselas = {getVisibleCoordinates(): Array<{wrap: number; overscaledZ: number; canonical: {x: number; y: number; z: number}}>;
  getTile(c: unknown): TeselaDem | undefined};

/** Tamaño de pantalla (px CSS) de una repetición del dibujo de las olas. */
const PX_DIBUJO = 300;

export class CapaAgua implements CustomLayerInterface {
  id = ID_AGUA;
  type = 'custom' as const;
  renderingMode = '2d' as const;
  /** Tiempo del vídeo (s): solo cambia con fijarAgua. */
  t = 0;
  /** Sol del mapa (azimut desde el norte y elevación, en grados): el reflejo especular sale de aquí. */
  sol?: {azimut: number; elevacion: number};
  opacidad = 1;
  /** Mar de cartografía (estilos gráficos) en vez de agua fotorrealista. */
  carta = false;
  private map?: MapLibre;
  private progs = new Map<string, {p: WebGLProgram; u: Record<string, WebGLUniformLocation | null>}>();
  private vbo?: WebGLBuffer;
  private ibo?: WebGLBuffer;
  private nInd = 0;
  private tex: WebGLTexture[] = [];

  onAdd(map: MapLibre, gl: WebGL2RenderingContext) {
    this.map = map;
    const m = malla();
    this.nInd = m.i.length;
    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    this.ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
    // Dos normal maps distintos (como Water_1_M_Normal y Water_2_M_Normal de three.js), con mipmaps: a zoom bajo se
    // promedian a plano en vez de centellear.
    for (const [semilla, ondas, kMax] of [[20251108, 48, 22], [77031, 40, 34]] as const) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, normalMap(semilla, ondas, kMax));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      this.tex.push(t);
    }
  }

  onRemove(_map: MapLibre, gl: WebGL2RenderingContext) {
    for (const {p} of this.progs.values()) gl.deleteProgram(p);
    this.progs.clear();
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);
    for (const t of this.tex) gl.deleteTexture(t);
    this.tex = [];
  }

  private programa(gl: WebGL2RenderingContext, sd: CustomRenderMethodInput['shaderData']) {
    const ya = this.progs.get(sd.variantName);
    if (ya) return ya;
    const sh = (tipo: number, src: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`agua-viva: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT(sd.vertexShaderPrelude, sd.define)));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(p, 0, 'a_pos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`agua-viva: ${gl.getProgramInfoLog(p)}`);
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of ['u_projection_matrix', 'u_projection_tile_mercator_coords', 'u_projection_clipping_plane',
      'u_projection_transition', 'u_projection_fallback_matrix', 'u_dimension', 'u_org', 'u_esc', 'u_image', 'u_n0', 'u_n1',
      'u_unpack', 'u_t', 'u_mezcla', 'u_vida', 'u_sol', 'u_cam', 'u_der', 'u_arr', 'u_tanfov', 'u_res', 'u_opacidad', 'u_zoom', 'u_ciudad', 'u_carta', 'u_mundo']) {
      u[n] = gl.getUniformLocation(p, n);
    }
    const r = {p, u};
    this.progs.set(sd.variantName, r);
    return r;
  }

  render(gl: WebGL2RenderingContext, o: CustomRenderMethodInput) {
    const map = this.map;
    const gestor = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_GEBCO];
    if (!map || !gestor || this.opacidad <= 0) return;
    const coords = gestor.getVisibleCoordinates().slice().sort((a, b) => a.overscaledZ - b.overscaledZ);
    if (!coords.length) return;
    const {p, u} = this.programa(gl, o.shaderData);
    gl.useProgram(p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Con prueba de profundidad: el agua (a nivel del mar) queda DETRÁS del relieve de la costa. Sin ella se pintaba encima
    // del terreno y el mar se veía como una lámina elevada con borde azul grueso (crítico del 11-11, PC del usuario).
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);

    const zoom = map.getZoom();
    const vida = Math.min(1, Math.max(0, (zoom - 2.5) / 5));
    // Octavas del dibujo en unidades Mercator (0..1 = el mundo): PX_DIBUJO px de pantalla a este zoom, entre dos potencias de 2.
    const k = Math.log2(PX_DIBUJO / (512 * 2 ** zoom));
    const k0 = Math.floor(k), mezcla = k - k0;
    const s0 = 2 ** k0, s1 = 2 ** (k0 + 1);
    // Cámara: hacia el ojo, derecha y arriba de la pantalla en el marco Mercator (x este, y sur, z arriba).
    const b = (map.getBearing() * Math.PI) / 180, pt = (map.getPitch() * Math.PI) / 180;
    const cam = [-Math.sin(b) * Math.sin(pt), Math.cos(b) * Math.sin(pt), Math.cos(pt)];
    const der = [Math.cos(b), Math.sin(b), 0];
    // arriba = der × (−cam)… escrito a mano: perpendicular a los dos, con z positiva.
    const f = [-cam[0], -cam[1], -cam[2]];
    const arr = [der[1] * f[2] - der[2] * f[1], der[2] * f[0] - der[0] * f[2], der[0] * f[1] - der[1] * f[0]];
    const ar = arr[2] < 0 ? arr.map((x) => -x) : arr;
    const can = gl.canvas as HTMLCanvasElement;
    const tanY = Math.tan(o.fov / 2), tanX = tanY * (can.width / Math.max(1, can.height));
    // Sol real del lugar, la fecha y la hora (src/sol-mapa.ts) si lo fijó fijarAgua; si no, el del relieve.
    const az = ((this.sol?.azimut ?? SOL.acimut) * Math.PI) / 180, al = ((this.sol?.elevacion ?? SOL.altura) * Math.PI) / 180;
    // Acimut desde el norte en el sentido de las agujas; en Mercator el norte es −y.
    const sol = [Math.sin(az) * Math.cos(al), -Math.cos(az) * Math.cos(al), Math.sin(al)];

    gl.uniform1f(u.u_t, this.t);
    gl.uniform1f(u.u_mezcla, mezcla);
    gl.uniform1f(u.u_vida, vida);
    gl.uniform3fv(u.u_sol, sol);
    gl.uniform3fv(u.u_cam, cam);
    gl.uniform3fv(u.u_der, der);
    gl.uniform3fv(u.u_arr, ar);
    gl.uniform2f(u.u_tanfov, tanX, tanY);
    gl.uniform2f(u.u_res, can.width, can.height);
    // A escala de ciudad la máscara de GEBCO (~450 m) es más gruesa que la orilla de la foto: se funde a 0 entre z 10 y
    // 11,5, como el velo del mar (src/estilos.ts, VELO_MAR_ZOOM).
    // Mar hondo sí sigue de cerca (crítico 12-11: sin él, el mar abierto a z14–17 era un azul liso o una trama repetida).
    gl.uniform1f(u.u_opacidad, this.opacidad);
    gl.uniform1f(u.u_carta, this.carta ? 1 : 0);
    gl.uniform1f(u.u_ciudad, Math.min(1, Math.max(0, (zoom - 10) / 1.5)));
    gl.uniform1f(u.u_zoom, zoom);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
    gl.uniform1i(u.u_n0, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[1]);
    gl.uniform1i(u.u_n1, 2);
    gl.uniform1i(u.u_image, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo!);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.SHORT, false, 4, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo!);

    let unpack: number[] | null = null;
    for (const c of coords) {
      const tile = gestor.getTile(c);
      // La textura de profundidad la sube MapLibre solo al DIBUJAR 'mar-profundidad' o 'mar-relieve', y las dos se apagan
      // desde z10,5–11,5 (opacidad 0): las teselas que cargaban a ese zoom se quedaban sin textura y el agua se saltaba
      // su rectángulo entero (crítico 12-11, t=27,5: mosaico de bloques con y sin agua sobre el golfo de Urabá). Si
      // falta, se sube aquí con las mismas piezas de MapLibre (Texture del pintor), igual que hace su terreno.
      if (tile?.dem && !tile.demTexture) subirDem(map, gl, tile);
      const tex = tile?.demTexture?.texture;
      if (!tile?.dem || !tex) continue;
      if (!unpack) {
        unpack = tile.dem.getUnpackVector();
        gl.uniform4fv(u.u_unpack, unpack);
      }
      const {x, y, z} = c.canonical;
      const n = 2 ** z;
      // Origen del dibujo en doble precisión (fract): sin pérdida de detalle a zoom alto.
      const ox = (x / n + c.wrap), oy = y / n;
      const fr = (v: number) => v - Math.floor(v);
      gl.uniform4f(u.u_org, fr(ox / s0), fr(oy / s0), fr(ox / s1), fr(oy / s1));
      gl.uniform2f(u.u_esc, 1 / n / s0, 1 / n / s1);
      gl.uniform3f(u.u_mundo, (x / n) * 1024, (y / n) * 1024, 1024 / n);
      gl.uniform2f(u.u_dimension, tile.dem.stride, tile.dem.stride);
      const pd = o.getProjectionData({tileID: {wrap: c.wrap, canonical: {x, y, z}}, applyGlobeMatrix: true}) as unknown as {
        mainMatrix: Float32Array; tileMercatorCoords: number[]; clippingPlane: number[]; projectionTransition: number; fallbackMatrix: Float32Array};
      gl.uniformMatrix4fv(u.u_projection_matrix, false, pd.mainMatrix);
      gl.uniform4f(u.u_projection_tile_mercator_coords, ...(pd.tileMercatorCoords as [number, number, number, number]));
      gl.uniform4f(u.u_projection_clipping_plane, ...(pd.clippingPlane as [number, number, number, number]));
      gl.uniform1f(u.u_projection_transition, pd.projectionTransition);
      gl.uniformMatrix4fv(u.u_projection_fallback_matrix, false, pd.fallbackMatrix);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Filtro lineal: Terrarium con B = 0 es lineal en R y G, así que interpolar los bytes es interpolar la altura.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.drawElements(gl.TRIANGLES, this.nInd, gl.UNSIGNED_SHORT, 0);
    }
    gl.disableVertexAttribArray(0);
  }
}

const capas = new WeakMap<MapLibre, CapaAgua>();

/**
 * Pone (o quita) el agua viva y le da el tiempo del vídeo. Se llama en cada pasada de capas (src/capas.ts) con el t del
 * fotograma: el agua no avanza sola. `antes`: id de la capa por debajo de la cual va (la primera de anotación).
 */
export const fijarAgua = (map: MapLibre, activa: boolean, t: number, sol?: {azimut: number; elevacion: number}, carta = false): void => {
  const hay = !!map.getLayer(ID_AGUA);
  const base = ['mar-relieve', 'mar-profundidad', 'mar-atlas-continuo'].filter((id) => map.getLayer(id));
  if (!activa || !map.getSource(FUENTE_GEBCO) || !base.length) {
    if (hay) map.removeLayer(ID_AGUA);
    return;
  }
  let capa = capas.get(map);
  if (!capa) {
    capa = new CapaAgua();
    capas.set(map, capa);
  }
  if (!hay) {
    // Justo encima del relieve del fondo marino (o del color del mar si no hay relieve).
    const orden = map.getStyle().layers.map((l) => l.id);
    // Carta: también encima del agua de OSM del plano de ciudad (si no, a z14–17 el mar volvía a ser un color plano).
    const bajo = carta ? [...base, 'plano-agua', 'plano-agua-seca'] : base;
    const i = Math.max(...bajo.map((id) => orden.indexOf(id)));
    map.addLayer(capa, orden[i + 1]);
  }
  const cambiaSol = !!sol && (capa.sol?.azimut !== sol.azimut || capa.sol?.elevacion !== sol.elevacion);
  if (sol) capa.sol = {azimut: sol.azimut, elevacion: sol.elevacion};
  const cambiaModo = capa.carta !== carta;
  if (hay && cambiaModo) {
    // Cambio de estilo en caliente: se recoloca (la carta va por encima del agua del plano).
    map.removeLayer(ID_AGUA);
    capa.carta = carta;
    return fijarAgua(map, activa, t, sol, carta);
  }
  capa.carta = carta;
  if (capa.t !== t || cambiaSol || cambiaModo) {
    capa.t = t;
    map.triggerRepaint();
  }
};
