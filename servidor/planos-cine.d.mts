// Tipos de servidor/planos-cine.mjs para el editor (src/proyecto.ts, src/main.ts).
type LonLat = [number, number];
type Toma = {t: number; centro: LonLat; zoom: number; rumbo?: number; inclinacion?: number; corte?: boolean; seguir?: string;
  plano?: string; foco?: number; apertura?: number; [k: string]: unknown};
type ProyectoMin = {ancho: number; alto: number; duracion?: number; estilo?: string; camara: Toma[]; elementos?: readonly unknown[]};
export type TipoPlanoCine = 'plano_general' | 'plano_medio' | 'detalle' | 'cenital' | 'orbita' | 'zoom_in' | 'zoom_out' | 'rack_focus';
export const REEL: {
  centroX: number; centroY: number; toleranciaX: number; toleranciaY: number; zoomMaxSeg: number; paneoMaxSeg: number;
  giroMaxSeg: number; duracionMin: number; duracionMax: number; duracionIdeal: number; inclinacionMax: number;
  inclinacionMinAtlas: number; gancho: number;
};
export const PLANOS_CINE: Record<TipoPlanoCine, {nombre: string; movimiento: 'zoom' | 'paneo' | 'giro' | 'foco'; desfaseZoom: number; que: string}>;
export const TIPOS_CINE: TipoPlanoCine[];
export const focoDe: (f: number | string | undefined, ancho: number, alto: number) => number;
export const encuadrarSujeto: (puntos: LonLat[], o?: {ancho?: number; alto?: number; ocupa?: number; inclinacion?: number}) => {centro: LonLat; zoom: number | null};
export const generarPlanoCine: (pl: {tipo: string; desde?: number; duracion?: number; centro?: LonLat; zoom?: number; rumbo?: number;
  inclinacion?: number; [k: string]: unknown}, ctx?: {resolverLugar?: (q: string) => {centro: LonLat; zoom: number}; atlas?: boolean;
  vertical?: boolean; anchoRef?: number; ancho?: number; alto?: number}) => {d: number; kfs: (Toma & {curva: string; vuelo: boolean})[]; notas: string[]};
export const medirPlano: (pl: Toma[], W: number) => {movimientos: string[]; pico: {zoom: number; paneo: number; giro: number}};
export const avisosReel: (p: ProyectoMin, o?: {lugarPais?: ((iso: string) => LonLat | null | undefined) | null}) => string[];
export const adaptarCamaraReel: <K extends Toma>(fuente: ProyectoMin, camara: K[], o?: {ancho?: number; alto?: number;
  lugarPais?: ((iso: string) => LonLat | null | undefined) | null; duracion?: number | null; elementos?: readonly unknown[] | null;
  estilo?: string | null; opciones?: Record<string, unknown> | null}) => {camara: K[]; notas: string[]};
export const regionDePlano: (p: ProyectoMin, pl: Toma[], t0: number, t1: number, lugarPais?: ((iso: string) => LonLat | null | undefined) | null) =>
  {n: number; y: number; alto: number; abajo: number} | null;
export const avisoRegion: (r: {n: number; y: number; alto: number; abajo: number} | null, conSujeto?: boolean) => string | null;
export const acercarRegiones: (pv: ProyectoMin, lugarPais: ((iso: string) => LonLat | null | undefined) | null) => number;
