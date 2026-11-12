// Plano de detalle (referencia: AI Telly, docs/referencias/ANALISIS-AI-TELLY.md): la cámara baja del mapa a una pieza
// del catálogo 3D que llena el cuadro y vuelve al mapa. Cuatro modos:
//  · 'heroe': la pieza en vuelo sobre un mar de nubes con sol bajo y halo (f_0337, f_0529); en tierra, sobre un campo con
//    neblina; en el mar, sobre olas con reflejo del sol.
//  · 'holograma': una parte (motores, morro, cabina, alas, torreta…) se enciende en cian con contorno y rótulo 3D anclado
//    con su línea, como «TWIN ENGINES» o «LANTIRN» (f_0373, f_0181).
//  · 'rayosx': fuselaje fantasma (fresnel, transparente) y dentro las piezas internas en sólido: motores con sus álabes,
//    depósitos, cañón, cabina… (f_0001, f_0313). Interior genérico por familia, medido sobre la caja real de la pieza.
//  · 'ir': vista térmica de un pod de puntería (blanco caliente) con retícula, «IR NARROW», «TRK», arma y láser (f_0277).
// La pieza lleva un acabado PBR procedural (paneles, rugosidad variable, suciedad abajo) que solo se aprecia en primer
// plano: código propio, sin texturas externas (public/ATRIBUCIONES.md).
//
// Se pinta en un WebGL propio, fuera del mapa, y se compone sobre él en la capa 2D (src/overlay.ts): la vista previa y el
// render dan el mismo fotograma (todo es función del tiempo del proyecto, sin azar).
import * as THREE from 'three';
import {crearLenteCine, type LenteCine, PERFILES_LENTE} from './lente-cine';
import {acabadoLenteMapa} from './lente-mapa';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {toCreasedNormals} from './fusion3d';
import {crearPiezaDetalle} from './modelos3d';
import {piezaPorClave} from './catalogo3d';
import {NOMBRES_EN} from './catalogo3d-en';
import type {ElemDetalle, LonLat, Proyecto} from './proyecto';

// ── Tiempo y mezcla ────────────────────────────────────────────────────────────

const suave = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** Plano de detalle en el segundo t: el elemento, cuánto ha bajado la cámara (0 mapa, 1 pieza) y el avance del plano. */
export const detalleEn = (p: Proyecto, t: number) => {
  let mejor: {e: ElemDetalle; bajada: number; avance: number} | null = null;
  for (const x0 of p.elementos) {
    if (x0.tipo !== 'detalle' || x0.oculto) continue;
    // Elementos sin normalizar (proyectos escritos a mano o por el MCP): los valores por defecto aquí también.
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const x: ElemDetalle = {...x0, pieza: x0.pieza || 'f-15', modo: x0.modo ?? 'heroe', cielo: x0.cielo ?? 'nubes', color: x0.color || '#C74227',
      giro: num(x0.giro, 24), entrada: num(x0.entrada, 1.4), salida: num(x0.salida, 1.2), hasta: x0.hasta ?? null};
    const fin = x.hasta ?? p.duracion;
    if (t < x.desde || t > fin) continue;
    const dur = Math.max(0.1, fin - x.desde);
    const ent = Math.min(x.entrada, dur * 0.45);
    const sal = Math.min(x.salida, dur * 0.45);
    // La vuelta al mapa solo si hay mapa después (el plano no acaba con la pieza).
    const vuelve = x.hasta !== null && x.hasta < p.duracion - 0.05;
    const bajada = Math.min(ent > 0 ? (t - x.desde) / ent : 1, vuelve && sal > 0 ? (fin - t) / sal : 1);
    const b = Math.max(0, Math.min(1, bajada));
    if (!mejor || b > mejor.bajada) mejor = {e: x, bajada: b, avance: (t - x.desde) / dur};
  }
  return mejor;
};

/** Cuánto tapa el plano de detalle al mapa (0–1): la capa 2D calla la leyenda y los rótulos del mapa cuando tapa. */
export const coberturaDetalle = (p: Proyecto, t: number) => {
  const d = detalleEn(p, t);
  return d ? suave((d.bajada - 0.3) / 0.35) : 0;
};

// ── Familias y partes ──────────────────────────────────────────────────────────

type Familia = 'aire' | 'tierra' | 'mar' | 'misil' | 'espacio';
const familiaDe = (clave: string): Familia => {
  const pz = piezaPorClave(clave);
  const tipo = pz?.tipo ?? '';
  if (/espacio|cohete|satelite|lanzadera/.test(tipo) || /starship|falcon|cohete|saturn/.test(clave)) return 'espacio';
  if (/misil|torpedo|bomba/.test(tipo) || /^misil/.test(clave)) return 'misil';
  if (pz?.naval || /buque|submarino|barco|portaaviones|mercante/.test(tipo)) return 'mar';
  if (pz?.vuela || /avion|dron|helicoptero/.test(tipo) || /^(avion|dron|helicoptero)/.test(clave)) return 'aire';
  return 'tierra';
};

/** Caja de una parte en coordenadas normalizadas de la pieza: u de cola (0) a morro (1), v de abajo (0) a arriba (1),
 * w distancia al eje (0) hasta la punta del ala o el costado (1). */
type Region = {u: [number, number]; v: [number, number]; w: [number, number]; nombre: string};
const R = (nombre: string, u: [number, number], v: [number, number] = [0, 1], w: [number, number] = [0, 1]): Region => ({nombre, u, v, w});

const PARTES: Record<Familia, Record<string, Region>> = {
  aire: {
    motores: R('MOTORES', [0, 0.26], [0, 0.48], [0, 0.32]), morro: R('MORRO', [0.84, 1]), radar: R('RADAR', [0.86, 1]),
    cabina: R('CABINA', [0.6, 0.86], [0.45, 1], [0, 0.22]), alas: R('ALAS', [0.15, 0.68], [0, 0.75], [0.3, 1]),
    cola: R('DERIVAS', [0, 0.32], [0.5, 1], [0, 0.6]), canon: R('CAÑÓN', [0.55, 0.82], [0.25, 0.7], [0, 0.3]),
    tanques: R('DEPÓSITOS', [0.3, 0.66], [0, 0.7], [0, 0.3]), tomas: R('TOMAS DE AIRE', [0.45, 0.68], [0, 0.6], [0.05, 0.35]),
  },
  tierra: {
    motores: R('MOTOR', [0, 0.3], [0.25, 0.8]), torreta: R('TORRETA', [0.25, 0.75], [0.55, 1], [0, 0.85]),
    canon: R('CAÑÓN', [0.72, 1], [0.5, 1], [0, 0.22]), orugas: R('ORUGAS', [0, 1], [0, 0.42], [0.62, 1]),
    morro: R('GLACIS', [0.8, 1], [0, 0.6]), cola: R('MOTOR', [0, 0.3], [0.25, 0.8]),
  },
  mar: {
    morro: R('PROA', [0.82, 1]), cola: R('POPA', [0, 0.18]), motores: R('PROPULSIÓN', [0, 0.2], [0, 0.4]),
    puente: R('PUENTE', [0.4, 0.75], [0.45, 1], [0, 0.6]), radar: R('RADAR', [0.35, 0.75], [0.7, 1], [0, 0.5]),
  },
  misil: {
    motores: R('MOTOR', [0, 0.24], [0, 1], [0, 0.4]), morro: R('BUSCADOR', [0.86, 1]), ojiva: R('CABEZA DE GUERRA', [0.62, 0.86], [0, 1], [0, 0.4]),
    aletas: R('ALETAS', [0, 0.2], [0, 1], [0.35, 1]), alas: R('ALAS', [0.3, 0.65], [0, 1], [0.35, 1]),
    tanques: R('COMBUSTIBLE', [0.24, 0.62], [0, 1], [0, 0.4]),
  },
  espacio: {
    motores: R('MOTORES RAPTOR', [0, 0.1]), tanques: R('DEPÓSITOS', [0.12, 0.8], [0, 1], [0, 0.85]),
    morro: R('MORRO', [0.84, 1]), aletas: R('ALETAS', [0, 1], [0, 1], [0.7, 1]), cola: R('FALDÓN', [0, 0.14]),
  },
};
/** Nombres de las partes en un vídeo en inglés (opciones.idioma 'en'). */
const PARTES_EN: Record<string, string> = {
  MOTORES: 'ENGINES', MOTOR: 'ENGINE', MORRO: 'NOSE', RADAR: 'RADAR', CABINA: 'COCKPIT', ALAS: 'WINGS', DERIVAS: 'TAIL FINS',
  'CAÑÓN': 'GUN', 'DEPÓSITOS': 'FUEL TANKS', 'TOMAS DE AIRE': 'AIR INTAKES', TORRETA: 'TURRET', ORUGAS: 'TRACKS', GLACIS: 'GLACIS',
  PROA: 'BOW', POPA: 'STERN', 'PROPULSIÓN': 'PROPULSION', PUENTE: 'BRIDGE', BUSCADOR: 'SEEKER', 'CABEZA DE GUERRA': 'WARHEAD',
  ALETAS: 'FINS', COMBUSTIBLE: 'FUEL', 'MOTORES RAPTOR': 'RAPTOR ENGINES', 'FALDÓN': 'SKIRT',
};
/** Idioma de los textos del plano (rótulos de partes y HUD): el del proyecto; lo fija pintarDetalle. */
let idiomaDetalle: 'es' | 'en' = 'es';
const nombreParte = (n: string) => (idiomaDetalle === 'en' ? PARTES_EN[n] ?? n : n);

const ALIAS: Record<string, string> = {
  motor: 'motores', engines: 'motores', engine: 'motores', toberas: 'motores', turbinas: 'motores', propulsion: 'motores', propulsor: 'motores',
  nariz: 'morro', nose: 'morro', proa: 'morro', buscador: 'morro', seeker: 'morro', radome: 'radar', glacis: 'morro',
  cockpit: 'cabina', ala: 'alas', wings: 'alas', deriva: 'cola', derivas: 'cola', tail: 'cola', popa: 'cola', timon: 'cola',
  torre: 'torreta', turret: 'torreta', cannon: 'canon', gun: 'canon', cañon: 'canon', aleta: 'aletas', fins: 'aletas',
  tanque: 'tanques', deposito: 'tanques', depositos: 'tanques', combustible: 'tanques', fuel: 'tanques', warhead: 'ojiva',
  carga: 'ojiva', cadenas: 'orugas', tracks: 'orugas', tomas: 'tomas', intakes: 'tomas', puente: 'puente', bridge: 'puente',
};
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** Región de una parte por nombre (español o inglés, con o sin acentos) para la familia de la pieza. */
export const regionDe = (clave: string, parte: string | undefined): Region | null => {
  if (!parte) return null;
  const f = familiaDe(clave);
  const k0 = sinAcentos(parte).replace(/\s+/g, ' ');
  const k = PARTES[f][k0] ? k0 : ALIAS[k0] ?? ALIAS[k0.replace(/s$/, '')] ?? k0.replace(/s$/, '');
  return PARTES[f][k] ?? PARTES[f][`${k}s`] ?? null;
};
/** Partes con nombre de cada familia (para el inspector y el MCP). */
export const PARTES_DETALLE = Object.fromEntries(Object.entries(PARTES).map(([f, r]) => [f, Object.keys(r)])) as Record<Familia, string[]>;

// ── Geometría de la pieza en su marco (x lateral, y adelante, z arriba) ──────────

type Marco = {
  caja: THREE.Box3; tam: THREE.Vector3; largo: number;
  /** Pieza vertical (cohetes): el eje largo es z. */
  vertical: boolean;
  /** Altura (z o y) del eje del fuselaje y su radio, medidos en el morro. */
  eje: number; radio: number; semiAncho: number;
  /** Techo del casco (fracción del alto) sin antenas ni mástiles finos: percentil 96 de las alturas. */
  techo: number;
};

const vertices = (raiz: THREE.Object3D, cb: (p: THREE.Vector3) => void) => {
  raiz.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
  const v = new THREE.Vector3();
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || !m.geometry?.attributes.position) return;
    const pos = m.geometry.attributes.position;
    const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const paso = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += paso) cb(v.fromBufferAttribute(pos, i).applyMatrix4(mat));
  });
};

const medirMarco = (raiz: THREE.Object3D): Marco => {
  const caja = new THREE.Box3();
  vertices(raiz, (p) => caja.expandByPoint(p));
  const tam = caja.getSize(new THREE.Vector3());
  const vertical = tam.z > Math.max(tam.y, tam.x) * 1.5;
  const largo = vertical ? tam.z : tam.y;
  // Eje del fuselaje: centro de la sección del morro (sin alas ni derivas).
  let a = Infinity, b = -Infinity, ancho = 0;
  vertices(raiz, (p) => {
    const u = vertical ? (p.z - caja.min.z) / tam.z : (p.y - caja.min.y) / tam.y;
    if (u < 0.74 || u > 0.86) return;
    const alto = vertical ? p.y : p.z;
    a = Math.min(a, alto);
    b = Math.max(b, alto);
    ancho = Math.max(ancho, Math.abs(p.x));
  });
  if (!Number.isFinite(a)) {
    a = vertical ? caja.min.y : caja.min.z;
    b = vertical ? caja.max.y : caja.max.z;
  }
  const alturas: number[] = [];
  vertices(raiz, (p) => alturas.push(((vertical ? p.y : p.z) - (vertical ? caja.min.y : caja.min.z)) / (vertical ? tam.y : tam.z)));
  alturas.sort((x, y) => x - y);
  const techo = alturas.length ? Math.max(0.3, alturas[Math.floor(alturas.length * 0.96)]) : 1;
  return {caja, tam, largo, vertical, techo, eje: (a + b) / 2, radio: Math.max((b - a) / 2, ancho * 0.8, largo * 0.012),
    semiAncho: Math.max(Math.abs(caja.min.x), Math.abs(caja.max.x))};
};

/** Punto del marco de la pieza desde coordenadas normalizadas (u adelante, v arriba, x lateral en semianchos). */
const punto = (m: Marco, u: number, v: number, x: number) => {
  const {caja, tam} = m;
  return m.vertical
    ? new THREE.Vector3(x * m.semiAncho, caja.min.y + v * m.techo * tam.y, caja.min.z + u * tam.z)
    : new THREE.Vector3(x * m.semiAncho, caja.min.y + u * tam.y, caja.min.z + v * m.techo * tam.z);
};
/** Punto sobre el eje del fuselaje a la fracción u del largo, desplazado dx/dz (en radios). */
const enEje = (m: Marco, u: number, dx = 0, dz = 0) => {
  const {caja, tam} = m;
  return m.vertical
    ? new THREE.Vector3(dx * m.radio, m.eje + dz * m.radio, caja.min.z + u * tam.z)
    : new THREE.Vector3(dx * m.radio, caja.min.y + u * tam.y, m.eje + dz * m.radio);
};

// ── Normales suaves ────────────────────────────────────────────────────────────
// Las piezas del mapa son de pocas caras con sombreado plano (se leen bien a 40 px); a pantalla completa, en el plano de
// detalle, se veían facetadas (holograma y héroe, 21-10). Aquí cada vértice toma la media de las normales de las caras que
// lo comparten si forman menos de ANGULO_ARISTA entre sí: el fuselaje queda liso y las aristas vivas (alas, derivas,
// bordes de la torreta) siguen marcadas. Vale para toda pieza del catálogo; la geometría del mapa no se toca (se clona).
const ANGULO_ARISTA = 42;
const suaves = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const suavizarNormales = (g0: THREE.BufferGeometry): THREE.BufferGeometry => {
  const hecha = suaves.get(g0);
  if (hecha) return hecha;
  const g = g0.index ? g0.toNonIndexed() : g0.clone();
  const p = g.attributes.position;
  if (!p || p.count < 3) return g0;
  g.deleteAttribute('normal');
  g.computeVertexNormals(); // sin índice: la normal de su cara en cada vértice
  const nc = g.attributes.normal as THREE.BufferAttribute;
  const caja = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
  const q = Math.max(1e-9, caja.getSize(new THREE.Vector3()).length() * 1e-5);
  const grupos = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) / q)},${Math.round(p.getY(i) / q)},${Math.round(p.getZ(i) / q)}`;
    const l = grupos.get(k);
    if (l) l.push(i); else grupos.set(k, [i]);
  }
  const cosMin = Math.cos((ANGULO_ARISTA * Math.PI) / 180);
  const sal = new Float32Array(p.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3();
  for (const l of grupos.values()) for (const i of l) {
    a.fromBufferAttribute(nc, i);
    m.set(0, 0, 0);
    for (const j of l) { b.fromBufferAttribute(nc, j); if (a.dot(b) >= cosMin) m.add(b); }
    if (m.lengthSq() < 1e-12) m.copy(a);
    m.normalize();
    sal[i * 3] = m.x; sal[i * 3 + 1] = m.y; sal[i * 3 + 2] = m.z;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(sal, 3));
  suaves.set(g0, g);
  return g;
};
const suavizarPieza = (raiz: THREE.Object3D) => {
  const mats = new Map<THREE.Material, THREE.Material>();
  const liso = (m: THREE.Material) => {
    if (!(m as THREE.MeshStandardMaterial).flatShading) return m;
    let c = mats.get(m);
    if (!c) { c = m.clone(); (c as THREE.MeshStandardMaterial).flatShading = false; c.needsUpdate = true; mats.set(m, c); }
    return c;
  };
  raiz.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes.position || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    mesh.geometry = suavizarNormales(mesh.geometry);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(liso) : liso(mesh.material);
  });
};

// ── Geometría horneada (todas las mallas en el marco de la pieza, con sus coordenadas normalizadas) ──

const hornear = (raiz: THREE.Object3D, m: Marco) => {
  const pos: number[] = [], nor: number[] = [], uvw: number[] = [];
  raiz.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  raiz.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry?.attributes.position || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const p = g.attributes.position, nn = g.attributes.normal;
    const mat = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const mn = new THREE.Matrix3().getNormalMatrix(mat);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mat);
      pos.push(v.x, v.y, v.z);
      if (nn) n.fromBufferAttribute(nn, i).applyMatrix3(mn).normalize();
      else n.set(0, 0, 1);
      nor.push(n.x, n.y, n.z);
      const u = m.vertical ? (v.z - m.caja.min.z) / m.tam.z : (v.y - m.caja.min.y) / m.tam.y;
      const alto = m.vertical ? (v.y - m.caja.min.y) / m.tam.y : (v.z - m.caja.min.z) / m.tam.z;
      uvw.push(u, alto, Math.abs(v.x) / Math.max(1e-6, m.semiAncho));
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uvw', new THREE.Float32BufferAttribute(uvw, 3));
  return g;
};

// ── Sombreadores ───────────────────────────────────────────────────────────────

const RUIDO = /* glsl */ `
float hash3(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ruido3(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float ruido2(vec2 x){vec2 i=floor(x);vec2 f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm2(vec2 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){s+=a*ruido2(p);p=p*2.03+vec2(17.1,9.2);a*=0.5;}return s;}
`;

/**
 * Acabado PBR procedural de una pieza en primer plano: líneas de panel (relieve por derivadas y algo más de rugosidad),
 * rugosidad que varía en manchas, suciedad que sube desde abajo y desgaste claro en los cantos vivos. En coordenadas del
 * objeto (la textura se pega a la pieza y no nada al girarla); vale para cualquier malla, con o sin UV.
 * `densidad`: líneas de panel por unidad del marco de la pieza (largo ≈ 1).
 */
export const acabadoPBR = (mat: THREE.MeshStandardMaterial, densidad: number, clase: 'metal' | 'pintura' | 'hormigon') => {
  if (mat.userData.acabado) return mat;
  mat.userData.acabado = true;
  const panel = clase === 'hormigon' ? 0 : 1;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uDens = {value: densidad};
    s.uniforms.uPanel = {value: panel};
    s.uniforms.uHorm = {value: clase === 'hormigon' ? 1 : 0};
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = (modelMatrix * vec4(position,1.0)).xyz;\nvObjN = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;\nuniform float uDens;\nuniform float uPanel;\nuniform float uHorm;\n${RUIDO}
float lineas(vec3 p, vec3 n){
  vec3 a=abs(n); vec2 q = a.x>a.y&&a.x>a.z ? p.yz : (a.y>a.z ? p.xz : p.xy);
  q *= uDens; q.x *= 0.62;
  vec2 g = 0.5 - abs(fract(q)-0.5);
  vec2 fw = max(fwidth(q), vec2(1e-4));
  // Línea de panel de ~1,2 % de la celda, suavizada a un píxel (sin dientes ni centelleo al girar).
  vec2 l2 = 1.0 - smoothstep(vec2(0.006), vec2(0.006) + fw*1.2, g);
  float l = max(l2.x, l2.y);
  // Remaches: puntos a lo largo de las líneas, que se apagan cuando son menores que un píxel.
  vec2 r = fract(q*vec2(8.0))-0.5;
  float rem = (1.0-smoothstep(0.08,0.16,length(r))) * (1.0 - smoothstep(0.0, 0.05, min(g.x, g.y))) * (1.0 - smoothstep(0.05, 0.2, max(fw.x, fw.y)));
  return clamp(l * (1.0 - smoothstep(0.15, 0.45, max(fw.x, fw.y))) + rem*0.35, 0.0, 1.0);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float mancha = ruido3(vObj*uDens*0.9) * 0.6 + ruido3(vObj*uDens*4.1) * 0.4;
  float lin = uPanel * lineas(vObj, vObjN);
  float suciedad = smoothstep(0.55, 0.0, vObjN.y*0.5+0.5) * 0.5 + smoothstep(0.62, 0.95, mancha) * 0.35;
  roughnessFactor = clamp(roughnessFactor * (0.78 + 0.5*mancha) + lin*0.18 + uHorm*0.3, 0.05, 1.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float m2 = ruido3(vObj*uDens*1.7);
    float l2 = uPanel * lineas(vObj, vObjN);
    float sucio = smoothstep(0.55, 0.0, vObjN.y*0.5+0.5) * 0.3 + smoothstep(0.62, 0.95, m2) * 0.2;
    diffuseColor.rgb *= (1.0 - l2*0.18) * (1.0 - sucio) * (0.88 + 0.24*m2);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.92,0.9,0.86), uHorm*m2);
  }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float hgt = (ruido3(vObj*uDens*6.0)-0.5) * (0.0006 + uHorm*0.004) / max(uDens,1.0);
    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
    float dhx = dFdx(hgt), dhy = dFdy(hgt);
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    normal = normalize(abs(det) * normal - grad * 25.0);
  }`);
  };
  mat.customProgramCacheKey = () => `acabado-${clase}`;
  mat.needsUpdate = true;
  return mat;
};

/** Fondo de estudio de los rayos X: gris pardo en penumbra, como el hangar de f_0001 (no azul de plano técnico). */
const fondoEstudio = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }',
  fragmentShader: 'varying vec3 vDir; void main(){ float h = vDir.y; vec3 c = mix(vec3(0.20,0.185,0.18), vec3(0.07,0.068,0.07), smoothstep(-0.1, 0.7, h)); c = mix(c, vec3(0.11,0.10,0.095), smoothstep(0.0,-0.3,h)); gl_FragColor = vec4(c, 1.0); }',
});

/** Cielo: degradado de horizonte a cénit, disco del sol con halo ancho y bruma baja (sombreador de cúpula). */
const cielo = (sol: THREE.Vector3, tono: 'nubes' | 'atardecer' | 'despejado') => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: {
    uSol: {value: sol}, uCenit: {value: new THREE.Color(tono === 'atardecer' ? '#2A4677' : '#1C5CC0')},
    uHorizonte: {value: new THREE.Color(tono === 'atardecer' ? '#F2B27A' : '#8DBBEE')},
    uColSol: {value: new THREE.Color(tono === 'atardecer' ? '#FFB060' : '#FFF0D0')},
  },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }',
  fragmentShader: /* glsl */ `
    uniform vec3 uSol, uCenit, uHorizonte, uColSol; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir);
      float h = max(d.y, 0.0);
      vec3 c = mix(uHorizonte, uCenit, min(1.0, pow(h, 0.4) * 1.2));
      c = mix(c, uHorizonte*1.05, smoothstep(0.0, -0.08, d.y));
      float s = max(dot(d, normalize(uSol)), 0.0);
      // Disco del sol discreto (21-10: a ×12 era una mancha blanca que se comía la mirada a la pieza); el halo ancho queda.
      c += uColSol * (pow(s, 2600.0) * 1.4 + pow(s, 200.0) * 0.2 + pow(s, 24.0) * 0.1 + pow(s, 4.0) * 0.03);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/**
 * Mar de nubes (un plano opaco a lo lejos, con huecos que dejan ver el mar azul oscuro de debajo como en f_0337): densidad
 * por fbm que deriva con el tiempo, cara iluminada y sombra propia por diferencia hacia el sol, bruma hacia el horizonte.
 */
const marDeNubes = (sol: THREE.Vector3, cobertura: number, alto: number, transparente: boolean) => new THREE.ShaderMaterial({
  transparent: transparente, depthWrite: !transparente,
  uniforms: {uSol: {value: sol}, uT: {value: 0}, uCob: {value: cobertura}, uEsc: {value: 1}, uBruma: {value: new THREE.Color('#B3CDEA')},
    uAlto: {value: alto}},
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: /* glsl */ `
    uniform vec3 uSol, uBruma; uniform float uT, uCob, uEsc, uAlto; varying vec3 vW;
    ${RUIDO}
    void main(){
      vec2 q = vW.xz * uEsc * 0.04 + vec2(uT*0.008, uT*0.0025);
      // Masa grande + borbotones finos (cúmulos que hierven por arriba, no manchas lisas).
      float d = fbm2(q) + 0.16 * (fbm2(q * 4.3 + 3.1) - 0.5);
      // Cúmulos: la densidad se lee como altura; su gradiente da una normal y el sol bajo la ilumina de lado
      // (cimas blancas, valles y caras de sombra azuladas), como el mar de nubes de f_0337.
      float e = 0.035;
      float dx = fbm2(q + vec2(e, 0.0)) + 0.16 * (fbm2((q + vec2(e, 0.0)) * 4.3 + 3.1) - 0.5) - d;
      float dz = fbm2(q + vec2(0.0, e)) + 0.16 * (fbm2((q + vec2(0.0, e)) * 4.3 + 3.1) - 0.5) - d;
      vec3 n = normalize(vec3(-dx / e * 1.7, 1.0, -dz / e * 1.7));
      // Sombra propia: si hacia el sol la nube es más alta, esta zona queda a su sombra (volumen, no una lámina).
      vec2 hs = normalize(uSol.xz + vec2(1e-4));
      float sh = clamp((fbm2(q + hs * 0.09) - d) * 5.0, 0.0, 1.0) + clamp((fbm2(q + hs * 0.22) - d) * 2.5, 0.0, 1.0) * 0.5;
      float cob = smoothstep(uCob, uCob + 0.16, d);
      float dif = clamp(dot(n, normalize(uSol)) * 1.4 + 0.25, 0.0, 1.2) * (1.0 - 0.55 * clamp(sh, 0.0, 1.0));
      float alto = smoothstep(uCob, uCob + 0.35, d);
      vec3 sombra = vec3(0.46, 0.55, 0.70), lit = vec3(1.0, 0.97, 0.92);
      vec3 nube = mix(sombra, lit, clamp(dif * (0.55 + 0.6 * alto), 0.0, 1.0));
      vec3 mar = mix(vec3(0.07, 0.19, 0.42), vec3(0.12, 0.28, 0.55), ruido2(q*3.0));
      vec3 c = mix(mar, nube, cob);
      float dist = length(vW.xz - cameraPosition.xz);
      float bruma = 1.0 - exp(-dist / (uAlto * 90.0));
      c = mix(c, uBruma, clamp(bruma, 0.0, 0.92));
      gl_FragColor = vec4(c, ${transparente ? 'cob * (1.0 - bruma*0.7) * 0.85' : '1.0'});
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Suelo: campo de hierba y tierra con manchas (fbm) y bruma; o mar con olas y reflejo del sol. */
const suelo = (sol: THREE.Vector3, agua: boolean, escala: number, termico = false) => new THREE.ShaderMaterial({
  uniforms: {uSol: {value: sol}, uT: {value: 0}, uEsc: {value: escala}, uBruma: {value: new THREE.Color(termico ? '#2A2A2A' : '#C8D8E8')}},
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: /* glsl */ `
    uniform vec3 uSol, uBruma; uniform float uT, uEsc; varying vec3 vW;
    ${RUIDO}
    void main(){
      vec2 q = vW.xz / uEsc;
      vec3 c;
      ${agua ? `
      float o = fbm2(q*1.6 + vec2(uT*0.05, uT*0.03)) ;
      float ox = fbm2(q*1.6 + vec2(0.05,0.0) + vec2(uT*0.05, uT*0.03)) - o;
      float oz = fbm2(q*1.6 + vec2(0.0,0.05) + vec2(uT*0.05, uT*0.03)) - o;
      vec3 n = normalize(vec3(-ox*6.0, 1.0, -oz*6.0));
      vec3 v = normalize(cameraPosition - vW);
      vec3 r = reflect(-v, n);
      float spec = pow(max(dot(r, normalize(uSol)), 0.0), 220.0) * 6.0;
      float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
      c = mix(vec3(0.03, 0.12, 0.2), vec3(0.45, 0.6, 0.72), fres) + vec3(1.0, 0.92, 0.8) * spec;` : `
      float a = fbm2(q*0.35), b = fbm2(q*2.4), cc = ruido2(q*14.0);
      vec3 hierba = mix(vec3(0.26, 0.33, 0.15), vec3(0.42, 0.46, 0.22), a);
      vec3 tierra = vec3(0.45, 0.39, 0.30);
      c = mix(hierba, tierra, smoothstep(0.55, 0.75, b)) * (0.85 + 0.3*cc);`}
      ${termico ? `{
        // Térmico (f_0277): parcelas con temperatura propia, caminos tibios, arboledas frías en manchas y piedras calientes.
        vec2 cel = floor(q * 2.2 + vec2(fbm2(q*0.6)*2.0));
        float parcela = hash2(cel);
        float camino = 1.0 - smoothstep(0.0, 0.06, abs(fract(q.x*0.9 + fbm2(q*0.5)*0.6) - 0.5));
        float arbol = smoothstep(0.55, 0.7, fbm2(q*5.0 + 7.0));
        float grano = ruido2(q*90.0);
        float tv = 0.22 + parcela*0.38 + b*0.12 + camino*0.28 - arbol*0.2 + grano*0.08 + step(0.985, ruido2(q*40.0))*0.4;
        c = vec3(clamp(tv * 0.55, 0.0, 1.0));
      }` : ''}
      float dist = length(vW.xz - cameraPosition.xz);
      c = mix(c, uBruma, clamp(1.0 - exp(-dist / (uEsc * 60.0)), 0.0, 0.95));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Holograma (y fuselaje fantasma de los rayos X): emisivo con fresnel, barrido de líneas y corte suave en la región. */
const holograma = (color: string, region: Region | null, intensidad: number, fantasma: boolean) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: {
    uColor: {value: new THREE.Color(color)}, uT: {value: 0}, uI: {value: intensidad}, uJ: {value: 0},
    uU: {value: new THREE.Vector2(...(region?.u ?? [0, 1]))}, uV: {value: new THREE.Vector2(...(region?.v ?? [0, 1]))},
    uW: {value: new THREE.Vector2(...(region?.w ?? [0, 1]))},
  },
  vertexShader: /* glsl */ `
    attribute vec3 uvw; varying vec3 vUvw; varying vec3 vN; varying vec3 vV;
    void main(){ vUvw = uvw; vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; vN = normalize(normalMatrix*normal);
      gl_Position = projectionMatrix*mv; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uT, uI, uJ; uniform vec2 uU, uV, uW; varying vec3 vUvw; varying vec3 vN; varying vec3 vV;
    float dentro(float x, vec2 r){ return smoothstep(r.x-0.012, r.x+0.004, x) * (1.0 - smoothstep(r.y-0.004, r.y+0.012, x)); }
    void main(){
      float k = dentro(vUvw.x, uU) * dentro(vUvw.y, uV) * dentro(vUvw.z, uW);
      if (k < 0.01) discard;
      float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), ${fantasma ? '2.2' : '1.6'});
      float barrido = 0.5 + 0.5 * sin(vUvw.x * 220.0 - uT * 6.0);
      // uJ: rayos X de juego (estilo videojuego, piezas estrella): filo de fresnel más vivo y barrido de escáner.
      // Filo grueso de juego: banda ancha del contorno (1 - |n·v| alto), que pesa en piezas finas (misiles: uJ > 1).
      float filo = smoothstep(0.45, 0.85, 1.0 - abs(dot(normalize(vN), normalize(vV))));
      float a = ${fantasma ? '0.01 + fres * 0.3 + uJ * (fres * 0.22 + barrido * 0.025) + max(uJ - 1.0, 0.0) * filo * 0.12' : '0.5 + fres * 1.25 + barrido * 0.16'};
      gl_FragColor = vec4(uColor * a * uI * k, 1.0);
    }`,
});

// ── Interiores de los rayos X ──────────────────────────────────────────────────

const metal = (c: string, r = 0.42, m = 0.85, e?: string, ei = 0) => {
  const x = new THREE.MeshStandardMaterial({color: c, roughness: r, metalness: m});
  if (e) {
    x.emissive = new THREE.Color(e);
    x.emissiveIntensity = ei;
  }
  return x;
};

/** Cilindro a lo largo del eje de la pieza (y o z) entre u0 y u1, centrado en el punto del eje desplazado dx/dz radios. */
const tuboEje = (m: Marco, g: THREE.Group, mat: THREE.Material, r0: number, r1: number, u0: number, u1: number, dx = 0, dz = 0, lados = 24, abierto = false,
  corte = false) => {
  const l = (u1 - u0) * m.largo;
  // Con corte, media carcasa (la del lado contrario a la cámara de los rayos X, que mira desde −x): se ven los álabes.
  const c = new THREE.Mesh(corte ? new THREE.CylinderGeometry(r1, r0, l, lados, 1, true, 0, Math.PI) : new THREE.CylinderGeometry(r1, r0, l, lados, 1, abierto), mat);
  c.position.copy(enEje(m, (u0 + u1) / 2, dx, dz));
  if (m.vertical) c.rotation.x = Math.PI / 2;
  g.add(c);
  return c;
};

/** Disco de álabes (compresor o turbina): aspas finas en anillo, giradas con el tiempo. */
const discoAlabes = (m: Marco, g: THREE.Group, mat: THREE.Material, r: number, u: number, dx: number, dz: number, n = 22) => {
  const d = new THREE.Group();
  const aspa = new THREE.BoxGeometry(r * 0.16, r * 0.04, r * 0.82);
  for (let i = 0; i < n; i++) {
    const a = new THREE.Mesh(aspa, mat);
    const ang = (i / n) * Math.PI * 2;
    a.position.set(Math.cos(ang) * r * 0.55, 0, Math.sin(ang) * r * 0.55);
    a.rotation.y = -ang;
    a.rotation.z = 0.5;
    d.add(a);
  }
  const cubo = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, r * 0.12, 16), mat);
  d.add(cubo);
  d.position.copy(enEje(m, u, dx, dz));
  if (m.vertical) d.rotation.x = Math.PI / 2;
  d.userData.gira = true;
  g.add(d);
  return d;
};

/**
 * Cañón rotativo M61 Vulcan (o equivalente de seis tubos) con su tambor y la cinta de alimentación, como en f_0001.
 * Medidas reales aproximadas (M61A1: 1,88 m de largo, tubos de 1,52 m, 20 mm; tambor del F-15 de 940 disparos ≈ 0,9 m de
 * diámetro: medida estimada, sin plano oficial). `k`: unidades del marco por metro. Ejes locales: y adelante, z arriba.
 */
const canonRotativo = (k: number) => {
  const g = new THREE.Group();
  g.userData.parte = 'CAÑÓN';
  const pavonado = metal('#4E5257', 0.32, 0.92);
  const claro = metal('#8C9096', 0.28, 0.95);
  const r = (m: number) => m * k;
  const cil = (mat: THREE.Material, ra: number, rb: number, l: number, y: number, x = 0, z = 0, lados = 20, padre: THREE.Object3D = g) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r(rb), r(ra), r(l), lados), mat);
    c.position.set(r(x), r(y + l / 2), r(z));
    padre.add(c);
    return c;
  };
  // Carcasa del rotor y caja de mecanismos detrás.
  cil(pavonado, 0.13, 0.13, 0.34, 0);
  cil(claro, 0.135, 0.135, 0.03, 0.05);
  cil(claro, 0.135, 0.135, 0.03, 0.27);
  const caja = new THREE.Mesh(new THREE.BoxGeometry(r(0.2), r(0.22), r(0.17)), pavonado);
  caja.position.set(0, r(-0.1), 0);
  g.add(caja);
  const motor = cil(claro, 0.06, 0.06, 0.16, -0.32, 0.0, 0.0, 14);
  void motor;
  // Adaptador de alimentación (donde entra la cinta) a un costado de la carcasa.
  const adapt = new THREE.Mesh(new THREE.BoxGeometry(r(0.12), r(0.24), r(0.2)), pavonado);
  adapt.position.set(r(-0.17), r(0.14), r(0.04));
  g.add(adapt);
  // Haz giratorio: seis tubos, abrazadera media y abrazadera de boca.
  const haz = new THREE.Group();
  haz.userData.haz = true;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cil(claro, 0.024, 0.021, 1.52, 0.32, Math.cos(a) * 0.072, Math.sin(a) * 0.072, 12, haz);
  }
  cil(pavonado, 0.03, 0.03, 1.5, 0.32, 0, 0, 10, haz);
  cil(pavonado, 0.112, 0.112, 0.05, 1.05, 0, 0, 24, haz);
  cil(pavonado, 0.108, 0.108, 0.07, 1.74, 0, 0, 24, haz);
  g.add(haz);
  return g;
};

/** Tambor de munición (eje lateral, con aros) y la cinta articulada que sube hasta el cañón. Devuelve el grupo. */
const tamborYCinta = (k: number, tambor: THREE.Vector3, entrada: THREE.Vector3, lateral: number) => {
  const g = new THREE.Group();
  g.userData.parte = 'CAÑÓN';
  const r = (m: number) => m * k;
  const chapa = metal('#B6B2AA', 0.3, 0.9);
  const aro = metal('#6E6A63', 0.4, 0.9);
  const rt = 0.42, lt = 1.0;
  const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(r(rt), r(rt), r(lt), 40), chapa);
  cuerpo.rotation.z = Math.PI / 2;
  cuerpo.position.copy(tambor);
  g.add(cuerpo);
  for (const f of [-0.48, -0.2, 0.2, 0.48]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r(rt * 1.01), r(0.018), 8, 40), aro);
    t.rotation.y = Math.PI / 2;
    t.position.copy(tambor).add(new THREE.Vector3(r(lt * f), 0, 0));
    g.add(t);
  }
  const tapa = new THREE.Mesh(new THREE.CylinderGeometry(r(0.16), r(0.2), r(0.12), 20), aro);
  tapa.rotation.z = Math.PI / 2;
  tapa.position.copy(tambor).add(new THREE.Vector3(r(lt / 2 + 0.06) * Math.sign(lateral || 1), 0, 0));
  g.add(tapa);
  // Dos cintas (alimentación y retorno de vainas), de eslabones de latón, en curva del tambor al cañón.
  const eslabon = new THREE.BoxGeometry(r(0.11), r(0.03), r(0.05));
  const laton = metal('#9C8558', 0.38, 0.85);
  for (const d of [-0.12, 0.12]) {
    const a = tambor.clone().add(new THREE.Vector3(r(lt * 0.5 * Math.sign(lateral || 1) * 0.6 + d), r(0.1), r(rt * 0.9)));
    const b = entrada.clone().add(new THREE.Vector3(0, r(d * 0.6), r(d * 0.4)));
    const m1 = a.clone().lerp(b, 0.35).add(new THREE.Vector3(0, 0, r(0.35)));
    const m2 = a.clone().lerp(b, 0.75).add(new THREE.Vector3(0, 0, r(0.18)));
    const curva = new THREE.CatmullRomCurve3([a, m1, m2, b]);
    const n = Math.max(12, Math.round(curva.getLength() / r(0.032)));
    for (let i = 0; i <= n; i++) {
      const p = curva.getPointAt(i / n), tg = curva.getTangentAt(i / n);
      const e = new THREE.Mesh(eslabon, laton);
      e.position.copy(p);
      e.lookAt(p.clone().add(tg));
      e.rotateZ(i % 2 ? 0.25 : -0.25);
      g.add(e);
    }
  }
  return g;
};

/**
 * Cargas bajo las alas de un caza (como f_0181 y f_0337): pilón en cada ala con dos misiles de alcance medio (AIM-120:
 * 3,65 m × 0,178 m) y uno corto en la punta del pilón (AIM-9: 2,87 m × 0,127 m), más un depósito ventral (≈ 2 300 L,
 * medidas aproximadas). La posición sale de la propia malla: el pilón cuelga del intradós medido en ese punto del ala.
 */
const cargasBajoAlas = (pieza: THREE.Object3D, m: Marco, metros: number) => {
  const k = m.largo / metros;
  const g = new THREE.Group();
  const pintura = new THREE.MeshStandardMaterial({color: '#D9DBDC', roughness: 0.5, metalness: 0.15});
  const gris = new THREE.MeshStandardMaterial({color: '#8E959C', roughness: 0.45, metalness: 0.4});
  const negro = new THREE.MeshStandardMaterial({color: '#2B2E31', roughness: 0.55, metalness: 0.2});
  const pts: THREE.Vector3[] = [];
  vertices(pieza, (p) => pts.push(p.clone()));
  const intrados = (x: number) => {
    // Vértices del ala en esa franja lateral: cuerda (u) e intradós (z mínima).
    let u0 = Infinity, u1 = -Infinity, z = Infinity;
    for (const p of pts) {
      if (Math.abs(Math.abs(p.x) - Math.abs(x)) > m.semiAncho * 0.05 || Math.sign(p.x) !== Math.sign(x)) continue;
      u0 = Math.min(u0, p.y);
      u1 = Math.max(u1, p.y);
      z = Math.min(z, p.z);
    }
    return Number.isFinite(z) ? {y: (u0 + u1) / 2, z, cuerda: u1 - u0} : null;
  };
  const misil = (largo: number, diam: number, y: number, x: number, z: number) => {
    const s = new THREE.Group();
    const rr = (diam / 2) * k, l = largo * k;
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, l * 0.86, 14), pintura);
    s.add(cuerpo);
    const nariz = new THREE.Mesh(new THREE.ConeGeometry(rr, l * 0.14, 14), gris);
    nariz.position.y = l * 0.5;
    s.add(nariz);
    const tob = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.8, rr * 0.9, l * 0.03, 12), negro);
    tob.position.y = -l * 0.445;
    s.add(tob);
    for (let i = 0; i < 4; i++) for (const [fy, tam] of [[-0.38, 2.4], [0.12, 1.6]] as const) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(rr * tam * 2, l * 0.07, rr * 0.08), gris);
      a.position.y = l * fy;
      a.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
      s.add(a);
    }
    for (const fy of [0.25, -0.1]) { // franjas de identificación
      const f = new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.01, rr * 1.01, l * 0.012, 14), metal('#C9A23A', 0.5, 0.2));
      f.position.y = l * fy;
      s.add(f);
    }
    s.position.set(x, y, z);
    g.add(s);
  };
  for (const lado of [-1, 1]) {
    const x = lado * m.semiAncho * 0.46;
    const w = intrados(x);
    if (!w) continue;
    const alto = 0.35 * k;
    const pilon = new THREE.Mesh(new THREE.BoxGeometry(0.16 * k, Math.min(w.cuerda * 0.55, 2.6 * k), alto), gris);
    pilon.position.set(x, w.y, w.z - alto / 2);
    g.add(pilon);
    const zc = w.z - alto - 0.12 * k;
    misil(3.65, 0.178, w.y + 0.2 * k, x - 0.26 * k, zc);
    misil(3.65, 0.178, w.y + 0.2 * k, x + 0.26 * k, zc);
    misil(2.87, 0.127, w.y + 0.5 * k, x, zc - 0.22 * k);
  }
  // Depósito ventral bajo el fuselaje.
  let zv = Infinity;
  for (const p of pts) if (Math.abs(p.x) < m.radio * 0.4 && (p.y - m.caja.min.y) / m.tam.y > 0.35 && (p.y - m.caja.min.y) / m.tam.y < 0.55) zv = Math.min(zv, p.z);
  if (Number.isFinite(zv)) {
    const rr = 0.4 * k, l = 5.0 * k;
    const yc = m.caja.min.y + 0.45 * m.tam.y;
    const dep = new THREE.Mesh(new THREE.CapsuleGeometry(rr, l - 2 * rr, 6, 16), pintura);
    dep.position.set(0, yc, zv - rr - 0.2 * k);
    g.add(dep);
  }
  // Los grupos van a lo largo de y; las cápsulas y cilindros de Three nacen en y: ya están orientados.
  return g;
};

const BIMOTORES = /f-15|f-14|f-18|fa-18|f\/a-18|f-22|su-2[7-9]|su-3[0-5]|su-57|mig-29|mig-31|mig-25|typhoon|rafale|j-1[0-6]|j-20|tornado|b-1|ef-2000/;

/** Piezas internas sólidas de la pieza por familia, colocadas sobre su caja y su eje reales. */
const interior = (clave: string, nombre: string, m: Marco) => {
  const g = new THREE.Group();
  const f = familiaDe(clave);
  const acero = metal('#9AA3AC', 0.38, 0.9);
  const oscuro = metal('#3A3F46', 0.5, 0.8);
  const cobre = metal('#B87333', 0.35, 0.95);
  const caliente = metal('#6B2A1C', 0.4, 0.7, '#FF4A1A', 1.6);
  const deposito = metal('#C89B3C', 0.5, 0.4, '#3A2A08', 0.3);
  const cable = metal('#4A4236', 0.6, 0.5);
  const azul = metal('#3C4148', 0.6, 0.5);
  // Carcasas y conductos en metal pavonado mate: con metal brillante reflejaban el entorno y salían blanquecinos.
  const carcasa = metal('#2C3136', 0.72, 0.55);
  carcasa.side = THREE.DoubleSide;
  caliente.side = THREE.DoubleSide;
  const r = m.radio;
  const id = `${clave} ${nombre}`.toLowerCase();
  if (f === 'aire') {
    const dos = BIMOTORES.test(id);
    const xs = dos ? [-0.55, 0.55] : [0];
    const rm = r * (dos ? 0.42 : 0.62);
    for (const x of xs) {
      tuboEje(m, g, carcasa, rm, rm, 0.02, 0.42, x, -0.1, 28, true, true);
      tuboEje(m, g, caliente, rm * 0.92, rm * 0.86, 0.02, 0.12, x, -0.1, 24, true, true); // postquemador
      tuboEje(m, g, oscuro, rm * 0.2, rm * 0.2, 0.12, 0.42, x, -0.1, 12); // eje
      for (let i = 0; i < 9; i++) discoAlabes(m, g, i < 4 ? acero : cobre, rm * 0.95, 0.24 + i * 0.022, x, -0.1, 18 + i);
      tuboEje(m, g, metal('#3A3530', 0.75, 0.45), rm * 0.75, rm * 0.95, 0.42, 0.6, x * 1.25, -0.12, 20, true); // conducto de admisión
      for (let k = 0; k < 3; k++) tuboEje(m, g, cable, r * 0.008, r * 0.008, 0.16, 0.7, x * 0.6 + (k - 1) * 0.08, 0.35, 6);
    }
    // Depósito de combustible del fuselaje (sin color de señal: metal mate, como en f_0001).
    tuboEje(m, g, metal('#57544F', 0.6, 0.5), r * 0.5, r * 0.5, 0.42, 0.52, 0, 0.15, 20);
    // Cañón rotativo de seis tubos en la raíz del ala derecha (+x) de los cazas, con tambor y cinta (f_0001).
    const pz = piezaPorClave(clave);
    const metros = pz?.metros?.[0] ?? 0;
    if (pz?.tipo === 'avion' && metros > 8 && metros < 25) {
      const k = m.largo / metros;
      const largoU = 1.88 / metros;
      const u0 = 0.63 - largoU; // la boca, un poco por detrás de la cabina
      const canon = canonRotativo(k);
      canon.position.copy(enEje(m, u0, 1.05, 0.25));
      if (m.vertical) canon.rotation.x = Math.PI / 2;
      g.add(canon);
      const entrada = enEje(m, u0 + 0.18 / metros, 1.05, 0.25).add(new THREE.Vector3(-0.2 * k, 0, 0.06 * k));
      g.add(tamborYCinta(k, enEje(m, u0 - 1.6 / metros, 0.35, 0.35), entrada, 1));
    }
    // Asiento, consola y antena del radar en el morro.
    const asiento = new THREE.Mesh(new THREE.BoxGeometry(r * 0.5, r * 0.45, r * 0.9), azul);
    asiento.position.copy(enEje(m, 0.76, 0, 0.45));
    g.add(asiento);
    const plato = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 0.05, 32), metal('#D8DDE2', 0.3, 0.6, '#3BD7FF', 0.25));
    plato.position.copy(enEje(m, 0.88));
    if (m.vertical) plato.rotation.x = Math.PI / 2;
    g.add(plato);
  } else if (f === 'misil') {
    tuboEje(m, g, oscuro, r * 0.6, r * 0.6, 0.03, 0.24, 0, 0, 24);
    for (let i = 0; i < 5; i++) discoAlabes(m, g, cobre, r * 0.6, 0.1 + i * 0.025, 0, 0, 14);
    tuboEje(m, g, deposito, r * 0.7, r * 0.7, 0.26, 0.6, 0, 0, 24);
    tuboEje(m, g, metal('#8A2E22', 0.5, 0.3, '#FF3B1A', 0.35), r * 0.72, r * 0.72, 0.63, 0.84, 0, 0, 24); // cabeza de guerra
    for (let i = 0; i < 3; i++) {
      const caja = new THREE.Mesh(new THREE.BoxGeometry(r * 0.8, r * 0.8, r * 0.8), i % 2 ? azul : acero);
      caja.position.copy(enEje(m, 0.86 + i * 0.03));
      g.add(caja);
    }
    const ojo = new THREE.Mesh(new THREE.SphereGeometry(r * 0.45, 20, 12), metal('#111820', 0.1, 0.9, '#3BD7FF', 0.6));
    ojo.position.copy(enEje(m, 0.97));
    g.add(ojo);
  } else if (f === 'espacio') {
    // Starship: depósitos de oxígeno (abajo) y metano (arriba) con sus cúpulas, tubo de bajada y motores Raptor.
    const rt = r * 0.92;
    tuboEje(m, g, metal('#5C8FCB', 0.35, 0.6), rt, rt, 0.12, 0.42, 0, 0, 36);
    tuboEje(m, g, metal('#D29A3A', 0.35, 0.6), rt, rt, 0.44, 0.7, 0, 0, 36);
    for (const u of [0.12, 0.42, 0.44, 0.7]) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(rt, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), acero);
      c.position.copy(enEje(m, u));
      if (m.vertical) c.rotation.x = u === 0.12 || u === 0.44 ? -Math.PI / 2 : Math.PI / 2;
      g.add(c);
    }
    tuboEje(m, g, acero, r * 0.12, r * 0.12, 0.08, 0.7, 0, 0, 12);
    for (const [x, z] of [[0, 0], [0.35, 0], [-0.17, 0.3], [-0.17, -0.3], [0.62, 0.36], [-0.62, 0.36]]) {
      tuboEje(m, g, caliente, r * 0.07, r * 0.2, 0.0, 0.07, x, z, 16, true);
      tuboEje(m, g, oscuro, r * 0.1, r * 0.08, 0.07, 0.11, x, z, 12);
    }
    tuboEje(m, g, metal('#5C8FCB', 0.35, 0.6), r * 0.3, r * 0.3, 0.8, 0.88, 0, 0, 20); // depósito de cabecera
  } else if (f === 'tierra' || f === 'mar') {
    // Carro (o buque): motor y transmisión atrás, munición en la cesta, recámara del cañón y asientos.
    const {caja, tam} = m;
    const bloque = (u: number, v: number, x: number, a: number, b: number, c: number, mat: THREE.Material) => {
      const k = new THREE.Mesh(new THREE.BoxGeometry(tam.x * a, tam.y * b, tam.z * m.techo * c), mat);
      k.position.copy(punto(m, u, v, x));
      g.add(k);
      return k;
    };
    void caja;
    bloque(0.14, 0.38, 0, 0.36, 0.16, 0.22, oscuro);
    for (let i = 0; i < 6; i++) {
      const cil = new THREE.Mesh(new THREE.CylinderGeometry(tam.z * 0.04, tam.z * 0.04, tam.z * 0.18, 12), acero);
      cil.position.copy(punto(m, 0.08 + (i % 3) * 0.05, 0.5, i < 3 ? -0.12 : 0.12));
      g.add(cil);
    }
    bloque(0.06, 0.32, 0, 0.5, 0.06, 0.2, caliente);
    const latones = new THREE.CylinderGeometry(tam.z * 0.025, tam.z * 0.025, tam.z * 0.2, 10);
    for (let i = 0; i < 16; i++) {
      const b = new THREE.Mesh(latones, cobre);
      b.position.copy(punto(m, 0.32 + (i % 8) * 0.022, 0.42, i < 8 ? -0.22 : 0.22));
      g.add(b);
    }
    bloque(0.5, 0.62, 0, 0.1, 0.16, 0.08, acero); // recámara del cañón
    bloque(0.42, 0.5, -0.35, 0.1, 0.07, 0.12, azul); // asientos
    bloque(0.42, 0.5, 0.35, 0.1, 0.07, 0.12, azul);
    void cable;
  }
  return g;
};

// ── Escena por pieza ───────────────────────────────────────────────────────────

type Escena = {
  escena: THREE.Scene; camara: THREE.PerspectiveCamera; pieza: THREE.Group; marco: Marco; familia: Familia;
  holo: THREE.Mesh | null; bordes: THREE.LineSegments | null; fantasma: THREE.Mesh | null; interior: THREE.Group | null;
  rotulo: THREE.Sprite | null; guia: THREE.Line | null; anclaRotulo: THREE.Vector3 | null; aro: THREE.Sprite | null;
  nubes: THREE.ShaderMaterial[]; suelo: THREE.ShaderMaterial | null; brillos: THREE.Sprite[];
  sol: THREE.Vector3; aereo: boolean; centro: THREE.Vector3; tamano: number;
  /** La parte resaltada es una pieza interior modelada (rayos X): la cámara se acerca a ella. */
  parteInterna: boolean;
  /** Pieza estrella con rayos X de juego (ver RAYOSX_JUEGO). */
  estrella: boolean;
};

/**
 * Piezas estrella con rayos X de juego (H fase 2): caza (F-15/F-16), carro de combate y Starship. Con el estilo
 * videojuego su fuselaje fantasma pasa a cian de juego con filo de fresnel vivo y barrido de escáner, y lleva bloom.
 * Solo cambia los uniformes de su propio ShaderMaterial (regla 22: ningún material compartido se toca).
 */
export const RAYOSX_JUEGO = /f-15|f-16|starship|^tanque$|abrams|leopard|t-90|tomahawk|kalibr|kinzhal|^misil/;
const COLOR_RAYOSX_JUEGO = '#5FE3FF';
/** Misiles con rayos X de juego: fuselaje fino, llevan filo grueso y halo propio (H fase 2, quinta tanda). */
export const MISIL_JUEGO = /tomahawk|kalibr|kinzhal|^misil/;

/** Paleta térmica «ironbow» (negro → violeta → rojo → naranja → amarillo → blanco), 256 entradas RGB. */
const IRONBOW = (() => {
  const pts: [number, number, number, number][] = [[0, 0, 0, 0], [0.18, 32, 0, 90], [0.4, 150, 0, 140],
    [0.6, 230, 60, 20], [0.8, 255, 170, 0], [0.93, 255, 235, 80], [1, 255, 255, 230]];
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    // Suelo más oscuro: curva de 2,2 antes de la paleta (el fondo templado se va al violeta, lo caliente resalta).
    const x = Math.pow(i / 255, 2.2);
    let k = 1;
    while (k < pts.length - 1 && pts[k][0] < x) k++;
    const [a, b] = [pts[k - 1], pts[k]], f = (x - a[0]) / (b[0] - a[0] || 1);
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.round(a[c + 1] + (b[c + 1] - a[c + 1]) * f);
  }
  return lut;
})();
let lienzoIR: HTMLCanvasElement | null = null;
/** Térmico de juego: el render en grises pasado por la paleta ironbow (solo 2D, ningún material: reglas 22 y 23). */
const termicoIronbow = (fuente: HTMLCanvasElement, w: number, h: number) => {
  const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  lienzoIR ??= document.createElement('canvas');
  if (lienzoIR.width !== W || lienzoIR.height !== H) { lienzoIR.width = W; lienzoIR.height = H; }
  const x = lienzoIR.getContext('2d', {willReadFrequently: true})!;
  x.filter = 'grayscale(1) contrast(1.7)';
  x.clearRect(0, 0, W, H);
  x.drawImage(fuente, 0, 0, W, H);
  x.filter = 'none';
  const img = x.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * 3;
    d[i] = IRONBOW[l]; d[i + 1] = IRONBOW[l + 1]; d[i + 2] = IRONBOW[l + 2];
  }
  x.putImageData(img, 0, 0);
  return lienzoIR;
};

let renderer: THREE.WebGLRenderer | null = null;
let lienzo: HTMLCanvasElement | null = null;
let entorno: THREE.Texture | null = null;
const escenas = new Map<string, Escena>();
const lentes = new WeakMap<THREE.Scene, LenteCine>();

const texturaBrillo = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,180,90,0.75)');
    g.addColorStop(1, 'rgba(255,90,20,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();

/** Rótulo 3D: letras blancas espaciadas con resplandor del color del holograma (un sprite que mira siempre a cámara). */
const crearRotulo = (texto: string, color: string, sub = '') => {
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  const tam = 96;
  x.font = `800 ${tam}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  const espacio = tam * 0.12;
  const ancho = [...texto].reduce((s, ch) => s + x.measureText(ch).width + espacio, 0);
  // Segunda línea (subtítulo, más pequeña y en el color del holograma) bajo el subrayado, como «TWIN ENGINES» de f_0181.
  const tamSub = tam * 0.6;
  x.font = `600 ${tamSub}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  const anchoSub = sub ? x.measureText(sub).width + sub.length * tamSub * 0.14 : 0;
  c.width = Math.ceil(Math.max(ancho, anchoSub) + tam * 0.8);
  c.height = Math.ceil(tam * (sub ? 2.4 : 1.6));
  x.font = `800 ${tam}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  x.textBaseline = 'middle';
  const yTexto = tam * 0.8;
  let px = tam * 0.4;
  x.shadowColor = color;
  x.shadowBlur = tam * 0.35;
  x.fillStyle = '#FFFFFF';
  for (const ch of texto) {
    x.fillText(ch, px, yTexto);
    px += x.measureText(ch).width + espacio;
  }
  if (sub) {
    x.font = `600 ${tamSub}px "Inter", "Helvetica Neue", Arial, sans-serif`;
    x.fillStyle = color;
    x.shadowColor = color;
    x.shadowBlur = tam * 0.15;
    let sx = tam * 0.4;
    for (const ch of sub) {
      x.fillText(ch, sx, tam * 1.9);
      sx += x.measureText(ch).width + tamSub * 0.14;
    }
  }
  x.shadowBlur = 0;
  x.strokeStyle = color;
  x.lineWidth = tam * 0.05;
  x.beginPath();
  x.moveTo(tam * 0.4, tam * 1.42);
  x.lineTo(c.width - tam * 0.4, tam * 1.42);
  x.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, depthTest: false, toneMapped: false}));
  s.userData.aspecto = c.width / c.height;
  // Altura del subrayado sobre el alto del lienzo (la línea guía llega a su extremo).
  s.userData.subrayado = (tam * 1.42) / c.height;
  s.renderOrder = 10;
  return s;
};

const COLOR_HOLO = '#38F2FF';

/**
 * Cúmulo pintado (lienzo de 256 px): muchas bolas suaves superpuestas, más claras del lado del sol (arriba a la derecha
 * del lienzo) y azuladas en la base. Semilla fija: las mismas nubes en cada fotograma y en cada render.
 */
const texturasCumulo: THREE.CanvasTexture[] = [];
const texturaCumulo = (n: number) => {
  if (texturasCumulo[n]) return texturasCumulo[n];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const x = c.getContext('2d')!;
  let sem = 97 + n * 131;
  const az = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
  const bolas: [number, number, number][] = [];
  for (let i = 0; i < 26; i++) {
    const bx = 40 + az() * 176, base = 128 - az() * 18;
    const r = 18 + az() * 30 * (1 - Math.abs(bx - 128) / 150);
    bolas.push([bx, base - r * (0.4 + az() * 0.9), r]);
  }
  bolas.sort((a, b) => b[1] - a[1]);
  for (const [bx, by, r] of bolas) {
    const g = x.createRadialGradient(bx + r * 0.35, by - r * 0.4, r * 0.1, bx, by, r);
    g.addColorStop(0, 'rgba(255,253,248,1)');
    g.addColorStop(0.6, 'rgba(238,242,248,1)');
    g.addColorStop(0.9, 'rgba(214,224,239,1)');
    g.addColorStop(1, 'rgba(214,224,239,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(bx, by, r, 0, Math.PI * 2);
    x.fill();
  }
  // Base plana y en sombra.
  const b = x.createLinearGradient(0, 100, 0, 160);
  b.addColorStop(0, 'rgba(120,140,175,0)');
  b.addColorStop(1, 'rgba(120,140,175,0.55)');
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = b;
  x.fillRect(0, 0, 256, 160);
  // Bordes deshechos: un desenfoque leve funde las bolas en una sola masa.
  const c2 = document.createElement('canvas');
  c2.width = c.width;
  c2.height = c.height;
  const x2 = c2.getContext('2d')!;
  x2.filter = 'blur(3px)';
  x2.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c2);
  t.colorSpace = THREE.SRGBColorSpace;
  texturasCumulo[n] = t;
  return t;
};

const claveEscena = (e: ElemDetalle) => `${(globalThis as unknown as {eeSinAcabado?: boolean}).eeSinAcabado ? 'sin|' : ''}${e.pieza}|${e.pais ?? ''}|${e.color}|${e.modo}|${e.parte ?? ''}|${e.rotulo ?? ''}|${e.cielo}`;

const construir = (e: ElemDetalle): Escena | null => {
  const pieza = crearPiezaDetalle(e.pieza, e.pais, e.color);
  if (!pieza) return null;
  suavizarPieza(pieza);
  const clave = piezaPorClave(e.pieza)?.clave ?? e.pieza;
  const nombre = piezaPorClave(e.pieza)?.nombre ?? e.pieza;
  const familia = familiaDe(clave);
  const marco = medirMarco(pieza);
  const escena = new THREE.Scene();
  // El marco de la pieza (z arriba, y adelante) pasa al de Three.js (y arriba, adelante hacia −z).
  const raiz = new THREE.Group();
  raiz.rotation.x = -Math.PI / 2;
  const escala = 1 / marco.largo;
  raiz.scale.setScalar(escala);
  const c = marco.caja.getCenter(new THREE.Vector3());
  pieza.position.set(-c.x, -c.y, -c.z);
  raiz.add(pieza);
  escena.add(raiz);
  const tamano = 1; // largo de la pieza en la escena
  const aereo = familia === 'aire' || familia === 'misil' || familia === 'espacio';
  // Acabado PBR en todas las superficies pintadas o metálicas de la pieza (paneles a la escala real: ~1 m en un caza de 19 m).
  const metros = piezaPorClave(clave)?.metros?.[0] ?? 20;
  const densidad = Math.max(4, Math.min(40, metros * 0.9)) / marco.largo;
  // Cargas bajo las alas de un caza en los planos exteriores (héroe y holograma), como f_0181 y f_0337.
  const pzc = piezaPorClave(clave);
  if (pzc?.tipo === 'avion' && (pzc.metros?.[0] ?? 0) > 8 && (pzc.metros?.[0] ?? 0) < 25 && (e.modo === 'heroe' || e.modo === 'holograma')) {
    pieza.add(cargasBajoAlas(pieza, marco, pzc.metros![0]));
  }
  // ?sinAcabado (o window.eeSinAcabado): sin el acabado PBR, para la comparación antes/después (docs/img/texturas-*.jpg).
  const sinAcabado = Boolean((globalThis as unknown as {eeSinAcabado?: boolean}).eeSinAcabado);
  // Piezas de héroe menos facetadas: normales suaves en las superficies curvas (fuselaje, toberas), aristas de ala vivas.
  pieza.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (!mm.isMesh || sinAcabado || (mm as THREE.InstancedMesh).isInstancedMesh || !mm.geometry?.attributes.position) return;
    if (mm.geometry.attributes.position.count > 60000) return;
    try { mm.geometry = toCreasedNormals(mm.geometry, (38 * Math.PI) / 180); } catch { /* geometría sin índice válido: tal cual */ }
  });
  pieza.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (!mm.isMesh || sinAcabado) return;
    const mejorar = (x: THREE.Material) => {
      const st = x as THREE.MeshStandardMaterial;
      if (!st.isMeshStandardMaterial || st.transparent) return x;
      const n = st.clone();
      const clase = familia === 'tierra' && /edificio|base|bunker|hormig/.test(clave) ? 'hormigon' : n.metalness > 0.5 ? 'metal' : 'pintura';
      // Térmico: la pintura no se ve; el casco frío sale gris medio y uniforme.
      if (e.modo === 'ir') {
        n.color.set('#5E5E5E');
        n.map = null;
        n.metalness = 0;
        n.roughness = 1;
      }
      return acabadoPBR(n, densidad, clase);
    };
    mm.material = Array.isArray(mm.material) ? mm.material.map(mejorar) : mejorar(mm.material);
  });
  // Sol bajo (12°; 6° al atardecer), 30° a un lado de la mirada del plano de héroe: su halo entra por el borde del cuadro.
  const elSol = e.cielo === 'atardecer' ? 0.08 : 0.15, azSol = (122 * Math.PI) / 180;
  const sol = new THREE.Vector3(Math.sin(azSol) * Math.cos(elSol), Math.sin(elSol), Math.cos(azSol) * Math.cos(elSol)).normalize();
  const luz = new THREE.DirectionalLight(e.cielo === 'atardecer' ? '#FFC58A' : '#FFE6C4', 3.4);
  luz.position.copy(sol).multiplyScalar(10);
  const cieloLuz = new THREE.HemisphereLight('#BFD8FF', aereo ? '#F4F6FA' : '#7A7A60', aereo ? 1.1 : 0.8);
  const contra = new THREE.DirectionalLight('#DDE8FF', 0.9);
  contra.position.set(-sol.x * 10, 4, -sol.z * 10);
  // Térmico: la pieza fría sale en gris medio; lo caliente (motores, holograma blanco) destaca.
  if (e.modo === 'ir') {
    luz.intensity = 1.1;
    cieloLuz.intensity = 0.5;
    contra.intensity = 0.25;
  }
  escena.add(luz, luz.target, cieloLuz, contra);
  // Sol que proyecta sombras (lente de cine, src/lente-cine.ts): mapa de 2048 px ajustado a la pieza (largo 1), filtrado
  // PCF con radio para la penumbra; la pieza se sombrea a sí misma (alas sobre fuselaje, torre sobre casco).
  if (e.modo !== 'ir' && e.modo !== 'rayosx') {
    luz.castShadow = true;
    luz.shadow.mapSize.set(2048, 2048);
    const sc = luz.shadow.camera as THREE.OrthographicCamera;
    sc.left = sc.bottom = -1.6;
    sc.right = sc.top = 1.6;
    sc.near = 0.5;
    sc.far = 30;
    luz.shadow.bias = -0.0004;
    luz.shadow.normalBias = 0.01;
    luz.shadow.radius = 4;
    luz.shadow.blurSamples = 12;
    pieza.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (mm.isMesh) mm.castShadow = mm.receiveShadow = true;
    });
  }
  // Rayos X: estudio oscuro con rejilla en el suelo (f_0313, f_0373): el fuselaje fantasma se lee sobre fondo oscuro.
  const estudio = e.modo === 'rayosx';
  const domo = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), estudio ? fondoEstudio() : cielo(sol, e.cielo));
  domo.renderOrder = -10;
  escena.add(domo);
  const nubes: THREE.ShaderMaterial[] = [];
  let sueloMat: THREE.ShaderMaterial | null = null;
  if (estudio) {
    const rej = new THREE.GridHelper(40, 80, '#6A6460', '#3A3633');
    rej.position.y = -(marco.vertical ? 0.5 : Math.max(0.12, (marco.tam.z * escala) / 2 + 0.04));
    (rej.material as THREE.Material).transparent = true;
    (rej.material as THREE.Material).opacity = 0.3;
    escena.add(rej);
  } else if (aereo && e.modo !== 'ir') {
    const cob = e.cielo === 'despejado' ? 0.6 : 0.42;
    const base = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), marDeNubes(sol, cob, 12, false));
    base.rotation.x = -Math.PI / 2;
    base.position.y = -12;
    const capa = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), marDeNubes(sol, cob + 0.14, 7, true));
    capa.rotation.x = -Math.PI / 2;
    capa.position.y = -7;
    (capa.material as THREE.ShaderMaterial).uniforms.uEsc.value = 2.2;
    escena.add(base, capa);
    nubes.push(base.material as THREE.ShaderMaterial, capa.material as THREE.ShaderMaterial);
    // Cúmulos sueltos sobre el mar de nubes: dan volumen y paralaje cuando la cámara gira (semilla fija).
    let sem = 12345;
    const az = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 110; i++) {
      const ang = az() * Math.PI * 2, r = 45 + Math.pow(az(), 0.7) * 320;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: texturaCumulo(i % 4), transparent: true, depthWrite: false, fog: false}));
      const tam = 10 + az() * 22;
      sp.scale.set(tam, tam * 0.625, 1);
      sp.position.set(Math.cos(ang) * r, -12 + tam * 0.22, Math.sin(ang) * r);
      sp.material.opacity = Math.max(0.3, 1 - r / 420);
      escena.add(sp);
    }
  } else {
    sueloMat = suelo(sol, familia === 'mar', e.modo === 'ir' ? 0.6 : 1.2, e.modo === 'ir');
    const s = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), sueloMat);
    s.rotation.x = -Math.PI / 2;
    s.position.y = aereo ? -2 : -marco.tam.z * escala * 0.5 * (marco.vertical ? 0 : 1) - (marco.vertical ? 0.5 : 0) + (familia === 'mar' ? marco.tam.z * escala * 0.18 : 0);
    escena.add(s);
    // Sombra de contacto (mancha suave) bajo lo que va en tierra.
    if (!aereo) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const x = cv.getContext('2d')!;
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,0.55)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      const somb = new THREE.Mesh(new THREE.PlaneGeometry(marco.tam.x * escala * 1.5, 1.3),
        new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false}));
      somb.rotation.x = -Math.PI / 2;
      somb.position.y = s.position.y + 0.002;
      escena.add(somb);
    }
    // Sombra proyectada por el sol bajo (larga, de penumbra suave) sobre el suelo: capa que solo oscurece donde cae la
    // sombra de la pieza; el suelo pintado conserva su sombreador. La de contacto (arriba) sigue debajo.
    if (!aereo && e.modo !== 'ir') {
      const recibe = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({opacity: 0.62, color: '#1A2233'}));
      recibe.rotation.x = -Math.PI / 2;
      recibe.position.y = s.position.y + 0.003;
      recibe.receiveShadow = true;
      recibe.userData.sombraSol = true;
      escena.add(recibe);
    }
  }
  // Holograma, rayos X e IR: geometría horneada con las coordenadas normalizadas de cada vértice.
  const region = regionDe(clave, e.parte) ?? (e.modo === 'holograma' ? regionDe(clave, 'motores') : null);
  let holo: THREE.Mesh | null = null, bordes: THREE.LineSegments | null = null, fantasma: THREE.Mesh | null = null;
  let interiorG: THREE.Group | null = null, rotulo: THREE.Sprite | null = null, guia: THREE.Line | null = null;
  let anclaRotulo: THREE.Vector3 | null = null;
  let aro: THREE.Sprite | null = null;
  let parteInterna = false;
  const necesita = e.modo === 'holograma' || e.modo === 'rayosx' || (e.modo === 'ir');
  if (necesita) {
    const g = hornear(pieza, marco);
    const contenedor = new THREE.Group();
    contenedor.position.copy(pieza.position);
    raiz.add(contenedor);
    if (e.modo === 'rayosx') {
      pieza.visible = false;
      fantasma = new THREE.Mesh(g, holograma('#A9BECC', null, familia === 'tierra' || familia === 'mar' ? 0.5 : 0.7, true));
      contenedor.add(fantasma);
      const ed = new THREE.EdgesGeometry(g, 28);
      const lineas = new THREE.LineSegments(ed, new THREE.LineBasicMaterial({color: '#D6E2EA', transparent: true, opacity: 0.09,
        blending: THREE.AdditiveBlending, depthWrite: false}));
      contenedor.add(lineas);
      interiorG = interior(clave, nombre, marco);
      contenedor.add(interiorG);
    }
    if (region && e.modo !== 'ir') {
      // Rayos X con la parte modelada por dentro (el cañón y su tambor): se resalta solo esa pieza interior, no un trozo
      // del fuselaje (antes el cian cubría cabina y toma de aire).
      const internas: THREE.Mesh[] = [];
      interiorG?.traverse((o) => {
        let q: THREE.Object3D | null = o;
        while (q && q !== interiorG && q.userData.parte !== region.nombre) q = q.parent;
        if (q && q !== interiorG && (o as THREE.Mesh).isMesh) internas.push(o as THREE.Mesh);
      });
      const sel: number[] = [];
      const centro = new THREE.Vector3();
      let n = 0;
      if (internas.length) {
        const vistos = new Map<THREE.Material, THREE.Material>();
        interiorG!.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(interiorG!.matrixWorld).invert();
        const caja = new THREE.Box3();
        const a = new THREE.Vector3();
        for (const mm of internas) {
          const mat0 = mm.material as THREE.MeshStandardMaterial;
          let mat = vistos.get(mat0);
          if (!mat) {
            const c = mat0.clone();
            c.emissive = new THREE.Color(COLOR_HOLO);
            c.emissiveIntensity = 0.05;
            vistos.set(mat0, c);
            mat = c;
          }
          mm.material = mat;
          const rel = new THREE.Matrix4().multiplyMatrices(inv, mm.matrixWorld);
          const ed = new THREE.EdgesGeometry(mm.geometry, 35);
          const pp = ed.attributes.position;
          for (let i = 0; i < pp.count; i++) {
            a.fromBufferAttribute(pp, i).applyMatrix4(rel);
            sel.push(a.x, a.y, a.z);
            caja.expandByPoint(a);
          }
        }
        // El ancla va sobre el haz de tubos (la pieza que da nombre), no en medio del tambor.
        const canon = internas.find((x) => x.parent?.userData.haz) ?? internas[0];
        const rel = new THREE.Matrix4().multiplyMatrices(inv, canon.matrixWorld);
        centro.set(0, 0, 0).applyMatrix4(rel);
        n = 1;
        parteInterna = true;
        void caja;
      } else {
        // En rayos X el resalte es más tenue: deja ver el interior (depósitos y cúpulas de Starship) a través.
        holo = new THREE.Mesh(g, holograma(COLOR_HOLO, region, e.modo === 'rayosx' ? 0.22 : 1.25, false));
        contenedor.add(holo);
        // Contorno: aristas de la región (las dos puntas dentro de la caja).
        const ed = new THREE.EdgesGeometry(g, 20);
        const p = ed.attributes.position;
        const dentro = (v: THREE.Vector3) => {
          const u = marco.vertical ? (v.z - marco.caja.min.z) / marco.tam.z : (v.y - marco.caja.min.y) / marco.tam.y;
          const al = marco.vertical ? (v.y - marco.caja.min.y) / marco.tam.y : (v.z - marco.caja.min.z) / marco.tam.z;
          const w = Math.abs(v.x) / marco.semiAncho;
          return u >= region.u[0] && u <= region.u[1] && al >= region.v[0] && al <= region.v[1] && w >= region.w[0] && w <= region.w[1];
        };
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        for (let i = 0; i < p.count; i += 2) {
          a.fromBufferAttribute(p, i);
          b.fromBufferAttribute(p, i + 1);
          if (dentro(a) && dentro(b)) {
            sel.push(a.x, a.y, a.z, b.x, b.y, b.z);
            centro.add(a).add(b);
            n += 2;
          }
        }
      }
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(sel, 3));
      bordes = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({color: '#B8FCFF', transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false}));
      contenedor.add(bordes);
      if (n === 0) centro.copy(punto(marco, (region.u[0] + region.u[1]) / 2, (region.v[0] + region.v[1]) / 2, 0));
      else centro.divideScalar(n);
      // El rótulo flota por encima y a un lado de la parte; la línea guía lo une a ella.
      const texto = (e.rotulo || nombreParte(region.nombre)).toUpperCase();
      // Con rótulo propio («2 × F100»), el nombre de la parte va debajo como segunda línea («MOTORES»).
      const sub = e.rotulo && sinAcentos(e.rotulo) !== sinAcentos(region.nombre) ? nombreParte(region.nombre).toUpperCase() : '';
      rotulo = crearRotulo(texto, COLOR_HOLO, sub);
      escena.add(rotulo);
      escena.updateMatrixWorld(true);
      anclaRotulo = centro.clone().applyMatrix4(contenedor.matrixWorld);
      guia = new THREE.Line(new THREE.BufferGeometry().setFromPoints([anclaRotulo, anclaRotulo]),
        new THREE.LineBasicMaterial({color: COLOR_HOLO, transparent: true, depthTest: false, toneMapped: false}));
      guia.renderOrder = 9;
      escena.add(guia);
      // Aro en el arranque de la línea guía, sobre la parte (como el «LANTIRN» de f_0181).
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const cx = cv.getContext('2d')!;
      cx.strokeStyle = '#FFFFFF';
      cx.lineWidth = 5;
      cx.shadowColor = COLOR_HOLO;
      cx.shadowBlur = 8;
      cx.beginPath();
      cx.arc(32, 32, 22, 0, Math.PI * 2);
      cx.stroke();
      cx.fillStyle = '#FFFFFF';
      cx.beginPath();
      cx.arc(32, 32, 5, 0, Math.PI * 2);
      cx.fill();
      aro = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false, toneMapped: false}));
      aro.position.copy(anclaRotulo);
      aro.renderOrder = 10;
      escena.add(aro);
    }
    if (e.modo === 'ir') {
      // Partes calientes (motores) en blanco: la cámara térmica las ve primero.
      const calor = regionDe(clave, 'motores');
      if (calor) {
        holo = new THREE.Mesh(g, holograma('#FFFFFF', calor, 2.2, false));
        contenedor.add(holo);
      }
      // El cañón también sale tibio (dispara y lo calienta el sol): el blanco se lee entero, no solo su motor.
      const tibio = regionDe(clave, 'canon');
      if (tibio) contenedor.add(new THREE.Mesh(g, holograma('#FFFFFF', tibio, 0.9, false)));
    }
  }
  // Postquemadores encendidos en el plano de héroe de un caza (f_0337): un brillo en cada tobera.
  const brillos: THREE.Sprite[] = [];
  if (familia === 'aire' && e.modo === 'heroe') {
    const dos = BIMOTORES.test(`${clave} ${nombre}`.toLowerCase());
    for (const x of dos ? [-0.55, 0.55] : [0]) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map: texturaBrillo(), blending: THREE.AdditiveBlending, depthWrite: false,
        transparent: true, toneMapped: false}));
      const p = enEje(marco, 0.0, x, -0.1);
      s.position.copy(p);
      s.scale.setScalar(marco.radio * 1.6);
      s.userData.base = marco.radio * 1.6;
      pieza.add(s);
      brillos.push(s);
    }
  }
  const camara = new THREE.PerspectiveCamera(28, 16 / 9, 0.01, 12000);
  return {escena, camara, pieza: raiz, marco, familia, holo, bordes, fantasma, interior: interiorG, rotulo, guia, anclaRotulo, aro, nubes,
    suelo: sueloMat, brillos, sol, aereo, centro: new THREE.Vector3(), tamano, parteInterna,
    estrella: RAYOSX_JUEGO.test(clave.toLowerCase())};
};

const escenaDe = (e: ElemDetalle) => {
  const k = `${claveEscena(e)}|${idiomaDetalle}`; // el rótulo de la parte va en la escena: una por idioma
  let s = escenas.get(k);
  if (s === undefined) {
    const n = construir(e);
    if (!n) return null;
    s = n;
    escenas.set(k, s);
    // Pocas escenas en memoria: cada una lleva su pieza completa.
    if (escenas.size > 4) {
      const [vieja] = escenas.keys();
      const sv = escenas.get(vieja);
      if (sv) {
        lentes.get(sv.escena)?.liberar(); // los objetivos de render de la lente (HDR, AO, bloom) no los suelta el GC
        lentes.delete(sv.escena);
      }
      escenas.delete(vieja);
    }
  }
  return s;
};

// ── Cámara del plano ───────────────────────────────────────────────────────────

/**
 * Pose de la cámara: órbita lenta alrededor de la pieza (giro grados en el plano) y, en la bajada, desde muy arriba y
 * mirando abajo (como la cámara del mapa) hasta la pose del plano.
 */
const poseCamara = (s: Escena, e: ElemDetalle, avance: number, bajada: number, aspecto: number) => {
  const cam = s.camara;
  cam.aspect = aspecto;
  const vertical = s.marco.vertical;
  // Encuadre: la pieza llena ~80 % del lado que manda (ancho en horizontal; alto si la pieza es vertical).
  const fov = e.modo === 'ir' ? 16 : 30;
  cam.fov = fov;
  const tanV = Math.tan((fov * Math.PI) / 360);
  const tanH = tanV * aspecto;
  // Héroe de un avión: pequeño en un cielo grande, como f_0337 (≈ 45 % del ancho); en tierra llena más.
  const llenar = e.modo === 'ir' ? 0.42 : e.modo === 'rayosx' || e.modo === 'holograma' ? 0.86 : s.aereo ? 0.7 : 0.78;
  const dist = vertical ? 0.5 / (tanV * llenar) : 0.5 / (Math.min(tanH, tanV * 1.9) * llenar);
  const pasos: Record<string, [number, number]> = {heroe: [-44, 3], holograma: [-62, 16], rayosx: [-82, 12], ir: [-25, 52]};
  let [az0, el0] = pasos[e.modo] ?? pasos.heroe;
  // Rayos X de una parte modelada por dentro (cañón): plano cercano de tres cuartos delantero desde el lado de la parte,
  // como f_0001; el encuadre se centra entre la parte y el centro de la pieza.
  const cerca = e.modo === 'rayosx' && s.anclaRotulo && s.parteInterna;
  if (cerca) {
    az0 = (s.anclaRotulo!.x >= 0 ? 1 : -1) * 148;
    el0 = 6;
  }
  const az = ((az0 + e.giro * (avance - 0.5)) * Math.PI) / 180;
  const el = (Math.max(-10, el0 + (vertical ? -4 : 0)) * Math.PI) / 180;
  // Bajada: de cenital y lejos (el mapa visto desde arriba) a la pose, con la curva rápida al final.
  const k = 1 - Math.pow(1 - bajada, 2.4);
  const elev = el + (Math.PI / 2 - 0.05 - el) * (1 - k);
  const d = dist * (cerca ? 0.2 : 1) * (1 + 14 * Math.pow(1 - k, 1.6));
  // Héroe en vuelo: la cámara mira por encima del avión (queda en el tercio bajo y el horizonte entra arriba, f_0337).
  const alzar = e.modo === 'heroe' && s.aereo && !vertical ? d * Math.tan((5 * Math.PI) / 180) : 0;
  const objetivo = cerca ? s.anclaRotulo!.clone().multiplyScalar(0.8) : new THREE.Vector3(0, vertical ? 0.05 : alzar, 0);
  cam.position.set(objetivo.x + d * Math.sin(az) * Math.cos(elev), objetivo.y - alzar + d * Math.sin(elev), objetivo.z + d * Math.cos(az) * Math.cos(elev));
  cam.up.set(0, 1, 0);
  cam.lookAt(objetivo);
  // Leve balanceo en el plano de héroe (cámara de persecución) y temblor del pod en IR.
  if (e.modo === 'heroe' && s.aereo) cam.rotateZ(Math.sin(avance * 5.2) * 0.012);
  if (e.modo === 'ir') cam.rotateZ(0.002 * Math.sin(avance * 40));
  cam.updateProjectionMatrix();
};

// ── Pintado ────────────────────────────────────────────────────────────────────

const asegurarRenderer = (w: number, h: number) => {
  if (!renderer) {
    lienzo = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({powerPreference: 'high-performance', canvas: lienzo, antialias: true, alpha: false, preserveDrawingBuffer: true});
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  if (lienzo!.width !== w || lienzo!.height !== h) renderer.setSize(w, h, false);
  if (!entorno) {
    const pm = new THREE.PMREMGenerator(renderer);
    entorno = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return renderer;
};

/** Nubes de la bajada: la cámara atraviesa un velo de nubes entre el mapa y la pieza (oculta el cambio de escena). */
let velo: HTMLCanvasElement | null = null;
const veloNubes = () => {
  if (velo) return velo;
  velo = document.createElement('canvas');
  velo.width = velo.height = 256;
  const x = velo.getContext('2d')!;
  const img = x.createImageData(256, 256);
  const h = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ruido = (u: number, v: number) => {
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const a = h(i % 64, j % 64), b = h((i + 1) % 64, j % 64), c = h(i % 64, (j + 1) % 64), d = h((i + 1) % 64, (j + 1) % 64);
    const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  };
  for (let y = 0; y < 256; y++) for (let xx = 0; xx < 256; xx++) {
    let s = 0, amp = 0.5, f = 4 / 256;
    for (let o = 0; o < 5; o++) {
      s += amp * ruido(xx * f * 64 / 4, y * f * 64 / 4);
      amp *= 0.5;
      f *= 2;
    }
    const a = Math.max(0, Math.min(1, (s - 0.32) / 0.4));
    const k = (y * 256 + xx) * 4;
    img.data[k] = 246;
    img.data[k + 1] = 249;
    img.data[k + 2] = 252;
    img.data[k + 3] = Math.round(a * 255);
  }
  x.putImageData(img, 0, 0);
  return velo;
};

/** Halo y destello del sol en pantalla (sobre la imagen 3D): núcleo, corona ancha, raya anamórfica y fantasmas. */
const destelloSol = (ctx: CanvasRenderingContext2D, s: Escena, w: number, h: number, op: number) => {
  const p = s.sol.clone().multiplyScalar(3000).add(s.camara.position).project(s.camara);
  if (p.z > 1 || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
  const x = (p.x * 0.5 + 0.5) * w, y = (-p.y * 0.5 + 0.5) * h;
  const fuera = Math.max(0, Math.abs(p.x) - 1, Math.abs(p.y) - 1);
  const k = op * Math.max(0, 1 - fuera * 1.4);
  if (k <= 0.01) return;
  const u = Math.min(w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Halo contenido: no lava el cielo (antes 0,55 de radio y 0,55 de núcleo). Núcleo más discreto (21-10: el disco blanco
  // con su raya se comía la mirada a la pieza; 0,4 → 0,18 de núcleo, raya 0,2 → 0,08 y más corta).
  const g = ctx.createRadialGradient(x, y, 0, x, y, u * 0.26);
  g.addColorStop(0, `rgba(255,236,200,${0.18 * k})`);
  g.addColorStop(0.1, `rgba(255,214,160,${0.08 * k})`);
  g.addColorStop(0.4, `rgba(255,190,130,${0.04 * k})`);
  g.addColorStop(1, 'rgba(255,170,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = ctx.createLinearGradient(x - u * 0.6, y, x + u * 0.6, y);
  r.addColorStop(0, 'rgba(255,220,180,0)');
  r.addColorStop(0.5, `rgba(255,236,210,${0.08 * k})`);
  r.addColorStop(1, 'rgba(255,220,180,0)');
  ctx.fillStyle = r;
  ctx.fillRect(x - u * 0.6, y - u * 0.004, 1.2 * u, u * 0.008);
  // Fantasmas de la lente sobre la línea sol–centro.
  const cx = w / 2, cy = h / 2;
  for (const [f, rad, a] of [[0.55, 0.035, 0.16], [0.95, 0.06, 0.1], [1.35, 0.02, 0.2], [1.7, 0.09, 0.06]] as const) {
    const gx = x + (cx - x) * f * 2, gy = y + (cy - y) * f * 2;
    const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, u * rad);
    gg.addColorStop(0, `rgba(190,220,255,${a * k})`);
    gg.addColorStop(1, 'rgba(190,220,255,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(gx, gy, u * rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

/** HUD de un pod de puntería en infrarrojo (f_0277): marco de esquinas, retícula, escalas, textos y láser verde. */
const hudIR = (ctx: CanvasRenderingContext2D, w: number, h: number, e: ElemDetalle, t: number, op: number, nombre: string, juego = false) => {
  const u = Math.min(w, h) / 1080;
  ctx.save();
  ctx.globalAlpha = op;
  // Estilo videojuego: trazo verde de visor con brillo; el resto, blanco de pod real.
  ctx.strokeStyle = juego ? 'rgba(140,255,170,0.95)' : 'rgba(235,240,235,0.92)';
  ctx.fillStyle = juego ? 'rgba(160,255,185,0.98)' : 'rgba(235,240,235,0.95)';
  if (juego) {
    ctx.shadowColor = 'rgba(90,255,140,0.8)';
    ctx.shadowBlur = 10 * u;
  }
  ctx.lineWidth = Math.max(1, 2.2 * u);
  ctx.font = `600 ${Math.round(30 * u)}px "JetBrains Mono", "Consolas", monospace`;
  ctx.textBaseline = 'top';
  const m = 40 * u;
  ctx.fillText('IR', m, m);
  ctx.fillText('NARROW', m, m + 36 * u);
  const trk = `TRK ${String(10 + (Math.floor(t * 3) % 7)).padStart(3, '0')}`;
  ctx.textAlign = 'right';
  ctx.fillText(trk, w - m, m);
  ctx.fillText(nombre.toUpperCase().slice(0, 26), w - m, m + 36 * u);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  if (e.arma) ctx.fillText(e.arma.toUpperCase(), m, h - m);
  ctx.textAlign = 'right';
  ctx.font = `600 ${Math.round(20 * u)}px "JetBrains Mono", "Consolas", monospace`;
  // Encima de la línea de fuente (abajo a la derecha del cuadro).
  ctx.fillText('STD  SNOR', w - m, h - m - 90 * u);
  ctx.fillText('ARGP  RDL  ALNG', w - m, h - m - 60 * u);
  // Escalas de elevación a los lados.
  const cx = w / 2, cy = h / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = -20; i <= 20; i += 5) {
    const y = cy - i * 9 * u;
    const largo = i % 10 === 0 ? 22 * u : 12 * u;
    ctx.beginPath();
    ctx.moveTo(w - m - 60 * u, y);
    ctx.lineTo(w - m - 60 * u + largo, y);
    ctx.moveTo(m + 20 * u, y);
    ctx.lineTo(m + 20 * u + largo * 0.6, y);
    ctx.stroke();
    if (i % 10 === 0) ctx.fillText(String(i), w - m - 30 * u, y);
  }
  // Retícula: cruz partida, cajetín de seguimiento y esquinas del campo.
  const r = 70 * u;
  ctx.beginPath();
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(cx + a * r * 0.35, cy + b * r * 0.35);
    ctx.lineTo(cx + a * r * 1.6, cy + b * r * 1.6);
  }
  ctx.stroke();
  ctx.strokeRect(cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8);
  const esq = 60 * u, mx = w * 0.18, my = h * 0.14;
  ctx.beginPath();
  for (const [x, y, sx, sy] of [[mx, my, 1, 1], [w - mx, my, -1, 1], [mx, h - my, 1, -1], [w - mx, h - my, -1, -1]]) {
    ctx.moveTo(x, y + sy * esq);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * esq, y);
  }
  ctx.stroke();
  if (juego) {
    // Fijación de blanco de juego: corchetes que se cierran sobre el blanco y giran, barra de fijación y «LOCK».
    const fij = Math.min(1, ((t - e.desde) % 4) / 1.6);
    const rb = r * (2.6 - 1.3 * fij), ang = t * 0.8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.moveTo(rb, rb - 26 * u);
      ctx.lineTo(rb, rb);
      ctx.lineTo(rb - 26 * u, rb);
    }
    ctx.stroke();
    ctx.restore();
    const bw = 220 * u, by = cy + r * 2.9;
    ctx.strokeRect(cx - bw / 2, by, bw, 14 * u);
    ctx.fillRect(cx - bw / 2 + 3 * u, by + 3 * u, (bw - 6 * u) * fij, 8 * u);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${Math.round(26 * u)}px "JetBrains Mono", "Consolas", monospace`;
    if (fij >= 1 && Math.sin(t * 12) > -0.3) {
      // «LOCK» grande y legible: el doble de cuerpo, con placa oscura detrás y contorno.
      // Sexta tanda: cuerpo 92 (antes 54), placa más opaca y contorno más grueso: se lee en la hoja a tamaño de miniatura.
      ctx.font = `900 ${Math.round(92 * u)}px "JetBrains Mono", "Consolas", monospace`;
      const tw = ctx.measureText('◆ LOCK ◆').width, pad = 18 * u;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(cx - tw / 2 - pad, by + 20 * u, tw + pad * 2, 108 * u);
      ctx.strokeStyle = 'rgba(90,255,120,0.9)';
      ctx.lineWidth = 3 * u;
      ctx.strokeRect(cx - tw / 2 - pad, by + 20 * u, tw + pad * 2, 108 * u);
      ctx.restore();
      ctx.save();
      ctx.lineWidth = 6 * u;
      ctx.strokeStyle = 'rgba(0,25,8,0.95)';
      ctx.strokeText('◆ LOCK ◆', cx, by + 28 * u);
      ctx.restore();
      ctx.fillText('◆ LOCK ◆', cx, by + 28 * u);
    }
    else if (fij < 1) ctx.fillText(`${idiomaDetalle === 'en' ? 'LOCKING' : 'FIJANDO'} ${Math.round(fij * 100)} %`, cx, by + 24 * u);
    ctx.shadowBlur = 0;
  }
  // Láser de designación: línea verde del borde derecho al blanco, con un leve parpadeo.
  const g = ctx.createLinearGradient(w, cy, cx, cy);
  const pulso = 0.75 + 0.25 * Math.sin(t * 30);
  g.addColorStop(0, `rgba(90,255,120,${0.9 * pulso})`);
  g.addColorStop(1, `rgba(150,255,160,${0.15 * pulso})`);
  ctx.strokeStyle = g;
  ctx.lineWidth = 3.5 * u;
  ctx.shadowColor = 'rgba(80,255,110,0.9)';
  ctx.shadowBlur = 14 * u;
  ctx.beginPath();
  ctx.moveTo(w, cy);
  ctx.lineTo(cx + r * 0.35, cy);
  ctx.stroke();
  ctx.restore();
};

/**
 * Pinta el plano de detalle del segundo t en el lienzo 2D (vista previa y render). `proyectar` sitúa en pantalla el
 * punto del mapa de la pieza (la bajada sale de ahí). Devuelve la cobertura (0 = mapa limpio, 1 = la pieza tapa todo).
 */
/**
 * Bloom de juego (estilo videojuego): paso de brillos a ¼ de resolución (solo lo casi blanco sobrevive al contraste) y dos
 * desenfoques sumados en modo 'lighter' sobre la imagen. Todo en 2D, sin tocar el renderer ni los materiales.
 */
let lienzoBloom: HTMLCanvasElement | null = null;
const bloomJuego = (ctx: CanvasRenderingContext2D, fuente: HTMLCanvasElement, w: number, h: number, k: number) => {
  const bw = Math.max(2, Math.round(w / 4)), bh = Math.max(2, Math.round(h / 4));
  const c = (lienzoBloom ??= document.createElement('canvas'));
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'copy';
  g.filter = 'brightness(0.55) contrast(3.2) saturate(1.3)';
  g.drawImage(fuente, 0, 0, bw, bh);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [r, a] of [[0.006, 0.6], [0.022, 0.45]]) {
    ctx.globalAlpha = k * a;
    ctx.filter = `blur(${Math.max(1, h * r).toFixed(1)}px)`;
    ctx.drawImage(c, 0, 0, w, h);
  }
  ctx.restore();
};

/**
 * Halo cian de juego solo para los misiles en rayos X (sexta tanda): el cuerpo del misil es fino y el bloom general apenas
 * lo despegaba del fondo. Se toman sus brillos a ¼ de resolución, se tiñen de cian y se suman con dos desenfoques amplios.
 * Todo en 2D sobre el lienzo; ningún material (regla 22).
 */
let lienzoHalo: HTMLCanvasElement | null = null;
const haloMisilJuego = (ctx: CanvasRenderingContext2D, fuente: HTMLCanvasElement, w: number, h: number, k: number) => {
  const bw = Math.max(2, Math.round(w / 4)), bh = Math.max(2, Math.round(h / 4));
  const c = (lienzoHalo ??= document.createElement('canvas'));
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'copy';
  g.filter = 'grayscale(1) brightness(0.7) contrast(2.6)';
  g.drawImage(fuente, 0, 0, bw, bh);
  g.filter = 'none';
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#3FE6FF';
  g.fillRect(0, 0, bw, bh);
  g.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [r, a] of [[0.012, 0.9], [0.04, 0.7]]) {
    ctx.globalAlpha = Math.min(1, k * a);
    ctx.filter = `blur(${Math.max(1, h * r).toFixed(1)}px)`;
    ctx.drawImage(c, 0, 0, w, h);
  }
  ctx.restore();
};

export const pintarDetalle = (ctx: CanvasRenderingContext2D, w: number, h: number, p: Proyecto, t: number,
  proyectar?: (en: LonLat) => [number, number] | null) => {
  const d = detalleEn(p, t);
  if (!d || d.bajada <= 0.001) return 0;
  idiomaDetalle = p.opciones?.idioma === 'en' ? 'en' : 'es';
  const {e, bajada, avance} = d;
  const s = escenaDe(e);
  if (!s) return 0;
  // Resolución de trabajo: la del lienzo (el render a 4K pinta a 4K); la vista previa pinta a su tamaño en pantalla.
  const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  const r = asegurarRenderer(W, H);
  s.escena.environment = entorno;
  s.escena.environmentIntensity = 0.55;
  poseCamara(s, e, avance, bajada, W / H);
  const tiempo = t - e.desde;
  for (const m of s.nubes) m.uniforms.uT.value = tiempo * 14;
  if (s.suelo) s.suelo.uniforms.uT.value = tiempo;
  for (const m of [s.holo, s.fantasma]) if (m) (m.material as THREE.ShaderMaterial).uniforms.uT.value = tiempo;
  // Rayos X de juego: solo con el estilo videojuego y en las piezas estrella (la escena se comparte entre estilos).
  const rayosJuego = p.estilo === 'videojuego' && e.modo === 'rayosx' && s.estrella;
  if (s.fantasma) {
    const u = (s.fantasma.material as THREE.ShaderMaterial).uniforms;
    // Misiles (fuselaje fino, poco solape): filo de juego más grueso y vivo, sin subir el del F-15 (se quemaba).
    u.uJ.value = rayosJuego ? (MISIL_JUEGO.test(e.pieza.toLowerCase()) ? 2.4 : 1) : 0;
    u.uColor.value.set(rayosJuego ? COLOR_RAYOSX_JUEGO : '#A9BECC');
  }
  // Holograma: se enciende tras la bajada, con un parpadeo de arranque.
  const enc = suave((bajada - 0.6) / 0.3) * (e.modo === 'holograma' ? suave((tiempo - e.entrada) / 0.5) * 0.85 + 0.15 : 1);
  if (s.holo) (s.holo.material as THREE.ShaderMaterial).uniforms.uI.value = (e.modo === 'ir' ? 1.5 : e.modo === 'rayosx' ? 0.22 : 1.25) * enc * (0.9 + 0.1 * Math.sin(tiempo * 17));
  if (s.bordes) (s.bordes.material as THREE.LineBasicMaterial).opacity = (s.parteInterna ? 0.45 : 0.95) * enc;
  for (const b of s.brillos) b.scale.setScalar((b.userData.base as number) * (0.9 + 0.12 * Math.sin(tiempo * 23 + b.position.x)));
  if (s.interior) s.interior.traverse((o) => {
    if (o.userData.gira) o.rotation.y = tiempo * 3;
  });
  // Rótulo 3D: a un lado y por encima de la parte, del tamaño de un rótulo legible (≈ 6 % del alto).
  if (s.rotulo && s.anclaRotulo && s.guia) {
    const ancla = s.anclaRotulo;
    // En pantalla: por encima de la parte y hacia el centro del cuadro, sin salirse de la zona segura; a la misma
    // profundidad que la parte (se lee pegado a ella, con su línea guía corta).
    s.camara.updateMatrixWorld();
    const ndc = ancla.clone().project(s.camara);
    const nx = Math.max(-0.72, Math.min(0.72, ndc.x + (ndc.x > 0 ? -0.2 : 0.2)));
    const ny = Math.max(-0.6, Math.min(0.72, ndc.y + 0.3));
    const pos = new THREE.Vector3(nx, ny, ndc.z).unproject(s.camara);
    const dist = s.camara.position.distanceTo(pos);
    const altoMundo = 2 * dist * Math.tan((s.camara.fov * Math.PI) / 360);
    s.rotulo.position.copy(pos);
    const alto = altoMundo * 0.065;
    s.rotulo.scale.set(alto * (s.rotulo.userData.aspecto as number), alto, 1);
    (s.rotulo.material as THREE.SpriteMaterial).opacity = enc;
    // Línea guía con codo (f_0181): diagonal desde el aro hasta el extremo del subrayado más cercano a la parte, que
    // sigue en horizontal bajo el rótulo.
    const ancho = alto * (s.rotulo.userData.aspecto as number);
    const bajo = alto * (0.5 - ((s.rotulo.userData.subrayado as number) ?? 0.9));
    const derecha = new THREE.Vector3(1, 0, 0).applyQuaternion(s.camara.quaternion);
    const arriba = new THREE.Vector3(0, 1, 0).applyQuaternion(s.camara.quaternion);
    const lado = ndc.x > nx ? 1 : -1;
    const codo = pos.clone().addScaledVector(arriba, bajo).addScaledVector(derecha, lado * (ancho / 2 - alto * 0.18));
    s.guia.geometry.setFromPoints([ancla, codo]);
    (s.guia.material as THREE.LineBasicMaterial).opacity = enc;
    if (s.aro) {
      s.aro.scale.setScalar(alto * 0.9);
      (s.aro.material as THREE.SpriteMaterial).opacity = enc;
    }
  }
  // Lente de cine (src/lente-cine.ts): AO, bloom físico, DOF al sujeto, etalonaje, viñeta, aberración y grano. ?sinLente
  // (o window.eeSinLente) la apaga para la comparación antes/después (docs/img/salto-visual/).
  // La lente 3D (bloom HDR + DOF) va por opción mientras no se valide con GPU real: en SwiftShader cambiaba el encuadre y
  // apagaba el halo del sol (revisión 10-11, docs/img/salto-visual/). Se activa con opciones.lenteCine3d o window.eeLenteCine3d.
  const lente3d = p.opciones?.lenteCine3d === true || Boolean((globalThis as unknown as {eeLenteCine3d?: boolean}).eeLenteCine3d);
  if ((globalThis as unknown as {eeSinLente?: boolean}).eeSinLente || p.estilo === 'videojuego' || !lente3d) r.render(s.escena, s.camara);
  else {
    const perfil = e.modo === 'ir' ? PERFILES_LENTE.termico : e.modo === 'rayosx' || e.modo === 'holograma' ? PERFILES_LENTE.estudio
      : s.aereo ? PERFILES_LENTE.tierra : PERFILES_LENTE.detalle;
    let lente = lentes.get(s.escena);
    if (!lente) lentes.set(s.escena, (lente = crearLenteCine(r, s.escena, s.camara, perfil)));
    lente.fijarPerfil(perfil);
    lente.pintar(t, s.camara.position.length());
    (window as unknown as {eeLenteCine?: Record<string, number | boolean>}).eeLenteCine = lente.estado();
  }
  (window as unknown as {eeLienzoDetalle?: HTMLCanvasElement}).eeLienzoDetalle = lienzo!;
  // Composición: la imagen 3D entra con la bajada (oculta tras el velo de nubes), y vuelve al mapa igual.
  const op = suave((bajada - 0.32) / 0.3);
  const veloOp = Math.sin(Math.min(1, Math.max(0, (bajada - 0.08) / 0.75)) * Math.PI) * (s.aereo || e.modo === 'ir' ? 1 : 0.85);
  // Empuje sobre el punto del mapa: lo que queda del mapa se acerca hacia la pieza.
  const pt = e.en && proyectar ? proyectar(e.en) : null;
  const [px, py] = pt ?? [w / 2, h / 2];
  const irJuego = p.estilo === 'videojuego' && e.modo === 'ir';
  ctx.save();
  if (op > 0) {
    ctx.globalAlpha = op;
    // HUD térmico de juego: paleta ironbow con el suelo oscuro (solo 2D, ningún material); el HUD sigue en verde.
    if (irJuego) ctx.drawImage(termicoIronbow(lienzo!, w, h), 0, 0, w, h);
    else {
      if (e.modo === 'ir') ctx.filter = 'grayscale(1) contrast(1.6) brightness(0.95)';
      ctx.drawImage(lienzo!, 0, 0, w, h);
    }
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    // Lente de cine 2D sobre el plano 3D (viñeta y grano de película; nada en térmico ni en el registro infografía).
    if (!(globalThis as unknown as {eeSinLente?: boolean}).eeSinLente && p.estilo !== 'videojuego' && e.modo === 'heroe') {
      ctx.globalAlpha = op;
      acabadoLenteMapa(ctx, w, h, {vineta: 0.2, grano: 0.012}, Math.round(t * (p.fps ?? 30)));
      ctx.globalAlpha = 1;
    }
  }
  // Estilo videojuego (H fase 2): bloom de juego en el héroe (sol, cielo y reflejos) y en el holograma (parte encendida,
  // contorno y rótulo 3D), y un halo de sol más generoso. El resto de estilos, como estaban.
  const juego = p.estilo === 'videojuego' && (e.modo === 'heroe' || e.modo === 'holograma' || (e.modo === 'rayosx' && s.estrella));
  if (juego && op > 0) bloomJuego(ctx, lienzo!, w, h, op * (e.modo === 'heroe' ? 0.6 : e.modo === 'rayosx' ? 0.5 : 0.8));
  if (juego && op > 0 && e.modo === 'rayosx' && MISIL_JUEGO.test(e.pieza.toLowerCase())) haloMisilJuego(ctx, lienzo!, w, h, op);
  if (e.modo === 'heroe' && op > 0) destelloSol(ctx, s, w, h, juego ? op * 1.7 : op);
  if (e.modo === 'ir' && op > 0) {
    // Grano del sensor y líneas de barrido.
    ctx.globalAlpha = 0.08 * op;
    ctx.fillStyle = '#000';
    const paso = Math.max(2, Math.round(h / 270));
    for (let y = (Math.floor(t * 60) % paso); y < h; y += paso * 2) ctx.fillRect(0, y, w, Math.max(1, paso / 2));
    ctx.globalAlpha = 1;
    hudIR(ctx, w, h, e, t, op, ((idiomaDetalle === 'en' ? NOMBRES_EN[e.pieza] : null) ?? piezaPorClave(e.pieza)?.nombre)?.replace(/\s*\(.*$/, '') ?? e.pieza, irJuego);
  }
  if (veloOp > 0.01) {
    const v = veloNubes();
    const zoom = 1 + bajada * 2.2;
    ctx.globalAlpha = Math.min(1, veloOp * 1.25);
    for (let i = 0; i < 2; i++) {
      const z = zoom * (1 + i * 0.6);
      const tw = w * 1.6 * z, th = h * 1.6 * z;
      ctx.drawImage(v, px - tw / 2 + i * w * 0.13, py - th / 2 - i * h * 0.1, tw, th);
    }
    ctx.globalAlpha = Math.max(0, veloOp - 0.35) * 0.9;
    ctx.fillStyle = '#F2F6FA';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  return op;
};

/** Pistas para el inspector y el MCP: familia y partes con nombre de la pieza. */
export const partesDePieza = (pieza: string) => {
  const clave = piezaPorClave(pieza)?.clave ?? pieza;
  return PARTES_DETALLE[familiaDe(clave)];
};
