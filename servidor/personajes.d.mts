// Tipos de servidor/personajes.mjs para el editor (src/main.ts, herramienta «Personaje»).
export type MandatoPersonaje = {cargo: string; pais: string; estado: string; desde: number | null; hasta: number | null};
export type RetratoPersonaje = {archivo: string; url: string; pagina: string; licencia: string; clase: string; autor: string};
export type FichaPersonaje = {qid: string; nombre: string; nombre_en?: string; descripcion: string; descripcion_en?: string; nace: number | null; muere: number | null;
  cargos: MandatoPersonaje[]; retrato?: RetratoPersonaje};
export type CatalogoPersonajes = {fuente: string; generado: string; capitales: Record<string, {nombre: string; en: [number, number]}>;
  personas: FichaPersonaje[]};
export const normalizar: (s: string) => string;
export const buscarPersonajes: (lista: readonly FichaPersonaje[], consulta: string,
  opciones?: {pais?: string | null; anio?: number | null; limite?: number}) => FichaPersonaje[];
export const cargoPrincipal: (p: FichaPersonaje, pais?: string | null, anio?: number | null) => {cargo: string; pais: string | null};
export const aniosDeCargo: (p: FichaPersonaje, cargo?: string | null, pais?: string | null) => string;
export const creditoFoto: (p: FichaPersonaje) => string;
export const autorCommons: (autor: unknown) => string;
export const limpiarCreditosFoto: (fuente: unknown) => string;
export const urlRetrato: (p: FichaPersonaje, ancho?: number) => string | null;
export const datosTarjeta: (p: FichaPersonaje, opciones?: {pais?: string | null; cargo?: string | null; anios?: string | null; anio?: number | null}) => {
  persona: string; qid: string; cargo: string; anios: string; pais: string | null; credito: string; retrato: RetratoPersonaje | null};
export const CARGOS_EN: Record<string, string>;
export const cargoEnIngles: (cargo: string) => string | null;
export const cargoEnEspanol: (cargo: string) => string;
export const aniosEnIngles: (anios: string) => string;
export const nombreEnIngles: (p: FichaPersonaje) => string;
export const creditoFotoEn: (p: FichaPersonaje) => string;
export const datosTarjetaEn: (p: FichaPersonaje, opciones?: {pais?: string | null; cargo?: string | null; anios?: string | null; anio?: number | null}) => {
  persona: string; qid: string; cargo: string; anios: string; pais: string | null; credito: string; retrato: RetratoPersonaje | null;
  descripcion: string};
