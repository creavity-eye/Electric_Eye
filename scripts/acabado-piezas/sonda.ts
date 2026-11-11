// Sonda de «planitud» de las piezas 3D (scripts/prueba-acabado-piezas.mjs): se importa dentro del editor y mide, por
// pieza y en proporción de superficie opaca (m² de triángulos en el marco de la pieza), cuánto es PBR (Standard/Physical),
// cuánto lleva textura o acabado de superficie (map, normal, rugosidad, relieve o el acabado procedimental de
// src/acabado-pbr.ts), cuánto proyecta sombra, cuántos colores distintos tiene y cuántos triángulos. Una pieza «plana» es
// la que tiene poca superficie con acabado, pocos colores o poca geometría: se ve como un juguete de plástico.
import * as THREE from 'three';
import {catalogo3d, piezaPorClave} from '../../src/catalogo3d';
import {fijarAcabadoPBR} from '../../src/acabado-pbr';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const areaMalla = (m: THREE.Mesh) => {
  const geo = m.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position;
  if (!pos) return 0;
  const idx = geo.index;
  const n = idx ? idx.count : pos.count;
  let s = 0;
  const paso = Math.max(3, Math.floor(n / 3 / 400) * 3); // muestreo: hasta ~400 triángulos por malla
  for (let i = 0; i + 2 < n; i += paso) {
    const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
    a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
    b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
    c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
    s += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return s * (paso / 3);
};

export type Planitud = {clave: string; tipo: string; tri: number; pbr: number; acabado: number; sombra: number; colores: number;
  emisivo: number; nota: number};

export const medirPlanitud = (clave: string, conAcabado = true): Planitud => {
  const p = piezaPorClave(clave)!;
  fijarAcabadoPBR(conAcabado);
  const g = p.crear(p.origen ?? p.paises[0], '#C74227');
  fijarAcabadoPBR(true);
  g.updateMatrixWorld(true);
  let total = 0, pbr = 0, acab = 0, sombra = 0, emis = 0, tri = 0;
  const colores = new Set<string>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !o.visible) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
    const mt = mats[0];
    if (mt.transparent && mt.opacity < 0.95) return;
    if (mt.blending === THREE.AdditiveBlending) return;
    const geo = m.geometry as THREE.BufferGeometry;
    tri += (geo.index ? geo.index.count : geo.attributes.position?.count ?? 0) / 3;
    const ar = areaMalla(m);
    total += ar;
    if ((mt as unknown as {isMeshStandardMaterial?: boolean}).isMeshStandardMaterial) pbr += ar;
    if (mt.map || mt.normalMap || mt.roughnessMap || mt.bumpMap || mt.userData?.acabadoPBR) acab += ar;
    if (m.castShadow) sombra += ar;
    if (mt.emissive && mt.emissive.getHex() && (mt.emissiveIntensity ?? 0) > 0) emis += ar;
    for (const x of mats) if (x.color) colores.add(x.color.getHexString().slice(0, 4));
  });
  const t = Math.max(total, 1e-9);
  const r = {pbr: pbr / t, acabado: acab / t, sombra: sombra / t, emisivo: emis / t};
  // Nota 0–100: acabado de superficie (40), sombras (20), PBR (15), riqueza de color (15) y de geometría (10).
  const nota = 40 * r.acabado + 20 * r.sombra + 15 * r.pbr + 15 * Math.min(1, colores.size / 6) + 10 * Math.min(1, Math.log10(Math.max(tri, 1)) / 4);
  return {clave, tipo: p.tipo, tri: Math.round(tri), ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(3)])) as typeof r,
    colores: colores.size, nota: Math.round(nota)};
};

const w = window as unknown as Record<string, unknown>;
w.apClaves = (tipos: string[]) => catalogo3d().filter((p) => p.familia === 'militar' && !p.epoca && (!tipos.length || tipos.includes(p.tipo))).map((p) => p.clave);
w.apMedir = medirPlanitud;
w.apListo = true;

// ── Foto de estudio a la luz del sol (láminas antes/después y comprobación de que el sombreador compila) ──────────
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
let rnd: THREE.WebGLRenderer | null = null;
let errorShader = '';
export const foto = (clave: string, con: boolean, ancho = 640, alto = 400, cerca = 1): {url: string; error: string} => {
  const p = piezaPorClave(clave)!;
  if (!rnd) {
    rnd = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
    rnd.shadowMap.enabled = true;
    rnd.shadowMap.type = THREE.PCFSoftShadowMap;
    rnd.toneMapping = THREE.ACESFilmicToneMapping;
    rnd.toneMappingExposure = 1.0;
    rnd.debug.onShaderError = (gl, prog, vs, fs) => { errorShader = `${gl.getShaderInfoLog(vs) ?? ''}${gl.getShaderInfoLog(fs) ?? ''}`.slice(0, 600) || 'error'; };
  }
  errorShader = '';
  rnd.setSize(ancho, alto);
  const esc = new THREE.Scene();
  esc.background = new THREE.Color('#9FB3C4');
  esc.environment = new THREE.PMREMGenerator(rnd).fromScene(new RoomEnvironment(), 0.04).texture;
  esc.environmentIntensity = 0.35;
  fijarAcabadoPBR(con);
  const g = p.crear(p.origen ?? p.paises[0], '#C74227');
  fijarAcabadoPBR(true);
  // Marco de la pieza: z arriba → la escena usa y arriba.
  const raiz = new THREE.Group();
  raiz.rotation.x = -Math.PI / 2;
  raiz.add(g);
  esc.add(raiz);
  raiz.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(raiz);
  const t = caja.getSize(new THREE.Vector3());
  const c = caja.getCenter(new THREE.Vector3());
  const L = Math.max(t.x, t.z, t.y);
  const vuela = ['avion', 'helicoptero', 'dron', 'misil'].includes(p.tipo);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(L * 8, L * 8), new THREE.MeshStandardMaterial({color: p.naval ? '#3E5A66' : '#8E8670', roughness: 0.95}));
  suelo.rotation.x = -Math.PI / 2;
  suelo.position.y = caja.min.y - (vuela ? L * 0.12 : 0.001);
  suelo.receiveShadow = true;
  esc.add(suelo);
  // Sol de media tarde (≈ 35° de altura) cálido y cielo frío de relleno: dos temperaturas (directives/estilo-cine-realista.md).
  const sol = new THREE.DirectionalLight('#FFE2B8', 3.2);
  sol.position.set(c.x - L * 1.2, c.y + L * 1.1, c.z + L * 0.9);
  sol.target.position.copy(c);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  const s = sol.shadow.camera as THREE.OrthographicCamera;
  s.left = s.bottom = -L; s.right = s.top = L; s.near = 0.01; s.far = L * 5;
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = L * 0.002;
  esc.add(sol, sol.target, new THREE.HemisphereLight('#BFD6FF', '#5A5040', 0.6));
  const cam = new THREE.PerspectiveCamera(30, ancho / alto, L * 0.01, L * 20);
  const d = L * 1.55 / cerca;
  cam.position.set(c.x + d * 0.62, c.y + d * 0.36, c.z + d * 0.7);
  cam.lookAt(c.x, c.y - t.y * 0.05, c.z);
  rnd.render(esc, cam);
  const url = rnd.domElement.toDataURL('image/png');
  esc.environment?.dispose();
  return {url, error: errorShader};
};
w.apFoto = foto;
