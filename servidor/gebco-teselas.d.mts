export function teselaGebco(z: number, x: number, y: number): Promise<Buffer | null>;
export function leerPng(b: Buffer): {w: number; h: number; rgb: Buffer} | null;
export function escribirPng(w: number, h: number, rgb: Buffer): Buffer;
export function aplanarTierra(p: {w: number; h: number; rgb: Buffer}): Buffer;
