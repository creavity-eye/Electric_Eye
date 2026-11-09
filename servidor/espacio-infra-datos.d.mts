// Tipos de servidor/espacio-infra-datos.mjs para el editor (src/espacio-infra/).
type Doble = {es: string; en: string};
export const COHETES: Record<string, unknown>[];
export const NACIONES: Record<string, Doble & {iso: string}>;
export const ESTADOS: Record<string, Doble>;
export const ESTADOS_COHETE: Record<string, Doble>;
export const TIPOS_SITIO: Record<string, Doble>;
export const MOTIVOS_SIN_MODELO: Record<string, Doble>;
export const GUERRA_FRIA: Record<string, unknown>[];
export const FUENTE_LL2: Doble;
export function claveCohete(nombreLL2: string): string | null;
