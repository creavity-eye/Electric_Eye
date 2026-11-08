// Tipos de servidor/capas-datos.mjs («Capas de datos»: colecciones, búsqueda y pedidos del chat) para el editor.
type Doble = {es: string; en: string};
export type Coleccion = {id: string; tema: string; es: string; en: string; anios: string; min?: number; max?: number; anioInicial?: number;
  grupo?: string; campo?: 'anioFerro' | 'anioInternet'; capas?: string[]; icono: 'tren' | 'red' | 'barco' | 'cable'; color: string; resumen: Doble; claves: string[];
  /** Ajustes con que entra cada capa (id del catálogo → filtro/estilo). */
  extra?: Record<string, {filtro?: Record<string, unknown>; estilo?: Record<string, unknown>}>;
  /** Licencia no comercial: el panel lo avisa. */
  noComercial?: Doble};
export type Pedido = {accion: 'anadir' | 'quitar'; coleccion: string; anio?: number; fin?: number};
export const TEMAS: ({id: string} & Doble)[];
export const COLECCIONES: Coleccion[];
export function normalizar(s: string): string;
export function coleccion(id: string): Coleccion | null;
export function puntuar(col: Coleccion, consulta: string): number;
export function buscarColecciones(consulta: string): Coleccion[];
export function capaEncaja(c: {id: string; nombre: string; nombre_en?: string; grupo: string}, consulta: string): boolean;
export function pedidoDeCapa(texto: string): Pedido | null;
export function resumenPedido(r: Pedido, n: number, idioma?: 'es' | 'en'): string;
