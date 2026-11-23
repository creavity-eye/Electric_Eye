// Tierra real para los planos cercanos de órbita (src/vista-espacial.ts): las mismas texturas del viaje al espacio
// (Blue Marble NG 8192×4096, relieve SRTM/GMTED, nubes reales VIIRS, máscara de agua y luces Black Marble; ver
// src/espacio/escena.ts) y la atmósfera física de Bruneton (src/espacio/atmosfera.ts): suelo con la luz del Sol y del
// cielo, sombra de las nubes, brillo del Sol en el mar, terminador con luces de ciudad, perspectiva aérea y el limbo
// azul fino de 60 km. Todo función de la cámara, del Sol y del giro de la Tierra: determinista por fotograma.
//
// La esfera es THREE.SphereGeometry (eje +Y = polo norte; u = (lon + 180) / 360, v = 1 en el polo norte).
import * as THREE from 'three';
import {cargarTablas, GLSL_ATMOSFERA, SUELO_KM, TECHO_KM, type TablasAtmosfera, uniformesAtmosfera} from './atmosfera';
import {AIRE_MAR_ORBITA, MAR_TOPE_ORBITA, TINTE_AIRE_ORBITA} from '../orbita-acople';

const RUTAS = {color: '/espacio/tierra-color-8192.webp', relieve: '/espacio/tierra-relieve-4096.webp', aux: '/espacio/tierra-aux-4096.webp'};
export type TierraReal = {color: THREE.Texture; relieve: THREE.Texture; aux: THREE.Texture; tablas: TablasAtmosfera | null};
let carga: Promise<TierraReal | null> | null = null;
let lista: TierraReal | null = null;

export const tierraRealLista = () => lista;
export const cargarTierraReal = () => {
  if (carga) return carga;
  const cargador = new THREE.TextureLoader();
  const tex = (url: string, datos: boolean) => cargador.loadAsync(url).then((t) => {
    t.colorSpace = datos ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });
  carga = Promise.all([tex(RUTAS.color, false), tex(RUTAS.relieve, true), tex(RUTAS.aux, true), cargarTablas().catch(() => null)])
    .then(([color, relieve, aux, tablas]) => (lista = {color, relieve, aux, tablas}))
    .catch((e) => {
      console.warn('[órbita] sin la Tierra real:', e);
      carga = null;
      return null;
    });
  return carga;
};

const VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vLocal; varying vec3 vMundo; varying vec3 vN;
  void main() {
    vUv = uv; vLocal = normalize(position);
    vec4 w = modelMatrix * vec4(position, 1.0); vMundo = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

// Limbo de día azul (12-11, reel Necoclí → ISS): con el Sol alto el limbo y la bruma del horizonte salían salmón
// (R 113, G 81, B 96 en t = 48 s). En las fotos de la NASA desde la ISS (iss056e201248, iss043e093593) el limbo del lado
// de día es una banda azul (Rayleigh) y el naranja/rojo solo aparece cerca del terminador (Sol rasante en el punto
// tangente). Se conserva la luminancia y se lleva el color hacia el azul del limbo según la altura del Sol `mu` en ese
// punto: rasante (mu < 0,03) queda el color físico (naranja), de día (mu > 0,22) azul. `peso` limita la corrección al
// aire (bruma) y deja el suelo despejado como está. Medida: execution/medir_limbo.py (B/R ≥ 1,2).
const GLSL_LIMBO_DIURNO = /* glsl */ `
  uniform vec4 acabado; uniform float negro;
  vec3 limboDiurno(vec3 L, float mu, float peso) {
    float dia = smoothstep(0.03, 0.22, mu) * peso;
    // El tono se juzga como sale de la cámara (tonoAtm aplica el balance (0,90, 1,02, 1,06)): blanco neutro no se toca,
    // solo lo que vira a rojo (salmón, rosa) o a LAVANDA (13-11, auditoría: limbo (80, 75, 142) con G/R 0,94 frente al
    // cian de la NASA (87, 152, 234), G/R 1,75; medido con execution/medir_tierra_orbital.py en iss-limbo y canadarm:
    // G/R 1,4–1,85 y B/R 1,75–2,75 en el pico de la banda).
    vec3 q = L * vec3(0.90, 1.02, 1.06);
    float rojez = smoothstep(1.0, 1.18, q.r / max(q.b, 1e-6));
    float Y = dot(L, vec3(0.2126, 0.7152, 0.0722));
    vec3 azul = vec3(0.55, 0.75, 1.0) / vec3(0.90, 1.02, 1.06);
    azul *= Y / dot(azul, vec3(0.2126, 0.7152, 0.0722));
    return mix(L, azul, dia * rojez);
  }
  // Solo la banda del limbo (no la bruma sobre el suelo: sobre las nubes salían manchas cian, 13-11): de lavanda al cian.
  vec3 limboCian(vec3 L, float mu) {
    vec3 q = L * vec3(0.90, 1.02, 1.06);
    float lavanda = smoothstep(1.45, 1.05, q.g / max(q.r, 1e-6)) * smoothstep(1.1, 1.4, q.b / max(q.r, 1e-6));
    float Y = dot(L, vec3(0.2126, 0.7152, 0.0722));
    // Cian del limbo de las fotos de la ISS (sRGB 87, 152, 234 → lineal 0,095, 0,314, 0,82), antes del balance.
    vec3 cian = vec3(0.095, 0.314, 0.82) / vec3(0.90, 1.02, 1.06);
    cian *= Y / dot(cian, vec3(0.2126, 0.7152, 0.0722));
    return mix(L, cian, smoothstep(0.03, 0.22, mu) * lavanda);
  }
  // Acabado de cámara de la Tierra vista desde la órbita (13-11): balance (rgb) y saturación (w) tras el tono, medidos
  // contra las fotos de la NASA desde la ISS (disco R/B 0,63–0,80, saturación 0,20–0,38; antes 0,41 y 0,63).
  vec3 acabadoCamara(vec3 c) {
    float Y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return max(mix(vec3(Y), c, acabado.w) * acabado.xyz, 0.0);
  }
  // Niveles de cámara (punto negro, recta, sin curva) en el relevo de la subida (13-11, velo de t38,5–39,5): la bruma
  // a ~200–290 km levanta los negros como en una cámara sin corrección de neblina; 0 en la órbita (acabado calibrado).
  vec3 nivelesCamara(vec3 c) { return max(c - vec3(negro), 0.0) / (1.0 - negro); }
  // Los mismos niveles sobre la LUMINANCIA (13-11, mar del relevo t39,5–41): restar el punto negro canal a canal deja el
  // mar oscuro (rojo y verde por debajo del negro) en azul puro (saturación 0,53–0,63 frente a 0,20–0,38 de las fotos de la
  // NASA desde la ISS); por luminancia sube igual el contraste pero conserva el tono y la saturación de la cámara.
  vec3 nivelesLuz(vec3 c, float n) {
    float Y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return c * (max(Y - n, 0.0) / (1.0 - n) / max(Y, 1e-5));
  }
  // Tope de saturación por píxel ((máx − mín) / máx ≤ s): lleva el color hacia su luminancia lo justo para no pasar de s.
  vec3 topeSaturacion(vec3 c, float s) {
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float Y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float den = (mx - mn) - s * (mx - Y);
    if (mx <= 1e-5 || (mx - mn) <= s * mx || den <= 1e-6) return c;
    return vec3(Y) + (c - vec3(Y)) * clamp(s * Y / den, 0.0, 1.0);
  }`;

/** Varianza de pendientes del oleaje (Cox y Munk 1954: 0,003 + 0,00512 · viento en m/s; 6 m/s, viento típico del mar). */
export const SIGMA2_OLEAJE = 0.003 + 0.00512 * 6;
/** Altura (km) que da a la densidad de nube para iluminarla como relieve (cúmulo de buen tiempo: 1–3 km de espesor). */
export const ALTO_NUBE_KM = 2;

const FRAG = /* glsl */ `
  uniform sampler2D mapa; uniform sampler2D relieve; uniform sampler2D aux; uniform vec3 sol; uniform vec3 centro;
  uniform float radio; uniform float hNubes; uniform float hayTex; uniform mat3 giro;
  // Nubes del día y foto VIIRS (0–1): en el relevo del mapa (subida, 13-11) entran desde 0, porque el mapa enseña el
  // suelo sin nubes; con ellas de golpe, el fundido era un corte a un manto blanco (crítico: CORTE t = 39 s).
  uniform float nubesVis;
  // Depuración (0 = normal): 1 = color base, 2 = suelo iluminado sin aire, 3 = solo el aire (pruebas de calibración).
  uniform float depura;
  // Tesela de detalle (cargarDetalleTierra): Blue Marble NG a ~1 km y nubes VIIRS del mismo día a ~1 km en un
  // rectángulo de la esfera (u0, v0, u1, v1), fundida con la global en su borde. A = dato válido (no hueco de pasada).
  uniform sampler2D detMapa; uniform sampler2D detAux; uniform vec4 detRect; uniform float hayDet;
  // Segunda tesela, más fina (nivel 7, ~0,5 km por texel, el máximo de Blue Marble NG en GIBS) bajo la nave: el suelo
  // cercano a 1080p (0,15–0,3 km por píxel a 400 km) salía blando con la de ~1 km.
  uniform sampler2D detMapa2; uniform sampler2D detAux2; uniform vec4 detRect2; uniform float hayDet2;
  // Foto real VIIRS True Color del día (color con nubes de verdad) y su bandera (detAux.g: 1 = hay pasada).
  uniform sampler2D detReal; uniform sampler2D detReal2;
  // Tercera tesela fina (13-11): bajo la plataforma de lanzamiento, donde la vista espacial releva al mapa en la subida
  // (sin ella, a 290 km sobre Necoclí la nube global de ~10 km por texel era un velo gris liso).
  uniform sampler2D detMapa3; uniform sampler2D detAux3; uniform sampler2D detReal3; uniform vec4 detRect3; uniform float hayDet3;
  varying vec2 vUv; varying vec3 vLocal; varying vec3 vMundo; varying vec3 vN;
  // Oleaje de Cox y Munk con viento de 6 m/s; 1 km en u y v de la esfera; altura de cúmulo para el relieve de la nube.
  #define SIGMA2_OLEAJE ${SIGMA2_OLEAJE.toFixed(4)}
  const vec2 KM_UV = vec2(${(1 / 40075).toExponential(4)}, ${(1 / 20004).toExponential(4)});
  #define ALTO_NUBE_KM ${ALTO_NUBE_KM.toFixed(1)}
  #define MAR_ABIERTO vec3(0.018, 0.034, 0.050)
  #include <common>
  ${GLSL_ATMOSFERA}
  ${GLSL_LIMBO_DIURNO}
  vec2 enDetalle(vec2 uv) { return (uv - detRect.xy) / (detRect.zw - detRect.xy); }
  vec2 enDetalle2(vec2 uv) { return (uv - detRect2.xy) / (detRect2.zw - detRect2.xy); }
  vec2 enDetalle3(vec2 uv) { return (uv - detRect3.xy) / (detRect3.zw - detRect3.xy); }
  float pesoDetalle3(vec2 q) {
    if (hayDet3 < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
    return smoothstep(0.0, 0.12, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)));
  }
  float pesoDetalle2(vec2 q) {
    if (hayDet2 < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
    return smoothstep(0.0, 0.12, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)));
  }
  float pesoDetalle(vec2 q) {
    if (hayDet < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
    return smoothstep(0.0, 0.07, min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)));
  }
  // Nubes globales (4096 × 2048, ~10 km por texel) donde se verían ampliadas más de ~6× (13-11, velo gris del relevo t39):
  // a 290 km un píxel abarca ~0,5 km y la nube global era un manto liso; sin la tesela fina (VIIRS ~0,5 km) no se pintan
  // (el mapa del relevo tampoco tiene nubes). rigorNubes: 1 en la subida, 0 en la órbita (allí manda el acabado calibrado).
  uniform float rigorNubes;
  // Peso de la bruma (perspectiva aérea de Bruneton) sobre el suelo (13-11): en el relevo entra con la del mapa (≈ la mitad:
  // a 290 km y 40° de inclinación el suelo del mapa se lee nítido) y sube a la física en el vuelo hacia la nave; con la
  // entera desde el primer cuadro el suelo era un velo lavanda (t38,5–39, detalle 0,01–0,03 frente a 0,10 del mapa).
  uniform float aireRelevo;
  // Intensidad del destello del Sol en el mar (1 en órbita); en la subida baja con la altura de la cámara (vista-espacial).
  uniform float brilloSol;
  // Agua en el relevo (13-11): x = peso de los niveles por luminancia en el agua (1 = sin el azul puro del punto negro),
  // y = saturación del agua respecto a la de la cámara (1 en la órbita), z = tope de saturación por píxel del agua (1 = sin
  // tope), w = punto negro de más en el agua (el mar visto desde la órbita es oscuro: NASA iss-limbo, mediana L 0,11).
  // Solo agua sin nube: la tierra no gira de tono.
  uniform vec4 marRelevo;
  // Aire de la órbita sobre el agua en el relevo (14-11, «relevo cero»; 0–1): el mismo que lleva el mapa que sube
  // (aguaOrbita de src/lente-mapa.ts: tinte del aire en modo pantalla y tope de saturación), así el primer cuadro 3D no
  // oscurece el mar del mapa (t38 → t38,5 bajaba la luz 0,09). Se va con el giro al mar, donde entra expMar.
  uniform float marAire;
  float vistaNubeGlobal = 1.0;
  float nubesEn(vec2 uv) {
    float g = texture2D(aux, uv).r * vistaNubeGlobal;
    vec2 q = enDetalle(uv);
    float w = pesoDetalle(q);
    if (w <= 0.0) return g;
    vec4 d = texture2D(detAux, q);
    float r = mix(g, d.r, w * d.a);
    vec2 q2 = enDetalle2(uv);
    float w2 = pesoDetalle2(q2);
    if (w2 > 0.0) {
      vec4 d2 = texture2D(detAux2, q2);
      r = mix(r, d2.r, w2 * d2.a);
    }
    vec2 q3 = enDetalle3(uv);
    float w3 = pesoDetalle3(q3);
    if (w3 <= 0.0) return r;
    vec4 d3 = texture2D(detAux3, q3);
    return mix(r, d3.r, w3 * d3.a);
  }
  void main() {
    // Texels de la nube global por píxel en el eje MENOS reducido (23-11, t39: hacia el horizonte la nube global de ~10 km se estira en un eje y salía como
    // manchas rosadas y blandas aunque el otro eje cumpliera): ampliada en cualquier eje, no se pinta en la subida.
    float texPorPxMin = min(fwidth(vUv.x) * 4096.0, fwidth(vUv.y) * 2048.0);
    vistaNubeGlobal = mix(1.0, smoothstep(0.08, 0.2, texPorPxMin), rigorNubes);
    vec3 n = normalize(vN);
    vec3 arriba = vLocal;
    // Marco local (polo en +Y): este y norte de la esfera de three.
    vec3 este = normalize(vec3(-arriba.z, 0.0, arriba.x) * -1.0 + vec3(0.0, 0.0, 1e-6));
    vec3 norte = normalize(cross(arriba, este));
    mat3 m = giro;
    vec3 base = hayTex > 0.5 ? texture2D(mapa, vUv).rgb : vec3(0.03, 0.08, 0.16);
    float wDet = pesoDetalle(enDetalle(vUv));
    if (wDet > 0.0) base = mix(base, texture2D(detMapa, enDetalle(vUv)).rgb, wDet);
    float wDet2 = pesoDetalle2(enDetalle2(vUv));
    if (wDet2 > 0.0) base = mix(base, texture2D(detMapa2, enDetalle2(vUv)).rgb, wDet2);
    float wDet3 = pesoDetalle3(enDetalle3(vUv));
    if (wDet3 > 0.0) {
      // Mar abierto sin los bloques del mosaico (14-11): la foto del mapa (Sentinel-2 cloudless) trae en el mar hondo
      // rectángulos de otro día y otro brillo que en el mapa tapa el agua viva y en la 3D no (t38,5 del reel Necoclí → ISS:
      // un rectángulo de mar más claro a la derecha, 74–80 frente a 61–67 de luz). Donde la Tierra global dice mar abierto
      // (máscara de agua entera) y la foto es mar, manda el color global; la orilla y la tierra siguen siendo la foto del mapa.
      vec3 d3 = texture2D(detMapa3, enDetalle3(vUv)).rgb;
      float aguaG = hayTex > 0.5 ? smoothstep(0.7, 0.95, texture2D(aux, vUv).g) : 0.0;
      // Mar en la foto: oscuro y no rojizo (los bloques turbios de otro día salen pardos, R ≈ B: también cuentan).
      float marFoto = clamp((d3.b - d3.r) * 8.0 + 0.6, 0.0, 1.0) * (1.0 - smoothstep(0.35, 0.5, dot(d3, vec3(0.2126, 0.7152, 0.0722))));
      base = mix(base, d3, wDet3 * (1.0 - aguaG * marFoto));
    }
    // Foto real del día donde hay pasada: sustituye al color y a la nube extraída (que se apaga con «foto»).
    float foto = 0.0;
    if (wDet > 0.0) {
      float f1 = texture2D(detAux, enDetalle(vUv)).g * wDet * nubesVis;
      base = mix(base, texture2D(detReal, enDetalle(vUv)).rgb, f1);
      foto = f1;
    }
    if (wDet2 > 0.0) {
      float f2 = texture2D(detAux2, enDetalle2(vUv)).g * wDet2 * nubesVis;
      base = mix(base, texture2D(detReal2, enDetalle2(vUv)).rgb, f2);
      foto = max(foto, f2);
    }
    if (wDet3 > 0.0) {
      float f3 = texture2D(detAux3, enDetalle3(vUv)).g * wDet3 * nubesVis;
      base = mix(base, texture2D(detReal3, enDetalle3(vUv)).rgb, f3);
      foto = max(foto, f3);
    }
    vec4 ax = hayTex > 0.5 ? texture2D(aux, vUv) : vec4(0.0, 1.0, 0.0, 0.0);
    // Mar abierto: Blue Marble NG lo da casi negro y azul saturado (sRGB ~ 2, 5, 20); la reflectancia medida del océano
    // abierto es ~0,6 % en rojo, 1,2 % en verde y 2 % en azul (luz que sale del agua), que junto al cielo reflejado da el
    // azul profundo pero legible de las fotos de la ISS (12-11: B/R del mar 4,3 → objetivo ≤ 3).
    base = mix(base, base * 0.7 + MAR_ABIERTO, ax.g);
    vec3 nm = hayTex > 0.5 ? texture2D(relieve, vUv).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0);
    vec3 nr = normalize(m * normalize(este * nm.x + norte * nm.y + arriba * nm.z));
    vec3 P = n * (ATMOSPHERE.bottom_radius + 0.02);
    vec3 cam = (cameraPosition - centro) * kAtm;
    vec3 V = normalize(cameraPosition - vMundo);
    // Sombra de las nubes: la nube entre el punto y el Sol, a hNubes de altura, desplazada en el plano tangente.
    vec3 solLocal = transpose(m) * sol;
    vec3 tang = solLocal - arriba * dot(arriba, solLocal);
    float cz = max(dot(arriba, solLocal), 0.12);
    float coslat = max(sqrt(1.0 - arriba.y * arriba.y), 0.05);
    vec2 desp = vec2(dot(tang, este) / coslat / (2.0 * PI), dot(tang, norte) / PI) * (hNubes / cz);
    float nubeSol = hayTex > 0.5 ? nubesEn(vUv + desp) * nubesVis : 0.0;
    float nubes = hayTex > 0.5 ? nubesEn(vUv) * nubesVis : 0.0;
    float agua = ax.g;
    vec3 cieloIrr;
    vec3 solIrr = GetSunAndSkyIrradiance(P, nr, sol, cieloIrr);
    vec3 cieloN;
    vec3 solIrrN = GetSunAndSkyIrradiance(P, n, sol, cieloN);
    // Revisión del 12-11 («la Tierra desde el espacio se ve burda», reel Necoclí → ISS, 38–65 s): mar azul marino plano
    // (R 23, G 36, B 73) con nubes como recortes blancos sin volumen ni sombra. Referentes: fotos de la ISS
    // (eol.jsc.nasa.gov, p. ej. iss056e201248, iss043e093593) y la cámara externa HDEV: cúmulos con cara iluminada y cara
    // en sombra, su sombra en el mar, nubes finas que dejan ver el agua, mar con el cielo reflejado hacia el limbo y el
    // brillo ancho del Sol (sunglint) donde el mar hace de espejo. Medida: scripts/prueba-espacio-real.mjs (D).
    // Sombra de la nube en el suelo: casi toda la luz directa (cúmulo espeso ~85 %), no la mitad.
    // Con foto real la sombra de la nube ya está en la imagen: no se añade otra.
    float sombraNube = 0.85 * smoothstep(0.05, 0.6, nubeSol) * (1.0 - foto);
    vec3 suelo = base * (solIrr * (1.0 - sombraNube) + cieloIrr) * RECIPROCAL_PI;
    // Mar como superficie de Fresnel (índice 1,33): refleja el cielo, poco mirando abajo (2 %) y mucho a ras (limbo).
    float nv = max(dot(n, V), 0.02);
    float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
    suelo += agua * fr * cieloN * RECIPROCAL_PI * 1.6 * (1.0 - 0.6 * sombraNube);
    // Sunglint de Cox y Munk (1954): pendientes del oleaje gaussianas con varianza 0,003 + 0,00512·viento (viento
    // 6 m/s): un brillo ancho y suave, de decenas de grados, como en las fotos de la ISS; no un punto de Phong.
    vec3 H = normalize(sol + V);
    float cb = max(dot(n, H), 1e-3);
    float pend = exp(-(1.0 - cb * cb) / (cb * cb) / SIGMA2_OLEAJE) / (PI * SIGMA2_OLEAJE);
    float frH = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float mu0 = dot(n, sol);
    vec3 eSol = solIrrN / max(mu0, 0.05);
    suelo += brilloSol * eSol * frH * pend / (4.0 * nv * cb * cb * cb * cb) * agua * step(0.0, mu0) * (1.0 - smoothstep(0.05, 0.6, nubes)) * (1.0 - sombraNube);
    // Nubes con volumen: la densidad hace de altura (cúmulo de ~2 km) y su pendiente las ilumina como relieve: cara al Sol
    // clara, cara opuesta en sombra; bordes finos traslúcidos. Derivada con un paso de 1 km (la tesela fina).
    vec2 du = vec2(KM_UV.x / coslat, 0.0);
    vec2 dv = vec2(0.0, KM_UV.y);
    float gx = hayTex > 0.5 ? (nubesEn(vUv + du) - nubesEn(vUv - du)) * 0.5 : 0.0;
    float gy = hayTex > 0.5 ? (nubesEn(vUv + dv) - nubesEn(vUv - dv)) * 0.5 : 0.0;
    vec3 nNube = normalize(m * normalize(arriba - (este * gx + norte * gy) * ALTO_NUBE_KM));
    float relN = clamp(0.30 + 0.70 * max(dot(nNube, sol), 0.0) / max(mu0, 0.12), 0.25, 1.35);
    // Opacidad: la nube fina deja ver el mar (borde suave); la espesa tapa y es más blanca (albedo 0,55 → 0,9).
    // Borde suave: la opacidad sale de la densidad promediada en ±1 km (las mismas cuatro muestras del relieve); la
    // máscara de VIIRS salta de 0 a 1 en un texel y daba recortes blancos de borde duro.
    float nubesSuaves = hayTex > 0.5 ? (2.0 * nubes + nubesEn(vUv + du) + nubesEn(vUv - du) + nubesEn(vUv + dv) + nubesEn(vUv - dv)) / 6.0 * nubesVis : 0.0;
    float alfaN = smoothstep(0.02, 0.75, nubesSuaves) * (1.0 - foto);
    vec3 nube = vec3(0.55 + 0.35 * smoothstep(0.2, 0.9, nubes)) * (solIrrN * relN + cieloN) * RECIPROCAL_PI;
    vec3 sup = mix(suelo, nube, alfaN);
    // Noche: luces de ciudad (Black Marble), cálidas, bajo las nubes; se apagan con el crepúsculo.
    float dia = smoothstep(-0.12, 0.08, dot(n, sol));
    sup += vec3(1.0, 0.70, 0.35) * ax.b * ax.b * (1.0 - dia) * (1.0 - 0.7 * nubes) * 0.02;
    vec3 trans;
    vec3 aire = GetSkyRadianceToPoint(cam, P, 0.0, sol, trans);
    // Balance de blancos automático (como la cámara de la ISS): con el Sol a 30° la luz que llega al suelo cruza ~2 masas
    // de aire y pierde azul; sin compensarla las nubes salían salmón (141, 124, 123 en vez de casi blancas). Se divide
    // por el color de la luz (Sol + cielo) del punto bajo la cámara, normalizado a su luminancia.
    vec3 bajo = normalize(cam) * (ATMOSPHERE.bottom_radius + 0.02);
    vec3 cieloB;
    vec3 luzB = GetSunAndSkyIrradiance(bajo, normalize(cam), sol, cieloB) + cieloB;
    float lumB = max(dot(luzB, vec3(0.2126, 0.7152, 0.0722)), 1e-6);
    vec3 wb = mix(vec3(1.0), lumB / max(luzB, vec3(1e-6)), 0.9);
    // El balance se aplica a la luz reflejada por el suelo y las nubes, no al aire que se interpone: aplicado también al
    // aire, la bruma del borde salía malva (rojo subido, azul bajado) junto al limbo azul (que no lleva balance), una
    // franja violácea que no tiene ninguna foto de la ISS (iss056e201248: bruma azul clara continua hasta el limbo; 12-11).
    // Bruma del horizonte: donde el aire pesa (transmitancia baja, mirada rasante), azul de día; naranja solo al terminador.
    float pesoAire = 1.0 - dot(trans, vec3(0.2126, 0.7152, 0.0722));
    vec3 color = limboDiurno(sup * mix(vec3(1.0), trans, aireRelevo) * wb + aire * aireRelevo, dot(n, sol), smoothstep(0.15, 0.6, pesoAire) * aireRelevo);
    vec3 cam0 = acabadoCamara(tonoAtm(color));
    vec3 salida = nivelesCamara(cam0);
    // Las nubes de la foto VIIRS del día no pasan por alfaN (van dentro de la foto): se apartan por su luz (blancas, claras).
    float wMar = agua * (1.0 - alfaN) * (1.0 - smoothstep(0.28, 0.45, dot(salida, vec3(0.2126, 0.7152, 0.0722))));
    if (wMar > 0.0 && (marRelevo.x > 0.0 || marRelevo.y != 1.0 || marRelevo.z < 1.0 || marRelevo.w > 0.0)) {
      vec3 m0 = mix(salida, nivelesLuz(cam0, negro), marRelevo.x);
      if (marRelevo.w > 0.0) m0 = nivelesLuz(m0, marRelevo.w);
      float Ym = dot(m0, vec3(0.2126, 0.7152, 0.0722));
      m0 = max(mix(vec3(Ym), m0, marRelevo.y), 0.0);
      if (marRelevo.z < 1.0) m0 = topeSaturacion(m0, marRelevo.z);
      salida = mix(salida, m0, wMar);
    }
    if (wMar > 0.0 && marAire > 0.0) {
      vec3 V = 1.0 - (1.0 - salida) * (1.0 - vec3(${TINTE_AIRE_ORBITA.map((v) => (v / 255).toFixed(4)).join(', ')}) * (${AIRE_MAR_ORBITA.toFixed(3)} * marAire));
      V = topeSaturacion(V, 1.0 - ${(1 - MAR_TOPE_ORBITA).toFixed(3)} * marAire);
      salida = mix(salida, V, wMar);
    }
    // Nubes del relevo blancas y sin quemar (14-11): con la exposición del relevo, las nubes que entran con el giro
    // (t39,25 del reel Necoclí → ISS) salían crema lisa (224, 216, 169) y el crítico las medía como tierra quemada (croma
    // 0,22). Con el Sol a ≥ 35° una nube es blanca (NASA iss056e201248). Solo la capa de nubes (alfaN), no el suelo: blanquear
    // todo lo claro escarchaba el desierto de La Guajira.
    // En toda la subida (rigorNubes), no solo con los niveles del mar: con el mar atado al giro (marDesde) las nubes que
    // entraban antes (nubesDesde) salían rosadas en t39 (23-11).
    if (alfaN > 0.0 && (rigorNubes > 0.0 || marRelevo.x > 0.0 || marRelevo.y != 1.0 || marRelevo.z < 1.0 || marRelevo.w > 0.0)) {
      float lN = dot(salida, vec3(0.2126, 0.7152, 0.0722));
      salida = mix(salida, vec3(min(lN, 0.82)), 0.9 * alfaN);
    }
    gl_FragColor = vec4(salida, 1.0);
    if (depura > 0.5) gl_FragColor = vec4(depura < 1.5 ? base : depura < 2.5 ? acabadoCamara(tonoAtm(sup * wb)) : acabadoCamara(tonoAtm(aire)) + vec3(0.0, 0.0, length(trans) < 0.05 ? 1.0 : 0.0), 1.0);
  }`;

const FRAG_LIMBO = /* glsl */ `
  uniform vec3 sol; uniform vec3 centro; uniform float radio; uniform float holgura;
  varying vec3 vMundo;
  #include <common>
  ${GLSL_ATMOSFERA}
  ${GLSL_LIMBO_DIURNO}
  void main() {
    vec3 o = cameraPosition - centro;
    vec3 v = normalize(vMundo - cameraPosition);
    float t = -dot(o, v); vec3 c = o + v * t;
    // La esfera de la Tierra es un poliedro: entre vértices su borde queda hasta ~1 km por DENTRO de la esfera exacta.
    // Descartar con el radio exacto dejaba ahí una ranura negra a trozos sobre el limbo (línea discontinua, 12-11). Se
    // descarta solo dentro de radio − holgura; donde la malla sí está, la prueba de profundidad ya oculta el limbo.
    float rd = radio - holgura;
    if (dot(c, c) < rd * rd && t > 0.0) discard;
    vec3 trans;
    vec3 L = GetSkyRadiance(o * kAtm, v, 0.0, sol, trans);
    // Altura del Sol en el punto tangente (el más bajo del rayo): de día limbo azul, naranja solo junto al terminador.
    gl_FragColor = vec4(acabadoCamara(tonoAtm(limboCian(limboDiurno(L, dot(normalize(c), sol), 1.0), dot(normalize(c), sol)))), 1.0);
  }`;

/** Tierra (esfera de radio km) y su atmósfera; `actualizar` pone el Sol y el centro de cada fotograma. */
/**
 * Acabado de la cámara en órbita (13-11): exposición, balance de blancos y saturación tras el tono de la atmósfera,
 * calibrados con execution/medir_tierra_orbital.py contra las fotos de la NASA desde la ISS (scripts/qa/calibracion-juez/nasa).
 */
export const ACABADO_ORBITA = {exposicion: 4.4, balance: [1.08, 1, 0.92] as [number, number, number], saturacion: 0.55};
export const crearTierraReal = (radioKm: number) => {
  const t = lista;
  const comunes = () => ({sol: {value: new THREE.Vector3(1, 0, 0)}, centro: {value: new THREE.Vector3()}, radio: {value: radioKm},
    acabado: {value: new THREE.Vector4(ACABADO_ORBITA.balance[0], ACABADO_ORBITA.balance[1], ACABADO_ORBITA.balance[2], ACABADO_ORBITA.saturacion)},
    negro: {value: 0},
    ...uniformesAtmosfera(t?.tablas ?? null)});
  const mat = new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {...comunes(), mapa: {value: t?.color ?? null}, relieve: {value: t?.relieve ?? null}, aux: {value: t?.aux ?? null},
      hayTex: {value: t ? 1 : 0}, hNubes: {value: 6 / radioKm}, giro: {value: new THREE.Matrix3()}, nubesVis: {value: 1}, rigorNubes: {value: 0}, aireRelevo: {value: 1}, brilloSol: {value: 1}, marRelevo: {value: new THREE.Vector4(0, 1, 1, 0)}, marAire: {value: 0}, depura: {value: 0},
      detMapa: {value: null}, detAux: {value: null}, detRect: {value: new THREE.Vector4(0, 0, 1, 1)}, hayDet: {value: 0},
      detMapa2: {value: null}, detAux2: {value: null}, detRect2: {value: new THREE.Vector4(0, 0, 1, 1)}, hayDet2: {value: 0},
      detReal: {value: null}, detReal2: {value: null},
      detMapa3: {value: null}, detAux3: {value: null}, detReal3: {value: null}, detRect3: {value: new THREE.Vector4(0, 0, 1, 1)}, hayDet3: {value: 0}}});
  mat.uniforms.kAtm.value = SUELO_KM / radioKm;
  // Exposición de cámara en órbita (suelo de día sin quemar: azul del mar y nubes blancas, como las fotos de la ISS).
  mat.uniforms.exposicion.value = 3.2;
  const tierra = new THREE.Mesh(new THREE.SphereGeometry(radioKm, 256, 128), mat);
  const matL = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vMundo; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vMundo = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: FRAG_LIMBO, uniforms: comunes(), side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false});
  matL.uniforms.kAtm.value = SUELO_KM / radioKm;
  matL.uniforms.exposicion.value = 3.2;
  // Flecha máxima de una cara de la esfera de 256 × 128 respecto a la esfera exacta (≈ 0,96 km), con margen.
  (matL.uniforms as Record<string, THREE.IUniform>).holgura = {value: radioKm * (1 - Math.cos(Math.PI / 256) ** 2) * 1.6};
  const limbo = new THREE.Mesh(new THREE.SphereGeometry((radioKm * TECHO_KM) / SUELO_KM, 192, 96), matL);
  tierra.add(limbo);
  const actualizar = (sol: THREE.Vector3) => {
    tierra.updateMatrixWorld();
    for (const m of [mat, matL]) {
      m.uniforms.sol.value.copy(sol);
      m.uniforms.centro.value.setFromMatrixPosition(tierra.matrixWorld);
    }
    mat.uniforms.giro.value.setFromMatrix4(new THREE.Matrix4().extractRotation(tierra.matrixWorld));
  };
  /** Pone (o quita) la tesela de detalle de alta resolución bajo la órbita. */
  const fijarDetalle = (d: DetalleTierra | null, fino: DetalleTierra | null = null, origen: DetalleTierra | null = null) => {
    mat.uniforms.hayDet3.value = origen ? 1 : 0;
    mat.uniforms.detMapa3.value = origen?.color ?? null;
    mat.uniforms.detAux3.value = origen?.aux ?? null;
    mat.uniforms.detReal3.value = origen?.real ?? null;
    if (origen) mat.uniforms.detRect3.value.copy(origen.rect);
    mat.uniforms.hayDet.value = d ? 1 : 0;
    mat.uniforms.detMapa.value = d?.color ?? null;
    mat.uniforms.detAux.value = d?.aux ?? null;
    mat.uniforms.detReal.value = d?.real ?? null;
    if (d) mat.uniforms.detRect.value.copy(d.rect);
    mat.uniforms.hayDet2.value = fino ? 1 : 0;
    mat.uniforms.detMapa2.value = fino?.color ?? null;
    mat.uniforms.detAux2.value = fino?.aux ?? null;
    mat.uniforms.detReal2.value = fino?.real ?? null;
    if (fino) mat.uniforms.detRect2.value.copy(fino.rect);
  };
  /** Acabado de cámara (exposición, balance, saturación): por defecto ACABADO_ORBITA; `eeAjusteTierra` lo cambia en pruebas. */
  const ajustar = (a: Partial<typeof ACABADO_ORBITA> & {depura?: number; negro?: number; marNiveles?: number; marSaturacion?: number; marTope?: number; marNegro?: number; marAire?: number}) => {
    const x = {...ACABADO_ORBITA, ...a};
    mat.uniforms.depura.value = a.depura ?? 0;
    mat.uniforms.marRelevo.value.set(Math.min(1, Math.max(0, a.marNiveles ?? 0)), Math.max(0, a.marSaturacion ?? 1),
      Math.min(1, Math.max(0.05, a.marTope ?? 1)), Math.min(0.4, Math.max(0, a.marNegro ?? 0)));
    mat.uniforms.negro.value = Math.min(0.5, Math.max(0, a.negro ?? 0));
    mat.uniforms.marAire.value = Math.min(1, Math.max(0, a.marAire ?? 0));
    for (const m of [mat, matL]) {
      m.uniforms.exposicion.value = x.exposicion;
      m.uniforms.acabado.value.set(x.balance[0], x.balance[1], x.balance[2], x.saturacion);
    }
  };
  ajustar({});
  /** Cuánto se ven las nubes del día y la foto VIIRS (0–1): el relevo del mapa en la subida las hace entrar. */
  const fijarNubes = (k: number, rigor = 0, aire = 1, brillo = 1) => {
    mat.uniforms.brilloSol.value = Math.max(0, brillo);
    mat.uniforms.aireRelevo.value = Math.min(1, Math.max(0, aire));
    mat.uniforms.nubesVis.value = Math.min(1, Math.max(0, k));
    mat.uniforms.rigorNubes.value = Math.min(1, Math.max(0, rigor));
  };
  return {tierra, actualizar, fijarDetalle, ajustar, fijarNubes, conTexturas: Boolean(t)};
};

// ── Tesela de detalle bajo la órbita (queja del 10-11: «la Tierra desde el espacio se ve borrosa») ──────────────────
// La textura global (8192 px de color, 4096 de nubes) da ~5 km de color y ~10 km de nube por texel: a 400 km de altura
// un píxel de vídeo 1080p cerca del nadir abarca ~1 km, así que el suelo y las nubes salían como manchas. Bajo la órbita
// se carga un rectángulo de ~36° × 24° con las mismas capas oficiales de NASA GIBS (WMTS EPSG:4326, nivel 6, 512 px por
// 4,5°: ~1 km por texel): color Blue Marble NG (500 m) y nubes reales VIIRS True Color del mismo día que la global
// (20-10-2026, Suomi NPP; los huecos entre pasadas, con NOAA-20). La nube se saca con la fórmula de
// scripts/espacio/texturas-tierra.py (blanca, poco saturada y más clara que el suelo). Dominio público (NASA, uso libre
// con crédito: «NASA GIBS / Blue Marble NG; VIIRS (NASA/NOAA)»). Sin red, la vista sigue con la global (aviso en consola).
export type DetalleTierra = {color: THREE.Texture; aux: THREE.Texture; real: THREE.Texture; rect: THREE.Vector4; lon: [number, number]; lat: [number, number]};
export const GIBS_WMTS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';
export const FECHA_NUBES = '2026-10-20';
export const NIVEL_DETALLE = 6;
const LADO = 512;
const detalles = new Map<string, Promise<DetalleTierra | null>>();
/** Grados por tesela del nivel z (GIBS EPSG:4326: 2 × 1 teselas de 288° en el nivel 0, origen en (−180, 90)). */
export const gradosTesela = (z: number) => 288 / 2 ** z;
/** Teselas del rectángulo que cubre lo visible desde la órbita: centrado unos 7° por delante de la marcha. */
export const NIVEL_FINO = 7;
/** Medio ancho (lon, lat) y avance (°) de cada tesela: la de ~1 km cubre lo visible; la fina, el suelo cercano. */
export const ZONA_DETALLE = {grueso: {semiLon: 18, semiLat: 12, delante: 7}, fino: {semiLon: 9, semiLat: 6, delante: 3}};
export const teselasDetalle = (lon: number, lat: number, rumbo: number, z = NIVEL_DETALLE, zona = ZONA_DETALLE.grueso) => {
  const g = gradosTesela(z);
  const r = (rumbo * Math.PI) / 180;
  const cLat = Math.max(-70, Math.min(70, lat + zona.delante * Math.cos(r)));
  const cLon = lon + (zona.delante * Math.sin(r)) / Math.max(0.3, Math.cos((cLat * Math.PI) / 180));
  const c0 = Math.max(0, Math.floor((cLon - zona.semiLon + 180) / g));
  const c1 = Math.min(Math.round(360 / g) - 1, Math.floor((cLon + zona.semiLon + 180) / g));
  const f0 = Math.max(0, Math.floor((90 - (cLat + zona.semiLat)) / g));
  const f1 = Math.min(Math.round(180 / g) - 1, Math.floor((90 - (cLat - zona.semiLat)) / g));
  return {z, g, c0, c1, f0, f1, lon: [-180 + c0 * g, -180 + (c1 + 1) * g] as [number, number], lat: [90 - (f1 + 1) * g, 90 - f0 * g] as [number, number]};
};
/**
 * Descargas de teselas de la vista espacial con cola y reintento (13-11). Las teselas de la órbita (NASA GIBS: tres mosaicos
 * de ~100 teselas cada uno) y las del relevo (foto del mapa y su luz, ~200) se pedían todas a la vez: con GIBS respondiendo,
 * Chromium agotaba sus peticiones en vuelo (net::ERR_INSUFFICIENT_RESOURCES), fallaban teselas de la foto del mapa y el
 * relevo caía a Blue Marble sin la luz del mapa (Tierra casi negra en t38,5–39,5 del reel Necoclí → ISS: luz 0,30 → 0,14).
 * Como mucho DESCARGAS_A_LA_VEZ en vuelo; una que falla se reintenta (REINTENTOS) antes de darla por perdida.
 */
export const DESCARGAS_A_LA_VEZ = 24;
const REINTENTOS = 2;
let enVuelo = 0;
const esperando: (() => void)[] = [];
const entra = () => {
  enVuelo++;
  const g = globalThis as {eeDescargasMax?: number};
  g.eeDescargasMax = Math.max(g.eeDescargasMax ?? 0, enVuelo);
};
const turno = () => new Promise<void>((ok) => {
  if (enVuelo < DESCARGAS_A_LA_VEZ) { entra(); ok(); } else esperando.push(() => { entra(); ok(); });
});
const soltar = () => {
  enVuelo--;
  esperando.shift()?.();
};
const unaImagen = (url: string) => new Promise<HTMLImageElement | null>((ok) => {
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.onload = () => ok(im);
  im.onerror = () => ok(null);
  im.src = url;
});
const imagen = async (url: string) => {
  for (let i = 0; i <= REINTENTOS; i++) {
    await turno();
    const im = await unaImagen(url).finally(soltar);
    if (im) return im;
  }
  return null;
};
/** Peticiones de teselas en vuelo ahora mismo (pruebas: nunca más de DESCARGAS_A_LA_VEZ). */
export const descargasEnVuelo = () => enVuelo;
const mosaico = async (capa: string, fecha: string, matriz: string, ext: string, t: ReturnType<typeof teselasDetalle>) => {
  const W = (t.c1 - t.c0 + 1) * LADO;
  const H = (t.f1 - t.f0 + 1) * LADO;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d', {willReadFrequently: true})!;
  let bien = 0;
  const trabajos: Promise<void>[] = [];
  for (let f = t.f0; f <= t.f1; f++) {
    for (let col = t.c0; col <= t.c1; col++) {
      trabajos.push(imagen(`${GIBS_WMTS}/${capa}/default/${fecha}/${matriz}/${t.z}/${f}/${col}.${ext}`).then((im) => {
        if (!im) return;
        c.drawImage(im, (col - t.c0) * LADO, (f - t.f0) * LADO, LADO, LADO);
        bien++;
      }));
    }
  }
  await Promise.all(trabajos);
  return {cv, c, W, H, completo: bien === trabajos.length};
};
/** Nivel de la foto del mapa (Web Mercator) para el respaldo: z8 ≈ 0,6 km por píxel, como la tesela fina de GIBS (0,49). */
export const NIVEL_MAPA_RESPALDO = 8;
/**
 * Respaldo de la tesela fina sin red a NASA GIBS: mosaico de la foto del mapa (hiperreal/{z}/{x}/{y}.jpg, Web Mercator)
 * reproyectado fila a fila al rectángulo lon/lat de la tesela (equirrectangular). null si falta alguna tesela.
 */
const detalleDelMapa = async (t: ReturnType<typeof teselasDetalle>, luz?: {url: string; opacidad: number}): Promise<DetalleTierra | null> => {
  const z = NIVEL_MAPA_RESPALDO;
  const n = 2 ** z;
  const xDe = (lon: number) => ((lon + 180) / 360) * n;
  const yDe = (lat: number) => ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * n;
  const x0 = Math.floor(xDe(t.lon[0])), x1 = Math.min(n - 1, Math.floor(xDe(t.lon[1]) - 1e-9));
  const y0 = Math.floor(yDe(t.lat[1])), y1 = Math.min(n - 1, Math.floor(yDe(t.lat[0]) - 1e-9));
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return null;
  const T = 256;
  const merc = document.createElement('canvas');
  merc.width = (x1 - x0 + 1) * T;
  merc.height = (y1 - y0 + 1) * T;
  const cm = merc.getContext('2d')!;
  let faltan = 0;
  const trabajos: Promise<void>[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      trabajos.push(imagen(new URL(`hiperreal/${z}/${x}/${y}.jpg`, document.baseURI).href).then((im) => {
        if (!im) { faltan++; return; }
        cm.drawImage(im, (x - x0) * T, (y - y0) * T, T, T);
      }));
    }
  }
  await Promise.all(trabajos);
  if (faltan) return null;
  // Luz del relieve del mapa (servidor/relieve-luz.mjs: sombreado, sombras proyectadas del sol del mapa y oclusión), la
  // MISMA tesela y opacidad que pinta el mapa encima de la foto: el relevo hereda su luz y su relieve por construcción.
  if (luz) {
    cm.globalAlpha = luz.opacidad;
    await Promise.all(Array.from({length: (y1 - y0 + 1) * (x1 - x0 + 1)}, (_, i) => {
      const x = x0 + (i % (x1 - x0 + 1));
      const y = y0 + Math.floor(i / (x1 - x0 + 1));
      return imagen(new URL(luz.url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), document.baseURI).href)
        .then((im) => { if (im) cm.drawImage(im, (x - x0) * T, (y - y0) * T, T, T); });
    }));
    cm.globalAlpha = 1;
  }
  const W = (t.c1 - t.c0 + 1) * LADO;
  const H = (t.f1 - t.f0 + 1) * LADO;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const sx = ((xDe(t.lon[0]) - x0) * T), ex = ((xDe(t.lon[1]) - x0) * T);
  for (let f = 0; f < H; f++) {
    const lat = t.lat[1] - ((f + 0.5) / H) * (t.lat[1] - t.lat[0]);
    const my = (yDe(lat) - y0) * T;
    c.drawImage(merc, sx, Math.max(0, my - 0.5), ex - sx, 1, 0, f, W, 1);
  }
  const color = new THREE.CanvasTexture(cv);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 8;
  // Sin foto del día ni dato de nube: G (foto) = 0 y A (dato de nube válido) = 0, así las nubes de las teselas de debajo
  // (VIIRS de la órbita, global) siguen viéndose aquí cuando la cámara sube (con A = 1 quedaba un hueco sin nubes).
  const cvA = document.createElement('canvas');
  cvA.width = cvA.height = 4;
  const aux = new THREE.CanvasTexture(cvA);
  aux.colorSpace = THREE.NoColorSpace;
  aux.premultiplyAlpha = false;
  const rect = new THREE.Vector4((t.lon[0] + 180) / 360, (t.lat[0] + 90) / 180, (t.lon[1] + 180) / 360, (t.lat[1] + 90) / 180);
  (globalThis as {eeDetalleRespaldo?: number}).eeDetalleRespaldo = ((globalThis as {eeDetalleRespaldo?: number}).eeDetalleRespaldo ?? 0) + 1;
  return {color, aux, real: color, rect, lon: t.lon, lat: t.lat};
};
/**
 * Tesela fina hecha con la foto del MAPA (hiperreal) y su luz del relieve: la del relevo mapa → vista espacial (13-11).
 * Así el primer cuadro 3D es el suelo del último cuadro del mapa (misma foto, misma luz), no otra imagen.
 */
export const cargarDetalleMapa = (lon: number, lat: number, rumbo: number, zona: Partial<typeof ZONA_DETALLE.fino>, luz?: {url: string; opacidad: number}) => {
  const t = teselasDetalle(lon, lat, rumbo, NIVEL_FINO, {...ZONA_DETALLE.fino, ...zona});
  const clave = `mapa/${t.z}/${t.c0}-${t.c1}/${t.f0}-${t.f1}/${luz?.url ?? ''}`;
  const ya = detalles.get(clave);
  if (ya) return ya;
  const p = detalleDelMapa(t, luz).catch(() => null);
  detalles.set(clave, p);
  return p;
};
/** Carga (una vez por zona) la tesela de detalle bajo [lon, lat] con rumbo de marcha (°). */
export const cargarDetalleTierra = (lon: number, lat: number, rumbo: number, fino = false, zonaFina: Partial<typeof ZONA_DETALLE.fino> = {}) => {
  const zona = fino ? {...ZONA_DETALLE.fino, ...zonaFina} : ZONA_DETALLE.grueso;
  const t = fino ? teselasDetalle(lon, lat, rumbo, NIVEL_FINO, zona) : teselasDetalle(lon, lat, rumbo);
  const clave = `${t.z}/${t.c0}-${t.c1}/${t.f0}-${t.f1}`;
  const ya = detalles.get(clave);
  if (ya) return ya;
  const p = (async (): Promise<DetalleTierra | null> => {
    const [bm, snpp, noaa] = await Promise.all([
      mosaico('BlueMarble_NextGeneration', 'default', '500m', 'jpeg', t),
      mosaico('VIIRS_SNPP_CorrectedReflectance_TrueColor', FECHA_NUBES, '250m', 'jpg', t),
      mosaico('VIIRS_NOAA20_CorrectedReflectance_TrueColor', FECHA_NUBES, '250m', 'jpg', t),
    ]);
    if (!bm.completo) {
      // Sin NASA GIBS (13-11): el suelo fino sale de la MISMA foto que pinta el mapa (Sentinel-2 de servidor/hiperreal,
      // con su caché local), así el relevo nunca cae a la Tierra global de ~5 km ampliada (velo blando). Sin nubes del día.
      const alt = fino ? await detalleDelMapa(t) : null;
      if (alt) return alt;
      console.warn('[órbita] sin la tesela de detalle (NASA GIBS no responde): sigue la Tierra global');
      return null;
    }
    const {W, H} = bm;
    const suelo = bm.c.getImageData(0, 0, W, H).data;
    const a = snpp.c.getImageData(0, 0, W, H).data;
    const b = noaa.c.getImageData(0, 0, W, H).data;
    const cvA = document.createElement('canvas');
    cvA.width = W;
    cvA.height = H;
    const cA = cvA.getContext('2d')!;
    const out = cA.createImageData(W, H);
    const o = out.data;
    // Foto real del día (12-11, «la Tierra desde el espacio sigue burda»): la VIIRS True Color ya trae las nubes con su
    // forma, su relieve y su sombra, el mar con su color y la tierra natural, como las fotos de la ISS. Donde hay
    // pasada del satélite manda la foto; en los huecos entre pasadas, Blue Marble con la nube extraída (lo de antes).
    const cvR = document.createElement('canvas');
    cvR.width = W;
    cvR.height = H;
    const cR = cvR.getContext('2d')!;
    const real = cR.createImageData(W, H);
    const rr = real.data;
    for (let i = 0; i < o.length; i += 4) {
      // Nube del día (scripts/espacio/texturas-tierra.py): brillo mínimo de canal, poco saturado, sobre el suelo.
      const huecoA = Math.max(a[i], a[i + 1], a[i + 2]) < 5;
      const px = huecoA ? b : a;
      const hueco = huecoA && Math.max(b[i], b[i + 1], b[i + 2]) < 5;
      const mx = Math.max(px[i], px[i + 1], px[i + 2]) / 255;
      const mn = Math.min(px[i], px[i + 1], px[i + 2]) / 255;
      const m = mn * Math.min(1, Math.max(0, 1 - (mx - mn - 0.06) / 0.14));
      const s = Math.min(suelo[i], suelo[i + 1], suelo[i + 2]) / 255;
      const nube = Math.pow(Math.min(1, Math.max(0, (m - Math.max(s, 0.3) - 0.04) / 0.45)), 0.9);
      o[i] = hueco ? 0 : Math.round(nube * 255);
      o[i + 1] = hueco ? 0 : 255;
      rr[i] = px[i];
      rr[i + 1] = px[i + 1];
      rr[i + 2] = px[i + 2];
      rr[i + 3] = 255;
      o[i + 2] = 0;
      o[i + 3] = hueco ? 0 : 255;
    }
    cA.putImageData(out, 0, 0);
    cR.putImageData(real, 0, 0);
    // La bandera de foto (canal G) se funde ~8 texels en el borde de cada hueco: sin costura entre foto y Blue Marble.
    const cvF = document.createElement('canvas');
    cvF.width = W;
    cvF.height = H;
    const cF = cvF.getContext('2d')!;
    cF.filter = 'blur(4px)';
    cF.drawImage(cvA, 0, 0);
    const borrosa = cF.getImageData(0, 0, W, H).data;
    for (let i = 0; i < o.length; i += 4) o[i + 1] = Math.min(o[i + 1], borrosa[i + 1]);
    cA.putImageData(out, 0, 0);
    const realTex = new THREE.CanvasTexture(cvR);
    realTex.colorSpace = THREE.SRGBColorSpace;
    realTex.anisotropy = 16;
    const color = new THREE.CanvasTexture(bm.cv);
    color.colorSpace = THREE.SRGBColorSpace;
    color.anisotropy = 8;
    // El canal A guarda «dato válido»: sin premultiplicar, para que el blanco de la nube no se apague en los huecos.
    const aux = new THREE.CanvasTexture(cvA);
    aux.colorSpace = THREE.NoColorSpace;
    aux.premultiplyAlpha = false;
    aux.anisotropy = 8;
    const rect = new THREE.Vector4((t.lon[0] + 180) / 360, (t.lat[0] + 90) / 180, (t.lon[1] + 180) / 360, (t.lat[1] + 90) / 180);
    return {color, aux, real: realTex, rect, lon: t.lon, lat: t.lat};
  })().catch((e) => {
    console.warn('[órbita] tesela de detalle:', e);
    return null;
  });
  detalles.set(clave, p);
  return p;
};
