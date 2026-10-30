import type {GrabacionAnat} from '../ferrocarriles-historicos';
export type FigureItem = {piece: string; key: number; lift: number; shift: [number, number]; svg: string};
export type Figure = {width: number; height: number; label: string; halo: string; pieces: string[]; settleMs: number; buildMs: number; approximated: number; items: FigureItem[]};
export const SPRING: {stagger: number; stiffness: number; damping: number; substeps: number};
export function buildFigure(rec: GrabacionAnat, options?: {width?: number; height?: number; azimuth?: number; label?: string}): Figure;
export const EXACT_KINDS: string[];
export function approximatedIn(rec: GrabacionAnat): number;
