// Detalle PBR del catálogo 3D (tanda de texturas): variación de color y rugosidad, polvo en lo bajo de la pieza y
// lavado de lluvia en la piedra, sin UV, sin texturas ni llamadas de dibujo nuevas. Va como un `define` en el material
// (Material.copy copia `defines`, así que sobrevive a los clones que tiñen por bando o por país; `onBeforeCompile`, no)
// y unos trozos de shader que solo se compilan con ese define. La escala del ruido se adapta a los píxeles de pantalla
// (1/fwidth): grano de ~9 px y manchas de ~70 px en cualquier zoom, sin parpadeo ni camuflaje en piezas pequeñas (APRENDIZAJES, tanda PBR 2).
import * as THREE from 'three';
import {bordesJuego} from './videojuego';

/** 0 metal, 1 pintura/plástico, 2 tela/madera/cuero (época), 3 piedra/fábrica (monumentos). */
export type TipoPbr = 0 | 1 | 2 | 3;

const VERT_PARS = `
#ifdef PBR_DETALLE
attribute float pbrAlt;
attribute float pbrBorde;
varying float vPbrAlt;
varying float vPbrBorde;
varying vec3 vPbrP;
varying float vPbrArriba;
#endif`;
const VERT = `
#ifdef PBR_DETALLE
  vPbrAlt = 1.0 - pbrAlt; // el atributo guarda 1 - alto: si una malla no lo tiene (0), no hay polvo
  vPbrBorde = pbrBorde;
  vPbrArriba = normalize(mat3(modelMatrix) * objectNormal).z;
  vPbrP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
#endif`;
const FRAG_PARS = `
#ifdef PBR_DETALLE
varying float vPbrAlt;
varying float vPbrBorde;
varying vec3 vPbrP;
varying float vPbrArriba;
float pbrHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pbrRuido(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pbrHash(i), pbrHash(i + vec3(1, 0, 0)), f.x), mix(pbrHash(i + vec3(0, 1, 0)), pbrHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(pbrHash(i + vec3(0, 0, 1)), pbrHash(i + vec3(1, 0, 1)), f.x), mix(pbrHash(i + vec3(0, 1, 1)), pbrHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
#endif`;
const FRAG = `
#ifdef PBR_DETALLE
  {
    // Nivel del ruido por píxeles: celda de ~14 px; dos octavas vecinas fundidas (sin saltos al hacer zoom).
    float sP = max(length(fwidth(vPbrP)), 1e-7);
    float lv = log2(sP * 9.0), l0 = floor(lv), tl = lv - l0;
    vec3 q = vPbrP;
  #if PBR_DETALLE == 3
    q.z *= 0.22; // piedra: manchas alargadas en vertical (lavado de lluvia)
  #endif
    float e0 = exp2(-l0), e1 = exp2(-l0 - 1.0);
    float n = mix(pbrRuido(q * e0) * 0.65 + pbrRuido(q * e0 * 2.03 + 7.1) * 0.35,
                  pbrRuido(q * e1 + 3.3) * 0.65 + pbrRuido(q * e1 * 2.03 + 11.7) * 0.35, tl) - 0.5;
    // Manchas grandes (8 celdas): desgaste y decoloración por zonas, lo que se lee a la distancia del mapa.
    n = n * 0.6 + (mix(pbrRuido(q * e0 * 0.125 + 5.0), pbrRuido(q * e1 * 0.125 + 9.0), tl) - 0.5) * 0.9;
    // Polvo/barro en lo bajo de la pieza (alto relativo 0..1 en la pieza, z arriba).
    float bajo = 1.0 - smoothstep(0.0, 0.28, vPbrAlt);
  #if PBR_DETALLE == 0
    diffuseColor.rgb *= 1.0 + n * 0.4;
    roughnessFactor = clamp(roughnessFactor * (1.0 + n * 0.9), 0.05, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.7, 0.6), bajo * 0.65);
  #elif PBR_DETALLE == 1
    diffuseColor.rgb *= 1.0 + n * 0.5;
    roughnessFactor = clamp(roughnessFactor * (1.0 + n * 0.7) + bajo * 0.15, 0.05, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.66, 0.54) + vec3(0.05, 0.04, 0.025), bajo * 0.65);
  #elif PBR_DETALLE == 2
    diffuseColor.rgb *= 1.0 + n * 0.6;
    roughnessFactor = clamp(roughnessFactor * (1.0 + n * 0.4), 0.05, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.64, 0.52) + vec3(0.04, 0.03, 0.02), bajo * 0.6);
  #else
    diffuseColor.rgb *= 1.0 + n * 0.55;
    roughnessFactor = clamp(roughnessFactor * (1.0 + n * 0.35), 0.05, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.77, 0.72), bajo * 0.55);
  #endif
    // Oclusión ambiental aproximada: caras que miran abajo y lo bajo de la pieza (bajos del casco, entre ruedas, pies).
    float ao = mix(1.0, 0.62, smoothstep(0.1, -0.8, vPbrArriba)) * mix(0.72, 1.0, smoothstep(0.0, 0.35, vPbrAlt));
    diffuseColor.rgb *= ao;
    // Aristas gastadas: pintura saltada en parte de las aristas (ruido), más clara y menos rugosa; biseles a la vista.
    float gas = smoothstep(0.25, 0.6, vPbrBorde * (0.55 + (n + 0.5) * 0.9));
  #if PBR_DETALLE <= 1
    diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.6 + 0.09, vec3(1.0)), gas * 0.75);
    roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.6, gas);
  #else
    diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.35 + 0.05, vec3(1.0)), gas * 0.55);
  #endif
  }
#endif`;

let instalado = false;
/** Añade los trozos al ShaderChunk de three una sola vez (sin el define no compilan nada). */
const instalar = () => {
  if (instalado) return;
  instalado = true;
  const C = THREE.ShaderChunk as Record<string, string>;
  C.uv_pars_vertex += VERT_PARS;
  C.begin_vertex += VERT;
  C.uv_pars_fragment += FRAG_PARS;
  C.roughnessmap_fragment += FRAG;
};

/** Piezas que no se tocan (las mejora otra rama: cadenas de valor). */
export const SIN_DETALLE = new Set(['fabrica-chips', 'gigafabrica', 'centro-datos', 'mina', 'refineria', 'portacontenedores', 'granelero',
  'avion-carga', 'terminal-contenedores', 'grua-portico', 'tren-mercancias', 'camion-carga']);

/** Altura relativa de cada vértice en la pieza, como atributo pbrAlt = 1 - alto (0 arriba, 1 abajo). */
const ponerAltura = (m: THREE.Mesh, inv: THREE.Matrix4, z0: number, iz: number) => {
  let g = m.geometry;
  const pos = g.attributes.position;
  if (!pos) return false;
  // Geometría compartida con otra malla (o con otra pieza): copia ligera que comparte los demás atributos.
  if (g.userData.pbrDueno && g.userData.pbrDueno !== m.uuid) {
    const c = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) if (k !== 'pbrAlt' && k !== 'pbrBorde') c.setAttribute(k, a);
    if (g.index) c.setIndex(g.index);
    for (const gr of g.groups) c.addGroup(gr.start, gr.count, gr.materialIndex);
    c.boundingBox = g.boundingBox;
    c.boundingSphere = g.boundingSphere;
    m.geometry = g = c;
  }
  g.userData.pbrDueno = m.uuid;
  const mp = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
  const a = new Float32Array(pos.count), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) a[i] = 1 - Math.min(1, Math.max(0, (v.fromBufferAttribute(pos, i).applyMatrix4(mp).z - z0) * iz));
  g.setAttribute('pbrAlt', new THREE.BufferAttribute(a, 1));
  // Aristas (0 liso, →1 arista viva): solo geometría sin índice (caras planas); con índice las normales ya son medias.
  const nor = g.attributes.normal;
  if (nor && !g.index && pos.count < 400000) {
    const P = new Float32Array(pos.count * 3), N = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i);
      N[i * 3] = nor.getX(i); N[i * 3 + 1] = nor.getY(i); N[i * 3 + 2] = nor.getZ(i);
    }
    g.setAttribute('pbrBorde', new THREE.BufferAttribute(bordesJuego(P, N, pos.count), 1));
  }
  return true;
};

/**
 * Pone el detalle PBR en los materiales estándar opacos de una pieza recién creada. Los transparentes, los propios
 * (marcas, estelas) y los de mapa con texturas de lienzo (banderas, rótulos) se quedan como están.
 */
export const detallarPieza = <T extends THREE.Object3D>(raiz: T, familia: string, epoca = false): T => {
  if ((globalThis as {__sinPbr?: boolean}).__sinPbr) return raiz; // hojas de antes/después
  instalar();
  raiz.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
  const caja = new THREE.Box3(), mallas: THREE.Mesh[] = [];
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry?.attributes.position || (m as THREE.InstancedMesh).isInstancedMesh) return;
    mallas.push(m);
    m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
    caja.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
  });
  if (caja.isEmpty()) return raiz;
  const z0 = caja.min.z, iz = 1 / Math.max(caja.max.z - caja.min.z, 1e-6);
  for (const m of mallas) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const aptos = mats.filter((x) => (x as THREE.MeshStandardMaterial).isMeshStandardMaterial && !x.transparent && !x.userData.propio
      && !(x as THREE.MeshStandardMaterial).map);
    if (!aptos.length || !ponerAltura(m, inv, z0, iz)) continue;
    for (const x of aptos as THREE.MeshStandardMaterial[]) {
      const tipo: TipoPbr = x.metalness >= 0.45 ? 0 : familia === 'monumento' ? 3 : epoca ? 2 : 1;
      if (x.defines?.PBR_DETALLE === tipo) continue;
      x.defines = {...(x.defines ?? {}), PBR_DETALLE: tipo};
      x.needsUpdate = true;
    }
  }
  return raiz;
};
