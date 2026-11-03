// Objects · 3D viewer: any piece of the 3D catalogue (src/catalogo3d.ts) taken apart Anatomy-style. The piece is built
// for this viewer only with every part as its own mesh (railway: Pieza.sinFusion; the rest: src/fusion3d.ts records
// what each mergeGeometries call fused and separarPartes cuts it back) — the map keeps its merged meshes. Each part
// has a name and belongs to an assembly (railway: named at build time; the rest: by shape and place in the object).
// Assemblies slide out from the centre, eased like the Anatomy kit; X-ray turns every part into a ghost; clicking a
// part (or an assembly chip) lights it up and names it. "Record" captures a fixed 10 s sequence to WebM.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {buscarPiezas, catalogo3d, type Pieza3d} from './catalogo3d';
import {crearPiezaDetalle} from './modelos3d';
import {ESTILOS} from './anatomia-estilos';
import {CONJUNTOS_ES, ferroSinFusion} from './ferrocarriles-historicos';
import {recordarPartes, separarPartes} from './fusion3d';
import {crearAvance, dibujarTarjeta, descargar, grabarLienzo, TAM_FORMATO, type Formato, type Grabacion} from './grabar-lienzo';
import {idiomaActual} from './i18n';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

type Parte = {m: THREE.Mesh; base: THREE.Vector3; dir: THREE.Vector3; mats: THREE.Material[]; borde: THREE.LineSegments; nombre: string; conjunto: string};
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const DURACION = 10;

// ── Texts (EN / ES) ──
const UI = {
  pista: ['TAKE IT APART · CLICK A PART', 'DESPIÉZALO · PULSA UNA PIEZA'],
  buscar: ['Search: locomotive, Rocket, Abrams, F-16…', 'Busca: locomotora, Rocket, Abrams, F-16…'],
  cambiar: ['Change', 'Cambiar'],
  elegirObj: ['Choose an object', 'Elige un objeto'],
  destacados: ['Featured', 'Destacados'],
  familiaTodas: ['All', 'Todo'],
  familiaMil: ['Military', 'Militar'],
  familiaCiv: ['Civil', 'Civil'],
  resultados: ['results', 'resultados'],
  sinResultados: ['Nothing matches. Try another word: tank, ship, locomotive…', 'Nada coincide. Prueba otra palabra: tanque, buque, locomotora…'],
  masDe: ['Showing the first {n}. Type to narrow it down.', 'Se muestran los {n} primeros. Escribe para acotar.'],
  cerrar: ['Close', 'Cerrar'],
  vista: ['View', 'Vista'],
  video: ['Video', 'Vídeo'],
  destino: ['Saved to your Downloads folder as {f}', 'Se guarda en tu carpeta de Descargas como {f}'],
  guardado: ['Saved: {f} ({mb} MB) in Downloads', 'Guardado: {f} ({mb} MB) en Descargas'],
  cargando: ['Building the object…', 'Construyendo el objeto…'],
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
  grabarT: ['Records assemble → apart → X-ray → reassemble (10 s) as WebM: 1920×1080 in 16:9, 1080×1920 in 9:16', 'Graba montado → despiece → rayos X → montado (10 s) en WebM: 1920×1080 en 16:9, 1080×1920 en 9:16'],
  grabando: ['Recording… {s} s left', 'Grabando… quedan {s} s'],
  cancelar: ['■ Cancel · {s} %', '■ Cancelar · {s} %'],
  cancelarT: ['Stop and discard this recording', 'Detiene y descarta esta grabación'],
  grabandoA: ['Recording {w}×{h} → {f}', 'Grabando {w}×{h} → {f}'],
  cancelada: ['Recording cancelled: nothing was saved.', 'Grabación cancelada: no se ha guardado nada.'],
  fallo: ['This browser cannot encode video. Use an up-to-date Chrome or Edge.', 'Este navegador no puede codificar vídeo. Usa Chrome o Edge actualizados.'],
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
  // A generic name that matches an assembly the builder named («hull» / «Hull» on the Ford) joins it: one chip, not two.
  const nombrados = new Map<string, string>();
  for (const m of sueltas) if (m.userData.conjunto) nombrados.set(String(m.userData.conjunto).toLowerCase(), m.userData.conjunto);
  for (const m of sueltas) {
    if (m.userData.conjunto) {
      // Tagged by the builder (enConjunto, src/fusion3d.ts): the part is read as its assembly.
      m.userData.parte ??= m.userData.conjunto;
      continue;
    }
    const [a, n] = nombreGenerico(pz.tipo, caja(m), total);
    m.userData.conjunto = nombrados.get(a.toLowerCase()) ?? a;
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

/** What the Objects dashboard (src/anatomia.ts) drives: it owns the picker, the assemblies list and the action bar. */
export type Visor3d = {
  cargar: (clave: string) => boolean;
  clave: () => string;
  controles: {desliz: HTMLLabelElement; apart: HTMLButtonElement; rayos: HTMLButtonElement; estilo: HTMLSelectElement; formato: HTMLSelectElement; grabar: HTMLButtonElement; progreso: HTMLElement; estado: HTMLElement};
  conjuntos: () => {id: string; nombre: string; n: number}[];
  partes: () => number;
  conjunto: () => string | null;
  elegirConjunto: (c: string | null) => void;
  aislar: (si: boolean) => void;
  grabando: () => boolean;
  alCambiar: (f: () => void) => void;
};

export const montarVisor3d = (raiz: HTMLElement, externo = false): Visor3d => {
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

  // ── Object picker: a button with the current object that opens a searchable panel grouped by catalogue group ──
  let nombreActual = '';
  const selWrap = document.createElement('div');
  selWrap.className = 'obj-selector';
  const bSel = document.createElement('button');
  bSel.type = 'button';
  bSel.className = 'obj-sel-boton';
  bSel.setAttribute('aria-haspopup', 'dialog');
  bSel.setAttribute('aria-expanded', 'false');
  const selNombre = document.createElement('span');
  selNombre.className = 'obj-sel-nombre';
  const selAccion = document.createElement('span');
  selAccion.className = 'obj-sel-accion';
  bSel.append(selNombre, selAccion);
  const panel = document.createElement('div');
  panel.className = 'obj-picker';
  panel.setAttribute('role', 'dialog');
  panel.hidden = true;
  const buscar = document.createElement('input');
  buscar.type = 'search';
  buscar.autocomplete = 'off';
  const pkCab = document.createElement('div');
  pkCab.className = 'obj-pk-cab';
  const bCerrar = document.createElement('button');
  bCerrar.type = 'button';
  bCerrar.className = 'obj-pk-cerrar';
  bCerrar.textContent = '×';
  pkCab.append(buscar, bCerrar);
  const filtros = document.createElement('div');
  filtros.className = 'obj-pk-filtros';
  filtros.setAttribute('role', 'group');
  const destacados = document.createElement('div');
  destacados.className = 'obj-pk-destacados';
  const resumen = document.createElement('p');
  resumen.className = 'obj-pk-resumen';
  resumen.setAttribute('aria-live', 'polite');
  const resultados = document.createElement('div');
  resultados.className = 'obj-pk-lista';
  panel.append(pkCab, filtros, destacados, resumen, resultados);
  selWrap.append(bSel, panel);
  let familiaFiltro: '' | 'militar' | 'civil' = '';
  const DESTACADOS = ['loco-rocket-1829', 'loco-general-1855'];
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
  const grupoBarra = (cls: string, ...hijos: HTMLElement[]) => {
    const d = document.createElement('div');
    d.className = `obj-grupo ${cls}`;
    d.append(...hijos);
    return d;
  };
  const estado = document.createElement('div');
  estado.className = 'obj-estado';
  estado.setAttribute('role', 'status');
  const avance = crearAvance();
  const progreso = avance.progreso;
  const gVista = grupoBarra('obj-g-vista', sep, bApart, bRayos);
  const gEstilo = grupoBarra('obj-g-estilo', estilo, formato);
  const gVideo = grupoBarra('obj-g-video', bGrabar);
  if (externo) {
    barra.hidden = true;
    chips.hidden = true;
  } else {
    barra.append(selWrap, gVista, gEstilo, gVideo);
    barra.after(progreso, estado);
  }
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
  let aislado = false;
  const oyentes: (() => void)[] = [];
  const avisar = () => oyentes.forEach((f) => f());
  let guion: Grabacion | null = null;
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
    tTit.textContent = nombreActual.toUpperCase();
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
      p.m.visible = !aislado || !conjuntoElegido || p.conjunto === conjuntoElegido;
    }
    luces();
    tarjeta.hidden = !lineal();
    // With the Fig card on, the readout already names the part: the floating label would repeat it.
    rotulo.hidden = lineal();
    for (const b of chips.querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.dataset.c || null) === conjuntoElegido));
    dato();
    avisar();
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
      const t = c ? nom(c) : tx('todos');
      b.textContent = `${t.charAt(0).toUpperCase()}${t.slice(1)} · ${n}`;
      b.addEventListener('click', () => {
        conjuntoElegido = c;
        elegida = null;
        pintarMats();
      });
      chips.append(b);
    }
  };
  // Camera distance that fits the object in the frame. The Fig card's title and readout are fixed-size text (≈ 40 px
  // bands top and bottom): on a small preview (a phone, 358 × 202 px) they took a big share of the height and a tall
  // object (the PWR vessel) ran into the title. Only the free band between them counts, and narrow frames fit by width.
  // Tight fit (all objects): the assembled box, seen from the current elevation at 8 headings around it (so orbiting
  // never cuts it), fills ~78 % of the free band; while taken apart the camera backs off to the exploded box. The old
  // bounding-sphere fit left slender objects (a 1.73 m humanoid) at ~30–60 % of the height.
  let cajaJunta = new THREE.Box3();
  let cajaSuelta = new THREE.Box3();
  const ajuste = (caja: THREE.Box3, elev: number) => {
    const alto = renderer.domElement.clientHeight || 450;
    const libre = lineal() ? Math.max(0.4, 1 - (2 * 40) / alto) : 1;
    const tv = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) * (lineal() ? 0.99 : 0.9);
    const th = tv * camara.aspect;
    const c = orbita.target;
    const esq = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? caja.max.x : caja.min.x, i & 2 ? caja.max.y : caja.min.y, i & 4 ? caja.max.z : caja.min.z).sub(c));
    let d = 0;
    for (let h = 0; h < 8; h++) {
      const a = (h / 8) * Math.PI * 2 + Math.PI / 4;
      const dir = new THREE.Vector3(Math.sin(a) * Math.cos(elev), Math.sin(elev), Math.cos(a) * Math.cos(elev));
      const der = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
      const arr = new THREE.Vector3().crossVectors(dir, der);
      for (const q of esq) {
        const w = q.dot(dir);
        d = Math.max(d, w + Math.abs(q.dot(arr)) / (tv * libre), w + Math.abs(q.dot(der)) / th);
      }
    }
    return d;
  };
  const distancia = () => {
    if (cajaJunta.isEmpty()) {
      const alto = renderer.domElement.clientHeight || 450;
      const libre = lineal() ? Math.max(0.4, 1 - (2 * 40) / alto) : 1;
      return (radio * 1.55) / Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)) / libre / Math.min(1, camara.aspect);
    }
    const v = camara.position.clone().sub(orbita.target);
    const elev = v.lengthSq() > 1e-9 && objeto ? Math.asin(THREE.MathUtils.clamp(v.normalize().y, -1, 1)) : Math.atan(0.82 / Math.SQRT2);
    const t = ease(apart);
    return ajuste(cajaJunta, elev) * (1 - t) + ajuste(cajaSuelta, elev) * t;
  };
  const encuadrar = () => {
    camara.fov = lineal() ? 9 : 35;
    camara.position.copy(orbita.target).add(new THREE.Vector3(1, 0.82, 1).normalize());
    const d = distancia();
    camara.position.copy(orbita.target).add(new THREE.Vector3(1, 0.82, 1).normalize().multiplyScalar(d));
    camara.near = d / 50;
    camara.far = d * 4;
    camara.updateProjectionMatrix();
  };
  const ponerApart = (v: number) => {
    // Interactive view: the camera follows the parts out and back, keeping the user's own zoom (ratio to the fit).
    const antes = guion || cajaJunta.isEmpty() ? 0 : distancia();
    apart = v;
    const k = ease(v) * 0.5;
    for (const p of partes) p.m.position.copy(p.base).addScaledVector(p.dir, k);
    if (antes > 0) {
      const dir = camara.position.clone().sub(orbita.target);
      const ahora = distancia();
      camara.position.copy(orbita.target).addScaledVector(dir, ahora / antes);
      camara.near = Math.min(camara.near, (dir.length() * ahora) / antes / 50);
      camara.far = Math.max(camara.far, ((dir.length() * ahora) / antes) * 4);
      camara.updateProjectionMatrix();
    }
    bApart.textContent = apart > 0.5 ? tx('montar') : tx('tomar');
    bApart.setAttribute('aria-pressed', String(apart > 0.5));
    dato();
  };
  const cargar = (k: string) => {
    const pz = piezas.find((p) => p.clave === k);
    if (!pz || guion) return false;
    const g = construirDespiece(pz);
    if (!g) return false;
    if (objeto) escena.remove(objeto);
    clave = k;
    nombreActual = nombrePieza(pz);
    selNombre.textContent = nombreActual;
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
    // Boxes for the fit: assembled, and with every part at its taken-apart place.
    cajaJunta = caja.clone();
    for (const p of partes) p.m.position.copy(p.base).addScaledVector(p.dir, 0.5);
    g.updateMatrixWorld(true);
    cajaSuelta = new THREE.Box3().setFromObject(g).union(caja);
    for (const p of partes) p.m.position.copy(p.base);
    g.updateMatrixWorld(true);
    if (!estado.dataset.fijo) estado.textContent = tx('destino').replace('{f}', `object-${clave}-${formato.value}.webm`);
    encuadrar();
    pintarChips();
    pintarMats();
    ponerApart(apart);
    return true;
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
    // While recording, the renderer is at the video's size (grabar): the window may change, the video does not.
    if (guion) return;
    // Fit the frame inside the free area (width and height), so the Fig card is never cut off.
    const ancho = lienzo.clientWidth || 800;
    // On a phone the panel scrolls: the free area is most of the screen, not what is left under the controls (a 9:16
    // preview was 180 px wide there, too small for its own card).
    const libre = window.innerWidth <= 820 ? window.innerHeight * 0.8 : Math.max(320, window.innerHeight - lienzo.getBoundingClientRect().top - 40);
    const r = formato.value === '9x16' ? 9 / 16 : 16 / 9;
    const alto = Math.min(libre, ancho / r);
    const w = alto * r;
    renderer.setSize(w, alto);
    tarjeta.style.width = `${w}px`;
    tarjeta.style.height = `${alto}px`;
    // Narrow card: the hint and the readout would overlap on one line; the readout wins.
    tarjeta.classList.toggle('estrecha', w < 560);
    tarjeta.classList.toggle('muy-estrecha', w < 320);
    camara.aspect = w / alto;
    // Keep the user's viewing angle, but refit the distance to the new size (the card bands depend on it).
    if (camara.fov <= 35) {
      const dir = camara.position.clone().sub(orbita.target);
      if (dir.lengthSq() > 0) {
        const d = distancia();
        camara.position.copy(orbita.target).addScaledVector(dir.normalize(), d);
        camara.near = d / 50;
        camara.far = d * 4;
      }
    }
    camara.updateProjectionMatrix();
  };
  // All texts of the bar, in the current language (repainted on «ee-idioma»).
  const textos = () => {
    buscar.placeholder = tx('buscar');
    buscar.setAttribute('aria-label', tx('buscar'));
    panel.setAttribute('aria-label', tx('elegirObj'));
    bCerrar.setAttribute('aria-label', tx('cerrar'));
    bSel.setAttribute('aria-label', `${tx('objeto')}: ${nombreActual}. ${tx('cambiar')}`);
    selAccion.textContent = tx('cambiar');
    gVista.setAttribute('aria-label', tx('vista'));
    gVideo.setAttribute('aria-label', tx('video'));
    const actual = piezas.find((p) => p.clave === clave);
    if (actual) selNombre.textContent = nombreActual = nombrePieza(actual);
    pintarFiltros();
    if (!panel.hidden) pintarResultados();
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
    if (!guion) bGrabar.textContent = tx('grabar');
    for (const c of [desliz, bApart, bRayos, estilo, formato, bSel]) c.disabled = !!guion;
    if (!guion && !estado.dataset.fijo) estado.textContent = tx('destino').replace('{f}', `object-${clave}-${formato.value}.webm`);
    if (!guion) bGrabar.title = tx('grabarT');
    tPista.textContent = tx('pista');
    if (partes.length) pintarChips();
    pintarMats();
  };

  // ── Interaction ──
  const elegirPieza = (k: string) => {
    cerrarPanel();
    if (k === clave) return;
    estado.textContent = tx('cargando');
    // Let the status paint before the (synchronous) build.
    setTimeout(() => {
      cargar(k);
      delete estado.dataset.fijo;
      estado.textContent = tx('destino').replace('{f}', `object-${clave}-${formato.value}.webm`);
    }, 30);
  };
  const botonPieza = (p: Pieza3d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'obj-pk-item';
    b.setAttribute('aria-current', String(p.clave === clave));
    const n = document.createElement('span');
    n.textContent = nombrePieza(p);
    b.append(n);
    b.addEventListener('click', () => elegirPieza(p.clave));
    return b;
  };
  function pintarFiltros() {
    filtros.setAttribute('aria-label', tx('objeto'));
    filtros.replaceChildren(...([['', tx('familiaTodas')], ['militar', tx('familiaMil')], ['civil', tx('familiaCiv')]] as const).map(([f, t]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.setAttribute('aria-pressed', String(familiaFiltro === f));
      b.addEventListener('click', () => {
        familiaFiltro = f;
        pintarFiltros();
        pintarResultados();
      });
      return b;
    }));
  }
  const MAX = 1000;
  function pintarResultados() {
    const q = buscar.value.trim();
    const encontrados = (q ? buscarPiezas({texto: q}) : piezas).filter((p) => p.familia !== 'monumento' && (!familiaFiltro || p.familia === familiaFiltro));
    destacados.hidden = !!q;
    if (!q) {
      const t = document.createElement('span');
      t.className = 'obj-etiqueta';
      t.textContent = tx('destacados');
      const dest = [...DESTACADOS, ...['m1-abrams', 'f-16', 'f-35', 'portaaviones-nimitz', 'starship', 'shinkansen']].map((k) => piezas.find((p) => p.clave === k || p.clave.startsWith(k))).filter((p): p is Pieza3d => !!p && (!familiaFiltro || p.familia === familiaFiltro));
      destacados.replaceChildren(t, ...[...new Set(dest)].slice(0, 6).map(botonPieza));
    }
    resumen.textContent = encontrados.length ? `${encontrados.length} ${tx('resultados')}${encontrados.length > MAX ? ' · ' + tx('masDe').replace('{n}', String(MAX)) : ''}` : tx('sinResultados');
    const grupos = new Map<string, Pieza3d[]>();
    for (const p of encontrados.slice(0, MAX)) {
      const g = (es() ? p.grupo : p.grupo_en ?? p.grupo) || '—';
      grupos.set(g, [...(grupos.get(g) ?? []), p]);
    }
    resultados.replaceChildren(...[...grupos].map(([g, ps]) => {
      const sec = document.createElement('section');
      const h = document.createElement('h3');
      h.textContent = `${g} · ${ps.length}`;
      const l = document.createElement('div');
      l.className = 'obj-pk-items';
      l.append(...ps.map(botonPieza));
      sec.append(h, l);
      return sec;
    }));
  }
  const abrirPanel = () => {
    panel.hidden = false;
    bSel.setAttribute('aria-expanded', 'true');
    buscar.value = '';
    pintarFiltros();
    pintarResultados();
    buscar.focus();
  };
  function cerrarPanel(volver = true) {
    if (panel.hidden) return;
    panel.hidden = true;
    bSel.setAttribute('aria-expanded', 'false');
    if (volver) bSel.focus();
  }
  bSel.addEventListener('click', () => (panel.hidden ? abrirPanel() : cerrarPanel()));
  bCerrar.addEventListener('click', () => cerrarPanel());
  let tBuscar = 0;
  buscar.addEventListener('input', () => {
    clearTimeout(tBuscar);
    tBuscar = window.setTimeout(pintarResultados, 120);
  });
  buscar.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const primero = panel.querySelector<HTMLButtonElement>('.obj-pk-lista .obj-pk-item');
      if (primero) primero.click();
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      panel.querySelector<HTMLButtonElement>('.obj-pk-lista .obj-pk-item')?.focus();
      e.preventDefault();
    }
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cerrarPanel();
      e.stopPropagation();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !selWrap.contains(e.target as Node)) cerrarPanel(false);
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
  formato.addEventListener('change', () => {
    tam();
    delete estado.dataset.fijo;
    estado.textContent = tx('destino').replace('{f}', `object-${clave}-${formato.value}.webm`);
  });
  const ray = new THREE.Raycaster();
  renderer.domElement.addEventListener('click', (ev) => {
    if (guion) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camara);
    const hit = ray.intersectObjects(partes.filter((p) => p.m.visible).map((p) => p.m), false)[0];
    elegida = hit ? partes.find((p) => p.m === hit.object) ?? null : null;
    conjuntoElegido = null;
    pintarMats();
  });

  // ── Recording: a fixed 10 s sequence, the same every time, at the chosen format's own size ──
  // 0–1.5 s assembled · 1.5–3.5 apart · 4.5–7.5 X-ray · 8–10 reassemble, while the camera turns 0.35 rad/s from the
  // default three-quarter view. The output is 1920×1080 (16:9) or 1080×1920 (9:16 Reel), not the on-screen size; the
  // camera is placed so the whole object, exploded included, fits the frame in both. What is shown is recorded as
  // shown: the style, the chosen or isolated assembly, X-ray if it is on, and the Fig card in the Anatomy line.
  const nombreVideo = () => `object-${clave}-${formato.value}.webm`;
  const salida = document.createElement('canvas');
  const terminar = (blob: Blob | null, antes: {rayos: boolean; apart: number; pos: THREE.Vector3; target: THREE.Vector3}, error = false) => {
    guion = null;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    tam();
    rayos = antes.rayos;
    ponerApart(antes.apart);
    desliz.value = String(apart);
    encuadrar();
    orbita.target.copy(antes.target);
    camara.position.copy(antes.pos);
    camara.updateProjectionMatrix();
    avance.ocultar();
    bGrabar.classList.remove('grabando');
    bGrabar.removeAttribute('aria-busy');
    bGrabar.textContent = tx('grabar');
    bGrabar.title = tx('grabarT');
    estado.dataset.fijo = '1';
    if (blob) {
      descargar(blob, nombreVideo());
      raiz.dataset.ultimoVideo = String(blob.size);
      estado.textContent = tx('guardado').replace('{f}', nombreVideo()).replace('{mb}', (blob.size / 1e6).toLocaleString(es() ? 'es-ES' : 'en-US', {maximumFractionDigits: 1}));
    } else estado.textContent = tx(error ? 'fallo' : 'cancelada');
    pintarMats();
    avisar();
  };
  bGrabar.addEventListener('click', () => {
    if (guion) {
      guion.cancelar();
      return;
    }
    if (!objeto || !partes.length) return;
    const [W, H] = TAM_FORMATO[formato.value as Formato];
    const antes = {rayos, apart, pos: camara.position.clone(), target: orbita.target.clone()};
    anim = null;
    // Frame: the real vertices of what is visible, assembled and fully apart, projected from every angle of the turn.
    // The camera keeps its distance; the picture is then zoomed and centred (a 2D transform of the projection) so the
    // object fills the frame as much as the whole sequence allows, with a 6 % safety margin: nothing is ever cut off.
    const visibles = partes.filter((p) => p.m.visible);
    const caja = new THREE.Box3();
    const puntos: THREE.Vector3[] = [];
    const nv = visibles.reduce((t, p) => t + (p.m.geometry.getAttribute('position')?.count ?? 0), 0);
    const cada = Math.max(1, Math.ceil(nv / 20000));
    for (const v of [0, 1]) {
      ponerApart(v);
      objeto.updateMatrixWorld(true);
      for (const p of visibles) {
        const pos = p.m.geometry.getAttribute('position');
        if (!pos) continue;
        // Every vertex of small parts; of big ones a sample plus their six extreme vertices.
        const paso = pos.count < 64 ? 1 : cada;
        for (let i = 0; i < pos.count; i += paso) {
          const w = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(p.m.matrixWorld);
          puntos.push(w);
          caja.expandByPoint(w);
        }
        if (paso > 1) {
          for (const eje of ['x', 'y', 'z'] as const)
            for (const lado of ['min', 'max'] as const) {
              let mejor = 0;
              let val = lado === 'min' ? Infinity : -Infinity;
              for (let i = 0; i < pos.count; i++) {
                const c = eje === 'x' ? pos.getX(i) : eje === 'y' ? pos.getY(i) : pos.getZ(i);
                if (lado === 'min' ? c < val : c > val) [val, mejor] = [c, i];
              }
              puntos.push(new THREE.Vector3().fromBufferAttribute(pos, mejor).applyMatrix4(p.m.matrixWorld));
            }
        }
      }
    }
    const centro = caja.getCenter(new THREE.Vector3());
    const r = caja.getSize(new THREE.Vector3()).length() / 2 || radio;
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    camara.aspect = W / H;
    // Long, flat objects (a carrier, a train) seen broadside from 30° are a thin strip: from higher up (≈ 48°) the deck
    // gives them height, so the frame is filled more without cutting anything (the zoom below still fits every vertex).
    const tam3 = caja.getSize(new THREE.Vector3());
    const plano = tam3.y < 0.25 * Math.max(tam3.x, tam3.z);
    const alturaCam = plano ? 1.55 : 0.82;
    const haciaCamara = (s: number) => {
      const giro = Math.PI / 4 + s * 0.35;
      return new THREE.Vector3(Math.sin(giro) * Math.SQRT2, alturaCam, Math.cos(giro) * Math.SQRT2).normalize();
    };
    // Room the Fig card's corners need (top and bottom lines of text), in normalised device units.
    const [mx, my] = lineal() ? [1 - (2 * 40 * Math.min(W, H)) / 450 / W, 1 - (2 * 52 * Math.min(W, H)) / 450 / H] : [1, 1];
    const d = r / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2) * Math.min(1, camara.aspect));
    camara.near = Math.max(1e-3, d - r * 1.5);
    camara.far = d + r * 3;
    camara.updateProjectionMatrix();
    // Per instant of the sequence (every other frame): where the parts are then (assembled ↔ apart is linear in
    // ease(apart)), projected from the camera of that instant. The centre is smoothed, the zoom is the smallest that fits
    // within ±0.4 s and then averaged over ±0.2 s: a gentle dolly that never lets a vertex leave the 6 % margin.
    const aparte = (s: number) => (s < 1.5 ? 0 : s < 3.5 ? (s - 1.5) / 2 : s < 8 ? 1 : Math.max(0, 1 - (s - 8) / 2));
    const mitad = puntos.length / 2;
    const PASO = 2 / 30;
    const N = Math.round(DURACION / PASO) + 1;
    const proy: {x: Float32Array; y: Float32Array}[] = [];
    const cxs: number[] = [];
    const cys: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const s = i * PASO;
      camara.position.copy(centro).addScaledVector(haciaCamara(s), d);
      camara.lookAt(centro);
      camara.updateMatrixWorld(true);
      const e = ease(aparte(s));
      const xs = new Float32Array(mitad);
      const ys = new Float32Array(mitad);
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let j = 0; j < mitad; j++) {
        v.copy(puntos[j]).lerp(puntos[j + mitad], e).project(camara);
        xs[j] = v.x;
        ys[j] = v.y;
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
      }
      proy.push({x: xs, y: ys});
      cxs.push((x0 + x1) / 2);
      cys.push((y0 + y1) / 2);
    }
    const media = (a: number[], r: number) => a.map((_, i) => {
      let t = 0;
      let n = 0;
      for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++, n++) t += a[k];
      return t / n;
    });
    const ccx = media(cxs, 8);
    const ccy = media(cys, 8);
    const ajuste = proy.map(({x, y}, i) => {
      let ex = 0;
      let ey = 0;
      for (let j = 0; j < x.length; j++) {
        ex = Math.max(ex, Math.abs(x[j] - ccx[i]));
        ey = Math.max(ey, Math.abs(y[j] - ccy[i]));
      }
      return 0.94 * Math.min(mx / Math.max(1e-6, ex), my / Math.max(1e-6, ey));
    });
    const minimo = ajuste.map((_, i) => Math.min(...ajuste.slice(Math.max(0, i - 6), i + 7)));
    const zooms = media(minimo, 3);
    const enS = (a: number[], s: number) => {
      const f = Math.min(N - 1, Math.max(0, s / PASO));
      const i = Math.floor(f);
      const j = Math.min(N - 1, i + 1);
      return a[i] + (a[j] - a[i]) * (f - i);
    };
    const encuadreEn = (s: number) => {
      camara.updateProjectionMatrix();
      const z = enS(zooms, s);
      camara.projectionMatrix.premultiply(new THREE.Matrix4().set(z, 0, 0, -z * enS(ccx, s), 0, z, 0, -z * enS(ccy, s), 0, 0, 1, 0, 0, 0, 0, 1));
      camara.projectionMatrixInverse.copy(camara.projectionMatrix).invert();
    };
    salida.width = W;
    salida.height = H;
    const ctx = salida.getContext('2d')!;
    const conRayos = rayos;
    const dibujar = (s: number) => {
      encuadreEn(s);
      camara.position.copy(centro).addScaledVector(haciaCamara(s), d);
      camara.lookAt(centro);
      ponerApart(aparte(s));
      const xr = conRayos || (s > 4.5 && s < 7.5);
      if (xr !== rayos) {
        rayos = xr;
        pintarMats();
      }
      renderer.render(escena, camara);
      ctx.drawImage(renderer.domElement, 0, 0, W, H);
      if (lineal()) dibujarTarjeta(ctx, W, H, {fig: tFig.textContent ?? '', titulo: nombreActual.toUpperCase(), dato: lectura()});
    };
    avance.empezar(DURACION * 30, es());
    delete estado.dataset.fijo;
    estado.textContent = tx('grabandoA').replace('{f}', nombreVideo()).replace('{w}', String(W)).replace('{h}', String(H));
    bGrabar.classList.add('grabando');
    bGrabar.setAttribute('aria-busy', 'true');
    bGrabar.textContent = tx('cancelar').replace('{s}', '0');
    bGrabar.title = tx('cancelarT');
    const g = grabarLienzo(salida, DURACION, 30, dibujar, (f) => {
      avance.pintar(f, DURACION * 30, es());
      desliz.value = String(apart);
      bGrabar.textContent = tx('cancelar').replace('{s}', String(Math.floor(f * 100)));
    });
    guion = g;
    pintarMats();
    g.hecho.then((blob) => terminar(blob, antes), (e) => {
      console.error('[grabar]', e);
      terminar(null, antes, true);
    });
  });

  let fuera = false;
  const bucle = (ahora: number) => {
    // The viewer is kept while another mode of the tab is shown (src/anatomia.ts): keep the loop alive, draw nothing,
    // and pick up again (with a fresh size) when it is put back.
    requestAnimationFrame(bucle);
    // Off screen (another mode, or another tab of the app: the layer is hidden but stays in the page) nothing is drawn,
    // so a hidden viewer never keeps the GPU busy (with software WebGL every frame costs the whole page). Never while recording.
    if (!raiz.isConnected || (!guion && (document.hidden || raiz.getClientRects().length === 0))) {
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
    // While recording, the recorder draws every frame itself (grabar-lienzo.ts): the loop keeps out of the way.
    if (guion) return;
    orbita.update();
    renderer.render(escena, camara);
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
    cargar(inicial.clave);
  }
  requestAnimationFrame(bucle);
  // For scripts and tests: load a piece by key, read the parts.
  Object.assign(raiz, {cargarClave: cargar, partesVisor: () => partes.map((p) => ({nombre: p.nombre, conjunto: p.conjunto}))});
  return {
    cargar: (k) => (k === clave ? true : cargar(k)),
    clave: () => clave,
    controles: {desliz: sep, apart: bApart, rayos: bRayos, estilo, formato, grabar: bGrabar, progreso, estado},
    conjuntos: () => conjuntos.map((c) => {
      const t = nom(c);
      return {id: c, nombre: t.charAt(0).toUpperCase() + t.slice(1), n: partes.filter((p) => p.conjunto === c).length};
    }),
    partes: () => partes.length,
    conjunto: () => conjuntoElegido,
    elegirConjunto: (c) => {
      if (guion) return;
      conjuntoElegido = c;
      elegida = null;
      pintarMats();
    },
    aislar: (si) => {
      if (guion) return;
      aislado = si;
      pintarMats();
    },
    grabando: () => !!guion,
    alCambiar: (f) => oyentes.push(f),
  };
};
