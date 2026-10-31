// Objects · 3D viewer: any piece of the 3D catalogue (src/catalogo3d.ts) taken apart Anatomy-style. The piece is built
// for this viewer only with every part as its own mesh (railway: Pieza.sinFusion; the rest: src/fusion3d.ts records
// what each mergeGeometries call fused and separarPartes cuts it back) — the map keeps its merged meshes. Each part
// has a name and belongs to an assembly (railway: named at build time; the rest: by shape and place in the object).
// Assemblies slide out from the centre, eased like the Anatomy kit; X-ray turns every part into a ghost; clicking a
// part (or an assembly chip) lights it up and names it. "Record" captures a fixed 10 s sequence to WebM.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {catalogo3d, type Pieza3d} from './catalogo3d';
import {crearPiezaDetalle} from './modelos3d';
import {ESTILOS} from './anatomia-estilos';
import {CONJUNTOS_ES, ferroSinFusion} from './ferrocarriles-historicos';
import {recordarPartes, separarPartes} from './fusion3d';
import {idiomaActual} from './i18n';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

type Parte = {m: THREE.Mesh; base: THREE.Vector3; dir: THREE.Vector3; mats: THREE.Material[]; borde: THREE.LineSegments; nombre: string; conjunto: string};
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const DURACION = 10;

// ── Texts (EN / ES) ──
const UI = {
  pista: ['TAKE IT APART · CLICK A PART', 'DESPIÉZALO · PULSA UNA PIEZA'],
  buscar: ['Search: locomotive, Rocket, Abrams, F-16…', 'Busca: locomotora, Rocket, Abrams, F-16…'],
  objeto: ['Object', 'Objeto'],
  apart: ['Apart', 'Separar'],
  tomar: ['Take apart', 'Despiezar'],
  tomarT: ['Animate the exploded view', 'Anima el despiece'],
  montar: ['Reassemble', 'Montar'],
  rayos: ['X-ray', 'Rayos X'],
  rayosT: ['See through the shell', 'Ver a través del casco'],
  estilo: ['Style', 'Estilo'],
  linea: ['Anatomy line', 'Línea Anatomy'],
  formato: ['Video format', 'Formato del vídeo'],
  grabar: ['● Record video', '● Grabar vídeo'],
  grabarT: ['Records assemble → apart → X-ray → reassemble (10 s) as WebM', 'Graba montado → despiece → rayos X → montado (10 s) en WebM'],
  grabando: ['Recording… 10 s', 'Grabando… 10 s'],
  conjuntos: ['Assemblies', 'Conjuntos'],
  todos: ['All', 'Todos'],
  de: ['of', 'de'],
  montado: ['assembled', 'montado'],
  separado: ['apart', 'despiezado'],
  piezas: ['parts', 'piezas'],
} as const;
// Part and assembly names: English keys (railway builder, generic namer) → Spanish.
export const NOMBRES_ES: Record<string, string> = {
  boiler: 'caldera', firebox: 'hogar', 'chimney & dome': 'chimenea y domo', cab: 'cabina', frame: 'bastidor', 'driving wheels': 'ruedas motrices',
  'carrying wheels': 'ruedas portadoras', 'rods & valve gear': 'bielas y distribución', tender: 'ténder', bogies: 'bogies', pantograph: 'pantógrafo',
  body: 'caja', structure: 'estructura', fitting: 'accesorio', 'tender wheel spoke': 'radio de rueda del ténder', 'tender wheel': 'rueda del ténder',
  'water tank': 'depósito de agua', 'tender rail': 'barandilla del ténder', 'tender body': 'caja del ténder', wheelset: 'eje montado',
  'bogie frame': 'bastidor del bogie', damper: 'amortiguador', 'spring & axle box': 'muelle y caja de grasa', 'pantograph arm': 'brazo del pantógrafo',
  gangway: 'fuelle', 'buffer beam': 'testero', wheel: 'rueda', tyre: 'llanta', flange: 'pestaña', 'wheel rim': 'aro de la rueda', hub: 'cubo', spoke: 'radio',
  counterweight: 'contrapeso', 'crank pin': 'muñequilla', 'chimney cap': 'corona de la chimenea', 'chimney stack': 'fuste de la chimenea', 'chimney crown': 'corona de pétalos',
  'body shell': 'carrocería', pier: 'pila', block: 'bloque', column: 'columna', beam: 'viga', 'turned piece': 'pieza torneada', span: 'tramo',
  rivet: 'remache', 'boiler band': 'aro de la caldera', 'boiler barrel': 'cuerpo de la caldera', dome: 'domo', 'firebox crown': 'cielo del hogar',
  cylinder: 'cilindro', 'connecting rod': 'biela', 'steam pipe': 'tubo de vapor', axle: 'eje', 'safety valve': 'válvula de seguridad',
  'frame member': 'larguero', 'frame plate': 'chapa del bastidor', smokebox: 'caja de humos', 'running board': 'estribo', 'boiler cladding': 'forro de la caldera',
  'road wheels': 'ruedas de rodadura', 'tracks & suspension': 'orugas y suspensión', 'running gear': 'tren de rodaje', 'road wheel': 'rueda de rodadura', 'track & suspension': 'oruga y suspensión', 'main gun': 'cañón principal',
  'gun barrel': 'tubo del cañón', turret: 'torre', 'turret armour': 'blindaje de la torre', 'sight & hatch': 'visor y escotilla', hull: 'casco',
  'hull plate': 'chapa del casco', 'hull fitting': 'accesorio del casco', wings: 'alas', wing: 'ala', tail: 'cola', fin: 'deriva', tailplane: 'estabilizador',
  fuselage: 'fuselaje', 'fuselage panel': 'panel del fuselaje', systems: 'sistemas', detail: 'detalle', rotor: 'rotor', 'rotor blade': 'pala del rotor',
  'masts & sensors': 'mástiles y sensores', mast: 'mástil', weapons: 'armas', weapon: 'arma', superstructure: 'superestructura',
  'superstructure block': 'bloque de la superestructura', deck: 'cubierta', 'deck fitting': 'accesorio de cubierta', fins: 'aletas', nose: 'morro',
  engines: 'motores', engine: 'motor', 'body section': 'tramo del fuselaje', roof: 'tejado', base: 'base', 'wall & floor': 'muro y forjado', part: 'pieza',
};
const es = () => idiomaActual() === 'es';
const tx = (k: keyof typeof UI) => UI[k][es() ? 1 : 0];
const nom = (k: string): string => (!es() ? k : k.includes(' · ') ? k.split(' · ').map(nom).join(' · ') : NOMBRES_ES[k] ?? CONJUNTOS_ES[k] ?? k);

/** Names a part of a non-railway piece by its shape and place in the object (local frame of the piece, Z up). */
const nombreGenerico = (tipo: string, p: THREE.Box3, o: THREE.Box3): [string, string] => {
  const T = o.getSize(new THREE.Vector3());
  const t = p.getSize(new THREE.Vector3());
  const c = p.getCenter(new THREE.Vector3());
  const h = (c.z - o.min.z) / (T.z || 1);
  const hTop = (p.max.z - o.min.z) / (T.z || 1);
  const ejeL: 'x' | 'y' = T.x >= T.y ? 'x' : 'y';
  const ejeA: 'x' | 'y' = ejeL === 'x' ? 'y' : 'x';
  const L = T[ejeL] || 1;
  const largo = t[ejeL] / L;
  const ancho = t[ejeA] / (T[ejeA] || 1);
  const dims = [t.x, t.y, t.z].sort((a, b) => a - b);
  const pequeno = dims[2] < Math.max(T.x, T.y, T.z) * 0.06;
  const delgado = dims[1] < dims[2] * 0.18;
  const disco = dims[0] < dims[1] * 0.6 && dims[1] > dims[2] * 0.75;
  if (/blindado|lanzador|defensa|coche|tanque|phalanx|artiller/.test(tipo)) {
    if (largo > 0.3 && delgado && h > 0.45) return ['main gun', 'gun barrel'];
    if (hTop < 0.45) return ['running gear', disco ? 'road wheel' : 'track & suspension'];
    if (h > 0.56) return ['turret', pequeno ? 'sight & hatch' : 'turret armour'];
    return ['hull', pequeno ? 'hull fitting' : 'hull plate'];
  }
  if (/avion|dron|helicoptero/.test(tipo)) {
    if (tipo === 'helicoptero' && h > 0.8 && ancho > 0.3) return ['rotor', 'rotor blade'];
    if (ancho > 0.35 && t.z < T.z * 0.25) return ['wings', 'wing'];
    const u = (c[ejeL] - o.min[ejeL]) / L;
    if ((u < 0.22 || u > 0.78) && (t.z > T.z * 0.35 || ancho > 0.2)) return ['tail', t.z > t[ejeA] ? 'fin' : 'tailplane'];
    if (largo > 0.45) return ['fuselage', 'fuselage panel'];
    if (disco || (largo > 0.12 && Math.abs(t.z - t[ejeA]) < t.z * 0.3)) return ['engines', 'engine'];
    return ['systems', 'detail'];
  }
  if (/buque|submarino|mercante|barco|naval/.test(tipo)) {
    if (hTop < 0.5 && largo > 0.45) return ['hull', 'hull plate'];
    if (t.z > Math.max(t.x, t.y) * 2.2) return ['masts & sensors', 'mast'];
    if (delgado && largo > 0.04) return ['weapons', 'weapon'];
    if (pequeno) return ['deck', 'deck fitting'];
    return ['superstructure', 'superstructure block'];
  }
  if (/misil|espacio|cohete|starship|heavy/.test(tipo)) {
    const ax: 'x' | 'y' | 'z' = T.z >= L ? 'z' : ejeL;
    const u = (c[ax] - o.min[ax]) / (T[ax] || 1);
    if (dims[0] < dims[2] * 0.12 && (u < 0.3 || u > 0.7)) return ['fins', 'fin'];
    if (u > 0.85) return ['nose', 'nose'];
    if (u < 0.14) return ['engines', 'engine'];
    return ['body', 'body section'];
  }
  if (h > 0.85) return ['roof', 'roof'];
  if (hTop < 0.12) return ['base', 'base'];
  if (t.z > Math.max(t.x, t.y) * 3) return ['structure', 'column'];
  return ['structure', 'wall & floor'];
};

/** Builds the piece for the viewer: one mesh per part, every part named (userData.parte / userData.conjunto). */
export const construirDespiece = (pz: Pieza3d) => {
  recordarPartes(true);
  ferroSinFusion(true);
  let g: THREE.Group | null = null;
  try {
    g = crearPiezaDetalle(pz.clave);
  } finally {
    ferroSinFusion(false);
    recordarPartes(false);
  }
  if (!g) return null;
  const mallas: THREE.Mesh[] = [];
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.visible) mallas.push(o as THREE.Mesh);
  });
  const sueltas = mallas.flatMap((m) => separarPartes(m));
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const caja = (m: THREE.Object3D) => new THREE.Box3().setFromObject(m).applyMatrix4(inv);
  const total = new THREE.Box3();
  for (const m of sueltas) total.union(caja(m));
  for (const m of sueltas) {
    if (m.userData.conjunto) {
      // Tagged by the builder (enConjunto, src/fusion3d.ts): the part is read as its assembly.
      m.userData.parte ??= m.userData.conjunto;
      continue;
    }
    const [a, n] = nombreGenerico(pz.tipo, caja(m), total);
    m.userData.conjunto = a;
    m.userData.parte = n;
  }
  // A stacked vehicle names its stages (src/modelos-nuevos.ts pilaStarship): «stage · part group»; both stages fly on
  // Raptor engines (Wikipedia, «SpaceX Starship»).
  for (const m of sueltas) {
    let o: THREE.Object3D | null = m;
    while (o && !o.userData.etapa) o = o.parent;
    if (!o) continue;
    const a = m.userData.conjunto === 'engines' ? 'Raptor engines' : m.userData.conjunto;
    m.userData.conjunto = `${o.userData.etapa} · ${a}`;
  }
  return g;
};

export const montarVisor3d = (raiz: HTMLElement) => {
  const piezas = catalogo3d().filter((p) => p.familia !== 'monumento');
  const nombrePieza = (p: Pieza3d) => (es() ? p.nombre : p.nombre_en ?? p.nombre);
  raiz.innerHTML = '';
  const barra = document.createElement('div');
  barra.className = 'obj-barra';
  const chips = document.createElement('div');
  chips.className = 'obj-conjuntos';
  chips.setAttribute('role', 'group');
  const lienzo = document.createElement('div');
  lienzo.className = 'obj-lienzo';
  const rotulo = document.createElement('div');
  rotulo.className = 'obj-rotulo';
  rotulo.setAttribute('aria-live', 'polite');
  const tarjeta = document.createElement('div');
  tarjeta.className = 'obj-tarjeta';
  const [tFig, tTit, tPista, tDato] = ['obj-fig', 'obj-tit', 'obj-pista', 'obj-dato'].map((c) => {
    const n = document.createElement('span');
    n.className = c;
    tarjeta.append(n);
    return n;
  });
  tFig.textContent = 'Fig 1';
  lienzo.append(rotulo, tarjeta);
  raiz.append(barra, chips, lienzo);

  const buscar = document.createElement('input');
  buscar.type = 'search';
  buscar.setAttribute('list', 'obj-lista');
  const lista = document.createElement('datalist');
  lista.id = 'obj-lista';
  const control = () => {
    const b = document.createElement('button');
    b.type = 'button';
    return b;
  };
  const sep = document.createElement('label');
  sep.className = 'obj-desliz';
  const sepTxt = document.createElement('span');
  const desliz = document.createElement('input');
  desliz.type = 'range';
  desliz.min = '0';
  desliz.max = '1';
  desliz.step = '0.01';
  desliz.value = '0';
  sep.append(sepTxt, desliz);
  const bApart = control();
  const bRayos = control();
  bRayos.setAttribute('aria-pressed', 'false');
  const estilo = document.createElement('select');
  const formato = document.createElement('select');
  formato.append(new Option('16:9', '16x9'), new Option('9:16', '9x16'));
  const bGrabar = control();
  bGrabar.className = 'obj-grabar';
  barra.append(buscar, lista, sep, bApart, bRayos, estilo, formato, bGrabar);
  let clave = '';

  // ── Scene ──
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  lienzo.prepend(renderer.domElement);
  const escena = new THREE.Scene();
  escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 1.2;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  const camara = new THREE.PerspectiveCamera(35, 16 / 9, 0.01, 1000);
  const orbita = new OrbitControls(camara, renderer.domElement);
  orbita.enableDamping = true;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc8c8c4, 2.4);
  escena.add(hemi);
  const sol = new THREE.DirectionalLight(0xffffff, 3.2);
  const relleno = new THREE.DirectionalLight(0xfff1e0, 1.4);
  relleno.position.set(-6, 3, -4);
  escena.add(relleno);
  sol.position.set(5, 8, 6);
  escena.add(sol);
  let objeto: THREE.Group | null = null;
  let partes: Parte[] = [];
  let conjuntos: string[] = [];
  let radio = 1;
  let apart = 0;
  let rayos = false;
  let elegida: Parte | null = null;
  let conjuntoElegido: string | null = null;
  let guion: {cuadro: number; ultimo: number; rec: MediaRecorder; pista: CanvasCaptureMediaStreamTrack} | null = null;
  const fantasma = new THREE.MeshStandardMaterial({color: 0x9ff3ff, transparent: true, opacity: 0.28, depthWrite: false, emissive: 0x2a8fa0, emissiveIntensity: 0.4});
  const luz = new THREE.MeshStandardMaterial({color: 0xff8a2a, emissive: 0xff6a00, emissiveIntensity: 0.9});
  // Anatomy's four-tone shading (kit/iso.css, light theme: shade-0…3 and the lit top), as toon bands.
  const bandas = new Uint8Array([0xc4, 0xd2, 0xdf, 0xec, 0xfb].flatMap((v) => [v, v, v - 2, 255]));
  const rampa = new THREE.DataTexture(bandas, 5, 1, THREE.RGBAFormat);
  rampa.minFilter = rampa.magFilter = THREE.NearestFilter;
  rampa.needsUpdate = true;
  const blanco = new THREE.MeshToonMaterial({color: 0xffffff, gradientMap: rampa});
  const linea = new THREE.LineBasicMaterial({color: 0x5a5a5e});
  const claveLuz = new THREE.DirectionalLight(0xffffff, 0);
  claveLuz.position.set(-3, 10, 5);
  escena.add(claveLuz);
  const lineal = () => estilo.value === 'linea';
  const luces = () => {
    const l = lineal();
    claveLuz.intensity = l ? 1.7 : 0;
    sol.intensity = l ? 0 : 3.2;
    relleno.intensity = l ? 0 : 1.4;
    hemi.intensity = l ? 0.7 : 2.4;
    renderer.toneMapping = l ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    escena.environmentIntensity = l ? 0 : 1.2;
  };
  const elegidas = (p: Parte) => p === elegida || (!!conjuntoElegido && p.conjunto === conjuntoElegido);
  const lectura = () => {
    if (elegida) return `${nom(elegida.conjunto)} › ${nom(elegida.nombre)} · ${partes.indexOf(elegida) + 1} ${tx('de')} ${partes.length}`;
    if (conjuntoElegido) return `${nom(conjuntoElegido)} · ${partes.filter((p) => p.conjunto === conjuntoElegido).length} ${tx('piezas')}`;
    return `${apart > 0.05 ? tx('separado') : tx('montado')} · ${conjuntos.length} ${tx('conjuntos').toLowerCase()} · ${partes.length} ${tx('piezas')}`;
  };
  const dato = () => {
    tTit.textContent = buscar.value.toUpperCase();
    tDato.textContent = lectura();
    rotulo.textContent = elegida || conjuntoElegido ? lectura() : '';
  };

  const pintarMats = () => {
    for (const p of partes) {
      if (elegidas(p)) p.m.material = luz;
      else if (rayos) p.m.material = fantasma;
      else if (lineal()) p.m.material = blanco;
      else p.m.material = p.mats.length === 1 ? p.mats[0] : p.mats;
      p.borde.visible = lineal() && !rayos;
    }
    luces();
    tarjeta.hidden = !lineal();
    // With the Fig card on, the readout already names the part: the floating label would repeat it.
    rotulo.hidden = lineal();
    for (const b of chips.querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.dataset.c || null) === conjuntoElegido));
    dato();
  };
  const pintarChips = () => {
    chips.replaceChildren();
    const et = document.createElement('span');
    et.className = 'obj-etiqueta';
    et.textContent = tx('conjuntos');
    chips.setAttribute('aria-label', tx('conjuntos'));
    chips.append(et);
    for (const c of [null, ...conjuntos]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.c = c ?? '';
      const n = c ? partes.filter((p) => p.conjunto === c).length : partes.length;
      b.textContent = `${c ? nom(c) : tx('todos')} · ${n}`;
      b.addEventListener('click', () => {
        conjuntoElegido = c;
        elegida = null;
        pintarMats();
      });
      chips.append(b);
    }
  };
  const encuadrar = () => {
    camara.fov = lineal() ? 9 : 35;
    const d = (radio * 1.55) / Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
    camara.position.copy(orbita.target).add(new THREE.Vector3(1, 0.82, 1).normalize().multiplyScalar(d));
    camara.near = d / 50;
    camara.far = d * 4;
    camara.updateProjectionMatrix();
  };
  const ponerApart = (v: number) => {
    apart = v;
    const k = ease(v) * 0.5;
    for (const p of partes) p.m.position.copy(p.base).addScaledVector(p.dir, k);
    bApart.textContent = apart > 0.5 ? tx('montar') : tx('tomar');
    dato();
  };
  const cargar = (k: string) => {
    const pz = piezas.find((p) => p.clave === k);
    if (!pz || guion) return;
    const g = construirDespiece(pz);
    if (!g) return;
    if (objeto) escena.remove(objeto);
    clave = k;
    buscar.value = nombrePieza(pz);
    elegida = null;
    conjuntoElegido = null;
    // Catalogue pieces are built Z-up (map space); the viewer is Y-up.
    g.rotation.x = -Math.PI / 2;
    objeto = g;
    escena.add(g);
    g.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(g);
    const centro = caja.getCenter(new THREE.Vector3());
    radio = caja.getSize(new THREE.Vector3()).length() / 2 || 1;
    const mallas: THREE.Mesh[] = [];
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible) mallas.push(o as THREE.Mesh);
    });
    // Assemblies in a stable order (largest first), parts numbered assembly by assembly.
    const porConj = new Map<string, THREE.Mesh[]>();
    for (const m of mallas) {
      const c = String(m.userData.conjunto ?? 'part');
      porConj.set(c, [...(porConj.get(c) ?? []), m]);
    }
    conjuntos = [...porConj.keys()].sort((a, b) => porConj.get(b)!.length - porConj.get(a)!.length || a.localeCompare(b));
    const cajaDe = (ms: THREE.Mesh[]) => {
      const b = new THREE.Box3();
      for (const m of ms) b.union(new THREE.Box3().setFromObject(m));
      return b.getCenter(new THREE.Vector3());
    };
    partes = [];
    for (const c of conjuntos) {
      const ms = porConj.get(c)!;
      const cc = cajaDe(ms);
      // Like Anatomy's assemblies: each assembly travels outwards from the centre as a block (a little more upwards
      // so the stack reads); inside it, parts spread a little from the assembly's own centre.
      const dc = cc.clone().sub(centro);
      if (dc.lengthSq() < radio * radio * 1e-4) dc.set(0, radio * 0.25, 0);
      dc.y = dc.y * 1.3 + Math.sign(dc.y || 1) * radio * 0.04;
      for (const m of ms) {
        const pc = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
        const dir = dc.clone().add(pc.sub(cc).multiplyScalar(0.45));
        const borde = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), linea);
        borde.raycast = () => {};
        m.add(borde);
        const o = m.parent!.getWorldPosition(new THREE.Vector3());
        const local = m.parent!.worldToLocal(dir.clone().add(o)).sub(m.parent!.worldToLocal(o.clone()));
        partes.push({m, borde, base: m.position.clone(), dir: local, mats: Array.isArray(m.material) ? m.material : [m.material], nombre: String(m.userData.parte ?? 'part'), conjunto: c});
      }
    }
    orbita.target.copy(centro);
    encuadrar();
    pintarChips();
    pintarMats();
    ponerApart(apart);
  };
  const ponerEstilo = () => {
    const e = lineal() ? {v: {page: '#fbfbfa', hi: '#26262a', dot: '#e8574a'} as Record<string, string>} : ESTILOS.find((x) => x.id === estilo.value) ?? ESTILOS[0];
    escena.background = new THREE.Color(e.v.page ?? '#f2f2ef');
    const fondo = new THREE.Color(e.v.page ?? '#f2f2ef');
    const claro = fondo.r * 0.3 + fondo.g * 0.59 + fondo.b * 0.11 > 0.5;
    fantasma.color.set(claro ? '#1f5fbf' : e.v.hi ?? '#9ff3ff');
    fantasma.emissive.set(claro ? '#0a2a66' : '#2a8fa0');
    luz.color.set(e.v.dot ?? '#ff8a2a');
    luz.emissive.set(e.v.dot ?? '#ff6a00');
  };
  const tam = () => {
    // Fit the frame inside the free area (width and height), so the Fig card is never cut off.
    const ancho = lienzo.clientWidth || 800;
    const libre = Math.max(320, window.innerHeight - lienzo.getBoundingClientRect().top - 40);
    const r = formato.value === '9x16' ? 9 / 16 : 16 / 9;
    const alto = Math.min(libre, ancho / r);
    const w = alto * r;
    renderer.setSize(w, alto);
    tarjeta.style.width = `${w}px`;
    tarjeta.style.height = `${alto}px`;
    camara.aspect = w / alto;
    camara.updateProjectionMatrix();
  };
  // All texts of the bar, in the current language (repainted on «ee-idioma»).
  const textos = () => {
    buscar.placeholder = tx('buscar');
    buscar.setAttribute('aria-label', tx('objeto'));
    lista.replaceChildren(...piezas.map((p) => {
      const o = document.createElement('option');
      o.value = nombrePieza(p);
      o.dataset.clave = p.clave;
      return o;
    }));
    const actual = piezas.find((p) => p.clave === clave);
    if (actual) buscar.value = nombrePieza(actual);
    sepTxt.textContent = tx('apart');
    bApart.title = tx('tomarT');
    bApart.textContent = apart > 0.5 ? tx('montar') : tx('tomar');
    bRayos.textContent = tx('rayos');
    bRayos.title = tx('rayosT');
    estilo.setAttribute('aria-label', tx('estilo'));
    estilo.title = tx('estilo');
    const v = estilo.value || 'linea';
    estilo.replaceChildren(new Option(tx('linea'), 'linea'), ...ESTILOS.map((e) => new Option(es() ? e.nombre.es : e.nombre.en, e.id)));
    estilo.value = v;
    formato.setAttribute('aria-label', tx('formato'));
    formato.title = tx('formato');
    bGrabar.textContent = guion ? tx('grabando') : tx('grabar');
    bGrabar.title = tx('grabarT');
    tPista.textContent = tx('pista');
    if (partes.length) pintarChips();
    pintarMats();
  };

  // ── Interaction ──
  buscar.addEventListener('change', () => {
    const o = [...lista.options].find((x) => x.value === buscar.value);
    if (o?.dataset.clave) cargar(o.dataset.clave);
  });
  desliz.addEventListener('input', () => ponerApart(+desliz.value));
  let anim: {de: number; a: number; t0: number} | null = null;
  bApart.addEventListener('click', () => {
    anim = {de: apart, a: apart > 0.5 ? 0 : 1, t0: performance.now()};
  });
  bRayos.addEventListener('click', () => {
    rayos = !rayos;
    bRayos.setAttribute('aria-pressed', String(rayos));
    pintarMats();
  });
  estilo.addEventListener('change', () => {
    ponerEstilo();
    pintarMats();
    if (objeto) encuadrar();
  });
  formato.addEventListener('change', tam);
  const ray = new THREE.Raycaster();
  renderer.domElement.addEventListener('click', (ev) => {
    if (guion) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camara);
    const hit = ray.intersectObjects(partes.map((p) => p.m), false)[0];
    elegida = hit ? partes.find((p) => p.m === hit.object) ?? null : null;
    conjuntoElegido = null;
    pintarMats();
  });

  // ── Recording: a fixed 10 s sequence, the same every time ──
  // 0–1.5 s assembled · 1.5–3.5 apart · 4.5–7.5 X-ray · 8–10 reassemble, while the camera turns 0.35 rad/s from the
  // default three-quarter view. Selection, X-ray and the exploded state are reset first and restored after.
  const tipoVideo = () => ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
  bGrabar.addEventListener('click', () => {
    if (guion || !objeto) return;
    const tipo = tipoVideo();
    const flujo = renderer.domElement.captureStream(0);
    const rec = new MediaRecorder(flujo, tipo ? {mimeType: tipo, videoBitsPerSecond: 8e6} : undefined);
    const trozos: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) trozos.push(e.data);
    };
    const antes = {rayos, apart};
    rec.onstop = () => {
      const blob = new Blob(trozos, {type: 'video/webm'});
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `object-${clave}-${formato.value}.webm`;
      raiz.dataset.ultimoVideo = String(blob.size);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      guion = null;
      rayos = antes.rayos;
      ponerApart(antes.apart);
      desliz.value = String(apart);
      encuadrar();
      bGrabar.textContent = tx('grabar');
      bGrabar.disabled = false;
      pintarMats();
    };
    elegida = null;
    conjuntoElegido = null;
    rayos = false;
    anim = null;
    encuadrar();
    ponerApart(0);
    pintarMats();
    rec.start(500);
    bGrabar.textContent = tx('grabando');
    bGrabar.disabled = true;
    guion = {cuadro: 0, ultimo: 0, rec, pista: flujo.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack};
  });

  let fuera = false;
  const bucle = (ahora: number) => {
    // The viewer is kept while another mode of the tab is shown (src/anatomia.ts): keep the loop alive, draw nothing,
    // and pick up again (with a fresh size) when it is put back.
    requestAnimationFrame(bucle);
    if (!raiz.isConnected) {
      fuera = true;
      return;
    }
    if (fuera) {
      fuera = false;
      tam();
    }
    if (anim) {
      const x = Math.min(1, (ahora - anim.t0) / 1400);
      ponerApart(anim.de + (anim.a - anim.de) * x);
      desliz.value = String(apart);
      if (x >= 1) anim = null;
    }
    // While recording, frames are paced at 30 fps (never faster; slower on a slow GPU, same frames).
    if (guion && ahora - guion.ultimo < 1000 / 30 - 2) return;
    if (guion) {
      guion.ultimo = ahora;
      // Time comes from the frame count (30 fps), not the clock: every recording has the same 300 frames.
      const s = Math.min(DURACION, guion.cuadro / 30);
      const d = (radio * 1.55) / Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
      const giro = Math.PI / 4 + s * 0.35;
      camara.position.copy(orbita.target).add(new THREE.Vector3(Math.sin(giro) * Math.SQRT2, 0.82, Math.cos(giro) * Math.SQRT2).normalize().multiplyScalar(d));
      camara.lookAt(orbita.target);
      ponerApart(s < 1.5 ? 0 : s < 3.5 ? (s - 1.5) / 2 : s < 8 ? 1 : Math.max(0, 1 - (s - 8) / 2));
      desliz.value = String(apart);
      const xr = s > 4.5 && s < 7.5;
      if (xr !== rayos) {
        rayos = xr;
        pintarMats();
      }
      if (s >= DURACION && guion.rec.state === 'recording') guion.rec.stop();
    } else orbita.update();
    renderer.render(escena, camara);
    if (guion && guion.rec.state === 'recording') {
      guion.pista.requestFrame();
      guion.cuadro++;
    }
  };
  new ResizeObserver(tam).observe(lienzo);
  window.addEventListener('resize', tam);
  window.addEventListener('ee-idioma', () => {
    if (raiz.isConnected) textos();
  });
  textos();
  estilo.value = 'linea';
  ponerEstilo();
  tam();
  const inicial = (piezas.find((p) => p.clave === 'loco-rocket-1829') ?? piezas.find((p) => /locomot/i.test(p.nombre))) ?? piezas[0];
  if (inicial) {
    clave = inicial.clave;
    buscar.value = nombrePieza(inicial);
    cargar(inicial.clave);
  }
  requestAnimationFrame(bucle);
  // For scripts and tests: load a piece by key, read the parts.
  Object.assign(raiz, {cargarClave: cargar, partesVisor: () => partes.map((p) => ({nombre: p.nombre, conjunto: p.conjunto}))});
};
