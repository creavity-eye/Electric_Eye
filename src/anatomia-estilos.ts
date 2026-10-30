// Estilos gráficos de la pestaña «Anatomía»: sobrescriben las variables --anatomy-* del kit (public/anatomia/,
// skill MIT wheresryan22/anatomy). Cada estilo es una paleta completa; los oscuros llevan caras más claras que el
// fondo para que las piezas se lean.
type Doble = {es: string; en: string};
export interface EstiloAnatomia {id: string; nombre: Doble; uso: Doble; v: Record<string, string>}
const oscuro = (page: string, face: string, top: string, sh: [string, string, string, string], hi: string, mid: string, lo: string, text: string, dot: string) => ({
  page, card: page, paper: page, face, top, 'shade-0': sh[0], 'shade-1': sh[1], 'shade-2': sh[2], 'shade-3': sh[3],
  'lit-top': top, 'lit-shade': face, hi, mid, lo, faint: lo, text, strong: '#ffffff', halo: '#000000', dot,
});
export const ESTILOS: EstiloAnatomia[] = [
  {id: 'original', nombre: {es: 'Original', en: 'Original'}, uso: {es: 'El de Anatomy', en: 'Anatomy default'}, v: {}},
  {id: 'plano', nombre: {es: 'Plano técnico', en: 'Blueprint'}, uso: {es: 'Motores, cohetes, reactores', en: 'Engines, rockets, reactors'},
    v: oscuro('#0d2a4a', '#2a5f99', '#3a76b8', ['#173f6e', '#1d4b80', '#225690', '#28609f'], '#e6f2ff', '#9cc6f2', '#5d8fc7', '#bcd9f7', '#ffffff')},
  {id: 'caspian', nombre: {es: 'Noche Caspian', en: 'Caspian night'}, uso: {es: 'Pasa al mapa sin corte', en: 'Seamless cut to the map'},
    v: oscuro('#0e1116', '#3d4552', '#4c5666', ['#262c35', '#2d343e', '#343c47', '#3b4450'], '#f3e7c9', '#c9b68f', '#7d735f', '#d8ccb0', '#e8b54a')},
  {id: 'sepia', nombre: {es: 'Atlas sepia', en: 'Sepia atlas'}, uso: {es: 'Historia, ferrocarriles', en: 'History, railways'},
    v: {page: '#e9dcc0', card: '#f1e6cc', paper: '#f1e6cc', face: '#f6ecd4', top: '#faf1dc', 'shade-0': '#c4ad80', 'shade-1': '#d2bd93', 'shade-2': '#dfcca6', 'shade-3': '#eadcbb', 'lit-top': '#fff6e0', 'lit-shade': '#e6d6b3', hi: '#3d2b17', mid: '#7a5a33', lo: '#a88d66', faint: '#c9b089', text: '#5a4325', strong: '#2a1c0c', dot: '#7a2e1a'}},
  {id: 'neon', nombre: {es: 'Neón tech', en: 'Neon tech'}, uso: {es: 'Chips, internet', en: 'Chips, internet'},
    v: oscuro('#05050b', '#26265e', '#30307a', ['#151538', '#1a1a45', '#1f1f52', '#24245e'], '#3df5ff', '#c77dff', '#6a3db3', '#9fdcff', '#ff3df0')},
  {id: 'acero', nombre: {es: 'Industrial acero', en: 'Industrial steel'}, uso: {es: 'Minería, fábricas', en: 'Mining, factories'},
    v: {page: '#3a3d40', card: '#45494d', paper: '#45494d', face: '#8e959c', top: '#a9b0b7', 'shade-0': '#55595e', 'shade-1': '#636970', 'shade-2': '#727980', 'shade-3': '#80878e', 'lit-top': '#c3c9cf', 'lit-shade': '#9aa1a8', hi: '#1a1c1e', mid: '#f2a33a', lo: '#2c2f32', faint: '#5d6166', text: '#e6e8ea', strong: '#ffffff', dot: '#f2a33a'}},
  {id: 'editorial', nombre: {es: 'Editorial', en: 'Editorial'}, uso: {es: 'Explicativos generales', en: 'General explainers'},
    v: {page: '#fff7ec', card: '#ffffff', paper: '#ffffff', face: '#ffd9b8', top: '#ffe9d6', 'shade-0': '#e8774a', 'shade-1': '#f09464', 'shade-2': '#f6b084', 'shade-3': '#fbc8a4', 'lit-top': '#fff1e4', 'lit-shade': '#ffc79c', hi: '#1d2b53', mid: '#e8774a', lo: '#7a8bbf', faint: '#c7cfe8', text: '#1d2b53', strong: '#0d1633', dot: '#e8774a'}},
  {id: 'rayosx', nombre: {es: 'Rayos X', en: 'X-ray'}, uso: {es: 'Interiores', en: 'Insides'},
    v: oscuro('#000000', '#0f3d48', '#145060', ['#08262e', '#0a2d36', '#0c343f', '#0e3b47'], '#b8f7ff', '#4fd1e3', '#22798a', '#7fe0ef', '#9ff3ff')},
  {id: 'militar', nombre: {es: 'Militar oliva', en: 'Military olive'}, uso: {es: 'Arsenal', en: 'Arsenal'},
    v: oscuro('#2b2f22', '#6a7350', '#7d875f', ['#454c36', '#4f573e', '#596246', '#636c4e'], '#f4f0dc', '#d9cc96', '#8c8566', '#d8d2b0', '#d9a441')},
  {id: 'nuclear', nombre: {es: 'Energía nuclear', en: 'Nuclear energy'}, uso: {es: 'Uranio, Cameco', en: 'Uranium, Cameco'},
    v: {page: '#f4f6ee', card: '#ffffff', paper: '#ffffff', face: '#eef3d9', top: '#f6f9e6', 'shade-0': '#a9bc5c', 'shade-1': '#bccc78', 'shade-2': '#cfdb98', 'shade-3': '#e1e9b8', 'lit-top': '#fbfdf0', 'lit-shade': '#e3ebbd', hi: '#1f3a1f', mid: '#5f7d16', lo: '#94a85a', faint: '#c9d39e', text: '#2d4a1e', strong: '#13240f', dot: '#e3c400'}},
  {id: 'tinta', nombre: {es: 'Grabado a tinta', en: 'Ink engraving'}, uso: {es: 'Tono enciclopedia', en: 'Encyclopedia tone'},
    v: {page: '#fafafa', card: '#ffffff', paper: '#ffffff', face: '#ffffff', top: '#ffffff', 'shade-0': '#bdbdbd', 'shade-1': '#d6d6d6', 'shade-2': '#e8e8e8', 'shade-3': '#f4f4f4', 'lit-top': '#ffffff', 'lit-shade': '#f0f0f0', hi: '#000000', mid: '#000000', lo: '#444444', faint: '#888888', text: '#111111', strong: '#000000', weight: '1.1px', dot: '#000000'}},
  {id: 'macrowise', nombre: {es: 'Marca MacroWise', en: 'MacroWise brand'}, uso: {es: 'Identidad de la serie', en: 'Series identity'},
    v: oscuro('#0a1630', '#2f5097', '#3b62b3', ['#1d3466', '#223c74', '#274483', '#2c4c91'], '#ffffff', '#ff9a45', '#6f8fd0', '#c9d6f2', '#ff8a2a')},
  {id: 'pastel', nombre: {es: 'Pastel', en: 'Pastel'}, uso: {es: 'Didáctico', en: 'Educational'},
    v: {page: '#f5f1fa', card: '#fdfbff', paper: '#fdfbff', face: '#ffffff', top: '#ffffff', 'shade-0': '#bcaedf', 'shade-1': '#ccc0ea', 'shade-2': '#dcd3f2', 'shade-3': '#ebe5f8', 'lit-top': '#ffffff', 'lit-shade': '#ebe5f8', hi: '#3a2d5c', mid: '#7a6ab3', lo: '#aa9ed3', faint: '#d6cfeb', text: '#4b3f6e', strong: '#241a40', dot: '#e07aa8'}},
];
export const cssDe = (e: EstiloAnatomia) =>
  Object.keys(e.v).length ? ':root,:root[data-theme],html,body{' + Object.entries(e.v).map(([k, v]) => `--anatomy-${k}:${v}!important`).join(';') + '}' : '';
