// Costa viva a escala de ciudad y despegue (z 10,5–16), en TODOS los estilos: capa WebGL propia de MapLibre encima del
// agua (foto, plano de ciudad o vectorial) y debajo de los rótulos. Lee la distancia a la orilla REAL (mar de OSM,
// servidor/costa-teselas.mjs, /costa/{z}/{x}/{y}.png) en vez del borde de GEBCO (~450 m, bordes rectos):
//  1. Espuma de rompiente: líneas de cresta que avanzan hacia la orilla con el tiempo del VÍDEO (fijarCosta(map, …, t)),
//     rotas por ruido anclado al mundo, más la lengua de resaca pegada a la arena; de lejos (un píxel > 1/4 de la
//     separación entre olas) se promedia en una franja blanca suave, nunca en rayas que parpadean.
//  2. Someras→profundas continua: en los estilos foto, la foto se MULTIPLICA (conserva su color real) — un pelo más clara
//     y turquesa junto a la orilla, más honda mar adentro —; en los gráficos, una tinta más clara del mar del estilo
//     que se funde con él.
//  3. Brillo del sol sobre el agua con el sol del mapa (src/sol-mapa.ts) y la cámara real: reflejo ancho y destellos de
//     ondas pequeñas.
//  4. Arena mojada: franja oscura y algo fría en tierra junto a la orilla, más ancha y marcada en las playas (OSM sand).
// Límite conocido: la orilla es la de OSM actual; si la foto (EOX 2016) muestra otra línea de agua (Boca Chica: ~10 px a
// z13,6 por erosión y cambio de la playa), la espuma sigue a OSM. Pendiente: alinearla con el agua detectada en la foto.
// Determinista: el mismo fotograma da los mismos píxeles (sin reloj interno ni azar).
import type {CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre} from 'maplibre-gl';
import {GLSL_RECORTES, muestreadorDatos, recortesTeselas, soltarMuestreadores} from './teselas-solape';
import {pesoAguaCalle} from './agua-viva';

export const ID_COSTA = 'costa-viva';
export const FUENTE_COSTA = 'costa';
const ID_DATOS = 'costa-datos';
/** Zoom en el que empieza a verse (sube hasta plena en ZOOM_COSTA + 1). */
export const ZOOM_COSTA = 10.5;
/** Distancia a la que satura la codificación del servidor (servidor/costa-teselas.mjs, COSTA_D). */
const COSTA_D = 3000;
const ESTILOS_FOTO_COSTA = ['hiperreal', 'satelite'];

const VERT = (prelude: string, define: string) => `#version 300 es
${prelude}
${define}
precision highp float;
in vec2 a_pos;
uniform vec4 u_org;      // origen de la tesela en metros (módulo 4096) y tamaño de la tesela en metros
out vec2 v_uv;
out vec2 v_q;
void main() {
  gl_Position = projectTile(a_pos, a_pos);
  v_uv = clamp(a_pos / 8192.0, 0.0, 1.0);
  v_q = u_org.xy + v_uv * u_org.zw;
}`;

const FRAG = `#version 300 es
precision highp float;
// Factor que oscurece la foto en dársenas (scripts/prueba-mar-osm-ciudad.mjs lo lee de aquí y lo mide contra la ortofoto).
const vec3 DARSENA_OSCURA = vec3(0.68, 0.70, 0.70);
in vec2 v_uv;
in vec2 v_q;
uniform sampler2D u_costa;
uniform float u_paso;      // 0 = multiplicar (profundidad, arena mojada), 1 = encima (espuma, brillo, tintas)
uniform float u_foto;
uniform float u_tinta;    // peso de la tinta somera y del filete de rompiente de los estilos gráficos (Tierra la cede a escala de calle: pesoAguaCalle)
uniform float u_t;
uniform float u_op;
uniform vec3 u_mar;        // color del mar del estilo (lineal 0..1, sRGB)
uniform vec3 u_sol;
uniform vec3 u_cam;
uniform vec3 u_der;
uniform vec3 u_arr;
uniform vec2 u_tanfov;
uniform vec2 u_res;
uniform float u_calidez;
uniform float u_diag;      // diagnóstico (window.eeCostaDiag): pinta la tesela
out vec4 fragColor;
${GLSL_RECORTES}

float h21(vec2 c) { c = mod(c, 512.0); return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
// Ruido anclado al mundo (metros) con periodo 4096 m en las celdas de 8 m: sin costuras entre teselas.
float fbm(vec2 q, float esc) {
  float s = 0.0, a = 0.5;
  for (int k = 0; k < 4; k++) { s += a * ruido(q / esc); q = q * 2.0 + vec2(13.0, 7.0) * esc; a *= 0.5; }
  return s;
}

void main() {
  // Derivada antes de cualquier discard y dato con textureLod (16-11, src/agua-viva.ts y scripts/prueba-agua-gpu.mjs):
  // nada de lo que se lee depende del estado de la textura, de las derivadas tras un discard ni de la GPU.
  vec2 dq = fwidth(v_q);
  if (recortado(v_uv)) discard;   // lo pinta una tesela de más detalle (src/teselas-solape.ts)
  vec4 c = textureLod(u_costa, v_uv, 0.0);
  if (u_diag > 0.5) { if (u_paso > 0.5) fragColor = vec4(c.g < 0.002 ? vec3(1.0, 0.0, 1.0) : vec3(0.0, c.r, 0.0), 1.0); else fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  if (c.g < 0.002) discard;            // tesela sin costa de mar cerca
  // Exposición al mar abierto (servidor: G): 0 dársena, canal o río mapeado como mar … 1 costa abierta.
  float expo = smoothstep(0.30, 0.85, c.g);
  float s = (c.r * 255.0 - 128.0) / 127.0;
  float d = sign(s) * s * s * ${COSTA_D.toFixed(1)};    // + mar, − tierra (m)
  float playa = c.b;
  float pxm = max(length(dq), 1e-3);  // metros por píxel de pantalla
  float dAA = max(pxm, 0.5);
  float mar = smoothstep(-0.5 * dAA, 0.5 * dAA, d);

  // Profundidad aparente (m de distancia a la orilla → 0 somera … 1 honda).
  float k = 1.0 - exp(-max(d, 0.0) / 420.0);

  if (u_paso < 0.5) {
    // ── Multiplicar la foto ──
    vec3 f = vec3(1.0);
    if (u_foto > 0.5) {
      // Somera: algo más clara y turquesa (fondo de arena bajo poca agua); honda: más oscura y azul, sin cambiar de tono.
      // Solo en costa abierta (fondo de arena); en dársenas y junto a muelles la foto se queda como está, sin halo.
      // Rampa larga y suave con la distancia (sin manchas: la exposición solo modula, ya llega suavizada del servidor).
      vec3 somera = mix(vec3(1.0), vec3(1.07, 1.11, 1.07), mix(0.5, 1.0, expo) * smoothstep(0.0, 25.0, d) * (1.0 - smoothstep(40.0, 220.0, d)));
      // Más honda: un pelo más oscura y azul hasta ~600 m; mar adentro, identidad (12-11): el agua abierta la pone
      // src/agua-viva.ts, y oscurecer aquí ×0,7–0,9 apagaba el golfo de Urabá (casi negro) y dibujaba el contorno de
      // cada tesela de costa cargada o no (rectángulos de otro brillo).
      vec3 honda = mix(vec3(0.88, 0.93, 0.98), vec3(1.0), smoothstep(250.0, 650.0, d));
      vec3 agua = mix(somera, honda, smoothstep(0.0, 1.0, k));
      // Arena mojada: 0–(10…26) m tierra adentro, más ancha en playa; borde irregular (la resaca no llega igual).
      float ancho = mix(10.0, 34.0, playa) * (0.7 + 0.6 * fbm(v_q, 18.0));
      float r = clamp(-d / ancho, 0.0, 1.0);
      // Rampa suave (mojada junto al agua, seca a «ancho» m), sin trazo: es un degradado, no un contorno.
      float moj = (1.0 - r) * (1.0 - r) * (1.0 - mar) * mix(0.25, 1.0, playa) * mix(0.3, 1.0, expo);
      // Si la franja ocupa menos de ~4 px en pantalla sería un trazo oscuro, no arena mojada: se apaga.
      moj *= smoothstep(1.5, 4.0, ancho / pxm);
      vec3 mojada = vec3(0.74, 0.75, 0.79);
      f = mix(vec3(1.0), agua, mar) * mix(vec3(1.0), mojada, moj);
      // Dársenas y puertos a escala de ciudad (z ≥ ~13,5): el agua abrigada de un puerto es casi negra y verde azulada en
      // las ortofotos (Vieux Port, Esri z17: RGB medio ≈ 19, 32, 33; EOX 10 m ≈ 31, 46, 49) y aquí salía más clara que la
      // real. Se oscurece la FOTO (multiplicar), no se tapa: los pantalanes y los barcos de la foto siguen leyéndose.
      float darsena = mar * (1.0 - smoothstep(0.55, 0.95, expo)) * smoothstep(1.0, 6.0, d) * smoothstep(12.0, 4.0, pxm);
      f *= mix(vec3(1.0), DARSENA_OSCURA, darsena);
      // Rizo del agua a escala de dársena y de calle (2–6 m): la foto de 10 m sobreescalada a z16–17 era un borrón liso
      // dentro del puerto (barrido global 12-11, Vieux Port). Solo donde el rizo mide ≥ ~2 px en pantalla (si no, grano).
      float rizo = fbm(v_q + vec2(u_t * 0.7, u_t * 0.25), 2.6) - 0.5 + 0.6 * (fbm(v_q * 1.9 - vec2(u_t * 0.4, 0.0), 2.6) - 0.5);
      f *= 1.0 + 0.16 * rizo * mar * smoothstep(1.0, 2.5, 2.6 / pxm);
    }
    float a = min(1.0, min(f.r, min(f.g, f.b)));
    vec3 src = f - a;
    // Blend (DST_COLOR, SRC_ALPHA): destino · (src + a) = destino · f, f en [0, 2].
    float w = u_op;
    fragColor = vec4(mix(vec3(0.0), src, w), mix(1.0, a, w));
    return;
  }

  // ── Encima: tintas (gráficos), espuma y sol ──
  vec3 col = vec3(0.0);
  float alfa = 0.0;
  if (u_foto < 0.5) {
    // Tinta somera: el mar del estilo aclarado hacia un turquesa de su misma luminosidad, que se funde con él a ~1 km.
    float l = dot(u_mar, vec3(0.2126, 0.7152, 0.0722));
    vec3 claro = mix(u_mar, vec3(l) + vec3(-0.06, 0.05, 0.03), 0.35) + 0.16 * (1.0 - l * 0.6);
    float at = (1.0 - smoothstep(0.0, 1.0, k)) * 0.75 * mar;
    // Junto a muelles y dentro de dársenas (poca exposición al mar abierto) no hay fondo de arena somero: sin franja
    // clara pegada al muelle (crítico 12-11, Marsella atlas z17, Vieux-Port).
    at *= mix(0.15, 1.0, expo) * u_tinta;
    col = claro * at; alfa = at;
  } else {
    // Agua de dársena y de puerto a escala de calle (z ≥ 16): la foto de 10 m sobreescalada no tiene agua sino un borrón
    // gris con manchas (barrido 12-11, Vieux Port z17). Cuerpo verde azulado de puerto (ortofotos IGN del Vieux Port,
    // RGB medio ≈ 35, 62, 70) con el cielo reflejado según la pendiente de las olas cortas de 2–5 m; en mar abierto manda
    // src/agua-viva.ts y aquí solo se funde junto a la orilla.
    float cerca = smoothstep(2.4, 1.2, pxm) * mar * smoothstep(1.0, 6.0, d) * mix(1.0, 0.0, smoothstep(0.55, 0.95, expo));
    float r1 = fbm(v_q + vec2(u_t * 0.7, u_t * 0.25), 3.0), r2 = fbm(v_q * 1.7 - vec2(u_t * 0.5, 0.0), 3.0);
    // Cuerpo y cielo medidos contra la ortofoto (Esri z17 del Vieux Port, 12-11): antes cuerpo 35, 62, 70 + 6–22 % de
    // cielo con alfa 0,9 daba ≈ 54, 77, 87, el doble de claro que el puerto real, y borraba pantalanes y barcos.
    float refl = 0.03 + 0.07 * smoothstep(0.3, 0.8, r1 * 0.6 + r2 * 0.4);
    vec3 cuerpo = vec3(0.07, 0.125, 0.13), cielo = vec3(0.66, 0.72, 0.78);
    float at = 0.6 * cerca;
    col = mix(cuerpo, cielo, refl) * at; alfa = at;
    // (12-11, 2.ª vuelta) El agua de costa abierta la pinta ya src/agua-viva.ts por estas mismas teselas (pase de costa,
    // desde la orilla): sin velo aparte, que dejaba un borde visible donde empezaba el oleaje.
  }

  // Espuma de rompiente. Referente: playas del Caribe y del golfo vistas en satélite a 0,5–10 m/px (franja blanca rota,
  // más ancha en la arena y en manchas, nunca una línea de contorno) y en dron (crestas paralelas que avanzan y rompen).
  float tramo = fbm(v_q * 0.5 + vec2(u_t * 0.15, 0.0), 40.0);           // fuerza del oleaje a lo largo de la costa
  float surf = mix(22.0, 85.0, playa) * (0.55 + 0.9 * tramo);          // ancho de la zona de rompientes (m)
  float x = max(d, 0.0) / surf;                                         // 0 orilla … 1 fin de la zona de surf
  float zona = (1.0 - smoothstep(0.55, 1.0, x)) * mar;
  float jirones = fbm(v_q + vec2(u_t * 1.2, u_t * 0.4), 9.0);          // espuma rota en jirones
  // Media (de lejos): franja suave más blanca junto a la arena y rota en jirones, sin borde duro.
  float media = zona * pow(max(1.0 - x, 0.0), 1.6) *   // base ≥ 0: mar adentro x > 1 y pow(negativo) es NaN en Direct3D
    smoothstep(0.25, 0.75, jirones + 0.35 * (1.0 - x)) * (0.35 + 0.45 * tramo);
  // Crestas (de cerca): cada ~λ m, avanzan hacia la orilla (periodo 8 s); rompen donde el ruido lo dice.
  float lam = mix(12.0, 20.0, playa);
  float fase = fract(d / lam + u_t / 8.0 + (fbm(v_q, 30.0) - 0.5) * 0.8);
  float grosor = mix(0.08, 0.30, 1.0 - x);
  float cresta = smoothstep(grosor, 0.0, fase) * smoothstep(-0.02, 0.02, fase - 0.0) * zona;
  cresta *= smoothstep(0.40, 0.70, jirones + 0.3 * (1.0 - x)) * (0.5 + 0.5 * tramo);
  // Resaca: la lengua de agua blanca sube y baja ± 3 m con el oleaje; detrás, espuma vieja más gris y translúcida.
  float vaiven = 3.0 * sin(u_t * 6.2831 / 8.0 + fbm(v_q, 60.0) * 6.0);
  float lengua = exp(-abs(d - vaiven - 1.0) / 1.6) * smoothstep(0.3, 0.6, fbm(v_q * 2.0, 4.0) + 0.2) * mar;
  float ver = smoothstep(2.0, 5.0, lam / pxm);
  float espuma = mix(media, max(max(cresta, 0.85 * lengua), 0.6 * media), ver);
  // Estilos gráficos: la rompiente es un filete blanco legible (≥ 2,5 px) aunque la zona de surf mida 1–2 px. Tierra a escala
  // de calle (u_tinta, 29-11) es foto: el filete, de 11–42 m de ancho al 55–80 %, era la franja gris clara entre las rocas y
  // el mar oscuro de Nuuk z17 (el 6 % del cuadro; Bing aéreo, 0,2 %); cede con la tinta somera.
  if (u_foto < 0.5) {
    float filete = (1.0 - smoothstep(max(surf * 0.5, 1.2 * pxm), max(surf, 2.5 * pxm), d)) * mar;
    espuma = max(espuma, filete * (0.55 + 0.25 * jirones) * u_tinta);
  }
  espuma = clamp(espuma * expo, 0.0, 0.9);
  vec3 blanco = vec3(0.95, 0.97, 0.98);
  col = col * (1.0 - espuma) + blanco * espuma;
  alfa = alfa + espuma * (1.0 - alfa);

  // Brillo del sol: ondas pequeñas (normal por diferencias del ruido) + reflejo de Blinn–Phong con el sol del mapa.
  float e = max(6.0, pxm * 3.0);   // ondas nunca menores de 3 px: sin grano ni parpadeo
  vec2 qn = v_q + vec2(u_t * 0.8, u_t * 0.5);
  float n0 = fbm(qn, e), nx = fbm(qn + vec2(1.5, 0.0), e), ny = fbm(qn + vec2(0.0, 1.5), e);
  vec3 N = normalize(vec3(-(nx - n0) * 1.4, (ny - n0) * 1.4, 1.0));   // y Mercator hacia el sur
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  vec3 V = normalize(u_cam - u_der * ndc.x * u_tanfov.x - u_arr * ndc.y * u_tanfov.y);
  vec3 H = normalize(u_sol + V);
  float nh = max(dot(N, H), 0.0);
  float brillo = (0.06 * pow(nh, 60.0) + 0.55 * pow(nh, 700.0) * smoothstep(0.8, 0.25, pxm)) * smoothstep(0.0, 0.08, u_sol.z);
  // Solo junto a la orilla (≤ ~0,5–1 km): mar adentro el reflejo del sol es de src/agua-viva.ts (si no, salía doble y
  // con el contorno de las teselas de costa).
  brillo *= mar * (1.0 - espuma) * (1.0 - smoothstep(400.0, 1100.0, d));
  vec3 colSol = mix(vec3(1.0, 0.97, 0.90), vec3(1.0, 0.82, 0.58), u_calidez);
  col += colSol * brillo;
  alfa = clamp(alfa + brillo * 0.6, 0.0, 1.0);
  fragColor = vec4(col, alfa) * u_op;
}`;

const malla = () => {
  const n = 16, v: number[] = [], i: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) v.push((x / n) * 8192, (y / n) * 8192);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
    i.push(a, c, b, b, c, d);
  }
  return {v: new Int16Array(v), i: new Uint16Array(i)};
};

type TeselaRaster = {texture?: {texture: WebGLTexture} | null};
type GestorTeselas = {getVisibleCoordinates(): Array<{wrap: number; overscaledZ: number; canonical: {x: number; y: number; z: number}}>;
  getTile(c: unknown): TeselaRaster | undefined};

/** '#RRGGBB' o 'rgb(a)(…)' → [r, g, b] 0..1; null si no se entiende. */
export const colorRgb = (c: unknown): [number, number, number] | null => {
  if (typeof c !== 'string') return null;
  const h = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (h) return [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16) / 255) as [number, number, number];
  const r = /^rgba?\(([^)]+)\)$/i.exec(c.trim());
  if (r) { const n = r[1].split(',').map((x) => parseFloat(x)); if (n.length >= 3 && n.slice(0, 3).every(Number.isFinite)) return [n[0] / 255, n[1] / 255, n[2] / 255]; }
  return null;
};

/** Metros de una tesela de zoom z en la latitud de su fila y (Web Mercator). */
export const metrosTesela = (z: number, y: number) => {
  const n = 2 ** z, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  return (40075016.686 * Math.cos(lat)) / n;
};

export class CapaCosta implements CustomLayerInterface {
  id = ID_COSTA;
  type = 'custom' as const;
  renderingMode = '2d' as const;
  t = 0;
  foto = false;
  /** La tinta somera cede al agua fiel a escala de calle (Tierra). */
  cedeCalle = false;
  mar: [number, number, number] = [0.56, 0.70, 0.77];
  sol = {azimut: 230, elevacion: 20, calidez: 0.5};
  private map?: MapLibre;
  private progs = new Map<string, {p: WebGLProgram; u: Record<string, WebGLUniformLocation | null>}>();
  private vbo?: WebGLBuffer;
  private ibo?: WebGLBuffer;
  private nInd = 0;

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
  }

  onRemove(_map: MapLibre, gl: WebGL2RenderingContext) {
    for (const {p} of this.progs.values()) gl.deleteProgram(p);
    this.progs.clear();
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);
  }

  private programa(gl: WebGL2RenderingContext, sd: CustomRenderMethodInput['shaderData']) {
    const ya = this.progs.get(sd.variantName);
    if (ya) return ya;
    const sh = (tipo: number, src: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`costa-viva: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT(sd.vertexShaderPrelude, sd.define)));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(p, 0, 'a_pos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`costa-viva: ${gl.getProgramInfoLog(p)}`);
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of ['u_projection_matrix', 'u_projection_tile_mercator_coords', 'u_projection_clipping_plane',
      'u_projection_transition', 'u_projection_fallback_matrix', 'u_org', 'u_costa', 'u_paso', 'u_foto', 'u_tinta', 'u_t', 'u_op',
      'u_mar', 'u_sol', 'u_cam', 'u_der', 'u_arr', 'u_tanfov', 'u_res', 'u_calidez', 'u_diag', 'u_recortes']) u[n] = gl.getUniformLocation(p, n);
    const r = {p, u};
    this.progs.set(sd.variantName, r);
    return r;
  }

  render(gl: WebGL2RenderingContext, o: CustomRenderMethodInput) {
    const map = this.map;
    if (!map) return;
    const zoom = map.getZoom();
    const op = Math.min(1, Math.max(0, zoom - ZOOM_COSTA));
    const gestor = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_COSTA];
    if (!gestor || op <= 0) return;
    const coords = gestor.getVisibleCoordinates().slice().sort((a, b) => a.overscaledZ - b.overscaledZ);
    if (!coords.length) return;
    const {p, u} = this.programa(gl, o.shaderData);
    gl.useProgram(p);
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);

    const b = (map.getBearing() * Math.PI) / 180, pt = (map.getPitch() * Math.PI) / 180;
    const cam = [-Math.sin(b) * Math.sin(pt), Math.cos(b) * Math.sin(pt), Math.cos(pt)];
    const der = [Math.cos(b), Math.sin(b), 0];
    const f = [-cam[0], -cam[1], -cam[2]];
    const arr = [der[1] * f[2] - der[2] * f[1], der[2] * f[0] - der[0] * f[2], der[0] * f[1] - der[1] * f[0]];
    const ar = arr[2] < 0 ? arr.map((x) => -x) : arr;
    const can = gl.canvas as HTMLCanvasElement;
    const tanY = Math.tan(o.fov / 2), tanX = tanY * (can.width / Math.max(1, can.height));
    const az = (this.sol.azimut * Math.PI) / 180, al = (this.sol.elevacion * Math.PI) / 180;
    const sol = [Math.sin(az) * Math.cos(al), -Math.cos(az) * Math.cos(al), Math.sin(al)];

    gl.uniform1f(u.u_t, this.t);
    gl.uniform1f(u.u_op, op);
    gl.uniform1f(u.u_foto, this.foto ? 1 : 0);
    // Tierra a escala de calle (23-11): el agua es la fiel a la foto (src/agua-viva.ts, soloCalle) y la tinta somera de carta,
    // pintada encima en el azul de atlas aclarado, era la franja clara en escalones de Nuuk z17; cede en la misma rampa.
    const latC = map.getCenter().lat, mPx = (40075016.686 * Math.cos((latC * Math.PI) / 180)) / (512 * 2 ** zoom);
    gl.uniform1f(u.u_tinta, this.cedeCalle ? 1 - pesoAguaCalle(mPx) : 1);
    gl.uniform3fv(u.u_mar, this.mar);
    gl.uniform3fv(u.u_sol, sol);
    gl.uniform3fv(u.u_cam, cam);
    gl.uniform3fv(u.u_der, der);
    gl.uniform3fv(u.u_arr, ar);
    gl.uniform2f(u.u_tanfov, tanX, tanY);
    gl.uniform2f(u.u_res, can.width, can.height);
    gl.uniform1f(u.u_calidez, this.sol.calidez);
    gl.uniform1i(u.u_costa, 0);
    const diag = (globalThis as unknown as {eeCostaDiag?: {activo?: boolean; teselas?: unknown[]}}).eeCostaDiag;
    gl.uniform1f(u.u_diag, diag?.activo ? 1 : 0);
    if (diag) diag.teselas = coords.map((c) => ({oz: c.overscaledZ, ...c.canonical, tex: !!gestor.getTile(c)?.texture}));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo!);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.SHORT, false, 4, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo!);

    const recortes = recortesTeselas(coords);
    gl.bindSampler(0, muestreadorDatos(gl));
    // Paso 0 (multiplicar la foto) solo en estilos foto; paso 1 (encima) siempre.
    for (const paso of this.foto ? [0, 1] : [1]) {
      if (paso === 0) gl.blendFunc(gl.DST_COLOR, gl.SRC_ALPHA);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(u.u_paso, paso);
      for (const c of coords) {
        const tex = gestor.getTile(c)?.texture?.texture;
        if (!tex) continue;
        const {x, y, z} = c.canonical;
        const tm = metrosTesela(z, y);
        // Origen en metros, en doble precisión y módulo 4096 (periodo del ruido): sin pérdida de detalle ni costuras.
        const md = (v: number) => v - 4096 * Math.floor(v / 4096);
        gl.uniform4fv(u.u_recortes, recortes.get(c)!);
        gl.uniform4f(u.u_org, md((x + c.wrap * 2 ** z) * tm), md(y * tm), tm, tm);
        const pd = o.getProjectionData({tileID: {wrap: c.wrap, canonical: {x, y, z}}, applyGlobeMatrix: true}) as unknown as {
          mainMatrix: Float32Array; tileMercatorCoords: number[]; clippingPlane: number[]; projectionTransition: number; fallbackMatrix: Float32Array};
        gl.uniformMatrix4fv(u.u_projection_matrix, false, pd.mainMatrix);
        gl.uniform4f(u.u_projection_tile_mercator_coords, ...(pd.tileMercatorCoords as [number, number, number, number]));
        gl.uniform4f(u.u_projection_clipping_plane, ...(pd.clippingPlane as [number, number, number, number]));
        gl.uniform1f(u.u_projection_transition, pd.projectionTransition);
        gl.uniformMatrix4fv(u.u_projection_fallback_matrix, false, pd.fallbackMatrix);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);   // filtro y borde: los del muestreador de datos (sin tocar la textura de MapLibre)
        gl.drawElements(gl.TRIANGLES, this.nInd, gl.UNSIGNED_SHORT, 0);
      }
    }
    soltarMuestreadores(gl, [0]);
    gl.disableVertexAttribArray(0);
  }
}

const capas = new WeakMap<MapLibre, CapaCosta>();

/** Color del mar del estilo cargado: agua del plano de ciudad, agua de OSM o fondo del océano. */
const colorMar = (map: MapLibre): [number, number, number] | null => {
  for (const [id, prop] of [['plano-agua', 'fill-color'], ['water', 'fill-color'], ['oceano', 'background-color']] as const) {
    if (!map.getLayer(id)) continue;
    const c = colorRgb(map.getPaintProperty(id, prop));
    if (c) return c;
  }
  return null;
};

/**
 * Pone (o quita) la costa viva y le da el tiempo del vídeo y el sol del mapa. Se llama en cada pasada de capas
 * (src/capas.ts); el agua no avanza sola.
 */
/**
 * Las fuentes de la orilla (distancia a la orilla de OSM: la de la costa viva, z10–14, y la red baja del pase de costa
 * del agua viva, z10–11) van en el estilo DESDE EL PRINCIPIO y las PRIMERAS de sus fuentes, con su capa de datos invisible.
 * 13-11, render del PC (RTX 4050, piezas de 300 fotogramas): con la cámara de seguimiento de t≈7,6 y t≈27 (zoom ~15,4,
 * inclinación 48°) la cobertura pide ~840 teselas que el servidor pinta una a una, y MapLibre lleva TODAS las imágenes por
 * una sola cola (16 a la vez, en orden de llegada). La costa se añadía en el primer fotograma, detrás de esas 840: sus 67
 * teselas se quedaban «cargando» sin llegar a pedirse (0 peticiones /costa), el mapa no llegaba a «listo» y el golfo salía
 * con la foto cruda (bloques del mosaico Sentinel-2) y el etalonaje medía la franja somera como tierra (PUEBLO-CREMA).
 * Primeras en el estilo, sus teselas (pequeñas y baratas) entran en la cola antes que las de la cobertura en cada pasada.
 */
export const costaEnEstilo = (estilo: {sources: Record<string, unknown>; layers: {id: string; type: string}[]}, conBaja: boolean) => {
  const url = new URL('costa/', document.baseURI).href + '{z}/{x}/{y}.png';
  const nuevas: Record<string, unknown> = {[FUENTE_COSTA]: {type: 'raster', tiles: [url], tileSize: 256, minzoom: 10, maxzoom: 14}};
  if (conBaja) nuevas['costa-baja'] = {type: 'raster', tiles: [url], tileSize: 256, minzoom: 10, maxzoom: 11};
  for (const id of Object.keys(nuevas)) delete estilo.sources[id];
  estilo.sources = {...nuevas, ...estilo.sources};
  const i = estilo.layers.findIndex((l) => l.type === 'symbol');
  const capas = [{id: ID_DATOS, type: 'raster', source: FUENTE_COSTA, minzoom: 10, paint: {'raster-opacity': 0}},
    ...(conBaja ? [{id: 'costa-baja-datos', type: 'raster', source: 'costa-baja', minzoom: 10, paint: {'raster-opacity': 0}}] : [])]
    .filter((c) => !estilo.layers.some((l) => l.id === c.id));
  estilo.layers.splice(i < 0 ? estilo.layers.length : i, 0, ...(capas as {id: string; type: string}[]));
};

export const fijarCosta = (map: MapLibre, activa: boolean, t: number, estilo: string,
  sol?: {azimut: number; elevacion: number; calidez?: number}) => {
  const hay = !!map.getLayer(ID_COSTA);
  if (!activa) {
    if (hay) map.removeLayer(ID_COSTA);
    if (map.getLayer(ID_DATOS)) map.removeLayer(ID_DATOS);
    return;
  }
  if (!map.getSource(FUENTE_COSTA)) {
    map.addSource(FUENTE_COSTA, {type: 'raster', tiles: [new URL('costa/', document.baseURI).href + '{z}/{x}/{y}.png'],
      tileSize: 256, minzoom: 10, maxzoom: 14});
  }
  let capa = capas.get(map);
  if (!capa) {
    capa = new CapaCosta();
    capas.set(map, capa);
  }
  if (!hay) {
    // Debajo del primer rótulo: encima del agua, de la foto y del plano, debajo de nombres y anotaciones.
    const orden = map.getStyle().layers;
    const antes = orden.find((l) => l.type === 'symbol')?.id;
    // Capa invisible que hace que MapLibre cargue (y suba a la GPU) las teselas de distancia.
    if (!map.getLayer(ID_DATOS)) map.addLayer({id: ID_DATOS, type: 'raster', source: FUENTE_COSTA, minzoom: 10,
      paint: {'raster-opacity': 0}}, antes);
    map.addLayer(capa, antes);
  }
  const foto = ESTILOS_FOTO_COSTA.includes(estilo);
  const cede = estilo === 'tierra';
  if (capa.cedeCalle !== cede) { capa.cedeCalle = cede; map.triggerRepaint(); }
  const mar = colorMar(map) ?? capa.mar;
  const s = sol ? {azimut: sol.azimut, elevacion: sol.elevacion, calidez: sol.calidez ?? 0.5} : capa.sol;
  const cambia = capa.t !== t || capa.foto !== foto || capa.mar.join() !== mar.join() ||
    capa.sol.azimut !== s.azimut || capa.sol.elevacion !== s.elevacion || capa.sol.calidez !== s.calidez;
  capa.foto = foto;
  capa.mar = mar;
  capa.sol = s;
  if (cambia) {
    capa.t = t;
    map.triggerRepaint();
  }
};
