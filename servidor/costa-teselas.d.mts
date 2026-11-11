export const COSTA_Z: [number, number];
export const COSTA_D: number;
export function teselaCosta(z: number, x: number, y: number): Promise<Buffer | null>;
export function codificarDistancia(d: number): number;
export function decodificarDistancia(v: number): number;
export function rellenar(m: Uint8Array, anillos: number[][][], v?: number, ancho?: number, alto?: number): void;
export function distancia(m: Uint8Array, w: number, h: number, objetivo: number): Float64Array;
export function codificarTesela(mar: Uint8Array, playa: Uint8Array, z: number, y: number, lado?: number): Buffer;
