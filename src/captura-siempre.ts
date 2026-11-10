// Captura del Super Heavy SIEMPRE de cerca, también en proyectos del editor (queja del 10-11, «Starship desde Necoclí»:
// a t=30,8 s el encendido de aterrizaje y la captura eran un puntito en un mapa a z12,3; la torre no se veía). Antes el
// plano solo se añadía cuando el proyecto pasaba por `cargar` del conector (servidor/mcp.mjs). Aquí, para todo proyecto
// que abre o exporta el editor (Nuevo, plantillas, chat, galería, proyectos guardados antiguos, exportación por servidor
// y por navegador): si ninguna toma encuadra la torre en la captura, se inserta el plano cercano (sigue al propulsor en
// el descenso, torre ≥ ~40 % del alto, palillos cerrándose y vapor) y la cámara vuelve a su plan. Idempotente; si el
// usuario ya encuadra la captura, no se toca.
import {regresoPropulsorVisible, regresosDe} from '../servidor/regreso-propulsor.mjs';
import type {Keyframe, Proyecto} from './proyecto';

let n = 0;
const nuevoId = () => `cap${Date.now().toString(36).slice(-4)}${(n++).toString(36)}`;

/** Aviso que enseña el editor cuando añade el plano (ES/EN, sin mezclar). */
export const avisoCaptura = (en: boolean) => (en ? 'Catch shot added' : 'Plano de la captura añadido');

/**
 * Asegura el plano de la captura en la torre. Cambia p.camara si hace falta y devuelve el aviso (o null si no tocó nada).
 * Una cámara vacía no se toca (el editor pone su vista libre).
 */
export const asegurarCaptura = (p: Proyecto, en = p.opciones?.idioma === 'en'): string | null => {
  if (!p?.camara?.length || !regresosDe(p).length) return null;
  const r = regresoPropulsorVisible(p, {nuevoId, en, solo: ['captura']});
  if (!r.notas.length) return null;
  p.camara = r.camara as unknown as Keyframe[];
  return avisoCaptura(en);
};

/** Huella de las misiones con regreso (para revisar solo cuando cambian, no a cada edición). */
export const huellaCapturas = (p: Proyecto) => JSON.stringify(regresosDe(p).map((r) =>
  [r.e.id, r.captura, r.torre]));
