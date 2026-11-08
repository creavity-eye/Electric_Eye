// Cables submarinos (TeleGeography, CC BY-NC-SA 3.0, uso no comercial aprobado por el usuario el 08-11-2026):
// regiones de amarre, color por cable / año / propietario y cable resaltado. Los datos: public/datos/cables-submarinos/.
import type {ExpressionSpecification} from 'maplibre-gl';
import type {ElemCapa} from './proyecto';

/** Regiones de amarre (id estable en los datos: propiedad `amarre`). */
export const REGIONES_CABLES: {id: string; es: string; en: string}[] = [
  {id: 'europa', es: 'Europa', en: 'Europe'}, {id: 'america-norte', es: 'América del Norte', en: 'North America'},
  {id: 'caribe', es: 'Caribe y Centroamérica', en: 'Caribbean and Central America'}, {id: 'america-sur', es: 'América del Sur', en: 'South America'},
  {id: 'africa', es: 'África', en: 'Africa'}, {id: 'oriente-medio', es: 'Oriente Medio', en: 'Middle East'},
  {id: 'asia', es: 'Asia', en: 'Asia'}, {id: 'oceania', es: 'Oceanía', en: 'Oceania'},
];
const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** «Europa», «Europe», «europa», «ESP» → etiqueta de los datos («europa», «esp»). */
export const normalizarAmarre = (s: string): string => {
  const q = plano(String(s ?? ''));
  const r = REGIONES_CABLES.find((x) => x.id === q || plano(x.es) === q || plano(x.en) === q);
  return r ? r.id : q.replace(/\s+/g, '-');
};

/** Años de la rampa «por año» (azul profundo → turquesa → ámbar → coral) y gris para lo planificado. */
export const RAMPA_ANIO_CABLES: [number, string][] = [[1990, '#2B3F8C'], [2000, '#2477B3'], [2010, '#1FA38C'], [2018, '#E0A526'], [2026, '#E4572E']];
export const COLOR_PLANIFICADO = '#9AA3AD';

/** ¿Capa con color propio por pieza? (catálogo: campos.color). */
export const tieneColorPorPieza = (campos?: {color?: string}) => Boolean(campos?.color);

/** Color de línea de una capa con color por pieza: el del cable, una rampa por año o un tono por propietario. */
export const colorLineasPorPieza = (e: ElemCapa, campoColor: string, base: string): ExpressionSpecification | string => {
  if (e.color) return base; // color elegido a mano: uno para todos
  const modo = e.estilo?.colorPor ?? 'cable';
  if (modo === 'anio') {
    return ['case', ['==', ['get', 'planificado'], 1], COLOR_PLANIFICADO,
      ['interpolate', ['linear'], ['to-number', ['coalesce', ['get', 'anio'], 2026]], ...RAMPA_ANIO_CABLES.flat()]] as unknown as ExpressionSpecification;
  }
  if (modo === 'propietario') return ['coalesce', ['get', 'colorProp'], base] as ExpressionSpecification;
  return ['coalesce', ['get', campoColor], base] as ExpressionSpecification;
};

/** Expresión «¿esta pieza está resaltada?» (id o nombre, sin distinguir mayúsculas). null si no se resalta nada. */
export const esResaltada = (e: ElemCapa): ExpressionSpecification | null => {
  const r = (e.estilo?.resaltar ?? []).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
  if (!r.length) return null;
  return ['any', ['in', ['downcase', ['to-string', ['get', 'id']]], ['literal', r]],
    ['in', ['downcase', ['to-string', ['get', 'nombre']]], ['literal', r]]] as unknown as ExpressionSpecification;
};
