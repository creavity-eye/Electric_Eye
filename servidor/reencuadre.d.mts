// Tipos de servidor/reencuadre.mjs para el editor (src/proyecto.ts).
type LonLat = [number, number];
type Toma = {t: number; centro: LonLat; zoom: number; rumbo?: number; inclinacion?: number; corte?: boolean; seguir?: string; [k: string]: unknown};
type ProyectoMin = {ancho: number; alto: number; duracion?: number; camara: Toma[]; elementos?: readonly unknown[]};
type Zona = {arriba: number; abajo: number; derecha: number; izquierda?: number};
export const ZONA_ESTANDAR: Zona;
export const anchoRef: (ancho: number, alto: number) => number;
export const proyectar: (v: {centro: LonLat; zoom: number; rumbo?: number; inclinacion?: number}, en: LonLat, desfase?: number) => {x: number; y: number; k: number} | null;
export const CENTRO_OPTICO_REEL: number;
export const esFormatoReel: (ancho: number, alto: number) => boolean;
export const fraccionCentroOptico: (ancho: number, alto: number) => number;
export const desfaseOptico: (ancho: number, alto: number) => number;
export const zonaUtil: (ancho: number, alto: number, zona?: Zona, margen?: number) => [number, number, number, number];
export const reencuadrar: <K extends Toma>(p: ProyectoMin & {camara: K[]}, ancho: number, alto: number, opciones?: {
  zona?: Zona; inclinacion?: ((k: K) => number) | null; deltaSinFoco?: number; lugarPais?: ((iso: string) => LonLat | null | undefined) | null;
  base?: K[] | null; soloSiHaceFalta?: boolean;
}) => {camara: K[]; planos: {t0: number; dz: number; movido: number; puntos: number; cabe: boolean}[]};
export const fueraDeZona: (p: ProyectoMin, zona?: Zona) => {id: string; nombre: string; t: number; donde: string}[];
