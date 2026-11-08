// Valores por defecto y normalización del elemento «espacio» (sin Three.js: lo usa también src/proyecto.ts).
import {ORBITAS, type ParadaEspacio} from './datos';
import type {CamposEspacio} from './tipos';
import {normalizarCapas} from './capas';

export const ESPACIO_POR_DEFECTO: Omit<CamposEspacio, 'tipo'> & {fundido: number} = {
  fecha: '2026-11-04T12:00:00Z', viaje: ['mapa', 'globo', 'orbitas', 'luna'], orbitas: ['leo', 'iss', 'geo', 'transferencia-luna'],
  tramo: 4, pausa: 1.5, velocidad: 600, rotulos: true, leyenda: true, fundido: 0.8,
};

const PARADAS_OK = new Set<ParadaEspacio>(['mapa', 'globo', 'orbitas', 'luna', 'marte']);
export const normalizarEspacio = <T extends Partial<CamposEspacio>>(e: T): T & CamposEspacio => {
  const d = ESPACIO_POR_DEFECTO;
  const num = (v: unknown, x: number, min: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, v) : x);
  const fecha = typeof e.fecha === 'string' && !Number.isNaN(Date.parse(e.fecha)) ? e.fecha : d.fecha;
  const viaje = (Array.isArray(e.viaje) ? e.viaje : d.viaje).filter((x) => PARADAS_OK.has(x));
  const orbitas = (Array.isArray(e.orbitas) ? e.orbitas : d.orbitas).filter((x) => x in ORBITAS);
  return {...e, tipo: 'espacio', fecha, viaje: viaje.length ? viaje : d.viaje, orbitas, tramo: num(e.tramo, d.tramo, 0.5), pausa: num(e.pausa, d.pausa, 0),
    velocidad: num(e.velocidad, d.velocidad, 0), rotulos: e.rotulos ?? d.rotulos, leyenda: e.leyenda ?? d.leyenda,
    ...(e.capas ? {capas: normalizarCapas(e.capas)} : {})};
};

