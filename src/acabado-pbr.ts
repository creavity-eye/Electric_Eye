// Acabado de superficie PBR de las piezas militares del catálogo (src/catalogo3d.ts): lo que separa una maqueta de
// plástico de un vehículo de verdad a pocos metros de cámara. Sin texturas que pesen ni UV: un sombreador procedimental
// en el marco de la pieza y en METROS reales (atributo `apPos`, horneado al construir), así el panelado tiene su tamaño
// real sea cual sea la escala del mapa y no «nada» cuando la pieza vuela o gira.
//
// Qué añade, por tipo de pieza (TIPOS, medidas de referencia más abajo):
//   · Líneas de panel en relieve (hundidas) y oscurecidas, en tresbolillo, con el tamaño típico de cada familia.
//   · Remaches/pernos a lo largo de las juntas (aviones y blindados; los buques modernos van soldados: sin remaches).
//   · Suciedad a dos escalas (fbm) que mueve albedo y rugosidad (el metal pintado no tiene una rugosidad única).
//   · Chorreones verticales: hollín y polvo en blindados, óxido en buques (el típico chorreo de los imbornales).
//   · Relieve real: la normal se perturba con la altura de juntas y remaches (como un mapa de relieve), así la luz del
//     sol las dibuja y proyectan su microsombra de sombreado.
//   · Luces de navegación reales (OACI Anexo 8 / 14 CFR 25.1385; COLREG 72 regla 21): ala izquierda roja, derecha
//     verde y blanca en cola; en buques, tope blanco y costados rojo (babor) / verde (estribor).
// Antialias: cada rasgo se apaga cuando mide menos de ~⅓ de píxel (fwidth), así a distancia no hay moiré ni dientes.
//
// Referencias del tamaño de panel y remache: Boeing/Lockheed (paneles de acceso de 0,6–1,2 m, remache de cabeza
// avellanada de 4,8 mm a paso de 25–40 mm en costuras, aquí agrupados a 90 mm para que se lean), planchas de blindaje
// laminado de 1–2 m con soldaduras (Abrams, Leopard 2, T-90), planchas de casco naval de 2,4–3,0 m × 1,5 m (NAVSEA),
// losetas anecoicas de ~1 × 0,5 m (clase Virginia / Kilo). Las fotos de referencia: docs/img/brutal/objetos-*.jpg.
import * as THREE from 'three';

type Tipo = {
  /** Tamaño del panel (m), ancho de la junta (m), profundidad de la junta (m). */
  panel: [number, number]; junta: number; prof: number;
  /** Remaches: paso y radio (m); 0 = sin remaches. */
  remache: [number, number];
  /** Suciedad (variación de albedo), variación de rugosidad, chorreones y color del chorreón. */
  sucio: number; rug: number; chorreo: number; tinte: [number, number, number];
};

const HOLLIN: [number, number, number] = [0.16, 0.14, 0.12];
const POLVO: [number, number, number] = [0.52, 0.45, 0.34];
const OXIDO: [number, number, number] = [0.42, 0.22, 0.12];

export const TIPOS: Record<string, Tipo> = {
  avion: {panel: [1.2, 0.75], junta: 0.006, prof: 0.0025, remache: [0.09, 0.0065], sucio: 0.1, rug: 0.12, chorreo: 0.06, tinte: HOLLIN},
  helicoptero: {panel: [0.9, 0.6], junta: 0.007, prof: 0.003, remache: [0.08, 0.007], sucio: 0.14, rug: 0.14, chorreo: 0.1, tinte: HOLLIN},
  dron: {panel: [0.8, 0.5], junta: 0.005, prof: 0.002, remache: [0.07, 0.005], sucio: 0.08, rug: 0.1, chorreo: 0.04, tinte: HOLLIN},
  misil: {panel: [1.5, 0.8], junta: 0.005, prof: 0.002, remache: [0.1, 0.005], sucio: 0.05, rug: 0.08, chorreo: 0.03, tinte: HOLLIN},
  blindado: {panel: [1.6, 1.0], junta: 0.012, prof: 0.006, remache: [0.2, 0.014], sucio: 0.22, rug: 0.2, chorreo: 0.16, tinte: POLVO},
  defensa: {panel: [1.5, 1.0], junta: 0.01, prof: 0.005, remache: [0.18, 0.012], sucio: 0.18, rug: 0.18, chorreo: 0.12, tinte: POLVO},
  lanzador: {panel: [1.5, 1.0], junta: 0.01, prof: 0.005, remache: [0.18, 0.012], sucio: 0.18, rug: 0.18, chorreo: 0.12, tinte: POLVO},
  buque: {panel: [2.8, 1.5], junta: 0.018, prof: 0.006, remache: [0, 0], sucio: 0.18, rug: 0.18, chorreo: 0.45, tinte: OXIDO},
  submarino: {panel: [1.0, 0.5], junta: 0.012, prof: 0.006, remache: [0, 0], sucio: 0.08, rug: 0.1, chorreo: 0.08, tinte: OXIDO},
};

const GLSL_COMUN = /* glsl */ `
varying vec3 vAP;
float apHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float apRuido(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(apHash(i), apHash(i + vec3(1, 0, 0)), f.x), mix(apHash(i + vec3(0, 1, 0)), apHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(apHash(i + vec3(0, 0, 1)), apHash(i + vec3(1, 0, 1)), f.x), mix(apHash(i + vec3(0, 1, 1)), apHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float apFbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * apRuido(p); p *= 2.03; a *= 0.5; } return s; }
// Junta (1 en la línea) y remaches (1 en la cabeza) de un plano con coordenadas q (m); px = tamaño del píxel en m.
vec2 apPlano(vec2 q, float px) {
  vec2 tam = AP_PANEL;
  vec2 c = q / tam;
  c.x += step(1.0, mod(floor(c.y), 2.0)) * 0.5;
  vec2 d = (0.5 - abs(fract(c) - 0.5)) * tam;
  float e = min(d.x, d.y);
  float vis = clamp(AP_JUNTA * 3.0 / px - 0.3, 0.0, 1.0);
  float j = (1.0 - smoothstep(AP_JUNTA * 0.5, AP_JUNTA * 0.5 + max(px, AP_JUNTA * 0.5), e)) * vis;
  float r = 0.0;
#if AP_CON_REMACHES
  float rr = AP_REMACHE_R;
  float visr = clamp(rr * 2.0 / px - 0.4, 0.0, 1.0);
  if (visr > 0.0) {
    float off = rr * 3.0;
    float ax = mod(q.x, AP_REMACHE_P) - AP_REMACHE_P * 0.5;
    float ay = d.y - off;
    float by = mod(q.y, AP_REMACHE_P) - AP_REMACHE_P * 0.5;
    float bx = d.x - off;
    float l = min(length(vec2(ax, ay)), length(vec2(bx, by)));
    r = (1.0 - smoothstep(rr * 0.55, rr, l)) * visr;
  }
#endif
  return vec2(j, r);
}
vec3 apPerturbar(vec3 sp, vec3 sn, float h, float k) {
  vec3 sx = dFdx(sp); vec3 sy = dFdy(sp);
  vec3 r1 = cross(sy, sn); vec3 r2 = cross(sn, sx);
  float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(h), dFdy(h)) * k;
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * sn - g);
}
`;

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

/** Inyecta el acabado en un material estándar marcado con userData.acabadoPBR (= clave de TIPOS). */
const inyectar = (shader: THREE.WebGLProgramParametersWithUniforms, tipo: string) => {
  const t = TIPOS[tipo] ?? TIPOS.blindado;
  const defs = `#define AP_PANEL vec2(${f(t.panel[0])}, ${f(t.panel[1])})\n#define AP_JUNTA ${f(t.junta)}\n#define AP_PROF ${f(t.prof)}\n` +
    `#define AP_CON_REMACHES ${t.remache[1] > 0 ? 1 : 0}\n#define AP_REMACHE_P ${f(t.remache[0] || 1)}\n#define AP_REMACHE_R ${f(t.remache[1])}\n#define AP_SUCIO ${f(t.sucio)}\n` +
    `#define AP_RUG ${f(t.rug)}\n#define AP_CHORREO ${f(t.chorreo)}\n#define AP_TINTE vec3(${t.tinte.map(f).join(', ')})\n`;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec3 apPos;\nvarying vec3 vAP;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAP = apPos;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${defs}${GLSL_COMUN}\nfloat apH; float apRugD;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    {
      vec3 nAP = normalize(cross(dFdx(vAP), dFdy(vAP)));
      vec3 w = pow(abs(nAP), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
      float px = max(length(fwidth(vAP)), 1e-5);
      vec2 a = apPlano(vAP.yz, px), b = apPlano(vAP.xz, px), c = apPlano(vAP.yx, px);
      vec2 jr = a * w.x + b * w.y + c * w.z;
      float sucio = apFbm(vAP * 1.7) * 0.65 + apFbm(vAP * 9.0) * 0.35;
      float chor = smoothstep(0.55, 0.85, apFbm(vec3(vAP.x * 6.0, vAP.y * 6.0, vAP.z * 0.45))) * (1.0 - w.z);
      apH = -jr.x * AP_PROF + jr.y * AP_REMACHE_R * 0.8;
      diffuseColor.rgb *= 1.0 - AP_SUCIO * (sucio - 0.45) * 1.6;
      diffuseColor.rgb = mix(diffuseColor.rgb, AP_TINTE * (0.6 + 0.8 * dot(diffuseColor.rgb, vec3(0.33))), chor * AP_CHORREO);
      diffuseColor.rgb *= 1.0 - 0.38 * jr.x;
      diffuseColor.rgb *= 1.0 + 0.1 * jr.y;
      apRugD = AP_RUG * (sucio - 0.45) * 1.4 + 0.18 * jr.x + 0.12 * chor * AP_CHORREO - 0.06 * jr.y;
    }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + apRugD, 0.04, 1.0);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    {
      float k = length(dFdx(vViewPosition)) / max(length(dFdx(vAP)), 1e-6);
      normal = apPerturbar(-vViewPosition, normal, apH, k);
    }`);
};

// El gancho va en el prototipo: así sobrevive a material.clone() (las piezas se clonan por instancia) y a la fusión de
// mallas de src/optimizar3d.ts (el userData se copia y el atributo apPos viaja con la geometría).
let instalado = false;
const instalar = () => {
  if (instalado) return;
  instalado = true;
  const proto = THREE.MeshStandardMaterial.prototype as THREE.Material;
  const antes = proto.onBeforeCompile;
  const clave = proto.customProgramCacheKey;
  proto.onBeforeCompile = function (this: THREE.Material, s, r) {
    const tipo = this.userData?.acabadoPBR as string | undefined;
    if (tipo) inyectar(s, tipo);
    else antes.call(this, s, r);
  };
  proto.customProgramCacheKey = function (this: THREE.Material) {
    const tipo = this.userData?.acabadoPBR as string | undefined;
    return tipo ? `acabadoPBR:${tipo}` : clave.call(this);
  };
};

/** ¿Este material admite el acabado? Estándar u físico, opaco, sin texturas propias, sin gancho propio y que no sea luz. */
const admite = (m: THREE.Material) => {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.transparent || s.map || s.normalMap || s.bumpMap || s.roughnessMap) return false;
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return false;
  if ((m as THREE.MeshPhysicalMaterial).transmission > 0) return false;
  if (s.emissive && s.emissive.getHex() && s.emissiveIntensity > 0.2) return false;
  if (s.userData.luzDia !== undefined) return false;
  return true;
};

const LUZ = new Map<string, THREE.MeshStandardMaterial>();
/** Luz de posición: emisiva, más fuerte de noche (las capas de día/noche leen luzDia/luzNoche como en kit-vehiculos). */
const luzNav = (color: string) => {
  let m = LUZ.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity: 1.2, roughness: 0.3});
    m.userData.luzDia = 1.2;
    m.userData.luzNoche = 4;
    LUZ.set(color, m);
  }
  return m;
};
const ESFERA = new THREE.SphereGeometry(1, 10, 8);

/**
 * Aplica el acabado a una pieza recién construida (antes de clonarla/optimizarla). `metros` = medidas de su ficha
 * (largo, ancho, alto) para saber cuántos metros mide una unidad de la pieza. Devuelve la pieza.
 */
export const aplicarAcabadoPBR = <T extends THREE.Object3D>(g: T, p: {tipo: string; metros?: [number, number, number]}) => {
  if (!activo || !TIPOS[p.tipo] || g.userData.acabadoPBR) return g;
  instalar();
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const caja = new THREE.Box3();
  const mallas: THREE.Mesh[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    m.geometry.computeBoundingBox();
    caja.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
    mallas.push(m);
  });
  if (caja.isEmpty()) return g;
  const t = caja.getSize(new THREE.Vector3());
  const mayor = Math.max(t.x, t.y, t.z);
  const metros = p.metros ? Math.max(...p.metros) : mayor;
  const esc = metros / mayor; // metros por unidad de la pieza
  const local = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (const m of mallas) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some(admite)) continue;
    // Material propio por pieza (los de cada módulo son compartidos por memo) marcado con el tipo.
    m.material = Array.isArray(m.material)
      ? m.material.map((x) => (admite(x) ? marcar(x, p.tipo) : x))
      : marcar(m.material, p.tipo);
    const geo = m.geometry.clone();
    const pos = geo.attributes.position;
    const ap = new Float32Array(pos.count * 3);
    local.multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(local).multiplyScalar(esc);
      ap[i * 3] = v.x; ap[i * 3 + 1] = v.y; ap[i * 3 + 2] = v.z;
    }
    geo.setAttribute('apPos', new THREE.BufferAttribute(ap, 3));
    m.geometry = geo;
  }
  ponerLuces(g, p.tipo, mallas, inv, esc);
  g.userData.acabadoPBR = p.tipo;
  return g;
};

/** Interruptor (láminas antes/después y pruebas): `?acabado=0` en la URL o fijarAcabadoPBR(false). */
let activo = typeof location === 'undefined' || new URLSearchParams(location.search).get('acabado') !== '0';
export const fijarAcabadoPBR = (si: boolean) => { activo = si; };

const marcados = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
const marcar = (m: THREE.Material, tipo: string) => {
  let porTipo = marcados.get(m);
  if (!porTipo) marcados.set(m, porTipo = new Map());
  let c = porTipo.get(tipo);
  if (!c) {
    c = m.clone();
    c.userData.acabadoPBR = tipo;
    porTipo.set(tipo, c);
  }
  return c;
};

/** Luces de navegación en los extremos reales de la pieza (no la agrandan: van hacia dentro de la punta). */
const ponerLuces = (g: THREE.Object3D, tipo: string, mallas: THREE.Mesh[], inv: THREE.Matrix4, esc: number) => {
  const vuela = tipo === 'avion' || tipo === 'helicoptero' || tipo === 'dron';
  if (!vuela && tipo !== 'buque') return;
  let ya = false;
  g.traverse((o) => { if (o.userData.luzNav) ya = true; });
  if (ya) return;
  // Extremos: punta izquierda (x mín), derecha (x máx), cola (y mín) y lo más alto (z máx), en el marco de la pieza.
  const ext = {izq: new THREE.Vector3(Infinity), der: new THREE.Vector3(-Infinity), cola: new THREE.Vector3(0, Infinity), alto: new THREE.Vector3(0, 0, -Infinity)};
  const local = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (const m of mallas) {
    const mt = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
    if (mt.transparent || m.userData.rotor || m.parent?.userData.rotor) continue;
    let rot = false;
    for (let o: THREE.Object3D | null = m; o; o = o.parent) if (o.userData.rotor) rot = true;
    if (rot) continue;
    local.multiplyMatrices(inv, m.matrixWorld);
    const pos = m.geometry.attributes.position;
    const paso = Math.max(1, Math.floor(pos.count / 3000));
    for (let i = 0; i < pos.count; i += paso) {
      v.fromBufferAttribute(pos, i).applyMatrix4(local);
      if (v.x < ext.izq.x) ext.izq.copy(v);
      if (v.x > ext.der.x) ext.der.copy(v);
      if (v.y < ext.cola.y) ext.cola.copy(v);
      if (v.z > ext.alto.z) ext.alto.copy(v);
    }
  }
  if (!Number.isFinite(ext.izq.x)) return;
  const r = (vuela ? 0.09 : 0.25) / esc; // radio de la luz (m → unidades)
  const luz = (en: THREE.Vector3, color: string, hacia: THREE.Vector3) => {
    const o = new THREE.Mesh(ESFERA, luzNav(color));
    o.position.copy(en).addScaledVector(hacia, r * 1.05);
    o.scale.setScalar(r);
    o.userData.luzNav = true;
    o.castShadow = false;
    g.add(o);
  };
  if (vuela) {
    luz(ext.izq, '#FF2A1C', new THREE.Vector3(1, 0, 0));
    luz(ext.der, '#1CFF5A', new THREE.Vector3(-1, 0, 0));
    luz(ext.cola, '#FFFFFF', new THREE.Vector3(0, 1, 0));
  } else {
    luz(ext.alto, '#FFFFFF', new THREE.Vector3(0, 0, -1));
  }
};
