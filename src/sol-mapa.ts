// Sol del mapa fotográfico (estilo Hiperreal) según lugar, fecha y hora (directives/estilo-cine-realista.md, regla 1):
// lo comparten el relieve sombreado (src/estilos.ts, capasHiperreal: luz rasante desde el azimut del sol, sombras largas
// con sol bajo) y el etalonaje de cine (src/overlay.ts, etalonajeFoto: luz más cálida cuanto más bajo está el sol).
// Sin hora elegida, el perfil por defecto de la directiva: sol de tarde a 20° (hora dorada temprana), nunca el
// mediodía plano. Misma fórmula que posicionSolar de src/ciudad-edificios3d.ts (sin Three.js, para el estilo y el lienzo).
import type {OpcionesEstilo} from './proyecto';

const RAD = Math.PI / 180;
/** Elevación por defecto (grados) sin hora elegida: tarde, luz cálida y sombras de casi 3 alturas. */
export const ELEVACION_POR_DEFECTO = 20;

/** Posición del sol (azimut desde el norte, horario; elevación en grados) a una hora solar, latitud y día del año. */
export const posicionSol = (lat: number, hora: number, dia = 145) => {
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + dia)) / 365) * RAD;
  const H = (hora - 12) * 15 * RAD;
  const phi = lat * RAD;
  const el = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(decl) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
  return {azimut: ((az / RAD) + 360) % 360, elevacion: el / RAD};
};

/** Hora de la tarde en que el sol baja a `el` grados (búsqueda de 12 a 22 h). */
const horaDeTarde = (lat: number, el: number, dia: number) => {
  for (let x = 12; x < 22; x += 0.05) if (posicionSol(lat, x, dia).elevacion < el) return x;
  return 17;
};

/** Día del año de una fecha ISO (o 145, finales de mayo, sin fecha válida). */
export const diaDelAnio = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  if (!d || !Number.isFinite(d.getTime())) return 145;
  return Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
};

export type SolMapa = {azimut: number; elevacion: number; /** 0 = sol alto y neutro, 1 = sol rasante y dorado. */ calidez: number};

/**
 * Sol del mapa: con `ciudadHora` (hora solar 0–24) el real de esa hora; con `ciudadHoraDorada`, a 12°; sin nada, a 20° por
 * la tarde. La elevación nunca baja de 6° (de noche no hay foto de satélite que iluminar).
 */
export const solMapa = (o: Pick<OpcionesEstilo, 'ciudadHora' | 'ciudadHoraDorada' | 'solLat' | 'solFecha'>, latVista?: number): SolMapa => {
  const lat = Number.isFinite(latVista) ? latVista! : Number.isFinite(o.solLat) ? o.solLat! : 10;
  const dia = diaDelAnio(o.solFecha);
  const hora = o.ciudadHoraDorada ? horaDeTarde(lat, 12, dia)
    : o.ciudadHora !== undefined && Number.isFinite(o.ciudadHora) ? o.ciudadHora : horaDeTarde(lat, ELEVACION_POR_DEFECTO, dia);
  const p = posicionSol(lat, hora, dia);
  const elevacion = Math.max(6, p.elevacion);
  return {azimut: p.azimut, elevacion, calidez: Math.min(1, Math.max(0, (40 - elevacion) / 30))};
};
