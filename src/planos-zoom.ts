// Planos que abarcan más de 2 niveles de zoom del SUELO y su arreglo automático: un corte donde se acerca.
//
// El relieve nítido se fija por plano con el zoom más abierto del plano (src/exportar.ts, fijarNivelDeDetalle): si dentro
// de un mismo plano la cámara se acerca más de dos niveles, el final sale borroso. Con la cámara de seguimiento cuenta
// el zoom del suelo (zoomSuelo), que cambia solo al subir o bajar el vehículo: el propulsor que vuelve a la torre pasa
// de 7,6 a 10,7 sin que ninguna toma cambie de zoom (Starship desde Necoclí, plano 7, 03-11).
//
// partirPlanosAmplios mete, donde el plano llega a su margen, una toma de cierre (la vista de ese instante) y una toma
// con «Corte» (la misma vista): el movimiento no cambia y el nivel de detalle se renueva en el corte, que lo oculta.
// Se aplica solo a todo proyecto que genera el sistema (chat, MCP, plantillas, galería) y antes de cada render que
// encarga el chat; en un proyecto hecho a mano el editor lo ofrece con un botón (src/main.ts, dialogoPlanosAmplios).
import {planosDe, vistaEn, zoomSuelo} from './camara';
import type {Keyframe, Proyecto} from './proyecto';

/** Niveles de zoom que puede abarcar un plano sin que el final salga borroso. */
export const MAX_NIVELES_PLANO = 2;
/** El corte se pone con este margen antes del límite (el muestreo es cada 0,1 s). */
const MARGEN = 0.15;
/** Plano mínimo tras un corte automático (s): más corto no se lee. */
const PLANO_MINIMO = 0.6;

/** Tramos de tiempo de cada plano: del corte (0 en el primero) hasta justo antes del siguiente corte o el final. */
export const tramosDePlanos = (p: Pick<Proyecto, 'camara' | 'duracion'>): [number, number][] => {
  const planos = planosDe(p.camara);
  const cortes = planos.slice(1).map((pl) => pl[0].t);
  return planos.map((pl, i) => {
    const desde = i === 0 ? Math.min(0, pl[0].t) : pl[0].t;
    return [desde, Math.max(desde, i < cortes.length ? cortes[i] - 1e-3 : p.duracion)];
  });
};

/** Zoom del suelo en el segundo t (el que decide el nivel de las teselas). */
const zoomEn = (p: Proyecto, t: number, anchoCss: number) => {
  const v = vistaEn(p.camara, t, anchoCss, p.elementos);
  return v ? zoomSuelo(v) : null;
};

/** Zoom mínimo y máximo del suelo entre dos segundos, muestreado cada 0,1 s. */
export const rangoZoom = (p: Proyecto, desde: number, hasta: number, anchoCss: number): [number, number] => {
  let zMin = Infinity;
  let zMax = -Infinity;
  const pasos = Math.max(1, Math.ceil((hasta - desde) / 0.1));
  for (let i = 0; i <= pasos; i++) {
    const z = zoomEn(p, desde + (i * (hasta - desde)) / pasos, anchoCss);
    if (z == null) continue;
    zMin = Math.min(zMin, z);
    zMax = Math.max(zMax, z);
  }
  return [zMin, zMax];
};

/** Planos que abarcan más de MAX_NIVELES_PLANO niveles de zoom del suelo. */
export const planosAmplios = (p: Proyecto, anchoCss: number) =>
  tramosDePlanos(p).map(([desde, hasta], i) => {
    const [zMin, zMax] = rangoZoom(p, desde, hasta, anchoCss);
    return {plano: i + 1, desde, hasta, zMin, zMax};
  }).filter((x) => x.zMax - x.zMin > MAX_NIVELES_PLANO);

let n = 0;
const idNuevo = () => `corte-zoom-${Date.now().toString(36)}-${(n++).toString(36)}`;

/** Toma con la vista de la cámara en el segundo t (sin el centro del vehículo: el de las tomas). */
const tomaEn = (p: Proyecto, t: number, anchoCss: number, base: Keyframe): Keyframe => {
  const v = vistaEn(p.camara, t, anchoCss)!;
  return {
    id: idNuevo(), t: +t.toFixed(3), centro: [+v.centro[0].toFixed(5), +v.centro[1].toFixed(5)], zoom: +v.zoom.toFixed(3),
    rumbo: +v.rumbo.toFixed(2), inclinacion: +v.inclinacion.toFixed(2), curva: 'lineal', vuelo: false,
    ...(base.seguir ? {seguir: base.seguir} : {}), ...(base.elemento ? {elemento: base.elemento} : {}),
    ...(v.foco != null ? {foco: v.foco} : {}), ...(v.apertura != null ? {apertura: v.apertura} : {}),
  };
};

/**
 * Parte con cortes los planos que abarcan más de 2 niveles de zoom del suelo. Modifica p.camara y devuelve un aviso por
 * corte añadido ({segundo, de, a}). Sin planos amplios, no toca nada.
 */
export const partirPlanosAmplios = (p: Proyecto, anchoCss: number) => {
  const hechos: {segundo: number; de: number; a: number}[] = [];
  const fps = p.fps || 30;
  for (let vuelta = 0; vuelta < 60; vuelta++) {
    const amplio = planosAmplios(p, anchoCss)[0];
    if (!amplio) break;
    // Primer segundo en que el plano se sale de la ventana de 2 niveles (con margen) desde su inicio.
    let lo = Infinity;
    let hi = -Infinity;
    let tc: number | null = null;
    let zc = 0;
    const pasos = Math.max(1, Math.ceil((amplio.hasta - amplio.desde) / 0.1));
    for (let i = 0; i <= pasos; i++) {
      const t = amplio.desde + (i * (amplio.hasta - amplio.desde)) / pasos;
      const z = zoomEn(p, t, anchoCss);
      if (z == null) continue;
      lo = Math.min(lo, z);
      hi = Math.max(hi, z);
      if (hi - lo > MAX_NIVELES_PLANO - MARGEN) {
        tc = Math.max(amplio.desde + PLANO_MINIMO, t - (amplio.hasta - amplio.desde) / pasos);
        zc = z;
        break;
      }
    }
    if (tc == null || tc >= amplio.hasta - 1 / fps) break;
    tc = Math.round(tc * fps) / fps;
    const planos = planosDe(p.camara);
    const plano = planos.find((pl) => pl[0].t <= tc! + 1e-6 && (planos[planos.indexOf(pl) + 1]?.[0].t ?? Infinity) > tc!) ?? planos[0];
    const base = plano[0];
    // Cierre del plano (la vista de un fotograma antes) y la misma vista con «Corte»; las tomas ya puestas en esos
    // segundos se reaprovechan.
    const cierre = tomaEn(p, tc - 1 / fps, anchoCss, base);
    const corte = {...tomaEn(p, tc, anchoCss, base), corte: true};
    const enCorte = p.camara.find((k) => Math.abs(k.t - tc!) < 0.5 / fps);
    const nuevas = [...(p.camara.some((k) => Math.abs(k.t - cierre.t) < 0.5 / fps) || cierre.t <= base.t ? [] : [cierre])];
    if (enCorte) enCorte.corte = true;
    else nuevas.push(corte);
    if (!nuevas.length && !enCorte) break;
    p.camara = [...p.camara, ...nuevas].sort((a, b) => a.t - b.t);
    hechos.push({segundo: tc, de: +lo.toFixed(1), a: +zc.toFixed(1)});
  }
  return hechos;
};
