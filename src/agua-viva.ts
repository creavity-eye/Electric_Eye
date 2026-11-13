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
import {GLSL_RECORTES, recortesTeselas} from './teselas-solape';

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
uniform vec3 u_sub;      // parte de la tesela GEBCO que cubre esta tesela (origen, tamaño): (0, 0, 1) en el pase GEBCO
out vec2 v_dem;
out vec4 v_uv;
out vec2 v_m;
out vec2 v_t;
void main() {
  gl_Position = projectTile(a_pos, a_pos);
  vec2 t = clamp(a_pos / 8192.0, 0.0, 1.0);
  v_t = t;
  // Igual que la capa color-relief de MapLibre (mismo muestreo de la tesela con borde).
  float scale = (u_dimension.x - 4.0) / u_dimension.x;
  v_dem = (u_sub.xy + t * u_sub.z) * scale + 2.0 / u_dimension;
  v_uv = vec4(u_org.xy + t * u_esc.x, u_org.zw + t * u_esc.y);
  v_m = u_mundo.xy + t * u_mundo.z;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v_dem;
in vec4 v_uv;
in vec2 v_m;
in vec2 v_t;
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
uniform float u_olas;    // 0 … 1: las olas se resuelven en pantalla (escala real; 0 = más finas que unos píxeles)
uniform float u_calidez; // 0 sol alto … 1 sol rasante y dorado (src/sol-mapa.ts)
uniform sampler2D u_costa;     // pase de costa: distancia a la orilla de OSM (src/costa-viva.ts, servidor/costa-teselas.mjs)
uniform float u_modoCosta;     // 1 = pase por teselas de costa (z ≥ 10,3): manda la orilla de OSM, no la celda de GEBCO
uniform float u_tm;            // metros de la tesela de costa
uniform sampler2D u_colorAgua; // color del agua por región (public/data/agua-color.jpg, Web Mercator)
uniform float u_hayColor;
uniform vec4 u_diag;     // diagnóstico (window.eeAguaDiag): x = activo, y = color de tesela
out vec4 fragColor;
${GLSL_RECORTES}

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
// wm: posición en el mundo (continua entre teselas; ver main): la deformación del dominio y la amplitud se anclan a ella,
// no al uv de la tesela (que reempieza en cada tesela y dejaba una costura recta en el borde de las teselas GEBCO).
vec3 olas(vec2 uv0, vec2 wm, float ciclo, vec2 flujo) {
  vec2 uv = uv0 + 0.45 * vec2(fbm(wm), fbm(wm + 19.7)) - 0.225;
  float f0 = fract(u_t / ciclo);
  float f1 = fract(u_t / ciclo + 0.5);
  float w = abs(0.5 - f0) / 0.5;
  vec3 a = texture(u_n0, uv + flujo * f0).xyz * 2.0 - 1.0;
  vec3 b = texture(u_n0, uv + flujo * f1).xyz * 2.0 - 1.0;
  vec2 uv2 = GIRO * uv * 1.618 + vec2(0.31, 0.17);
  vec3 c = texture(u_n1, uv2 - flujo.yx * 0.6 * f0).xyz * 2.0 - 1.0;
  vec3 d = texture(u_n1, uv2 - flujo.yx * 0.6 * f1).xyz * 2.0 - 1.0;
  float amp = 0.55 + 0.9 * fbm(wm * 0.55 + 5.0);
  return (mix(a, b, w) + 0.6 * mix(c, d, w)) * amp;
}

void main() {
  if (recortado(v_t)) discard;   // lo pinta una tesela de más detalle (src/teselas-solape.ts)
  float h = alto(v_dem);
  float mar = smoothstep(0.6, -1.6, h);
  float prof = max(-h, 0.0);
  // Pase de costa (z ≥ 10,3; 2.ª vuelta del mar, 12-11): el agua es la de OSM (distancia con signo a la orilla real) y
  // cubre desde la orilla, de un solo material: sin el borde donde empezaba el oleaje, sin huecos donde la celda de GEBCO
  // (~1,2 km) dice tierra y la foto y OSM dicen mar (t = 27 s), y sin velo aparte de la costa viva.
  float cob = 1.0;
  if (u_modoCosta > 0.5) {
    vec4 cc = texture(u_costa, v_t);
    float sd = (cc.r * 255.0 - 128.0) / 127.0;
    float dOsm = sign(sd) * sd * sd * 3000.0;
    float pxm = max(length(fwidth(v_t)) * u_tm, 0.5);
    mar = smoothstep(-0.5 * pxm, 0.5 * pxm, dOsm);
    // Dársenas y canales (poca exposición al mar abierto): la foto y la costa viva (agua de puerto medida en el Vieux-Port).
    float expo = cc.g < 0.002 ? 1.0 : smoothstep(0.30, 0.85, cc.g);
    cob = smoothstep(2.0, 45.0, dOsm) * smoothstep(0.35, 0.8, expo);
    // Fondo para el color si GEBCO dice tierra donde OSM dice mar: crece con la distancia a la orilla.
    prof = max(prof, 2.0 + min(dOsm, 3000.0) / 150.0);
  }
  if (mar <= 0.0) discard;
  if (u_diag.x > 0.5) {
    // Diagnóstico: tono por tesela y bandas de profundidad cada 10 m (más oscuro = más hondo).
    vec3 c = 0.5 + 0.5 * cos(6.2831 * (u_diag.y + vec3(0.0, 0.33, 0.67)));
    float banda = 0.6 + 0.4 * step(0.5, fract(prof / 20.0));
    fragColor = vec4(c * banda * (1.0 - min(prof, 80.0) / 120.0), 1.0) * mar;
    return;
  }
  // Lejos de la orilla (≥ 10–26 m de fondo, a 1–3 km de la costa incluso con la máscara gruesa de GEBCO) el agua cubre a
  // TODA escala de ciudad, sin apagarse con el zoom (12-11, crítico t = 27–28,5 s: el golfo de Urabá, de 20–35 m, volvía
  // a la foto cruda a z15,5–17, casi negra y parda tras el etalonaje: lum 0,15 frente a 0,24 de Sentinel-2). Las dársenas
  // (Vieux-Port: tierra en GEBCO) y la orilla fina siguen con la foto y src/costa-viva.ts.
  // Rampa corta (8–18 m): los factores de cobertura se multiplican (cuerpo × abierto × cerca) y con rampas largas el
  // golfo de 18–25 m quedaba al ~25 % y la foto oscura salía como una mancha casi negra en el canal (v2, 12-11).
  float lejosOrilla = smoothstep(8.0, 18.0, prof);
  // Plataforma ancha y somera (12-11, golfo de Urabá: 5–9 m de fondo a 2–5 km de Necoclí): a más de ~1,5–2 km de la tierra
  // de GEBCO (ninguna muestra en un anillo de 1,6 celdas es tierra) el agua cubre ya desde 1–3 m de fondo; junto a la
  // costa, donde la celda de ~1,2 km no casa con la orilla, sigue la rampa honda y manda el velo de src/costa-viva.ts.
  vec2 dpx = 1.6 / u_dimension;
  float tierraCerca = max(max(max(alto(v_dem + vec2(dpx.x, 0.0)), alto(v_dem - vec2(dpx.x, 0.0))),
                              max(alto(v_dem + vec2(0.0, dpx.y)), alto(v_dem - vec2(0.0, dpx.y)))),
                          max(max(alto(v_dem + dpx * 0.7071), alto(v_dem - dpx * 0.7071)),
                              max(alto(v_dem + vec2(dpx.x, -dpx.y) * 0.7071), alto(v_dem + vec2(-dpx.x, dpx.y) * 0.7071))));
  float lejosTierra = smoothstep(0.5, -1.5, tierraCerca);
  lejosOrilla = max(lejosOrilla, lejosTierra * smoothstep(1.0, 3.0, prof));
  float cerca = mix(1.0, max(smoothstep(25.0, 120.0, prof), lejosOrilla), u_ciudad);
  if (u_modoCosta > 0.5) { lejosTierra = 1.0; cerca = 1.0; }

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
  // Mundo continuo para el ruido: v_m (Mercator × 1024) × 50 ≈ celdas de ~780 m, en módulo 512 (números pequeños: el
  // mismo resultado en SwiftShader y en una GPU; el salto del módulo cae cada ~400 km).
  vec2 wm = mod(v_m * 50.0, 512.0);
  vec3 nf = olas(v_uv.xy, wm, ciclo, flujo);
  vec3 ng = olas(v_uv.zw, wm * 0.37 + 3.1, ciclo, flujo);
  vec3 nn = mix(nf, ng, u_mezcla);
  // Escala real (12-11): las olas miden lo que miden (120 y 325 m por repetición del dibujo, crestas de ~5–60 m); cuando
  // son más finas que unos píxeles se promedian (de lejos, como Sentinel-2 a 10 m/px, el mar no tiene olas sino brillo
  // del sol). Antes el dibujo medía siempre 300 px de pantalla: a z13 eran «olas» de 3 km en trama repetida.
  nn.xy *= u_olas;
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
  vec3 colSol = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.80, 0.55), u_calidez);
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
  // Hora dorada (sol rasante): el horizonte del cielo reflejado se calienta y el cenit pierde azul (src/sol-mapa.ts).
  vec3 horizonte = mix(vec3(0.80, 0.86, 0.92), vec3(0.93, 0.80, 0.64), u_calidez);
  vec3 cenit = mix(vec3(0.30, 0.45, 0.66), vec3(0.36, 0.46, 0.60), u_calidez);
  vec3 cielo = mix(horizonte, cenit, smoothstep(0.0, 0.9, R.z));
  // Relieve de las olas: la cara a la sombra del sol, un pelo más oscura (refuerza la dirección de la luz).
  float sombra = clamp(0.5 - 0.5 * dot(N.xy, L.xy) * 3.0, 0.0, 1.0) * 0.10 * (0.25 + 0.75 * u_vida);

  // Espuma de orilla: banda somera con el dibujo de las olas (no una línea), solo de cerca.
  float espumaZ = smoothstep(4.5, 7.5, u_zoom);
  float banda = 1.0 - smoothstep(1.5, 8.0, prof);
  float dibujo = smoothstep(0.15, 0.85, 0.5 + 0.5 * (nf.x * 0.7 + nf.y * 0.5));
  float espuma = banda * banda * (0.35 + 0.65 * dibujo) * espumaZ * 0.35 * (1.0 - u_modoCosta); // en el pase de costa, la espuma es de costa-viva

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
  // Plataforma (10–60 m, aguas costeras «caso 2» con sedimento y fitoplancton): verde azulado gris, no turquesa de
  // arrecife. Referente medido (12-11): Sentinel-2 sin nubes (EOX s2cloudless) del golfo de Urabá junto a Necoclí,
  // RGB ≈ 45, 66, 67 (lum 0,24, R/B 0,66, G/B 0,98, saturación 0,35, desviación 0,02); HLS (NASA GIBS, 05-02-2024): pluma
  // del Atrato verde parda junto a la costa (38, 64, 42). La pluma: manchas de 2–10 km más pardas cerca de la orilla.
  vec3 somero = vec3(0.16, 0.42, 0.42);
  // Rojo ≥ 28 niveles por debajo del verde y del azul en TODO el agua: el etalonaje (src/overlay.ts, aguaSomera y agua
  // oscura) protege así toda el agua por igual. Con la pluma más cálida, parte del golfo recibía la curva de la tierra y
  // parte no, y una diferencia de 0,03 de luz salía como una mancha casi negra en el canal (v3–v4, 12-11).
  vec3 plataforma = vec3(0.200, 0.360, 0.390) * (1.0 + 0.40 * gran + 0.20 * med);
  float pluma = smoothstep(0.05, 0.30, fbm(v_m * 9.0 + 1.7) - 0.5 + 0.25) * (1.0 - smoothstep(15.0, 45.0, prof));
  plataforma = mix(plataforma, vec3(0.235, 0.365, 0.345), 0.5 * pluma);
  vec3 cuerpo = mix(somero, plataforma, smoothstep(2.0, 12.0, prof));
  // Hacia el azul de mar abierto sin escalón de luz en el talud (antes, el «hondo» a 45 m daba manchas casi negras en el
  // canal del golfo, de 50–70 m): el océano hondo se aclara (AI Telly, mar abierto en hora dorada: 20, 59, 71 → lum 0,20).
  vec3 hondoClaro = hondo * 1.25 + vec3(0.02, 0.03, 0.03);
  cuerpo = mix(cuerpo, mix(hondoClaro, hondo, smoothstep(400.0, 2500.0, prof)), smoothstep(60.0, 400.0, prof));
  // Color por región (2.ª vuelta, 12-11): el de la MISMA foto (Sentinel-2 cloudless de EOX) a ~10 km por píxel, solo en
  // el mar (execution/preparar_agua_color.py). Urabá sale verde turbio (45, 67, 65; Sentinel-2 del golfo 45, 66, 67), el
  // Mediterráneo de Marsella azul (28, 36, 45), el Pacífico azul marino. Encima, la variación de gran escala y la pluma.
  if (u_hayColor > 0.5) {
    vec3 reg = texture(u_colorAgua, v_m / 1024.0).rgb;
    // La foto de satélite es luz de mediodía al nadir y apagada por la atmósfera: el agua vista en oblicuo con cielo de
    // tarde es algo más saturada y no baja tanto en el mar hondo (AI Telly, mar abierto: lum 0,20). Saturación ×1,35 y
    // luz 0,15 + 0,5·L (Urabá 0,25 → 0,275; Mediterráneo 0,14 → 0,22; Pacífico 0,10 → 0,20), mismo tono.
    float lr = dot(reg, vec3(0.2126, 0.7152, 0.0722));
    reg = max(vec3(lr) + (reg - lr) * 1.35, 0.0);
    reg *= (0.15 + 0.5 * lr) / max(lr, 1e-3);
    cuerpo = reg * (1.0 + 0.30 * gran + 0.15 * med + 0.10 * meso);
    cuerpo = mix(cuerpo, cuerpo * vec3(1.05, 1.02, 0.95), 0.2 * pluma);
    // El océano hondo, algo más oscuro que la plataforma (contraste del plano regional: prueba-perfil-luz ≥ 0,40).
    cuerpo *= mix(1.0, 0.88, smoothstep(150.0, 1500.0, prof));
  }
  // Vetas de viento («slicks» y zarpazos, 0,2–1 km, alargadas con el viento): lo que da textura al mar a z12–16 en una
  // foto aérea cuando las olas aún no se resuelven. Ruido anclado al mundo y no periódico (sin trama).
  vec2 wsl = mat2(0.94, 0.34, -0.34, 0.94) * mod(v_m * 130.0, 512.0);
  float slick = fbm(vec2(wsl.x, wsl.y * 3.5) + 3.7) - 0.5;
  float verSlick = smoothstep(9.5, 12.0, u_zoom);
  cuerpo *= 1.0 + 0.10 * slick * verSlick;
  // Luz de la tarde sobre el cuerpo del agua: algo más cálida, como la tierra del mismo fotograma (sin pasar el rojo
  // del azul: el agua sigue azul ≥ rojo).
  cuerpo *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), u_calidez * (1.0 - u_hayColor)); // con color por región, sin viraje: ya lo calienta el etalonaje
  // En mar profundo la foto no aporta nada (azul uniforme con rayas de detector de Sentinel-2, que se leían como líneas
  // horizontales a z14): el cuerpo del agua la cubre más.
  float aCuerpo = 0.62 * smoothstep(3.0, 40.0, prof) + 0.26 * smoothstep(300.0, 2500.0, prof);
  // Escala regional (z < 11): la foto del mar somero (golfo de Urabá, 20–60 m) no aporta detalle y sí costuras de
  // teselas con otro brillo (render del PC del usuario 12-11: rectángulos oscuros sobre el golfo de t10 a t24). Desde
  // ~8 m de fondo el cuerpo del agua cubre el 80 %; la orilla (< 6 m) sigue con la foto y la costa viva.
  // Hasta z14,5 entero y hasta z16,5 en rampa (12-11, crítico de vídeo t=28: a z~12 el cuerpo cubría solo el ~40 % y
  // los rectángulos de teselas de otro brillo seguían sobre el golfo; Sentinel-2 da 10 m/px, nada que ganar a esa escala).
  // Ya sin rampa con el zoom (12-11, 3.ª vuelta): a z15,5–17 el golfo volvía a la foto oscura (ver lejosOrilla).
  float regional = 1.0;
  aCuerpo = max(aCuerpo, 0.85 * max(smoothstep(6.0, 18.0, prof), lejosTierra * smoothstep(1.0, 3.0, prof)) * regional);
  // Relieve del oleaje visto desde arriba: con la cámara casi vertical el Fresnel es ~2 % y el cielo reflejado apenas
  // cambia, así que el oleaje desaparecía en la mitad cercana del cuadro. En fotos aéreas de mar abierto (NOAA, USGS) la
  // cara de la ola que mira al sol sale más clara y la contraria más oscura: se modula el cuerpo con la pendiente hacia
  // el sol. Solo cuando las olas tienen tamaño real en pantalla (z ≥ 11; a z10 una ola de 300 px serían 45 km).
  float relieve = clamp(dot(nn.xy, normalize(L.xy + vec2(1e-4))) * fuerza * 0.9, -0.10, 0.10) * smoothstep(10.5, 13.0, u_zoom);
  cuerpo *= 1.0 + relieve;
  if (u_modoCosta > 0.5) aCuerpo = 0.88;
  // Las vetas lisas reflejan el cielo como un espejo (más claras a contraluz); las rizadas, menos.
  float cieloV = 1.0 - 0.6 * slick * verSlick;
  vec3 suma = cuerpo * aCuerpo * (1.0 - F) + colSol * esp + cielo * F * 0.8 * cubre * cieloV + vec3(0.93, 0.96, 0.97) * espuma;
  float a = clamp(aCuerpo * (1.0 - F) + sombra * cubre + F * 0.7 * cubre + espuma, 0.0, 1.0);
  // Sólo mar abierto y sólo de cerca: sobre la plataforma manda la foto, y a escala de región las olas (invisibles desde
  // cientos de km) dibujaban vetas blancas en diagonal (referente EOX, 10-11).
  // En las someras, una capa tenue de oleaje y cielo (35 %): tapa los bloques de compresión de la foto en el agua lisa
  // del golfo (crítico 11-11, PC t=0) sin esconder el fondo turbio real.
  float abierto = max(max(smoothstep(120.0, 600.0, prof), 0.35 * smoothstep(2.0, 15.0, prof)),
                      0.9 * max(smoothstep(6.0, 18.0, prof), lejosTierra * smoothstep(1.0, 3.0, prof)) * regional) * smoothstep(3.5, 5.0, u_zoom); // desde escala continental: el color del cuerpo del agua y la estela del sol se ven ya a z4–6 (crítico 12-11)
  // A escala de ciudad, solo lejos de la orilla (≥ ~25–120 m de fondo): la costa fina la pone src/costa-viva.ts.
  abierto *= cerca;
  if (u_modoCosta > 0.5) abierto = cob;
  fragColor = vec4(suma, a) * mar * u_opacidad * abierto;
  if (u_diag.z > 0.5) fragColor = vec4(vec3(a * mar * abierto), 1.0);                        // diagnóstico: cobertura
  if (u_diag.z > 1.5) fragColor = vec4(suma / max(a, 1e-3), 1.0);                             // diagnóstico: color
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
type Coord = {wrap: number; overscaledZ: number; canonical: {x: number; y: number; z: number}};
type GestorTeselas = {getVisibleCoordinates(): Coord[]; getTile(c: unknown): TeselaDem | undefined};
/** Fuente de la distancia a la orilla de OSM (la añade src/costa-viva.ts; aquí sin importarla para no crear un ciclo). */
const FUENTE_COSTA_AGUA = 'costa';
/**
 * Las mismas teselas de distancia a la orilla, solo a z10–11 (pocas, rápidas y casi siempre en caché): red bajo el pase
 * de costa. Una tesela z14 que no llegaba a tiempo dejaba un rectángulo de foto oscura (crítico 12-11, t = 27 s).
 */
const FUENTE_COSTA_BAJA = 'costa-baja';
const ID_COSTA_BAJA = 'costa-baja-datos';

/**
 * Color del agua por región (public/data/agua-color.jpg, execution/preparar_agua_color.py): la foto Sentinel-2 de EOX a
 * ~10 km por píxel solo en el mar. Se carga una vez; el render espera a que esté (colorAguaListo, src/exportar.ts).
 */
const colorAgua = (() => {
  let img: HTMLImageElement | null = null;
  let promesa: Promise<void> | null = null;
  const porContexto = new WeakMap<WebGL2RenderingContext, WebGLTexture>();
  const r = {
    listo: false,
    cargar(): Promise<void> {
      if (promesa) return promesa;
      if (typeof Image === 'undefined' || typeof document === 'undefined') return (promesa = Promise.resolve());
      promesa = new Promise<void>((ok) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => { img = i; r.listo = true; ok(); };
        i.onerror = () => { console.warn('[agua-viva] sin public/data/agua-color.jpg: color de plataforma fijo · no regional water colour'); ok(); };
        i.src = new URL('data/agua-color.jpg', document.baseURI).href;
      });
      return promesa;
    },
    tex(gl: WebGL2RenderingContext): WebGLTexture | null {
      if (!img) return null;
      let t = porContexto.get(gl);
      if (t) return t;
      t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      porContexto.set(gl, t);
      return t;
    },
  };
  return r;
})();
/** Promesa que se cumple cuando el color del agua por región está cargado (o no se pudo): el render la espera. */
export const colorAguaListo = (): Promise<void> => colorAgua.cargar();

/** Tamaño de pantalla (px CSS) de una repetición del dibujo de las olas. */
const PX_DIBUJO = 300;
/** Metros de una repetición del dibujo fino de las olas (hiperreal): crestas de ~10–120 m, mar de viento de golfo. */
const OLAS_M = 120;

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
      'u_unpack', 'u_t', 'u_mezcla', 'u_vida', 'u_sol', 'u_cam', 'u_der', 'u_arr', 'u_tanfov', 'u_res', 'u_opacidad', 'u_zoom', 'u_ciudad', 'u_carta', 'u_mundo', 'u_diag', 'u_recortes', 'u_calidez', 'u_olas', 'u_sub', 'u_costa', 'u_modoCosta', 'u_tm', 'u_colorAgua', 'u_hayColor']) {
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
    // Carta: el papel sigue anclado a la pantalla. Hiperreal: olas a escala real (OLAS_M m por repetición del dibujo fino y
    // ×2,7 el grueso, incommensurables: sin rejilla común) que se apagan cuando una repetición mide < ~70–240 px.
    const k = Math.log2(PX_DIBUJO / (512 * 2 ** zoom));
    const k0 = Math.floor(k);
    const lat = (map.getCenter().lat * Math.PI) / 180;
    const ecuador = 40075016.686 * Math.cos(lat);
    const mPx = ecuador / (512 * 2 ** zoom);
    const s0 = this.carta ? 2 ** k0 : OLAS_M / ecuador, s1 = this.carta ? 2 ** (k0 + 1) : (OLAS_M * 2.7) / ecuador;
    const mezcla = this.carta ? k - k0 : 0.4;
    const pxOla = OLAS_M / mPx;
    gl.uniform1f(u.u_olas, this.carta ? 1 : Math.min(1, Math.max(0, (pxOla - 25) / 100)));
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
    // Calidez de la luz (como solMapa: 0 con el sol a ≥ 40°, 1 a ≤ 10°).
    gl.uniform1f(u.u_calidez, Math.min(1, Math.max(0, (40 - (this.sol?.elevacion ?? SOL.altura)) / 30)));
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

    // Pase de costa (z ≥ 10,3–11, solo hiperreal): por teselas de la distancia a la orilla de OSM (fuente de costa-viva),
    // con la profundidad de la tesela GEBCO que la contiene. Fundido con el pase GEBCO entre z 10,3 y 11.
    const gestorCosta = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_COSTA_AGUA];
    const wCosta = this.carta || !gestorCosta ? 0 : Math.min(1, Math.max(0, (zoom - 10.3) / 0.7));
    gl.uniform1f(u.u_hayColor, colorAgua.listo ? 1 : 0);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, colorAgua.tex(gl));
    gl.uniform1i(u.u_colorAgua, 4);
    gl.uniform1i(u.u_costa, 3);

    let unpack: number[] | null = null;
    const fr = (v: number) => v - Math.floor(v);
    const demDe = (c: Coord) => {
      const tile = gestor.getTile(c);
      // La textura de profundidad la sube MapLibre solo al DIBUJAR 'mar-profundidad' o 'mar-relieve', y las dos se apagan
      // desde z10,5–11,5 (opacidad 0): si falta, se sube aquí con las mismas piezas de MapLibre (Texture del pintor).
      if (tile?.dem && !tile.demTexture) subirDem(map, gl, tile);
      const tex = tile?.demTexture?.texture;
      if (!tile?.dem || !tex) return null;
      if (!unpack) {
        unpack = tile.dem.getUnpackVector();
        gl.uniform4fv(u.u_unpack, unpack);
      }
      return {tex, stride: tile.dem.stride};
    };
    const dibujar = (c: Coord, dem: {tex: WebGLTexture; stride: number}, sub: [number, number, number]) => {
      const {x, y, z} = c.canonical;
      const n = 2 ** z;
      // Origen del dibujo en doble precisión (fract): sin pérdida de detalle a zoom alto.
      const ox = (x / n + c.wrap), oy = y / n;
      gl.uniform4f(u.u_org, fr(ox / s0), fr(oy / s0), fr(ox / s1), fr(oy / s1));
      gl.uniform2f(u.u_esc, 1 / n / s0, 1 / n / s1);
      gl.uniform3f(u.u_mundo, (x / n) * 1024, (y / n) * 1024, 1024 / n);
      gl.uniform3f(u.u_sub, ...sub);
      gl.uniform2f(u.u_dimension, dem.stride, dem.stride);
      const pd = o.getProjectionData({tileID: {wrap: c.wrap, canonical: {x, y, z}}, applyGlobeMatrix: true}) as unknown as {
        mainMatrix: Float32Array; tileMercatorCoords: number[]; clippingPlane: number[]; projectionTransition: number; fallbackMatrix: Float32Array};
      gl.uniformMatrix4fv(u.u_projection_matrix, false, pd.mainMatrix);
      gl.uniform4f(u.u_projection_tile_mercator_coords, ...(pd.tileMercatorCoords as [number, number, number, number]));
      gl.uniform4f(u.u_projection_clipping_plane, ...(pd.clippingPlane as [number, number, number, number]));
      gl.uniform1f(u.u_projection_transition, pd.projectionTransition);
      gl.uniformMatrix4fv(u.u_projection_fallback_matrix, false, pd.fallbackMatrix);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dem.tex);
      // Filtro lineal: Terrarium con B = 0 es lineal en R y G, así que interpolar los bytes es interpolar la altura.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.drawElements(gl.TRIANGLES, this.nInd, gl.UNSIGNED_SHORT, 0);
    };

    const diag = (globalThis as unknown as {eeAguaDiag?: {activo?: boolean; teselas?: unknown[]; modo?: number}}).eeAguaDiag;
    if (diag) diag.teselas = [];
    // Pase GEBCO: siempre, también debajo del de costa (12-11, crítico t17: una tesela de costa que no llegó a tiempo
    // dejaba un rectángulo de foto oscura). Donde hay costa, esta lo tapa casi entero (cuerpo al 88 %, mismo color).
    {
      gl.uniform1f(u.u_modoCosta, 0);
      gl.uniform1f(u.u_opacidad, this.opacidad);
      const recortes = recortesTeselas(coords);
      for (const [ci, c] of coords.entries()) {
        gl.uniform4f(u.u_diag, diag?.activo ? 1 : 0, ci * 0.37, diag?.modo ?? 0, 0);
        gl.uniform4fv(u.u_recortes, recortes.get(c)!);
        const dem = demDe(c);
        if (diag) diag.teselas!.push({oz: c.overscaledZ, ...c.canonical, wrap: c.wrap, dem: !!dem});
        if (dem) dibujar(c, dem, [0, 0, 1]);
      }
    }
    // Pase de costa.
    if (wCosta > 0 && gestorCosta) {
      gl.uniform1f(u.u_modoCosta, 1);
      gl.uniform1f(u.u_opacidad, this.opacidad * wCosta);
      const gestorBaja = (map as unknown as {style?: {tileManagers?: Record<string, GestorTeselas>}})?.style?.tileManagers?.[FUENTE_COSTA_BAJA];
      const finas = gestorCosta.getVisibleCoordinates().map((c) => ({c, g: gestorCosta}));
      // Red z10–11: solo donde ninguna tesela fina es ella misma o su antepasada (si no, se pintaría dos veces).
      const bajas = (gestorBaja?.getVisibleCoordinates() ?? []).filter((b) => !finas.some(({c}) => {
        const k = b.canonical.z - c.canonical.z;
        return k >= 0 && c.wrap === b.wrap && b.canonical.x >> k === c.canonical.x && b.canonical.y >> k === c.canonical.y;
      })).map((c) => ({c, g: gestorBaja!}));
      const todas = [...bajas, ...finas].sort((a, b) => a.c.overscaledZ - b.c.overscaledZ);
      const recortes = recortesTeselas(todas.map((t) => t.c));
      for (const [ci, {c, g: gC}] of todas.entries()) {
        const texC = (gC.getTile(c) as {texture?: {texture: WebGLTexture} | null} | undefined)?.texture?.texture;
        if (!texC) continue;
        // La tesela GEBCO (z ≤ 7) que la contiene.
        const {x, y, z} = c.canonical;
        let g: Coord | undefined;
        for (const q of coords) {
          const k = z - q.canonical.z;
          if (k < 0 || q.wrap !== c.wrap || x >> k !== q.canonical.x || y >> k !== q.canonical.y) continue;
          if (!g || q.canonical.z > g.canonical.z) g = q;
        }
        const dem = g && demDe(g);
        if (!g || !dem) continue;
        const k = z - g.canonical.z, n = 2 ** k;
        gl.uniform4f(u.u_diag, diag?.activo ? 1 : 0, ci * 0.37, diag?.modo ?? 0, 0);
        gl.uniform4fv(u.u_recortes, recortes.get(c)!);
        const filaLat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z)));
        gl.uniform1f(u.u_tm, (40075016.686 * Math.cos(filaLat)) / 2 ** z);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, texC);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (diag) diag.teselas!.push({costa: true, oz: c.overscaledZ, ...c.canonical, gebco: g.canonical});
        dibujar(c, dem, [x / n - g.canonical.x, y / n - g.canonical.y, 1 / n]);
      }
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
    // Color del agua por región: al llegar, se repinta (y el render lo espera en src/exportar.ts).
    if (!carta) void colorAgua.cargar().then(() => map.triggerRepaint());
  }
  // Red de distancia a la orilla a z10–11 para el pase de costa (solo agua fotográfica).
  if (!carta && !map.getSource(FUENTE_COSTA_BAJA)) {
    map.addSource(FUENTE_COSTA_BAJA, {type: 'raster', tiles: [new URL('costa/', document.baseURI).href + '{z}/{x}/{y}.png'],
      tileSize: 256, minzoom: 10, maxzoom: 11});
  }
  if (!carta && map.getSource(FUENTE_COSTA_BAJA) && !map.getLayer(ID_COSTA_BAJA)) {
    const primera = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    map.addLayer({id: ID_COSTA_BAJA, type: 'raster', source: FUENTE_COSTA_BAJA, minzoom: 10, paint: {'raster-opacity': 0}}, primera);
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
