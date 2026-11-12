export const PRELUDIO_ESPACIO: number;
export const DISOLVER_ESPACIO: number;
export const HUECO_MINIMO_ESPACIO: number;
export const ZOOM_CAPTURA: number;
export const FASES_MISION: string[];
export function planMision(fases?: unknown): {fases: unknown[]; en: Record<string, number>; fin: number};
export interface Regreso {e: {id?: string; origen: [number, number]; [k: string]: unknown}; torre: boolean; sep: number; captura: number; espacio: number}
export function regresosDe(p: unknown): Regreso[];
export function veoPropulsor(camara: unknown[], t: number, r: Regreso, o?: {torre?: boolean}): boolean;
export function momentosRegreso(r: Regreso): {id: string; t: number; torre?: boolean}[];
export function regresoPropulsorVisible(p: unknown, o?: {nuevoId?: () => string; en?: boolean; solo?: string[] | null}):
  {camara: Array<Record<string, unknown>>; notas: string[]};
