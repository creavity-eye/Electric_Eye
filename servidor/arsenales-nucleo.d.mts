export interface PiezaArsenal {
  categoria: string; clave: string; real: string; nombre: string | null; aprox?: string; falta?: string; verificado?: false;
  elemento: {tipo: 'modelo'; modelo: string; pais: string};
}
export function piezasArsenal(datos: unknown, iso: string, categorias?: string[], porClave?: (clave: string) => {nombre: string} | null | undefined):
  {pais: string; nombre: string; fuente: string; capital: [number, number]; piezas: PiezaArsenal[]} | null;
export function filaArsenal(centro: [number, number], n: number, paso?: number): [number, number][];
