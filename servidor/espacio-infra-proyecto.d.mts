// Tipos de servidor/espacio-infra-proyecto.mjs para el editor (src/espacio-infra/panel.ts).
type Doble = {es: string; en: string};
type Opc = {idioma?: 'es' | 'en'; formato?: '16:9' | '9:16'};
export const RUMBOS: Record<string, {rumbo: number; fuente: Doble}>;
export function rumboDe(puertoId: string): {rumbo: number; fuente: Doble};
export function coheteParaPlataforma(datos: unknown, puerto: unknown, pad: unknown, pedido?: string | null): {cohete: any; sustituto: any};
export function proyectoLanzamiento(datos: unknown, puerto: unknown, pad: unknown, o?: Opc & {cohete?: string | null; rumbo?: number | null}):
  {proyecto: Record<string, unknown>; cohete: any; sustituto: any; rumbo: {rumbo: number; fuente: Doble}};
export function proyectoPuerto(datos: unknown, puerto: unknown, o?: Opc): {proyecto: Record<string, unknown>};
export function proyectoSitioGuerraFria(datos: unknown, sitio: unknown, o?: Opc): {proyecto: Record<string, unknown>};
