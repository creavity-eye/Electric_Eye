// Ferrocarriles históricos: locomotoras, coches, vía e infraestructura de su época, con medidas y referencia visual citadas.
//
// Reglas (docs/APRENDIZAJES.md, «Ferrocarriles de época»):
//  · Cada pieza lleva su PERIODO [desde, hasta] (años en que existió con ese aspecto). Un proyecto de un año fuera de ese
//    periodo no puede usarla: lo comprueba scripts/prueba-ferrocarriles.mjs sobre los escenarios y el chat lo respeta
//    (campo `periodo` del catálogo).
//  · Cada pieza lleva `fuente` (de qué salen las medidas) y `referencia` (foto o lámina de Wikimedia Commons con su
//    licencia, guardada en docs/img/ref-ferrocarriles/ y puesta al lado en la hoja docs/img/ferrocarriles-piezas.jpg).
//    Sin fuente no hay pieza: la prueba falla.
//  · Medidas: las de la fuente donde la fuente las da (diámetro de ruedas, caldera, vanos); el resto, proporción medida sobre
//    la referencia (lo dice `fuente`).
// Ejes como el resto del catálogo: x = derecha, y = adelante, z = arriba, z = 0 el carril / el suelo; se normaliza a largo 1.
// Rendimiento: toda la geometría de una pieza se funde por material (una malla por material, ~6–10 draw calls por pieza).
import * as THREE from 'three';
import {mergeGeometries} from './fusion3d';

type V3 = [number, number, number];

export type Referencia = {archivo: string; commons: string; licencia: string; autor: string};
export type PiezaFerro = {
  nombre: string;
  nombre_en: string;
  /** Años en que la pieza existió con este aspecto (incluidos). 9999 = sigue en pie hoy. */
  periodo: [number, number];
  tipo: 'locomotora' | 'coche' | 'vagon' | 'via' | 'puente' | 'tunel' | 'trinchera' | 'estacion';
  pais: string;
  /** [largo, ancho, alto] reales (m) del modelo. */
  metros: [number, number, number];
  /** De dónde salen las medidas (y qué es proporción medida sobre la referencia). */
  fuente: string;
  /** `fuente` in English (same numbers, names and citations). */
  fuente_en: string;
  url_fuente: string;
  referencia: Referencia;
  /** Se repite a lo largo de una línea (vía, terraplén): el escenario la coloca en serie (aLoLargo). */
  serie?: boolean;
  sinonimos?: string[];
  crear: () => THREE.Group;
};

// ── Texturas pintadas una vez ─────────────────────────────────────────────────────────────
const texturas = new Map<string, THREE.CanvasTexture>();
const azar = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const lienzo = (clave: string, w: number, h: number, rep: [number, number], pintar: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const k = `${clave}|${rep}`;
  let t = texturas.get(k);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    pintar(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
    t.anisotropy = 8;
    texturas.set(k, t);
  }
  return t;
};
const ruido = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, semilla: number) => {
  const r = azar(semilla);
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : 255;
    c.fillStyle = `rgba(${v},${v},${v},${r() * a})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4);
  }
};
/** Hierro (fundición o forjado): gris negro con cascarilla y óxido leve. */
const texHierro = () => lienzo('hierro', 256, 256, [2, 2], (c, w, h) => {
  c.fillStyle = '#7E7E7E';
  c.fillRect(0, 0, w, h);
  ruido(c, w, h, 5000, 0.18, 3);
  const r = azar(9);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = `rgba(120,60,30,${0.05 + r() * 0.08})`;
    c.beginPath();
    c.arc(r() * w, r() * h, 3 + r() * 12, 0, 7);
    c.fill();
  }
});
/** Duelas de madera de la caldera (forro de listones con barniz): vetas a lo largo. */
const texDuelas = () => lienzo('duelas', 256, 256, [1, 1], (c, w, h) => {
  const r = azar(5);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = 150 + r() * 50;
    c.fillStyle = `rgb(${t},${t * 0.62},${t * 0.33})`;
    c.fillRect(0, (i * h) / n, w, h / n);
    c.strokeStyle = 'rgba(40,20,5,0.45)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, (i * h) / n);
    c.lineTo(w, (i * h) / n);
    c.stroke();
    for (let k = 0; k < 6; k++) {
      c.strokeStyle = `rgba(70,35,10,${0.12 + r() * 0.15})`;
      c.beginPath();
      const y = ((i + r()) * h) / n;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + r() * 3, w * 0.6, y - r() * 3, w, y);
      c.stroke();
    }
  }
});
/** Tablas de madera (bastidores, ténder, coches): tablas a lo ancho con juntas. */
const texTablas = () => lienzo('tablas', 256, 256, [1, 1], (c, w, h) => {
  const r = azar(21);
  for (let i = 0; i < 8; i++) {
    const t = 200 + r() * 40;
    c.fillStyle = `rgb(${t},${t},${t})`;
    c.fillRect((i * w) / 8, 0, w / 8, h);
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.fillRect((i * w) / 8, 0, 2, h);
    for (let k = 0; k < 5; k++) {
      c.fillStyle = `rgba(60,40,20,${0.08 + r() * 0.1})`;
      c.fillRect((i * w) / 8 + r() * (w / 8), 0, 1, h);
    }
  }
});
/** Sillería (piedra labrada): hiladas regulares con juntas de mortero, sillares de tono variado. */
const texSilleria = (base: [number, number, number], semilla = 31) => lienzo(`silleria${base}${semilla}`, 512, 512, [1, 1], (c, w, h) => {
  const r = azar(semilla);
  c.fillStyle = '#B9B2A3';
  c.fillRect(0, 0, w, h);
  const filas = 8;
  for (let f = 0; f < filas; f++) {
    let x = f % 2 ? -w / 8 : 0;
    while (x < w) {
      const lw = w / 5 + r() * (w / 6);
      const k = 0.85 + r() * 0.25;
      c.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`;
      c.fillRect(x + 3, (f * h) / filas + 3, lw - 6, h / filas - 6);
      x += lw;
    }
  }
  ruido(c, w, h, 14000, 0.12, semilla + 1);
});
/** Ladrillo inglés (hiladas alternas de soga y tizón), rojo de la época. */
const texLadrillo = () => lienzo('ladrillo', 512, 512, [1, 1], (c, w, h) => {
  const r = azar(41);
  c.fillStyle = '#9C8F80';
  c.fillRect(0, 0, w, h);
  const filas = 24;
  for (let f = 0; f < filas; f++) {
    const lw = f % 2 ? w / 16 : w / 8;
    for (let x = f % 2 ? -lw / 2 : 0; x < w; x += lw) {
      const k = 0.8 + r() * 0.35;
      c.fillStyle = `rgb(${150 * k},${68 * k},${48 * k})`;
      c.fillRect(x + 1.5, (f * h) / filas + 1.5, lw - 3, h / filas - 3);
    }
  }
  ruido(c, w, h, 9000, 0.1, 43);
});
/** Roca arenisca roja tallada (Olive Mount, Liverpool): estratos horizontales y marcas de barreno. */
const texArenisca = () => lienzo('arenisca', 512, 512, [1, 1], (c, w, h) => {
  const r = azar(51);
  // Estratos de grosor irregular, manchas de musgo y hollín (la trinchera de la foto es arenisca oscurecida).
  for (let y = 0; y < h; ) {
    const e = 6 + r() * 26;
    const k = 0.7 + r() * 0.35;
    c.fillStyle = `rgb(${128 * k},${96 * k},${78 * k})`;
    c.fillRect(0, y, w, e);
    y += e;
  }
  for (let i = 0; i < 90; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(70,80,40,${0.1 + r() * 0.2})` : `rgba(30,25,20,${0.1 + r() * 0.2})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 10 + r() * 50, 4 + r() * 18, 0, 0, 7);
    c.fill();
  }
  for (let i = 0; i < 60; i++) {
    c.strokeStyle = 'rgba(60,25,15,0.35)';
    c.lineWidth = 2;
    const x = r() * w;
    c.beginPath();
    c.moveTo(x, r() * h);
    c.lineTo(x + (r() - 0.5) * 6, r() * h);
    c.stroke();
  }
  ruido(c, w, h, 12000, 0.12, 53);
});
/** Balasto de piedra machacada / tierra apisonada. */
const texBalasto = () => lienzo('balasto', 256, 256, [4, 4], (c, w, h) => {
  c.fillStyle = '#8A8274';
  c.fillRect(0, 0, w, h);
  const r = azar(61);
  for (let i = 0; i < 2600; i++) {
    const k = 0.6 + r() * 0.6;
    c.fillStyle = `rgb(${130 * k},${124 * k},${112 * k})`;
    c.beginPath();
    c.arc(r() * w, r() * h, 1 + r() * 2.6, 0, 7);
    c.fill();
  }
});
const texHierba = () => lienzo('hierba', 256, 256, [6, 6], (c, w, h) => {
  c.fillStyle = '#6F7D4A';
  c.fillRect(0, 0, w, h);
  ruido(c, w, h, 9000, 0.2, 71);
});

// ── Materiales (PBR) ──────────────────────────────────────────────────────────────────────
const mats = new Map<string, THREE.Material>();
const mat = (k: string, f: () => THREE.Material) => {
  let m = mats.get(k);
  if (!m) mats.set(k, (m = f()));
  return m;
};
export const M = {
  hierro: () => mat('hierro', () => new THREE.MeshStandardMaterial({color: '#2B2B2C', map: texHierro(), bumpMap: texHierro(), bumpScale: 0.6, roughness: 0.62, metalness: 0.7})),
  hierroClaro: () => mat('hierroClaro', () => new THREE.MeshStandardMaterial({color: '#4A4A4C', map: texHierro(), roughness: 0.5, metalness: 0.55})),
  laton: () => mat('laton', () => new THREE.MeshStandardMaterial({color: '#C9A247', roughness: 0.28, metalness: 1})),
  cobre: () => mat('cobre', () => new THREE.MeshStandardMaterial({color: '#B8653A', roughness: 0.32, metalness: 1})),
  duelas: () => mat('duelas', () => new THREE.MeshPhysicalMaterial({map: texDuelas(), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2})),
  pintura: (color: string, rug = 0.42) => mat(`p${color}${rug}`, () => new THREE.MeshPhysicalMaterial({color, roughness: rug, metalness: 0.1,
    clearcoat: 0.5, clearcoatRoughness: 0.25})),
  madera: (color: string) => mat(`m${color}`, () => new THREE.MeshStandardMaterial({color, map: texTablas(), bumpMap: texTablas(), bumpScale: 1, roughness: 0.78})),
  silleria: (base: [number, number, number], semilla = 31) => mat(`s${base}${semilla}`, () => new THREE.MeshStandardMaterial({map: texSilleria(base, semilla),
    bumpMap: texSilleria(base, semilla), bumpScale: 2.5, roughness: 0.92})),
  ladrillo: () => mat('ladrillo', () => new THREE.MeshStandardMaterial({map: texLadrillo(), bumpMap: texLadrillo(), bumpScale: 2.5, roughness: 0.9})),
  arenisca: () => mat('arenisca', () => new THREE.MeshStandardMaterial({map: texArenisca(), bumpMap: texArenisca(), bumpScale: 4, roughness: 0.95})),
  balasto: () => mat('balasto', () => new THREE.MeshStandardMaterial({map: texBalasto(), roughness: 1})),
  hierba: () => mat('hierba', () => new THREE.MeshStandardMaterial({map: texHierba(), roughness: 1})),
  carbon: () => mat('carbon', () => new THREE.MeshStandardMaterial({color: '#141414', roughness: 0.55, metalness: 0.2})),
  cristal: () => mat('cristal', () => new THREE.MeshPhysicalMaterial({color: '#25323A', roughness: 0.05, metalness: 0.2, clearcoat: 1})),
  tejado: () => mat('tejado', () => new THREE.MeshStandardMaterial({color: '#4D5359', roughness: 0.7, metalness: 0.1})),
};

// ── Constructor: geometrías acumuladas por material y fundidas al final ───────────────────
/** Objects tab: runs a part-builder helper with a naming context (tender, chimney, bogie…) on the Pieza. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const enCtx = <F extends (p: Pieza, ...a: any[]) => unknown>(c: string, f: F): F => ((p: Pieza, ...a: unknown[]) => {
  const prev = p.ctx;
  // Inside a tender, its wheels and bogies still belong to the tender.
  p.ctx = prev === 'tender' ? prev : c;
  try {
    return f(p, ...a);
  } finally {
    p.ctx = prev;
  }
}) as F;
type Etq = {k: string; c: string | null; s: string | null; r: number; eje: string; p?: string};
/** Assembly names recorded with `parte()`/`enParte()` (English) → Spanish: one dictionary for the 3D viewer and «Anatomía exacta». */
export const CONJUNTOS_ES: Record<string, string> = {
  Frame: 'Bastidor', 'Driving wheels': 'Ruedas motrices', 'Trailing wheels': 'Ruedas traseras', Boiler: 'Caldera', Firebox: 'Hogar', Smokebox: 'Caja de humos',
  Chimney: 'Chimenea', 'Cylinders and rods': 'Cilindros y bielas', Pipes: 'Tuberías', Tender: 'Ténder', 'Balloon stack': 'Chimenea de globo', Headlamp: 'Farol',
  'Domes and bell': 'Domos y campana', Cab: 'Cabina', Cylinders: 'Cilindros', Rods: 'Bielas', 'Leading truck': 'Bogie delantero', Cowcatcher: 'Quitavacas',
  'Buffer beam': 'Testero', Bogies: 'Bogies', Pantograph: 'Pantógrafo', Body: 'Cuerpo', Wheels: 'Ruedas', 'Rods and rails': 'Bielas y barandillas',
  Piers: 'Pilas', Imposts: 'Impostas', 'Arch rings': 'Roscas de los arcos', 'Spandrel walls': 'Tímpanos',
  'Deck and parapets': 'Tablero y pretiles', Abutments: 'Estribos', 'Flood arches': 'Arcos de alivio', River: 'Río',
  'Tier 1 (lowest)': 'Piso 1 (el más bajo)', 'Tier 2': 'Piso 2', 'Tier 3': 'Piso 3', 'Tier 4 (top)': 'Piso 4 (arriba)', 'Central double arch': 'Gran arco central doble',
  'East rock face': 'Pared de roca este', 'West rock face': 'Pared de roca oeste', 'Top edge and scrub': 'Borde superior y matorral', 'Ballast and track': 'Balasto y vía',
  // Technical objects (src/objetos-tecnicos.ts).
  'Vessel shell': 'Virola de la vasija', 'Lower head and lower plenum': 'Fondo inferior y pleno inferior', 'Closure head': 'Tapa de la vasija',
  'CRDM nozzles': 'Manguitos de los mecanismos de barras (CRDM)', 'Inlet nozzles': 'Toberas de entrada', 'Outlet nozzles': 'Toberas de salida',
  'Core barrel': 'Barrilete del núcleo', 'Fuel assemblies': 'Elementos combustibles', 'Control rods (RCCA)': 'Barras de control (RCCA)',
  'Upper internals': 'Internos superiores', 'Lower core support plate': 'Placa soporte inferior del núcleo',
  PCB: 'Placa de circuito (PCB)', 'GPU die': 'Die de la GPU', 'GPU package substrate': 'Sustrato del encapsulado', 'GDDR6 memory': 'Memoria GDDR6',
  VRM: 'Regulación de tensión (VRM)', 'PCIe edge connector': 'Conector PCIe', 'Power connectors': 'Conectores de alimentación',
  'Display outputs and bracket': 'Salidas de vídeo y escuadra', 'Vapour chamber and fins': 'Cámara de vapor y aletas', 'Shroud and fans': 'Carcasa y ventiladores',
  Backplate: 'Placa trasera', Head: 'Cabeza', Neck: 'Cuello', 'Torso and battery': 'Torso y batería', Arms: 'Brazos', Hands: 'Manos', Hips: 'Cadera',
  Legs: 'Piernas', Feet: 'Pies', Actuators: 'Actuadores',
  'Super Heavy booster': 'Propulsor Super Heavy', 'Starship spacecraft': 'Nave Starship', 'Raptor engines': 'motores Raptor',
  // Catalogue pieces tagged with enConjunto (src/fusion3d.ts): M1A2 Abrams, F-16 Block 70, Arleigh Burke Flight IIA.
  Hull: 'Casco', Turret: 'Torre', Tracks: 'Orugas', 'Road wheels, drive sprocket and idler': 'Ruedas de rodaje, rueda motriz y tensora',
  'Side skirts with ARAT reactive armour (TUSK)': 'Faldones con blindaje reactivo ARAT (TUSK)', 'Side skirts': 'Faldones',
  "Driver's hatch and periscopes": 'Escotilla y periscopios del conductor', 'AGT1500 engine deck and exhaust': 'Cubierta del motor AGT1500 y escape',
  'Smoke grenade launchers': 'Lanzagranadas de humo', "Gunner's primary sight (GPS)": 'Visor principal del tirador (GPS)',
  "Commander's independent thermal viewer (CITV)": 'Visor térmico independiente del jefe (CITV)',
  "Commander's hatch and remote weapon station": 'Escotilla del jefe y estación de armas remota',
  "Loader's hatch and M240 machine gun": 'Escotilla del cargador y ametralladora M240', 'Turret bustle rack and stowage': 'Cesta trasera de la torre y carga',
  'Radio antennas': 'Antenas de radio', 'M256 120 mm gun': 'Cañón M256 de 120 mm', Flag: 'Bandera',
  'Fuselage and nose radome': 'Fuselaje y radomo del morro', 'Ventral engine air intake': 'Toma de aire ventral del motor', Wing: 'Ala',
  'Horizontal stabilators': 'Estabilizadores horizontales (stabilators)', 'Vertical tail': 'Deriva (cola vertical)',
  'Drag-chute fairing': 'Carenado del paracaídas de frenado', 'Ventral fins': 'Aletas ventrales', 'F110-GE-129 engine nozzle': 'Tobera del motor F110-GE-129',
  'Engine nozzle': 'Tobera del motor', 'Cockpit canopy': 'Cabina y cúpula', 'Nose pitot boom': 'Sonda pitot del morro',
  'Dorsal avionics spine': 'Joroba dorsal de aviónica', 'Conformal fuel tanks': 'Depósitos conformes', 'Wingtip missiles': 'Misiles de punta de ala',
  '370-gallon external fuel tanks and pylons': 'Depósitos externos de 370 galones y pilones', 'Navigation lights': 'Luces de navegación',
  'National insignia': 'Insignias nacionales',
  'Mk 45 5-inch gun': 'Cañón Mk 45 de 5 pulgadas', 'Mk 41 VLS (forward)': 'VLS Mk 41 (proa)', 'Mk 41 VLS (aft)': 'VLS Mk 41 (popa)',
  'Phalanx CIWS (forward)': 'CIWS Phalanx (proa)', 'Phalanx CIWS (aft)': 'CIWS Phalanx (popa)',
  'Forward superstructure and bridge': 'Superestructura de proa y puente', 'AN/SPY-1D radar faces': 'Paneles del radar AN/SPY-1D',
  'Lattice mast': 'Mástil de celosía', 'Hull number': 'Número de casco', 'Funnels (uptakes)': 'Chimeneas', 'Midships deckhouse': 'Caseta central',
  'Harpoon launchers (Mk 141)': 'Lanzadores Harpoon (Mk 141)', 'RHIBs and davits': 'Lanchas RHIB y pescantes',
  'Twin helicopter hangar': 'Hangar doble de helicópteros', 'Flight deck': 'Cubierta de vuelo', 'Ensign and stern light': 'Pabellón y luz de popa',
  // F-35, Patriot (M903 + AN/MPQ-65), Cúpula de Hierro (lanzador y EL/M-2084) y USS Gerald R. Ford (CVN-78).
  Fuselage: 'Fuselaje', 'Diverterless supersonic inlets (DSI)': 'Tomas de aire supersónicas sin desviador (DSI)',
  'Twin canted vertical tails': 'Derivas dobles inclinadas', 'Cockpit canopy and ejection seat': 'Cúpula de la cabina y asiento eyectable',
  'AN/AAQ-40 EOTS (electro-optical targeting system)': 'AN/AAQ-40 EOTS (sistema electroóptico de designación de blancos)',
  'Angle-of-attack probes': 'Sondas de ángulo de ataque', 'Weapons-bay door seams and formation lights': 'Juntas de las compuertas de la bodega de armas y luces de formación',
  'F135 engine nozzle': 'Tobera del motor F135', 'Afterburner plume': 'Llama de la poscombustión', 'Landing gear': 'Tren de aterrizaje',
  'M983 HEMTT tractor': 'Tractora M983 HEMTT', 'M860 semi-trailer': 'Semirremolque M860', 'Launcher generator set (15 kW)': 'Grupo electrógeno del lanzador (15 kW)',
  'Launcher turntable': 'Plataforma giratoria del lanzador', 'Elevation beams and rams': 'Vigas y cilindros de elevación',
  'PAC-3 missile canisters (4 × 4 missiles)': 'Contenedores de misiles PAC-3 (4 × 4 misiles)', 'Outrigger jacks': 'Gatos estabilizadores',
  'Equipment shelter': 'Caseta de equipo', 'Antenna pedestal': 'Pedestal de la antena',
  'AN/MPQ-65 antenna array (main, IFF and sidelobe cancellers)': 'Antena del AN/MPQ-65 (principal, IFF y canceladores de lóbulos laterales)',
  'Trailer chassis, axles and wheels': 'Chasis, ejes y ruedas del remolque', 'Towbar, hitch ring and jockey wheel': 'Lanza, anilla de enganche y rueda jockey',
  'Outrigger stabilisers': 'Estabilizadores', 'Electronics cabinet and generator': 'Armario de electrónica y generador',
  'Interceptor container (20 Tamir cells)': 'Contenedor de interceptores (20 celdas Tamir)', 'Elevation trunnion and hydraulic cylinders': 'Muñón de elevación y cilindros hidráulicos',
  Cables: 'Cables', '6 × 6 truck chassis and wheels': 'Chasis y ruedas del camión 6 × 6', Turntable: 'Plato giratorio', 'EL/M-2084 AESA antenna': 'Antena AESA del EL/M-2084',
  'Flight deck (angled deck, EMALS catapult tracks, aircraft elevators)': 'Cubierta de vuelo (pista en ángulo, catapultas EMALS, ascensores de aviones)',
  'Hawse pipe': 'Escobén', Island: 'Isla', 'Dual Band Radar faces (AN/SPY-3 and AN/SPY-4)': 'Caras del radar de doble banda (AN/SPY-3 y AN/SPY-4)',
  'Mast and radome': 'Mástil y radomo', 'Exhaust uptakes': 'Bocas de humos', 'RAM launchers (Mk 49)': 'Lanzadores RAM (Mk 49)', 'Phalanx CIWS': 'CIWS Phalanx',
  'F/A-18E/F Super Hornets': 'F/A-18E/F Super Hornet', 'F-35C Lightning II': 'F-35C Lightning II', 'SH-60 Seahawk helicopters': 'Helicópteros SH-60 Seahawk', Ensign: 'Pabellón',
};
/** Assembly of a recorded part when it has no `parte()`: same rule as assemblyOf in src/anatomy-exact/figura.mjs. */
const CTX_CONJUNTO: Record<string, string> = {tender: 'Tender', chimney: 'Chimney', 'buffer beam': 'Buffer beam', bogie: 'Bogies', wheelset: 'Bogies',
  pantograph: 'Pantograph', driving: 'Driving wheels', gangway: 'Body'};
/** «Anatomy exact» (src/anatomy-exact/): one primitive as the builder laid it down, so it can be redrawn with the Anatomy kit. */
export type PrimitivaAnat = {
  /** What the primitive is: a tag set by the builder (rueda, barra, torno, anillo, sector) or the Three.js geometry type. */
  forma: Record<string, unknown> & {tipo: string};
  /** Local → piece matrix (column-major, metres). */
  m: number[];
  /** Material key (see `mat`), e.g. «hierro», «laton», «p#D9A821…». */
  mat: string;
  /** Named assembly set with `parte()`; empty when the builder did not name it. */
  parte: string;
  /** Naming context of the Objects viewer (`enCtx`: tender, chimney, buffer beam, bogie…), the fallback assembly. */
  ctx: string;
};
export type GrabacionAnat = {prims: PrimitivaAnat[]; curva: number};

/**
 * «Anatomy exact»: what an untagged geometry is, from the geometry itself. An ExtrudeGeometry keeps its outline, holes and
 * depth plus the transform the helper applied after building it (solved from four of its vertices against a fresh copy);
 * a PlaneGeometry bent into a height field (rock faces, valley floors) keeps its grid of vertices, decimated to ≤ 32 × 32.
 */
const formaAnat = (g: THREE.BufferGeometry): PrimitivaAnat['forma'] | null => {
  const p = (g as THREE.BufferGeometry & {parameters?: Record<string, unknown>}).parameters ?? {};
  if (g.type === 'ExtrudeGeometry') {
    const opc = (p.options ?? {}) as {depth?: number; curveSegments?: number; bevelEnabled?: boolean};
    const formas = (Array.isArray(p.shapes) ? p.shapes : [p.shapes]) as THREE.Shape[];
    if (formas.length !== 1 || opc.bevelEnabled) return null;
    const crudo = new THREE.ExtrudeGeometry(formas[0], opc);
    const a = crudo.attributes.position as THREE.BufferAttribute;
    const b = (g.index ? g.toNonIndexed() : g).attributes.position as THREE.BufferAttribute;
    if (a.count !== b.count) return null;
    // Four vertices that span a tetrahedron, then pre = B · A⁻¹ (homogeneous).
    const v = (at: THREE.BufferAttribute, i: number) => new THREE.Vector3().fromBufferAttribute(at, i);
    const elegidos = [0];
    for (let i = 1; i < a.count && elegidos.length < 4; i++) {
      const q = v(a, i);
      const ps = elegidos.map((k) => v(a, k));
      if (ps.length === 1 && q.distanceTo(ps[0]) > 1e-4) elegidos.push(i);
      else if (ps.length === 2 && new THREE.Vector3().crossVectors(ps[1].clone().sub(ps[0]), q.clone().sub(ps[0])).length() > 1e-6) elegidos.push(i);
      else if (ps.length === 3) {
        const n = new THREE.Vector3().crossVectors(ps[1].clone().sub(ps[0]), ps[2].clone().sub(ps[0]));
        if (Math.abs(n.dot(q.clone().sub(ps[0]))) > 1e-7) elegidos.push(i);
      }
    }
    if (elegidos.length < 4) return null;
    const hom = (at: THREE.BufferAttribute) => {
      const e = elegidos.flatMap((i) => [...v(at, i).toArray(), 1]);
      return new THREE.Matrix4().set(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], e[3], e[7], e[11], e[15]);
    };
    const pre = hom(b).multiply(hom(a).invert());
    const pts = formas[0].extractPoints(opc.curveSegments ?? 12);
    const xy = (l: THREE.Vector2[]) => l.map((q) => [q.x, q.y]);
    return {tipo: 'extruido', contorno: xy(pts.shape), agujeros: pts.holes.map(xy), prof: opc.depth ?? 1, pre: pre.elements.slice()};
  }
  if (g.type === 'PlaneGeometry') {
    const nx = ((p.widthSegments as number) ?? 1) + 1;
    const ny = ((p.heightSegments as number) ?? 1) + 1;
    const pos = g.attributes.position as THREE.BufferAttribute;
    if (pos.count !== nx * ny) return null;
    const paso = (n: number) => Math.max(1, Math.ceil((n - 1) / 31));
    const cols = (n: number) => {
      const out: number[] = [];
      for (let i = 0; i < n; i += paso(n)) out.push(i);
      if (out[out.length - 1] !== n - 1) out.push(n - 1);
      return out;
    };
    const ix = cols(nx);
    const iy = cols(ny);
    const filas = iy.map((j) => ix.map((i) => new THREE.Vector3().fromBufferAttribute(pos, j * nx + i).toArray()));
    return {tipo: 'rejilla', filas};
  }
  return null;
};

/** «Anatomy exact»: a convex polyhedron as its flat faces (coplanar triangles joined, corners in turning order). */
const poliedroAnat = (g: THREE.BufferGeometry): PrimitivaAnat['forma'] => {
  const pos = (g.index ? g.toNonIndexed() : g).attributes.position as THREE.BufferAttribute;
  const caras: {n: THREE.Vector3; d: number; pts: THREE.Vector3[]}[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k));
    const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const d = n.dot(a);
    let cara = caras.find((f) => f.n.dot(n) > 0.9999 && Math.abs(f.d - d) < 1e-5);
    if (!cara) caras.push((cara = {n, d, pts: []}));
    for (const q of [a, b, c]) if (!cara.pts.some((x) => x.distanceTo(q) < 1e-6)) cara.pts.push(q);
  }
  return {tipo: 'poliedro', caras: caras.map(({n, pts}) => {
    const o = pts.reduce((s, q) => s.add(q), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    const u = pts[0].clone().sub(o).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    return pts.map((q) => ({q, t: Math.atan2(q.clone().sub(o).dot(v), q.clone().sub(o).dot(u))})).sort((x, y) => x.t - y.t).map(({q}) => q.toArray());
  })};
};
export class Pieza {
  porMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** Recording for «Anatomy exact»: on while `grabarPrimitivas` builds a piece. */
  static grabacion: GrabacionAnat | null = null;
  private mudo = 0;
  private parteActual = '';
  /** Names the assembly the next primitives belong to (boiler, cab, wheels…): used only by «Anatomy exact». */
  parte(nombre: string) {
    this.parteActual = nombre;
    return this;
  }
  /** Runs `f` with the primitives named as assembly `nombre`, then goes back to the assembly before. */
  enParte<R>(nombre: string, f: () => R): R {
    const antes = this.parteActual;
    this.parteActual = nombre;
    try {
      return f();
    } finally {
      this.parteActual = antes;
    }
  }
  private grabar(forma: PrimitivaAnat['forma'], m: THREE.Material, matriz: THREE.Matrix4) {
    if (!Pieza.grabacion || this.mudo) return;
    const mat = [...mats].find(([, v]) => v === m)?.[0] ?? '';
    Pieza.grabacion.prims.push({forma, m: matriz.elements.slice(), mat, parte: this.parteActual, ctx: this.ctx ?? ''});
  }
  /** Objects tab: what is being built right now (helper context, outer method, sub-part) so each geometry gets a name. */
  ctx: string | null = null;
  sub: string | null = null;
  private et: Etq | null = null;
  private con<T>(k: string, r: number, eje: string, f: () => T): T {
    if (this.et) return f();
    this.et = {k, c: this.ctx, s: this.sub, r, eje, p: this.parteActual};
    try {
      return f();
    } finally {
      this.et = null;
    }
  }
  add(m: THREE.Material, g: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    const matriz = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'ZYX')),
      new THREE.Vector3(1, 1, 1));
    if (Pieza.grabacion && !this.mudo) {
      const p = (g as THREE.BufferGeometry & {parameters?: Record<string, unknown>}).parameters ?? {};
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      this.grabar((g.userData.anat as PrimitivaAnat['forma']) ?? formaAnat(g) ?? {tipo: g.type, ...p, caja: [bb.min.toArray(), bb.max.toArray()]}, m, matriz);
    }
    g = g.index ? g.toNonIndexed() : g;
    if (Pieza.sinFusion) g.userData.etq = this.et ? {...this.et} : {k: 'add', c: this.ctx, s: this.sub, r: 0, eje: '', p: this.parteActual};
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(matriz);
    const l = this.porMat.get(m) ?? [];
    l.push(g);
    this.porMat.set(m, l);
    return this;
  }
  /** Caja [ancho x, largo y, alto z] con su centro. Las UV escalan con el tamaño (textura a escala real, 1 rep ≈ `uvM` m). */
  caja(m: THREE.Material, w: number, l: number, h: number, c: V3, rot: V3 = [0, 0, 0], uvM = 0) {
    const g = new THREE.BoxGeometry(w, l, h);
    if (uvM) escalarUV(g, w, l, h, uvM);
    return this.con('caja', 0, '', () => this.add(m, g, c, rot));
  }
  /** Cilindro de eje y (caldera, ejes de rueda giran a x con rot). */
  cil(m: THREE.Material, r: number, largo: number, c: V3, eje: 'x' | 'y' | 'z' = 'y', seg = 28, r2 = r) {
    const g = new THREE.CylinderGeometry(r2, r, largo, seg, 1);
    const rot: V3 = eje === 'y' ? [0, 0, 0] : eje === 'x' ? [0, 0, -Math.PI / 2] : [Math.PI / 2, 0, 0];
    return this.con('cil', Math.max(r, r2), eje, () => this.add(m, g, c, rot));
  }
  /** Barra recta entre dos puntos (bielas, varillas, barandillas). */
  barra(m: THREE.Material, a: V3, b: V3, r: number, seg = 8) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    g.userData.anat = {tipo: 'barra', a, b, r};
    return this.con('barra', r, '', () => this.add(m, g, va.add(vb).multiplyScalar(0.5).toArray() as V3));
  }
  /** Torno: perfil [radio, altura] alrededor de z (chimeneas, cúpulas, campanas). */
  torno(m: THREE.Material, perfil: [number, number][], c: V3, seg = 28) {
    const g = new THREE.LatheGeometry(perfil.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    g.rotateX(Math.PI / 2);
    g.userData.anat = {tipo: 'torno', perfil};
    return this.con('torno', 0, '', () => this.add(m, g, c));
  }
  /** Remaches en fila (semiesferas pequeñas): dan escala y textura de chapa remachada. */
  remaches(m: THREE.Material, a: V3, b: V3, n: number, r = 0.018): this {
    if (!this.et) return this.con('remaches', r, '', () => this.remaches(m, a, b, n, r));
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      this.add(m, new THREE.SphereGeometry(r, 6, 4), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
    return this;
  }
  /** Rueda de radios con llanta, pestaña, cubo y contrapeso opcional; plano yz, en x = lado. */
  rueda(cuerpo: THREE.Material, llanta: THREE.Material, r: number, c: V3, radios = 12, ancho = 0.12, pestana = true): this {
    if (!this.et) return this.con('rueda', r, 'x', () => this.rueda(cuerpo, llanta, r, c, radios, ancho, pestana));
    const [x, y, z] = c;
    const s = Math.sign(x) || 1;
    // «Anatomy exact» draws the whole wheel as one part (tyre, flange, rim, hub and spokes).
    this.grabar({tipo: 'rueda', r, c, radios, ancho, pestana}, cuerpo, new THREE.Matrix4());
    this.mudo++;
    const et = this.et;
    // Llanta (aro de rodadura) y pestaña hacia dentro.
    et.s = 'tyre';
    this.add(llanta, anillo(r, r * 0.88, ancho), [x, y, z]);
    et.s = 'flange';
    if (pestana) this.add(llanta, anillo(r * 1.07, r * 0.95, 0.025), [x - s * ancho * 0.45, y, z]);
    et.s = 'wheel rim';
    this.add(cuerpo, anillo(r * 0.88, r * 0.8, ancho * 0.7), [x, y, z]);
    et.s = 'hub';
    this.cil(cuerpo, r * 0.16, ancho * 1.3, [x, y, z], 'x', 16);
    et.s = 'spoke';
    for (let i = 0; i < radios; i++) {
      const a = (i / radios) * Math.PI * 2;
      this.barra(cuerpo, [x, y + Math.cos(a) * r * 0.14, z + Math.sin(a) * r * 0.14], [x, y + Math.cos(a) * r * 0.82, z + Math.sin(a) * r * 0.82],
        Math.max(0.012, r * 0.032), 6);
    }
    this.mudo--;
    return this;
  }
  /** `curva`: radio (m) de la planta curva; dobla la pieza a lo largo de y (viaducto Thomas). */
  /** Objects tab (src/objetos3d.ts): one mesh per part instead of one per material, so the piece can be taken apart. */
  static sinFusion = false;
  grupo(largo: number, datos: Record<string, unknown> = {}, curva = 0) {
    if (Pieza.grabacion) Pieza.grabacion.curva = curva;
    const g = new THREE.Group();
    const lotes: [THREE.Material, THREE.BufferGeometry[]][] = Pieza.sinFusion
      ? [...this.porMat].flatMap(([m, gs]) => gs.map((x) => [m, [x]] as [THREE.Material, THREE.BufferGeometry[]]))
      : [...this.porMat];
    for (const [m, gs] of lotes) {
      const geo = gs.length === 1 ? gs[0] : mergeGeometries(gs)!;
      if (curva) {
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const t = y / curva;
          pos.setXY(i, (curva + x) * Math.cos(t) - curva, (curva + x) * Math.sin(t));
        }
        geo.computeVertexNormals();
      }
      // Oclusión por vértice: la parte baja de la pieza y las caras que miran al suelo, más oscuras (recovecos, bajos).
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      const col = new Float32Array(pos.count * 3);
      const alto = Math.max(1e-6, bb.max.z - bb.min.z);
      for (let i = 0; i < pos.count; i++) {
        let f = 0.55 + 0.45 * Math.sqrt((pos.getZ(i) - bb.min.z) / alto);
        if (nor && nor.getZ(i) < -0.5) f *= 0.7;
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = f;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      (m as THREE.MeshStandardMaterial).vertexColors = true;
      const malla = new THREE.Mesh(geo, m);
      malla.castShadow = malla.receiveShadow = true;
      g.add(malla);
    }
    if (Pieza.sinFusion) nombrarPartes(g.children as THREE.Mesh[]);
    const n = new THREE.Group();
    g.scale.setScalar(1 / largo);
    n.add(g);
    Object.assign(n.userData, {civil: true, largoReal: largo}, datos);
    return n;
  }
}
/**
 * Objects tab: names every part of a railway piece (mesh.name = part, userData.conjunto = assembly), like Anatomy's
 * Raptor assemblies: boiler, firebox, chimney & dome, cab, frame, driving wheels, carrying wheels, rods & valve gear,
 * tender (bogies, pantograph and body on modern trains; structure on bridges and stations). English keys; the viewer
 * translates them (src/objetos3d.ts).
 */
const nombrarPartes = (mallas: THREE.Mesh[]) => {
  const info = mallas.map((m) => {
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox!;
    return {m, e: (m.geometry.userData.etq ?? {k: 'add', c: null, s: null, r: 0, eje: ''}) as Etq, bb, c: bb.getCenter(new THREE.Vector3()), t: bb.getSize(new THREE.Vector3())};
  });
  const conParte = info.some((x) => !!x.e.p);
  const motor = (x: (typeof info)[number]) => x.e.c !== 'tender' && x.e.c !== 'bogie' && x.e.c !== 'wheelset';
  const rMax = Math.max(0, ...info.filter((x) => x.e.k === 'rueda' && motor(x)).map((x) => x.e.r));
  const caldera = new THREE.Box3();
  for (const x of info) if (x.e.k === 'cil' && x.e.eje === 'y' && !x.e.c && x.e.r >= 0.3 && x.t.y > 0.6) caldera.union(x.bb);
  const hayCaldera = !caldera.isEmpty();
  const vapor = hayCaldera || rMax > 0;
  const bajo = (x: (typeof info)[number]) => x.bb.max.z <= Math.max(rMax * 1.5, 0.6) + 0.15;
  for (const x of info) {
    const {k, c, s, r, eje} = x.e;
    let a = vapor ? 'boiler' : 'structure';
    let n = 'fitting';
    if (c === 'tender') {
      a = 'tender';
      n = k === 'rueda' ? (s === 'spoke' ? 'tender wheel spoke' : 'tender wheel') : k === 'cil' ? 'water tank' : k === 'barra' ? 'tender rail' : 'tender body';
    } else if (c === 'bogie' || c === 'wheelset') {
      a = 'bogies';
      n = c === 'wheelset' ? 'wheelset' : k === 'caja' ? 'bogie frame' : k === 'barra' ? 'damper' : 'spring & axle box';
    } else if (c === 'pantograph') [a, n] = ['pantograph', 'pantograph arm'];
    else if (c === 'gangway') [a, n] = ['body', 'gangway'];
    else if (c === 'buffer beam') [a, n] = ['frame', 'buffer beam'];
    else if (c === 'driving' || k === 'rueda') {
      a = c === 'driving' || r >= rMax * 0.75 ? 'driving wheels' : 'carrying wheels';
      n = s ?? 'wheel';
      // Well behind the boiler and firebox: the wheels of a tender built inline (Mallard, A4…).
      if (a === 'carrying wheels' && hayCaldera && x.c.y < caldera.min.y - 2.5) [a, n] = ['tender', s === 'spoke' ? 'tender wheel spoke' : 'tender wheel'];
    } else if (c === 'chimney') [a, n] = ['chimney & dome', k === 'torno' ? 'chimney cap' : 'chimney stack'];
    else if (!vapor) {
      a = k === 'add' ? 'body' : 'structure';
      n = k === 'add' ? 'body shell' : k === 'caja' ? (x.t.z > Math.max(x.t.x, x.t.y) ? 'pier' : 'block') : k === 'cil' ? 'column' : k === 'barra' ? 'beam' : k === 'torno' ? 'turned piece' : 'span';
    } else if (k === 'remaches') n = 'rivet';
    else if (k === 'cil' && eje === 'y' && r >= 0.3) n = x.t.y < 0.12 ? 'boiler band' : 'boiler barrel';
    else if (k === 'torno') {
      if (hayCaldera && x.bb.min.z >= caldera.max.z - 0.3) [a, n] = ['chimney & dome', 'dome'];
      else [a, n] = hayCaldera && x.c.y < caldera.min.y ? ['firebox', 'firebox crown'] : ['boiler', 'fitting'];
    } else if (k === 'barra') {
      if (r >= 0.08) [a, n] = ['rods & valve gear', 'cylinder'];
      else if (bajo(x) || x.bb.min.z < rMax * 1.6) [a, n] = ['rods & valve gear', 'connecting rod'];
      else n = 'steam pipe';
    } else if (k === 'cil' && eje === 'x') [a, n] = bajo(x) ? ['frame', 'axle'] : ['boiler', 'fitting'];
    else if (k === 'cil') {
      if (hayCaldera && x.bb.min.z >= caldera.max.z - 0.2) [a, n] = ['chimney & dome', 'safety valve'];
      else [a, n] = x.e.r >= 0.08 && bajo(x) ? ['rods & valve gear', 'cylinder'] : ['boiler', 'fitting'];
    } else if (k === 'caja') {
      if (bajo(x) && x.bb.max.z < (hayCaldera ? caldera.min.z + 0.1 : 9)) [a, n] = ['frame', x.t.y > 1.2 ? 'frame member' : 'frame plate'];
      else if (hayCaldera && x.bb.min.z > caldera.max.z + 0.5 && x.t.z < 0.6 && x.c.y > caldera.min.y) [a, n] = ['chimney & dome', 'chimney crown'];
      else if (hayCaldera && x.c.y < caldera.min.y) [a, n] = x.bb.max.z > caldera.max.z + 0.15 ? ['cab', 'cab'] : ['firebox', 'firebox'];
      else if (hayCaldera && x.c.y > caldera.max.y - 0.15) [a, n] = ['boiler', 'smokebox'];
      else if (hayCaldera && x.bb.max.z > caldera.max.z + 0.3) [a, n] = ['cab', 'cab'];
      else n = bajo(x) ? 'running board' : 'boiler cladding';
      if (n === 'running board') a = 'frame';
    } else if (k === 'add') [a, n] = rMax > 0 && !hayCaldera ? ['body', 'body shell'] : ['boiler', 'fitting'];
    // Pieces with recorded assemblies (Rocket, The General…): those names win, exactly as «Anatomía exacta» groups them.
    if (conParte) a = x.e.p || (c && CTX_CONJUNTO[c]) || (k === 'rueda' || k === 'sector' ? 'Wheels' : k === 'barra' ? 'Rods and rails' : 'Body');
    x.m.name = n;
    x.m.userData.parte = n;
    x.m.userData.conjunto = a;
  }
};
const anillo = (rExt: number, rInt: number, ancho: number) => {
  const forma = new THREE.Shape();
  forma.absarc(0, 0, rExt, 0, Math.PI * 2, false);
  const hueco = new THREE.Path();
  hueco.absarc(0, 0, rInt, 0, Math.PI * 2, true);
  forma.holes.push(hueco);
  const g = new THREE.ExtrudeGeometry(forma, {depth: ancho, bevelEnabled: false, curveSegments: 32});
  g.translate(0, 0, -ancho / 2);
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  g.userData.anat = {tipo: 'anillo', rExt, rInt, ancho};
  return g;
};
/** UV de una caja a escala real (1 repetición cada `m` metros) para que ladrillo y sillería tengan su tamaño. */
const escalarUV = (g: THREE.BoxGeometry, w: number, l: number, h: number, m: number) => {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const caras: [number, number][] = [[l, h], [l, h], [w, h], [w, h], [w, l], [w, l]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, (uv.getX(i) * caras[f][0]) / m, (uv.getY(i) * caras[f][1]) / m);
  }
};
/** Arco de medio punto (o rebajado) extruido: intradós de un puente o viaducto, con su dovelaje. */
const bovedaAbierta = (luz: number, flecha: number, grosor: number, ancho: number) => {
  const forma = new THREE.Shape();
  const n = 24;
  forma.moveTo(-luz / 2 - grosor, 0);
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI;
    forma.lineTo(Math.cos(a) * (luz / 2 + grosor), Math.sin(a) * (flecha + grosor));
  }
  forma.lineTo(luz / 2, 0);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    forma.lineTo(Math.cos(a) * (luz / 2), Math.sin(a) * flecha);
  }
  forma.lineTo(-luz / 2 - grosor, 0);
  const g = new THREE.ExtrudeGeometry(forma, {depth: ancho, bevelEnabled: false, curveSegments: 4});
  g.translate(0, 0, -ancho / 2);
  // Forma en el plano (y, z): x de la forma → y, y de la forma → z, profundidad → x.
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  return g;
};
/** Tímpano (muro sobre un arco): rectángulo con el hueco del arco, plano (y, z). */
const timpano = (luz: number, flecha: number, alto: number, grosor: number, ancho = luz) => {
  // Muro de `ancho` (vano + pila) con el hueco del arco de `luz` centrado: llena las enjutas sobre las pilas.
  const forma = new THREE.Shape();
  forma.moveTo(-ancho / 2, 0);
  if (ancho > luz) forma.lineTo(-luz / 2, 0);
  for (let i = 1; i < 24; i++) {
    const a = Math.PI - (i / 24) * Math.PI;
    forma.lineTo(Math.cos(a) * (luz / 2), Math.sin(a) * flecha);
  }
  forma.lineTo(luz / 2, 0);
  if (ancho > luz) forma.lineTo(ancho / 2, 0);
  forma.lineTo(ancho / 2, alto);
  forma.lineTo(-ancho / 2, alto);
  const g = new THREE.ExtrudeGeometry(forma, {depth: grosor, bevelEnabled: false});
  g.translate(0, 0, -grosor / 2);
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
  return g;
};

// ── Piezas comunes de locomotora ───────────────────────────────────────────────────────────
/** Chimenea de época: fuste con corona (torno). */
const chimenea = enCtx('chimney', (p: Pieza, m: THREE.Material, c: V3, r: number, alto: number, corona: THREE.Material = m, campana = false) => {
  p.cil(m, r, alto, [c[0], c[1], c[2] + alto / 2], 'z', 24);
  p.torno(corona, campana ? [[r, 0], [r * 1.6, r * 1.6], [r * 1.7, r * 2.2], [r * 1.5, r * 2.3]] : [[r, 0], [r * 1.35, r * 0.4], [r * 1.35, r * 0.9], [r * 1.1, r * 1.0]],
    [c[0], c[1], c[2] + alto]);
});
/** Ténder de época de madera con depósito de agua (tonel o caja) y carbón. */
const tender = enCtx('tender', (p: Pieza, y0: number, largo: number, ancho: number, rueda: number, madera: THREE.Material, tonel: boolean, ruedaMat = M.hierro()) => {
  const zb = rueda + 0.05;
  p.caja(madera, ancho, largo, 0.18, [0, y0, zb + 0.09]);
  for (const s of [-1, 1]) {
    p.caja(madera, 0.06, largo, 0.5, [s * (ancho / 2 - 0.03), y0, zb + 0.43]);
    for (const e of [-1, 1]) p.rueda(ruedaMat, M.hierroClaro(), rueda, [s * 0.78, y0 + e * largo * 0.3, rueda], 10);
    p.caja(M.hierro(), 0.05, largo * 0.95, 0.12, [s * (ancho / 2 + 0.02), y0, rueda]);
  }
  for (const e of [-1, 1]) p.caja(madera, ancho, 0.06, 0.5, [0, y0 + e * (largo / 2 - 0.03), zb + 0.43]);
  p.caja(M.carbon(), ancho - 0.2, largo * 0.45, 0.3, [0, y0 + largo * 0.22, zb + 0.4]);
  if (tonel) {
    p.cil(M.madera('#8A6236'), 0.42, largo * 0.42, [0, y0 - largo * 0.22, zb + 0.62], 'y', 24, 0.42);
    for (const t of [-0.4, -0.13, 0.13, 0.4]) p.cil(M.hierro(), 0.435, 0.03, [0, y0 - largo * 0.22 + t * largo * 0.42, zb + 0.62], 'y', 24);
  } else p.caja(madera, ancho - 0.2, largo * 0.42, 0.55, [0, y0 - largo * 0.22, zb + 0.5]);
});
/** Placa/rótulo de latón en la caldera (solo forma: sin texto, el nombre va en la cartela). */
const placa = (p: Pieza, c: V3, l: number) => p.caja(M.laton(), 0.02, l, 0.1, c);

// ══ LOCOMOTORAS ═══════════════════════════════════════════════════════════════════════════

/**
 * Locomotora de Trevithick para Penydarren (1804). Una sola rueda motriz de engranajes, cilindro horizontal metido en la
 * caldera, gran volante a un lado y la biela larga por delante. Rodaba sobre placas de fundición en «L» (tranvía de
 * placas), sin pestaña. Proporciones medidas sobre la réplica del NRM (foto de referencia), ±10 %.
 */
const penydarren = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.53;
  // Bastidor y ruedas lisas (sin pestaña: la guía la da la placa).
  p.caja(h, 1.5, 3.2, 0.14, [0, 0, rr + 0.12]);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), rr, [s * 0.72, e * 0.85, rr], 8, 0.12, false);
  // Caldera de fundición con el retorno de humos (chimenea en el mismo extremo que la puerta del hogar).
  p.cil(h, 0.68, 2.0, [0, 0, 1.38], 'y', 28);
  p.cil(h, 0.7, 0.06, [0, -1.0, 1.38], 'y', 28).cil(h, 0.7, 0.06, [0, 1.0, 1.38], 'y', 28);
  p.remaches(M.hierroClaro(), [-0.69, -0.95, 1.38], [-0.69, 0.95, 1.38], 14, 0.02);
  p.remaches(M.hierroClaro(), [0.69, -0.95, 1.38], [0.69, 0.95, 1.38], 14, 0.02);
  chimenea(p, h, [0.25, -1.05, 1.5], 0.15, 2.3);
  // Cilindro horizontal (sale por delante de la caldera) con cruceta y guías largas.
  p.cil(h, 0.16, 0.6, [-0.2, 1.15, 1.75], 'y');
  for (const s of [-1, 1]) p.barra(h, [-0.2 + s * 0.12, 1.4, 1.9], [-0.2 + s * 0.12, 3.0, 1.9], 0.025);
  p.caja(h, 0.34, 0.12, 0.12, [-0.2, 2.7, 1.9]);
  // Volante (gran rueda de radios) a la derecha y engranajes que llevan la fuerza a las ruedas.
  p.rueda(h, h, 1.15, [0.95, -0.15, 1.55], 8, 0.08, false);
  p.barra(h, [-0.2, 2.7, 1.9], [0.88, -0.15 + 0.6, 1.55 + 0.3], 0.04);
  for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), 0.55, [-0.85, e * 0.85, rr + 0.05], 6, 0.07, false);
  p.rueda(h, M.hierroClaro(), 0.42, [-0.85, 0, 1.0], 6, 0.07, false);
  // Puerta del hogar y plataforma del fogonero.
  p.caja(h, 0.32, 0.04, 0.32, [-0.2, -1.04, 1.25]);
  return p.grupo(4.8, {tipo: 'locomotora'});
};

/**
 * Puffing Billy (Wylam, William Hedley, 1813–14). Dos cilindros verticales a los lados de la caldera, balancines
 * («saltamontes») por encima y engranajes a las ruedas. Ruedas de 39 in (0,99 m) según el Science Museum; resto,
 * proporción sobre la fotografía de referencia (dominio público).
 */
const puffingBilly = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.495;
  p.caja(M.madera('#5B4632'), 1.7, 3.6, 0.25, [0, 0, rr + 0.25]);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), rr, [s * 0.74, e * 1.05, rr], 10);
  p.cil(h, 0.6, 2.9, [0, 0, 1.42], 'y', 28);
  for (const t of [-1.4, -0.7, 0, 0.7, 1.4]) p.cil(M.hierroClaro(), 0.615, 0.04, [0, t, 1.42], 'y', 28);
  p.cil(h, 0.62, 0.08, [0, 1.45, 1.42], 'y', 28);
  chimenea(p, h, [0, 1.3, 1.9], 0.17, 2.65);
  // Cilindros verticales y balancines con su pivote central sobre la caldera.
  for (const s of [-1, 1]) {
    p.cil(h, 0.17, 0.9, [s * 0.5, -0.7, 2.25], 'z');
    p.cil(M.laton(), 0.19, 0.05, [s * 0.5, -0.7, 2.72], 'z');
    p.barra(h, [s * 0.5, -0.7, 2.7], [s * 0.5, -0.7, 3.25], 0.03);
    p.caja(h, 0.08, 2.0, 0.1, [s * 0.5, 0.2, 3.3]);
    p.barra(h, [s * 0.5, 1.1, 3.3], [s * 0.62, 1.05, rr + 0.1], 0.035);
    p.barra(h, [s * 0.5, 0.2, 3.3], [s * 0.5, 0.2, 1.95], 0.05);
    p.rueda(h, M.hierroClaro(), 0.4, [s * 0.86, 0, rr + 0.05], 6, 0.06, false);
  }
  p.caja(h, 1.3, 0.12, 0.12, [0, 0.2, 3.3]);
  p.caja(h, 0.3, 0.05, 0.3, [0, -1.46, 1.3]);
  return p.grupo(4.9, {tipo: 'locomotora'});
};

/**
 * Locomotion No. 1 (Robert Stephenson & Co., 1825), Stockton–Darlington. 0-4-0 con ruedas de 4 ft (1,22 m), dos
 * cilindros verticales hundidos en la caldera (crucetas altas y bielas a las ruedas), caldera forrada de duelas de madera
 * con aros de latón. Proporciones sobre la foto de referencia (Head of Steam, Darlington).
 */
const locomotion = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.61;
  p.caja(h, 1.55, 3.4, 0.12, [0, 0, rr + 0.2]);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) p.rueda(h, M.hierroClaro(), rr, [s * 0.74, e * 0.78, rr], 14, 0.13);
    p.barra(h, [s * 0.86, -0.78, rr - 0.3], [s * 0.86, 0.78, rr - 0.3], 0.03);
  }
  // Caldera de duelas y aros de latón; frontal de hierro remachado.
  p.cil(M.duelas(), 0.65, 3.0, [0, 0, 1.55], 'y', 32);
  for (const t of [-1.2, -0.6, 0, 0.6, 1.2]) p.cil(M.laton(), 0.665, 0.05, [0, t, 1.55], 'y', 32);
  p.cil(h, 0.67, 0.1, [0, 1.52, 1.55], 'y', 32).cil(h, 0.67, 0.1, [0, -1.52, 1.55], 'y', 32);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    p.add(M.hierroClaro(), new THREE.SphereGeometry(0.02, 6, 4), [Math.cos(a) * 0.62, 1.58, 1.55 + Math.sin(a) * 0.62]);
  }
  chimenea(p, h, [0, 1.25, 2.1], 0.2, 2.0);
  // Cilindros en la caldera, crucetas y bielas largas a las ruedas; barandilla.
  for (const e of [-1, 1]) {
    p.cil(h, 0.18, 0.55, [0, e * 0.62, 2.35], 'z');
    p.barra(h, [0, e * 0.62, 2.6], [0, e * 0.62, 3.2], 0.035);
    p.caja(h, 1.6, 0.1, 0.1, [0, e * 0.62, 3.2]);
    for (const s of [-1, 1]) p.barra(h, [s * 0.8, e * 0.62, 3.2], [s * 0.86, e * 0.78, rr + 0.15], 0.035);
  }
  for (const s of [-1, 1]) p.barra(M.hierroClaro(), [s * 0.55, -1.2, 2.7], [s * 0.55, 1.0, 2.7], 0.02);
  p.cil(M.laton(), 0.08, 0.35, [0.3, -0.3, 2.35], 'z');
  placa(p, [-0.66, 0, 1.55], 0.9);
  return p.grupo(4.0, {tipo: 'locomotora'});
};

/**
 * Rocket (Robert Stephenson & Co., 1829), ganadora de Rainhill. 0-2-2: motrices de 4 ft 8½ in (1,435 m), traseras de
 * 2 ft 6 in (0,76 m); caldera multitubular de 6 ft × 3 ft 4 in (1,83 × 1,02 m) y hogar de cobre aparte; cilindros a ~35°.
 * Colores de la réplica de 1931 del Museum of Science and Industry de Chicago (amarillo, chimenea amarilla, ténder con
 * tonel), que reproduce el aspecto de 1829.
 */
const rocket = () => {
  const p = new Pieza();
  const amarillo = M.pintura('#D9A821', 0.38);
  const h = M.hierro();
  const rM = 0.7175;
  const rT = 0.38;
  // Bastidor bajo; ruedas motrices delanteras de radios de madera (pintadas) y traseras pequeñas.
  for (const s of [-1, 1]) {
    p.parte('Frame').caja(h, 0.08, 3.3, 0.16, [s * 0.62, 0.1, rM]);
    p.parte('Driving wheels').rueda(amarillo, M.hierroClaro(), rM, [s * 0.76, 1.0, rM], 12, 0.12);
    p.parte('Trailing wheels').rueda(amarillo, M.hierroClaro(), rT, [s * 0.72, -1.25, rT], 10, 0.1);
  }
  // Caldera amarilla (1,83 × 1,02 m) con aros, hogar trasero de cobre y caja de humos al frente.
  p.parte('Boiler').cil(amarillo, 0.51, 1.83, [0, 0.35, 1.45], 'y', 32);
  for (const t of [-0.6, 0, 0.6]) p.cil(M.hierro(), 0.52, 0.04, [0, 0.35 + t, 1.45], 'y', 32);
  p.parte('Firebox').caja(M.cobre(), 0.95, 0.75, 1.0, [0, -0.95, 1.25]);
  p.torno(M.cobre(), [[0.48, 0], [0.48, 0.05], [0.3, 0.3], [0, 0.34]], [0, -0.95, 1.75]);
  p.parte('Smokebox').caja(amarillo, 1.0, 0.25, 0.9, [0, 1.38, 1.5]);
  chimenea(p, amarillo, [0, 1.38, 1.9], 0.19, 2.65, amarillo);
  // Corona de pétalos en lo alto de la chimenea, como en la réplica de referencia.
  p.parte('Chimney');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    p.caja(amarillo, 0.06, 0.03, 0.28, [Math.cos(a) * 0.25, 1.38 + Math.sin(a) * 0.25, 1.9 + 2.65 + 0.32], [0, 0, a]);
  }
  // Cilindros inclinados a ambos lados detrás, con bielas a la muñequilla de la rueda motriz.
  for (const s of [-1, 1]) {
    const a: V3 = [s * 0.68, -0.6, 1.75];
    const b: V3 = [s * 0.68, 0.1, 1.2];
    p.parte('Cylinders and rods').barra(h, a, b, 0.11, 16);
    p.barra(M.hierroClaro(), b, [s * 0.86, 1.0 - 0.3, rM + 0.15], 0.035);
    p.parte('Pipes').barra(M.cobre(), [s * 0.3, -0.7, 1.9], [s * 0.3, 1.2, 1.95], 0.025);
  }
  p.parte('Firebox').cil(M.laton(), 0.07, 0.35, [0, -0.6, 2.0], 'z');
  p.parte('Tender');
  tender(p, -2.7, 2.2, 1.6, 0.45, M.pintura('#D9A821', 0.55), true);
  return p.grupo(6.6, {tipo: 'locomotora'});
};

/**
 * Planet (Robert Stephenson & Co., 1830), Liverpool–Manchester: primera de cilindros interiores y caja de humos
 * delantera, 2-2-0 con motrices de 5 ft (1,52 m) traseras y portadoras de 3 ft (0,91 m) delanteras. Verde con bastidor
 * exterior de madera y placas de hierro. Caldera verde oscuro y caja de humos negra como la réplica (foto de 2012). Proporciones sobre la réplica del Science and Industry Museum (Mánchester).
 */
const planet = () => {
  const p = new Pieza();
  const verde = M.pintura('#24352A', 0.35);
  const h = M.hierro();
  const rM = 0.76;
  const rP = 0.457;
  for (const s of [-1, 1]) {
    p.caja(M.madera('#6B4A2C'), 0.1, 3.7, 0.3, [s * 0.78, 0.1, rM + 0.1]);
    p.rueda(h, M.hierroClaro(), rM, [s * 0.68, -0.6, rM], 14, 0.13);
    p.rueda(h, M.hierroClaro(), rP, [s * 0.68, 1.3, rP], 10, 0.11);
    p.barra(h, [s * 0.85, -1.3, rM + 0.3], [s * 0.85, 1.8, rM + 0.3], 0.025);
  }
  p.cil(verde, 0.5, 2.1, [0, 0.4, 1.55], 'y', 32);
  for (const t of [-0.8, -0.27, 0.27, 0.8]) p.cil(M.laton(), 0.515, 0.04, [0, 0.4 + t, 1.55], 'y', 32);
  p.caja(h, 1.15, 0.5, 1.15, [0, 1.65, 1.45]);
  chimenea(p, h, [0, 1.65, 2.0], 0.19, 1.7, M.cobre());
  p.caja(verde, 1.05, 0.9, 1.15, [0, -1.05, 1.35]);
  p.torno(M.laton(), [[0.33, 0], [0.33, 0.15], [0.18, 0.42], [0, 0.46]], [0, -1.05, 1.93]);
  p.cil(M.laton(), 0.06, 0.3, [0.25, 0.4, 2.15], 'z');
  // Cilindros interiores bajo la caja de humos: se ven las tapas por delante.
  for (const s of [-1, 1]) p.cil(h, 0.15, 0.6, [s * 0.28, 1.5, 0.75], 'y');
  p.caja(M.madera('#6B4A2C'), 1.7, 0.18, 0.3, [0, 1.95, 0.9]);
  p.caja(h, 1.6, 0.6, 0.05, [0, -1.55, 1.0]);
  return p.grupo(4.4, {tipo: 'locomotora'});
};

/**
 * John Bull (Robert Stephenson & Co., 1831; Camden & Amboy), en el Smithsonian (NMAH). Ruedas motrices de 4 ft 6 in
 * (1,37 m). Tal como se expone: con el avantrén y quitapiedras («pilot») de 1833, cabina de madera, faro, campana,
 * caldera forrada de madera, cúpula y silbato de latón. Proporciones sobre la foto del NMAH (enero de 2009).
 */
/**
 * Ténder del John Bull según la réplica del Smithsonian (foto de referencia): plataforma baja de madera sobre 4 ruedas,
 * barandilla de montantes de hierro, depósito de agua de duelas de madera con aros detrás y la leña apilada delante.
 * Largo ≈ 3,6 m y alturas medidos sobre la foto (±15 %), tomando de escala las motrices de 4 ft 6 in.
 */
const tenderJohnBull = enCtx('tender', (p: Pieza, y0: number) => {
  const mad = M.madera('#6B4A2C');
  const L = 3.6;
  const r = 0.42;
  p.caja(mad, 1.7, L, 0.2, [0, y0, r + 0.42]);
  for (const s of [-1, 1]) {
    p.caja(M.hierro(), 0.1, L, 0.26, [s * 0.8, y0, r + 0.2]);
    for (const e of [-1, 1]) p.rueda(M.hierro(), M.hierroClaro(), r, [s * 0.74, y0 + e * 1.1, r], 10, 0.1);
    for (let k = 0; k <= 6; k++) p.barra(M.hierro(), [s * 0.82, y0 - L / 2 + 0.1 + (k * (L - 0.2)) / 6, r + 0.52], [s * 0.82, y0 - L / 2 + 0.1 + (k * (L - 0.2)) / 6, r + 1.55], 0.022);
    p.barra(M.hierro(), [s * 0.82, y0 - L / 2 + 0.1, r + 1.55], [s * 0.82, y0 + L / 2 - 0.1, r + 1.55], 0.022);
  }
  // Depósito de agua de duelas (dos barricas grandes, una por lado) con sus aros.
  for (const s of [-1, 1]) {
    p.torno(M.madera('#8A5A33'), [[0.36, 0], [0.42, 0.4], [0.36, 0.8]], [s * 0.4, y0 - 1.15, r + 0.52]);
    for (const z of [0.12, 0.4, 0.68]) p.cil(M.hierro(), 0.405 - Math.abs(z - 0.4) * 0.15, 0.04, [s * 0.4, y0 - 1.15, r + 0.52 + z], 'z', 24);
  }
  // Leña: troncos cortos apilados a lo largo.
  const az = azar(17);
  for (let f = 0; f < 4; f++) for (let i = 0; i < 9 - f; i++)
    p.cil(M.madera(az() < 0.5 ? '#7A5534' : '#5E4128'), 0.08, 1.9, [-0.62 + (i + f * 0.5) * 0.155, y0 + 0.45 + (az() - 0.5) * 0.1, r + 0.6 + f * 0.14], 'y', 8);
  p.caja(M.hierro(), 0.3, 0.4, 0.12, [0, y0 + L / 2 + 0.15, r + 0.35]);
});
/**
 * Ténder del DeWitt Clinton según la réplica del Henry Ford (foto de referencia): bastidor de madera pintado de amarillo con
 * el tablero del nombre, dos barricas de agua de pie, techo plano de madera sobre montantes y 4 ruedas de radios algo menores
 * que las motrices. Medidas sobre la foto (±15 %), con las ruedas de 4 ft 6 in de la locomotora como escala.
 */
const tenderDeWitt = enCtx('tender', (p: Pieza, y0: number) => {
  const amar = M.pintura('#D8B95A', 0.6);
  const mad = M.madera('#7A5A36');
  const L = 2.9;
  const r = 0.5;
  p.caja(amar, 1.8, L, 0.42, [0, y0, r + 0.55]);
  p.caja(mad, 1.84, L + 0.04, 0.06, [0, y0, r + 0.79]);
  for (const s of [-1, 1]) {
    p.caja(M.pintura('#E6D79A', 0.6), 0.02, L * 0.7, 0.24, [s * 0.91, y0, r + 0.55]);
    for (const e of [-1, 1]) p.rueda(M.hierro(), M.hierroClaro(), r, [s * 0.8, y0 + e * 0.95, r], 12, 0.1);
    for (const e of [-1, 0, 1]) p.barra(M.hierro(), [s * 0.86, y0 + e * (L / 2 - 0.08), r + 0.82], [s * 0.86, y0 + e * (L / 2 - 0.08), r + 2.35], 0.025);
  }
  p.caja(mad, 2.0, L + 0.2, 0.08, [0, y0, r + 2.4]);
  p.caja(M.pintura('#C9A64A', 0.6), 2.04, L + 0.24, 0.1, [0, y0, r + 2.33]);
  for (const e of [-1, 1]) {
    p.torno(M.madera('#3A332C'), [[0.34, 0], [0.4, 0.45], [0.34, 0.9]], [0, y0 + e * 0.75, r + 0.82]);
    for (const z of [0.12, 0.3, 0.6, 0.78]) p.cil(M.hierro(), 0.39 - Math.abs(z - 0.45) * 0.15, 0.035, [0, y0 + e * 0.75, r + 0.82 + z], 'z', 24);
  }
});

const johnBull = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rM = 0.685;
  for (const s of [-1, 1]) {
    p.caja(h, 0.08, 4.4, 0.2, [s * 0.68, 0.3, rM + 0.15]);
    for (const e of [-0.9, 0.35]) p.rueda(h, M.hierroClaro(), rM, [s * 0.74, e, rM], 14, 0.13);
    p.barra(M.hierroClaro(), [s * 0.88, -0.9, rM - 0.2], [s * 0.88, 0.35, rM - 0.2], 0.03);
  }
  // Avantrén de dos ejes y quitapiedras de barras de madera.
  for (const s of [-1, 1]) for (const e of [1.6, 2.2]) p.rueda(h, M.hierroClaro(), 0.38, [s * 0.7, e, 0.38], 10, 0.1);
  for (let i = 0; i < 9; i++) {
    const x = -0.8 + (i / 8) * 1.6;
    p.barra(M.madera('#7B5A36'), [x, 2.9, 0.75], [x * 0.2, 3.7, 0.1], 0.025);
  }
  p.caja(h, 1.7, 0.12, 0.12, [0, 2.9, 0.78]);
  // Caldera forrada de madera, caja de humos negra, chimenea alta, cúpula y silbato.
  p.cil(M.duelas(), 0.52, 2.4, [0, 0.6, 1.6], 'y', 32);
  for (const t of [-0.9, -0.3, 0.3, 0.9]) p.cil(M.laton(), 0.535, 0.04, [0, 0.6 + t, 1.6], 'y', 32);
  p.cil(h, 0.56, 0.6, [0, 2.05, 1.6], 'y', 32);
  chimenea(p, h, [0, 2.05, 2.1], 0.2, 1.9, h, true);
  p.torno(M.cobre(), [[0.3, 0], [0.3, 0.25], [0.22, 0.48], [0, 0.55]], [0, 0.1, 2.08]);
  p.cil(M.laton(), 0.05, 0.3, [0, -0.3, 2.25], 'z');
  p.torno(M.laton(), [[0, 0], [0.16, 0.02], [0.13, 0.2], [0, 0.22]], [0, 1.3, 2.15]);
  p.caja(M.madera('#8A5A30'), 0.5, 0.45, 0.45, [0, 2.3, 2.45]);
  p.caja(M.laton(), 0.32, 0.04, 0.32, [0, 2.53, 2.45]);
  // Cabina de madera abierta con techo.
  p.caja(h, 1.6, 1.1, 1.0, [0, -0.95, 1.4]);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.barra(M.madera('#7B5A36'), [s * 0.75, -0.95 + e * 0.5, 1.9], [s * 0.75, -0.95 + e * 0.5, 3.05], 0.04);
  p.caja(M.madera('#3E3A35'), 1.8, 1.3, 0.06, [0, -0.95, 3.08]);
  for (const s of [-1, 1]) p.barra(h, [s * 0.75, 1.5, 0.8], [s * 0.75, 0.4, 1.35], 0.1, 14);
  tenderJohnBull(p, -3.95);
  return p.grupo(8.7, {tipo: 'locomotora'});
};

/**
 * DeWitt Clinton (West Point Foundry, 1831), Mohawk & Hudson. 0-4-0 de caldera horizontal y chimenea muy alta, sin
 * cabina. Ruedas de 4 ft 6 in (1,37 m). Proporciones y colores (hierro negro remachado, chimenea ancha, cúpula alta) sobre la
 * réplica del Henry Ford Museum (referencia citada).
 */
const dewittClinton = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.685;
  for (const s of [-1, 1]) {
    p.caja(M.madera('#6E4B2D'), 0.1, 3.3, 0.22, [s * 0.66, 0.05, rr + 0.12]);
    for (const e of [-0.75, 0.75]) p.rueda(h, M.hierroClaro(), rr, [s * 0.76, e, rr], 12, 0.12);
    p.barra(M.hierroClaro(), [s * 0.9, -0.75, rr + 0.2], [s * 0.9, 0.75, rr + 0.2], 0.03);
  }
  p.cil(h, 0.5, 2.3, [0, 0.25, 1.55], 'y', 32);
  for (const t of [-0.8, 0, 0.8]) p.cil(M.laton(), 0.51, 0.04, [0, 0.25 + t, 1.55], 'y', 32);
  p.caja(h, 1.05, 0.7, 1.15, [0, -1.15, 1.35]);
  chimenea(p, h, [0, 1.25, 1.85], 0.28, 2.4);
  // Cúpula alta de hierro remachado (como la réplica) y válvula de latón encima.
  p.torno(h, [[0.3, 0], [0.3, 0.55], [0.22, 0.75], [0, 0.82]], [0, -0.1, 1.95]);
  for (const z of [2.15, 2.4]) p.cil(M.hierroClaro(), 0.305, 0.03, [0, -0.1, z], 'z', 24);
  p.cil(M.laton(), 0.05, 0.25, [0, -0.1, 2.85], 'z');
  for (const s of [-1, 1]) {
    p.barra(h, [s * 0.66, 1.3, 1.25], [s * 0.66, 0.45, 0.95], 0.11, 14);
    p.barra(M.hierroClaro(), [s * 0.66, 0.45, 0.95], [s * 0.9, 0.75 - 0.25, rr], 0.03);
  }
  p.caja(M.madera('#6E4B2D'), 1.4, 0.8, 0.06, [0, -1.25, 0.95]);
  tenderDeWitt(p, -3.25);
  return p.grupo(6.4, {tipo: 'locomotora'});
};

/**
 * Best Friend of Charleston (West Point Foundry, 1830), South Carolina Canal and Rail Road: caldera VERTICAL en forma de
 * botella detrás y cilindros inclinados delante, 0-4-0. Proporciones medidas sobre el alzado de A. Sinclair (1907, dominio
 * público). Color sin fuente fiable: hierro sin pintar.
 */
const bestFriend = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rr = 0.685;
  p.caja(M.madera('#6E4B2D'), 1.5, 3.6, 0.2, [0, 0.1, rr + 0.35]);
  for (const s of [-1, 1]) for (const e of [-0.85, 0.85]) p.rueda(h, M.hierroClaro(), rr, [s * 0.76, e, rr], 12, 0.12);
  p.torno(h, [[0.55, 0], [0.55, 1.3], [0.42, 1.55], [0.25, 1.7], [0.25, 2.8], [0.3, 2.95], [0.27, 3.0]], [0, -1.1, rr + 0.45]);
  for (const t of [0.3, 0.7, 1.1]) p.cil(M.hierroClaro(), 0.565, 0.04, [0, -1.1, rr + 0.45 + t], 'z', 28);
  for (const s of [-1, 1]) {
    p.barra(h, [s * 0.45, 1.6, 1.25], [s * 0.45, 0.9, 1.0], 0.1, 14);
    p.barra(M.hierroClaro(), [s * 0.45, 0.9, 1.0], [s * 0.9, 0.85, rr + 0.25], 0.03);
    p.barra(M.hierroClaro(), [s * 0.9, -0.85, rr], [s * 0.9, 0.85, rr], 0.03);
  }
  p.caja(M.madera('#6E4B2D'), 1.2, 0.8, 0.45, [0, 0.3, 1.25]);
  return p.grupo(4.5, {tipo: 'locomotora'});
};

/**
 * Adler (Robert Stephenson & Co., 1835), Ludwigsbahn Núremberg–Fürth. 2-2-2: motrices de 1 371 mm y portadoras de
 * 914 mm (DB Museum). Colores de la réplica funcional del DB Museum (1935/2007): caja de humos negra, chimenea negra con
 * corona de latón, bastidor y ruedas rojos, costados verdes, cúpula de cobre. Con su ténder de madera.
 */
const adler = () => {
  const p = new Pieza();
  const h = M.hierro();
  const rojo = M.pintura('#B4271E', 0.45);
  const verde = M.pintura('#2E6B3A', 0.4);
  const rM = 0.6855;
  const rP = 0.457;
  for (const s of [-1, 1]) {
    p.caja(rojo, 0.1, 4.0, 0.32, [s * 0.75, 0.6, rM + 0.05]);
    p.rueda(rojo, M.hierroClaro(), rM, [s * 0.66, 0.55, rM], 16, 0.13);
    for (const e of [-0.75, 1.9]) p.rueda(rojo, M.hierroClaro(), rP, [s * 0.66, e, rP], 10, 0.11);
    p.caja(M.laton(), 0.02, 3.6, 0.03, [s * 0.81, 0.6, rM + 0.2]);
  }
  p.cil(verde, 0.52, 2.0, [0, 0.75, 1.5], 'y', 32);
  for (const t of [-0.8, 0, 0.8]) p.cil(M.laton(), 0.535, 0.04, [0, 0.75 + t, 1.5], 'y', 32);
  p.caja(h, 1.2, 0.55, 1.2, [0, 2.0, 1.45]);
  p.cil(h, 0.45, 0.06, [0, 2.29, 1.5], 'y', 32);
  chimenea(p, h, [0, 2.0, 2.05], 0.18, 1.85, M.laton(), true);
  p.caja(verde, 1.1, 0.8, 1.2, [0, -0.6, 1.4]);
  p.torno(M.cobre(), [[0.33, 0], [0.33, 0.25], [0.2, 0.5], [0, 0.55]], [0, -0.6, 2.0]);
  p.torno(M.laton(), [[0.2, 0], [0.2, 0.25], [0.1, 0.4], [0, 0.42]], [0, 1.2, 2.02]);
  p.caja(rojo, 1.8, 0.2, 0.25, [0, 2.62, 0.75]);
  for (const s of [-1, 1]) p.cil(M.laton(), 0.13, 0.12, [s * 0.6, 2.78, 0.75], 'y', 16);
  p.caja(h, 1.6, 0.6, 0.05, [0, -1.25, 1.0]);
  tender(p, -2.65, 2.2, 1.6, 0.457, M.madera('#7B5A36'), false, rojo);
  return p.grupo(7.62, {tipo: 'locomotora'});
};

// ══ COCHES Y VAGONES ═════════════════════════════════════════════════════════════════════

/**
 * Vagón de carbón («chaldron») del Stockton–Darlington: caja de madera troncopiramidal, 4 ruedas, unos 2,7 m de largo.
 * Medidas sobre el chaldron conservado en Beamish (foto de referencia citada).
 */
const chaldron = () => {
  const p = new Pieza();
  const mad = M.madera('#2A2826'); // madera pintada de negro (foto de referencia)
  const rr = 0.45;
  for (const s of [-1, 1]) for (const e of [-0.55, 0.55]) p.rueda(M.hierro(), M.hierroClaro(), rr, [s * 0.66, e, rr], 8, 0.1);
  p.caja(mad, 1.3, 2.0, 0.15, [0, 0, rr + 0.25]);
  // Palanca de freno larga (para bajar por gravedad a los muelles), como el chaldron de Beamish.
  p.barra(M.hierro(), [0.78, -1.1, rr + 0.2], [0.78, 0.9, rr + 1.5], 0.03);
  const g = new THREE.CylinderGeometry(1.0, 0.7, 1.1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.rotateX(Math.PI / 2);
  g.scale(1, 1.35, 1);
  p.add(mad, g, [0, 0, rr + 0.9]);
  p.caja(M.carbon(), 1.25, 1.75, 0.12, [0, 0, rr + 1.42]);
  for (const t of [-0.6, 0, 0.6]) p.caja(M.hierro(), 1.42, 0.05, 0.05, [0, t, rr + 1.4]);
  return p.grupo(2.7, {tipo: 'vagon'});
};

/** Coche del DeWitt Clinton (1831): cajas de diligencia sobre bastidor, como en la réplica del Henry Ford. */
const cocheDiligencia = () => {
  const p = new Pieza();
  const rojo = M.pintura('#C9A55A', 0.45); // caja amarilla como en la réplica del Henry Ford
  const rr = 0.48;
  for (const s of [-1, 1]) for (const e of [-0.7, 0.7]) p.rueda(M.hierro(), M.hierroClaro(), rr, [s * 0.68, e, rr], 12, 0.08);
  p.caja(M.madera('#3A2A1C'), 1.5, 2.6, 0.15, [0, 0, rr + 0.25]);
  const caja = new THREE.CylinderGeometry(1, 0.8, 1, 4, 1);
  caja.rotateY(Math.PI / 4);
  caja.rotateX(Math.PI / 2);
  caja.scale(0.95, 1.55, 1.1);
  p.add(rojo, caja, [0, 0, 1.45]);
  p.caja(M.pintura('#1C1B1A'), 1.5, 2.2, 0.08, [0, 0, 2.03]);
  for (const s of [-1, 1]) p.caja(M.cristal(), 0.02, 0.9, 0.4, [s * 0.72, 0, 1.6]);
  return p.grupo(3.0, {tipo: 'coche'});
};

// ══ VÍA ═══════════════════════════════════════════════════════════════════════════════════

/** Tramo de vía de 6 m sobre balasto, con su carril y su apoyo. */
const via = (tipo: 'placas' | 'vientre-pez' | 'doble-cabeza') => () => {
  const p = new Pieza();
  const L = 6;
  const ancho = tipo === 'placas' ? 1.32 : 1.435; // Penydarren: 4 ft 4 in entre placas
  p.caja(M.balasto(), 3.2, L, 0.25, [0, 0, -0.125]);
  p.caja(M.hierba(), 6, L, 0.02, [0, 0, -0.26]);
  if (tipo === 'placas') {
    // Placas de fundición en L de 3 ft (0,91 m) sobre dados de piedra.
    for (let y = -L / 2 + 0.455; y < L / 2; y += 0.91) for (const s of [-1, 1]) {
      p.caja(M.hierro(), 0.12, 0.89, 0.025, [s * ancho / 2, y, 0.012]);
      p.caja(M.hierro(), 0.025, 0.89, 0.08, [s * (ancho / 2 + 0.06), y, 0.04]);
      p.caja(M.silleria([150, 145, 132]), 0.45, 0.45, 0.25, [s * ancho / 2, y - 0.455, -0.12]);
    }
    return p.grupo(L, {tipo: 'via'});
  }
  const paso = tipo === 'vientre-pez' ? 0.91 : 0.9;
  for (let y = -L / 2 + paso / 2; y < L / 2; y += paso) {
    if (tipo === 'vientre-pez') {
      // Bloques de piedra de ~0,6 m por lado a cada lado (sin traviesa: el caballo pasaba entre carriles en el S&DR).
      for (const s of [-1, 1]) p.caja(M.silleria([160, 152, 135]), 0.6, 0.6, 0.3, [s * ancho / 2, y, -0.12], [0, 0, 0.1 * s], 0.6);
    } else p.caja(M.madera('#4E3C2A'), 2.7, 0.25, 0.13, [0, y, -0.02]);
    for (const s of [-1, 1]) p.caja(M.hierro(), 0.16, 0.2, 0.09, [s * ancho / 2, y, 0.07]); // cojinete de fundición
  }
  for (const s of [-1, 1]) {
    const x = s * (ancho / 2);
    if (tipo === 'vientre-pez') {
      // Carril de hierro forjado de vientre de pez (patente Birkinshaw, 1820): cabeza recta y alma más alta entre apoyos.
      for (let y = -L / 2; y < L / 2 - 0.01; y += paso) {
        const forma = new THREE.Shape();
        forma.moveTo(0, 0.1);
        forma.quadraticCurveTo(paso / 2, -0.04, paso, 0.1);
        forma.lineTo(paso, 0.16);
        forma.lineTo(0, 0.16);
        const g = new THREE.ExtrudeGeometry(forma, {depth: 0.02, bevelEnabled: false, curveSegments: 6});
        g.rotateX(Math.PI / 2);
        g.rotateZ(Math.PI / 2);
        p.add(M.hierroClaro(), g, [x + 0.01, y, 0]);
      }
      p.caja(M.hierroClaro(), 0.055, L, 0.03, [x, 0, 0.175]);
    } else {
      // Carril de doble cabeza (sección en «I» simétrica) sujeto con cuñas de madera al cojinete.
      p.caja(M.hierroClaro(), 0.06, L, 0.035, [x, 0, 0.255]);
      p.caja(M.hierroClaro(), 0.018, L, 0.07, [x, 0, 0.2]);
      p.caja(M.hierroClaro(), 0.06, L, 0.035, [x, 0, 0.15]);
      for (let y = -L / 2 + paso / 2; y < L / 2; y += paso) p.caja(M.madera('#6B5236'), 0.03, 0.15, 0.06, [x + 0.05, y, 0.2]);
    }
  }
  return p.grupo(L, {tipo: 'via'});
};

// ══ PUENTES, VIADUCTOS, TRINCHERAS, TÚNELES, ESTACIONES ══════════════════════════════════

/** Viaducto de arcos de fábrica: n vanos de `luz` m, rasante a `alto`, tablero de `ancho`; pilas con imposta. */
const viaducto = (p: Pieza, m: THREE.Material, n: number, luz: number, pila: number, alto: number, ancho: number, flecha = luz / 2, piedra = m) => {
  const paso = luz + pila;
  const L = n * paso + pila;
  const zArr = alto - flecha - 1.2;
  for (let i = 0; i <= n; i++) {
    const y = -L / 2 + pila / 2 + i * paso;
    p.parte('Piers').caja(m, ancho + 0.6, pila, zArr, [0, y, zArr / 2], [0, 0, 0], 3);
    p.parte('Imposts').caja(piedra, ancho + 0.8, pila + 0.3, 0.35, [0, y, zArr], [0, 0, 0], 2); // imposta de piedra
  }
  for (let i = 0; i < n; i++) {
    const y = -L / 2 + pila + luz / 2 + i * paso;
    p.parte('Arch rings').add(piedra, bovedaAbierta(luz, flecha, 0.75, ancho), [0, y, zArr]);
    for (const s of [-1, 1]) p.parte('Spandrel walls').add(m, timpano(luz, flecha, alto - zArr, 0.5, luz + pila), [s * (ancho / 2 - 0.25), y, zArr]);
  }
  // Tablero, cornisa y pretiles.
  // Tablero, cornisa y pretiles por tramos (uno por vano): así se doblan con la planta curva (Thomas).
  const n2 = n * 2 + 1;
  for (let i = 0; i < n2; i++) {
    const y = -L / 2 + (L / n2) * (i + 0.5);
    p.parte('Deck and parapets').caja(M.balasto(), ancho, L / n2 + 0.02, 0.3, [0, y, alto - 0.15]);
    p.caja(piedra, ancho + 0.4, L / n2 + 0.02, 0.3, [0, y, alto], [0, 0, 0], 2);
    for (const s of [-1, 1]) p.caja(piedra, 0.45, L / n2 + 0.02, 1.1, [s * (ancho / 2 + 0.05), y, alto + 0.6], [0, 0, 0], 2);
  }
  return L;
};

/**
 * Sankey Viaduct (George Stephenson, 1830), Liverpool–Manchester sobre el Sankey Brook: 9 arcos de 50 ft (15,2 m) de luz,
 * unos 70 ft (21 m) de alto, ladrillo con impostas y paramentos de piedra arenisca. Datos: Historic England y la foto de referencia.
 */
const sankey = () => {
  const p = new Pieza();
  const L = viaducto(p, M.ladrillo(), 9, 15.2, 4.4, 21.3, 7.6, 7.6, M.silleria([176, 140, 110]));
  return p.grupo(L, {tipo: 'puente'});
};

/**
 * Skerne Bridge (Ignatius Bonomi, 1825), Stockton–Darlington en Darlington: puente de piedra con un arco principal de
 * ~ 13 m sobre el río Skerne y dos arcos de alivio en las enjutas; sigue en uso (el más antiguo del mundo). Datos:
 * Historic England y la foto de referencia.
 */
const skerne = () => {
  const p = new Pieza();
  const piedra = M.silleria([170, 160, 138]);
  const ancho = 6.5;
  const alto = 8;
  p.parte('Arch rings').add(piedra, bovedaAbierta(13, 5.5, 0.7, ancho), [0, 0, 0]);
  for (const s of [-1, 1]) p.parte('Spandrel walls').add(piedra, timpano(13, 5.5, alto, 0.6), [s * (ancho / 2 - 0.3), 0, 0]);
  for (const e of [-1, 1]) {
    p.parte('Abutments').caja(piedra, ancho + 1, 5.5, alto, [0, e * 9.25, alto / 2], [0, 0, 0], 2);
    p.parte('Flood arches').cil(M.carbon(), 0.9, ancho + 1.2, [0, e * 8.6, 1.1], 'x', 20); // arcos de alivio (huecos) a ras del suelo de la orilla
    // Pilastras en los machones, a cada lado.
    for (const s of [-1, 1]) p.parte('Abutments').caja(piedra, 0.4, 1.2, alto + 0.4, [s * (ancho / 2 + 0.6), e * 7.0, (alto + 0.4) / 2], [0, 0, 0], 2);
  }
  p.parte('Deck and parapets').caja(piedra, ancho + 0.6, 24, 0.4, [0, 0, alto], [0, 0, 0], 2);
  for (const s of [-1, 1]) p.caja(piedra, 0.45, 24, 1.0, [s * (ancho / 2 + 0.1), 0, alto + 0.7], [0, 0, 0], 2);
  p.caja(M.balasto(), ancho, 24, 0.2, [0, 0, alto + 0.1]);
  p.parte('River').caja(M.pintura('#4A6670', 0.15), 3, 30, 0.05, [0, 0, 0.3]); // el río
  return p.grupo(24, {tipo: 'puente'});
};

/**
 * Thomas Viaduct (Benjamin Latrobe II, 1835), B&O sobre el Patapsco en Relay (Maryland): 8 arcos elípticos de granito,
 * 612 ft (186,5 m) de largo y ~ 60 ft (18 m) sobre el río, en curva. ASME / ASCE National Historic Civil Engineering
 * Landmark; HAER MD-13 (Library of Congress). Aquí recto (la curva la da la línea donde se coloca).
 */
const thomas = () => {
  const p = new Pieza();
  const granito = M.silleria([168, 165, 158], 37);
  const L = viaducto(p, granito, 8, 17.4, 5.2, 18.3, 8.0, 7.0);
  // Planta curva (el viaducto gira siguiendo el valle del Patapsco): radio esquemático, no medido.
  return p.grupo(L, {tipo: 'puente'}, 260);
};

/**
 * Göltzschtalbrücke (1846–1851), Sajonia, línea Leipzig–Hof: el mayor puente de ladrillo del mundo, 574 m de largo y
 * 78 m de alto, cuatro pisos de arcos y el gran arco central doble. Datos: Bundesingenieurkammer «Historisches
 * Wahrzeichen der Ingenieurbaukunst» y la foto de referencia. Esquema: pisos de arcos regulares (81 arcos en el original).
 */
const goltzsch = () => {
  const p = new Pieza();
  const lad = M.ladrillo();
  const piedra = M.silleria([190, 182, 165], 33);
  const L = 574;
  const Hd = 78;
  // Esquema medido sobre la foto: pilas macizas continuas de arriba abajo a paso constante; cada piso tiene un arco de
  // medio punto entre pilas; los pisos bajos solo existen donde el valle es hondo. Las pilas engordan hacia abajo.
  const n = 29;
  const paso = L / n;
  const luz = paso * 0.66;
  const pisos = [0, 23, 43, 61, Hd - 1.5]; // cotas de los arranques de cada piso (4 pisos)
  const suelo = (y: number) => Hd * Math.min(1, Math.pow(Math.max(0, Math.abs(y) / (L / 2) - 0.08) / 0.92, 2.6)) * 0.98;
  const grueso = (k: number) => 9 + (3 - k) * 1.6;
  for (let k = 0; k < 4; k++) {
    const za = pisos[k];
    const zb = pisos[k + 1];
    const alto = zb - za;
    for (let i = 0; i < n; i++) {
      const y = -L / 2 + paso / 2 + i * paso;
      const central = k < 2 && Math.abs(y) < paso;
      if (suelo(y) > zb - 3 || central) continue;
      // Pila (mitad a cada lado del vano) y tímpano con el arco de medio punto que la une a la siguiente.
      const base = Math.max(za, suelo(y) - 2);
      const zArr = zb - luz / 2 - 1.6;
      p.parte(['Tier 1 (lowest)', 'Tier 2', 'Tier 3', 'Tier 4 (top)'][k]);
      if (zArr > base) for (const e of [-1, 1])
        p.caja(lad, grueso(k), (paso - luz) / 2, zArr - base, [0, y + e * (luz / 2 + (paso - luz) / 4), (base + zArr) / 2], [0, 0, 0], 3);
      p.add(lad, timpano(luz, luz / 2, zb - Math.max(zArr, base), grueso(k), paso), [0, y, Math.max(zArr, base)]);
      p.add(piedra, bovedaAbierta(luz, luz / 2, 0.7, grueso(k) + 0.2), [0, y, Math.max(zArr, base)]);
    }
    p.parte(['Tier 1 (lowest)', 'Tier 2', 'Tier 3', 'Tier 4 (top)'][k]).caja(piedra, grueso(k) + 0.8, L * Math.min(1, 0.35 + 0.65 * (k / 3)) , 0.9, [0, 0, zb], [0, 0, 0], 2);
  }
  // Gran arco central de dos pisos sobre el Göltzsch (luz y flecha medidas sobre la foto, aprox.).
  const lc = paso * 1.6;
  p.parte('Central double arch');
  for (const s of [-1, 1]) p.caja(lad, grueso(0), paso * 0.2 + (2 * paso - lc) / 2, 30, [0, s * (lc / 2 + (paso * 0.2 + (2 * paso - lc) / 2) / 2), 15], [0, 0, 0], 3);
  p.add(lad, timpano(lc, lc / 2, pisos[2] - 30, grueso(1), 2 * paso), [0, 0, 30]);
  p.add(piedra, bovedaAbierta(lc, lc / 2, 1.2, grueso(1) + 0.3), [0, 0, 30]);
  // Tablero y pretiles.
  p.parte('Deck and parapets').caja(M.balasto(), 9, L, 0.5, [0, 0, Hd]);
  for (const s of [-1, 1]) p.caja(piedra, 0.5, L, 1.1, [s * 4.6, 0, Hd + 0.8], [0, 0, 0], 2);
  // Valle: ladera de prado en V bajo el puente (malla de alturas).
  const nx = 12;
  const ny = 60;
  const g = new THREE.PlaneGeometry(70, L + 40, nx, ny);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.min(Hd - 2, suelo(pos.getY(i))) - 2.5 - Math.abs(pos.getX(i)) * 0.02);
  g.computeVertexNormals();
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 30);
  p.add(M.hierba(), g);
  return p.grupo(L, {tipo: 'puente'});
};

/**
 * Trinchera de Olive Mount (1830), Liverpool–Manchester: tallada en arenisca roja, unos 2 millas (3,2 km) de largo y hasta
 * 70 ft (21 m) de hondo, paredes casi verticales. Tramo de 60 m con vía doble de 1830. Datos: Liverpool and Manchester
 * Railway (Science and Industry Museum) y la foto de referencia.
 */
const oliveMount = () => {
  const p = new Pieza();
  const L = 60;
  const D = 21;
  // Paredes de roca viva: malla de alturas casi vertical con relieve de bancos (estratos horizontales), entrantes y
  // salientes irregulares; nada de bloques ni ladrillos. Ancho al fondo ≈ 12 m (vía doble).
  const pared = (s: number) => {
    const r = azar(s > 0 ? 7 : 13);
    const ny = 90;
    const nz = 60;
    const bancos = Array.from({length: 40}, () => r());
    const bultos = Array.from({length: 26}, () => [r() * L - L / 2, r() * D, 1.5 + r() * 5, 0.3 + r() * 0.8] as const);
    const g = new THREE.PlaneGeometry(L, D, ny, nz);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getX(i);
      const z = pos.getY(i) + D / 2;
      const b = bancos[Math.min(39, Math.floor((z / D) * 40))];
      let dx = (b - 0.5) * 0.55 + Math.sin(y * 0.9 + z * 0.4) * 0.12 + Math.sin(y * 2.7 - z * 1.3) * 0.06 + (r() - 0.5) * 0.12;
      for (const [by, bz, br, bh] of bultos) {
        const d2 = ((y - by) ** 2 + ((z - bz) * 1.8) ** 2) / (br * br);
        if (d2 < 1) dx += bh * (1 - d2);
      }
      // Ligero talud: 0,25 m de vuelta por cada 21 m y un borde superior roto que se redondea.
      const x = 6 + z * 0.012 + dx - (z > D - 1.2 ? (z - (D - 1.2)) * 0.8 : 0);
      pos.setXYZ(i, s * x, y, z);
    }
    if (s > 0) g.index!.array.reverse();
    g.computeVertexNormals();
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (L / 12), uv.getY(i) * (D / 12));
    p.parte(s > 0 ? 'East rock face' : 'West rock face').add(M.arenisca(), g);
    // Borde de arriba: tierra con hierba seca y matorral (la foto es de febrero: zarzas pardas y algo de verde).
    const t = new THREE.PlaneGeometry(10, L, 10, 30);
    const tp = t.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) tp.setXYZ(i, s * (6.2 + tp.getX(i) + 5), tp.getY(i), D - 0.3 + (r() - 0.3) * 0.5 + (tp.getX(i) + 5) * 0.08);
    if (s < 0) t.index!.array.reverse();
    t.computeVertexNormals();
    p.parte('Top edge and scrub').add(M.pintura('#6A6444', 1), t);
    for (let i = 0; i < 110; i++) {
      const enPared = i < 80;
      const z = enPared ? 1 + r() * (D - 2) : D;
      const rr = enPared ? 0.15 + r() * 0.35 : 0.4 + r() * 0.7;
      const g2 = new THREE.DodecahedronGeometry(rr, 1);
      g2.scale(enPared ? 0.3 : 1, 1.5, enPared ? 0.7 : 0.9);
      g2.userData.anat = poliedroAnat(new THREE.DodecahedronGeometry(rr, 0).scale(enPared ? 0.3 : 1, 1.5, enPared ? 0.7 : 0.9));
      p.parte(enPared ? (s > 0 ? 'East rock face' : 'West rock face') : 'Top edge and scrub');
      p.add(r() < 0.4 ? M.pintura('#4C5129', 1) : M.pintura('#5E4433', 1), g2,
        [s * (enPared ? 6.1 + r() * 0.5 : 6.4 + r() * 6), -L / 2 + r() * L, z + (enPared ? 0 : rr * 0.4)]);
    }
  };
  pared(1);
  pared(-1);
  // Fondo: balasto y vía doble de 1830 (carril sobre dados de piedra).
  p.parte('Ballast and track').caja(M.balasto(), 12, L, 0.25, [0, 0, -0.12]);
  for (const x of [-2.4, 2.4]) for (const s of [-1, 1]) p.caja(M.hierroClaro(), 0.055, L, 0.15, [x + s * 0.7175, 0, 0.08]);
  for (let y = -L / 2 + 0.45; y < L / 2; y += 0.91) for (const x of [-2.4, 2.4]) for (const s of [-1, 1])
    p.caja(M.silleria([160, 152, 135]), 0.55, 0.55, 0.12, [x + s * 0.7175, y, 0.0]);
  return p.grupo(L, {tipo: 'trinchera', serie: true});
};

/**
 * Estación de Liverpool Road (Mánchester, 1830): término del Liverpool–Manchester, la estación de pasajeros más antigua
 * conservada. Casa de dos plantas de ladrillo de estilo georgiano con planta baja de piedra, sobre la vía elevada, y el
 * almacén de 1830 al lado. Medidas aproximadas sobre la foto de referencia; protegida por Historic England.
 */
const liverpoolRoad = () => {
  const p = new Pieza();
  const lad = M.ladrillo();
  const piedra = M.silleria([196, 182, 156], 19);
  const L = 36;
  p.caja(piedra, 12, 22, 4.2, [0, 0, 2.1], [0, 0, 0], 2);
  p.caja(lad, 12, 22, 6.4, [0, 0, 7.4], [0, 0, 0], 3);
  p.caja(piedra, 12.4, 22.4, 0.4, [0, 0, 4.3], [0, 0, 0], 2);
  p.caja(piedra, 12.5, 22.5, 0.5, [0, 0, 10.85], [0, 0, 0], 2);
  const tejado = new THREE.CylinderGeometry(0.01, 8.6, 3, 4, 1);
  tejado.rotateY(Math.PI / 4);
  tejado.rotateX(Math.PI / 2);
  tejado.scale(0.72, 1.32, 1);
  p.add(M.tejado(), tejado, [0, 0, 12.6]);
  // Ventanas de guillotina (marco blanco y cristal) en las dos plantas, fachada a la calle (x = +6).
  for (let i = 0; i < 7; i++) {
    const y = -9 + i * 3;
    for (const [z, h] of [[2.3, 2.2], [7.4, 2.6]] as const) {
      p.caja(M.pintura('#E9E4D6', 0.6), 0.1, 1.3, h + 0.2, [6.02, y, z]);
      p.caja(M.cristal(), 0.12, 1.1, h, [6.04, y, z]);
      p.caja(M.pintura('#E9E4D6', 0.6), 0.14, 1.1, 0.05, [6.06, y, z]);
    }
  }
  p.caja(M.pintura('#2A2522', 0.6), 0.15, 1.6, 3, [6.05, 10.5, 1.5]);
  // Viaducto y vía elevada detrás (1830) y almacén bajo.
  p.caja(lad, 9, L, 4.5, [-10.5, 0, 2.25], [0, 0, 0], 3);
  for (const s of [-1, 1]) p.caja(M.hierroClaro(), 0.055, L, 0.15, [-10.5 + s * 0.7175, 0, 4.6]);
  p.caja(lad, 12, 14, 8, [-10.5, 25, 4], [0, 0, 0], 3);
  return p.grupo(L + 14, {tipo: 'estacion'});
};

// ══ 1851–2026: cascos aerodinámicos, libreas pintadas, bogies y pantógrafos ═══════════════════

/** Sección de un casco: semiancho `w`, alto `h` desde `z0`, exponente superelíptico `n` (2 elipse, 5–7 caja redondeada). */
type Sec = {y: number; w: number; h: number; z0: number; n?: number};
const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
/**
 * Casco (carrocería, envolvente de caldera, morro): secciones superelípticas interpoladas con Catmull-Rom a lo largo de y,
 * con tapas en los extremos. UV de alzado lateral: u = (y − y0)/L, v = z/H, para pintar la librea de lado en un lienzo
 * (ventanas, franjas, puertas) a su medida real.
 */
const casco = (secs: Sec[], y0: number, L: number, H: number, sub = 8, nAng = 64) => {
  const f = (s: Sec) => ({n: 4, ...s}) as Required<Sec>;
  const S: Required<Sec>[] = [];
  for (let i = 0; i < secs.length - 1; i++) {
    const [a, b, c, d] = [secs[Math.max(0, i - 1)], secs[i], secs[i + 1], secs[Math.min(secs.length - 1, i + 2)]].map(f);
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      S.push({y: b.y + (c.y - b.y) * t, w: Math.max(0.005, cr(a.w, b.w, c.w, d.w, t)), h: Math.max(0.005, cr(a.h, b.h, c.h, d.h, t)),
        z0: cr(a.z0, b.z0, c.z0, d.z0, t), n: Math.max(1.6, cr(a.n, b.n, c.n, d.n, t))});
    }
  }
  S.push(f(secs[secs.length - 1]));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const R = nAng + 1;
  for (const s of S) {
    for (let a = 0; a <= nAng; a++) {
      const ang = -Math.PI / 2 + (a / nAng) * Math.PI * 2;
      const c = Math.cos(ang);
      const si = Math.sin(ang);
      const e = 2 / s.n;
      const x = s.w * Math.sign(c) * Math.abs(c) ** e;
      const z = s.z0 + s.h / 2 + (s.h / 2) * Math.sign(si) * Math.abs(si) ** e;
      pos.push(x, s.y, z);
      uv.push((s.y - y0) / L, z / H);
    }
  }
  for (let j = 0; j < S.length - 1; j++) for (let a = 0; a < nAng; a++) {
    const p = j * R + a;
    const q = p + R;
    idx.push(p, q, p + 1, p + 1, q, q + 1);
  }
  for (const [j, sentido] of [[0, -1], [S.length - 1, 1]] as const) {
    const s = S[j];
    const c = pos.length / 3;
    pos.push(0, s.y, s.z0 + s.h / 2);
    uv.push((s.y - y0) / L, (s.z0 + s.h / 2) / H);
    for (let a = 0; a < nAng; a++) {
      const p = j * R + a;
      if (sentido < 0) idx.push(c, p, p + 1);
      else idx.push(c, p + 1, p);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // «Anatomy exact»: the hull is its interpolated superelliptic sections, redrawn as a loft by src/anatomy-exact/.
  g.userData.anat = {tipo: 'casco', secciones: S.map((q) => [q.y, q.w, q.h, q.z0, q.n])};
  return g;
};
/** Lienzo de librea en alzado lateral: X(y) y Z(z) pasan metros a píxeles. */
type Pinta = (c: CanvasRenderingContext2D, X: (y: number) => number, Z: (z: number) => number, w: number, h: number) => void;
const librea = (clave: string, y0: number, L: number, H: number, pintar: Pinta, rug = 0.3, metal = 0.15) => {
  const t = lienzo(`librea-${clave}`, 4096, 512, [1, 1], (c, w, h) => {
    pintar(c, (y) => ((y - y0) / L) * w, (z) => (1 - z / H) * h, w, h);
    ruido(c, w, h, 26000, 0.035, 97);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return mat(`librea-${clave}`, () => new THREE.MeshPhysicalMaterial({map: t, roughness: rug, metalness: metal, clearcoat: 0.9, clearcoatRoughness: 0.12}));
};
/** Rectángulo de esquinas redondeadas en el lienzo (ventanas, puertas). */
const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
};
/** Ventana: cristal oscuro con reflejo de cielo arriba y marco fino. */
const ventana = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 6, marco = 'rgba(30,30,30,0.9)') => {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#6E8597');
  g.addColorStop(0.35, '#2A3640');
  g.addColorStop(1, '#10161B');
  rr(c, x, y, w, h, r);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = marco;
  c.stroke();
};
/** Junta de chapa / puerta: línea fina oscura. */
const junta = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, a = 0.45, w = 1.5) => {
  c.strokeStyle = `rgba(20,20,20,${a})`;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
};
const Mx = {
  negro: () => M.pintura('#18191B', 0.55),
  goma: () => mat('goma', () => new THREE.MeshStandardMaterial({color: '#1A1A1A', roughness: 0.85})),
  porcelana: () => mat('porcelana', () => new THREE.MeshPhysicalMaterial({color: '#E9E4D6', roughness: 0.18, clearcoat: 1})),
  cromo: () => mat('cromo', () => new THREE.MeshStandardMaterial({color: '#D8DCE0', roughness: 0.12, metalness: 1})),
  faro: () => mat('faro', () => new THREE.MeshStandardMaterial({color: '#FFF6D8', emissive: '#FFE9B0', emissiveIntensity: 0.9, roughness: 0.1})),
  gris: (c = '#5A5E62') => M.pintura(c, 0.6),
};
/** Sector de anillo (contrapeso de una rueda motriz), plano yz, en x. */
const sector = (rExt: number, rInt: number, a0: number, a1: number, ancho: number) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, rExt, a0, a1, false);
  s.absarc(0, 0, rInt, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(s, {depth: ancho, bevelEnabled: false, curveSegments: 20});
  g.translate(0, 0, -ancho / 2);
  g.rotateY(Math.PI / 2);
  g.userData.anat = {tipo: 'sector', rExt, rInt, a0, a1, ancho};
  return g;
};
/** Rueda motriz de vapor: radios, llanta pulida, contrapeso y muñequilla; `fase` = ángulo de la manivela. */
const motriz = enCtx('driving', (p: Pieza, cuerpo: THREE.Material, r: number, c: V3, radios: number, fase = 0) => {
  p.rueda(cuerpo, M.hierroClaro(), r, c, radios, 0.14);
  const s = Math.sign(c[0]);
  p.sub = 'counterweight';
  p.add(cuerpo, sector(r * 0.8, r * 0.3, fase + Math.PI - 0.7, fase + Math.PI + 0.7, 0.1), [c[0] + s * 0.02, c[1], c[2]]);
  const mz = [c[0] + s * 0.1, c[1] + Math.cos(fase) * r * 0.45, c[2] + Math.sin(fase) * r * 0.45] as V3;
  p.sub = 'crank pin';
  p.cil(M.hierroClaro(), 0.07, 0.16, mz, 'x', 12);
  p.sub = null;
  return mz;
});
/** Rueda de disco moderna (monobloque) con su pestaña, en el plano yz. */
const ruedaDisco = enCtx('wheelset', (p: Pieza, r: number, c: V3) => {
  const s = Math.sign(c[0]);
  p.add(M.hierroClaro(), anillo(r, r * 0.88, 0.14), c);
  p.add(M.hierroClaro(), anillo(r * 1.06, r * 0.94, 0.03), [c[0] - s * 0.06, c[1], c[2]]);
  p.cil(Mx.gris('#3C3F42'), r * 0.88, 0.06, c, 'x', 32);
  p.cil(M.hierro(), r * 0.25, 0.18, [c[0] + s * 0.02, c[1], c[2]], 'x', 20);
});
/** Bogie moderno de dos ejes: ruedas de disco, bastidor en H, cajas de grasa, muelles, amortiguadores y discos de freno. */
const bogie = enCtx('bogie', (p: Pieza, y: number, base: number, r: number, color = '#2E3134') => {
  const m = Mx.gris(color);
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) {
      ruedaDisco(p, r, [s * 0.75, y + (e * base) / 2, r]);
      p.cil(m, r * 0.32, 0.26, [s * 1.0, y + (e * base) / 2, r], 'x', 16);
      for (let k = 0; k < 5; k++) p.add(M.hierroClaro(), new THREE.TorusGeometry(0.1, 0.02, 6, 14), [s * 1.0, y + (e * base) / 2, r + 0.28 + k * 0.05]);
    }
    p.cil(M.hierro(), 0.07, 1.7, [0, y + (e * base) / 2, r], 'x', 12);
    for (const s of [-1, 1]) p.cil(Mx.gris('#7A2A22'), r * 0.6, 0.05, [s * 0.38, y + (e * base) / 2, r], 'x', 24);
  }
  for (const s of [-1, 1]) {
    p.caja(m, 0.2, base + 0.7, 0.26, [s * 1.0, y, r + 0.55]);
    p.caja(m, 0.16, base * 0.5, 0.3, [s * 1.0, y, r + 0.32]);
    p.barra(Mx.negro(), [s * 1.12, y - base * 0.3, r + 0.45], [s * 1.12, y + base * 0.15, r + 0.75], 0.05);
    p.cil(Mx.goma(), 0.2, 0.25, [s * 0.95, y, r + 0.85], 'z', 16);
  }
  p.caja(m, 2.0, 0.5, 0.3, [0, y, r + 0.55]);
});
/** Pantógrafo monobrazo (Faiveley): aisladores, bastidor, brazo inferior y superior, mesilla con trompas. */
const pantografo = enCtx('pantograph', (p: Pieza, y: number, z: number, dir = 1, alto = 1.5) => {
  const m = M.hierroClaro();
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.torno(Mx.porcelana(), [[0.07, 0], [0.11, 0.05], [0.07, 0.1], [0.11, 0.15], [0.07, 0.2], [0.05, 0.24]], [s * 0.45, y + e * 0.55, z]);
  p.caja(m, 1.1, 1.4, 0.06, [0, y, z + 0.27]);
  const codo: V3 = [0, y + dir * 1.15, z + 0.3 + alto * 0.45];
  for (const s of [-1, 1]) p.barra(m, [s * 0.32, y - dir * 0.5, z + 0.32], codo, 0.035);
  const cab: V3 = [0, y - dir * 0.15, z + 0.3 + alto];
  p.barra(m, codo, cab, 0.025);
  p.barra(m, [0, y - dir * 0.4, z + 0.33], [0, y + dir * 0.9, z + 0.3 + alto * 0.4], 0.02);
  p.caja(Mx.negro(), 1.5, 0.1, 0.05, [0, cab[1], cab[2] + 0.04]);
  for (const s of [-1, 1]) p.barra(m, [s * 0.75, cab[1], cab[2] + 0.04], [s * 0.95, cab[1], cab[2] - 0.12], 0.02);
});
/** Pantógrafo de rombo (años 1930–1960): cuatro brazos y mesilla. */
const pantografoRombo = enCtx('pantograph', (p: Pieza, y: number, z: number, alto = 1.3) => {
  const m = Mx.negro();
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.cil(Mx.porcelana(), 0.08, 0.22, [s * 0.5, y + e * 0.6, z + 0.11], 'z', 12);
  p.caja(m, 1.2, 1.4, 0.06, [0, y, z + 0.25]);
  const top = z + 0.28 + alto;
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      p.barra(m, [s * 0.45, y + e * 0.65, z + 0.28], [s * 0.42, y + e * 0.85, z + 0.28 + alto * 0.5], 0.025);
      p.barra(m, [s * 0.42, y + e * 0.85, z + 0.28 + alto * 0.5], [s * 0.4, y + e * 0.15, top], 0.022);
    }
    p.barra(m, [s * 0.4, y - 0.15, top], [s * 0.4, y + 0.15, top], 0.02);
  }
  p.caja(M.hierroClaro(), 1.4, 0.12, 0.05, [0, y, top + 0.03]);
});
/** Fuelle de intercirculación entre dos coches. */
const fuelle = enCtx('gangway', (p: Pieza, y: number, z0: number, alto: number, ancho = 2.6) => {
  for (let k = 0; k < 6; k++) p.caja(Mx.goma(), ancho - (k % 2) * 0.08, 0.06, alto - (k % 2) * 0.08, [0, y - 0.15 + k * 0.06, z0 + alto / 2]);
});

/**
 * Shinkansen serie 0 (1964): coche de cabeza y un coche intermedio con pantógrafo (el tren tenía 12–16 coches).
 * Medidas: coche de 25 m (cabeza 25,15 m), 3,38 m de ancho y 3,975 m de alto; ruedas de 910 mm, bogies a 17,5 m. Librea
 * marfil con franja azul de ventanas y faldón azul que sube al morro. Morro medido sobre la foto de referencia.
 */
const shinkansen0 = () => {
  const p = new Pieza();
  const y0 = -25.45;
  const L = 50.6;
  const H = 4.0;
  const azul = '#173E8C';
  const pinta: Pinta = (c, X, Z, w, h) => {
    c.fillStyle = '#F1ECDD';
    c.fillRect(0, 0, w, h);
    // Faldón azul que sube en el morro, y franja azul de ventanas (que termina en el parabrisas).
    c.fillStyle = azul;
    c.beginPath();
    c.moveTo(0, Z(1.5));
    c.lineTo(X(21.6), Z(1.5));
    c.bezierCurveTo(X(23.4), Z(1.52), X(24.5), Z(1.62), X(25.3), Z(1.7));
    c.lineTo(X(25.2), h);
    c.lineTo(0, h);
    c.fill();
    c.fillRect(0, Z(2.95), X(21.0), Z(2.02) - Z(2.95));
    c.beginPath();
    c.moveTo(X(20.9), Z(2.95));
    c.bezierCurveTo(X(21.6), Z(2.95), X(22.1), Z(2.6), X(22.6), Z(2.12));
    c.lineTo(X(20.9), Z(2.02));
    c.fill();
    // Ventanas de viajeros (una por fila de asientos) en los dos coches; puertas en los extremos.
    for (const [a, b] of [[-24.0, -2.0], [1.9, 19.8]]) for (let y = a; y < b; y += 1.04) ventana(c, X(y), Z(2.84), X(y + 0.62) - X(y), Z(2.24) - Z(2.84), 5, '#0E2350');
    for (const yd of [-24.9, -1.45, 0.25, 20.6]) {
      junta(c, X(yd), Z(3.1), X(yd), Z(1.0), 0.6, 2);
      junta(c, X(yd + 0.8), Z(3.1), X(yd + 0.8), Z(1.0), 0.6, 2);
      ventana(c, X(yd + 0.18), Z(2.84), X(yd + 0.62) - X(yd + 0.18), Z(2.3) - Z(2.84), 4);
    }
    // Ventana lateral de la cabina y parabrisas.
    ventana(c, X(21.4), Z(3.2), X(22.2) - X(21.4), Z(2.65) - Z(3.2), 8);
    ventana(c, X(22.55), Z(3.05), X(23.6) - X(22.55), Z(2.45) - Z(3.05), 10);
    // Juntas de chapa y canalón del techo.
    for (let y = -25; y < 25; y += 2.5) junta(c, X(y), Z(3.6), X(y), Z(3.15), 0.15);
    junta(c, 0, Z(3.32), X(21.2), Z(3.32), 0.35, 2);
    junta(c, 0, Z(1.58), X(21.5), Z(1.58), 0.4, 2);
  };
  const lib = librea('serie0', y0, L, H, pinta, 0.28, 0.05);
  // Coche de cabeza (morro al frente, +y).
  p.add(lib, casco([
    {y: -0.05, w: 1.6, h: 3.2, z0: 0.68, n: 5},
    {y: 0.15, w: 1.69, h: 3.36, z0: 0.62, n: 5.5},
    {y: 18.0, w: 1.69, h: 3.36, z0: 0.62, n: 5.5},
    {y: 20.2, w: 1.67, h: 3.3, z0: 0.62, n: 5},
    {y: 21.8, w: 1.6, h: 3.05, z0: 0.64, n: 4},
    {y: 23.0, w: 1.55, h: 2.7, z0: 0.65, n: 3.4},
    {y: 24.0, w: 1.46, h: 2.3, z0: 0.66, n: 3.0},
    {y: 24.7, w: 1.3, h: 1.9, z0: 0.7, n: 2.6},
    {y: 25.05, w: 1.0, h: 1.45, z0: 0.82, n: 2.3},
    {y: 25.22, w: 0.55, h: 0.85, z0: 1.05, n: 2},
    {y: 25.28, w: 0.1, h: 0.15, z0: 1.4, n: 2},
  ], y0, L, H, 10));
  // Coche intermedio.
  p.add(lib, casco([
    {y: -25.45, w: 1.6, h: 3.2, z0: 0.68, n: 5},
    {y: -25.25, w: 1.69, h: 3.36, z0: 0.62, n: 5.5},
    {y: -0.55, w: 1.69, h: 3.36, z0: 0.62, n: 5.5},
    {y: -0.35, w: 1.6, h: 3.2, z0: 0.68, n: 5},
  ], y0, L, H, 4));
  fuelle(p, -0.2, 0.9, 2.9, 2.7);
  // Faro-cúpula del morro (la «nariz» translúcida), faros, rejilla y enganche bajo la tapa.
  p.add(Mx.porcelana(), new THREE.SphereGeometry(0.24, 24, 16), [0, 25.22, 1.47]);
  for (const s of [-1, 1]) {
    p.cil(Mx.cromo(), 0.13, 0.08, [s * 0.78, 24.95, 1.55], 'y', 20);
    p.cil(Mx.faro(), 0.1, 0.09, [s * 0.78, 24.98, 1.55], 'y', 20);
  }
  p.caja(Mx.negro(), 0.9, 0.3, 0.08, [0, 24.55, 1.05]);
  // Bogies, faldones bajo el bastidor y equipos.
  for (const yb of [3.4, 20.9, -22.05, -3.4]) bogie(p, yb, 2.5, 0.455);
  for (const [a, b] of [[5.2, 19.2], [-20.3, -5.1]]) {
    p.caja(Mx.gris('#4A4D50'), 2.6, b - a, 0.5, [0, (a + b) / 2, 0.85]);
    for (let y = a + 0.6; y < b; y += 1.4) p.caja(Mx.gris('#383B3E'), 2.66, 0.06, 0.42, [0, y, 0.85]);
  }
  // Techo: pantógrafo de rombo con su protección, canalones y antenas.
  pantografoRombo(p, -12.6, 3.95, 1.25);
  for (const s of [-1, 1]) p.caja(Mx.gris('#9AA0A6'), 0.08, 3.6, 0.35, [s * 0.95, -12.6, 4.1]);
  for (const y of [-20, -5, 8, 15]) p.caja(Mx.gris('#C9C6BC'), 0.5, 1.2, 0.12, [0, y, 3.98]);
  return p.grupo(L, {tipo: 'locomotora'});
};

/**
 * TGV Sud-Est (1981): cabeza motriz (22,15 m) y primer remolque articulado (18,7 m) sobre bogie Jacobs. 2,81 m de ancho;
 * techo a 4,1 m. Librea naranja con franja gris de ventanas y franja blanca baja (como la foto de referencia de 1987).
 */
const tgvSudEst = () => {
  const p = new Pieza();
  const y0 = -18.9;
  const L = 41.15;
  const H = 4.2;
  const naranja = '#E8641E';
  const gris = '#A9ACAF';
  const pinta: Pinta = (c, X, Z, w, h) => {
    c.fillStyle = naranja;
    c.fillRect(0, 0, w, h);
    // Techo gris que en la cabeza motriz baja hasta el parabrisas (capota de la cabina).
    c.fillStyle = gris;
    c.fillRect(0, 0, w, Z(3.6));
    c.beginPath();
    c.moveTo(X(15.6), Z(3.6));
    c.bezierCurveTo(X(17.0), Z(3.62), X(17.6), Z(3.5), X(18.1), Z(3.38));
    c.lineTo(X(22.4), Z(3.38));
    c.lineTo(X(22.4), 0);
    c.lineTo(X(15.6), 0);
    c.fill();
    // Remolque: panel blanco con la banda continua de ventanillas oscuras, como en la foto de 1987.
    c.fillStyle = '#ECEBE6';
    c.fillRect(X(-18.8), Z(3.1), X(-0.25) - X(-18.8), Z(1.55) - Z(3.1));
    c.fillStyle = '#2A2C2F';
    c.fillRect(X(-18.8), Z(2.98), X(-0.25) - X(-18.8), Z(2.22) - Z(2.98));
    for (let y = -18.1; y < -1.2; y += 1.15) ventana(c, X(y), Z(2.92), X(y + 0.95) - X(y), Z(2.28) - Z(2.92), 5, '#1C1E20');
    // Cabeza motriz: franja blanca baja que da la vuelta al frontal.
    c.fillStyle = '#F2F2EE';
    c.fillRect(0, Z(1.62), X(22.4), Z(1.36) - Z(1.62));
    for (let y = 2.5; y < 14.5; y += 0.09) junta(c, X(y), Z(3.15), X(y), Z(2.35), 0.3, 1.2);
    c.strokeStyle = 'rgba(20,20,20,0.5)';
    c.lineWidth = 2;
    c.strokeRect(X(2.4), Z(3.18), X(14.6) - X(2.4), Z(2.32) - Z(3.18));
    for (const y of [15.3, 0.3]) { junta(c, X(y), Z(3.5), X(y), Z(1.2), 0.6, 2); junta(c, X(y + 0.75), Z(3.5), X(y + 0.75), Z(1.2), 0.6, 2); }
    ventana(c, X(16.3), Z(3.3), X(17.3) - X(16.3), Z(2.7) - Z(3.3), 8);
    // Parabrisas: gran trapecio oscuro sobre la cuña (de 18,2 a 20,3 m del morro), envuelve a los lados.
    c.fillStyle = '#16191C';
    c.beginPath();
    c.moveTo(X(17.75), Z(3.3));
    c.lineTo(X(18.6), Z(3.3));
    c.lineTo(X(20.45), Z(2.42));
    c.lineTo(X(20.1), Z(2.3));
    c.lineTo(X(17.75), Z(2.62));
    c.fill();
    c.fillStyle = 'rgba(140,165,185,0.35)';
    c.fillRect(X(18.0), Z(3.25), X(18.7) - X(18.0), Z(3.05) - Z(3.25));
    junta(c, 0, Z(3.6), X(15.6), Z(3.6), 0.5, 2);
    junta(c, 0, Z(1.2), w, Z(1.2), 0.5, 2);
  };
  const lib = librea('tgvpse2', y0, L, H, pinta, 0.32, 0.08);
  // Cabeza motriz: caja recta y cuña corta y ancha (morro romo con faros bajos), medida sobre la foto.
  p.add(lib, casco([
    {y: 0.0, w: 1.35, h: 2.95, z0: 1.0, n: 5},
    {y: 0.2, w: 1.405, h: 3.1, z0: 0.95, n: 6},
    {y: 16.6, w: 1.405, h: 3.1, z0: 0.95, n: 6},
    {y: 17.8, w: 1.4, h: 2.9, z0: 0.96, n: 5.5},
    {y: 19.2, w: 1.39, h: 2.25, z0: 0.97, n: 5},
    {y: 20.4, w: 1.37, h: 1.6, z0: 0.97, n: 4.6},
    {y: 21.4, w: 1.32, h: 1.12, z0: 0.97, n: 4.2},
    {y: 21.95, w: 1.2, h: 0.92, z0: 0.98, n: 3.6},
    {y: 22.25, w: 0.95, h: 0.7, z0: 1.03, n: 3},
    {y: 22.35, w: 0.3, h: 0.25, z0: 1.25, n: 2},
  ], y0, L, H, 10));
  p.add(lib, casco([
    {y: -18.9, w: 1.3, h: 2.9, z0: 1.05, n: 5},
    {y: -18.7, w: 1.4, h: 3.0, z0: 0.95, n: 6},
    {y: -0.55, w: 1.4, h: 3.0, z0: 0.95, n: 6},
    {y: -0.35, w: 1.3, h: 2.9, z0: 1.05, n: 5},
  ], y0, L, H, 4));
  fuelle(p, -0.18, 1.1, 2.6, 2.5);
  for (const s of [-1, 1]) {
    p.caja(Mx.cromo(), 0.36, 0.06, 0.14, [s * 0.62, 21.98, 1.66], [0, 0, -s * 0.15]);
    p.caja(Mx.faro(), 0.3, 0.07, 0.09, [s * 0.62, 22.0, 1.66], [0, 0, -s * 0.15]);
  }
  for (let k = 0; k < 6; k++) p.caja(Mx.negro(), 0.4, 0.05, 0.02, [0, 22.18, 1.2 + k * 0.035]);
  p.caja(Mx.negro(), 1.6, 0.4, 0.45, [0, 21.6, 0.65]);
  p.caja(Mx.gris('#3A3C3F'), 2.2, 0.15, 0.3, [0, 21.9, 0.5], [0.4, 0, 0]);
  for (const [yb, base] of [[3.3, 3.0], [17.3, 3.0], [-0.2, 3.0], [-17.0, 3.0]] as const) bogie(p, yb, base, 0.46);
  for (let y = 5.5; y < 14.8; y += 1.2) p.caja(Mx.gris('#45484B'), 2.4, 1.0, 0.5, [0, y, 0.75]);
  pantografo(p, 12.2, 4.05, -1, 1.35);
  pantografo(p, 6.0, 4.05, 1, 0.45);
  for (const y of [2.5, 9.0]) p.caja(Mx.gris('#7C8085'), 1.2, 2.2, 0.2, [0, y, 4.08]);
  return p.grupo(L, {tipo: 'locomotora'});
};

/**
 * CR400AF «Fuxing» (2017): coche de cabeza (27,3 m) y un intermedio (25 m). 3,36 m de ancho, 4,05 m de alto, morro largo
 * afilado. Librea plateada con la franja roja «alas» del frontal y franja roja baja; parabrisas envolvente.
 */
const fuxing = () => {
  const p = new Pieza();
  const y0 = -25.4;
  const L = 52.75;
  const H = 4.1;
  const rojo = '#C8102E';
  const pinta: Pinta = (c, X, Z, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#E9EBED');
    g.addColorStop(0.45, '#D2D5D8');
    g.addColorStop(1, '#AEB2B6');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2C3034';
    c.fillRect(0, Z(1.02), w, h);
    // Banda de ventanillas gris oscura continua.
    c.fillStyle = '#3A4046';
    c.fillRect(0, Z(2.98), X(19.2), Z(2.2) - Z(2.98));
    for (const [a, b] of [[-24.4, -1.6], [1.8, 18.6]]) for (let y = a; y < b; y += 1.05) ventana(c, X(y), Z(2.92), X(y + 0.8) - X(y), Z(2.26) - Z(2.92), 8, '#1A1D21');
    // Franja roja baja que en el coche de cabeza se ensancha y sube en curva hasta el parabrisas, y lo bordea hasta la nariz.
    c.fillStyle = rojo;
    c.beginPath();
    c.moveTo(0, Z(1.86));
    c.lineTo(X(15.5), Z(1.86));
    c.bezierCurveTo(X(18.0), Z(1.9), X(19.0), Z(2.4), X(19.6), Z(3.1));
    c.bezierCurveTo(X(21.5), Z(3.05), X(23.6), Z(2.6), X(25.4), Z(1.95));
    c.lineTo(X(25.25), Z(1.75));
    c.bezierCurveTo(X(23.4), Z(2.3), X(21.6), Z(2.62), X(20.1), Z(2.62));
    c.bezierCurveTo(X(19.6), Z(2.2), X(18.6), Z(1.66), X(16.5), Z(1.66));
    c.lineTo(0, Z(1.66));
    c.fill();
    // Parabrisas grande negro dentro del filete rojo.
    c.fillStyle = '#121518';
    c.beginPath();
    c.moveTo(X(19.9), Z(3.4));
    c.bezierCurveTo(X(21.6), Z(3.35), X(23.6), Z(2.95), X(24.9), Z(2.25));
    c.lineTo(X(24.5), Z(2.08));
    c.bezierCurveTo(X(23.2), Z(2.5), X(21.6), Z(2.75), X(20.3), Z(2.78));
    c.fill();
    c.fillStyle = 'rgba(150,170,190,0.3)';
    c.beginPath();
    c.moveTo(X(20.3), Z(3.32));
    c.bezierCurveTo(X(21.6), Z(3.28), X(22.8), Z(3.1), X(23.4), Z(2.9));
    c.lineTo(X(23.2), Z(2.82));
    c.bezierCurveTo(X(22.4), Z(3.0), X(21.4), Z(3.12), X(20.4), Z(3.15));
    c.fill();
    for (const yd of [-24.95, -1.25, 0.35, 18.6]) { junta(c, X(yd), Z(3.2), X(yd), Z(1.1), 0.55, 2); junta(c, X(yd + 0.85), Z(3.2), X(yd + 0.85), Z(1.1), 0.55, 2); }
    junta(c, 0, Z(3.35), X(18.5), Z(3.35), 0.25, 2);
  };
  const lib = librea('cr400af2', y0, L, H, pinta, 0.2, 0.5);
  // Morro largo de «delfín»: el techo baja suave desde 14 m del extremo hasta la nariz baja y redonda (medido sobre la foto).
  p.add(lib, casco([
    {y: 0.0, w: 1.6, h: 3.1, z0: 0.95, n: 5},
    {y: 0.2, w: 1.68, h: 3.15, z0: 0.9, n: 5.5},
    {y: 14.0, w: 1.68, h: 3.15, z0: 0.9, n: 5.5},
    {y: 17.0, w: 1.67, h: 3.02, z0: 0.9, n: 4.8},
    {y: 19.5, w: 1.64, h: 2.72, z0: 0.9, n: 4},
    {y: 21.5, w: 1.56, h: 2.3, z0: 0.92, n: 3.4},
    {y: 23.3, w: 1.4, h: 1.85, z0: 0.94, n: 2.9},
    {y: 24.8, w: 1.18, h: 1.42, z0: 0.96, n: 2.6},
    {y: 26.0, w: 0.92, h: 1.08, z0: 1.0, n: 2.4},
    {y: 26.9, w: 0.6, h: 0.76, z0: 1.08, n: 2.2},
    {y: 27.3, w: 0.15, h: 0.2, z0: 1.32, n: 2},
  ], y0, L, H, 12));
  p.add(lib, casco([
    {y: -25.4, w: 1.6, h: 3.1, z0: 0.95, n: 5},
    {y: -25.2, w: 1.68, h: 3.15, z0: 0.9, n: 5.5},
    {y: -0.55, w: 1.68, h: 3.15, z0: 0.9, n: 5.5},
    {y: -0.35, w: 1.6, h: 3.1, z0: 0.95, n: 5},
  ], y0, L, H, 4));
  fuelle(p, -0.2, 1.0, 2.8, 2.8);
  // Tapa del enganche: «nariz» plateada brillante que sobresale bajo el morro (como en la foto).
  const nariz = new THREE.SphereGeometry(1, 32, 20);
  nariz.scale(0.78, 1.25, 0.42);
  p.add(Mx.cromo(), nariz, [0, 26.2, 1.38]);
  for (const s of [-1, 1]) {
    const f = new THREE.SphereGeometry(1, 16, 10);
    f.scale(0.12, 0.32, 0.07);
    p.add(Mx.faro(), f, [s * 0.95, 25.1, 2.0], [0, 0, -s * 0.5]);
  }
  for (const yb of [3.1, 20.6, -22.4, -3.0]) bogie(p, yb, 2.5, 0.46, '#2A2D30');
  for (const [a, b] of [[4.9, 18.8], [-20.6, -4.8]]) p.caja(Mx.gris('#3A3E42'), 2.9, b - a, 0.35, [0, (a + b) / 2, 0.85]);
  p.caja(Mx.negro(), 1.6, 3.0, 0.3, [0, 24.4, 0.95]);
  pantografo(p, -12.5, 4.05, 1, 1.4);
  p.add(lib, casco([
    {y: -15.2, w: 0.05, h: 0.05, z0: 4.02, n: 3}, {y: -14.4, w: 0.85, h: 0.35, z0: 3.9, n: 3}, {y: -10.6, w: 0.85, h: 0.35, z0: 3.9, n: 3},
    {y: -9.8, w: 0.05, h: 0.05, z0: 4.02, n: 3},
  ], y0, L, H, 6, 24));
  for (const y of [-18, 6, 13]) p.caja(Mx.gris('#9DA2A7'), 1.1, 2.0, 0.14, [0, y, 4.05]);
  return p.grupo(L, {tipo: 'locomotora'});
};

/**
 * LNER clase A4 nº 4468 «Mallard» (1938), récord de velocidad del vapor. Locomotora 4-6-2 carenada (motrices de 6 ft 8 in)
 * con ténder de pasillo: 21,65 m, techo de la cabina a 4,0 m. Azul «garter» con el morro negro en cuña, filetes rojo y
 * blanco, ruedas rojas con llanta pulida (librea restaurada del NRM).
 */
const mallard = () => {
  const p = new Pieza();
  const y0 = 0;
  const L = 21.7;
  const H = 4.1;
  const azul = '#1F5CA6';
  const pinta: Pinta = (c, X, Z, w, h) => {
    c.fillStyle = azul;
    c.fillRect(0, 0, w, h);
    // Cuña negra del morro: delante de una curva que baja desde el techo, junto a la chimenea, al tope del morro.
    const borde = (dz: number) => {
      c.beginPath();
      c.moveTo(X(17.4 + dz), 0);
      c.bezierCurveTo(X(18.2 + dz), Z(3.4), X(19.6 + dz), Z(2.4), X(21.0 + dz), Z(1.2));
    };
    c.fillStyle = '#121314';
    borde(0);
    c.lineTo(w, h);
    c.lineTo(w, 0);
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = '#C8202A';
    borde(-0.04);
    c.stroke();
    c.lineWidth = 2.5;
    c.strokeStyle = '#F1F1F1';
    borde(-0.09);
    c.stroke();
    // Filetes del faldón y de la cabina, ventanas de la cabina y del ténder de pasillo.
    for (const [z, col] of [[1.98, '#F1F1F1'], [2.02, '#C8202A']] as const) { c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.moveTo(X(11.4), Z(z)); c.lineTo(X(19.4), Z(z)); c.stroke(); }
    ventana(c, X(9.25), Z(3.65), X(10.35) - X(9.25), Z(3.0) - Z(3.65), 6, '#0C1E3A');
    c.fillStyle = '#0E1012';
    rr(c, X(14.8), Z(3.35), X(16.6) - X(14.8), Z(3.05) - Z(3.35), 3);
    c.fill();
    c.strokeStyle = '#C9A44A';
    c.lineWidth = 2;
    c.stroke();
    for (let y = 9; y < 21; y += 0.45) junta(c, X(y), Z(3.6), X(y + 0.05), Z(1.95), 0.12, 1);
    c.fillStyle = '#C9A44A';
    for (let y = 1; y < 7.6; y += 1.6) c.fillRect(X(y), Z(2.55), X(y + 0.9) - X(y), 4);
  };
  const lib = librea('mallard', y0, L, H, pinta, 0.24, 0.1);
  // Carenado: cabina, envolvente de la caldera y cuña del morro.
  p.add(lib, casco([
    {y: 8.75, w: 1.36, h: 2.9, z0: 1.12, n: 6},
    {y: 8.95, w: 1.38, h: 2.92, z0: 1.1, n: 7},
    {y: 11.0, w: 1.38, h: 2.92, z0: 1.1, n: 7},
    {y: 11.6, w: 1.4, h: 2.15, z0: 1.88, n: 3.2},
    {y: 16.4, w: 1.4, h: 2.15, z0: 1.88, n: 3.2},
    {y: 18.0, w: 1.4, h: 2.3, z0: 1.62, n: 3.3},
    {y: 19.5, w: 1.38, h: 2.35, z0: 1.3, n: 3.3},
    {y: 20.6, w: 1.3, h: 1.95, z0: 1.05, n: 3.0},
    {y: 21.25, w: 1.05, h: 1.25, z0: 0.98, n: 2.6},
    {y: 21.6, w: 0.5, h: 0.5, z0: 1.12, n: 2.2},
    {y: 21.68, w: 0.08, h: 0.08, z0: 1.33, n: 2},
  ], y0, L, H, 10));
  // Ténder de pasillo.
  p.add(lib, casco([
    {y: 0.05, w: 1.3, h: 2.75, z0: 1.1, n: 6}, {y: 0.25, w: 1.37, h: 2.8, z0: 1.05, n: 7}, {y: 8.25, w: 1.37, h: 2.8, z0: 1.05, n: 7},
    {y: 8.45, w: 1.3, h: 2.75, z0: 1.1, n: 6},
  ], y0, L, H, 4));
  p.caja(M.carbon(), 2.0, 3.0, 0.25, [0, 5.6, 3.85]);
  fuelle(p, 8.6, 1.4, 2.2, 1.0);
  // Bastidores, ruedas y mecanismo.
  const rojo = M.pintura('#B3202A', 0.4);
  const negro = Mx.negro();
  for (const s of [-1, 1]) {
    p.caja(negro, 0.08, 9.5, 0.55, [s * 0.62, 15.0, 1.15]);
    p.caja(negro, 0.08, 8.0, 0.45, [s * 0.68, 4.2, 0.95]);
    const pins: V3[] = [];
    for (const [k, y] of [13.35, 15.45, 17.55].entries()) pins.push(motriz(p, rojo, 1.016, [s * 0.75, y, 1.016], 22, Math.PI / 2 + k * 0));
    for (const y of [19.6, 20.6]) p.rueda(rojo, M.hierroClaro(), 0.49, [s * 0.72, y, 0.49], 10, 0.12);
    p.rueda(rojo, M.hierroClaro(), 0.56, [s * 0.72, 10.6, 0.56], 12, 0.12);
    for (const y of [1.2, 3.1, 5.3, 7.3]) p.rueda(rojo, M.hierroClaro(), 0.635, [s * 0.72, y, 0.635], 12, 0.12);
    // Bielas de acoplamiento y biela motriz hasta la cruceta; cilindro bajo el faldón.
    p.barra(M.hierroClaro(), [pins[0][0] + s * 0.06, pins[0][1], pins[0][2]], [pins[2][0] + s * 0.06, pins[2][1], pins[2][2]], 0.05);
    p.barra(M.hierroClaro(), [s * 0.95, 18.9, 1.0], [pins[1][0] + s * 0.12, pins[1][1], pins[1][2]], 0.055);
    p.cil(negro, 0.33, 1.1, [s * 1.0, 19.5, 1.0], 'y', 24);
    p.caja(M.hierroClaro(), 0.06, 1.6, 0.06, [s * 1.0, 18.3, 1.12]);
    p.barra(M.cobre(), [s * 1.1, 21.4, 0.5], [s * 1.1, 17.0, 0.55], 0.025);
  }
  // Topes, faroles, enganche y chimenea doble asomando del carenado.
  for (const s of [-1, 1]) {
    p.cil(lib, 0.11, 0.55, [s * 0.88, 21.45, 1.05], 'y', 16);
    p.cil(Mx.cromo(), 0.22, 0.06, [s * 0.88, 21.75, 1.05], 'y', 24);
    p.cil(Mx.porcelana(), 0.1, 0.22, [s * 0.65, 21.35, 1.55], 'z', 14);
  }
  p.torno(negro, [[0.42, 0], [0.4, 0.12], [0.3, 0.16]], [0, 18.4, 3.92]);
  p.caja(Mx.cromo(), 0.04, 0.04, 0.25, [0, 18.9, 4.0]);
  return p.grupo(L, {tipo: 'locomotora'});
};

/**
 * Pennsylvania Railroad GG1 (1934): eléctrica 2-C+C-2 de cabina central y capós redondeados (carrocería de R. Loewy).
 * 24,23 m (79 ft 6 in), motrices de 57 in. Rojo toscano con cinco filetes dorados que convergen en los extremos
 * (nº 4890, foto de referencia). Pantógrafos de rombo sobre los capós.
 */
const gg1 = () => {
  const p = new Pieza();
  const L = 24.23;
  const H = 4.6;
  const pinta: Pinta = (c, X, Z, w, h) => {
    c.fillStyle = '#5A1C17';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 3;
    c.strokeStyle = '#D7B04A';
    for (let i = 0; i < 5; i++) {
      const z = 1.95 + i * 0.1;
      for (const lado of [-1, 1]) {
        const ya = lado < 0 ? 0.25 : L - 0.25;
        const yb = lado < 0 ? 8.5 : L - 8.5;
        c.beginPath();
        c.moveTo(X(yb), Z(z));
        c.bezierCurveTo(X(yb + lado * 4.5), Z(z), X(ya - lado * 1.4), Z(z - 0.05), X(ya), Z(1.45 + i * 0.03));
        c.stroke();
      }
    }
    for (let i = 0; i < 5; i++) { const z = 1.95 + i * 0.1; c.beginPath(); c.moveTo(X(8.5), Z(z)); c.lineTo(X(L - 8.5), Z(z)); c.stroke(); }
    for (const y of [9.95, 13.15]) ventana(c, X(y), Z(4.35), X(y + 1.1) - X(y), Z(3.7) - Z(4.35), 7);
    for (const [a, b] of [[7.6, 9.4], [14.8, 16.6]]) for (let y = a; y < b; y += 0.075) junta(c, X(y), Z(3.75), X(y), Z(3.1), 0.55, 1.6);
    for (const y of [3.0, 6.0, 18.2, 21.2]) for (let x = 0; x < 3; x++) junta(c, X(y + x * 0.25), Z(3.6), X(y + x * 0.25), Z(3.2), 0.4, 1.2);
    for (let y = 0.5; y < L; y += 0.42) junta(c, X(y), Z(3.9), X(y), Z(1.6), 0.07, 1);
    junta(c, 0, Z(1.25), w, Z(1.25), 0.6, 2);
  };
  const lib = librea('gg1', 0, L, H, pinta, 0.28, 0.1);
  const secs: Sec[] = [
    {y: 0.0, w: 1.2, h: 2.3, z0: 1.3, n: 2.6},
    {y: 0.3, w: 1.45, h: 2.8, z0: 1.15, n: 3.4},
    {y: 1.0, w: 1.55, h: 2.9, z0: 1.1, n: 4},
    {y: 7.4, w: 1.58, h: 2.9, z0: 1.1, n: 4.4},
    {y: 9.3, w: 1.58, h: 2.98, z0: 1.1, n: 4.6},
    {y: 9.9, w: 1.58, h: 3.4, z0: 1.1, n: 5.5},
  ];
  p.add(lib, casco([...secs, ...secs.slice().reverse().map((s) => ({...s, y: L - s.y}))], 0, L, H, 8));
  const negro = Mx.negro();
  for (const s of [-1, 1]) {
    p.caja(negro, 0.12, L - 1.2, 0.3, [s * 1.2, L / 2, 1.05]);
    for (const y of [7.0, 8.65, 10.3, 13.93, 15.58, 17.23]) {
      p.add(M.hierroClaro(), anillo(0.724, 0.64, 0.14), [s * 0.75, y, 0.724]);
      p.cil(negro, 0.64, 0.1, [s * 0.75, y, 0.724], 'x', 32);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; p.cil(Mx.gris('#2A2A2A'), 0.09, 0.12, [s * 0.8, y + Math.cos(a) * 0.4, 0.724 + Math.sin(a) * 0.4], 'x', 10); }
      p.cil(M.hierro(), 0.22, 0.2, [s * 0.85, y, 0.724], 'x', 16);
    }
    for (const y of [2.2, 3.6, L - 3.6, L - 2.2]) p.rueda(negro, M.hierroClaro(), 0.457, [s * 0.75, y, 0.457], 10, 0.12);
    for (const y of [3.0, L - 3.0, 8.65, 15.58]) p.caja(negro, 0.14, 2.6, 0.35, [s * 1.0, y, 1.0]);
  }
  for (const y of [0, L]) {
    const d = y === 0 ? -1 : 1;
    p.cil(Mx.cromo(), 0.25, 0.1, [0, y + d * 0.05, 3.3], 'y', 24);
    p.cil(Mx.faro(), 0.2, 0.11, [0, y + d * 0.07, 3.3], 'y', 24);
    p.caja(M.pintura('#B3202A', 0.4), 0.42, 0.04, 0.42, [0, y + d * 0.06, 2.62]);
    for (let k = 0; k < 5; k++) p.caja(M.hierroClaro(), 0.45, 0.04, 0.03, [0, y + d * 0.12, 1.75 + k * 0.32]);
    p.caja(negro, 2.6, 0.5, 0.75, [0, y - d * 0.05, 0.85]);
    p.caja(negro, 0.3, 0.6, 0.25, [0, y + d * 0.35, 0.9]);
    for (const s of [-1, 1]) p.caja(negro, 0.35, 0.3, 0.6, [s * 1.1, y + d * 0.05, 0.7]);
  }
  pantografoRombo(p, 4.6, 3.98, 1.35);
  pantografoRombo(p, L - 4.6, 3.98, 1.35);
  return p.grupo(L, {tipo: 'locomotora'});
};

/**
 * EMD F7 A (1949), diésel-eléctrica de carrocería «cab unit» con morro de bulldog. 15,44 m, 3,25 m de ancho, 4,57 m de
 * alto; bogies Blomberg con ruedas de 40 in. Librea «warbonnet» del Santa Fe (nº 309 de la foto de referencia): morro y
 * cabina rojos con filetes amarillo y negro, laterales plateados con rejillas y ojos de buey.
 */
const f7 = () => {
  const p = new Pieza();
  const L = 15.6;
  const H = 4.6;
  const pinta: Pinta = (c, X, Z, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#E2E4E6');
    g.addColorStop(0.55, '#BFC3C7');
    g.addColorStop(1, '#9EA3A8');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let y = 0.2; y < 12; y += 0.07) junta(c, X(y), Z(3.1), X(y), Z(1.4), 0.07, 1);
    // Rejillas altas (radiadores) y ojos de buey.
    c.fillStyle = '#5F656B';
    c.fillRect(X(0.6), Z(4.15), X(11.2) - X(0.6), Z(3.55) - Z(4.15));
    for (let y = 0.6; y < 11.2; y += 0.06) junta(c, X(y), Z(4.15), X(y), Z(3.55), 0.35, 1);
    for (let z = 3.6; z < 4.15; z += 0.06) junta(c, X(0.6), Z(z), X(11.2), Z(z), 0.25, 1);
    for (const y of [3.4, 7.4]) {
      c.beginPath();
      c.ellipse(X(y), Z(2.8), X(y + 0.32) - X(y), Z(2.5) - Z(2.8), 0, 0, 7);
      c.fillStyle = '#20282E';
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = '#7C8288';
      c.stroke();
    }
    // Warbonnet: rojo por delante de una pluma que baja hacia atrás; amarillo y negro en el borde.
    const pluma = (dy: number) => {
      c.beginPath();
      c.moveTo(X(12.55 + dy), 0);
      c.bezierCurveTo(X(12.0 + dy), Z(3.6), X(10.5 + dy), Z(2.2), X(8.6 + dy), Z(1.25));
    };
    c.fillStyle = '#B5121B';
    pluma(0);
    c.lineTo(w, h);
    c.lineTo(w, 0);
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = '#F2C21B';
    pluma(-0.06);
    c.stroke();
    c.lineWidth = 2.5;
    c.strokeStyle = '#111';
    pluma(-0.14);
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = '#F2C21B';
    c.beginPath();
    c.moveTo(X(9.2), Z(1.55));
    c.lineTo(X(15.5), Z(1.55));
    c.stroke();
    ventana(c, X(12.75), Z(3.95), X(13.6) - X(12.75), Z(3.35) - Z(3.95), 6);
    ventana(c, X(13.85), Z(3.95), X(14.35) - X(13.85), Z(3.45) - Z(3.95), 6);
    junta(c, X(12.6), Z(3.3), X(12.6), Z(1.4), 0.6, 2);
    c.fillStyle = '#2B2F33';
    c.fillRect(0, Z(1.4), w, h - Z(1.4));
  };
  const lib = librea('f7', 0, L, H, pinta, 0.3, 0.35);
  p.add(lib, casco([
    {y: 0.0, w: 1.5, h: 3.2, z0: 1.3, n: 6},
    {y: 0.15, w: 1.6, h: 3.3, z0: 1.27, n: 7},
    {y: 11.0, w: 1.6, h: 3.3, z0: 1.27, n: 7},
    {y: 12.4, w: 1.6, h: 3.28, z0: 1.27, n: 5.5},
    {y: 13.4, w: 1.56, h: 3.05, z0: 1.27, n: 4.4},
    {y: 14.25, w: 1.46, h: 2.35, z0: 1.27, n: 3.3},
    {y: 14.9, w: 1.32, h: 1.95, z0: 1.3, n: 3.0},
    {y: 15.35, w: 0.98, h: 1.5, z0: 1.36, n: 2.6},
    {y: 15.52, w: 0.35, h: 0.7, z0: 1.62, n: 2.2},
  ], 0, L, H, 10));
  const negro = Mx.negro();
  // Faldón y piloto (quitapiedras) del frente, enganche, faro doble en el morro y sobre la cabina, bocina.
  p.caja(negro, 3.1, 14.2, 0.32, [0, 7.4, 1.2]);
  p.caja(negro, 3.0, 0.7, 0.75, [0, 15.05, 0.72], [-0.35, 0, 0]);
  for (let k = -4; k <= 4; k++) p.caja(M.hierroClaro(), 0.05, 0.05, 0.62, [k * 0.32, 15.3, 0.72], [-0.35, 0, 0]);
  p.caja(negro, 3.1, 0.25, 0.28, [0, 15.3, 1.2]);
  p.caja(negro, 0.3, 0.8, 0.28, [0, 15.6, 0.95]);
  p.cil(Mx.cromo(), 0.2, 0.08, [0, 15.42, 2.45], 'y', 24);
  p.cil(Mx.faro(), 0.16, 0.09, [0, 15.44, 2.45], 'y', 24);
  p.cil(Mx.cromo(), 0.16, 0.25, [0, 13.75, 4.32], 'y', 20);
  p.cil(Mx.faro(), 0.12, 0.26, [0, 13.76, 4.32], 'y', 20);
  for (const s of [-1, 1]) p.cil(Mx.cromo(), 0.06, 0.5, [s * 0.25, 12.6, 4.6], 'y', 10, 0.1);
  // Bogies Blomberg: bastidor fundido, muelles helicoidales, cajas de grasa, ruedas de 40 in.
  for (const yb of [3.2, 11.6]) {
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) {
        p.rueda(negro, M.hierroClaro(), 0.508, [s * 0.75, yb + e * 1.37, 0.508], 0, 0.13);
        p.cil(negro, 0.46, 0.08, [s * 0.75, yb + e * 1.37, 0.508], 'x', 28);
        p.caja(negro, 0.3, 0.42, 0.42, [s * 1.0, yb + e * 1.37, 0.55]);
      }
      p.caja(negro, 0.16, 3.5, 0.3, [s * 1.05, yb, 0.92]);
      for (const e of [-0.5, 0.5]) for (let k = 0; k < 6; k++) p.add(M.hierroClaro(), new THREE.TorusGeometry(0.12, 0.025, 6, 14), [s * 1.05, yb + e, 0.62 + k * 0.05]);
    }
    p.caja(negro, 2.2, 0.6, 0.3, [0, yb, 0.95]);
  }
  p.caja(Mx.gris('#55595D'), 2.2, 3.4, 0.6, [0, 7.4, 0.75]);
  // Techo: ventiladores del radiador y freno dinámico.
  for (const y of [1.6, 3.3, 5.0]) {
    p.cil(Mx.gris('#7D8287'), 0.55, 0.12, [0, y, 4.6], 'z', 28);
    for (let k = 0; k < 6; k++) p.caja(negro, 1.0, 0.04, 0.02, [0, y - 0.4 + k * 0.16, 4.66]);
  }
  p.caja(Mx.gris('#8E9398'), 1.6, 2.6, 0.15, [0, 8.4, 4.58]);
  return p.grupo(L, {tipo: 'locomotora'});
};

/**
 * Central Pacific nº 60 «Jupiter» (1868), una de las dos locomotoras de Promontory Summit (10-5-1869). 4-4-0 americana
 * de leña: chimenea de globo, gran farol, domos de latón, cabina de madera y ténder de cuatro ejes con leña; motrices de
 * 60 in. Colores de la réplica de 1979 del Golden Spike National Historical Park (foto de referencia).
 */
const jupiter = () => {
  const p = new Pieza();
  const azul = M.pintura('#1F3E8C', 0.35);
  const rojo = M.pintura('#B22421', 0.4);
  const negro = Mx.negro();
  const caldera = M.pintura('#26282C', 0.32);
  // Caldera, caja de humos y hogar.
  p.cil(caldera, 0.62, 4.6, [0, 13.6, 2.3], 'y', 40, 0.6);
  for (const t of [11.8, 12.9, 14.0, 15.1]) p.cil(M.laton(), 0.635, 0.06, [0, t, 2.3], 'y', 40);
  p.cil(negro, 0.66, 1.0, [0, 16.3, 2.3], 'y', 40);
  p.cil(negro, 0.68, 0.1, [0, 16.82, 2.3], 'y', 40);
  p.caja(caldera, 1.25, 1.6, 1.5, [0, 10.6, 2.15]);
  // Chimenea de globo (chispero), farol, domos, campana y silbato.
  p.cil(negro, 0.2, 0.7, [0, 16.3, 3.25], 'z', 24);
  p.torno(negro, [[0.2, 0], [0.32, 0.25], [0.7, 1.05], [0.75, 1.2], [0.7, 1.28], [0.2, 1.3]], [0, 16.3, 3.55]);
  p.torno(M.laton(), [[0.76, 0], [0.8, 0.05], [0.76, 0.1]], [0, 16.3, 4.7]);
  p.caja(rojo, 0.75, 0.75, 0.8, [0, 16.55, 3.45]);
  p.caja(M.laton(), 0.85, 0.85, 0.08, [0, 16.55, 3.88]);
  p.torno(M.laton(), [[0.35, 0], [0.25, 0.3], [0.05, 0.42]], [0, 16.55, 3.9]);
  p.cil(Mx.faro(), 0.28, 0.06, [0, 16.94, 3.45], 'y', 24);
  p.torno(M.laton(), [[0.36, 0], [0.36, 0.45], [0.28, 0.6], [0.12, 0.7], [0, 0.72]], [0, 12.6, 2.85]);
  p.torno(azul, [[0.3, 0], [0.3, 0.35], [0.22, 0.5], [0, 0.55]], [0, 14.6, 2.85]);
  p.torno(M.laton(), [[0.1, 0], [0.2, 0.05], [0.22, 0.25], [0.1, 0.32]], [0, 14.6, 3.4]);
  p.torno(M.laton(), [[0.04, 0], [0.2, 0.1], [0.22, 0.32], [0.05, 0.36]], [0, 13.6, 3.05]);
  p.cil(M.laton(), 0.05, 0.4, [0, 11.5, 3.2], 'z', 12);
  // Cabina de madera con ventanas y tejado curvo.
  p.caja(azul, 2.0, 1.9, 1.75, [0, 9.1, 3.05]);
  for (const s of [-1, 1]) {
    p.caja(M.cristal(), 0.03, 0.55, 0.5, [s * 1.01, 9.45, 3.4]);
    p.caja(M.cristal(), 0.03, 0.55, 0.5, [s * 1.01, 8.75, 3.4]);
    p.caja(M.laton(), 0.03, 1.8, 0.04, [s * 1.02, 9.1, 2.3]);
    p.caja(M.madera('#8A5A2E'), 0.04, 1.92, 0.12, [s * 1.02, 9.1, 3.85]);
  }
  p.add(M.madera('#5C3A1E'), new THREE.CylinderGeometry(1.5, 1.5, 2.3, 32, 1, false, -0.75, 1.5), [0, 9.1, 2.6], [0, 0, 0]);
  // Bastidor, cilindros, ruedas y bielas.
  const pins: V3[] = [];
  for (const s of [-1, 1]) {
    p.caja(negro, 0.08, 8.0, 0.25, [s * 0.65, 12.9, 1.3]);
    p.cil(caldera, 0.3, 0.95, [s * 0.98, 15.3, 1.3], 'y', 24);
    for (const e of [-1, 1]) p.cil(M.laton(), 0.32, 0.05, [s * 0.98, 15.3 + e * 0.48, 1.3], 'y', 24);
    const a = motriz(p, rojo, 0.76, [s * 0.78, 12.4, 0.76], 16, 0.4);
    const b = motriz(p, rojo, 0.76, [s * 0.78, 10.55, 0.76], 16, 0.4);
    pins.push(a, b);
    p.barra(M.hierroClaro(), [a[0] + s * 0.06, a[1], a[2]], [b[0] + s * 0.06, b[1], b[2]], 0.045);
    p.barra(M.hierroClaro(), [s * 0.98, 14.7, 1.3], [a[0] + s * 0.12, a[1], a[2]], 0.05);
    p.caja(M.hierroClaro(), 0.06, 1.0, 0.08, [s * 0.98, 14.4, 1.35]);
    for (const y of [15.0, 16.0]) p.rueda(rojo, M.hierroClaro(), 0.38, [s * 0.7, y, 0.38], 10, 0.1);
    p.caja(M.laton(), 0.04, 3.0, 0.05, [s * 0.66, 13.8, 1.75]);
    p.barra(M.laton(), [s * 0.66, 12.0, 2.05], [s * 0.66, 16.0, 2.05], 0.02);
    p.caja(rojo, 0.42, 3.0, 0.05, [s * 0.95, 13.8, 1.62]);
  }
  // Quitavacas (piloto) de listones y viga delantera.
  p.caja(rojo, 2.1, 0.25, 0.3, [0, 16.9, 1.15]);
  for (let k = -5; k <= 5; k++) p.barra(azul, [k * 0.17, 16.95, 1.05], [k * 0.15, 17.75, 0.15], 0.035);
  p.barra(azul, [-0.95, 17.0, 1.0], [0, 17.8, 0.15], 0.04);
  p.barra(azul, [0.95, 17.0, 1.0], [0, 17.8, 0.15], 0.04);
  // Ténder de leña.
  const zt = 1.1;
  p.caja(negro, 2.1, 6.3, 0.25, [0, 4.8, zt]);
  for (const s of [-1, 1]) {
    p.caja(azul, 0.08, 6.2, 1.05, [s * 1.04, 4.8, zt + 0.65]);
    p.caja(M.laton(), 0.09, 6.0, 0.05, [s * 1.05, 4.8, zt + 1.12]);
    p.caja(rojo, 0.09, 5.8, 0.18, [s * 1.05, 4.8, zt + 0.5]);
    for (const y of [2.5, 3.75, 5.85, 7.1]) p.rueda(rojo, M.hierroClaro(), 0.42, [s * 0.7, y, 0.42], 0, 0.1);
    for (const y of [3.1, 6.5]) p.caja(negro, 0.12, 1.9, 0.25, [s * 0.92, y, 0.55]);
  }
  for (const e of [-1, 1]) p.caja(azul, 2.1, 0.08, 1.05, [0, 4.8 + e * 3.1, zt + 0.65]);
  for (let k = 0; k < 26; k++) {
    const yy = 5.3 + ((k % 5) - 2) * 0.55;
    p.cil(M.madera('#7A5532'), 0.12 + (k % 3) * 0.02, 1.9, [-0.7 + ((k * 7) % 12) * 0.12, yy, zt + 1.25 + Math.floor(k / 9) * 0.18], 'x', 9);
  }
  p.caja(azul, 1.9, 2.0, 0.6, [0, 2.8, zt + 1.4]);
  return p.grupo(16.25, {tipo: 'locomotora'});
};

/**
 * GNR nº 1 «Stirling Single» (1870): 4-2-2 de Patrick Stirling con una sola rueda motriz de 8 ft 1 in bajo un gran
 * cubrerruedas ranurado, cilindros exteriores, caldera sin domo y ténder de seis ruedas. Verde GNR con filetes negros y
 * blancos y bastidor marrón (conservada en el NRM, York).
 */
const stirling = () => {
  const p = new Pieza();
  const verde = M.pintura('#3E7C2E', 0.35);
  const marron = M.pintura('#5C2A1A', 0.45);
  const negro = Mx.negro();
  const rojo = M.pintura('#B3202A', 0.4);
  p.cil(verde, 0.64, 5.4, [0, 12.6, 2.45], 'y', 40);
  for (const t of [10.4, 11.9, 13.4, 14.9]) p.cil(negro, 0.655, 0.07, [0, t, 2.45], 'y', 40);
  p.cil(negro, 0.67, 1.1, [0, 15.75, 2.4], 'y', 40);
  p.caja(verde, 1.35, 1.3, 1.45, [0, 9.4, 2.35]);
  p.torno(M.laton(), [[0.3, 0], [0.3, 0.35], [0.22, 0.6], [0.12, 0.7], [0.05, 0.85]], [0, 9.6, 3.05]);
  chimenea(p, negro, [0, 15.8, 3.0], 0.24, 1.0, negro, false);
  // Cabina abierta con anteojos.
  p.caja(verde, 2.2, 0.1, 1.4, [0, 8.75, 3.3]);
  for (const s of [-1, 1]) {
    p.cil(M.cristal(), 0.18, 0.04, [s * 0.5, 8.8, 3.55], 'y', 20);
    p.cil(M.laton(), 0.2, 0.03, [s * 0.5, 8.82, 3.55], 'y', 20);
    p.caja(verde, 0.08, 1.2, 0.85, [s * 1.07, 8.2, 2.95]);
  }
  p.caja(verde, 2.3, 1.5, 0.08, [0, 8.25, 4.05]);
  for (const s of [-1, 1]) {
    p.caja(marron, 0.1, 8.6, 0.55, [s * 0.75, 12.2, 1.2]);
    // Rueda motriz única con su cubrerruedas ranurado.
    const pin = motriz(p, verde, 1.23, [s * 0.82, 11.2, 1.23], 24, -0.6);
    const base = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
    p.add(verde, new THREE.CylinderGeometry(1.36, 1.36, 0.5, 40, 1, true, -Math.PI / 2, Math.PI), [s * 0.82, 11.2, 1.23], [0, 0, -Math.PI / 2]);
    const cara = new THREE.Shape();
    cara.absarc(0, 0, 1.36, 0, Math.PI, false);
    cara.lineTo(1.36, 0);
    for (let k = 0; k < 13; k++) {
      const a = 0.2 + (k / 12) * (Math.PI - 0.4);
      const h = new THREE.Path();
      h.absellipse(Math.cos(a) * 1.08, Math.sin(a) * 1.08, 0.14, 0.045, 0, Math.PI * 2, true, a);
      cara.holes.push(h);
    }
    const gc = new THREE.ExtrudeGeometry(cara, {depth: 0.04, bevelEnabled: false, curveSegments: 40});
    gc.applyMatrix4(base);
    p.add(verde, gc, [s * 1.07 - 0.02, 11.2, 1.23]);
    p.add(negro, new THREE.CylinderGeometry(1.37, 1.37, 0.03, 40, 1, true, -Math.PI / 2, Math.PI), [s * 1.08, 11.2, 1.23], [0, 0, -Math.PI / 2]);
    p.cil(negro, 0.3, 1.0, [s * 1.0, 14.4, 1.25], 'y', 24);
    p.barra(M.hierroClaro(), [s * 1.02, 13.6, 1.25], [pin[0] + s * 0.14, pin[1], pin[2]], 0.05);
    p.caja(M.hierroClaro(), 0.06, 1.0, 0.08, [s * 1.02, 13.3, 1.32]);
    for (const y of [14.3, 15.6]) p.rueda(verde, M.hierroClaro(), 0.57, [s * 0.75, y, 0.57], 12, 0.12);
    p.rueda(verde, M.hierroClaro(), 0.62, [s * 0.75, 9.1, 0.62], 12, 0.12);
  }
  p.caja(rojo, 2.3, 0.15, 0.4, [0, 16.5, 1.15]);
  for (const s of [-1, 1]) { p.cil(negro, 0.09, 0.45, [s * 0.85, 16.75, 1.15], 'y', 14); p.cil(M.hierroClaro(), 0.18, 0.05, [s * 0.85, 17.0, 1.15], 'y', 20); }
  // Ténder de seis ruedas.
  p.caja(marron, 2.1, 6.2, 0.3, [0, 4.4, 1.15]);
  for (const s of [-1, 1]) {
    p.caja(verde, 0.08, 6.0, 1.0, [s * 1.05, 4.4, 1.8]);
    p.caja(negro, 0.09, 5.8, 0.04, [s * 1.06, 4.4, 2.2]);
    p.caja(M.hierroClaro(), 0.09, 5.8, 0.025, [s * 1.065, 4.4, 2.17]);
    for (const y of [2.4, 4.4, 6.4]) p.rueda(verde, M.hierroClaro(), 0.6, [s * 0.75, y, 0.6], 12, 0.12);
    for (const y of [2.4, 4.4, 6.4]) p.caja(negro, 0.15, 0.4, 0.3, [s * 0.95, y, 0.65]);
  }
  for (const e of [-1, 1]) p.caja(verde, 2.1, 0.08, 1.0, [0, 4.4 + e * 3.0, 1.8]);
  p.caja(M.carbon(), 1.9, 3.0, 0.4, [0, 5.6, 2.35]);
  p.caja(rojo, 2.3, 0.12, 0.35, [0, 1.3, 1.15]);
  return p.grupo(15.9, {tipo: 'locomotora'});
};

// ══ LOCOMOTORAS 1838–1892 (ampliación) ═════════════════════════════════════════════════════
/** Ténder de seis ruedas de chapa (segunda mitad del s. XIX): bastidor, cajas de grasa, costados con filete y carbón. */
const tenderChapa = enCtx('tender', (p: Pieza, y0: number, L: number, ancho: number, alto: number, r: number, cuerpo: THREE.Material, bastidor: THREE.Material,
  ejes: number[], filete?: THREE.Material) => {
  const zb = r + 0.35;
  p.caja(bastidor, ancho - 0.1, L, 0.28, [0, y0, zb]);
  for (const s of [-1, 1]) {
    p.caja(cuerpo, 0.07, L, alto, [s * (ancho / 2 - 0.035), y0, zb + 0.14 + alto / 2]);
    if (filete) p.caja(filete, 0.08, L - 0.2, 0.04, [s * (ancho / 2 - 0.03), y0, zb + 0.14 + alto * 0.85]);
    for (const e of ejes) {
      p.rueda(bastidor, M.hierroClaro(), r, [s * 0.72, y0 + e, r], 12, 0.12);
      p.caja(M.hierro(), 0.16, 0.36, 0.3, [s * 0.92, y0 + e, r + 0.05]);
    }
    p.caja(bastidor, 0.08, L - 0.3, 0.42, [s * 0.86, y0, r + 0.1]);
  }
  for (const e of [-1, 1]) p.caja(cuerpo, ancho, 0.07, alto, [0, y0 + e * (L / 2 - 0.035), zb + 0.14 + alto / 2]);
  p.caja(M.carbon(), ancho - 0.25, L * 0.45, 0.35, [0, y0 + L * 0.2, zb + 0.14 + alto]);
  for (const s of [-1, 1]) p.cil(M.hierro(), 0.09, 0.4, [s * 0.75, y0 - L / 2 - 0.2, zb], 'y', 14);
});
/** Topes y testero delantero: viga pintada con dos topes de platillo. */
const testero = enCtx('buffer beam', (p: Pieza, y: number, z: number, m: THREE.Material, ancho = 2.2) => {
  p.caja(m, ancho, 0.15, 0.38, [0, y, z]);
  for (const s of [-1, 1]) {
    p.cil(M.hierro(), 0.08, 0.4, [s * 0.8, y + 0.27, z], 'y', 14);
    p.cil(M.hierroClaro(), 0.18, 0.05, [s * 0.8, y + 0.48, z], 'y', 20);
  }
});

/**
 * LMR 57 «Lion» (Todd, Kitson & Laird, 1838), Liverpool & Manchester Railway. 0-4-2: motrices acopladas de 5 ft (1,524 m)
 * y portadoras traseras de 3 ft 1 in (0,94 m); cilindros interiores de 14 × 18 in; hogar alto con la cubierta de cobre en
 * cúpula que le pusieron en Crewe en 1930; caldera forrada de duelas de madera como en el Museum of Liverpool. Bastidor exterior (sándwich de madera y chapa) y ténder de cuatro ruedas.
 * Fuente: Wikipedia «LMR 57 Lion» (Museum of Liverpool). Largo y proporciones medidos sobre la foto, ±10 %.
 */
const lion = () => {
  const p = new Pieza();
  const verde = M.pintura('#2F5A34', 0.38);
  const h = M.hierro();
  const negro = Mx.negro();
  const rM = 0.762;
  const rT = 0.47;
  const mad = M.madera('#6B4A2C');
  // Bastidor exterior y ruedas: dos ejes motrices acoplados delante, uno portador detrás del hogar.
  for (const s of [-1, 1]) {
    p.caja(mad, 0.1, 4.6, 0.36, [s * 0.86, 1.5, rM + 0.12]);
    p.caja(h, 0.02, 4.6, 0.3, [s * 0.92, 1.5, rM + 0.12]);
    const a = motriz(p, verde, rM, [s * 0.74, 2.9, rM], 16, 0.5);
    const b = motriz(p, verde, rM, [s * 0.74, 1.3, rM], 16, 0.5);
    p.barra(M.hierroClaro(), [a[0] + s * 0.07, a[1], a[2]], [b[0] + s * 0.07, b[1], b[2]], 0.04);
    p.rueda(verde, M.hierroClaro(), rT, [s * 0.72, -0.3, rT], 10, 0.11);
    // Guardabarros sobre las motrices.
    for (const y of [2.9, 1.3]) p.add(verde, new THREE.CylinderGeometry(rM + 0.08, rM + 0.08, 0.16, 28, 1, true, -Math.PI / 2, Math.PI), [s * 0.74, y, rM], [0, 0, -Math.PI / 2]);
  }
  // Caldera con aros de latón, caja de humos negra, chimenea alta y hogar con cúpula de cobre.
  p.cil(M.duelas(), 0.56, 2.5, [0, 2.15, 1.75], 'y', 36);
  for (const t of [-1.0, -0.33, 0.33, 1.0]) p.cil(M.laton(), 0.575, 0.05, [0, 2.15 + t, 1.75], 'y', 36);
  p.caja(negro, 1.3, 0.75, 1.45, [0, 3.75, 1.65]);
  p.cil(negro, 0.5, 0.06, [0, 4.14, 1.75], 'y', 32);
  chimenea(p, negro, [0, 3.8, 2.38], 0.2, 1.55, M.cobre());
  p.caja(verde, 1.35, 1.0, 1.35, [0, 0.4, 1.6]);
  p.torno(M.cobre(), [[0.62, 0], [0.62, 0.15], [0.45, 0.55], [0.2, 0.75], [0, 0.8]], [0, 0.4, 2.28]);
  p.torno(M.laton(), [[0.12, 0], [0.14, 0.25], [0.08, 0.4], [0, 0.42]], [0, 0.4, 3.05]);
  p.cil(M.laton(), 0.05, 0.35, [0.3, 0.4, 2.8], 'z', 12);
  // Estribo, barandilla del maquinista y testero.
  p.caja(M.madera('#5C3E24'), 2.0, 1.1, 0.06, [0, -0.45, 1.05]);
  for (const s of [-1, 1]) p.barra(h, [s * 0.95, -0.9, 1.05], [s * 0.95, -0.9, 2.1], 0.025);
  p.barra(h, [-0.95, -0.9, 2.1], [0.95, -0.9, 2.1], 0.025);
  testero(p, 4.2, rM + 0.15, M.pintura('#9C2A20', 0.45), 2.0);
  // Ténder de cuatro ruedas (el actual, rehecho en Crewe en 1930).
  tender(p, -2.6, 3.0, 2.0, 0.5, M.pintura('#2F5A34', 0.5), false);
  return p.grupo(8.7, {tipo: 'locomotora'});
};

/**
 * Crampton nº 80 «Le Continent» (J.-F. Cail, 1852), Chemin de fer de Paris à Strasbourg; conservada en la Cité du Train
 * (Mulhouse). Tipo Crampton 4-2-0: un único eje motriz de gran diámetro DETRÁS del hogar (2,30 m según fr.wikipedia;
 * 2,14 m en otras series), caldera baja, cilindros exteriores a media locomotora y dos ejes portadores delante.
 * Colores de la foto de referencia (2003). Proporciones medidas sobre la foto, ±10 %.
 */
const crampton = () => {
  const p = new Pieza();
  const negro = Mx.negro();
  const rojo = M.pintura('#A3241E', 0.42);
  const verde = M.pintura('#3D4A33', 0.4);
  const h = M.hierro();
  const rM = 1.15;
  const rP = 0.6;
  for (const s of [-1, 1]) {
    p.caja(negro, 0.1, 7.2, 0.5, [s * 0.95, 1.55, 1.05]);
    const pin = motriz(p, negro, rM, [s * 1.08, -1.6, rM], 20, 0.7);
    // Cubrerruedas de la gran motriz.
    p.add(negro, new THREE.CylinderGeometry(rM + 0.08, rM + 0.08, 0.2, 36, 1, true, -Math.PI / 2, Math.PI), [s * 1.08, -1.6, rM], [0, 0, -Math.PI / 2]);
    p.caja(M.laton(), 0.03, 2.3, 0.04, [s * 1.2, -1.6, rM * 2 + 0.06]);
    for (const y of [2.6, 4.0]) p.rueda(negro, M.hierroClaro(), rP, [s * 0.8, y, rP], 12, 0.12);
    // Cilindro exterior inclinado y biela larga a la motriz trasera.
    p.cil(h, 0.24, 0.9, [s * 1.18, 1.0, 1.15], 'y', 24);
    for (const e of [-1, 1]) p.cil(M.laton(), 0.26, 0.05, [s * 1.18, 1.0 + e * 0.45, 1.15], 'y', 24);
    p.barra(M.hierroClaro(), [s * 1.25, 0.5, 1.15], [pin[0] + s * 0.12, pin[1], pin[2]], 0.05);
    p.caja(M.hierroClaro(), 0.06, 1.1, 0.08, [s * 1.22, 0.05, 1.22]);
    p.barra(M.cobre(), [s * 0.55, 3.6, 2.5], [s * 1.0, 1.4, 1.4], 0.05, 10);
  }
  // Caldera baja y larga, caja de humos, chimenea, domo y hogar entre los ejes.
  p.cil(negro, 0.62, 3.8, [0, 1.7, 1.95], 'y', 40);
  for (const t of [-1.4, -0.45, 0.45, 1.4]) p.cil(M.laton(), 0.635, 0.05, [0, 1.7 + t, 1.95], 'y', 40);
  p.cil(negro, 0.68, 0.9, [0, 4.0, 1.9], 'y', 40);
  p.cil(M.hierroClaro(), 0.5, 0.05, [0, 4.47, 1.9], 'y', 32);
  chimenea(p, negro, [0, 4.0, 2.55], 0.22, 1.6, M.laton());
  p.torno(M.laton(), [[0.3, 0], [0.3, 0.35], [0.22, 0.55], [0, 0.62]], [0, 2.5, 2.5]);
  p.caja(negro, 1.45, 1.1, 1.65, [0, -0.35, 1.9]);
  p.torno(M.laton(), [[0.22, 0], [0.22, 0.4], [0.14, 0.55], [0, 0.6]], [0, -0.35, 2.73]);
  p.cil(M.laton(), 0.05, 0.4, [0.35, -0.2, 2.9], 'z', 12);
  // Plataforma del maquinista con pantalla frontal (anteojos), sin techo.
  p.caja(M.madera('#5C3E24'), 2.3, 1.3, 0.07, [0, -2.55, 1.15]);
  p.caja(negro, 2.2, 0.08, 1.4, [0, -1.95, 2.5]);
  for (const s of [-1, 1]) p.cil(M.cristal(), 0.17, 0.04, [s * 0.5, -1.92, 2.75], 'y', 20);
  testero(p, 4.55, 1.1, rojo, 2.5);
  tenderChapa(p, -5.4, 4.0, 2.5, 1.0, 0.55, verde, negro, [-1.3, 0, 1.3], M.laton());
  return p.grupo(12.5, {tipo: 'locomotora'});
};

/**
 * Furness Railway nº 3 «Old Coppernob» (Edward Bury, 1846). 0-4-0 de bastidor de barras, motrices de 4 ft 9 in (1,448 m),
 * cilindros interiores de 14 × 24 in y el hogar «haycock» de cobre que le da el nombre. Conservada en el National Railway
 * Museum (York). Es la Bury mejor documentada que se conserva (sustituye a la «Bury 2-2-0 de 1837», sin fuente abierta).
 * Colores (rojo indio) de la foto de referencia (2011). Proporciones medidas sobre la foto, ±10 %.
 */
const coppernob = () => {
  const p = new Pieza();
  const rojo = M.pintura('#8E3A22', 0.4);
  const h = M.hierro();
  const rM = 0.724;
  for (const s of [-1, 1]) {
    // Bastidor de barras de Bury (barras de hierro, no chapa).
    p.barra(h, [s * 0.7, -0.9, rM + 0.25], [s * 0.7, 2.5, rM + 0.25], 0.05);
    p.barra(h, [s * 0.7, -0.9, rM - 0.25], [s * 0.7, 2.5, rM - 0.25], 0.04);
    const a = motriz(p, rojo, rM, [s * 0.78, 1.55, rM], 14, 0.2);
    const b = motriz(p, rojo, rM, [s * 0.78, 0.0, rM], 14, 0.2);
    p.barra(M.hierroClaro(), [a[0] + s * 0.07, a[1], a[2]], [b[0] + s * 0.07, b[1], b[2]], 0.04);
    p.add(rojo, new THREE.CylinderGeometry(rM + 0.07, rM + 0.07, 0.18, 28, 1, true, -Math.PI / 2, Math.PI), [s * 0.78, 0.0, rM], [0, 0, -Math.PI / 2]);
  }
  p.cil(rojo, 0.55, 2.1, [0, 1.25, 1.7], 'y', 36);
  for (const t of [-0.8, 0, 0.8]) p.cil(M.laton(), 0.565, 0.05, [0, 1.25 + t, 1.7], 'y', 36);
  p.cil(rojo, 0.6, 0.6, [0, 2.6, 1.65], 'y', 36);
  chimenea(p, Mx.negro(), [0, 2.6, 2.2], 0.18, 1.45, M.laton());
  // Hogar redondo con cúpula de cobre (haycock) y válvula de latón.
  p.cil(rojo, 0.7, 1.2, [0, -0.45, 1.5], 'z', 36);
  p.torno(M.cobre(), [[0.72, 0], [0.72, 0.35], [0.55, 0.85], [0.3, 1.1], [0, 1.18]], [0, -0.45, 2.1]);
  p.torno(M.laton(), [[0.1, 0], [0.12, 0.25], [0.06, 0.4], [0, 0.42]], [0, -0.45, 3.28]);
  p.caja(M.madera('#5C3E24'), 1.9, 0.9, 0.06, [0, -1.4, 1.0]);
  for (const s of [-1, 1]) p.barra(M.laton(), [s * 0.9, -1.8, 1.0], [s * 0.9, -1.8, 2.1], 0.025);
  testero(p, 2.95, rM + 0.1, rojo, 2.0);
  tenderChapa(p, -3.6, 3.5, 2.1, 0.95, 0.55, rojo, Mx.negro(), [-1.1, 0, 1.1]);
  return p.grupo(9.0, {tipo: 'locomotora'});
};

/**
 * «The General» (Rogers, Ketchum & Grosvenor, diciembre de 1855), Western & Atlantic Railroad: la locomotora del asalto de
 * Andrews (12-4-1862). 4-4-0 americana, motrices de 60 in (1,524 m), cilindros de 15 in. Tal como se expone en el Southern
 * Museum (Kennesaw): chimenea de globo, farol, dos domos de latón, cabina roja y ténder de leña. Fuente: Wikipedia
 * «The General (locomotive)». Largo y proporciones medidos sobre la foto, ±10 %.
 */
const general = () => {
  const p = new Pieza();
  const negro = Mx.negro();
  const rojo = M.pintura('#A82422', 0.4);
  const caldera = M.pintura('#2A2C30', 0.32);
  const rM = 0.762;
  // Caldera, caja de humos con su puerta, hogar.
  p.parte('Boiler').cil(caldera, 0.6, 4.2, [0, 1.6, 2.25], 'y', 40, 0.56);
  for (const t of [-1.5, -0.5, 0.5, 1.5]) p.cil(M.laton(), 0.615, 0.06, [0, 1.6 + t, 2.25], 'y', 40);
  p.parte('Smokebox').cil(negro, 0.64, 1.0, [0, 4.2, 2.25], 'y', 40);
  p.cil(M.hierroClaro(), 0.45, 0.06, [0, 4.72, 2.25], 'y', 32);
  p.parte('Firebox').caja(caldera, 1.25, 1.5, 1.45, [0, -1.25, 2.1]);
  // Chimenea de globo, farol con su caja, campana y dos domos de latón.
  p.parte('Balloon stack').cil(negro, 0.2, 0.7, [0, 4.2, 3.2], 'z', 24);
  p.torno(negro, [[0.2, 0], [0.32, 0.25], [0.68, 1.0], [0.72, 1.15], [0.66, 1.22], [0.2, 1.25]], [0, 4.2, 3.5]);
  p.parte('Headlamp').caja(rojo, 0.7, 0.7, 0.75, [0, 4.5, 3.35]);
  p.caja(M.laton(), 0.8, 0.8, 0.07, [0, 4.5, 3.75]);
  p.cil(Mx.faro(), 0.26, 0.06, [0, 4.86, 3.35], 'y', 24);
  p.parte('Domes and bell').torno(M.laton(), [[0.34, 0], [0.34, 0.45], [0.26, 0.6], [0.1, 0.7], [0, 0.72]], [0, 0.4, 2.8]);
  p.torno(M.laton(), [[0.3, 0], [0.3, 0.4], [0.22, 0.55], [0, 0.6]], [0, 2.4, 2.8]);
  p.torno(M.laton(), [[0.04, 0], [0.2, 0.1], [0.22, 0.32], [0.05, 0.36]], [0, 1.4, 2.95]);
  p.cil(M.laton(), 0.05, 0.4, [0, -0.6, 3.1], 'z', 12);
  // Cabina de madera roja con ventanas y tejado curvo.
  p.parte('Cab').caja(rojo, 2.0, 1.9, 1.7, [0, -2.9, 3.0]);
  for (const s of [-1, 1]) for (const y of [-2.55, -3.25]) p.caja(M.cristal(), 0.03, 0.5, 0.5, [s * 1.01, y, 3.35]);
  p.add(M.madera('#5C3A1E'), new THREE.CylinderGeometry(1.5, 1.5, 2.3, 32, 1, false, -0.75, 1.5), [0, -2.9, 2.5]);
  // Bastidor, cilindros, motrices acopladas, bielas y bogie delantero.
  for (const s of [-1, 1]) {
    p.parte('Frame').caja(negro, 0.08, 7.6, 0.25, [s * 0.65, 0.9, 1.25]);
    p.parte('Cylinders').cil(caldera, 0.29, 0.9, [s * 0.98, 3.2, 1.3], 'y', 24);
    for (const e of [-1, 1]) p.cil(M.laton(), 0.31, 0.05, [s * 0.98, 3.2 + e * 0.45, 1.3], 'y', 24);
    p.parte('Driving wheels');
    const a = motriz(p, rojo, rM, [s * 0.78, 0.4, rM], 16, 0.4);
    const b = motriz(p, rojo, rM, [s * 0.78, -1.35, rM], 16, 0.4);
    p.parte('Rods').barra(M.hierroClaro(), [a[0] + s * 0.06, a[1], a[2]], [b[0] + s * 0.06, b[1], b[2]], 0.045);
    p.barra(M.hierroClaro(), [s * 0.98, 2.7, 1.3], [a[0] + s * 0.12, a[1], a[2]], 0.05);
    p.parte('Leading truck');
    for (const y of [3.0, 4.1]) p.rueda(rojo, M.hierroClaro(), 0.4, [s * 0.7, y, 0.4], 10, 0.1);
    p.parte('Boiler').caja(M.laton(), 0.04, 3.4, 0.05, [s * 0.66, 1.6, 1.72]);
  }
  // Quitavacas de listones.
  p.parte('Cowcatcher').caja(rojo, 2.1, 0.25, 0.3, [0, 4.8, 1.15]);
  for (let k = -5; k <= 5; k++) p.barra(M.madera('#7A5532'), [k * 0.17, 4.85, 1.05], [k * 0.15, 5.6, 0.15], 0.035);
  // Ténder de ocho ruedas con leña.
  const zt = 1.1;
  p.parte('Tender').caja(negro, 2.1, 5.2, 0.25, [0, -6.6, zt]);
  for (const s of [-1, 1]) {
    p.caja(rojo, 0.08, 5.1, 0.95, [s * 1.04, -6.6, zt + 0.6]);
    p.caja(M.laton(), 0.09, 4.9, 0.05, [s * 1.05, -6.6, zt + 1.05]);
    for (const y of [-4.7, -5.5, -7.7, -8.5]) p.rueda(rojo, M.hierroClaro(), 0.42, [s * 0.7, y, 0.42], 0, 0.1);
    for (const y of [-5.1, -8.1]) p.caja(negro, 0.12, 1.5, 0.25, [s * 0.92, y, 0.55]);
  }
  for (const e of [-1, 1]) p.caja(rojo, 2.1, 0.08, 0.95, [0, -6.6 + e * 2.55, zt + 0.6]);
  for (let k = 0; k < 22; k++) p.cil(M.madera('#7A5532'), 0.12 + (k % 3) * 0.02, 1.9, [-0.7 + ((k * 7) % 12) * 0.12, -5.9 + ((k % 4) - 1.5) * 0.5, zt + 1.2 + Math.floor(k / 8) * 0.18], 'x', 9);
  p.caja(rojo, 1.9, 1.8, 0.55, [0, -8.0, zt + 1.3]);
  return p.grupo(14.5, {tipo: 'locomotora'});
};

/**
 * «Little Wonder» (George England / R. F. Fairlie, 1869), Festiniog Railway: la primera doble Fairlie de éxito, vía de
 * 1 ft 11½ in (597 mm). 0-4-4-0T: dos bogies motores giratorios con ruedas de 2 ft 4 in (0,711 m), caldera doble con dos
 * hogares centrales, una chimenea a cada extremo y la cabina en medio; retirada en 1882. Fuente: Wikipedia «Festiniog
 * Railway Little Wonder» y «Fairlie locomotive». Referencia: foto de 1871 (blanco y negro): colores sin fuente (verde
 * oscuro supuesto). Proporciones medidas sobre la foto, ±15 %.
 */
const littleWonder = () => {
  const p = new Pieza();
  const verde = M.pintura('#33402F', 0.42);
  const negro = Mx.negro();
  const h = M.hierro();
  const r = 0.356;
  // Bastidor común y los dos bogies motores (cada uno con sus cilindros exteriores y biela de acoplamiento).
  p.caja(negro, 1.5, 6.2, 0.22, [0, 0, 0.85]);
  for (const yb of [-1.95, 1.95]) {
    const d = Math.sign(yb);
    p.caja(h, 1.2, 1.7, 0.18, [0, yb, 0.55]);
    p.cil(h, 0.08, 0.25, [0, yb, 0.7], 'z', 14);
    for (const s of [-1, 1]) {
      const a = motriz(p, negro, r, [s * 0.55, yb - 0.4, r], 10, 0.3);
      const b = motriz(p, negro, r, [s * 0.55, yb + 0.4, r], 10, 0.3);
      p.barra(M.hierroClaro(), [a[0] + s * 0.05, a[1], a[2]], [b[0] + s * 0.05, b[1], b[2]], 0.03);
      p.cil(h, 0.13, 0.5, [s * 0.7, yb + d * 0.95, 0.5], 'y', 18);
      p.barra(M.hierroClaro(), [s * 0.72, yb + d * 0.7, 0.5], [b[0] + s * 0.08, yb + d * 0.4, b[2]], 0.03);
    }
  }
  // Caldera doble: dos barriles desde el centro, caja de humos y chimenea en cada punta, hogares en medio.
  for (const d of [-1, 1]) {
    p.cil(verde, 0.48, 1.9, [0, d * 1.75, 1.45], 'y', 32);
    for (const t of [-0.6, 0.2]) p.cil(M.laton(), 0.495, 0.04, [0, d * (1.75 + t), 1.45], 'y', 32);
    p.cil(negro, 0.52, 0.5, [0, d * 2.9, 1.45], 'y', 32);
    p.cil(M.hierroClaro(), 0.36, 0.04, [0, d * 3.16, 1.45], 'y', 28);
    chimenea(p, negro, [0, d * 2.9, 1.95], 0.14, 0.75, M.laton());
    p.torno(M.laton(), [[0.2, 0], [0.2, 0.18], [0.12, 0.3], [0, 0.33]], [0, d * 1.6, 1.93]);
    // Depósitos laterales de agua sobre cada caldera.
    for (const s of [-1, 1]) p.caja(verde, 0.32, 1.5, 0.55, [s * 0.62, d * 1.75, 1.25]);
    testero(p, d * 3.2, 0.75, negro, 1.5);
  }
  // Cabina central (hogares dentro), con sus anteojos y techo.
  p.caja(verde, 1.55, 1.2, 0.9, [0, 0, 1.4]);
  for (const d of [-1, 1]) {
    p.caja(verde, 1.55, 0.06, 1.1, [0, d * 0.6, 2.05]);
    for (const s of [-1, 1]) p.cil(M.cristal(), 0.12, 0.03, [s * 0.4, d * 0.62, 2.25], 'y', 16);
  }
  p.caja(M.madera('#4A3A2A'), 1.65, 1.5, 0.06, [0, 0, 2.63]);
  for (const s of [-1, 1]) for (const d of [-1, 1]) p.barra(h, [s * 0.75, d * 0.6, 1.85], [s * 0.75, d * 0.6, 2.6], 0.025);
  return p.grupo(6.5, {tipo: 'locomotora'});
};

/**
 * Locomotora Shay de engranajes (Lima Locomotive Works, prototipo de 1880; patente de E. Shay de 1881). Caldera desplazada a
 * la izquierda, motor de cilindros VERTICALES a la derecha que mueve un árbol longitudinal con juntas cardán y piñones
 * cónicos en cada eje de los bogies (sin bielas). Aspecto de la «Dixiana» (Lima, clase B de dos bogies, conservada en
 * Roaring Camp, foto de referencia). Ruedas de 29,5 in (0,75 m, el dato que da Wikipedia «Shay locomotive» para otra
 * Shay; el de esta no se ha encontrado). Proporciones medidas sobre la foto, ±15 %.
 */
const shay = () => {
  const p = new Pieza();
  const negro = Mx.negro();
  const h = M.hierro();
  const rojo = M.pintura('#7A2E20', 0.45);
  const r = 0.375;
  // Bastidor y dos bogies (uno bajo la locomotora, otro bajo el ténder) con sus piñones cónicos en el lado derecho.
  p.caja(negro, 2.2, 9.0, 0.3, [0, 0, 1.05]);
  for (const yb of [2.4, -3.0]) {
    for (const s of [-1, 1]) p.caja(h, 0.12, 2.0, 0.35, [s * 0.85, yb, 0.5]);
    for (const e of [-0.6, 0.6]) {
      for (const s of [-1, 1]) p.rueda(h, M.hierroClaro(), r, [s * 0.7, yb + e, r], 0, 0.12);
      p.cil(M.hierroClaro(), 0.3, 0.12, [1.0, yb + e, r], 'x', 24);
      p.cil(M.hierroClaro(), 0.12, 0.2, [1.0, yb + e, r + 0.35], 'z', 16);
    }
  }
  // Árbol de transmisión con juntas cardán a lo largo del costado derecho.
  p.barra(M.hierroClaro(), [1.18, 3.4, 0.75], [1.18, -4.0, 0.75], 0.05, 10);
  for (const y of [3.0, 1.8, 1.0, -1.6, -2.4, -3.6]) p.cil(h, 0.1, 0.16, [1.18, y, 0.75], 'y', 12);
  // Motor vertical: tres cilindros en fila a la derecha de la caldera.
  for (const y of [0.55, 1.15, 1.75]) {
    p.cil(h, 0.16, 0.7, [1.0, y, 1.75], 'z', 18);
    p.cil(M.laton(), 0.18, 0.04, [1.0, y, 2.12], 'z', 18);
    p.barra(M.hierroClaro(), [1.0, y, 1.4], [1.18, y, 0.85], 0.04);
  }
  // Caldera desplazada a la izquierda, caja de humos, chimenea, domo de vapor y arenero.
  p.cil(negro, 0.6, 3.2, [-0.25, 2.2, 2.0], 'y', 36);
  for (const t of [-1.0, 0, 1.0]) p.cil(M.hierroClaro(), 0.615, 0.05, [-0.25, 2.2 + t, 2.0], 'y', 36);
  p.cil(negro, 0.63, 0.8, [-0.25, 4.1, 2.0], 'y', 36);
  p.cil(rojo, 0.4, 0.05, [-0.25, 4.52, 2.0], 'y', 28);
  chimenea(p, negro, [-0.25, 4.1, 2.6], 0.22, 0.95, negro);
  p.torno(negro, [[0.32, 0], [0.32, 0.4], [0.24, 0.55], [0, 0.6]], [-0.25, 2.7, 2.55]);
  p.torno(negro, [[0.3, 0], [0.3, 0.35], [0.2, 0.5], [0, 0.55]], [-0.25, 1.6, 2.55]);
  p.cil(M.laton(), 0.05, 0.35, [-0.25, 2.1, 2.7], 'z', 12);
  p.caja(Mx.negro(), 0.6, 0.55, 0.6, [-0.25, 4.3, 3.0]);
  p.cil(Mx.faro(), 0.2, 0.05, [-0.25, 4.6, 3.0], 'y', 20);
  testero(p, 4.6, 1.05, negro, 2.3);
  // Cabina de madera y ténder de agua (con leña / combustible) sobre el bogie trasero.
  p.caja(rojo, 2.4, 1.8, 2.0, [0, -0.3, 2.2]);
  for (const s of [-1, 1]) p.caja(M.cristal(), 0.03, 0.6, 0.6, [s * 1.21, -0.1, 2.55]);
  p.caja(M.madera('#4A3A2A'), 2.6, 2.0, 0.08, [0, -0.3, 3.25]);
  p.caja(negro, 2.2, 3.0, 1.2, [0, -2.9, 1.8]);
  p.caja(M.madera('#7A5532'), 2.0, 1.6, 0.4, [0, -2.3, 2.6]);
  return p.grupo(9.5, {tipo: 'locomotora'});
};

/**
 * LNWR nº 790 «Hardwicke» (Crewe, abril de 1892), clase «Improved Precedent» de F. W. Webb: 2-4-0 con motrices acopladas
 * de 6 ft 9 in (2,057 m) y 44 ft 0 in (13,41 m) de largo con ténder. Récord de la «carrera al norte» (Crewe–Carlisle,
 * 22-8-1895). Negro LNWR con filetes; conservada en el NRM. Fuente: Wikipedia «LNWR Improved Precedent Class». Resto de
 * proporciones medidas sobre la foto, ±10 %.
 */
const hardwicke = () => {
  const p = new Pieza();
  const negro = Mx.negro();
  const rojo = M.pintura('#A3241E', 0.42);
  const filete = M.pintura('#B8B4A8', 0.5);
  const rM = 1.0285;
  // Caldera, caja de humos, chimenea, hogar con válvula de seguridad de latón.
  p.cil(negro, 0.65, 3.6, [0, 2.3, 2.55], 'y', 40);
  for (const t of [-1.2, 0, 1.2]) p.cil(filete, 0.66, 0.04, [0, 2.3 + t, 2.55], 'y', 40);
  p.cil(negro, 0.7, 0.9, [0, 4.5, 2.5], 'y', 40);
  p.cil(M.hierroClaro(), 0.5, 0.05, [0, 4.97, 2.5], 'y', 32);
  chimenea(p, negro, [0, 4.6, 3.15], 0.24, 0.95, negro);
  p.caja(negro, 1.35, 1.6, 1.5, [0, 0.0, 2.4]);
  p.torno(M.laton(), [[0.14, 0], [0.18, 0.25], [0.1, 0.45], [0, 0.48]], [0, 0.0, 3.15]);
  // Cabina corta con anteojos y tejado.
  p.caja(negro, 2.3, 0.1, 1.5, [0, -0.85, 3.3]);
  for (const s of [-1, 1]) {
    p.cil(M.cristal(), 0.17, 0.04, [s * 0.55, -0.8, 3.55], 'y', 20);
    p.caja(negro, 0.08, 1.2, 0.9, [s * 1.1, -1.4, 2.85]);
  }
  p.caja(negro, 2.4, 1.6, 0.08, [0, -1.4, 4.08]);
  // Bastidor interior, dos motrices acopladas con cubrerruedas, eje portador delantero, cilindros interiores.
  for (const s of [-1, 1]) {
    p.caja(negro, 0.1, 6.6, 0.6, [s * 0.75, 1.7, 1.25]);
    p.caja(rojo, 0.1, 6.6, 0.12, [s * 0.75, 1.7, 0.95]);
    const a = motriz(p, negro, rM, [s * 0.82, 1.4, rM], 20, 0.3);
    const b = motriz(p, negro, rM, [s * 0.82, -1.0, rM], 20, 0.3);
    p.barra(M.hierroClaro(), [a[0] + s * 0.07, a[1], a[2]], [b[0] + s * 0.07, b[1], b[2]], 0.05);
    for (const y of [1.4, -1.0]) p.add(negro, new THREE.CylinderGeometry(rM + 0.08, rM + 0.08, 0.3, 32, 1, true, -Math.PI / 2, Math.PI), [s * 0.88, y, rM], [0, 0, -Math.PI / 2]);
    p.rueda(negro, M.hierroClaro(), 0.6, [s * 0.75, 4.0, 0.6], 12, 0.12);
    p.caja(negro, 0.5, 6.4, 0.05, [s * 1.0, 1.6, 1.9]);
  }
  for (const s of [-1, 1]) p.cil(M.hierro(), 0.25, 0.8, [s * 0.35, 3.6, 1.1], 'y', 22);
  testero(p, 5.05, 1.2, rojo, 2.4);
  tenderChapa(p, -4.3, 5.5, 2.4, 1.1, 0.65, negro, negro, [-2.0, 0, 2.0], filete);
  return p.grupo(13.41, {tipo: 'locomotora'});
};

// ══ Registro ══════════════════════════════════════════════════════════════════════════════

export const nueva = (f: () => THREE.Group) => () => {
  mats.clear();
  return f();
};
const C = 'https://commons.wikimedia.org/wiki/';
const ref = (archivo: string, commons: string, licencia: string, autor: string): Referencia => ({archivo: `docs/img/ref-ferrocarriles/${archivo}`,
  commons: C + commons.replace(/ /g, '_'), licencia, autor});

/** Grupo del catálogo por etapa. */
export const GRUPO_FERRO_1 = 'Ferrocarriles históricos 1804–1846';
export const GRUPO_FERRO_2 = 'Ferrocarriles históricos 1846–1900';
export const GRUPO_FERRO_3 = 'Ferrocarriles 1900–2026';

export const FERROCARRILES_HISTORICOS: Record<string, PiezaFerro & {grupo: string}> = Object.fromEntries(Object.entries({
  'loco-penydarren-1804': {nombre: 'Locomotora de Penydarren (Trevithick, 1804)', nombre_en: 'Penydarren locomotive (Trevithick, 1804)', periodo: [1804, 1804],
    tipo: 'locomotora', pais: 'GBR', metros: [4.8, 2.3, 3.9], crear: penydarren,
    fuente: 'National Railway Museum (réplica de 1981 de la locomotora de 1804); proporciones medidas sobre la foto, ±10 %',
    fuente_en: 'National Railway Museum (1981 replica of the 1804 locomotive); proportions measured on the photo, ±10 %',
    url_fuente: 'https://www.railwaymuseum.org.uk/', referencia: ref('penydarren.jpg', 'File:Penydarren replica at NRM 01.jpg', 'CC BY-SA 4.0', 'Thryduulf'),
    sinonimos: ['penydarren', 'trevithick']},
  'loco-puffing-billy-1813': {nombre: 'Puffing Billy (Hedley, 1813)', nombre_en: 'Puffing Billy (Hedley, 1813)', periodo: [1813, 1862],
    tipo: 'locomotora', pais: 'GBR', metros: [4.9, 1.9, 4.3], crear: puffingBilly,
    fuente: 'Science Museum Group (ruedas de 39 in); resto medido sobre la foto de referencia',
    fuente_en: 'Science Museum Group (39 in wheels); the rest measured on the reference photo',
    url_fuente: 'https://collection.sciencemuseumgroup.org.uk/search?q=puffing%20billy', referencia: ref('puffing-billy.jpg', 'File:Puffing Billy 1813.jpg', 'Dominio público', 'Fotógrafo desconocido (s. XIX)'),
    sinonimos: ['puffing billy', 'wylam']},
  'loco-locomotion-1825': {nombre: 'Locomotion No. 1 (1825)', nombre_en: 'Locomotion No. 1 (1825)', periodo: [1825, 1841],
    tipo: 'locomotora', pais: 'GBR', metros: [4.0, 1.85, 4.0], crear: locomotion,
    fuente: 'Head of Steam – Darlington Railway Museum / NRM (0-4-0, ruedas de 4 ft); proporciones sobre la foto de referencia',
    fuente_en: 'Head of Steam – Darlington Railway Museum / NRM (0-4-0, 4 ft wheels); proportions from the reference photo',
    url_fuente: 'https://www.head-of-steam.co.uk/', referencia: ref('locomotion.jpg', 'File:Locomotion No. 1..jpg', 'CC BY-SA 3.0', 'Chris55'),
    sinonimos: ['locomotion', 'locomotion no 1']},
  'loco-rocket-1829': {nombre: 'Rocket (Stephenson, 1829)', nombre_en: "Stephenson's Rocket (1829)", periodo: [1829, 1840],
    tipo: 'locomotora', pais: 'GBR', metros: [6.6, 1.9, 4.6], crear: rocket,
    fuente: 'Science Museum Group (ruedas de 4 ft 8½ in y 2 ft 6 in, caldera de 6 ft × 3 ft 4 in); colores de la réplica de 1931 (MSI Chicago)',
    fuente_en: 'Science Museum Group (4 ft 8½ in and 2 ft 6 in wheels, 6 ft × 3 ft 4 in boiler); colours of the 1931 replica (MSI Chicago)',
    url_fuente: 'https://collection.sciencemuseumgroup.org.uk/search?q=rocket%20locomotive',
    referencia: ref('rocket.jpg', 'File:Robert Stephenson locomotive, 1931 replica of 1829 original, view 1 - Museum of Science and Industry (Chicago) - DSC06584.JPG', 'CC0', 'Daderot'),
    sinonimos: ['rocket', 'stephensons rocket', 'cohete']},
  'loco-planet-1830': {nombre: 'Planet (Stephenson, 1830)', nombre_en: 'Planet (Stephenson, 1830)', periodo: [1830, 1841],
    tipo: 'locomotora', pais: 'GBR', metros: [4.4, 1.9, 3.7], crear: planet,
    fuente: 'Science and Industry Museum, Mánchester (réplica de 1992; 2-2-0, motrices de 5 ft); proporciones sobre la foto de referencia',
    fuente_en: 'Science and Industry Museum, Manchester (1992 replica; 2-2-0, 5 ft driving wheels); proportions from the reference photo',
    url_fuente: 'https://www.scienceandindustrymuseum.org.uk/', referencia: ref('planet.jpg', 'File:Planet Locomotive Replica - September 2012.jpg', 'CC BY 2.0', 'Brian Adamson'),
    sinonimos: ['planet']},
  'loco-john-bull-1831': {nombre: 'John Bull (1831)', nombre_en: 'John Bull (1831)', periodo: [1833, 1866],
    tipo: 'locomotora', pais: 'USA', metros: [8.7, 2.0, 3.8], crear: johnBull,
    fuente: 'Smithsonian NMAH (motrices de 4 ft 6 in; avantrén y pilot de 1833); ténder (leña y depósito de duelas) y proporciones medidos sobre la foto de referencia, ±15 %',
    fuente_en: 'Smithsonian NMAH (4 ft 6 in driving wheels; leading truck and pilot of 1833); tender (firewood and stave tank) and proportions measured on the reference photo, ±15 %',
    url_fuente: 'https://americanhistory.si.edu/collections/search?edan_q=john%20bull%20locomotive',
    referencia: ref('john-bull.jpg', 'File:John Bull locomotive at the National Museum of American History in Washington, DC. - January 2009.jpg', 'CC BY 2.0', 'Kurt Raschke'),
    sinonimos: ['john bull']},
  'loco-dewitt-clinton-1831': {nombre: 'DeWitt Clinton (1831)', nombre_en: 'DeWitt Clinton (1831)', periodo: [1831, 1835],
    tipo: 'locomotora', pais: 'USA', metros: [6.4, 2.0, 4.5], crear: dewittClinton,
    fuente: 'The Henry Ford (réplica; 0-4-0, ruedas de 4 ft 6 in); ténder (barricas, techo) y proporciones medidos sobre la foto de referencia, ±15 %',
    fuente_en: 'The Henry Ford (replica; 0-4-0, 4 ft 6 in wheels); tender (barrels, roof) and proportions measured on the reference photo, ±15 %',
    url_fuente: 'https://www.thehenryford.org/', referencia: ref('dewitt-clinton.jpg', 'File:1831 DeWitt Clinton locomotive at the Henry Ford Museum - October 2015.jpg', 'CC BY-SA 2.0', 'Terry Robinson'),
    sinonimos: ['dewitt clinton', 'de witt clinton']},
  'loco-best-friend-1830': {nombre: 'Locomotora «Best Friend» de Charleston (1830)', nombre_en: 'Best Friend of Charleston (1830)', periodo: [1830, 1831],
    tipo: 'locomotora', pais: 'USA', metros: [4.5, 1.8, 4.1], crear: bestFriend,
    fuente: 'Alzado de A. Sinclair, «Development of the Locomotive Engine» (1907, dominio público); medido sobre la lámina',
    fuente_en: 'Elevation by A. Sinclair, “Development of the Locomotive Engine” (1907, public domain); measured on the plate',
    url_fuente: 'https://www.loc.gov/item/96514138/', referencia: ref('best-friend.png', 'File:Best Friend of Charleston - left side elevation.png', 'Dominio público', 'Angus Sinclair (1907)'),
    sinonimos: ['best friend of charleston', 'best friend']},
  'loco-adler-1835': {nombre: 'Adler (Núremberg–Fürth, 1835)', nombre_en: 'Adler (Nuremberg–Fürth, 1835)', periodo: [1835, 1857],
    tipo: 'locomotora', pais: 'DEU', metros: [7.62, 1.9, 3.9], crear: adler,
    fuente: 'DB Museum Núremberg (2-2-2; motrices 1 371 mm, portadoras 914 mm; 7,62 m con ténder); colores de la réplica del museo',
    fuente_en: 'DB Museum Nuremberg (2-2-2; 1,371 mm driving wheels, 914 mm carrying wheels; 7.62 m with tender); colours of the museum’s replica',
    url_fuente: 'https://dbmuseum.de/', referencia: ref('adler.jpg', 'File:DB Museum Nuernberg, Adler 01 11.jpg', 'CC BY-SA 3.0', 'Chriusha'),
    sinonimos: ['adler', 'aguila']},
  'vagon-chaldron-1825': {nombre: 'Vagón de carbón «chaldron» (S&DR, 1825)', nombre_en: 'Chaldron coal wagon (S&DR, 1825)', periodo: [1825, 1870],
    tipo: 'vagon', pais: 'GBR', metros: [2.7, 1.45, 2.2], crear: chaldron,
    fuente: 'Beamish Museum (chaldron conservado; foto de referencia); medido sobre la foto', fuente_en: 'Beamish Museum (surviving chaldron; reference photo); measured on the photo', url_fuente: 'https://www.beamish.org.uk/',
    referencia: ref('chaldron.jpg', 'File:Chaldron wagon, Beamish Museum, 17 May 2011.jpg', 'CC BY-SA 2.0', 'Pauline E'), sinonimos: ['chaldron']},
  'coche-diligencia-mohawk-1831': {nombre: 'Coche diligencia del Mohawk & Hudson (1831)', nombre_en: 'Mohawk & Hudson stagecoach car (1831)',
    periodo: [1831, 1840], tipo: 'coche', pais: 'USA', metros: [3.0, 1.6, 2.2], crear: cocheDiligencia,
    fuente: 'The Henry Ford (réplica del tren DeWitt Clinton); proporciones sobre la foto de referencia', fuente_en: 'The Henry Ford (replica of the DeWitt Clinton train); proportions from the reference photo', url_fuente: 'https://www.thehenryford.org/',
    referencia: ref('mohawk.jpg', "File:First Train In State Of New York, Run On The Mohawk & Hudson R. R., 1831 — Official Views Of The World's Columbian Exposition — 37.jpg", 'Dominio público', 'C. D. Arnold / H. D. Higinbotham (1893)'), sinonimos: []},
  'via-placas-1804': {nombre: 'Vía de placas de fundición (tranvía, 1804)', nombre_en: 'Cast-iron plateway (1804)', periodo: [1800, 1830],
    tipo: 'via', pais: 'GBR', metros: [6, 3.2, 0.5], crear: via('placas'), serie: true,
    fuente: 'Penydarren / Merthyr Tramroad: placas en «L» de 3 ft sobre dados de piedra, 4 ft 4 in entre placas (NRM; réplica)',
    fuente_en: 'Penydarren / Merthyr Tramroad: 3 ft L-shaped plates on stone blocks, 4 ft 4 in between plates (NRM; replica)',
    url_fuente: 'https://www.railwaymuseum.org.uk/', referencia: ref('placas.jpg', 'File:Little Eaton Tramway Replica Wagon small.jpg', 'CC BY-SA 3.0', 'Tina Cordon'), sinonimos: ['plateway']},
  'via-vientre-pez-1825': {nombre: 'Vía de 1825–1835: carril de vientre de pez sobre bloques de piedra', nombre_en: 'Fish-bellied wrought-iron rail on stone blocks (1825–1835)',
    periodo: [1825, 1840], tipo: 'via', pais: 'GBR', metros: [6, 3.2, 0.5], crear: via('vientre-pez'), serie: true,
    fuente: 'Carril de hierro forjado de vientre de pez (patente de J. Birkinshaw, 1820) en tramos de 3 ft entre bloques, ancho 4 ft 8½ in (S&DR, L&MR); Science Museum Group',
    fuente_en: 'Wrought-iron fish-belly rail (J. Birkinshaw’s patent, 1820) in 3 ft lengths between blocks, 4 ft 8½ in gauge (S&DR, L&MR); Science Museum Group',
    url_fuente: 'https://collection.sciencemuseumgroup.org.uk/', referencia: ref('vientre-pez.jpg', "File:Tracts vol 25 p79 B John Birkinshaw's patent for Malleable Iron Rails 1821 plate 2 of 2.jpg", 'Dominio público', 'John Birkinshaw (patente, 1821)'), sinonimos: ['via 1825']},
  'via-doble-cabeza-1840': {nombre: 'Vía de 1838–1860: carril de doble cabeza en cojinetes sobre traviesas de madera', nombre_en: 'Double-headed rail in chairs on timber sleepers (1838–1860)',
    periodo: [1837, 1865], tipo: 'via', pais: 'GBR', metros: [6, 3.2, 0.5], crear: via('doble-cabeza'), serie: true,
    fuente: 'Carril de doble cabeza de J. Locke (Grand Junction, 1837) en cojinetes de fundición con cuñas de madera; ancho normal de la Gauge Act de 1846',
    fuente_en: 'J. Locke’s double-headed rail (Grand Junction, 1837) in cast-iron chairs with wooden keys; standard gauge of the 1846 Gauge Act',
    url_fuente: 'https://www.legislation.gov.uk/ukpga/Vict/9-10/57/enacted', referencia: ref('doble-cabeza.jpg', 'File:DB Museum double-headed rail 1.jpg', 'CC BY-SA 3.0', 'Arnoldius'), sinonimos: ['via 1840']},
  'puente-skerne-1825': {nombre: 'Puente del Skerne (1825)', nombre_en: 'Skerne Bridge (1825)', periodo: [1825, 9999], tipo: 'puente', pais: 'GBR',
    metros: [24, 7.5, 9.2], crear: skerne, fuente: 'Historic England (edificio protegido); arco principal ~ 13 m', fuente_en: 'Historic England (listed building); main arch ~ 13 m', url_fuente: 'https://historicengland.org.uk/listing/the-list/results/?search=Skerne+Bridge',
    referencia: ref('skerne.jpg', 'File:Skerne Bridge, Darlington, October 2014 01.JPG', 'CC BY-SA 4.0', 'Edgepedia'), sinonimos: ['skerne bridge']},
  'viaducto-sankey-1830': {nombre: 'Viaducto de Sankey (1830)', nombre_en: 'Sankey Viaduct (1830)', periodo: [1830, 9999], tipo: 'puente', pais: 'GBR',
    metros: [181, 8.5, 22.5], crear: sankey, fuente: 'Historic England (edificio protegido): 9 arcos de 50 ft, ~ 70 ft de alto', fuente_en: 'Historic England (listed building): 9 arches of 50 ft, ~ 70 ft high', url_fuente: 'https://historicengland.org.uk/listing/the-list/results/?search=Sankey+Viaduct',
    referencia: ref('sankey.jpg', 'File:Sankey Viaduct 3.jpg', 'CC BY-SA 4.0', 'Rodhullandemu'), sinonimos: ['sankey viaduct']},
  'trinchera-olive-mount-1830': {nombre: 'Trinchera de Olive Mount (1830)', nombre_en: 'Olive Mount cutting (1830)', periodo: [1830, 1870], tipo: 'trinchera', pais: 'GBR',
    metros: [60, 24, 21], crear: oliveMount, serie: true, fuente: 'Liverpool and Manchester Railway: ~ 2 millas, hasta 70 ft de hondo en arenisca (Science and Industry Museum); ensanchada en la década de 1870', fuente_en: 'Liverpool and Manchester Railway: ~ 2 miles, up to 70 ft deep in sandstone (Science and Industry Museum); widened in the 1870s',
    url_fuente: 'https://www.scienceandindustrymuseum.org.uk/', referencia: ref('olive-mount.jpg', 'File:Olive Mount cutting - 2014-02-09.JPG', 'CC BY-SA 3.0', 'Rept0n1x'), sinonimos: ['olive mount']},
  'estacion-liverpool-road-1830': {nombre: 'Estación de Liverpool Road (Mánchester, 1830)', nombre_en: 'Liverpool Road station (Manchester, 1830)', periodo: [1830, 1844],
    tipo: 'estacion', pais: 'GBR', metros: [50, 22, 14], crear: liverpoolRoad, fuente: 'Historic England (edificio protegido); medidas aproximadas sobre la foto', fuente_en: 'Historic England (listed building); approximate measurements from the photo', url_fuente: 'https://historicengland.org.uk/listing/the-list/results/?search=Liverpool+Road+Station',
    referencia: ref('liverpool-road.jpg', 'File:MOSI Liverpool Road Station 2346.JPG', 'CC BY-SA 3.0', 'autor en la ficha de Commons'), sinonimos: ['liverpool road']},
  'viaducto-thomas-1835': {nombre: 'Viaducto Thomas (B&O, 1835)', nombre_en: 'Thomas Viaduct (B&O, 1835)', periodo: [1835, 9999], tipo: 'puente', pais: 'USA',
    metros: [186.5, 9, 19.5], crear: thomas, fuente: 'HAER MD-13 (Library of Congress) y ASCE: 612 ft, 8 arcos elípticos de granito, ~ 60 ft de alto', fuente_en: 'HAER MD-13 (Library of Congress) and ASCE: 612 ft, 8 elliptical granite arches, ~ 60 ft high',
    url_fuente: 'https://www.loc.gov/pictures/search/?q=Thomas%20Viaduct%20HAER', referencia: ref('thomas.jpg', 'File:Thomas-viaduct-1.jpg', 'Dominio público', 'Edmund Barrett (HABS/HAER)'), sinonimos: ['thomas viaduct']},
  'viaducto-goltzschtal-1851': {nombre: 'Viaducto del Göltzschtal (1851)', nombre_en: 'Göltzsch Viaduct (1851)', periodo: [1851, 9999], tipo: 'puente', pais: 'DEU',
    metros: [574, 10, 80], crear: goltzsch, fuente: 'Bundesingenieurkammer, Historisches Wahrzeichen der Ingenieurbaukunst: 574 m, 78 m, 4 pisos de arcos de ladrillo', fuente_en: 'Bundesingenieurkammer, Historisches Wahrzeichen der Ingenieurbaukunst: 574 m, 78 m, 4 tiers of brick arches',
    url_fuente: 'https://wahrzeichen.ingenieurbaukunst.de/', referencia: ref('goltzschtal.jpg', 'File:Göltzschtalbrücke 2012.jpg', 'CC BY 3.0', 'UlrichAAB'), sinonimos: ['goltzschtalbrucke', 'göltzschtalbrücke']},
  'loco-jupiter-1868': {nombre: 'Jupiter (Central Pacific nº 60, 1868)', nombre_en: 'Jupiter (Central Pacific No. 60, 1868)', periodo: [1868, 1909],
    tipo: 'locomotora', pais: 'USA', metros: [16.25, 2.3, 4.9], crear: jupiter,
    fuente: 'National Park Service, Golden Spike NHP (réplica de 1979 de la 4-4-0 de Promontory, 10-5-1869; desguazada en 1909); motrices de 60 in; resto medido sobre la foto, ±10 %',
    fuente_en: 'National Park Service, Golden Spike NHP (1979 replica of the Promontory 4-4-0, 10 May 1869; scrapped in 1909); 60 in driving wheels; the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.nps.gov/gosp/learn/historyculture/index.htm', referencia: ref('jupiter.jpg', 'File:CP steam loco.jpg', 'GFDL', 'Mr Snrub (en.wikipedia)'),
    sinonimos: ['jupiter', 'central pacific 60', '4-4-0']},
  'loco-stirling-single-1870': {nombre: 'GNR nº 1 «Stirling Single» (1870)', nombre_en: 'GNR No. 1 "Stirling Single" (1870)', periodo: [1870, 1907],
    tipo: 'locomotora', pais: 'GBR', metros: [15.9, 2.4, 4.1], crear: stirling,
    fuente: 'National Railway Museum (GNR nº 1, 4-2-2 de 1870, retirada en 1907): motriz de 8 ft 1 in; resto medido sobre la foto, ±10 %',
    fuente_en: 'National Railway Museum (GNR No. 1, 4-2-2 of 1870, withdrawn in 1907): 8 ft 1 in driving wheel; the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.railwaymuseum.org.uk/', referencia: ref('stirling-single.jpg', 'File:GNR Number 1 G Class Stirling Single at the National Railway Museum - April 2024 - 01.jpg', 'Dominio público (Flickr PDM)', 'Alan C. King'),
    sinonimos: ['stirling single', 'gnr 1']},
  'loco-lion-1838': {nombre: 'Lion (LMR nº 57, 1838)', nombre_en: 'Lion (LMR No. 57, 1838)', periodo: [1838, 1874],
    tipo: 'locomotora', pais: 'GBR', metros: [8.7, 2.1, 3.5], crear: lion,
    fuente: 'Wikipedia «LMR 57 Lion» (Todd, Kitson & Laird, 1838; 0-4-2, motrices de 5 ft y portadoras de 3 ft 1 in; Museum of Liverpool); largo y proporciones medidos sobre la foto, ±10 %',
    fuente_en: 'Wikipedia “LMR 57 Lion” (Todd, Kitson & Laird, 1838; 0-4-2, 5 ft driving and 3 ft 1 in carrying wheels; Museum of Liverpool); length and proportions measured on the photo, ±10 %',
    url_fuente: 'https://en.wikipedia.org/wiki/LMR_57_Lion', referencia: ref('lion.jpg', 'File:Lion locomotive, Museum of Liverpool.JPG', 'CC BY-SA 3.0', 'Rept0n1x'),
    sinonimos: ['lion', 'titfield thunderbolt']},
  'loco-crampton-1852': {nombre: 'Crampton nº 80 «Le Continent» (1852)', nombre_en: 'Crampton No. 80 "Le Continent" (1852)', periodo: [1852, 9999],
    tipo: 'locomotora', pais: 'FRA', metros: [12.5, 2.6, 4.2], crear: crampton,
    fuente: 'fr.wikipedia «Crampton (locomotive)» (tipo de 1846; nº 80 de 1852, París–Estrasburgo, Cité du Train; motriz de 2,30 m) y en.wikipedia «Crampton locomotive»; proporciones medidas sobre la foto, ±10 %',
    fuente_en: 'fr.wikipedia “Crampton (locomotive)” (1846 type; No. 80 of 1852, Paris–Strasbourg, Cité du Train; 2.30 m driving wheel) and en.wikipedia “Crampton locomotive”; proportions measured on the photo, ±10 %',
    url_fuente: 'https://fr.wikipedia.org/wiki/Crampton_(locomotive)', referencia: ref('crampton.jpg', 'File:France Paris Champs Elysees Locomotive Crampton 80 01.JPG', 'CC BY-SA 3.0 / GFDL / CC BY 2.5', 'Patrick Giraud (Calips)'),
    sinonimos: ['crampton', 'le continent', '4-2-0']},
  'loco-coppernob-1846': {nombre: 'Furness nº 3 «Old Coppernob» (Bury, 1846)', nombre_en: 'Furness No. 3 "Old Coppernob" (Bury, 1846)', periodo: [1846, 1899],
    tipo: 'locomotora', pais: 'GBR', metros: [9.0, 2.1, 3.7], crear: coppernob,
    fuente: 'Wikipedia «Furness Railway No. 3» (Edward Bury, 1846; 0-4-0, motrices de 4 ft 9 in; NRM York); proporciones medidas sobre la foto, ±10 %',
    fuente_en: 'Wikipedia “Furness Railway No. 3” (Edward Bury, 1846; 0-4-0, 4 ft 9 in driving wheels; NRM York); proportions measured on the photo, ±10 %',
    url_fuente: 'https://en.wikipedia.org/wiki/Furness_Railway_No._3', referencia: ref('coppernob.jpg', 'File:Furness Railway locomotive no. 3.jpg', 'CC BY-SA 3.0', 'James E. Petts'),
    sinonimos: ['coppernob', 'old coppernob', 'bury']},
  'loco-general-1855': {nombre: 'The General (Western & Atlantic, 1855)', nombre_en: 'The General (Western & Atlantic, 1855)', periodo: [1855, 9999],
    tipo: 'locomotora', pais: 'USA', metros: [14.5, 2.7, 4.7], crear: general,
    fuente: 'Wikipedia «The General (locomotive)» (Rogers, Ketchum & Grosvenor, dic. 1855; 4-4-0, motrices de 60 in; Southern Museum, Kennesaw); largo y proporciones medidos sobre la foto, ±10 %',
    fuente_en: 'Wikipedia “The General (locomotive)” (Rogers, Ketchum & Grosvenor, Dec. 1855; 4-4-0, 60 in driving wheels; Southern Museum, Kennesaw); length and proportions measured on the photo, ±10 %',
    url_fuente: 'https://en.wikipedia.org/wiki/The_General_(locomotive)', referencia: ref('general.jpg', 'File:The General, Western & Atlantic RR Locomotive Stolen in Andrews Raid, 1862.jpg', 'CC0', 'Gary Todd'),
    sinonimos: ['the general', 'general', 'andrews raid']},
  'loco-little-wonder-1869': {nombre: 'Little Wonder (doble Fairlie, 1869)', nombre_en: 'Little Wonder (double Fairlie, 1869)', periodo: [1869, 1882],
    tipo: 'locomotora', pais: 'GBR', metros: [6.5, 1.9, 2.8], crear: littleWonder,
    fuente: 'Wikipedia «Festiniog Railway Little Wonder» y «Fairlie locomotive» (1869; 0-4-4-0T, ruedas de 2 ft 4 in, vía de 597 mm; retirada en 1882); proporciones medidas sobre la foto de 1871, ±15 %',
    fuente_en: 'Wikipedia “Festiniog Railway Little Wonder” and “Fairlie locomotive” (1869; 0-4-4-0T, 2 ft 4 in wheels, 597 mm gauge; withdrawn in 1882); proportions measured on the 1871 photo, ±15 %',
    url_fuente: 'https://en.wikipedia.org/wiki/Festiniog_Railway_Little_Wonder', referencia: ref('little-wonder.jpg', 'File:Ffestiniog PDold 5.jpg', 'Dominio público', 'Autor desconocido (Festiniog Railway Archive, 1871)'),
    sinonimos: ['little wonder', 'fairlie', 'double fairlie', 'ffestiniog']},
  'loco-shay-1880': {nombre: 'Locomotora Shay de engranajes (Lima, desde 1880)', nombre_en: 'Shay geared locomotive (Lima, from 1880)', periodo: [1880, 9999],
    tipo: 'locomotora', pais: 'USA', metros: [9.5, 2.6, 4.0], crear: shay,
    fuente: 'Wikipedia «Shay locomotive» (prototipo de Lima en 1880, patente de 1881; cilindros verticales, árbol con cardán y piñones cónicos); aspecto de la Dixiana (clase B); proporciones medidas sobre la foto, ±15 %',
    fuente_en: 'Wikipedia “Shay locomotive” (Lima prototype of 1880, 1881 patent; vertical cylinders, line shaft with universal joints and bevel gears); look of the Dixiana (class B); proportions measured on the photo, ±15 %',
    url_fuente: 'https://en.wikipedia.org/wiki/Shay_locomotive', referencia: ref('shay.jpg', 'File:DixianaRightSide.JPG', 'CC SA 1.0', 'Leonard G.'),
    sinonimos: ['shay', 'geared locomotive', 'lima']},
  'loco-hardwicke-1892': {nombre: 'LNWR nº 790 «Hardwicke» (1892)', nombre_en: 'LNWR No. 790 "Hardwicke" (1892)', periodo: [1892, 1932],
    tipo: 'locomotora', pais: 'GBR', metros: [13.41, 2.4, 4.2], crear: hardwicke,
    fuente: 'Wikipedia «LNWR Improved Precedent Class» (2-4-0; motrices de 6 ft 9 in; largo 44 ft 0 in; nº 790 de abril de 1892, retirada en 1932, NRM); resto medido sobre la foto, ±10 %',
    fuente_en: 'Wikipedia “LNWR Improved Precedent Class” (2-4-0; 6 ft 9 in driving wheels; length 44 ft 0 in; No. 790 of April 1892, withdrawn in 1932, NRM); the rest measured on the photo, ±10 %',
    url_fuente: 'https://en.wikipedia.org/wiki/LNWR_Improved_Precedent_Class', referencia: ref('hardwicke.jpg', 'File:790 HARDWICKE National Railway Museum.jpg', 'CC BY-SA 2.0', 'David Ingham'),
    sinonimos: ['hardwicke', 'precedent', 'race to the north']},
  'loco-gg1-1934': {nombre: 'PRR GG1 (eléctrica, 1934)', nombre_en: 'PRR GG1 (electric, 1934)', periodo: [1934, 1983],
    tipo: 'locomotora', pais: 'USA', metros: [24.23, 3.2, 5.6], crear: gg1,
    fuente: 'Railroad Museum of Pennsylvania (GG1 4800): 79 ft 6 in, 2-C+C-2, motrices de 57 in; en servicio hasta 1983 (NJ Transit); resto medido sobre la foto, ±10 %',
    fuente_en: 'Railroad Museum of Pennsylvania (GG1 4800): 79 ft 6 in, 2-C+C-2, 57 in driving wheels; in service until 1983 (NJ Transit); the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.rrmuseumpa.org/', referencia: ref('gg1.jpg', 'File:PRR GG1 4890 at NRM, Green Bay, 20040426.jpg', 'CC BY-SA 2.0', 'Sean Lamb (Slambo)'),
    sinonimos: ['gg1', 'pennsylvania railroad gg1']},
  'loco-mallard-1938': {nombre: 'LNER A4 nº 4468 «Mallard» (1938)', nombre_en: 'LNER A4 No. 4468 Mallard (1938)', periodo: [1938, 1963],
    tipo: 'locomotora', pais: 'GBR', metros: [21.7, 2.8, 4.1], crear: mallard,
    fuente: 'National Railway Museum (4468 Mallard, 1938–1963): 4-6-2, motrices de 6 ft 8 in, 71 ft con ténder; resto medido sobre la foto, ±10 %',
    fuente_en: 'National Railway Museum (4468 Mallard, 1938–1963): 4-6-2, 6 ft 8 in driving wheels, 71 ft with tender; the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.railwaymuseum.org.uk/', referencia: ref('mallard.jpg', 'File:LNER Class A4 4468 Mallard National Railway Museum.jpg', 'CC BY 3.0', 'BWard 1997'),
    sinonimos: ['mallard', 'a4', 'lner a4']},
  'loco-emd-f7-1949': {nombre: 'EMD F7 A (diésel, 1949)', nombre_en: 'EMD F7 A (diesel, 1949)', periodo: [1949, 1995],
    tipo: 'locomotora', pais: 'USA', metros: [15.6, 3.25, 4.7], crear: f7,
    fuente: 'Historic Trains (Project F-7, ATSF 315/316): 50 ft 8 in, 10 ft 8 in de ancho, ruedas de 40 in; resto medido sobre la foto, ±10 %',
    fuente_en: 'Historic Trains (Project F-7, ATSF 315/316): 50 ft 8 in, 10 ft 8 in wide, 40 in wheels; the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.historictrains.org/projects/project-f-7', referencia: ref('emd-f7.jpg', 'File:ATSF 309 (Flickr 22322834666).jpg', 'Dominio público (colección Roger Puta)', 'Roger Puta'),
    sinonimos: ['f7', 'emd f7', 'warbonnet']},
  'tren-shinkansen-serie-0-1964': {nombre: 'Shinkansen serie 0 (1964)', nombre_en: 'Shinkansen 0 Series (1964)', periodo: [1964, 2008],
    tipo: 'locomotora', pais: 'JPN', metros: [50.6, 3.38, 4.0], crear: shinkansen0,
    fuente: 'Railway Museum (Saitama) y JR West (último servicio, 14-12-2008): coche de 25 m, 3,38 m × 3,975 m, ruedas de 910 mm; morro medido sobre la foto, ±10 %',
    fuente_en: 'Railway Museum (Saitama) and JR West (last service, 14 December 2008): 25 m car, 3.38 m × 3.975 m, 910 mm wheels; nose measured on the photo, ±10 %',
    url_fuente: 'https://www.railway-museum.jp/en/', referencia: ref('shinkansen-serie-0.jpg', 'File:Shinkansen Series0 R67 JNRcolor.jpg', 'CC BY 3.0 / GFDL', 'ナダテ (Nadate)'),
    sinonimos: ['shinkansen', 'serie 0', 'tren bala', 'bullet train']},
  'tren-tgv-sud-est-1981': {nombre: 'TGV Sud-Est (1981)', nombre_en: 'TGV Sud-Est (1981)', periodo: [1981, 2020],
    tipo: 'locomotora', pais: 'FRA', metros: [41.15, 2.81, 5.4], crear: tgvSudEst,
    fuente: 'Groupe SNCF (primer servicio 27-9-1981; retirado en 2019–2020): motriz de 22,15 m, remolque de 18,7 m, 2,81 m de ancho; resto medido sobre la foto, ±10 %',
    fuente_en: 'Groupe SNCF (first service 27 September 1981; withdrawn in 2019–2020): 22.15 m power car, 18.7 m trailer, 2.81 m wide; the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.groupe-sncf.com/fr/groupe/patrimoine-archives/tgv-45-ans', referencia: ref('tgv-sud-est.jpg', 'File:TGV original livery 1987.jpg', 'CC BY 2.0', 'Phillip Capper'),
    sinonimos: ['tgv', 'tgv sud-est', 'tgv pse']},
  'tren-fuxing-cr400af-2017': {nombre: 'CR400AF «Fuxing» (2017)', nombre_en: 'CR400AF Fuxing (2017)', periodo: [2017, 9999],
    tipo: 'locomotora', pais: 'CHN', metros: [52.75, 3.36, 5.5], crear: fuxing,
    fuente: 'China State Railway Group / CRRC (CR400AF, en servicio desde 2017): coche de cabeza 27,3 m, intermedio 25 m, 3,36 m × 4,05 m; resto medido sobre la foto, ±10 %',
    fuente_en: 'China State Railway Group / CRRC (CR400AF, in service since 2017): 27.3 m end car, 25 m intermediate car, 3.36 m × 4.05 m; the rest measured on the photo, ±10 %',
    url_fuente: 'https://www.crrcgc.cc/en', referencia: ref('fuxing-cr400af.jpg', 'File:CR400AF-2031 at Shoupakou (20180506093817).jpg', 'CC BY-SA 4.0', 'N509FZ'),
    sinonimos: ['fuxing', 'cr400af', 'crh', 'alta velocidad china']},
} as Record<string, PiezaFerro>).map(([k, v]) => [k, {...v, grupo: v.periodo[0] >= 1900 ? GRUPO_FERRO_3 : v.periodo[0] >= 1847 ? GRUPO_FERRO_2 : GRUPO_FERRO_1, crear: nueva(v.crear)}]));

/** ¿Puede salir esta pieza en un proyecto del año `anio`? */
export const piezaDeSuEpoca = (clave: string, anio: number) => {
  const p = FERROCARRILES_HISTORICOS[clave];
  return !p || (anio >= p.periodo[0] && anio <= p.periodo[1]);
};

/** Objects tab: build railway pieces with every part as its own mesh (see Pieza.sinFusion). */
export const ferroSinFusion = (si: boolean) => {
  Pieza.sinFusion = si;
};

/** «Anatomy exact» (src/anatomy-exact/): builds a railway piece once and returns every primitive it laid down. */
export const grabarPrimitivas = (clave: string, crear?: () => THREE.Group): GrabacionAnat | null => {
  const p = crear ? {crear} : FERROCARRILES_HISTORICOS[clave];
  if (!p) return null;
  Pieza.grabacion = {prims: [], curva: 0};
  try {
    p.crear();
    return Pieza.grabacion;
  } finally {
    Pieza.grabacion = null;
  }
};
