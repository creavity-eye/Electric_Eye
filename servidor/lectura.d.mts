// Tipos de servidor/lectura.mjs para el editor (src/main.ts).
export type TipoLectura = 'titulo' | 'fecha' | 'rotulo' | 'cartela' | 'subtitulo' | 'aviso' | 'leyenda' | 'cta' | 'tarjeta';
export const FUNDIDO_LECTURA: number;
export const LECTURA: Record<TipoLectura, {nombre: string; v: number; base: number; min: number; max: number | null}>;
export const TIPOS_LECTURA: TipoLectura[];
export const contarPalabras: (texto: string) => number;
export const lecturaDe: (tipo: TipoLectura, texto: string) => {necesita: number; min: number; max: number | null; palabras: number};
export const duracionPropuesta: (tipo: TipoLectura, texto: string) => number;
export const textoDeLectura: (e: object, p?: {duracion?: number}) => {tipo: TipoLectura; texto: string} | null;
export const revisarLectura: (p: {duracion?: number; elementos?: readonly object[]}) => {
  elemento: string | null; tipo: TipoLectura; texto: string; desde: number; hasta: number; lectura: number; min: number;
  max: number | null; palabras: number; problema: 'corto' | 'largo' | 'sobra'; mensaje: string;
}[];
