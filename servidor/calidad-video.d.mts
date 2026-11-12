export interface Salto {t: number; intensidad: number}
export function analizarCambios(cambios: number[], fps: number, ignorar?: ReadonlySet<number>): {movimientoMedio: number; saltos: Salto[]};
export function medirHervor(v: number[]): {mediana: number; p90: number};
export function fotogramasPorHoja(fps: number): number;
export interface ParteCalidad {
  cambios?: [number, number, boolean][];
  hervores?: [number, number][];
  reflejos?: {t: number; r: number; eje: number}[];
  tapadas?: {ciudad: string; rotulo: string; desde: number; hasta: number}[];
  bajoPanel?: {rotulo: string; panel: string; desde: number; hasta: number}[];
}
export function combinarCalidad(partes: ParteCalidad[], fps: number): {movimientoMedio: number; saltos: Salto[];
  hervor: {mediana: number; p90: number}; reflejo: {t: number; r: number; eje: number}[];
  ciudadesTapadas: {ciudad: string; rotulo: string; desde: number; hasta: number}[];
  rotulosBajoPanel: {rotulo: string; panel: string; desde: number; hasta: number}[]};
