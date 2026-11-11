// Tintas del mar por profundidad de los estilos gráficos (atlas clásico). Módulo puro: lo prueba
// scripts/prueba-tintas-mar.mjs sin Vite.
import type {EstiloId} from './proyecto';

const mezclar = (a: string, b: string, k: number) => {
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};

/** Estilos gráficos que pintan el mar con tintasMar (la rama genérica de capasBase). */
export const TINTAS_MAR: EstiloId[] = ['documental', 'geopolitico', 'noche', 'minimal'];
export const tintasMar = (oceano: string): (string | number)[] => {
  const n = [1, 3, 5].map((i) => parseInt(oceano.slice(i, i + 2), 16));
  const lum = (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) / 255;
  // Mares casi negros (noche): la plataforma se aclara hacia un azul de tinta, no hacia el blanco, o se confunde con
  // la tierra gris (lámina mar-noche, 11-11).
  const orilla = lum < 0.12 ? mezclar(oceano, '#1E3A56', 0.35) : mezclar(oceano, '#FFFFFF', lum > 0.45 ? 0.22 : 0.1);
  const fondo = mezclar(oceano, '#000000', lum > 0.45 ? 0.3 : 0.45);
  const prof = [200, 1000, 2000, 3000, 4000, 5000, 6000];
  return [orilla, ...prof.flatMap((m, i) => [m, mezclar(oceano, fondo, ((i + 1) / 7) ** 1.15)])];
};
