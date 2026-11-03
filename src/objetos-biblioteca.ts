// Objects tab · the library: every object the tab can show, grouped BY THEME (what the object is about), not by the
// technology that draws it. Built only from existing catalogue metadata (src/catalogo3d.ts familia / tipo / grupo) and
// the list of pieces that also have an «Anatomía exacta» figure (src/anatomy-exact/vista.ts PIEZAS_EXACTAS).
// Nothing is described here: names, descriptions, sizes and sources come from the catalogue entries themselves.
import {catalogo3d, type Pieza3d} from './catalogo3d';
import {HUMANOIDES} from './objetos-tecnicos';

export type Doble = {es: string; en: string};
export type Tema = {id: string; nombre: Doble};
export type ObjetoBib = {
  /** Catalogue key (`kit:…` for the Anatomy kit demo figures). */
  clave: string;
  nombre: Doble;
  tema: string;
  /** Sub-heading inside the theme (railway era, defence domain…), from the catalogue group. */
  sub?: Doble;
  tipo: string;
  /** Views it supports. */
  vistas: {d3: boolean; exacta: boolean; kit: boolean};
  /** Key of its «Anatomía exacta» figure (`cat:tanque`, `loco-rocket-1829`…). */
  exacta?: string;
  pieza?: Pieza3d;
  busca: string;
};

export const TEMAS: Tema[] = [
  {id: 'destacados', nombre: {es: 'Destacados', en: 'Featured'}},
  {id: 'energia', nombre: {es: 'Energía nuclear e infraestructura energética', en: 'Nuclear power and energy infrastructure'}},
  {id: 'tecnologia', nombre: {es: 'Semiconductores y tecnología', en: 'Semiconductors and technology'}},
  {id: 'robots', nombre: {es: 'Robots humanoides', en: 'Humanoid robots'}},
  {id: 'espacio', nombre: {es: 'Espacio', en: 'Space'}},
  {id: 'tierra', nombre: {es: 'Defensa · tierra', en: 'Defence · land'}},
  {id: 'aire', nombre: {es: 'Defensa · aire', en: 'Defence · air'}},
  {id: 'mar', nombre: {es: 'Defensa · mar', en: 'Defence · sea'}},
  {id: 'antiaerea', nombre: {es: 'Defensa aérea', en: 'Air defence'}},
  {id: 'misiles', nombre: {es: 'Misiles', en: 'Missiles'}},
  {id: 'ferrocarril', nombre: {es: 'Ferrocarril por época', en: 'Railways by era'}},
  {id: 'transporte', nombre: {es: 'Transporte civil', en: 'Civil transport'}},
  {id: 'ciudad', nombre: {es: 'Infraestructura y ciudad', en: 'Infrastructure and city'}},
  {id: 'historia', nombre: {es: 'Ejércitos de época', en: 'Historical armies'}},
  {id: 'kit', nombre: {es: 'Ejemplos del kit Anatomy', en: 'Anatomy kit examples'}},
];

/** Featured: real named assemblies and an «Anatomía exacta» figure (or real named assemblies in 3D). */
export const DESTACADOS = ['vasija-pwr', 'gpu-rtx-2080', 'optimus-gen2', 'starship-completo', 'tanque', 'f-16', 'destructor', 'f-35', 'patriot', 'cupula-lanzador', 'ford',
  'loco-rocket-1829', 'loco-general-1855'];

/** The six demo figures that ship with the Anatomy kit (MIT, wheresryan22/anatomy), in public/anatomia/. */
export const KIT: {id: string; nombre: Doble; nota: Doble}[] = [
  {id: 'raptor-engine', nombre: {es: 'Motor Raptor 2 (Starship)', en: 'Raptor 2 engine (Starship)'}, nota: {es: 'Despiece en 11 conjuntos y encendido', en: '11-assembly breakdown and firing'}},
  {id: 'desk-computer', nombre: {es: 'Ordenador de sobremesa', en: 'Desk computer'}, nota: {es: 'Interactivo: escribe en él', en: 'Interactive: type on it'}},
  {id: 'arcade-cabinet', nombre: {es: 'Máquina arcade', en: 'Arcade cabinet'}, nota: {es: 'Interactivo, sin despiece', en: 'Interactive, no breakdown'}},
  {id: 'ripple-tank', nombre: {es: 'Cubeta de ondas', en: 'Ripple tank'}, nota: {es: 'Ondas, agua y luz (WebGL)', en: 'Waves, water and light (WebGL)'}},
  {id: 'dial-indicator', nombre: {es: 'Reloj comparador', en: 'Dial indicator'}, nota: {es: 'Interactivo: mueve el carro', en: 'Interactive: slide the carriage'}},
  {id: 'push-button', nombre: {es: 'Pulsador', en: 'Push button'}, nota: {es: 'Interactivo: púlsalo', en: 'Interactive: press it'}},
];

/** Railway group names the catalogue has only in Spanish (catalogo3d-en has no entry for them). */
const GRUPO_EN_FIJO: Record<string, string> = {'Ferrocarriles 1900–2026': 'Railways 1900–2026', 'Objetos técnicos': 'Technical objects'};

const temaDe = (p: Pieza3d): string => {
  if (p.clave === 'vasija-pwr') return 'energia';
  if (HUMANOIDES.has(p.clave)) return 'robots';
  if (p.tipo === 'tecnico') return 'tecnologia';
  if (p.tipo === 'energia') return 'energia';
  if (p.tipo === 'espacio') return 'espacio';
  if (p.periodo || /^Ferrocarriles/.test(p.grupo)) return 'ferrocarril';
  if (p.tipo === 'transporte' || p.tipo === 'mercante') return 'transporte';
  if (p.tipo === 'ciudad' || p.tipo === 'urbano') return 'ciudad';
  if (p.epoca || /^(Ejércitos|Estandartes) de época/.test(p.grupo)) return 'historia';
  if (p.tipo === 'blindado' || p.tipo === 'lanzador') return 'tierra';
  if (p.tipo === 'avion' || p.tipo === 'helicoptero' || p.tipo === 'dron') return 'aire';
  if (p.tipo === 'buque' || p.tipo === 'submarino') return 'mar';
  if (p.tipo === 'defensa') return 'antiaerea';
  if (p.tipo === 'misil') return 'misiles';
  return 'ciudad';
};

/** Builds the library. `exactas`: keys of PIEZAS_EXACTAS (railway/technical keys as is, catalogue ones as `cat:clave`). */
export const construirBiblioteca = (exactas: string[]): ObjetoBib[] => {
  const exacta = new Map<string, string>();
  for (const k of exactas) exacta.set(k.startsWith('cat:') ? k.slice(4) : k, k);
  const objs: ObjetoBib[] = catalogo3d()
    .filter((p) => p.familia !== 'monumento')
    .map((p) => {
      const tema = temaDe(p);
      const subEs = tema === 'ferrocarril' || tema === 'historia' ? p.grupo : undefined;
      const sub = subEs ? {es: subEs, en: GRUPO_EN_FIJO[subEs] ?? p.grupo_en ?? subEs} : undefined;
      const nombre = {es: p.nombre, en: p.nombre_en ?? p.nombre};
      return {clave: p.clave, nombre, tema, sub, tipo: p.tipo, vistas: {d3: true, exacta: exacta.has(p.clave), kit: false}, exacta: exacta.get(p.clave), pieza: p,
        busca: [p.clave, nombre.es, nombre.en, p.grupo, p.grupo_en ?? '', ...(p.sinonimos ?? []), p.periodo?.[0] ?? ''].join(' ').toLowerCase()};
    });
  for (const k of KIT)
    objs.push({clave: `kit:${k.id}`, nombre: k.nombre, tema: 'kit', tipo: 'kit', vistas: {d3: false, exacta: false, kit: true}, busca: `${k.id} ${k.nombre.es} ${k.nombre.en} anatomy kit`.toLowerCase()});
  return objs;
};

/** Theme counts (featured excluded: they also stay in their own theme). */
export const contarTemas = (objs: ObjetoBib[]) => {
  const n: Record<string, number> = {};
  for (const o of objs) n[o.tema] = (n[o.tema] ?? 0) + 1;
  n.destacados = DESTACADOS.filter((k) => objs.some((o) => o.clave === k)).length;
  return n;
};
