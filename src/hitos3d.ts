// Monumentos 3D en su sitio real, sobre la ciudad de OpenStreetMap (src/ciudad3d.ts).
// Registro: cada monumento por su clave ('torre-eiffel', 'empire-state'…) con su posición [lon, lat], su rumbo (hacia
// dónde mira el eje +y del modelo, en grados desde el norte en sentido horario), su altura real y el radio de su huella.
// Los modelos los construyen otros módulos (src/monumentos-*.ts, que exportan Record<string, () => THREE.Group>); aquí se
// buscan en tiempo de ejecución (import.meta.glob), así que este archivo compila y funciona aunque aún no exista ninguno:
// sin modelo, el monumento no se pinta y el edificio de OSM se queda como está. Con modelo, el edificio de OSM que hay en
// el círculo de la huella se oculta (filtro 'distance' en las capas de edificios) para que no haya dos volúmenes.
// Fuentes de posición y medidas: coordenadas de Wikipedia/OSM (grado decimal, ±10 m salvo nota); alturas oficiales de
// Wikipedia/CTBUH. Donde el rumbo o la posición no son seguros va «incierto» en la nota.
import type {CustomLayerInterface, Map as MapLibre} from 'maplibre-gl';
import {MercatorCoordinate} from 'maplibre-gl';
import * as THREE from 'three';
import {iluminar} from './modelos3d';
import {entornoFisico, escalaCieloCiudad} from './cielo-entorno';
import {luzPiezas} from './luz-piezas3d';
import {OPTIMIZAR_3D, optimizarPieza} from './optimizar3d';
import {FUENTE_CIUDAD, PREFIJO_CIUDAD, type ZonaOculta} from './ciudad3d';
import {claveHito, HITOS, normalHito as normal} from './hitos-registro';
// Posición ajustada a OSM en tiempo de ejecución (src/hitos-ajuste.ts): la del registro si no hay ajuste.
import {posicionHito, vigilarAjustes} from './hitos-ajuste';
import {solCiudad} from './sol-ciudad';

// El registro (posición, rumbo, altura y huella de cada monumento, alias y claveHito) vive en src/hitos-registro.ts,
// sin dependencias de mapa ni de Three.js: lo comparten esta capa, el catálogo 3D (src/catalogo3d.ts) y el servidor.
export {claveHito, HITOS, type Hito} from './hitos-registro';

// ── Modelos (búsqueda dinámica) ─────────────────────────────────────────────────────
type Constructor = () => THREE.Group;
const constructores = new Map<string, Constructor>();

/** Añade constructores de monumentos (lo usan los módulos de monumentos y el banco de pruebas). */
export const registrarMonumentos = (lista: Record<string, Constructor>) => {
  for (const [k, f] of Object.entries(lista)) if (typeof f === 'function') constructores.set(claveHito(k) ?? normal(k), f);
};

// Cada src/monumentos-*.ts se carga aparte y solo si hay ciudad 3D. Vale cualquier export que sea un objeto de
// funciones (p. ej. `export const MONUMENTOS_PARIS: Record<string, () => THREE.Group>`).
const modulos = import.meta.glob<Record<string, unknown>>('./monumentos-*.ts');
let cargados: Promise<void> | null = null;
export const cargarMonumentos = () => cargados ??= (async () => {
  for (const [ruta, cargar] of Object.entries(modulos)) {
    try {
      const m = await cargar();
      for (const v of Object.values(m)) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        // Vale {clave: () => Group} o {clave: {crear: () => Group, …}} (formato de monumentos-asia-africa.ts).
        const lista = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, f]) =>
          [k, typeof f === 'function' ? f : (f as {crear?: unknown} | null)?.crear]).filter(([, f]) => typeof f === 'function'));
        if (Object.keys(lista).length) registrarMonumentos(lista as Record<string, Constructor>);
      }
    } catch (e) {
      console.warn('[hitos] no se pudo cargar', ruta, e);
    }
  }
})();

/** Monumentos que se pueden pintar: los del registro con modelo. */
export const hitosDisponibles = () => Object.keys(HITOS).filter((k) => constructores.has(k));

// ── Estado del estilo actual (lo fija construirEstilo) ──────────────────────────────
let activos: string[] = [];
let deNoche = false;
/**
 * Fija los monumentos del estilo y devuelve sus huellas (para ocultar los edificios de OSM). `ocultar`: claves que no
 * se quieren (la pieza las quita con opciones.hitosFuera).
 */
export const prepararHitos = async (o: {hitos3d?: boolean; hitosFuera?: string[]; noche?: boolean}): Promise<ZonaOculta[]> => {
  deNoche = Boolean(o.noche);
  if (o.hitos3d === false) {
    activos = [];
    return [];
  }
  await cargarMonumentos();
  const fuera = new Set((o.hitosFuera ?? []).map((k) => claveHito(k) ?? k));
  activos = hitosDisponibles().filter((k) => !fuera.has(k));
  return activos.map((k) => ({en: posicionHito(k), radio: HITOS[k].radio}));
};

// ── Capa Three.js ───────────────────────────────────────────────────────────────────
/** Mancha de contacto (sombra suave al pie), compartida por todos los monumentos. */
let texturaContacto: THREE.CanvasTexture | null = null;
const contacto = () => {
  if (!texturaContacto) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    r.addColorStop(0, 'rgba(40,30,20,0.55)');
    r.addColorStop(0.6, 'rgba(40,30,20,0.25)');
    r.addColorStop(1, 'rgba(40,30,20,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    texturaContacto = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({map: texturaContacto, transparent: true, depthWrite: false, toneMapped: false}));
  m.renderOrder = -10;
  return m;
};

/**
 * Halo del monumento: un charco de luz cálida en el suelo alrededor del pie (mezcla aditiva) que lo separa de la trama
 * de edificios de alrededor; de noche, más fuerte (los focos que lo alumbran). Textura compartida.
 */
let texturaHalo: THREE.CanvasTexture | null = null;
const halo = () => {
  if (!texturaHalo) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,236,200,0.55)');
    r.addColorStop(0.45, 'rgba(255,226,180,0.28)');
    r.addColorStop(1, 'rgba(255,220,170,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    texturaHalo = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: texturaHalo, transparent: true,
    depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, opacity: 0.6}));
  m.renderOrder = -9;
  return m;
};

// ── Noche: ventanas encendidas y fachadas iluminadas ──────────────────────────────────
/**
 * Iluminación nocturna propia de cada monumento (fotos de noche reales): franjas de altura en metros con su color y
 * fuerza. Empire State: corona (plantas 72–102 y mástil) bañada por focos, casi siempre blanca o azul (foto de Commons
 * «Aerial View of New York City - Empire State»: azul). Torre Colpatria: fachada LED de toda la torre, a menudo con la
 * bandera de Colombia (foto de Commons desde Monserrate: amarillo arriba, azul y rojo abajo).
 */
const NOCHE_HITOS: Record<string, {franjas: [number, number, string, number][]; led?: boolean}> = {
  'empire-state': {franjas: [[272, 330, '#9DB6FF', 1.0], [330, 380, '#B8CBFF', 1.5], [380, 445, '#D8E2FF', 1.2]]},
  'torre-colpatria': {led: true, franjas: [[100, 190, '#FFD21E', 1.6], [55, 100, '#1E50FF', 1.6], [10, 55, '#FF2335', 1.6]]},
};

/**
 * Capa aditiva sobre las mallas con vanos (material con userData.ventanas): ventanas encendidas al azar por planta en
 * metros reales del monumento (como los edificios de OSM, src/ciudad-edificios3d.ts: oficinas por plantas, puntos
 * sueltos, brillo medio solo cuando la planta mide menos de un píxel) y las franjas de color de NOCHE_HITOS.
 */
const crearMaterialNoche = (clave: string) => {
  const cfg = NOCHE_HITOS[clave];
  const fr = (cfg?.franjas ?? []).slice(0, 4);
  while (fr.length < 4) fr.push([0, 0, '#000000', 0]);
  return new THREE.ShaderMaterial({
    uniforms: {
      uAMetros: {value: new THREE.Matrix4()},
      uSem: {value: [...clave].reduce((a, c) => a + c.charCodeAt(0), 0) % 97},
      uLed: {value: cfg?.led ? 1 : 0},
      uFr: {value: fr.map(([a, b, , k]) => new THREE.Vector4(a, b, k, 0))},
      uFc: {value: fr.map(([, , c]) => new THREE.Color(c))},
    },
    vertexShader: /* glsl */ `
      uniform mat4 uAMetros;
      varying vec3 vP;
      varying vec3 vN;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vP = (uAMetros * w).xyz;
        vN = normalize(mat3(uAMetros) * mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uSem;
      uniform float uLed;
      uniform vec4 uFr[4];
      uniform vec3 uFc[4];
      varying vec3 vP;
      varying vec3 vN;
      float hs(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float tramo(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
      void main() {
        vec3 N = normalize(vN);
        if (abs(N.z) > 0.6 || vP.z < 4.0) discard;
        float u = abs(N.x) > abs(N.y) ? vP.y : vP.x;
        float z = vP.z;
        float vano = 1.55, fh = 3.8;
        float du = max(fwidth(u), 1e-4), dz = max(fwidth(z), 1e-4);
        float bi = floor(u / vano), ft = floor(z / fh);
        float cu = fract(u / vano) - 0.5, cv = fract(z / fh);
        float lod = 1.0 - smoothstep(0.16, 0.42, max(du / vano, dz / fh));
        float lodN = 1.0 - smoothstep(0.85, 1.5, max(du / vano, dz / fh));
        float lodP = 1.0 - smoothstep(1.0, 1.8, dz / fh);
        float ww = 0.5, wh = 0.55;
        float mask = mix(ww * wh, tramo(cu, -ww * 0.5, ww * 0.5, du / vano + 0.002) * tramo(cv, 0.22, 0.22 + wh, dz / fh + 0.002), lod);
        float rv = hs(vec2(bi * 1.37 + uSem, ft * 3.11 + uSem * 0.7));
        float rP = hs(vec2(floor(bi / 10.0) * 0.77 + uSem, ft * 1.17));
        float on = step(rP, 0.16);
        float encI = step(fract(rv * 17.3), mix(0.05, 0.7, on));
        float encM = mix(mix((0.16 * 0.7 + 0.84 * 0.05) * 0.45, mix(0.05, 0.7, on), lodP), encI, lodN);
        vec3 tono = mix(vec3(1.0, 0.76, 0.48), vec3(0.88, 0.9, 1.0), step(0.55, fract(rv * 7.7)));
        float realce = mix(1.0, 1.0 / max(ww * wh, 0.2), (1.0 - lod) * lodN * 0.55);
        // Monumento visto de cerca: menos plantas enteras encendidas que una torre de oficinas (fuste del Empire State en
        // la foto de noche: oscuro con ventanas sueltas).
        vec3 c = tono * mask * realce * encM * 1.1 * (1.0 - uLed);
        // Franjas de focos o de LED (en metros de altura).
        for (int i = 0; i < 4; i++) {
          float k = tramo(z, uFr[i].x, uFr[i].y, 1.5) * uFr[i].z;
          // Los focos bañan el muro (más fuertes abajo de cada cuerpo); el LED pinta toda la fachada con su trama.
          float trama = uLed > 0.5 ? mix(0.75, 0.55 + 0.45 * step(0.25, cv), lod) : (0.55 + 0.45 * (1.0 - fract((z - uFr[i].x) / max(uFr[i].y - uFr[i].x, 1.0))));
          c += uFc[i] * k * trama * 0.6;
        }
        if (dot(c, c) < 1e-5) discard;
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    toneMapped: false,
  });
};

/** Cielo de la ciudad para los reflejos (PMREM de una esfera con degradado; z arriba como el mundo de la capa). */
const entornosCielo = new WeakMap<THREE.WebGLRenderer, Record<string, THREE.Texture>>();
const entornoCielo = (renderer: THREE.WebGLRenderer, noche: boolean) => {
  const k = noche ? 'noche' : 'dia';
  let porR = entornosCielo.get(renderer);
  if (!porR) entornosCielo.set(renderer, porR = {});
  if (porR[k]) return porR[k];
  const [cenit, horizonte, suelo] = noche ? ['#121218', '#3A2C24', '#0A0908'] : ['#6E95C8', '#DCE4EA', '#6B6152'];
  const esc = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false,
    uniforms: {uC: {value: new THREE.Color(cenit)}, uH: {value: new THREE.Color(horizonte)}, uS: {value: new THREE.Color(suelo)}},
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uC; uniform vec3 uH; uniform vec3 uS; varying vec3 vD;
      void main() { float e = vD.z; vec3 c = e >= 0.0 ? mix(uH, uC, pow(clamp(e, 0.0, 1.0), 0.6)) : mix(uH * 0.8, uS, clamp(-e * 4.0, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0); }`});
  esc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromScene(esc, 0.02, 0.1, 100, {size: 64}).texture;
  pmrem.dispose();
  porR[k] = t;
  return t;
};

type Pieza = {raiz: THREE.Group; modelo: THREE.Object3D; escala: number; halo: THREE.Mesh; giro: THREE.Group;
  noche: THREE.Group | null; matNoche: THREE.ShaderMaterial | null};

class CapaHitos implements CustomLayerInterface {
  id = 'ee-hitos';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MapLibre;
  private renderer: THREE.WebGLRenderer | null = null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private camara = new THREE.Camera();
  private escena = new THREE.Scene();
  private piezas = new Map<string, Pieza>();
  private noche: boolean | null = null;
  private luces: THREE.Light[] = [];

  onAdd(map: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!this.renderer || this.gl !== gl) {
      this.renderer?.dispose();
      this.renderer = new THREE.WebGLRenderer({canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true});
      this.renderer.autoClear = false;
      this.gl = gl;
    }
  }

  /** Luz de las piezas (la de src/modelos3d.ts); de noche, luna tenue y focos cálidos desde el pie. */
  private alumbrar() {
    if (this.noche === deNoche) return;
    this.noche = deNoche;
    for (const l of this.luces) this.escena.remove(l);
    const antes = new Set(this.escena.children);
    iluminar(this.escena, this.renderer!);
    this.luces = this.escena.children.filter((c) => !antes.has(c)) as THREE.Light[];
    // El reflejo de estudio (ponerEntorno, 0,45) alumbraba el monumento casi como de día: de noche, apenas.
    // En la ciudad el monumento se alumbra como sus vecinos (sol del mapa, cielo), no como una maqueta de estudio: con el
    // contraluz de estudio (1,35) y el reflejo de entorno (0,45) sobre el vidrio con barniz, el Empire State o la torre de
    // Bogotá salían como una columna blanca quemada (lámina docs/img/brutal/ciudades-nueva-york.jpg, 12-11).
    // La columna quemada era el ojo mal puesto (ver render); con la cámara real, el reflejo es el del cielo de la ciudad
    // (degradado cenit-horizonte-suelo, eje z arriba), no la sala de estudio: con el estudio a 0,12 los metales y el
    // vidrio del Burj Khalifa salían negros.
    this.escena.environment = entornoCielo(this.renderer!, deNoche);
    this.escena.environmentIntensity = deNoche ? 0.5 : 0.85;
    for (const l of this.luces) {
      if (l.name === 'luz-contra') l.intensity *= 0.3;
      if (l.name === 'luz-relleno') l.intensity *= 0.6;
    }
    if (deNoche) {
      // De noche, la luna (src/cielo-fisico.ts, LUNA) o nada: sin relleno ni contraluz de estudio.
      const luna = luzPiezas(0, -18);
      for (const l of this.luces) {
        if (l.name === 'luz-relleno' || l.name === 'luz-contra') l.intensity = 0;
        else l.intensity *= 0.18;
        if (l.name === 'luz-sol') l.color.copy(luna.sol);
      }
      // Focos flojos: con 1,6 y 1,2 (y aún con 0,75 y 0,6) el monumento salía casi blanco, quemado contra la ciudad apagada.
      // Con 0,5 y 0,45 (y las ventanas de noche encima) el fuste del Empire State salía amarillo entero: en la foto de
      // noche el fuste es oscuro con ventanas y solo la corona va bañada por focos (NOCHE_HITOS).
      const focos = new THREE.HemisphereLight('#1B2236', '#FFB466', 0.2);
      const foco = new THREE.DirectionalLight('#FFC27A', 0.16);
      foco.position.set(0.3, -0.4, -0.25); // desde abajo: monumentos iluminados con focos al pie
      this.escena.add(focos, foco, foco.target);
      this.luces.push(focos, foco);
    }
  }

  private pieza(clave: string): Pieza | null {
    let p = this.piezas.get(clave);
    if (p) return p;
    const f = constructores.get(clave);
    if (!f) return null;
    let modelo: THREE.Object3D;
    try {
      modelo = f();
      // Una llamada de dibujo por material (src/optimizar3d.ts): San Pedro pasaba de 127 llamadas a una veintena.
      if (OPTIMIZAR_3D) optimizarPieza(modelo, {lod: false});
    } catch (e) {
      console.warn('[hitos] el modelo falló', clave, e);
      return null;
    }
    const h = HITOS[clave];
    // Escala a metros: con la altura real, por la caja del modelo; si no, por userData.metros (largo normalizado a 1).
    const caja = new THREE.Box3().setFromObject(modelo);
    const altoModelo = caja.max.z - caja.min.z;
    const escala = h.alto && altoModelo > 0 ? h.alto / altoModelo : Number(modelo.userData.metros) || h.radio * 2;
    const raiz = new THREE.Group();
    const giro = new THREE.Group();
    giro.rotation.z = (-h.rumbo * Math.PI) / 180;
    giro.add(modelo);
    const sombra = contacto();
    sombra.scale.setScalar((h.radio * 2.4) / escala);
    sombra.position.z = 0.02 / escala;
    const luz = halo();
    luz.scale.setScalar((h.radio * 3.4) / escala);
    luz.position.z = 0.04 / escala;
    raiz.add(sombra, luz, giro);
    this.escena.add(raiz);
    // Copias de las mallas con vanos (o de todas si el monumento tiene luz propia) con el material de noche.
    let noche: THREE.Group | null = null, matNoche: THREE.ShaderMaterial | null = null;
    const conVanos: THREE.Mesh[] = [];
    modelo.updateMatrixWorld(true);
    modelo.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.some((x) => x?.userData?.ventanas) || (NOCHE_HITOS[clave] && mats.some((x) => !(x as THREE.Material).transparent))) conVanos.push(m);
    });
    if (conVanos.length) {
      matNoche = crearMaterialNoche(clave);
      noche = new THREE.Group();
      const inv = new THREE.Matrix4().copy(modelo.matrixWorld).invert();
      for (const m of conVanos) {
        const c = new THREE.Mesh(m.geometry, matNoche);
        c.matrixAutoUpdate = false;
        c.matrix.copy(inv).multiply(m.matrixWorld).premultiply(modelo.matrix);
        c.renderOrder = 5;
        c.frustumCulled = false;
        noche.add(c);
      }
      noche.visible = false;
      giro.add(noche);
    }
    p = {raiz, modelo, escala, halo: luz, giro, noche, matNoche};
    this.piezas.set(clave, p);
    return p;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, opciones: {defaultProjectionData: {mainMatrix: ArrayLike<number>}}) {
    for (const p of this.piezas.values()) p.raiz.visible = false;
    const z = this.map.getZoom();
    if (!activos.length || z < 12.6 || !this.renderer) return;
    const b = this.map.getBounds();
    const margen = 0.05;
    const vistos = activos.filter((k) => {
      const [lon, lat] = posicionHito(k);
      return lon > b.getWest() - margen && lon < b.getEast() + margen && lat > b.getSouth() - margen && lat < b.getNorth() + margen;
    });
    if (!vistos.length) return;
    this.alumbrar();
    // Como los edificios de OSM: brotan entre z13 y z14,2.
    const crecer = Math.min(1, Math.max(0.02, (z - 13) / 1.2));
    const [lng0, lat0] = posicionHito(vistos[0]);
    const o = MercatorCoordinate.fromLngLat({lng: lng0, lat: lat0}, 0);
    // Cámara en su sitio (como en src/ciudad-edificios3d.ts): con toda la vista metida en la proyección y la vista de
    // Three.js en la identidad, el sombreador situaba el ojo en el pie del monumento; el Fresnel del barniz y del vidrio
    // a ras de fachada salía blanco y el Empire State o la torre Colpatria se veían como una columna negra con un cono
    // blanco quemado, de día y de noche (láminas docs/img/brutal/ciudades-*-antes.jpg, 12-11).
    const total = new THREE.Matrix4().fromArray(Array.from(opciones.defaultProjectionData.mainMatrix))
      .multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0).scale(new THREE.Vector3(1, -1, 1)));
    const c4 = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(total.clone().invert());
    const ojo = Math.abs(c4.w) > 1e-20 ? new THREE.Vector3(c4.x / c4.w, c4.y / c4.w, c4.z / c4.w) : new THREE.Vector3(0, 0, 1);
    this.camara.matrixAutoUpdate = false;
    this.camara.matrixWorldAutoUpdate = false;
    this.camara.position.copy(ojo);
    this.camara.matrixWorld.makeTranslation(ojo.x, ojo.y, ojo.z);
    this.camara.matrixWorldInverse.makeTranslation(-ojo.x, -ojo.y, -ojo.z);
    this.camara.projectionMatrix.copy(total).multiply(this.camara.matrixWorld);
    this.camara.projectionMatrixInverse.copy(this.camara.projectionMatrix).invert();
    (window as unknown as {eeOjoHitos?: number[]}).eeOjoHitos = [ojo.x, ojo.y, ojo.z];
    for (const k of vistos) {
      const p = this.pieza(k);
      if (!p) continue;
      const [lng, lat] = posicionHito(k);
      // Sobre el terreno 3D si lo hay (Corcovado, Montmartre, Namsan). Un modelo que trae su propia roca (incluyeTerreno,
      // la Acrópolis) se hunde esa altura: su meseta queda a ras del relieve real del punto.
      const suelo = this.map.getTerrain()
        ? (this.map.queryTerrainElevation({lng, lat}) ?? 0) - (HITOS[k].incluyeTerreno ?? 0) * crecer : 0;
      const c = MercatorCoordinate.fromLngLat({lng, lat}, suelo);
      const m = c.meterInMercatorCoordinateUnits() * p.escala;
      p.raiz.position.set(c.x - o.x, -(c.y - o.y), c.z);
      p.raiz.scale.set(m, m, m * crecer);
      p.raiz.visible = true;
      // Halo de los focos al pie: de noche, tenue; de día no hay focos que se vean.
      (p.halo.material as THREE.MeshBasicMaterial).opacity = deNoche ? 0.3 : 0;
      if (p.noche && p.matNoche) {
        p.noche.visible = deNoche;
        if (deNoche) {
          p.raiz.updateMatrixWorld(true);
          p.matNoche.uniforms.uAMetros.value.makeScale(p.escala, p.escala, p.escala).multiply(p.giro.matrixWorld.clone().invert());
        }
      }
    }
    // De día, el sol del monumento es el de la ciudad (src/sol-ciudad.ts, el que fija la capa de edificios con la hora
    // y la latitud), con su fuerza y su cielo: con el sol fijo de las piezas el Empire State quedaba a contraluz, gris
    // oscuro entre vecinos de caliza al sol (lámina NY 12-11).
    // Cielo físico (23-12, src/cielo-fisico.ts): el reflejo es el cielo de Bruneton con el sol de la ciudad y los colores
    // del sol y del cielo salen de esa atmósfera (cálido y rasante al ocaso, cielo azul). Las INTENSIDADES siguen la
    // calibración contra la foto aérea (sol 2,75, cielo 1,1, reflejo como el del degradado de antes): en la ciudad las caras
    // en sombra reciben además la luz rebotada de las fachadas vecinas, que un cielo lejano no tiene.
    if (!deNoche) {
      const a = (solCiudad.azimut * Math.PI) / 180, e = (solCiudad.elevacion * Math.PI) / 180;
      const luz = luzPiezas(0, solCiudad.elevacion);
      const env = entornoFisico(this.renderer, {azimut: solCiudad.azimut, elevacion: solCiudad.elevacion});
      this.escena.environment = env;
      this.escena.environmentIntensity = 0.85 * escalaCieloCiudad(solCiudad.elevacion);
      for (const l of this.luces) {
        if (l.name === 'luz-sol') {
          l.position.set(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e));
          l.color.copy(luz.sol);
          l.intensity = 2.75;
        } else if (l.name === 'luz-cielo') {
          const h = l as THREE.HemisphereLight;
          h.color.copy(luz.cielo);
          h.groundColor.copy(luz.suelo);
          h.intensity = 1.1;
        } else l.intensity = 0; // ni relleno ni contraluz de estudio
      }
    }
    this.renderer.resetState();
    // El PMREM del cielo (al cambiar día/noche) deja su propio viewport: se vuelve al del búfer de MapLibre.
    this.renderer.setViewport(0, 0, _gl.drawingBufferWidth, _gl.drawingBufferHeight);
    this.renderer.render(this.escena, this.camara);
    this.renderer.resetState();
  }

  onRemove() {
    /* La escena se conserva entre recargas del estilo (mismo contexto): se vuelve a añadir la capa sin rehacer modelos. */
  }
}

const capasHitos = new WeakMap<MapLibre, CapaHitos>();

/**
 * Pone la capa de monumentos si el estilo tiene ciudad 3D y hay monumentos con modelo. Barata: se puede llamar en cada
 * fotograma (src/capas.ts, junto a las piezas 3D). Va debajo de las anotaciones de la pieza, encima de los edificios.
 */
export const fijarHitos = (map: MapLibre) => {
  vigilarAjustes(map); // auto-ajuste de hitos contra las teselas de OSM (también con solo el plano 2D)
  if (!activos.length || !map.getSource(FUENTE_CIUDAD)) return;
  let capa = capasHitos.get(map);
  if (!capa) {
    capa = new CapaHitos();
    capasHitos.set(map, capa);
  }
  if (!map.getLayer(capa.id)) {
    // Justo después de la última capa de la ciudad (los edificios): encima del suelo y debajo de las anotaciones.
    const capas = map.getStyle().layers;
    let i = capas.length - 1;
    while (i >= 0 && !capas[i].id.startsWith(PREFIJO_CIUDAD)) i--;
    map.addLayer(capa, capas[i + 1]?.id);
  }
};
