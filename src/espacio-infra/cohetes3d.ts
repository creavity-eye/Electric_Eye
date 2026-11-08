// Piezas 3D de la infraestructura espacial (docs/INFRAESTRUCTURA-ESPACIAL.md): cohetes a escala real, plataforma de
// lanzamiento y torre de servicio, separables en el catálogo (src/catalogo3d.ts, grupo «Espacio: cohetes y plataformas»).
//
// Los cohetes salen de la misma tabla que el panel y el MCP (servidor/espacio-infra-datos.mjs, `forma`): tramos del
// cuerpo central de abajo arriba, ojiva y aceleradores laterales. Construidos en metros, eje z hacia arriba, base en z = 0.
// Los largos de los tramos se escalan para que la suma sea exactamente el alto de la fuente; el diámetro del cuerpo es el
// de la fuente. Así el alto y el diámetro son exactos por construcción (scripts/prueba-espacio-infra.mjs lo mide, ±2 %).
// Para el lanzamiento (src/mision-starship.ts, `vehiculo`), cada cohete se parte en etapa inferior y superior.
import * as THREE from 'three';
import * as K from '../kit-vehiculos';
import {COHETES} from '../../servidor/espacio-infra-datos.mjs';

type Tramo = [number, number, string, number?];
type Forma = {tramos: Tramo[]; ojiva: [number, number, string, number?]; patas?: boolean; rejillas?: boolean; escape?: boolean;
  acel?: {n: number; largo: number; diam: number; color: string; ojiva: number; dist: number; conico?: boolean; cuerpo?: boolean}};
export type CoheteDatos = {clave: string; es: string; en: string; pais: string; estado: string; alto: number | null; diametro: number | null;
  modelo: boolean; pieza?: string; forma?: Forma; fuentes: {es: string; en: string}[]; fabricante?: string; primerVuelo?: number | null; epocas: string[]};

export const COHETES_DATOS = COHETES as unknown as CoheteDatos[];
/** Cohetes con modelo propio (los que reutilizan una pieza, como Starship o Minuteman III, no se construyen aquí). */
export const COHETES_CON_FORMA = COHETES_DATOS.filter((c) => c.modelo && c.forma && c.alto && c.diametro);

const LADOS = 40;
/** Factor que lleva la suma de largos de la tabla al alto de la fuente (la prueba exige que esté entre 0,9 y 1,1). */
export const factorTramos = (c: CoheteDatos) => {
  const f = c.forma!;
  const suma = f.tramos.reduce((s, t) => s + t[0], 0) + f.ojiva[0];
  return c.alto! / suma;
};

/** Ojiva (perfil ojival de revolución) de radio r0 en la base y alto h, z-up con base en z0. */
const ojiva = (g: THREE.Object3D, m: THREE.Material, r0: number, h: number, z0: number, rTope = 0) => {
  const pts: THREE.Vector2[] = [];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Ojiva tangente: radio = r0·√(1 − t²) en su parte alta, con el último tramo hasta el tope.
    const r = rTope + (r0 - rTope) * Math.sqrt(Math.max(0, 1 - t * t));
    pts.push(new THREE.Vector2(Math.max(r, 0.001), t * h));
  }
  return K.poner(g, new THREE.LatheGeometry(pts, LADOS).rotateX(Math.PI / 2), m, 0, 0, z0);
};

/** Campana de tobera bajo un cuerpo de radio r. */
/** Alto de las toberas bajo un cuerpo de radio r (el alto publicado las incluye: el cuerpo empieza encima). */
const altoToberas = (r: number) => Math.min(r * 0.45, 2.2);
const toberas = (g: THREE.Object3D, r: number, n: number) => {
  const metal = K.std('#3A3734', 0.45, 0.8);
  const rt = n === 1 ? r * 0.55 : Math.min(r * 0.32, (r * 0.9) / Math.max(1.5, n / 2.2));
  const h = altoToberas(r);
  const pos: [number, number][] = n === 1 ? [[0, 0]] : n <= 4 ? Array.from({length: n}, (_, i) => [Math.cos((i / n) * Math.PI * 2 + Math.PI / 4) * r * 0.5, Math.sin((i / n) * Math.PI * 2 + Math.PI / 4) * r * 0.5])
    : [[0, 0], ...Array.from({length: n - 1}, (_, i): [number, number] => [Math.cos((i / (n - 1)) * Math.PI * 2) * r * 0.62, Math.sin((i / (n - 1)) * Math.PI * 2) * r * 0.62])];
  for (const [x, y] of pos) K.cilindro(g, metal, rt, rt * 0.45, h, x, y, 0, 18);
};

/** Cohete construido, con sus partes: inferior (primera etapa y aceleradores) y superior (resto, para la separación). */
export const construirCohete = (c: CoheteDatos) => {
  const f = c.forma!;
  const k = factorTramos(c);
  const total = new THREE.Group();
  const inferior = new THREE.Group();
  const superior = new THREE.Group();
  inferior.name = 'etapa-inferior';
  superior.name = 'etapa-superior';
  total.add(inferior, superior);
  let z = 0;
  const negro = K.std('#1D1F22', 0.6, 0.2);
  f.tramos.forEach(([largo, diam, color, diamArriba], i) => {
    const h = largo * k;
    const g = i === 0 ? inferior : superior;
    const m = K.std(color, 0.55, 0.15);
    const hb = i === 0 ? altoToberas(diam / 2) : 0;
    // Cuerpo de la etapa (la prueba mide aquí el diámetro de la fuente).
    K.cilindro(g, m, diam / 2, (diamArriba ?? diam) / 2, h - hb, 0, 0, z + hb, LADOS).userData.cuerpo = true;
    // Junta entre tramos (anillo oscuro fino): da lectura de las etapas aun a pocos píxeles.
    if (i > 0) K.cilindro(g, negro, diam / 2 * 1.004, diam / 2 * 1.004, Math.min(0.35, h * 0.02), 0, 0, z, LADOS);
    if (i === 0) {
      toberas(g, diam / 2, c.clave === 'falcon-9' || c.clave === 'falcon-heavy' ? 9 : c.clave === 'saturn-v' ? 5 : 4);
      // Rotulación: franja oscura a media altura de la primera etapa (bandera y logotipos sin texto).
      K.cilindro(g, K.std('#2E3A4F', 0.6, 0.1), diam / 2 * 1.003, diam / 2 * 1.003, h * 0.04, 0, 0, h * 0.62, LADOS);
      if (f.rejillas) for (let a = 0; a < 4; a++) {
        const ang = (a / 4) * Math.PI * 2;
        const o = K.caja(g, K.std('#5B5F63', 0.5, 0.7), diam * 0.32, 0.12, diam * 0.36, Math.cos(ang) * (diam / 2 + 0.05), Math.sin(ang) * (diam / 2 + 0.05), h - diam * 0.55);
        o.rotation.z = ang + Math.PI / 2;
      }
      if (f.patas) for (let a = 0; a < 4; a++) {
        const ang = (a / 4) * Math.PI * 2 + Math.PI / 4;
        const o = K.caja(g, negro, 0.5, 0.3, Math.min(h * 0.22, diam * 3), Math.cos(ang) * (diam / 2 + 0.12), Math.sin(ang) * (diam / 2 + 0.12), 0.4);
        o.rotation.z = ang;
      }
    }
    z += h;
  });
  const [ol, od, oc, odBase] = f.ojiva;
  const hOj = ol * k;
  const mOj = K.std(oc, 0.5, 0.1);
  if (f.escape) {
    // Cápsula cónica + torre de escape: cono hasta el 45 % y torre de celosía fina hasta el tope.
    const hc = hOj * 0.45;
    K.cilindro(superior, mOj, (odBase ?? od) / 2, od * 0.18, hc, 0, 0, z, LADOS);
    K.cilindro(superior, K.std('#B53A2C', 0.6, 0.2), od * 0.06, od * 0.06, hOj - hc - 0.5, 0, 0, z + hc, 8);
    K.cilindro(superior, K.std('#B53A2C', 0.6, 0.2), od * 0.1, 0.02, 0.5, 0, 0, z + hOj - 0.5, 8);
  } else {
    // Carenado: cilindro hasta su hombro y ojiva encima (del diámetro de la carenadura).
    const hCil = hOj * 0.42;
    if (od > (f.tramos.at(-1)![3] ?? f.tramos.at(-1)![1]) * 1.02) {
      K.cilindro(superior, mOj, (f.tramos.at(-1)![3] ?? f.tramos.at(-1)![1]) / 2, od / 2, od * 0.18, 0, 0, z, LADOS);
      K.cilindro(superior, mOj, od / 2, od / 2, hCil - od * 0.18, 0, 0, z + od * 0.18, LADOS);
    } else K.cilindro(superior, mOj, (odBase ?? od) / 2, od / 2, hCil, 0, 0, z, LADOS);
    ojiva(superior, mOj, od / 2, hOj - hCil, z + hCil, 0.05);
  }
  if (f.acel) {
    const a = f.acel;
    const ma = K.std(a.color, 0.55, 0.15);
    for (let i = 0; i < a.n; i++) {
      const ang = (i / a.n) * Math.PI * 2 + (a.n === 2 ? 0 : Math.PI / a.n);
      const x = Math.cos(ang) * a.dist;
      const y = Math.sin(ang) * a.dist;
      const cuerpo = a.largo - a.ojiva;
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      if (a.conico) {
        // Lateral cónico de la familia R-7: ancho abajo, en punta arriba, pegado al cuerpo.
        const hb = altoToberas(a.diam / 2);
        K.cilindro(g, ma, a.diam / 2, a.diam * 0.14, a.largo - hb, 0, 0, hb, 24);
        K.caja(g, K.std('#3F4A35', 0.6), 0.08, a.diam * 0.55, a.diam * 0.45, Math.cos(ang) * a.diam * 0.5, Math.sin(ang) * a.diam * 0.5, 0.2).rotation.z = ang + Math.PI / 2;
      } else {
        const hb = altoToberas(a.diam / 2);
        // Depósitos laterales que forman parte de la primera etapa (Protón): el diámetro de la fuente los incluye.
        K.cilindro(g, ma, a.diam / 2, a.diam / 2, cuerpo - hb, 0, 0, hb, 24).userData.cuerpo = Boolean(a.cuerpo);
        if (a.ojiva > 0) ojiva(g, ma, a.diam / 2, a.ojiva, cuerpo, 0.02);
        else K.cilindro(g, ma, a.diam / 2, a.diam / 2 * 0.6, 0.6, 0, 0, cuerpo, 24);
      }
      toberas(g, a.diam / 2, 1);
      inferior.add(g);
    }
  }
  total.userData = {alto: c.alto, diametro: c.diametro, corte: f.tramos[0][0] * k, radio: c.diametro! / 2, clave: c.clave};
  return total;
};

/** Medidas de la ficha [largo, ancho, alto] (m): ancho = el de la caja del modelo (con aceleradores), alto = la fuente. */
export const metrosCohete = (c: CoheteDatos): [number, number, number] => {
  const caja = new THREE.Box3().setFromObject(construirCohete(c));
  const w = Math.round(Math.max(caja.max.x - caja.min.x, c.diametro!) * 100) / 100;
  const l = Math.round(Math.max(caja.max.y - caja.min.y, c.diametro!) * 100) / 100;
  return [Math.max(w, l), Math.min(w, l), c.alto!];
};

// ── Plataforma de lanzamiento y torre de servicio (genéricas, ilustrativas) ───────────────────────────────────────────
// Medidas plausibles de una plataforma de cohete medio (mesa de 30 × 30 m sobre un terraplén de 120 × 90 m, foso de
// llamas, depósito de agua y pararrayos): **estimadas ±25 %**, no de una plataforma concreta. La torre (umbilical, 80 m)
// igual. Sirven para montar cualquier puerto; las reales tienen su propia planta.

/** Plataforma de lanzamiento: terraplén, mesa con hueco, foso de llamas, depósito de agua y cuatro pararrayos. */
export const plataformaLanzamiento = () => {
  const g = new THREE.Group();
  const hormigon = K.std('#B8B2A5', 0.95);
  const oscuro = K.std('#5E5A54', 0.9);
  const acero = K.std('#7D8389', 0.5, 0.6);
  K.caja(g, K.std('#A9A28F', 1), 120, 90, 1.2, 0, 0, 0);
  K.caja(g, hormigon, 46, 40, 8, 0, 0, 1.2);
  // Foso de llamas (zanja oscura que sale hacia +x) y deflector.
  K.caja(g, oscuro, 50, 10, 0.3, 37, 0, 1.2);
  K.caja(g, K.std('#3D3A36', 0.9), 10, 10, 0.4, 0, 0, 9.1);
  // Mesa de lanzamiento (cajón de acero con cuatro patas).
  K.caja(g, acero, 14, 14, 2.2, 0, 0, 9.2);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.caja(g, acero, 1.4, 1.4, 4, sx * 6, sy * 6, 11.4);
  // Rampa de acceso.
  const rampa = K.caja(g, hormigon, 30, 10, 0.8, -36, 0, 1.2);
  rampa.rotation.y = 0.12;
  // Depósito de agua (supresión acústica) y cuatro pararrayos de 60 m (la cota más alta, de ahí el alto de la ficha).
  K.cilindro(g, K.std('#D9DCDF', 0.6, 0.3), 6, 6, 32, -40, 32, 1.2, 28);
  K.cilindro(g, K.std('#D9DCDF', 0.6, 0.3), 6.2, 1, 3, -40, 32, 33.2, 28);
  for (const [x, y] of [[-55, -40], [55, -40], [55, 40], [-55, 40]]) {
    K.cilindro(g, acero, 0.5, 0.25, 58, x, y, 1.2, 8);
    K.caja(g, K.luz('#FF3B2E', 2), 0.6, 0.6, 0.6, x, y, 59.2);
  }
  return g;
};

/** Torre de servicio umbilical: celosía de 12 × 12 m, 80 m, brazos de acceso a 3 alturas, grúa en la corona. */
export const torreServicio = () => {
  const g = new THREE.Group();
  const m = K.std('#C4472F', 0.65, 0.3);
  const gris = K.std('#80868C', 0.5, 0.6);
  const L = 12;
  const alto = 74;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const esq: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sy] of esq) K.caja(g, m, 0.9, 0.9, alto, (sx * L) / 2, (sy * L) / 2, 0);
  for (let z = 0; z < alto - 1; z += 8) {
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = esq[k];
      const [bx, by] = esq[(k + 1) % 4];
      K.barra(g, m, V((ax * L) / 2, (ay * L) / 2, z + 0.5), V((bx * L) / 2, (by * L) / 2, z + 8), 0.16, 6);
      K.barra(g, m, V((bx * L) / 2, (by * L) / 2, z + 0.5), V((ax * L) / 2, (ay * L) / 2, z + 8), 0.16, 6);
      K.caja(g, m, Math.abs(bx - ax) * L / 2 + 0.6, Math.abs(by - ay) * L / 2 + 0.6, 0.5, ((ax + bx) * L) / 4, ((ay + by) * L) / 4, z);
    }
    K.caja(g, K.rejilla(), L - 0.8, L - 0.8, 0.12, 0, 0, z + 0.2);
  }
  // Brazos de acceso hacia −x (donde va el cohete) a 3 alturas.
  for (const z of [24, 46, 64]) K.caja(g, gris, 9, 2.2, 2.4, -L / 2 - 4.5, 0, z);
  // Corona con grúa y pararrayos (80 m en total).
  K.caja(g, m, L + 1, L + 1, 1.2, 0, 0, alto);
  K.caja(g, gris, 16, 1.2, 1.4, -4, 0, alto + 1.2);
  K.cilindro(g, gris, 0.3, 0.1, 3.4, 0, 0, alto + 2.6, 8);
  K.caja(g, K.luz('#FF3B2E', 2), 0.4, 0.4, 0.4, 0, 0, alto + 5.6);
  return g;
};
/** Cota (m) de la mesa de la plataforma genérica: el cohete despega desde aquí (src/mision-starship.ts, altoMesa). */
export const ALTO_MESA_PLATAFORMA = 11.4;
export const METROS_PLATAFORMA: [number, number, number] = [120, 90, 60.4];
export const METROS_TORRE: [number, number, number] = [23.5, 13, 80];

/** Normaliza a dimensión mayor 1 (formato de las piezas civiles del catálogo). */
const normalizar = (g: THREE.Group, tam: number) => {
  const n = new THREE.Group();
  g.scale.setScalar(1 / tam);
  n.add(g);
  Object.assign(n.userData, g.userData);
  return n;
};

/** Grupo del catálogo («Espacio: cohetes y plataformas»): piezas separables con su ficha y su fuente. */
export const PIEZAS_INFRA = (): Record<string, {nombre: string; nombre_en: string; crear: () => THREE.Group; metros: [number, number, number];
  origen?: string; diametro?: number; fuente: string; fuente_en: string; sinonimos: string[]; periodo?: [number, number]}> => {
  const out: ReturnType<typeof PIEZAS_INFRA> = {};
  for (const c of COHETES_CON_FORMA) {
    const metros = metrosCohete(c);
    out[`cohete-${c.clave}`] = {
      nombre: c.es.includes('(') ? c.es : `${c.es} (cohete)`, nombre_en: c.en.includes('(') ? c.en : `${c.en} (rocket)`, metros, diametro: c.diametro!, origen: c.pais === 'SUN' ? 'RUS' : c.pais === 'EUR' ? 'FRA' : c.pais,
      crear: () => normalizar(construirCohete(c), Math.max(...metros)),
      fuente: c.fuentes.map((f) => f.es).join('; '), fuente_en: c.fuentes.map((f) => f.en).join('; '),
      sinonimos: [c.es, c.en, c.clave, c.clave.replace(/-/g, ' ')],
    };
  }
  out['plataforma-lanzamiento'] = {nombre: 'Plataforma de lanzamiento (genérica)', nombre_en: 'Launch pad (generic)', metros: METROS_PLATAFORMA,
    crear: () => normalizar(plataformaLanzamiento(), 120), fuente: 'Ilustrativa: medidas de una plataforma de cohete medio, estimadas ±25 %',
    fuente_en: 'Illustrative: dimensions of a medium-lift rocket pad, estimated ±25 %', sinonimos: ['plataforma de lanzamiento', 'launch pad', 'rampa de lanzamiento', 'pad']};
  out['torre-servicio'] = {nombre: 'Torre de servicio umbilical (genérica)', nombre_en: 'Umbilical service tower (generic)', metros: METROS_TORRE,
    crear: () => normalizar(torreServicio(), 80), fuente: 'Ilustrativa: torre de 80 m, estimada ±25 %', fuente_en: 'Illustrative: 80 m tower, estimated ±25 %',
    sinonimos: ['torre de servicio', 'torre umbilical', 'service tower', 'umbilical tower']};
  return out;
};
