// La plataforma de lanzamiento asentada en el terreno (hallazgo del auditor 13-11, «Necoclí → ISS»: losa gris pegada sobre
// las copas, sin desbroce ni sombras). Para CUALQUIER plataforma en cualquier sitio del mundo (src/mision-starship.ts):
//  · claro desbrozado con borde irregular, franja de hierba, camino perimetral y grava (src/claro-plataforma.ts), pintado
//    como suelo de foto: sin luz propia y con la película del mapa, como la foto de satélite que lo rodea;
//  · sombras de la torre, la mesa y los tanques con el SOL REAL del lugar (hora y fecha del proyecto, src/sol-mapa.ts),
//    proyectadas desde la geometría de la propia pieza (envolvente convexa por cuerpo, cobertura real de la celosía y
//    penumbra por altura), y la sombra del bosque del borde dentro del claro;
//  · sombra del cohete (pila en la mesa, propulsor al volver), que se mueve con él;
//  · los árboles 3D se apartan del recinto (src/zonas-despejadas.ts).
import * as THREE from 'three';
import {rejilla} from './kit-vehiculos';
import {CLARO, dirSol, fbmSuelo, LADO_SOMBRA, type Proyectante, pintarClaroPlataforma, rasterizarSombras} from './claro-plataforma';

/** Cuerpos que hacen sombra en una pieza (marco de `raiz`), ANTES de fusionar sus mallas (src/optimizar3d.ts). */
export const proyectantesDe = (raiz: THREE.Object3D): Proyectante[] => {
  raiz.updateMatrixWorld(true);
  const inv = raiz.matrixWorld.clone().invert();
  const out: Proyectante[] = [];
  const M = new THREE.Matrix4(), Mi = new THREE.Matrix4();
  const v = new THREE.Vector3();
  // Rejilla de pasarela (tramex): deja pasar ~la mitad de la luz.
  const matRejilla = rejilla();
  let peso = 1;
  const esquinas = (b: THREE.Box3, m: THREE.Matrix4) => {
    // Cuerpos altos (columnas de la torre) en tramos de ≤ 15 m a lo largo del eje que más sube: así la sombra de la base
    // sale nítida y la de la corona con su penumbra (rasterizarSombras agrupa por altura).
    const t = b.getSize(new THREE.Vector3());
    const m3 = new THREE.Matrix3().setFromMatrix4(m);
    const dz = [t.x, t.y, t.z].map((L, k) => Math.abs(new THREE.Vector3(k === 0 ? L : 0, k === 1 ? L : 0, k === 2 ? L : 0).applyMatrix3(m3).z));
    const k = dz.indexOf(Math.max(...dz));
    const tramos = Math.max(1, Math.min(12, Math.ceil(dz[k] / 15)));
    for (let s = 0; s < tramos; s++) {
      const pts: number[] = [];
      const lo = b.min.getComponent(k) + ((b.max.getComponent(k) - b.min.getComponent(k)) * s) / tramos;
      const hi = b.min.getComponent(k) + ((b.max.getComponent(k) - b.min.getComponent(k)) * (s + 1)) / tramos;
      for (let q = 0; q < 8; q++) {
        v.set(q & 1 ? b.max.x : b.min.x, q & 2 ? b.max.y : b.min.y, q & 4 ? b.max.z : b.min.z);
        v.setComponent(k, (q >> k) & 1 ? hi : lo);
        v.applyMatrix4(m);
        pts.push(v.x, v.y, v.z);
      }
      out.push({pts, peso});
    }
  };
  raiz.traverse((o) => {
    const malla = o as THREE.Mesh;
    if (!malla.isMesh || !malla.visible || o.userData.sinSombra) return;
    const mat = (Array.isArray(malla.material) ? malla.material[0] : malla.material) as THREE.Material;
    if (!mat || mat.transparent || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) return; // luces, calcos, humo
    peso = mat === matRejilla ? 0.5 : 1;
    const geo = malla.geometry;
    const pos = geo?.attributes?.position;
    if (!pos) return;
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    M.multiplyMatrices(inv, malla.matrixWorld);
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, Mi);
        esquinas(b, Mi.premultiply(M));
      }
      return;
    }
    // Cuerpos redondos (tanques, mesa): sus vértices (hasta ~160) dan la silueta exacta; el resto, su caja.
    if (pos.count <= 600 && b.max.z - b.min.z < 40) {
      const paso = Math.max(1, Math.floor(pos.count / 160));
      const pts: number[] = [];
      for (let i = 0; i < pos.count; i += paso) {
        v.fromBufferAttribute(pos, i).applyMatrix4(M);
        pts.push(v.x, v.y, v.z);
      }
      out.push({pts, peso});
    } else esquinas(b, M);
  });
  return out;
};

/** Textura RGBA de datos con espacio de color sRGB (colores de foto). */
const texDatos = (datos: Uint8Array | Uint8ClampedArray, N: number, srgb: boolean) => {
  // Las imágenes vienen con la fila 0 al norte; en una DataTexture la fila 0 es v = 0, el SUR del plano: se invierten las
  // filas (sin esto el claro y las sombras salían reflejados norte-sur y la sombra caía hacia el sol, render 13-11).
  const inv = new Uint8Array(datos.length);
  for (let j = 0; j < N; j++) inv.set(datos.subarray((N - 1 - j) * N * 4, (N - j) * N * 4), j * N * 4);
  const t = new THREE.DataTexture(inv, N, N, THREE.RGBAFormat);
  t.flipY = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

let claroCache: THREE.DataTexture | null = null;
/** El calco del claro es el mismo en todas las plataformas (se pinta una vez, ~1 s). */
const texClaro = () => (claroCache ??= texDatos(pintarClaroPlataforma(1536), 1536, true));

/** Intensidad de la sombra en el suelo de foto: con sol alto domina la luz directa (sombra más honda). */
// Cuenta (cielo despejado): a 11° el sol directo da ~95 W/m² en horizontal y el cielo ~60 → la sombra queda al ~40 % (oscurece
// ~0,6); a 60°, ~780 frente a ~120 → al ~13 % (≈ 0,8, que la exposición de la foto suaviza).
export const fuerzaSombra = (elevacion: number) => THREE.MathUtils.clamp(0.55 + 0.27 * Math.sin((elevacion * Math.PI) / 180), 0.55, 0.8);
/** Tono de la sombra: luz del cielo (azulada), no negro. */
const TINTE_SOMBRA = [20, 27, 40];

export type TerrenoPlataforma = {
  /** Claro + sombras, hijo de la pieza (sigue su giro y su escala). */
  grupo: THREE.Group;
  /** Sol real (azimut, elevación) y giro de la pieza en el mundo (rad, eje z): rehace las sombras si cambió. */
  fijarSol: (azimut: number, elevacion: number, giro: number) => void;
  /** Vector hacia el sol en el MUNDO del grupo de la misión (x este, y norte, z arriba), o null sin sol. */
  sol: () => [number, number, number] | null;
};

/**
 * Asienta una pieza de plataforma (torre, mesa, tanques; marco de la pieza en metros, mesa en el origen) en el terreno.
 * Llamar ANTES de optimizarPieza (lee la geometría por cuerpos) y añadir `grupo` a la pieza DESPUÉS.
 */
export const terrenoPlataforma = (pieza: THREE.Object3D): TerrenoPlataforma => {
  const cuerpos = proyectantesDe(pieza);
  const grupo = new THREE.Group();
  grupo.name = 'terreno-plataforma';
  // Claro: bajo la losa (0,3 m) y el delantal (0,02 m), sobre el suelo del mapa.
  const claro = new THREE.Mesh(new THREE.PlaneGeometry(CLARO.lado, CLARO.lado),
    new THREE.MeshBasicMaterial({map: texClaro(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 2,
      polygonOffsetUnits: 4}));
  claro.position.set(CLARO.cx, CLARO.cy, 0.01);
  claro.userData.suelo = true;
  claro.renderOrder = -2;
  grupo.add(claro);
  // Sombras: sobre la losa, el hollín y el claro (0,8 m), bajo todo lo que se alza.
  const N = 1024;
  const datos = new Uint8Array(N * N * 4);
  const texS = new THREE.DataTexture(datos, N, N, THREE.RGBAFormat);
  texS.magFilter = THREE.LinearFilter;
  texS.minFilter = THREE.LinearFilter;
  texS.flipY = false;
  // El tinte es un color sRGB: sin esto se tomaba como lineal y la «sombra» salía MÁS CLARA que el dosel (79 frente a 35).
  texS.colorSpace = THREE.SRGBColorSpace;
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(LADO_SOMBRA, LADO_SOMBRA),
    // Opacidad < 0,95: la película la trata como el suelo que oscurece (src/luz-piezas3d.ts, marcarPiezas3d).
    new THREE.MeshBasicMaterial({map: texS, transparent: true, opacity: 0.94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
      polygonOffsetUnits: -6}));
  sombra.position.z = 0.8;
  sombra.renderOrder = 1;
  sombra.visible = false;
  sombra.userData.sinSombra = true;
  grupo.add(sombra);
  let previo = '';
  let solMundo: [number, number, number] | null = null;
  return {
    grupo,
    sol: () => solMundo,
    fijarSol: (azimut, elevacion, giro) => {
      const clave = `${azimut.toFixed(1)}|${elevacion.toFixed(1)}|${giro.toFixed(3)}`;
      if (clave === previo) return;
      previo = clave;
      const w = dirSol(azimut, elevacion);
      solMundo = w;
      // Al marco de la pieza: girar −giro alrededor de z.
      const c = Math.cos(-giro), s = Math.sin(-giro);
      const loc: [number, number, number] = [w[0] * c - w[1] * s, w[0] * s + w[1] * c, w[2]];
      const a = rasterizarSombras(cuerpos, loc, N, true);
      const f = fuerzaSombra(elevacion);
      for (let q = 0; q < N * N; q++) {
        // Fila 0 del ráster = norte; fila 0 de la textura = sur (v = 0): se invierte.
        const i = q % N, j = (q / N) | 0, d = ((N - 1 - j) * N + i) * 4;
        datos[d] = TINTE_SOMBRA[0]; datos[d + 1] = TINTE_SOMBRA[1]; datos[d + 2] = TINTE_SOMBRA[2];
        // Fundido en el borde del cuadrado (sombras de > 700 m con el sol muy bajo): sin corte recto.
        const borde = Math.min(i, j, N - 1 - i, N - 1 - j) / (N * 0.06);
        datos[d + 3] = Math.round(255 * Math.min(1, a[q] * f / 0.94) * Math.min(1, borde));
      }
      texS.needsUpdate = true;
      sombra.visible = true;
    },
  };
};

// ── Sombra de un cuerpo cilíndrico que se mueve (pila, propulsor) ───────────────────────────────────────────────────
let texCil: THREE.DataTexture | null = null;
/** Banda de sombra con bordes suaves (penumbra) y punta redondeada. */
const texSombraCilindro = () => {
  if (texCil) return texCil;
  const W = 64, H = 256;
  const d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W * 2 - 1, v = (j + 0.5) / H;
    const ancho = 1 - THREE.MathUtils.smoothstep(Math.abs(u), 0.72, 1);
    const punta = 1 - THREE.MathUtils.smoothstep(v, 0.93, 1);
    const k = (j * W + i) * 4;
    d[k] = TINTE_SOMBRA[0]; d[k + 1] = TINTE_SOMBRA[1]; d[k + 2] = TINTE_SOMBRA[2];
    d[k + 3] = Math.round(255 * ancho * punta);
  }
  texCil = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  texCil.magFilter = texCil.minFilter = THREE.LinearFilter;
  texCil.colorSpace = THREE.SRGBColorSpace;
  texCil.needsUpdate = true;
  return texCil;
};

/** Sombra en el suelo (z = 0 del grupo) de un cilindro de la base `a` a la cima `b`, de diámetro `diam`. */
export const sombraCilindro = () => {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const malla = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({map: texSombraCilindro(), transparent: true, opacity: 0.6, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6}));
  malla.renderOrder = 1;
  malla.visible = false;
  malla.userData.sinSombra = true;
  const pa = new THREE.Vector3(), pb = new THREE.Vector3();
  return {
    malla,
    /** `sol` hacia el sol (mundo del grupo); `fuerza` 0–1 (ya con la elevación); `z` altura del suelo donde cae. */
    poner: (a: THREE.Vector3, b: THREE.Vector3, diam: number, sol: [number, number, number] | null, fuerza: number, z = 0.85) => {
      if (!sol || fuerza <= 0.01) { malla.visible = false; return; }
      const kx = -sol[0] / sol[2], ky = -sol[1] / sol[2];
      pa.set(a.x + kx * a.z, a.y + ky * a.z, z);
      pb.set(b.x + kx * b.z, b.y + ky * b.z, z);
      const L = pa.distanceTo(pb);
      if (L < 0.01) { malla.visible = false; return; }
      malla.position.copy(pa);
      malla.rotation.set(0, 0, Math.atan2(pb.y - pa.y, pb.x - pa.x) - Math.PI / 2);
      malla.scale.set(diam, L, 1);
      (malla.material as THREE.MeshBasicMaterial).opacity = Math.min(0.94, fuerza);
      malla.visible = true;
    },
  };
};

// ── Carretera de acceso (src/accesos-osm.ts) ────────────────────────────────────────────────────────────────────────
/**
 * Cinta del acceso sobre el suelo (metros del grupo de la misión, z = 0): calzada de asfalto de 7 m con el centro gastado,
 * arcenes de grava, cuneta y franja de hierba desbrozada, y el borde del bosque irregular (alfa 0 a ~13 m del eje, con
 * ruido). Suelo de foto: sin luz propia y con la película del mapa, como el claro.
 */
export const mallaAcceso = (pts: [number, number][]) => {
  // Perfil transversal: [desplazamiento m, r, g, b, alfa]. Colores calibrados con la grava del claro (≈ 96 antes de película).
  const PERFIL: [number, number, number, number, number][] = [
    [-14, 44, 58, 36, 0], [-11, 62, 76, 44, 1], [-6.5, 70, 82, 48, 1], [-5, 92, 88, 78, 1], [-3.6, 70, 70, 68, 1], [-1.2, 78, 78, 75, 1],
    [1.2, 78, 78, 75, 1], [3.6, 70, 70, 68, 1], [5, 92, 88, 78, 1], [6.5, 70, 82, 48, 1], [11, 62, 76, 44, 1], [14, 44, 58, 36, 0]];
  const n = pts.length, k = PERFIL.length;
  const pos = new Float32Array(n * k * 3), col = new Float32Array(n * k * 4);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l, ny = tx / l;
    const [x, y] = pts[i];
    // Borde del bosque y de la hierba irregulares a lo largo (copas), y el tono que cambia por tramos.
    const borde = 2.2 * fbmSuelo(x / 23 + 5, y / 23) + 0.9 * fbmSuelo(x / 6, y / 6 - 3);
    const tono = 1 + 0.08 * fbmSuelo(x / 40 - 7, y / 40 + 2);
    for (let j = 0; j < k; j++) {
      const [o, r, g, bl, al] = PERFIL[j];
      const ext = Math.abs(o) > 6 ? Math.sign(o) * borde * (Math.abs(o) > 10 ? 1 : 0.5) : 0;
      const q = (i * k + j);
      pos[q * 3] = x + nx * (o + ext); pos[q * 3 + 1] = y + ny * (o + ext); pos[q * 3 + 2] = 0;
      // Colores en lineal (la malla usa sRGB de salida): sRGB → lineal aproximado.
      const lin = (c: number) => Math.pow(Math.min(255, c * tono) / 255, 2.2);
      col[q * 4] = lin(r); col[q * 4 + 1] = lin(g); col[q * 4 + 2] = lin(bl);
      // El empalme con la vía real y la puerta del claro se funden (sin cortes rectos).
      const fin = Math.min(1, i / 3, (n - 1 - i) / 3);
      col[q * 4 + 3] = al * (Math.abs(o) > 6 ? Math.max(0.0, Math.min(1, fin * 1.5)) : Math.min(1, 0.4 + fin));
    }
  }
  const idx: number[] = [];
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < k; j++) {
    const a = i * k + j, b = a + 1, c = a + k, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4}));
  m.name = 'acceso-plataforma';
  m.userData.suelo = true;
  m.renderOrder = -1;
  m.position.z = 0.03;
  return m;
};
