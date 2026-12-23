// Partículas suaves sin búfer de profundidad (23-12, plan three-brutal tarea 2). Las bocanadas de humo, polvo y vapor son
// cuadros de cara a la cámara a profundidad constante: donde el suelo, la mesa de Starship o una fachada cruzan ese plano,
// la prueba de profundidad las corta en una RECTA (el plano del cuadro contra el de la superficie). Las capas Three.js
// comparten el búfer de profundidad de MapLibre y no lo pueden leer, así que la superficie que cada fragmento tiene detrás
// se calcula con lo que se sabe de ella:
//  (a) el suelo: plano horizontal a la cota del terreno del efecto (el grupo que la declara con `declararSuelo`);
//  (b) los edificios: mapa de alturas de los edificios alrededor (textura R = altura en m, `declararAlturas`), recorrido
//      por el rayo hasta el fundido;
//  (c) piezas opacas de forma conocida (tablero de la mesa y columnas de la torre de Starship): cajas (`declararCajas`).
// El fragmento se lleva a 3D deshaciendo la proyección (la matriz inversa de proyección × vista × modelo, calculada en la CPU
// en doble precisión para cada objeto) y su opacidad se funde con la distancia a esa superficie, proporcional al radio de la
// bocanada: la base de la nube se aclara y se ensancha sobre el suelo en vez de cortarse (referencias/humo/FUENTES.md).
// Suelo: altura del punto sobre el plano (también de canto: con la distancia por el rayo, a 3° de elevación la franja de
// fundido medía el 5 % de la de cenit y el corte seguía siendo una recta). Cajas y edificios: lo que el rayo encuentra
// DETRÁS del fragmento dentro del fundido (lo de delante ya lo tapa la profundidad).
// Coste: cada variante es un #define (SUAVE, SUAVE_CAJAS n, SUAVE_ALTURAS); sin declaración en ningún antepasado el
// sombreador es el de siempre, byte a byte. El factor se calcula antes del ruido de la bocanada: donde da 0 se descarta
// sin calcular la densidad (lo que no se ve no se calcula).
import * as THREE from 'three';

/** Fundido = K × radio de la bocanada (en el suelo, en altura; en cajas y edificios, por el rayo). */
export const SUAVE_K = 0.9;
export const SUAVE_MAX_CAJAS = 6;
/** Erosión máxima de la densidad de la bocanada en la superficie (ver SUAVE_GLSL). */
export const SUAVE_EROSION = 0.8;
/** Pasos del rayo por el mapa de alturas (hasta la distancia de fundido). */
const PASOS_ALTURAS = 8;

/** El suelo del efecto: plano horizontal z = `z` en el marco de `g` (su grupo, ya a la cota del terreno). */
export const declararSuelo = (g: THREE.Object3D, z = 0) => {
  g.userData.sueloParticulas = z;
};
/** Cajas opacas (en el marco de `obj`) contra las que se funde el humo de `g` y sus hijos. */
export type CajaSuave = {obj: THREE.Object3D; caja: THREE.Box3};
export const declararCajas = (g: THREE.Object3D, cajas: CajaSuave[]) => {
  g.userData.cajasParticulas = cajas.slice(0, SUAVE_MAX_CAJAS);
};
/**
 * Mapa de alturas de los edificios en el marco de `g` (metros, z hacia arriba, el suelo en z = suelo declarado): textura con
 * la altura del edificio en el canal R (0–255 m, NearestFilter), que cubre el cuadrado [x0, x0 + lado] × [y0, y0 + lado]
 * (fila 0 en y0).
 */
export type AlturasSuave = {tex: THREE.Texture; x0: number; y0: number; lado: number};
export const declararAlturas = (g: THREE.Object3D, a: AlturasSuave | null) => {
  g.userData.alturasParticulas = a;
};

/** Uniformes del suavizado (uno por material: el marco de cada objeto es suyo). */
const uniformesSuaves = () => ({
  uSuaveInv: {value: new THREE.Matrix4()},
  uSuaveOjo: {value: new THREE.Vector3()},
  uSuaveSuelo: {value: new THREE.Vector4(0, 0, 1, 0)},
  uSuaveK: {value: SUAVE_K},
  uSuaveCaja: {value: Array.from({length: SUAVE_MAX_CAJAS}, () => new THREE.Matrix4())},
  uSuaveCajaOjo: {value: Array.from({length: SUAVE_MAX_CAJAS}, () => new THREE.Vector3())},
  uSuaveAlturas: {value: null as THREE.Texture | null},
  uSuaveAlt: {value: new THREE.Matrix4()},
  uSuaveRaster: {value: new THREE.Vector4(0, 0, 1, 1)},
});

/**
 * Declaraciones del sombreador (vértice y fragmento). eeSuave(p, ojo, r) da el factor de opacidad 0–1 del punto p (marco del
 * objeto) de una bocanada de radio r vista desde ojo.
 */
export const SUAVE_GLSL = /* glsl */ `
// Cuánto se come la densidad de la bocanada junto a la superficie (0 lejos de ella): con el fundido solo, la base de la
// nube era una recta difuminada (todas las bocanadas acaban a la misma altura); erosionando, los grumos más ralos se
// van antes y el contacto toma la forma del ruido de cada bocanada.
#define EE_EROSION ${SUAVE_EROSION.toFixed(3)}
#ifdef SUAVE
uniform mat4 uSuaveInv;
uniform vec3 uSuaveOjo;
uniform vec4 uSuaveSuelo;
uniform float uSuaveK;
#if SUAVE_CAJAS > 0
uniform mat4 uSuaveCaja[${SUAVE_MAX_CAJAS}];
uniform vec3 uSuaveCajaOjo[${SUAVE_MAX_CAJAS}];
#endif
#ifdef SUAVE_ALTURAS
uniform sampler2D uSuaveAlturas;
uniform mat4 uSuaveAlt;
uniform vec4 uSuaveRaster;
#endif
vec3 eeDesproyecta(vec4 clip) { vec4 h = uSuaveInv * clip; return h.xyz / h.w; }
float eeSuave(vec3 p, float r) {
  float F = max(uSuaveK * r, 1e-6);
  // (a) Suelo: altura sobre el plano (bajo él, nada).
  float f = clamp((dot(uSuaveSuelo.xyz, p) + uSuaveSuelo.w) / F, 0.0, 1.0);
  if (f <= 0.0) return 0.0;
#if SUAVE_CAJAS > 0 || defined(SUAVE_ALTURAS)
  vec3 dv = p - uSuaveOjo;
  float tp = length(dv);
#endif
#if SUAVE_CAJAS > 0
  // (c) Cajas (marco de la caja en [−1, 1]³, el ojo ya llevado a él en la CPU): el rayo del ojo (t = 0) al fragmento
  // (t = 1); lo que encuentra detrás del fragmento a menos del fundido (en t, F / distancia) fija el fundido.
  float Ft = F / max(tp, 1e-6);
  for (int i = 0; i < SUAVE_CAJAS; i++) {
    vec3 o = uSuaveCajaOjo[i];
    vec3 iv = 1.0 / ((uSuaveCaja[i] * vec4(p, 1.0)).xyz - o);
    vec3 a = (-1.0 - o) * iv, b = (1.0 - o) * iv;
    vec3 lo = min(a, b), hi = max(a, b);
    float t0 = max(max(lo.x, lo.y), lo.z), t1 = min(min(hi.x, hi.y), hi.z);
    if (t1 >= max(t0, 0.0) && t1 > 1.0) f = min(f, clamp((t0 - 1.0) / Ft, 0.0, 1.0));
  }
  if (f <= 0.0) return 0.0;
#endif
#ifdef SUAVE_ALTURAS
  // (b) Edificios: el rayo avanza desde el fragmento hasta la distancia de fundido por el mapa de alturas (en el marco del
  // grupo que lo declara: metros, el suelo en z = 0); la primera fachada o tejado que toca fija el fundido.
  vec3 d = dv / max(tp, 1e-9);
  vec3 q = (uSuaveAlt * vec4(p, 1.0)).xyz;
  vec3 dq = (uSuaveAlt * vec4(d, 0.0)).xyz;
  float escala = length(dq);
  dq /= max(escala, 1e-9);
  float Fq = F * escala;
  for (int k = 0; k <= ${PASOS_ALTURAS}; k++) {
    float s = Fq * float(k) / ${PASOS_ALTURAS}.0;
    if (s >= Fq * f) break;
    vec3 Q = q + dq * s;
    vec2 uv = (Q.xy - uSuaveRaster.xy) * uSuaveRaster.w;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
    float hb = textureLod(uSuaveAlturas, uv, 0.0).r * 255.0;
    if (Q.z < hb) { f = min(f, s / Fq); break; }
  }
#endif
  return f;
}
#endif
`;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _v4 = new THREE.Vector4();
const _pl = new THREE.Plane();
const _c = new THREE.Vector3();
const _s = new THREE.Vector3();

/** El antepasado más cercano (o el propio objeto) que declara `clave` en userData. */
const declarante = (o: THREE.Object3D, clave: string) => {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x.userData[clave] !== undefined) return x;
  return null;
};

/**
 * Funde con el suelo, las cajas y los edificios declarados en sus antepasados el material de un objeto de partículas (Points
 * o cuadros instanciados). El sombreador debe incluir SUAVE_GLSL y llamar a eeSuave dentro de `#ifdef SUAVE`. Las variantes
 * se fijan al pintar (onBeforeRender): sin nada declarado, el material queda como estaba.
 */
export const suavizarParticulas = (obj: THREE.Object3D, mat: THREE.ShaderMaterial) => {
  Object.assign(mat.uniforms, uniformesSuaves());
  const u = mat.uniforms;
  const previo = obj.onBeforeRender;
  obj.onBeforeRender = function (renderer, escena, camara, geo, material, grupo) {
    previo.call(this, renderer, escena, camara, geo, material, grupo);
    // Sin prueba de profundidad (halos y bolas de fuego que van encima del suelo a propósito) no hay corte que fundir.
    const gS = mat.depthTest === false ? null : declarante(obj, 'sueloParticulas');
    const gC = declarante(obj, 'cajasParticulas');
    const gA = declarante(obj, 'alturasParticulas');
    const cajas: CajaSuave[] = gC ? (gC.userData.cajasParticulas as CajaSuave[]) : [];
    const alt = gA ? (gA.userData.alturasParticulas as AlturasSuave | null) : null;
    // Variante: SUAVE si hay suelo; cajas y alturas, solo con él (su fundido parte del mismo factor).
    const def = mat.defines ?? (mat.defines = {});
    const quiere = gS ? `${cajas.length}|${alt ? 1 : 0}` : '';
    const tiene = def.SUAVE !== undefined ? `${def.SUAVE_CAJAS ?? 0}|${def.SUAVE_ALTURAS !== undefined ? 1 : 0}` : '';
    if (quiere !== tiene) {
      delete def.SUAVE; delete def.SUAVE_CAJAS; delete def.SUAVE_ALTURAS;
      if (gS) {
        def.SUAVE = '';
        def.SUAVE_CAJAS = cajas.length;
        if (alt) def.SUAVE_ALTURAS = '';
      }
      mat.needsUpdate = true;
    }
    if (!gS) return;
    obj.updateWorldMatrix(true, false);
    // (P · V · M)⁻¹ en doble precisión: del recorte al marco del objeto.
    _m.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse).multiply(obj.matrixWorld);
    u.uSuaveInv.value.copy(_m).invert();
    // El ojo: el punto que la cámara lleva al infinito (src/camara-capa3d.ts), en el marco del objeto.
    _v4.set(0, 0, 1, 0).applyMatrix4(u.uSuaveInv.value);
    if (Math.abs(_v4.w) > 1e-20) u.uSuaveOjo.value.set(_v4.x / _v4.w, _v4.y / _v4.w, _v4.z / _v4.w);
    const aObj = _m2.copy(obj.matrixWorld).invert();
    // Suelo: plano z = zs del declarante, llevado al marco del objeto.
    _pl.set(new THREE.Vector3(0, 0, 1), -(gS.userData.sueloParticulas as number));
    _pl.applyMatrix4(_m.multiplyMatrices(aObj, gS.matrixWorld));
    u.uSuaveSuelo.value.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    // Cajas: del marco del objeto al de cada caja ([−1, 1]³).
    cajas.forEach((c, i) => {
      c.obj.updateWorldMatrix(true, false);
      c.caja.getCenter(_c);
      c.caja.getSize(_s).multiplyScalar(0.5).max(new THREE.Vector3(1e-6, 1e-6, 1e-6));
      _m.makeScale(_s.x, _s.y, _s.z).setPosition(_c);
      u.uSuaveCaja.value[i].multiplyMatrices(c.obj.matrixWorld, _m).invert().multiply(obj.matrixWorld);
      u.uSuaveCajaOjo.value[i].copy(u.uSuaveOjo.value).applyMatrix4(u.uSuaveCaja.value[i]);
    });
    if (alt && gA) {
      u.uSuaveAlturas.value = alt.tex;
      u.uSuaveAlt.value.copy(gA.matrixWorld).invert().multiply(obj.matrixWorld);
      u.uSuaveRaster.value.set(alt.x0, alt.y0, alt.lado, 1 / alt.lado);
    }
  };
};

/**
 * Mapa de alturas de unos edificios (huellas en metros del marco del grupo, y al norte; altura en m) para declararAlturas:
 * lienzo de n × n con la altura en el rojo, como el de los reflejos del agua (src/ciudad-vida3d.ts, mapaAlturas).
 */
export const mapaAlturasEdificios = (edificios: {anillos: [number, number][][]; h: number}[], x0: number, y0: number, lado: number,
  n = 256): AlturasSuave | null => {
  if (!edificios.length || typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', {willReadFrequently: true});
  if (!g) return null;
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  const esc = n / lado;
  for (const e of [...edificios].sort((a, b) => a.h - b.h)) {
    g.fillStyle = `rgb(${Math.max(0, Math.min(255, Math.round(e.h)))},0,0)`;
    g.beginPath();
    for (const r of e.anillos) {
      r.forEach(([x, y], k) => (k ? g.lineTo((x - x0) * esc, (y - y0) * esc) : g.moveTo((x - x0) * esc, (y - y0) * esc)));
      g.closePath();
    }
    g.fill('evenodd');
  }
  const datos = g.getImageData(0, 0, n, n);
  const tex = new THREE.DataTexture(new Uint8Array(datos.data.buffer.slice(0)), n, n, THREE.RGBAFormat);
  tex.flipY = false;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return {tex, x0, y0, lado};
};
