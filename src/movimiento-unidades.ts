// Movimiento con vida de las unidades 3D que avanzan por una ruta (la estela de los buques vive en src/estelas.ts).
// - Tierra (carros, blindados, lanzadores): polvo levantado detrás (bocanadas de cara a la cámara), cuerpo que cabecea y
//   se balancea con la marcha y bandas de rodadura que corren por el costado bajo de las orugas.
// - Aire (aviones): estelas de condensación de los dos vórtices de punta de ala, que se quedan en el aire (en el marco
//   de la pieza resbalan hacia atrás con la velocidad) y, si se pide, llama de postquemador.
// Todo es función del tiempo t del proyecto (y de la semilla de la pieza), no del reloj ni de Math.random: el mismo
// fotograma sale igual en la vista previa y en el render del vídeo. El nivel de detalle sigue a src/optimizar3d.ts:
// con OPTIMIZAR_3D las bocanadas se reducen o se omiten en piezas pequeñas en pantalla (a 30 px un grano de polvo no se ve).
import * as THREE from 'three';
import {OPTIMIZAR_3D} from './optimizar3d';
import {rodajeDe, rodar, type Rodaje} from './ruedas3d';

/** `?mov=0` en la dirección apaga el movimiento con vida (para comparar antes y después). */
export const MOVIMIENTO_VIVO = typeof location === 'undefined' || new URLSearchParams(location.search).get('mov') !== '0';

export type TipoMov = 'tierra' | 'aire';

/** Bocanadas de polvo por carro a pleno detalle. */
const N_POLVO = 28;
/** Largo en píxeles CSS por debajo del cual no se pinta polvo, y por debajo del cual se pinta un tercio. */
const PX_SIN_POLVO = 14;
const PX_POCO_POLVO = 30;

const azar = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// ── Sombreadores ─────────────────────────────────────────────────────────────────

const VERT_POLVO = /* glsl */ `
attribute vec4 aS;
uniform float uT, uMarcha, uCola, uAncho, uRastro, uPuff, uZ;
uniform vec2 uRes;
varying vec2 vUv;
varying float vA;
void main() {
  float f = fract(aS.x + uT * 0.85);
  float lado = aS.y < 0.5 ? -1.0 : 1.0;
  // Nace junto a cada oruga, detrás, y se queda atrás (en el marco de la pieza) mientras sube y se abre.
  vec3 c = vec3(lado * uAncho * (0.75 + 0.45 * aS.z) + (aS.w - 0.5) * uAncho * 0.9 * f, uCola - f * uRastro, uZ + f * uPuff * 0.7);
  float r = uPuff * (0.3 + 0.9 * f) * (0.7 + 0.6 * aS.w);
  mat4 M = projectionMatrix * modelViewMatrix;
  vec4 p0 = M * vec4(c, 1.0);
  vec4 px = M * vec4(c + vec3(r, 0.0, 0.0), 1.0);
  vec4 py = M * vec4(c + vec3(0.0, r, 0.0), 1.0);
  vec2 n0 = p0.xy / p0.w;
  float rpx = max(length((px.xy / px.w - n0) * uRes * 0.5), length((py.xy / py.w - n0) * uRes * 0.5));
  gl_Position = p0;
  gl_Position.xy += position.xy * 2.0 * (rpx / (uRes * 0.5)) * p0.w;
  vUv = position.xy * 2.0;
  vA = pow(1.0 - f, 1.5) * smoothstep(0.0, 0.1, f) * uMarcha;
}`;

const FRAG_POLVO = /* glsl */ `
uniform float uOp;
uniform vec3 uCol;
varying vec2 vUv;
varying float vA;
void main() {
  float d = length(vUv);
  float a = smoothstep(1.0, 0.15, d);
  gl_FragColor = vec4(uCol, a * vA * 0.9 * uOp);
}`;

const VERT_PLANO = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Plano vertical del costado: vP = (y, z) de la pieza.
const VERT_LADO = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.yz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const RUIDO = /* glsl */ `
float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1.0, 0.0)), u.x), mix(azar(i + vec2(0.0, 1.0)), azar(i + vec2(1.0, 1.0)), u.x), u.y);
}`;

// Estela de condensación: dos vórtices de punta de ala. vP.y = distancia detrás de la cola (positiva hacia atrás).
const FRAG_CONDENSACION = /* glsl */ `
uniform float uT, uMarcha, uOp, uOff, uLargo, uVel;
varying vec2 vP;
${RUIDO}
void main() {
  float d = -vP.y;
  float f = d / uLargo;
  float a = 0.0;
  for (int k = 0; k < 2; k++) {
    float x = vP.x - (k == 0 ? -uOff : uOff);
    float w = 0.02 + 0.09 * f;
    a = max(a, exp(-(x * x) / (w * w)));
  }
  // El aire no se mueve: la textura se queda en el mundo y, en el marco de la pieza, resbala hacia atrás.
  float n = ruido(vec2(vP.x * 38.0, (d - uT * uVel) * 11.0)) * 0.6 + ruido(vec2(vP.x * 90.0, (d - uT * uVel) * 30.0)) * 0.4;
  float corte = smoothstep(0.0, 0.04, d) * (1.0 - smoothstep(0.35, 1.0, f));
  gl_FragColor = vec4(1.0, 1.0, 1.0, a * corte * (0.45 + 0.55 * n) * uMarcha * 0.85 * uOp);
}`;

// Llama de postquemador: núcleo blanco-azulado que pasa a naranja y se apaga; parpadea con el tiempo.
const FRAG_LLAMA = /* glsl */ `
uniform float uT, uOp, uSemilla, uMarcha;
varying vec2 vP;
void main() {
  float d = -vP.y;
  float pulso = 0.82 + 0.18 * sin(uT * 61.0 + uSemilla * 7.0) + 0.08 * sin(uT * 137.0 + uSemilla);
  float largo = 0.3 * pulso;
  float f = d / largo;
  if (f < 0.0 || f > 1.0) discard;
  float w = 0.03 * (1.0 - 0.75 * f);
  float g = exp(-(vP.x * vP.x) / (w * w));
  vec3 col = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.52, 0.12), smoothstep(0.0, 0.55, f));
  gl_FragColor = vec4(col, g * (1.0 - f) * uOp * uMarcha);
}`;

// Banda de rodadura: barras que corren a lo largo del costado bajo de la oruga. vP.x = a lo largo (y de la pieza). Solo en
// las piezas sin oruga de tejas reconocible (src/ruedas3d.ts); uRecorrido, en largos de pieza.
const FRAG_RODADURA = /* glsl */ `
uniform float uOp, uMarcha, uPaso, uRecorrido;
varying vec2 vP;
void main() {
  float u = fract((vP.x + uRecorrido) / uPaso);  // vP.x = y de la pieza; la banda corre hacia atrás
  float barra = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.55, 0.7, u));
  gl_FragColor = vec4(vec3(0.05, 0.055, 0.05), barra * 0.5 * uOp * uMarcha);
}`;

// ── Medidas de la pieza ──────────────────────────────────────────────────────────

type Medidas = {x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  /** Extensión de la parte baja (tren de rodaje) para las bandas de rodadura. */
  bajo: {x: number; y0: number; y1: number; z1: number} | null};
const medidas = new Map<string, Medidas>();

const medir = (clave: string, modelo: THREE.Object3D, orugas: boolean): Medidas => {
  const hecha = medidas.get(clave);
  if (hecha) return hecha;
  modelo.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(modelo);
  const m: Medidas = {x0: caja.min.x, x1: caja.max.x, y0: caja.min.y, y1: caja.max.y, z0: caja.min.z, z1: caja.max.z, bajo: null};
  if (orugas) {
    // Vértices del tercio bajo: el tren de rodaje. Su ancho y largo dan el sitio de las bandas.
    const corte = caja.min.z + (caja.max.z - caja.min.z) * 0.32;
    const v = new THREE.Vector3();
    let x = 0, y0 = Infinity, y1 = -Infinity, z1 = caja.min.z;
    modelo.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh || (me as unknown as THREE.InstancedMesh).isInstancedMesh || o.userData.lod === 'bajo') return;
      const pos = me.geometry?.attributes?.position;
      if (!pos) return;
      const mw = me.matrixWorld;
      const paso = Math.max(1, Math.floor(pos.count / 4000));
      for (let i = 0; i < pos.count; i += paso) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        if (v.z > corte) continue;
        x = Math.max(x, Math.abs(v.x));
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
        z1 = Math.max(z1, v.z);
      }
    });
    if (x > 0 && y1 > y0) m.bajo = {x, y0, y1, z1};
  }
  medidas.set(clave, m);
  return m;
};

// ── Construcción ─────────────────────────────────────────────────────────────────

export type Movimiento = {
  tipo: TipoMov;
  grupo: THREE.Group;
  polvo: THREE.Mesh | null;
  condensacion: THREE.Mesh | null;
  llamas: THREE.Mesh[];
  rodadura: THREE.Mesh[];
  /** Ruedas que giran y orugas de tejas que corren (src/ruedas3d.ts), si la pieza las tiene. */
  rodaje: Rodaje | null;
  /** Largo (índices) a pintar de las bocanadas: lo fija el nivel de detalle. */
  semilla: number;
};

/** Velocidad de avance de una pieza a toda marcha, en largos de pieza por segundo (ruedas, orugas y banda de rodadura). */
export const VEL_RODAJE = 0.5;

/**
 * Segundos «a toda marcha» rodados por una unidad que recorre una ruta (src/capas.ts): a toda marcha mientras dura el trazo
 * y, al llegar, frenando como su marcha (velocidad 1 − llegada/2, mínimo 0,2; marcha = paso suave entre 0,22 y 0,6).
 * Es la integral de la marcha: las ruedas giran sin saltos al frenar.
 */
export const rodadoRuta = (t: number, desde: number, trazo: number) => {
  if (!(trazo > 0)) return 0;
  const antes = Math.min(Math.max(t - desde, 0), trazo);
  const llegada = Math.min(Math.max(0, t - desde - trazo), 1.56);
  // La marcha vale 1 hasta llegada = 0,8 s y cae a 0 en 1,56 s; integral numérica (16 pasos) del tramo de frenada.
  let frena = Math.min(llegada, 0.8);
  if (llegada > 0.8) {
    const n = 16, h = (llegada - 0.8) / n;
    for (let i = 0; i < n; i++) frena += pasoLimpio(0.22, 0.6, Math.max(0.2, 1 - (0.8 + (i + 0.5) * h) / 2)) * h;
  }
  return antes + frena;
};

const propio = <T extends THREE.Material>(m: T): T => {
  m.userData.propio = true;
  return m;
};

const plano = (x0: number, x1: number, y0: number, y1: number) => new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);

const geoPolvo = () => {
  const pos: number[] = [], s: number[] = [], idx: number[] = [];
  for (let k = 0; k < N_POLVO; k++) {
    // Las bocanadas pares e impares alternan de oruga; las fases se reparten sin que dos coincidan.
    const sem = [(k + azar(k * 3.1) * 0.8) / N_POLVO, k % 2 ? 0.1 : 0.9, azar(k * 7.7 + 1), azar(k * 5.3 + 2)];
    for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      pos.push(cx, cy, 0);
      s.push(...sem);
    }
    idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 4));
  g.setIndex(idx);
  return g;
};

/**
 * Crea el movimiento de una pieza (en el marco del modelo, largo 1, proa hacia +y). `modelo` ya debe estar en el grupo de
 * giro. Devuelve null si no hay nada que animar. `orugas` activa las bandas de rodadura.
 */
export const crearMovimiento = (clave: string, modelo: THREE.Object3D, tipo: TipoMov, o: {orugas?: boolean; motores?: 1 | 2} = {}): Movimiento | null => {
  const m = medir(clave, modelo, tipo === 'tierra' && Boolean(o.orugas));
  const ancho = Math.max(0.05, (m.x1 - m.x0) / 2);
  const grupo = new THREE.Group();
  grupo.renderOrder = -1;
  const rodaje = tipo === 'tierra' ? rodajeDe(modelo) : null;
  const mov: Movimiento = {tipo, grupo, polvo: null, condensacion: null, llamas: [], rodadura: [], rodaje, semilla: 0};
  const base = {transparent: true, depthWrite: false} as const;
  if (tipo === 'tierra') {
    const mat = propio(new THREE.ShaderMaterial({
      vertexShader: VERT_POLVO, fragmentShader: FRAG_POLVO, ...base, side: THREE.DoubleSide,
      // Sin prueba de profundidad: el relieve del terreno se come las bocanadas bajas (polvo a ras de suelo).
      depthTest: false,
      uniforms: {uT: {value: 0}, uMarcha: {value: 0}, uOp: {value: 1}, uCola: {value: m.y0 + 0.02}, uAncho: {value: ancho * 0.8},
        uRastro: {value: 1.3}, uPuff: {value: Math.max(0.16, ancho * 1.25)}, uZ: {value: m.z0 + 0.05},
        uRes: {value: new THREE.Vector2(1000, 1000)}, uCol: {value: new THREE.Color(0.84, 0.77, 0.64)}},
    }));
    const p = new THREE.Mesh(geoPolvo(), mat);
    p.frustumCulled = false;
    p.renderOrder = 5;
    mov.polvo = p;
    grupo.add(p);
    if (m.bajo && !rodaje?.orugas.length) {
      // Bandas de rodadura en el costado exterior del tren de rodaje, un pelo por fuera del casco.
      const b = m.bajo;
      const z0 = m.z0 + 0.004, z1 = Math.max(z0 + 0.01, Math.min(b.z1, m.z0 + (m.z1 - m.z0) * 0.3));
      for (const s of [-1, 1]) {
        const mt = propio(new THREE.ShaderMaterial({
          vertexShader: VERT_LADO, fragmentShader: FRAG_RODADURA, ...base, side: THREE.DoubleSide,
          uniforms: {uOp: {value: 1}, uMarcha: {value: 0}, uPaso: {value: 0.028}, uRecorrido: {value: 0}},
        }));
        // Plano vertical (x = 0): se hace en (x, y) = (largo, alto) y se lleva a (y, z).
        const geo = plano(b.y0 + 0.03, b.y1 - 0.03, z0, z1).applyMatrix4(new THREE.Matrix4().set(0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
        const r = new THREE.Mesh(geo, mt);
        r.position.x = s * (b.x + 0.002);
        r.userData.sinSombra = true;
        r.frustumCulled = false;
        r.renderOrder = 4;
        mov.rodadura.push(r);
        grupo.add(r);
      }
    }
  } else {
    const off = ancho * 0.3;
    const largo = 3.2;
    const mat = propio(new THREE.ShaderMaterial({
      vertexShader: VERT_PLANO, fragmentShader: FRAG_CONDENSACION, ...base, side: THREE.DoubleSide,
      uniforms: {uT: {value: 0}, uMarcha: {value: 0}, uOp: {value: 1}, uOff: {value: off}, uLargo: {value: largo}, uVel: {value: 0.55}},
    }));
    const c = new THREE.Mesh(plano(-ancho - 0.15, ancho + 0.15, -largo, 0), mat);
    c.position.set(0, m.y0 + 0.03, (m.z0 + m.z1) / 2);
    c.frustumCulled = false;
    c.renderOrder = 3;
    mov.condensacion = c;
    grupo.add(c);
    const motores = o.motores ?? 2;
    for (let k = 0; k < motores; k++) {
      const mt = propio(new THREE.ShaderMaterial({
        vertexShader: VERT_PLANO, fragmentShader: FRAG_LLAMA, ...base, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: {uT: {value: 0}, uOp: {value: 1}, uSemilla: {value: k}, uMarcha: {value: 0}},
      }));
      const l = new THREE.Mesh(plano(-0.12, 0.12, -0.45, 0), mt);
      l.position.set(motores === 1 ? 0 : (k ? 1 : -1) * ancho * 0.16, m.y0 + 0.02, (m.z0 + m.z1) / 2);
      l.visible = false;
      l.frustumCulled = false;
      l.renderOrder = 6;
      mov.llamas.push(l);
      grupo.add(l);
    }
  }
  return mov;
};

// ── Animación ────────────────────────────────────────────────────────────────────

const pasoLimpio = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export type EstadoMov = {
  t: number;
  /** Marcha 0…1 (la misma velocidad que pinta la estela de los buques). */
  velocidad: number;
  op: number;
  /** Largo de la pieza en píxeles CSS (nivel de detalle). */
  px: number;
  /** Tamaño del búfer de dibujo, en píxeles. */
  res: [number, number];
  semilla: number;
  postquemador: boolean;
  /** Segundos a toda marcha rodados (rodadoRuta); sin él, el tiempo mientras hay marcha. */
  rodado?: number;
};

/**
 * Pone el tiempo, la marcha y el nivel de detalle del movimiento. `giro` es el grupo que gira con el rumbo: se le da el
 * cabeceo y balanceo de la marcha (muy leves; vuelven a cero parada).
 */
export const animarMovimiento = (m: Movimiento, giro: THREE.Object3D, e: EstadoMov) => {
  const marcha = MOVIMIENTO_VIVO ? pasoLimpio(0.22, 0.6, e.velocidad) : 0;
  const t = e.t + e.semilla * 0.37;
  if (m.polvo) {
    const u = (m.polvo.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = t;
    u.uMarcha.value = marcha;
    u.uOp.value = e.op;
    u.uRes.value.set(e.res[0], e.res[1]);
    // Nivel de detalle: pequeña en pantalla = menos bocanadas (o ninguna).
    const n = !OPTIMIZAR_3D ? N_POLVO : e.px < PX_SIN_POLVO ? 0 : e.px < PX_POCO_POLVO ? Math.round(N_POLVO / 3) : N_POLVO;
    m.polvo.geometry.setDrawRange(0, n * 6);
    m.polvo.visible = marcha > 0.001 && n > 0;
  }
  // Recorrido en largos de pieza: gira las ruedas y corre las orugas (y la banda de las piezas sin oruga de tejas).
  const recorrido = (e.rodado ?? (marcha > 0 ? e.t : 0)) * VEL_RODAJE * (MOVIMIENTO_VIVO ? 1 : 0);
  if (m.rodaje) rodar(m.rodaje, recorrido);
  for (const r of m.rodadura) {
    const u = (r.material as THREE.ShaderMaterial).uniforms;
    u.uRecorrido.value = recorrido;
    u.uMarcha.value = marcha;
    u.uOp.value = e.op;
    r.visible = marcha > 0.001 && (!OPTIMIZAR_3D || e.px >= PX_POCO_POLVO);
  }
  if (m.condensacion) {
    const u = (m.condensacion.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = t;
    u.uMarcha.value = marcha;
    u.uOp.value = e.op;
    m.condensacion.visible = marcha > 0.001;
  }
  for (const l of m.llamas) {
    const u = (l.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = t;
    u.uMarcha.value = marcha;
    u.uOp.value = e.op;
    l.visible = e.postquemador && marcha > 0.001;
  }
  // Cabeceo y balanceo de la marcha (en tierra, de las irregularidades del terreno; en el aire, un leve vaivén).
  const a = m.tipo === 'tierra' ? 0.018 : 0.03;
  giro.rotation.x = marcha * a * Math.sin(t * 8.3 + e.semilla * 2.1);
  giro.rotation.y = marcha * a * 0.8 * Math.sin(t * 6.1 + e.semilla * 3.7);
};
