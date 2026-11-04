// Reglas del director de Electric Eye que no dependen del editor: colores de bando, planos de cámara con el ritmo de
// CaspianReport, avisos de cámara y colocación de fichas (líderes, hileras). Sin efectos secundarios: lo usa mcp.mjs y
// lo prueba scripts/prueba-director.mjs sin abrir el puente ni el editor.
//
// Cámara medida en 21 planos de la referencia (cadencia de ~3,5 s entre fotogramas, ±15 %):
//  · nunca está quieta y va a velocidad constante dentro del plano (7 de 7 tripletas con pasos iguales ±2 %);
//  · giro ~0,75°/s, deriva 0,034–0,044 anchos de pantalla/s, zoom 0,03–0,06 niveles/s;
//  · inclinación fija dentro del plano (55° o 60°; aquí 58° por defecto) y ningún movimiento de grúa;
//  · el ritmo lo da el montaje: un corte cada ~5 s con 15–45° de cambio de rumbo y ±0,5–1,5 de zoom.

import {generarPlanoCine, REEL, TIPOS_CINE} from './planos-cine.mjs';
import {encuadreChoque, orbitaChoque} from './videojuego.mjs';

// ── Bandos (colores medidos en f_0077, f_0087, f_0156, f_0158) ───────────────────────────────────────────────

export const BANDOS = {
  adversario: '#E29D64', // naranja: el país o bando foco del conflicto (Irak en la guerra del Golfo)
  aliado: '#679759', // verde: EE. UU. y aliados, el que avanza
  bloque: '#DD2736', // rojo: objetivos, amenaza, bloque ideológico
  neutro: '#9A9084', // gris pardo: tercero que pinta algo (Laos en f_0087)
  neutral: '#D2C3B4', // gris claro: neutral sin papel (Camboya en f_0087)
  // Guerra Fría y países comunistas frente a Occidente: rojo intenso y azul, con variaciones para distinguir dentro de
  // cada bloque (la potencia, sus aliados y su esfera o los que se van).
  comunista: '#9E1B32', // carmesí profundo: la URSS, la China de Mao, la potencia comunista
  comunista_aliado: '#C8424F', // carmesí medio: Pacto de Varsovia, Vietnam del Norte, Cuba
  comunista_esfera: '#E3A1A3', // rosa empolvado: esfera de influencia, antiguos miembros
  occidente: '#1F4B8E', // azul marino: EE. UU.
  occidente_aliado: '#4F7DBA', // azul medio: OTAN, aliados
  occidente_esfera: '#A9C2E3', // azul claro: esfera occidental, socios
};
// Nombres que usan el editor y versiones anteriores del conector: se aceptan los dos.
const ALIAS_BANDO = {tercero: 'neutro', neutral_claro: 'neutral', 'neutral-claro': 'neutral'};

/** Color de un bando por su nombre (sin distinguir mayúsculas), o el color tal cual, o el de por defecto. */
export const colorDe = (c, porDefecto) => {
  if (c == null || c === '') return porDefecto;
  const k = String(c).trim().toLowerCase();
  return BANDOS[ALIAS_BANDO[k] ?? k] ?? c;
};

// ── Cámara ────────────────────────────────────────────────────────────────────────────────────────────────────

export const CAMARA = {
  inclinacion: 58,
  // En 9:16 (reel), 55°: la especificación (docs/REELS-ESPECIFICACION.md §7.9) limita la inclinación a 55° para que los
  // rótulos de la franja B no se deformen. Antes 62° (60–65°).
  inclinacionVertical: REEL.inclinacionMax,
  zoomLocal: 10, // desde aquí la vista es local (campo de batalla): no se exige la inclinación mínima del atlas
  inclinacionMinAtlas: 50, // por debajo el atlas se ve como un mapa plano: CaspianReport nunca baja de 52°
  // Con el campo vertical de 32,4° el horizonte asoma a partir de 85 − 16,2 = 68,8°.
  inclinacionMax: 68,
  // Con la luz del relieve fija al mapa (illumination-anchor 'map', luz del noroeste), con más de ±90° de rumbo el
  // relieve se lee invertido; ±60° deja margen.
  rumboMax: 60,
  // Velocidades de crucero dentro del plano.
  zoom: 0.045, // niveles/s del plano general que respira
  zoomAcercar: 0.06, // acercar/alejar en espiral (Kuwait f_0155–157: +0,21 por intervalo)
  zoomOrbita: 0.03,
  zoomDeriva: 0.012,
  giro: 0.75, // °/s
  giroDeriva: 0.3,
  deriva: 0.038, // anchos de pantalla/s
  derivaMax: 0.044,
  // Avisos (velocidad de pico: la media de un tramo por el pico de su curva).
  limiteZoom: 0.12,
  limiteGiro: 1.5,
  limiteDesplazamiento: 0.07,
  limiteInclinacion: 1,
  // Montaje.
  duracionPlano: 5,
  planoLargo: 8,
  corteRumbo: 25,
  corteRumboMin: 15,
  corteZoom: 0.8,
  corteZoomMin: 0.5,
  corteCentro: 0.5, // anchos de pantalla: más que esto ya es otro encuadre
};

/** Pico de velocidad de cada curva respecto a su media (lineal: constante; suave: cúbica de entrada y salida). */
export const PICO = {lineal: 1, crucero: 1.25, suave: 1.5, entrada: 3, salida: 3};

const rad = (g) => (g * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r5 = (v) => Math.round(v * 1e5) / 1e5;

/** Ángulo en (−180, 180]. */
export const normAng = (a) => {
  const r = ((((a + 180) % 360) + 360) % 360) - 180;
  return r === -180 ? 180 : r;
};
/** Diferencia absoluta entre dos rumbos por el camino corto (0–180). */
export const difAng = (a, b) => Math.abs(normAng(b - a));

// Mercator normalizado (mundo de 0 a 1, y hacia abajo), el de MapLibre: 512·2^z px por mundo.
export const aMerc = ([lon, lat]) => {
  const f = rad(limitar(lat, -85.05, 85.05));
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + f / 2)) / Math.PI) / 2];
};
export const deMerc = ([x, y]) => [x * 360 - 180, deg(2 * Math.atan(Math.exp((1 - 2 * y) * Math.PI)) - Math.PI / 2)];
const pxMundo = (z) => 512 * Math.pow(2, z);

/** Distancia entre dos puntos en anchos de pantalla al zoom z (anchoRef = ancho CSS del encuadre de 540 de alto). */
export const anchosEntre = (a, b, z, anchoRef = 960) => {
  const [ax, ay] = aMerc(a);
  const [bx, by] = aMerc(b);
  let dx = bx - ax;
  if (Math.abs(dx) > 0.5) dx -= Math.sign(dx);
  return (Math.hypot(dx, by - ay) * pxMundo(z)) / anchoRef;
};

/** Mueve un punto `este` y `norte` px de suelo a zoom z (px de un mundo de 512·2^z). */
export const moverPx = (lonlat, este, norte, z) => {
  const [x, y] = aMerc(lonlat);
  const k = pxMundo(z);
  return deMerc([x + este / k, y - norte / k]).map(r5);
};

/** Punto a la fracción f (0–1) de una polilínea, recorrida en Mercator, y su rumbo en ese tramo. */
export const enLinea = (pts, f) => {
  const m = pts.map(aMerc);
  const d = m.slice(1).map((q, i) => Math.hypot(q[0] - m[i][0], q[1] - m[i][1]));
  const total = d.reduce((a, b) => a + b, 0);
  let r = limitar(f, 0, 1) * total;
  let i = 0;
  while (i < d.length - 1 && r > d[i]) r -= d[i++];
  const k = d[i] ? r / d[i] : 0;
  const [a, b] = [m[i], m[i + 1]];
  return {en: deMerc([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]).map(r5),
    rumbo: (deg(Math.atan2(b[0] - a[0], -(b[1] - a[1]))) + 360) % 360, largo: total};
};

/** Toma de cámara. Dentro de un plano, curva 'lineal': velocidad constante, como la referencia. */
const toma = (t, centro, zoom, rumbo, inclinacion, curva = 'lineal') => ({t: r2(t), centro: centro.map(r5), zoom: r3(zoom),
  rumbo: r2(rumbo), inclinacion: Math.round(inclinacion * 10) / 10, curva, vuelo: false});

/**
 * Mantiene el rumbo de un plano dentro de ±rumboMax: primero invierte el sentido del giro (la órbita va al otro
 * lado) y, si no basta, desplaza el plano entero. Devuelve una nota si tuvo que tocar algo.
 */
const encajarRumbo = (kfs, max) => {
  const r0 = normAng(kfs[0].rumbo);
  // Desenrollado respecto a la primera toma: un giro de 170° a −170° son 20°, no 340°.
  const rel = kfs.map((k) => normAng(k.rumbo - kfs[0].rumbo));
  const cabe = (s, desfase = 0) => rel.every((d) => Math.abs(r0 + desfase + s * d) <= max + 1e-6);
  const aplicar = (s, desfase = 0) => kfs.forEach((k, i) => (k.rumbo = r2(r0 + desfase + s * rel[i])));
  if (cabe(1)) {
    aplicar(1);
    return null;
  }
  if (cabe(-1)) {
    aplicar(-1);
    return `giro invertido para no pasar de ±${max}° de rumbo`;
  }
  const lo = Math.min(...rel);
  const hi = Math.max(...rel);
  if (hi - lo <= 2 * max) {
    const desfase = limitar(r0, -max - lo, max - hi) - r0;
    aplicar(1, desfase);
    return `rumbo desplazado ${desfase.toFixed(0)}° para no pasar de ±${max}°`;
  }
  kfs.forEach((k, i) => (k.rumbo = r2(limitar(r0 + rel[i], -max, max))));
  return `rumbo recortado a ±${max}°`;
};

/**
 * Convierte un plano (tipo de toma) en tomas de cámara. Devuelve {d, kfs, notas}.
 * ctx: {resolverLugar(nombre) → {centro, zoom}, atlas, vertical, anchoRef}.
 */
export const generarPlano = (pl, ctx) => {
  const C = CAMARA;
  // Planos con nombre (servidor/planos-cine.mjs): plano_general, plano_medio, detalle, cenital, zoom_in, zoom_out,
  // rack_focus y, en el reel, orbita (un solo movimiento: el giro). En 16:9 la órbita sigue siendo la de CaspianReport.
  if (TIPOS_CINE.includes(pl.tipo) && (pl.tipo !== 'orbita' || ctx.vertical)) return generarPlanoCine(pl, ctx);
  const notas = [];
  const t0 = pl.desde ?? 0;
  let d = Math.max(0.5, pl.duracion ?? C.duracionPlano);
  const lugar = (q) => ctx.resolverLugar(q);
  if (pl.tipo === 'orbita_choque') {
    // Cámara de juego del choque (estilo videojuego): órbita baja a 68° alrededor de las formaciones que chocan. Con
    // sujeto/puntos/lugares, centro y zoom salen de su extensión y del aspecto (en 9:16 caben los dos bandos en
    // cualquier rumbo de la órbita); si no, lugar o centro y zoom (12 por defecto).
    const pts = (pl.sujeto ?? pl.puntos ?? pl.lugares ?? []).map((q) => (Array.isArray(q) ? q : lugar(q).centro));
    const e = pts.length ? encuadreChoque(pts, ctx.anchoRef ?? 960, 540) : null;
    const cc = pl.centro ?? e?.centro ?? (pl.lugar ? lugar(pl.lugar).centro : null);
    if (!cc) throw new Error('orbita_choque necesita sujeto (las formaciones que chocan), lugar o centro.');
    const zc = pl.zoom ?? e?.zoom ?? 12;
    const grados = limitar(pl.grados ?? 60, -120, 120);
    const kfs = orbitaChoque(cc, zc, t0, t0 + d, normAng(pl.rumbo ?? -30), grados, Math.max(2, Math.ceil(Math.abs(grados) / 15)), pl.centro || pl.zoom != null ? 0 : e?.bajar ?? 0)
      .map((k, i) => ({...k, t: r2(k.t), zoom: r3(k.zoom), rumbo: r2(k.rumbo), plano: 'orbita_choque'}));
    if (e && pl.zoom == null) notas.push(`orbita_choque en ${t0} s: zoom ${e.zoom} para que quepan las ${pts.length} posiciones en ${ctx.vertical ? '9:16' : 'el encuadre'}.`);
    return {d, kfs, notas};
  }
  const c = pl.centro ?? (pl.lugar ? lugar(pl.lugar).centro : null);
  if (!c && pl.tipo !== 'seguir_ruta' && pl.tipo !== 'seguir_vehiculo') throw new Error(`El plano "${pl.tipo}" necesita lugar o centro.`);
  const z = pl.zoom ?? (pl.lugar ? lugar(pl.lugar).zoom : 5);
  const r = normAng(pl.rumbo ?? 0);
  const incMin = ctx.atlas ? C.inclinacionMinAtlas : 0;
  const encajarInc = (v, campo) => {
    const w = limitar(v, incMin, C.inclinacionMax);
    if (w !== v) notas.push(`${pl.tipo} en ${t0} s: ${campo} ${v}° → ${w}° (${ctx.atlas ? 'el atlas va entre 50° y 68°' : 'a más de 68° asoma el horizonte'}).`);
    return w;
  };
  const inc = encajarInc(pl.inclinacion ?? (ctx.vertical ? C.inclinacionVertical : C.inclinacion), 'inclinación');
  let kfs;
  switch (pl.tipo) {
    case 'seguir_vehiculo': {
      // Cámara de seguimiento («chase cam», src/camara.ts): todo el plano mira al vehículo a su altitud. El zoom es
      // cuánto ocupa (11,5–12,5: la nave llena un tercio o la mitad del cuadro con el ×35 del mapa); rumbo e
      // inclinación, el ángulo; giro (°/s) lo rodea despacio. El centro de la toma no cuenta (se guarda uno de relleno).
      const objetivo = /propulsor|super|booster/i.test(String(pl.objetivo ?? pl.seguir ?? '')) ? 'propulsor' : 'starship';
      const zs = pl.zoom ?? 11.8;
      const giro = pl.giro ?? C.giro;
      const extra = {seguir: objetivo, ...(pl.elemento ? {elemento: pl.elemento} : {})};
      const cc = c ?? [0, 0];
      kfs = [{...toma(t0, cc, zs, r, inc), ...extra, curva: 'lineal'},
        {...toma(t0 + d, cc, zs + (pl.zoom_final != null ? pl.zoom_final - zs : 0.02 * d), r + giro * d, inc), ...extra, curva: 'lineal'}];
      break;
    }
    case 'establecer': {
      // Plano general que respira: acercamiento de 0,045 niveles/s y giro de 0,75°/s, a ritmo constante.
      const giro = pl.giro ?? -C.giro;
      kfs = [toma(t0, c, z, r, inc), toma(t0 + d, c, z + C.zoom * d, r + giro * d, inc)];
      break;
    }
    case 'acercar': case 'alejar': {
      // Espiral lenta hacia el destino, como Kuwait en f_0155–157 (+0,06 niveles/s, 0,75°/s, apenas desplazamiento).
      const signo = pl.tipo === 'acercar' ? 1 : -1;
      const c2 = pl.hasta_centro ?? (pl.hasta_lugar ? lugar(pl.hasta_lugar).centro : c);
      // Sin zoom_final, el del destino; pero un "acercar" nunca aleja (ni al revés): si el zoom propio del destino
      // (un país, 5,6) queda del otro lado, se sigue acercando a ritmo de crucero.
      const zCrucero = z + signo * C.zoomAcercar * d;
      const zLugar = pl.hasta_lugar ? lugar(pl.hasta_lugar).zoom : zCrucero;
      const z2 = pl.zoom_final ?? (signo > 0 ? Math.max(zLugar, zCrucero) : Math.min(zLugar, zCrucero));
      let c1 = c;
      let z1 = z;
      const zf = Math.max(z, z2);
      const vel = Math.abs(z2 - z) / d;
      const desp = anchosEntre(c, c2, zf, ctx.anchoRef) / d;
      if (!pl.vuelo && pl.encadenar && (vel > C.limiteZoom || desp > C.limiteDesplazamiento)) {
        // Encadenado (sin corte) no puede saltar: el plano se alarga hasta una velocidad que no se vea como salto.
        const nuevo = +Math.max(Math.abs(z2 - z) / C.limiteZoom, (desp * d) / C.limiteDesplazamiento).toFixed(1);
        notas.push(`${pl.tipo} en ${t0} s: encadenado, iba a ${vel.toFixed(2)} niveles/s y ${desp.toFixed(2)} anchos/s; ` +
          `lo alargué a ${nuevo} s. En el atlas los cambios grandes de encuadre se hacen con un corte.`);
        d = nuevo;
      } else if (!pl.vuelo && !pl.encadenar) {
        // En el atlas un cambio grande de encuadre es un corte: se entra ya cerca del destino y se termina de acercar
        // (o alejar) a ritmo de la referencia: zoom ≤ 0,06 niveles/s y desplazamiento ≤ 0,044 anchos/s.
        if (vel > C.zoomAcercar + 1e-6) z1 = z2 - Math.sign(z2 - z) * C.zoomAcercar * d;
        const maxAnchos = C.derivaMax * d;
        const dist = anchosEntre(c, c2, zf, ctx.anchoRef);
        if (dist > maxAnchos) {
          const f = maxAnchos / dist; // fracción del camino que queda por recorrer en el plano
          const [ax, ay] = aMerc(c);
          const [bx, by] = aMerc(c2);
          c1 = deMerc([bx + (ax - bx) * f, by + (ay - by) * f]);
        }
        if (z1 !== z || c1 !== c) {
          notas.push(`${pl.tipo} en ${t0} s: ir de zoom ${r2(z)} a ${r2(z2)}${c1 !== c ? ' y cruzar hasta el destino' : ''} en ${d} s ` +
            `iba a ${vel.toFixed(2)} niveles/s y ${desp.toFixed(2)} anchos/s (CaspianReport: 0,03–0,06 y ≤ 0,044). Lo monté ` +
            `como corte ${signo > 0 ? 'al detalle con un acercamiento' : 'al plano abierto con un alejamiento'} lento ` +
            `(${r2(z1)} → ${r2(z2)}). Si hay que ver antes el ${signo > 0 ? 'contexto' : 'detalle'}, pon delante un plano ` +
            `"establecer" a zoom ${r2(z)}.`);
        }
      }
      const rFin = pl.rumbo_final ?? r - signo * C.giro * d; // espiral
      const incFin = pl.inclinacion_final != null ? encajarInc(pl.inclinacion_final, 'inclinación final') : inc;
      const fin = toma(t0 + d, c2, z2, rFin, incFin, pl.vuelo ? 'crucero' : 'lineal');
      if (pl.vuelo) fin.vuelo = true;
      kfs = [toma(t0, c1, z1, r, inc), fin];
      break;
    }
    case 'orbita': {
      let vel = pl.velocidad ?? C.giro; // °/s, con signo
      if (Math.abs(vel) > C.limiteGiro) {
        notas.push(`orbita en ${t0} s: ${Math.abs(vel)}°/s es demasiado (CaspianReport ~0,75°/s); la dejo en ${C.limiteGiro}°/s.`);
        vel = Math.sign(vel) * C.limiteGiro;
      }
      // Tramos de 60° como mucho: el editor interpola el rumbo por el camino corto.
      const pasos = Math.max(1, Math.ceil(Math.abs(vel * d) / 60));
      kfs = [];
      for (let k = 0; k <= pasos; k++) {
        const t = (d * k) / pasos;
        kfs.push(toma(t0 + t, c, z + C.zoomOrbita * t, r + vel * t, inc));
      }
      break;
    }
    case 'deriva': {
      // Deriva lateral (hacia la derecha de la pantalla por defecto) a 0,038 anchos/s, con un pelín de zoom y de giro.
      const vel = pl.velocidad ?? C.deriva; // anchos de pantalla/s
      const dir = rad(pl.direccion ?? r + 90);
      const px = vel * d * (ctx.anchoRef ?? 960);
      const c2 = moverPx(c, Math.sin(dir) * px, Math.cos(dir) * px, z);
      kfs = [toma(t0, c, z, r, inc), toma(t0 + d, c2, z + Math.min(C.zoomDeriva * d, 0.06), r - C.giroDeriva * d, inc)];
      break;
    }
    case 'seguir_ruta': {
      // La cámara acompaña la punta de una ruta que se dibuja en 'duracion' s (misma desde y trazo). Mira un poco por
      // delante para que la unidad entre en cuadro. Curva 'suave': la punta frena como la ruta.
      const pts = (pl.puntos ?? pl.lugares ?? []).map((q) => (Array.isArray(q) ? q : lugar(q).centro));
      if (pts.length < 2) throw new Error('seguir_ruta necesita puntos o lugares (al menos dos).');
      const zr = pl.zoom ?? (pl.lugar ? lugar(pl.lugar).zoom : 5);
      const pasos = Math.max(3, Math.round(d / 1.2));
      kfs = [];
      for (let k = 0; k <= pasos; k++) {
        const p = k / pasos;
        const f = 1 - Math.pow(1 - p, 2.2); // misma curva con la que se dibuja la ruta
        const q = enLinea(pts, Math.min(1, f + 0.06));
        kfs.push(toma(t0 + d * p, q.en, zr, pl.girar ? normAng(q.rumbo) : r, inc, 'suave'));
      }
      break;
    }
    default:
      throw new Error(`Plano desconocido: ${pl.tipo}`);
  }
  if (ctx.atlas) {
    const n = encajarRumbo(kfs, C.rumboMax);
    if (n) notas.push(`${pl.tipo} en ${t0} s: ${n}.`);
  }
  return {d, kfs, notas};
};

/** Rumbo del plano siguiente tras un corte: ±25° alternando el sentido, sin salir de ±rumboMax en el atlas. */
const rumboTrasCorte = (anterior, n, atlas) => {
  let s = n % 2 ? 1 : -1;
  if (atlas && Math.abs(anterior + s * CAMARA.corteRumbo) > CAMARA.rumboMax) s = -s;
  return normAng(anterior + s * CAMARA.corteRumbo);
};
/** Zoom del plano siguiente tras un corte: +0,8 (más cerca) y −0,8 alternando, entre 2 y 8,5. */
const zoomTrasCorte = (anterior, n) => {
  let s = n % 2 ? 1 : -1;
  if (anterior + s * CAMARA.corteZoom > 8.5 || anterior + s * CAMARA.corteZoom < 2) s = -s;
  return anterior + s * CAMARA.corteZoom;
};

/** Vista lineal entre dos tomas (para recortar un plano justo antes de un corte). */
const entre = (a, b, t) => {
  const p = b.t === a.t ? 1 : limitar((t - a.t) / (b.t - a.t), 0, 1);
  const [ax, ay] = aMerc(a.centro);
  const [bx, by] = aMerc(b.centro);
  return {...b, t: r2(t), centro: deMerc([ax + (bx - ax) * p, ay + (by - ay) * p]).map(r5), zoom: r3(a.zoom + (b.zoom - a.zoom) * p),
    rumbo: r2(a.rumbo + normAng(b.rumbo - a.rumbo) * p), inclinacion: Math.round((a.inclinacion + (b.inclinacion - a.inclinacion) * p) * 10) / 10};
};

/**
 * Monta una lista de planos: cada uno empieza con un corte (corte: true en su primera toma) salvo `encadenar: true`.
 * Tras un corte, lo que el plano no diga cambia solo (rumbo ±25°, zoom ±0,8) para que el corte no parezca un salto.
 * El plano anterior termina 0,01 s antes del corte, para que el orden de las tomas no dependa de la ordenación.
 * opciones: {previo (última toma ya existente antes de estos planos), inicio (s)}.
 * Devuelve {kfs, notas, fin, exentos} (exentos: tramos de seguir_ruta y vuelo, que van a la velocidad de la ruta).
 */
export const montarPlanos = (planos, ctx, {previo = null, inicio = 0} = {}) => {
  const grupos = [];
  const notas = [];
  const automaticos = [];
  const exentos = [];
  let cursor = inicio;
  let ultimo = previo;
  let cortes = 0;
  let incHeredada = previo?.inclinacion;
  for (const pl of planos) {
    const plano = {...pl, desde: pl.desde ?? cursor};
    const encadenar = Boolean(pl.encadenar) && Boolean(ultimo);
    if (ultimo) {
      // Un plano con «sujeto» ya tiene sitio y zoom (los encuadra planos-cine.mjs): no hereda los del plano anterior.
      const conSujeto = (Array.isArray(plano.sujeto) && plano.sujeto.length > 0)
        || (plano.tipo === 'orbita_choque' && [plano.puntos, plano.lugares].some((l) => Array.isArray(l) && l.length));
      const sinSitio = !plano.lugar && !plano.centro && !conSujeto;
      if (sinSitio) plano.centro = ultimo.centro;
      if (encadenar) {
        if (!plano.lugar && !conSujeto) plano.zoom ??= ultimo.zoom;
        plano.rumbo ??= ultimo.rumbo;
        if (plano.tipo !== 'cenital') plano.inclinacion ??= incHeredada;
      } else {
        cortes++;
        const cambios = [];
        if (plano.zoom == null && !plano.lugar && !conSujeto) {
          // Acercar/alejar hacia un destino ya cambian el encuadre: salen del zoom anterior y el destino marca el resto.
          if (plano.hasta_lugar || plano.hasta_centro) plano.zoom = ultimo.zoom;
          else {
            plano.zoom = r3(zoomTrasCorte(ultimo.zoom, cortes));
            cambios.push(`zoom ${plano.zoom}`);
          }
        }
        if (plano.rumbo == null) {
          plano.rumbo = rumboTrasCorte(ultimo.rumbo, cortes, ctx.atlas);
          cambios.push(`rumbo ${plano.rumbo}°`);
        }
        // El cenital va en planta (0°, REELS-CINE §3): no hereda la inclinación del plano de antes, y el plano que le sigue
        // hereda la del último plano en perspectiva (juez de reels, 19-10: los 6 cenitales de cada reel salían a 55°).
        if (plano.tipo !== 'cenital') plano.inclinacion ??= incHeredada;
        if (cambios.length) automaticos.push(`${r2(plano.desde)} s (${cambios.join(', ')})`);
      }
    }
    const g = generarPlano(plano, ctx);
    if (plano.tipo !== 'cenital') incHeredada = g.kfs[g.kfs.length - 1].inclinacion;
    notas.push(...g.notas);
    const primera = g.kfs[0];
    if (ultimo && !encadenar) primera.corte = true;
    const anterior = grupos[grupos.length - 1];
    if (anterior) {
      if (encadenar) {
        // La toma compartida se queda una sola vez (la del plano nuevo, que empieza donde acabó el anterior).
        const i = anterior.findIndex((k) => Math.abs(k.t - primera.t) < 0.05);
        if (i >= 0) anterior.splice(i, 1);
      } else {
        // El plano anterior acaba 0,01 s antes del corte (y si se solapaban, se recorta ahí).
        const tc = primera.t - 0.01;
        const dentro = anterior.filter((k) => k.t < tc - 1e-6);
        const despues = anterior.find((k) => k.t >= tc - 1e-6);
        if (despues) {
          if (despues.t > primera.t + 0.005) notas.push(`El plano de ${r2(plano.desde)} s empieza antes de que acabe el anterior: lo recorté.`);
          const recortado = dentro.length ? [...dentro, entre(dentro[dentro.length - 1], despues, tc)] : [];
          anterior.length = 0;
          anterior.push(...recortado);
        }
      }
    }
    if (pl.tipo === 'seguir_ruta' || pl.tipo === 'orbita_choque' || pl.vuelo) exentos.push([g.kfs[0].t, g.kfs[g.kfs.length - 1].t]);
    grupos.push(g.kfs);
    cursor = plano.desde + g.d;
    ultimo = g.kfs[g.kfs.length - 1];
  }
  if (automaticos.length) {
    notas.push(`Cortes con rumbo/zoom puestos solos (CaspianReport cambia 15–45° y ±0,5–1,5 en cada corte): ` +
      `${automaticos.join('; ')}. Dalos tú en el plano si quieres otros.`);
  }
  const kfs = partirZoomAmplio(grupos.flat(), notas);
  return {kfs, notas, exentos, fin: kfs.length ? Math.max(...kfs.map((k) => k.t)) : inicio};
};

/**
 * Planos de más de 2 niveles de zoom: el relieve nítido se fija con el zoom más abierto del plano y el final saldría
 * borroso (src/exportar.ts). Se parten con un corte donde la cámara se acerca (la vista de ese instante, interpolada),
 * como pedía el aviso del editor que el usuario veía al exportar (Starship desde Necoclí, 03-11). Con margen (1,7) para
 * la deriva que sigue a la última toma. Las tomas de seguimiento las parte el editor con el zoom del suelo
 * (src/planos-zoom.ts), que depende de la altitud del vehículo. Devuelve las tomas (las mismas, más los cortes).
 */
export const LIMITE_NIVELES_PLANO = 1.7;
export const partirZoomAmplio = (kfs, notas = []) => {
  let todas = [...kfs].sort((a, b) => a.t - b.t);
  for (let vuelta = 0; vuelta < 40; vuelta++) {
    let nuevo = null;
    for (const pl of planosDe(todas)) {
      if (pl[0].seguir) continue;
      let lo = pl[0].zoom;
      let hi = pl[0].zoom;
      for (let i = 1; i < pl.length && !nuevo; i++) {
        const [a, b] = [pl[i - 1], pl[i]];
        if (Math.max(hi, b.zoom) - Math.min(lo, b.zoom) <= LIMITE_NIVELES_PLANO || b.vuelo) {
          lo = Math.min(lo, b.zoom);
          hi = Math.max(hi, b.zoom);
          continue;
        }
        const zObj = b.zoom > a.zoom ? lo + LIMITE_NIVELES_PLANO : hi - LIMITE_NIVELES_PLANO;
        const tc = Math.max(pl[0].t + 0.6, a.t + ((zObj - a.zoom) / (b.zoom - a.zoom)) * (b.t - a.t));
        if (tc > b.t - 0.3) continue;
        nuevo = {...entre(a, b, tc), corte: true};
        delete nuevo.plano;
        notas.push(`Plano de ${r2(pl[0].t)} s: iba de zoom ${r2(lo)} a ${r2(b.zoom)} (más de 2 niveles, el final saldría borroso); ` +
          `corte en ${nuevo.t} s donde se acerca.`);
      }
      if (nuevo) break;
    }
    if (!nuevo) break;
    todas = [...todas, nuevo].sort((a, b) => a.t - b.t);
  }
  return todas;
};

/** Las tomas en planos (una toma con corte empieza un plano nuevo), en el orden del tiempo. */
export const planosDe = (camara) => {
  const planos = [];
  for (const k of [...camara].sort((a, b) => a.t - b.t)) {
    if (!planos.length || k.corte) planos.push([k]);
    else planos[planos.length - 1].push(k);
  }
  return planos;
};

/**
 * Avisos de cámara para el director (planos_de_camara y poner_camara). Dentro de cada plano, la velocidad de pico de
 * zoom, giro, desplazamiento e inclinación; en cada corte, que cambie lo bastante; y la duración de los planos.
 * opciones: {atlas, anchoRef, exentos: [[t0, t1]…] (tramos que siguen una ruta o vuelan)}.
 */
export const avisosCamara = (camara, {atlas = true, anchoRef = 960, exentos = [], reel = anchoRef < 340} = {}) => {
  // En el reel (9:16) mandan los límites de la especificación (§7): zoom ≤ 1,5×/s, paneo ≤ 270 px/s (0,25 anchos/s),
  // planos de hasta 4,5 s; las demás reglas del reel las revisa avisosReel (servidor/planos-cine.mjs).
  const C = reel ? {...CAMARA, limiteZoom: REEL.zoomMaxSeg + 0.01, limiteDesplazamiento: REEL.paneoMaxSeg / 1080 + 0.002,
    limiteGiro: REEL.giroMaxSeg + 0.05, planoLargo: REEL.duracionMax + 1.55} : CAMARA;
  const avisos = [];
  const planos = planosDe(camara);
  const exento = (a, b) => exentos.some(([x, y]) => a.t >= x - 0.02 && b.t <= y + 0.02);
  const n2 = (v) => v.toFixed(2).replace('.', ',');
  for (let n = 0; n < planos.length; n++) {
    const pl = planos[n];
    const t0 = pl[0].t;
    const t1 = pl[pl.length - 1].t;
    if (n > 0) {
      const a = planos[n - 1][planos[n - 1].length - 1];
      const b = pl[0];
      const dr = difAng(a.rumbo, b.rumbo);
      const dz = Math.abs(b.zoom - a.zoom);
      const dc = anchosEntre(a.centro, b.centro, Math.max(a.zoom, b.zoom), anchoRef);
      // Entrar o salir de una cámara de seguimiento ya cambia todo el encuadre (mira a un vehículo en el aire).
      if (!a.seguir && !b.seguir && dr < C.corteRumboMin && dz < C.corteZoomMin && dc < C.corteCentro) {
        avisos.push(`Corte en ${t0} s casi sin cambio de encuadre (rumbo ${dr.toFixed(0)}°, zoom ${n2(dz)}): se ve como un ` +
          `salto. Cambia el rumbo 15–45° o el zoom 0,5–1,5, o quita el corte (encadenar: true).`);
      }
    }
    if (atlas) {
      const siguiente = planos[n + 1]?.[0].t ?? t1;
      if (siguiente - t0 > C.planoLargo) {
        avisos.push(`El plano de ${t0} a ${r2(siguiente)} s dura ${(siguiente - t0).toFixed(1)} s sin corte: CaspianReport ` +
          'corta cada 4–6 s. Pártelo en planos (planos_de_camara corta solo).');
      }
    }
    const max = {zoom: 0, giro: 0, desp: 0, inc: 0};
    let quieto = pl.length > 1;
    for (let i = 1; i < pl.length; i++) {
      const a = pl[i - 1];
      const b = pl[i];
      const dt = Math.max(0.01, b.t - a.t);
      const dz = Math.abs(b.zoom - a.zoom);
      const dr = difAng(a.rumbo, b.rumbo);
      const dc = anchosEntre(a.centro, b.centro, Math.max(a.zoom, b.zoom), anchoRef);
      const di = Math.abs(b.inclinacion - a.inclinacion);
      if (dz > 0.005 || dr > 0.05 || dc > 0.002 || pl[0].seguir) quieto = false;
      if (b.vuelo || exento(a, b)) continue;
      if (pl[0].seguir) {
        // Siguiendo a un vehículo el centro no se mide (lo pone el vehículo): sólo el zoom, el giro y la inclinación.
        const k = PICO[b.curva] ?? PICO.suave;
        max.zoom = Math.max(max.zoom, (dz / dt) * k);
        max.giro = Math.max(max.giro, (dr / dt) * k);
        max.inc = Math.max(max.inc, (di / dt) * k);
        continue;
      }
      const k = PICO[b.curva] ?? PICO.suave;
      max.zoom = Math.max(max.zoom, (dz / dt) * k);
      max.giro = Math.max(max.giro, (dr / dt) * k);
      max.desp = Math.max(max.desp, (dc / dt) * k);
      max.inc = Math.max(max.inc, (di / dt) * k);
    }
    const tramo = `Plano de ${t0} a ${t1} s`;
    // zoom_in / zoom_out son planos de acercarse o alejarse a propósito (el gancho y el cierre): su zoom no es un fallo.
    if (max.zoom > C.limiteZoom && !['zoom_in', 'zoom_out'].includes(pl[0].plano)) {
      avisos.push(`${tramo}: el zoom va a ${n2(max.zoom)} niveles/s (aviso desde ${n2(C.limiteZoom)}; CaspianReport ` +
        '0,03–0,06). Para cambiar mucho de zoom, corta a un plano nuevo en vez de mover la cámara.');
    }
    if (max.giro > C.limiteGiro) {
      avisos.push(`${tramo}: gira a ${max.giro.toFixed(1)}°/s (aviso desde ${C.limiteGiro}°/s; CaspianReport ~0,75°/s). ` +
        'El cambio de rumbo grande va en el corte.');
    }
    if (max.desp > C.limiteDesplazamiento) {
      avisos.push(`${tramo}: se desplaza ${n2(max.desp)} anchos de pantalla/s (aviso desde ${n2(C.limiteDesplazamiento)}; ` +
        'deriva de CaspianReport 0,034–0,044). Corta al sitio nuevo, aleja la cámara o usa vuelo: true para un salto largo.');
    }
    if (atlas && max.inc > C.limiteInclinacion) {
      avisos.push(`${tramo}: la inclinación cambia ${max.inc.toFixed(1)}°/s; CaspianReport la deja fija dentro del plano ` +
        '(55–60°). Cambia la inclinación en el corte.');
    }
    // El cambio de foco (rack_focus) es un plano quieto a propósito: lo que se mueve es la franja nítida.
    if (quieto && pl[0].plano !== 'rack_focus') avisos.push(`${tramo}: la cámara está quieta. CaspianReport nunca la para: usa un plano (establecer, deriva, orbita).`);
  }
  if (atlas) {
    const giradas = camara.filter((k) => Math.abs(normAng(k.rumbo)) > C.rumboMax + 0.01).map((k) => k.t);
    if (giradas.length) {
      avisos.push(`Rumbo de más de ±${C.rumboMax}° en ${giradas.join(', ')} s: la luz del relieve llega de abajo y las ` +
        'montañas se leen al revés. Déjalo entre −60° y 60°.');
    }
    // El plano cenital va en planta a propósito (servidor/planos-cine.mjs).
    const cenitales = planos.filter((pl) => pl[0].plano === 'cenital').flat();
    // A escala local (zoom ≥ 10, un campo de batalla de pocos km) no hay atlas que leer en perspectiva: más cenital para que
    // las filas de piezas no se tapen unas a otras es a propósito (plantillas de batalla en 9:16).
    const bajas = camara.filter((k) => k.inclinacion < C.inclinacionMinAtlas - 0.01 && !cenitales.includes(k) &&
      k.zoom < C.zoomLocal).map((k) => k.t);
    if (bajas.length) {
      avisos.push(`Inclinación por debajo de ${C.inclinacionMinAtlas}° en ${bajas.join(', ')} s: el atlas se lee en ` +
        'perspectiva (58° por defecto, 60–65° en 9:16).');
    }
  }
  const altas = camara.filter((k) => k.inclinacion > C.inclinacionMax + 0.01 && k.plano !== 'orbita_choque').map((k) => k.t);
  if (altas.length) avisos.push(`Inclinación de más de ${C.inclinacionMax}° en ${altas.join(', ')} s: asoma el horizonte (el editor la limita).`);
  return avisos;
};

/** Vista aproximada de la cámara en el segundo t (lineal dentro del plano): para colocar fichas a la escala del plano. */
export const vistaAprox = (camara, t) => {
  const planos = planosDe(camara ?? []);
  if (!planos.length) return null;
  let pl = planos[0];
  for (const q of planos) if (q[0].t <= t + 1e-6) pl = q;
  if (t <= pl[0].t) return pl[0];
  for (let i = 1; i < pl.length; i++) if (t <= pl[i].t) return entre(pl[i - 1], pl[i], t);
  return pl[pl.length - 1];
};

// ── Fichas ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Ancho de una ficha en px del encuadre de referencia (960×540) al zoom z: 44 px con tamano 1 a z 7,6 y ×1,86 por
 * nivel (escala de mundo de las fichas en modelos3d: crecen algo menos que el mapa, como en la referencia).
 */
export const anchoFichaPx = (z, tamano = 1) => 44 * tamano * Math.pow(1.86, z - 7.6);
/** Las fichas de líder y de emblema miden 13 fichas de soldado del mismo plano (ESCALA_EMBLEMA en src/capas.ts). */
export const ESCALA_FICHA_GRANDE = 13;

/**
 * Puntos repartidos por igual a lo largo de una línea y su paso en anchos de ficha al zoom z (para filas de emblemas).
 */
export const repartir = (linea, n, z, anchoPx) => {
  const largo = enLinea(linea, 0).largo * pxMundo(z);
  return {puntos: Array.from({length: n}, (_, i) => enLinea(linea, n > 1 ? i / (n - 1) : 0.5).en),
    paso: n > 1 ? r2(largo / (n - 1) / anchoPx) : 0};
};

/**
 * Sitio de la ficha de un líder junto a su capital: la base (la ficha se apoya en su vértice de abajo) un poco arriba y
 * a la izquierda del punto en pantalla, para que se vean el punto amarillo y el nombre de la ciudad (medido con el mismo
 * detector en f_0143: 49 px a la izquierda y 3 arriba; f_0161: 65 y 20; se usa la media). Las distancias en pantalla pasan al suelo con el rumbo y la inclinación de la
 * cámara en ese segundo.
 */
export const sitioLider = (capital, vista, {izquierda = 56, arriba = 12} = {}) => {
  if (!vista) return capital;
  const b = rad(vista.rumbo ?? 0);
  const derecha = -izquierda;
  const adelante = arriba / Math.max(0.2, Math.cos(rad(vista.inclinacion ?? CAMARA.inclinacion)));
  const este = derecha * Math.cos(b) + adelante * Math.sin(b);
  const norte = -derecha * Math.sin(b) + adelante * Math.cos(b);
  return moverPx(capital, este, norte, vista.zoom);
};

/**
 * Hilera de fichas a lo largo de una línea (un frente): n fichas repartidas por igual, o tantas como quepan con un
 * paso de `paso` anchos de ficha al zoom del plano en que entran. Devuelve {puntos, paso, n, avisos}.
 */
export const hileraDeFichas = (linea, {n, paso, zoom, tamano = 1}) => {
  const avisos = [];
  const largo = enLinea(linea, 0).largo * pxMundo(zoom); // px de suelo a ese zoom
  const ancho = anchoFichaPx(zoom, tamano);
  let cuantas = n ?? Math.round(largo / ((paso ?? 1) * ancho)) + 1;
  cuantas = limitar(Math.round(cuantas), 1, 40);
  const pasoReal = cuantas > 1 ? largo / (cuantas - 1) / ancho : 0;
  if (cuantas > 1 && (pasoReal < 0.7 || pasoReal > 1.5)) {
    avisos.push(`Hilera de ${cuantas} fichas con paso de ${pasoReal.toFixed(2)} anchos de ficha a zoom ${r2(zoom)}: en ` +
      'CaspianReport van solapadas con paso 0,7–1,5. Cambia n, alarga o acorta la línea.');
  }
  if (cuantas < 8 || cuantas > 30) avisos.push(`Hilera de ${cuantas} fichas: un frente de la referencia lleva 8–30.`);
  const puntos = Array.from({length: cuantas}, (_, i) => enLinea(linea, cuantas > 1 ? i / (cuantas - 1) : 0.5).en);
  return {puntos, paso: r2(pasoReal), n: cuantas, ancho: r2(ancho), avisos};
};

// ── Líderes ───────────────────────────────────────────────────────────────────────────────────────────────────

const PARTICULAS = new Set(['bin', 'al', 'el', 'de', 'del', 'la', 'van', 'von', 'da', 'di', 'du', 'ibn', 'bint', 'le']);
/** Rótulo por defecto de una ficha de líder: el apellido con su partícula ("Mohammed bin Salman" → "BIN SALMAN"). */
export const rotuloDe = (nombre) => {
  const p = String(nombre ?? '').replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return p.join(' ').toLocaleUpperCase('es');
  let i = p.length - 1;
  while (i > 1 && PARTICULAS.has(p[i - 1].toLowerCase())) i--;
  return p.slice(i).join(' ').toLocaleUpperCase('es');
};

/**
 * Pictogramas de las fichas de emblema (src/iconos.ts: game-icons CC BY 3.0, Font Awesome CC BY 4.0, Temaki y
 * Pinhead CC0) y los iconos de siempre. Nunca sellos oficiales.
 */
export const ICONOS_EMBLEMA = ['soldado', 'marina', 'fuerza-aerea', 'infanteria-marina', 'tanque-emblema', 'espacio',
  'presupuesto', 'opinion', 'protesta', 'capitolio', 'votacion', 'pozo', 'tridente', 'mezquita', 'tanque', 'barco',
  'avion', 'helicoptero', 'submarino', 'dron', 'misil', 'nuclear', 'petroleo', 'fabrica', 'satelite', 'ancla', 'mando'];
