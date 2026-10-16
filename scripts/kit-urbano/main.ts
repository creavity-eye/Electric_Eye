// Banco de pruebas del kit urbano (src/kit-urbano.ts): cada categoría en rejilla sobre suelo claro en vista 3/4, con
// sol cálido, relleno frío y entorno PMREM; una escena de calle a escala real y la casa en corte de cerca.
// Vistas: ?vista=<categoría> | escena-calle | casa-corte | pieza:<clave>[:<variante>] (añadir &noche=1 para la noche).
// La captura la hace capturar.mjs.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {CATEGORIAS_URBANO, KIT_URBANO, nocheUrbano, triangulosUrbano, type CategoriaUrbana} from '../../src/kit-urbano';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') ?? 'viviendas';
const noche = params.get('noche') === '1' || vista === 'escena-noche';
const W = Number(params.get('w') ?? 1920);
const H = Number(params.get('h') ?? 1080);

const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = noche ? 0.9 : 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const contenedor = document.getElementById('lienzo')!;
contenedor.appendChild(renderer.domElement);
if (noche) document.body.classList.add('noche');

const escena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
escena.environmentIntensity = noche ? 0.08 : 0.5;
escena.background = new THREE.Color(noche ? '#0E1520' : '#D8D2C6');

const suelo = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({color: noche ? '#22262B' : '#D6CFC1', roughness: 0.95}));
suelo.position.z = -0.01;
suelo.receiveShadow = true;
escena.add(suelo);

const sol = new THREE.DirectionalLight(noche ? '#9DB3D9' : '#FFE0B8', noche ? 0.3 : 3.4);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
sol.shadow.radius = 3;
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.01;
escena.add(sol, sol.target);
const relleno = new THREE.DirectionalLight(noche ? '#3A5A8A' : '#BFD6FF', noche ? 0.25 : 0.45);
escena.add(relleno);
const contraluz = new THREE.DirectionalLight(noche ? '#6F8FC0' : '#CFE0FF', noche ? 0.35 : 1.4);
escena.add(contraluz);
escena.add(new THREE.HemisphereLight(noche ? '#2A3B5A' : '#EAF2FF', noche ? '#0A0A0A' : '#8C7E66', noche ? 0.25 : 0.3));
/** Coloca las luces para una escena de radio `r` centrada en `c`. */
const luces = (c: THREE.Vector3, r: number) => {
  sol.position.set(c.x - r * 0.9, c.y - r * 0.75, c.z + r * 1.1);
  sol.target.position.copy(c);
  const cam = sol.shadow.camera as THREE.OrthographicCamera;
  cam.left = cam.bottom = -r * 1.3;
  cam.right = cam.top = r * 1.3;
  cam.near = 0.1;
  cam.far = r * 6;
  cam.updateProjectionMatrix();
  relleno.position.set(c.x + r, c.y + r * 0.8, c.z + r * 0.6);
  contraluz.position.set(c.x + r * 0.3, c.y + r * 1.5, c.z + r * 0.4);
};

const camara = new THREE.PerspectiveCamera(30, W / H, 0.1, 4000);
camara.up.set(0, 0, 1);

const informe: Record<string, unknown> = {};
const titulo = (t: string, sub: string) => {
  const d = document.createElement('div');
  d.id = 'titulo';
  d.innerHTML = `${t}<span>${sub}</span>`;
  contenedor.appendChild(d);
};
const crear = (clave: string, v?: string) => {
  const f = KIT_URBANO[clave];
  const p = f.crear(v);
  p.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.sinSombra) o.castShadow = o.receiveShadow = true;
  });
  nocheUrbano(p, noche);
  informe[v ? `${clave}:${v}` : clave] = {metros: p.userData.metros, ficha: f.metros, triangulos: triangulosUrbano(p), bajoSuelo: p.userData.bajoSuelo};
  return p;
};
/** Pieza a escala real (metros). */
const aEscala = (p: THREE.Object3D) => {
  const [x, y, z] = p.userData.metros as number[];
  p.scale.setScalar(Math.max(x, y, z));
  return p;
};

/** Qué sale en cada categoría: [clave, variante?, giro?]. */
const LISTAS: Partial<Record<string, [string, string?, number?][]>> = {
  mobiliario: [['farola'], ['farola', 'clasica'], ['farola', 'doble'], ['semaforo'], ['semaforo', 'columna'], ['senal', 'stop'], ['senal', 'ceda'],
    ['senal', 'peatones'], ['senal', 'velocidad'], ['parada-autobus'], ['banco'], ['arbol', 'platano'], ['arbol', 'palmera'], ['arbol', 'pino'],
    ['arbol', 'cerezo'], ['arbol', 'cipres'], ['boca-metro'], ['quiosco'], ['buzon', 'eeuu'], ['buzon', 'reino-unido'], ['buzon', 'europa'],
    ['hidrante', 'eeuu'], ['hidrante', 'europa']],
  interiores: [['casa-corte', undefined, 0], ['puerta-detalle', 'clasica', 0.3], ['puerta-detalle', 'vidriera', 0.3], ['puerta-detalle', 'arco', 0.3],
    ['puerta-detalle', 'garaje', 0.3], ['puerta-detalle', 'tienda', 0.3], ['ventana-detalle', 'contraventanas', 0.3], ['ventana-detalle', 'enrollable', 0.3],
    ['ventana-detalle', 'forja', 0.3], ['ventana-detalle', 'guillotina', 0.3]],
  agua: [['rio-malecon', undefined, 0.35], ['puente-viga', undefined, 1.15], ['puente-arco', undefined, 1.15], ['puente-colgante', undefined, 1.2],
    ['puente-basculante', undefined, 1.0], ['boca-tunel', undefined, 0.35], ['esclusa', undefined, 1.3], ['muelle-fluvial', undefined, Math.PI + 0.35]],
  trafico: [['coche', 'berlina', 2.6], ['coche', 'compacto', 2.6], ['coche', 'suv', 2.6], ['coche', 'policia', 2.6],
    ['taxi-nueva-york', undefined, 2.6], ['taxi-londres', undefined, 2.6], ['autobus-urbano', 'urbano', -1.8], ['autobus-urbano', 'dos-pisos', -1.8], ['tranvia', undefined, -0.5], ['metro-elevado', undefined, -0.4],
    ['bicicleta', undefined, -0.6], ['bicicleta', 'ciclista', -0.6], ['peatones']],
};

/**
 * Hoja de piezas: cada una en su casilla, a escala real y encuadrada por separado (viewport y tijera propios), con su
 * rótulo debajo. Así ninguna tapa a otra y una farola se ve tan bien como un puente de 500 m.
 */
let hoja: (() => void) | null = null;
/** Puntos de la silueta real de una pieza (vértices en mundo, submuestreados; instancias por su caja). */
const puntosDe = (p: THREE.Object3D) => {
  const out: THREE.Vector3[] = [];
  const m = new THREE.Matrix4();
  p.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !o.visible) return;
    const geo = mesh.geometry;
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const b = geo.boundingBox!;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m);
        m.premultiply(o.matrixWorld);
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z).applyMatrix4(m));
      }
      return;
    }
    const pos = geo.getAttribute('position');
    const paso = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += paso) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
  return out;
};
/** Dirección de cámara propia para las piezas que lo piden (la casa en corte se mira de frente y algo baja). */
const DIRECCION: Record<string, THREE.Vector3> = {'casa-corte': new THREE.Vector3(-0.42, -1.0, 0.5)};
const rejilla = (items: [string, string?, number?][], cab: string, sub: string, cols0 = 0) => {
  const lista = items.filter(([k]) => KIT_URBANO[k]);
  const n = lista.length;
  const arriba = 92;
  const cols = cols0 || Math.max(1, Math.round(Math.sqrt((n * W) / (H - arriba))));
  const filas = Math.ceil(n / cols);
  const cw = W / cols;
  const ch = (H - arriba) / filas;
  titulo(cab, sub);
  // En la hoja el suelo solo recoge sombras: el fondo es uniforme y cada pieza se asienta con su sombra.
  suelo.material = new THREE.ShadowMaterial({opacity: noche ? 0.4 : 0.2});
  hoja = () => {
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, W, H);
    renderer.setViewport(0, 0, W, H);
    renderer.setClearColor(escena.background as THREE.Color);
    renderer.clear();
    lista.forEach(([clave, v, giro], i) => {
      const fila = Math.floor(i / cols);
      const enFila = Math.min(cols, n - fila * cols);
      const col = (i % cols) + (cols - enFila) / 2;
      const p = aEscala(crear(clave, v));
      p.rotation.z = giro ?? 0.35;
      p.position.z = (p.userData.bajoSuelo as number) ?? 0;
      escena.add(p);
      p.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(p);
      const c = bb.getCenter(new THREE.Vector3());
      const r = bb.getSize(new THREE.Vector3()).length() / 2;
      const muestras = puntosDe(p);
      // Encuadre: se acerca o aleja hasta que las esquinas de la caja llenan ~86 % de la casilla (dejando el rótulo).
      const cam = new THREE.PerspectiveCamera(24, cw / (ch - 34), 0.05, 20000);
      cam.up.set(0, 0, 1);
      const dir = (DIRECCION[clave] ?? new THREE.Vector3(0.62, -1.0, 0.78)).clone().normalize();
      let d = r * 3;
      for (let k = 0; k < 5; k++) {
        cam.position.copy(c).addScaledVector(dir, d);
        cam.lookAt(c);
        cam.near = Math.max(0.05, d - r * 2);
        cam.far = d + r * 4;
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld(true);
        let mx = 0;
        let my = 0;
        let cx = 0;
        let cy = 0;
        const pts = muestras.map((q) => q.clone().project(cam));
        const x0 = Math.min(...pts.map((q) => q.x));
        const x1 = Math.max(...pts.map((q) => q.x));
        const y0 = Math.min(...pts.map((q) => q.y));
        const y1 = Math.max(...pts.map((q) => q.y));
        mx = (x1 - x0) / 2;
        my = (y1 - y0) / 2;
        cx = (x0 + x1) / 2;
        cy = (y0 + y1) / 2;
        d *= Math.max(mx, my) / 0.84;
        // Recentra: desplaza el punto de mira por el descentrado proyectado.
        if (k === 4) break;
        const derecha = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
        const subir = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
        const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d;
        c.addScaledVector(derecha, cx * t * cam.aspect).addScaledVector(subir, cy * t);
      }
      cam.position.copy(c).addScaledVector(dir, d);
      cam.lookAt(c);
      cam.updateProjectionMatrix();
      luces(c, r);
      const vx = col * cw;
      const vy = (filas - 1 - fila) * ch + 34;
      renderer.setViewport(vx, vy, cw, ch - 34);
      renderer.setScissor(vx, vy - 34, cw, ch);
      renderer.render(escena, cam);
      escena.remove(p);
      const div = document.createElement('div');
      div.className = 'rotulo';
      div.innerHTML = `${KIT_URBANO[clave].nombre}${v ? `<small>${v}</small>` : ''}`;
      div.style.left = `${vx + cw / 2}px`;
      div.style.top = `${arriba + (fila + 1) * ch - 40}px`;
      contenedor.appendChild(div);
    });
    renderer.setScissorTest(false);
  };
};

/** Giro de las piezas que se leen mejor de lado o de frente (vehículos, puentes, muelle). */
const GIRO_RESUMEN: Record<string, number> = {'taxi-nueva-york': 2.6, 'taxi-londres': 2.6, 'autobus-urbano': -1.8, tranvia: -0.5, 'metro-elevado': -0.4,
  bicicleta: -0.6, 'puente-viga': 1.15, 'puente-arco': 1.15, 'puente-colgante': 1.2, 'puente-basculante': 1.0, esclusa: 1.3,
  'muelle-fluvial': Math.PI + 0.35};

/** Hoja resumen: una casilla por pieza del kit (variante por defecto y algunas variantes que la identifican). */
const RESUMEN: [string, string?, number?][] = [
  ...Object.keys(KIT_URBANO).filter((k) => !['puerta-detalle', 'ventana-detalle', 'senal', 'arbol', 'coche', 'farola', 'semaforo'].includes(k))
    .map((k) => [k, undefined, GIRO_RESUMEN[k]] as [string, string?, number?]),
  ['puerta-detalle', 'clasica', 0.3], ['ventana-detalle', 'contraventanas', 0.3], ['farola', 'clasica'], ['semaforo'], ['senal', 'stop'],
  ['arbol', 'platano'], ['arbol', 'palmera'], ['coche', 'berlina', 2.6],
];

const escenaCalle = () => {
  // Calle residencial a escala real con un cruce semaforizado, aceras, mobiliario, viviendas y tráfico ligero.
  const poner = (clave: string, v: string | undefined, x: number, y: number, giro = 0, z = 0) => {
    if (!KIT_URBANO[clave]) return null;
    const p = aEscala(crear(clave, v));
    p.position.set(x, y, z);
    p.rotation.z = giro;
    escena.add(p);
    return p;
  };
  poner('cruce', undefined, 0, 0);
  poner('calle', undefined, 0, -37);
  poner('calle', undefined, 0, 37);
  poner('calle', undefined, 37, 0, Math.PI / 2);
  poner('calle', undefined, -37, 0, Math.PI / 2);
  poner('brownstone-nueva-york', undefined, -22, 34, Math.PI / 2);
  poner('edificio-haussmann', undefined, 26, 32, -Math.PI / 2);
  poner('casa-adosada-europea', undefined, 30, -30, -Math.PI / 2);
  poner('casa-suburbana-eeuu', undefined, -32, -32, Math.PI / 2);
  poner('taxi-nueva-york', undefined, 1.7, -14, 0);
  poner('coche', 'berlina', -1.7, 16, Math.PI);
  poner('coche', 'suv', 1.7, -24, 0);
  poner('taxi-londres', undefined, -14, -1.7, -Math.PI / 2);
  poner('coche', 'compacto', 22, 1.7, Math.PI / 2);
  poner('bicicleta', 'ciclista', 4.4, -30, 0);
  poner('autobus-urbano', 'urbano', 1.8, -40, 0);
  poner('peatones', undefined, 11, -9, 0.3);
  poner('peatones', undefined, -11, 10, 2.2);
  poner('parada-autobus', undefined, 9.5, -30, Math.PI / 2);
  poner('quiosco', undefined, -10.5, -12.5, Math.PI / 2);
  poner('boca-metro', undefined, 12, 18, 0);
  camara.fov = 34;
  camara.position.set(-38, -62, 42);
  camara.lookAt(2, -2, 0);
  luces(new THREE.Vector3(0, 0, 0), 60);
  titulo('Kit urbano · escena de calle', 'Piezas a escala real: cruce semaforizado, calles, viviendas, mobiliario y tráfico ligero');
};

const casaCorte = () => {
  const p = aEscala(crear('casa-corte'));
  escena.add(p);
  const [x, , z] = p.userData.metros as number[];
  camara.fov = 32;
  camara.position.set(-x * 0.5, -x * 1.42, z * 1.0);
  camara.lookAt(0, 0.6, z * 0.4);
  luces(new THREE.Vector3(0, 0, 0), x);
  titulo('Kit urbano · casa en corte', 'Interiores amueblados: salón, cocina, comedor, escalera, dormitorios y baño');
};

const pieza = (clave: string, v?: string) => {
  const p = aEscala(crear(clave, v));
  p.position.z = (p.userData.bajoSuelo as number) ?? 0;
  escena.add(p);
  const [x, y, z] = p.userData.metros as number[];
  const r = Math.hypot(x, y, z) * 0.75;
  camara.fov = 30;
  const giro = Number(params.get('giro') ?? 0);
  p.rotation.z = giro;
  camara.position.set(r * 0.9, -r * 1.55, r * 0.95 + z * 0.5);
  camara.lookAt(0, 0, z * 0.45);
  luces(new THREE.Vector3(0, 0, 0), r * 0.7);
  titulo(`${KIT_URBANO[clave].nombre}${v ? ` · ${v}` : ''}`, `${x} × ${y} × ${z} m`);
};

if (vista.startsWith('pieza:')) {
  const [, clave, v] = vista.split(':');
  pieza(clave, v);
} else if (vista === 'escena-calle' || vista === 'escena-noche') escenaCalle();
else if (vista === 'casa-corte') casaCorte();
else if (vista === 'medidas') for (const k of Object.keys(KIT_URBANO)) crear(k);
else if (vista === 'resumen') rejilla(RESUMEN, 'Kit urbano · Electric Eye', 'Las piezas 3D que componen una ciudad: viviendas por región, interiores, calles, río y puentes, mobiliario y tráfico · modelos procedurales a medidas reales', 10);
else {
  const cat = vista as CategoriaUrbana;
  const items = LISTAS[cat] ?? Object.entries(KIT_URBANO).filter(([, f]) => f.categoria === cat).map(([k]) => [k] as [string]);
  rejilla(items, `Kit urbano · ${CATEGORIAS_URBANO[cat] ?? cat}`, 'Modelos 3D procedurales a medidas reales · Electric Eye');
}

const pintarHoja = hoja as (() => void) | null;
if (pintarHoja) pintarHoja();
else {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(escena, camara));
  if (noche) composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.45, 0.6));
  composer.addPass(new OutputPass());
  camara.updateProjectionMatrix();
  composer.render();
}
(window as unknown as {informe: unknown}).informe = informe;
(window as unknown as {listo: boolean}).listo = true;
