export const CARPETA_HIPERREAL: string;
export function tipoImagen(b: Buffer | null | undefined): 'image/jpeg' | 'image/png' | null;
export function coordenadas(ruta: string): [number, number, number] | null;
export function teselaHiperreal(z: number, x: number, y: number): Promise<Buffer | null>;
export function estadoHiperreal(): {fallos: number; ultimo: string; motivo: string; carpeta: string; sinRed: boolean};
