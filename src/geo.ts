import type {LonLat} from './proyecto';

const R = 6371; // km
const rad = (g: number) => (g * Math.PI) / 180;
const grad = (r: number) => (r * 180) / Math.PI;

/** Distancia angular (radianes) por círculo máximo. */
export const distanciaAng = (a: LonLat, b: LonLat) => {
  const [l1, f1] = [rad(a[0]), rad(a[1])];
  const [l2, f2] = [rad(b[0]), rad(b[1])];
  const h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin((l2 - l1) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Punto intermedio por círculo máximo, f ∈ [0,1]. */
export const interpolarGeo = (a: LonLat, b: LonLat, f: number): LonLat => {
  const d = distanciaAng(a, b);
  if (d < 1e-9) return a;
  const [l1, f1] = [rad(a[0]), rad(a[1])];
  const [l2, f2] = [rad(b[0]), rad(b[1])];
  const A = Math.sin((1 - f) * d) / Math.sin(d);
  const B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
  const y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
  const z = A * Math.sin(f1) + B * Math.sin(f2);
  return [grad(Math.atan2(y, x)), grad(Math.atan2(z, Math.hypot(x, y)))];
};

// Mercator simple para trabajar arcos en "espacio de pantalla".
const aMerc = ([lon, lat]: LonLat): [number, number] => [
  rad(lon),
  Math.log(Math.tan(Math.PI / 4 + rad(Math.max(-85, Math.min(85, lat))) / 2)),
];
const deMerc = ([x, y]: [number, number]): LonLat => [grad(x), grad(2 * Math.atan(Math.exp(y)) - Math.PI / 2)];

/** Densifica la línea según la forma pedida. Devuelve muchos puntos para dibujar suave. */
export const densificar = (puntos: LonLat[], forma: 'geodesica' | 'arco' | 'recta'): LonLat[] => {
  if (puntos.length < 2) return puntos;
  const out: LonLat[] = [puntos[0]];
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = puntos[i];
    let b = puntos[i + 1];
    // Desenrolla longitudes para no cruzar el mundo por el lado largo.
    if (b[0] - a[0] > 180) b = [b[0] - 360, b[1]];
    if (b[0] - a[0] < -180) b = [b[0] + 360, b[1]];
    const n = 48;
    if (forma === 'geodesica') {
      for (let k = 1; k <= n; k++) out.push(interpolarGeo(a, b, k / n));
    } else if (forma === 'arco') {
      // Curva cuadrática en Mercator, con el control desplazado a la izquierda del trayecto.
      const ma = aMerc(a);
      const mb = aMerc(b);
      const mx = (ma[0] + mb[0]) / 2;
      const my = (ma[1] + mb[1]) / 2;
      const dx = mb[0] - ma[0];
      const dy = mb[1] - ma[1];
      const c: [number, number] = [mx - dy * 0.28, my + dx * 0.28];
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const x = (1 - t) ** 2 * ma[0] + 2 * (1 - t) * t * c[0] + t * t * mb[0];
        const y = (1 - t) ** 2 * ma[1] + 2 * (1 - t) * t * c[1] + t * t * mb[1];
        out.push(deMerc([x, y]));
      }
    } else {
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
  }
  return out;
};

/** Recorta una polilínea densa a la fracción p de su longitud. */
export const recortar = (linea: LonLat[], p: number): LonLat[] => {
  if (p >= 1) return linea;
  if (p <= 0 || linea.length < 2) return [];
  const tramos: number[] = [];
  let total = 0;
  for (let i = 0; i < linea.length - 1; i++) {
    const d = Math.hypot(linea[i + 1][0] - linea[i][0], linea[i + 1][1] - linea[i][1]);
    tramos.push(d);
    total += d;
  }
  let resto = total * p;
  const out: LonLat[] = [linea[0]];
  for (let i = 0; i < tramos.length; i++) {
    if (resto >= tramos[i]) {
      out.push(linea[i + 1]);
      resto -= tramos[i];
    } else {
      const f = resto / tramos[i];
      out.push([linea[i][0] + (linea[i + 1][0] - linea[i][0]) * f, linea[i][1] + (linea[i + 1][1] - linea[i][1]) * f]);
      break;
    }
  }
  return out;
};

/** Rumbo geográfico (grados desde el norte) del último tramo, para orientar la flecha. */
export const rumboFinal = (linea: LonLat[]): number => {
  const n = linea.length;
  if (n < 2) return 0;
  const a = aMerc(linea[Math.max(0, n - 3)]);
  const b = aMerc(linea[n - 1]);
  return grad(Math.atan2(b[0] - a[0], b[1] - a[1]));
};

/** Círculo geodésico de radio km, como polígono. */
export const circulo = (c: LonLat, km: number, n = 96): LonLat[] => {
  const d = km / R;
  const [l1, f1] = [rad(c[0]), rad(c[1])];
  const out: LonLat[] = [];
  for (let i = 0; i <= n; i++) {
    const brg = (2 * Math.PI * i) / n;
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(brg));
    const l2 = l1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    out.push([grad(l2), grad(f2)]);
  }
  return out;
};

/** Visibilidad 0–1 de un elemento en el segundo t, con fundidos. */
/**
 * Un rótulo, pin, ficha, título, capa o panel no cruza un corte de plano por menos de un segundo: si su vida acaba poco después del corte
 * (o empieza poco antes), se ajusta al corte. Si no, al cortar a un plano general seguía en pantalla con su tamaño de
 * plano corto y tapaba medio mapa («Canal de Suez» sobre todo el Levante, 1 fotograma).
 */
export const vidaEnPlanos = (e: {desde: number; hasta: number | null; fundido: number}, cortes: number[]): [number, number | null] => {
  let {desde, hasta} = e;
  const f = Math.max(0.0001, e.fundido);
  for (const c of cortes) {
    if (hasta != null && desde < c - f && hasta + f > c && hasta - c <= 1) hasta = c - f;
    if (desde < c && c - desde <= 1 && (hasta == null || hasta > c + 1)) desde = c;
  }
  return [desde, hasta];
};

/**
 * Relevo de color de un país: otro elemento del mismo país que empieza justo cuando este acaba (la URSS en carmesí que
 * pasa a «independiente» en rosa). Mientras el nuevo entra, el viejo sigue entero debajo; si no, a mitad del fundido
 * los dos estaban a medias y se veía el mapa vacío (un destello crema en Ucrania, Bielorrusia y Rusia).
 */
export const relevoDe = <T extends {tipo: string; desde: number; hasta: number | null; oculto?: boolean}>(e: T, lista: T[]) =>
  e.hasta == null ? undefined : lista.find((x) => x !== e && !x.oculto && x.tipo === e.tipo &&
    (x as unknown as {iso?: string}).iso === (e as unknown as {iso?: string}).iso && Math.abs(x.desde - (e.hasta as number)) < 0.15);

/** Estado de un país pintado encima de otro: el más reciente por encima, mezclando color y opacidad («over»). */
export const pintarEncima = <S extends {color: string; op: number; desde?: number}>(abajo: S | undefined, arriba: S): S => {
  if (!abajo || abajo.op <= 0) return arriba;
  if (arriba.op <= 0) return abajo;
  const [bajo, alto] = (abajo.desde ?? 0) > (arriba.desde ?? 0) ? [arriba, abajo] : [abajo, arriba];
  const op = alto.op + bajo.op * (1 - alto.op);
  const w = alto.op / op;
  const rgb = (h: string) => {
    const n = parseInt(h.replace('#', '').slice(0, 6), 16);
    return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [a, b] = [rgb(bajo.color), rgb(alto.color)];
  const color = '#' + a.map((v, i) => Math.round(v + (b[i] - v) * w).toString(16).padStart(2, '0')).join('');
  return {...alto, color, op};
};

/**
 * Visibilidad de un relleno (país, época) que entra o sale justo en un corte de cámara: el corte ya es el cambio de
 * imagen, así que entra o sale de golpe con él. Con fundido, el país salía y el nuevo entraba a medias tras el corte y
 * el mapa se veía vacío medio segundo (la URSS de 1960 → Rusia de 1994 en «La Guerra Fría, 1991», segundo 28).
 * El fotograma del corte (t = c) ya es del plano nuevo (23-12, crítico de bloqueo-taiwan 9:16 t6 y ormuz-flota t17: China
 * en rojo sobre el primer fotograma del plano de Fujian, que se iba en el siguiente, e Irán que faltaba en el primero del
 * suyo: un destello de un fotograma que a 1 fps el crítico veía como un plano de 1 s). Lo que sale en un corte ya no se
 * ve en t = c y lo que entra en él ya se ve entero, aunque su desde/hasta caiga a ±0,15 s del corte.
 */
export const visibilidadConCortes = (t: number, desde: number, hasta: number | null, fundido: number, cortes: number[]) => {
  const corteDe = (x: number) => cortes.find((c) => Math.abs(c - x) < 0.15);
  const ce = corteDe(desde), cs = hasta == null ? undefined : corteDe(hasta);
  if (ce != null && t < ce) return 0;
  if (cs != null && t >= cs - 1e-6) return 0;
  if (t < desde && ce == null) return 0;
  const entra = ce != null ? 1 : Math.min(1, (t - desde) / Math.max(1e-4, fundido));
  const f = Math.max(1e-4, fundido);
  const sale = hasta == null || cs != null ? 1 : Math.min(1, Math.max(0, (hasta + f - t) / f));
  return Math.min(entra, sale);
};

export const visibilidad = (t: number, desde: number, hasta: number | null, fundido: number) => {
  const f = Math.max(0.0001, fundido);
  const entra = Math.min(1, Math.max(0, (t - desde) / f));
  const sale = hasta == null ? 1 : Math.min(1, Math.max(0, (hasta + f - t) / f));
  return t < desde ? 0 : Math.min(entra, sale);
};

/**
 * Flecha de ataque gruesa (como en los documentales): cuerpo que se ensancha desde la cola y punta afilada.
 * Devuelve el contorno del polígono. anchoKm es el ancho del cuerpo; la punta mide 2,2 veces el ancho.
 */
export const flechaGruesa = (linea: LonLat[], anchoKm: number, colaDeGolondrina = false): LonLat[] => {
  if (linea.length < 2) return [];
  const m = linea.map(aMerc);
  const latMedia = rad(linea.reduce((s, p) => s + p[1], 0) / linea.length);
  const W = anchoKm / 6371 / Math.cos(latMedia); // ancho en unidades Mercator
  const acum = [0];
  for (let i = 1; i < m.length; i++) acum.push(acum[i - 1] + Math.hypot(m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]));
  const total = acum[acum.length - 1];
  if (total <= 0) return [];
  const largoPunta = Math.min(W * 2.4, total * 0.45);
  const finCuerpo = total - largoPunta;
  // Punto y dirección a una distancia s del inicio.
  const en = (s: number): {p: [number, number]; d: [number, number]} => {
    let i = 1;
    while (i < m.length - 1 && acum[i] < s) i++;
    const a = m[i - 1];
    const b = m[i];
    const l = Math.max(1e-12, acum[i] - acum[i - 1]);
    const f = Math.min(1, Math.max(0, (s - acum[i - 1]) / l));
    return {p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l]};
  };
  const izq: [number, number][] = [];
  const der: [number, number][] = [];
  const pasos = 40;
  for (let k = 0; k <= pasos; k++) {
    const s = (finCuerpo * k) / pasos;
    const {p, d} = en(s);
    const w = (W / 2) * (0.45 + 0.55 * Math.min(1, s / Math.max(1e-9, finCuerpo) * 1.4)); // cola fina que se abre
    izq.push([p[0] - d[1] * w, p[1] + d[0] * w]);
    der.push([p[0] + d[1] * w, p[1] - d[0] * w]);
  }
  const base = en(finCuerpo);
  const punta = m[m.length - 1];
  const hw = W * 1.1;
  const anillo: [number, number][] = [
    ...izq,
    [base.p[0] - base.d[1] * hw, base.p[1] + base.d[0] * hw],
    punta,
    [base.p[0] + base.d[1] * hw, base.p[1] - base.d[0] * hw],
    ...der.reverse(),
  ];
  // Flecha de maniobra de atlas antiguo: la cola en cola de golondrina (muesca hacia dentro desde el centro de la cola).
  if (colaDeGolondrina) {
    const c = en(0);
    anillo.push([c.p[0] + c.d[0] * W * 0.55, c.p[1] + c.d[1] * W * 0.55]);
  }
  anillo.push(anillo[0]);
  return anillo.map(deMerc);
};

/** Punto a la fracción f (0–1) de una línea, con su rumbo (grados) y un desplazamiento lateral en km (+ = derecha). */
export const puntoEnLinea = (linea: LonLat[], f: number, lateralKm = 0): {en: LonLat; rumbo: number} => {
  const m = linea.map(aMerc);
  const tramos: number[] = [];
  let total = 0;
  for (let i = 0; i < m.length - 1; i++) {
    const d = Math.hypot(m[i + 1][0] - m[i][0], m[i + 1][1] - m[i][1]);
    tramos.push(d);
    total += d;
  }
  let objetivo = Math.min(1, Math.max(0, f)) * total;
  let i = 0;
  while (i < tramos.length - 1 && objetivo > tramos[i]) objetivo -= tramos[i++];
  const k = tramos[i] > 0 ? objetivo / tramos[i] : 0;
  const a = m[i];
  const b = m[Math.min(i + 1, m.length - 1)];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const largo = Math.hypot(dx, dy) || 1;
  let x = a[0] + dx * k;
  let y = a[1] + dy * k;
  if (lateralKm) {
    // En Mercator, 1 km en el suelo mide 1/(R·cos φ) radianes; a la derecha del rumbo = (dy, −dx).
    const cosLat = Math.cos(2 * Math.atan(Math.exp(y)) - Math.PI / 2);
    const s = lateralKm / (R * Math.max(0.05, cosLat));
    x += (dy / largo) * s;
    y += (-dx / largo) * s;
  }
  return {en: deMerc([x, y]), rumbo: (grad(Math.atan2(dx, dy)) + 360) % 360};
};

/**
 * Mezcla de dos escalas por escalones (`step` de MapLibre: color, corte, color, corte…) con el peso k (0 = a, 1 = b):
 * los cortes de las dos y, en cada tramo, el color de cada una mezclado. Las terrazas del mar del atlas pasan así al mar
 * temático con el fundido de la capa que entra (estilos.ts colorTerrazas), no de golpe en su primer fotograma.
 */
export const mezclaEscalones = (a: (string | number)[], b: (string | number)[], k: number): (string | number)[] => {
  const w = Math.max(0, Math.min(1, k));
  if (w <= 0) return a;
  if (w >= 1) return b;
  const color = (arr: (string | number)[], prof: number) => {
    let c = arr[0] as string;
    for (let i = 1; i + 1 < arr.length; i += 2) if (prof >= (arr[i] as number)) c = arr[i + 1] as string;
    return c;
  };
  const rgb = (h: string) => { const v = parseInt(h.replace('#', '').slice(0, 6), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const mezcla = (x: string, y: string) => {
    const [p, q] = [rgb(x), rgb(y)];
    return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * w).toString(16).padStart(2, '0')).join('');
  };
  const cortes = [...new Set([...a, ...b].filter((x): x is number => typeof x === 'number'))].sort((x, y) => x - y);
  const out: (string | number)[] = [mezcla(color(a, -Infinity), color(b, -Infinity))];
  for (const m of cortes) out.push(m, mezcla(color(a, m), color(b, m)));
  return out;
};
