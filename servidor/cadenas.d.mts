// Tipos de servidor/cadenas.mjs (plantilla de cadenas de valor) para el editor.
type Doble = {es: string; en: string};
export type Fuente = {url: string; titulo: string; fecha: string; corto?: string | Doble};
export const ETAPAS: Record<string, {es: string; en: string; color: string; pieza: string}>;
export const VEHICULOS: Record<string, string | null>;
export function etapaDe(cadena: unknown, id: string): {id: string; es: string; en: string; color: string; pieza: string};
export function idsEtapas(cadena: unknown): string[];
export function validarCadena(cadena: unknown): {nodos: Record<string, unknown>[]; flujos: Record<string, unknown>[]; problemas: Doble[]};
export function fuentesDe(cadena: unknown): Fuente[];
export function encuadre(puntos: [number, number][], W: number, H: number, margen?: number, zMin?: number, zMax?: number): {centro: [number, number]; zoom: number};
export function cadenaAProyecto(cadena: unknown, opciones?: {formato?: '16:9' | '9:16'; idioma?: 'es' | 'en'; modo?: 'mapa' | 'esquema'}):
  {proyecto: Record<string, unknown> | null; problemas: Doble[]};
export function textosProyecto(p: unknown): string[];
export function textosDeIdioma(cadena: unknown, idioma: 'es' | 'en'): string[];
