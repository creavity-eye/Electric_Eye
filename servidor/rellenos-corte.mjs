// Rellenos (países, territorios) que entran en los últimos 1,6 s de un plano de un reel: el mapa cambia de color a la vez
// que la cámara corta (23-12, crítico de la galería: ormuz-flota 9:16 t2, los 6 Estados del Golfo de 1,4 a 3,0 justo antes
// del corte de 3 s, y China en bloqueo-taiwan, de 1,7 a 2,3; a 1 fps el cambio de un tercio del cuadro se leía como un
// corte y dejaba un plano de 1 s; y los de su primer medio segundo). El grupo entra con el corte, de golpe (src/geo.ts visibilidadConCortes): con su escalonado
// el cambio seguía tras el corte. No se mueve si ya salía antes de 1,5 s después del corte ni si el movimiento trae
// avisos nuevos (`avisos(p)`: la cámara del reel centra en cada plano lo que estrena; segunda-guerra-mundial y corea-fuego
// 9:16 dejaban su plano 1 sin la zona que encuadra).
// Lo usan scripts/escenarios/generar.mjs y, sobre las fichas ya hechas, scripts/escenarios/rellenos-corte.mjs.
import {planosDe} from './direccion.mjs';

export const MARGEN_RELLENO = 1.6;

/** Grupos de rellenos pegados al corte: [{corte, ids}] (también lo usa la prueba). */
export const rellenosPegados = (p) => {
  const cs = planosDe(p.camara ?? []).slice(1).map((pl) => pl[0].t);
  const grupos = [];
  for (const c of cs) {
    const ids = (p.elementos ?? []).filter((e) => (e.tipo === 'pais' || e.tipo === 'territorio') && !e.oculto &&
      e.desde >= c - MARGEN_RELLENO - 1e-6 && e.desde < c - 0.15 && (e.hasta == null || e.hasta >= c + 1.5) &&
      !cs.some((x) => x < c && x > e.desde)).map((e) => e.id);
    if (ids.length) grupos.push({corte: c, ids});
    // Y los que entran en su primer medio segundo sin que nada entre con el corte (urss-1991 9:16 t12/17/23/28: Estonia,
    // Ucrania, Bielorrusia y Moldavia a 0,4 s del corte; el plano empezaba sin el país y lo recibía después, otro cambio
    // de un tercio del cuadro que a 1 fps dejaba un plano de 1 s).
    // También con otro relleno ya en el corte (guerra-fria-1991 t17: Polonia en el corte y el resto del Pacto de Varsovia
    // escalonado hasta 17,6 s; el cambio duraba 1,2 s tras el corte y el crítico veía dos cortes seguidos).
    const relleno = (e) => (e.tipo === 'pais' || e.tipo === 'territorio' || e.tipo === 'epoca') && !e.oculto; // la época redibuja las fronteras (ucrania-1945 t6: 1938 a 6,4 s)
    const tras = (p.elementos ?? []).filter((e) => relleno(e) && e.desde - c > 0.15 && e.desde - c <= 0.6 &&
      (e.hasta == null || e.hasta >= c + 1.5)).map((e) => e.id);
    if (tras.length) grupos.push({corte: c, ids: tras});
  }
  return grupos;
};

/** Mueve cada grupo al corte si no trae avisos nuevos. Devuelve {elementos, movidos, quedan}. */
export const rellenosConElCorte = (p, {avisos = () => []} = {}) => {
  let elementos = p.elementos;
  let movidos = 0;
  const quedan = [];
  for (const g of rellenosPegados(p)) {
    const antes = new Set(avisos({...p, elementos}));
    // Todo el grupo con el corte, de golpe (un escalonado tras el corte alarga el cambio más allá de él).
    const nuevos = elementos.map((e) => (g.ids.includes(e.id) ? {...e, desde: g.corte} : e));
    if (avisos({...p, elementos: nuevos}).every((a) => antes.has(a))) {
      elementos = nuevos;
      movidos += g.ids.length;
    } else quedan.push(g);
  }
  return {elementos, movidos, quedan};
};
