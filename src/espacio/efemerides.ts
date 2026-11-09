// Efemérides: dónde están el Sol, la Luna y Marte vistos desde la Tierra en una fecha, y cómo están orientados la
// Tierra, la Luna y Marte (polo y meridiano cero). Con astronomy-engine 2.1.19 (Don Cross, licencia MIT;
// https://github.com/cosinekitty/astronomy), que implementa VSOP87 / NOVAS y los modelos de rotación de la IAU (WGCCRE).
// Comprobado contra JPL Horizons en scripts/prueba-espacio-base.mjs (distancias ±2 %, direcciones < 0,5°).
//
// Marco de todo: ecuatorial J2000 (EQJ), centrado en la Tierra, en km. Eje Z = polo norte celeste J2000.
import {AstroTime, Body, GeoMoon, GeoVector, HelioVector, MakeTime, RotateVector, Rotation_ECL_EQJ, Rotation_EQD_EQJ, RotationAxis, SiderealTime, Vector} from 'astronomy-engine';
import {UA} from './datos';

export type V3 = [number, number, number];

const km = (v: Vector): V3 => [v.x * UA, v.y * UA, v.z * UA];

/** Orientación de un cuerpo: polo norte (Z), meridiano cero en el ecuador (X) y Y = Z × X, en EQJ. */
export type Orientacion = {x: V3; y: V3; z: V3};

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cruz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Orientación IAU (WGCCRE 2015) de la Tierra, la Luna o Marte: el meridiano cero está a `spin` grados del nodo
 * ascendente del ecuador del cuerpo sobre el ecuador J2000 (que está en AR = α₀ + 90°).
 */
export const orientacion = (cuerpo: 'tierra' | 'luna' | 'marte', fecha: Date): Orientacion => {
  if (cuerpo === 'tierra') {
    // Tierra: el modelo IAU (W = 190,147° + 360,9856235°·d) se desvía ~0,6° del meridiano real en 2026 (no lleva la
    // precesión desde J2000). Se usa el ecuador y equinoccio de la fecha (precesión + nutación) girado por el tiempo
    // sidéreo aparente de Greenwich (astronomy-engine): el mismo marco en que SGP4 da los satélites (scripts/prueba-espacio-capas.mjs).
    const t = MakeTime(fecha);
    const rot = Rotation_EQD_EQJ(t);
    const g = (SiderealTime(t) * 15 * Math.PI) / 180;
    const eje = (v: V3): V3 => { const r = RotateVector(rot, new Vector(v[0], v[1], v[2], t)); return norm([r.x, r.y, r.z]); };
    return {x: eje([Math.cos(g), Math.sin(g), 0]), y: eje([-Math.sin(g), Math.cos(g), 0]), z: eje([0, 0, 1])};
  }
  const ax = RotationAxis(cuerpo === 'luna' ? Body.Moon : Body.Mars, fecha);
  const z = norm([ax.north.x, ax.north.y, ax.north.z]);
  const a = (ax.ra * 15 * Math.PI) / 180;
  const q: V3 = norm([-Math.sin(a), Math.cos(a), 0]);
  const zq = cruz(z, q);
  const w = (ax.spin * Math.PI) / 180;
  const x = norm([q[0] * Math.cos(w) + zq[0] * Math.sin(w), q[1] * Math.cos(w) + zq[1] * Math.sin(w), q[2] * Math.cos(w) + zq[2] * Math.sin(w)]);
  return {x, y: cruz(z, x), z};
};

/** Punto de la superficie (lon, lat en grados; altura en km sobre el radio dado) en EQJ, km. */
export const puntoSuperficie = (o: Orientacion, lon: number, lat: number, radio: number): V3 => {
  const L = (lon * Math.PI) / 180, B = (lat * Math.PI) / 180;
  const cx = Math.cos(B) * Math.cos(L), cy = Math.cos(B) * Math.sin(L), cz = Math.sin(B);
  return [0, 1, 2].map((k) => radio * (o.x[k] * cx + o.y[k] * cy + o.z[k] * cz)) as V3;
};

export type Efemerides = {
  fecha: Date;
  /** Posiciones geocéntricas (km, EQJ). */
  sol: V3;
  luna: V3;
  marte: V3;
  tierra: Orientacion;
  orientLuna: Orientacion;
  orientMarte: Orientacion;
  /** Rotación eclíptica J2000 → EQJ (para órbitas alrededor del Sol). */
  eclAEqj: (v: V3) => V3;
};

const cache = new Map<number, Efemerides>();

/** Efemérides en una fecha (memoizadas al segundo). */
export const efemerides = (fecha: Date): Efemerides => {
  const clave = Math.round(fecha.getTime() / 1000);
  const hay = cache.get(clave);
  if (hay) return hay;
  const t = new AstroTime(new Date(clave * 1000));
  const rot = Rotation_ECL_EQJ();
  const e: Efemerides = {
    fecha: t.date,
    // Sin aberración: posición geométrica corregida solo por el tiempo de luz (la que da JPL Horizons sin correcciones).
    sol: km(GeoVector(Body.Sun, t, false)),
    luna: km(GeoMoon(t)),
    marte: km(GeoVector(Body.Mars, t, false)),
    tierra: orientacion('tierra', t.date),
    orientLuna: orientacion('luna', t.date),
    orientMarte: orientacion('marte', t.date),
    eclAEqj: (v) => {
      const r = RotateVector(rot, new Vector(v[0], v[1], v[2], t));
      return [r.x, r.y, r.z];
    },
  };
  if (cache.size > 2000) cache.clear();
  cache.set(clave, e);
  return e;
};

/** Posición heliocéntrica de la Tierra (km, EQJ): para la transferencia a Marte. */
export const tierraHelio = (fecha: Date): V3 => km(HelioVector(Body.Earth, fecha));

/** Distancia (km) entre dos puntos. */
export const distancia = (a: V3, b: V3 = [0, 0, 0]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
