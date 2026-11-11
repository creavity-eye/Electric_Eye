export const MATERIALES_TEJADO: Record<string, [number, number, number]>;
export function tejadosRegion(lon: number, lat: number): Record<string, number>;
export function listaTejados(lon: number, lat: number): [number, [number, number, number]][];
export function paletaTejadosHex(lon: number, lat: number, n?: number): string[];
