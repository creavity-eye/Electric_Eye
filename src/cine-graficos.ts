// Gráficos de cine (directives/estilo-cine-realista.md, reglas 9, 10 y 12; referente referencias/videos/us-space-force):
// títulos de paso numerados («PASO 1 · VIGILANCIA» / «STEP 1 · SURVEILLANCE»), rótulos con línea guía en codo y punto
// en el extremo, y cifras con doble unidad según el idioma. Funciones puras (sin DOM): las usan src/overlay.ts (pintado),
// el conector (servidor/mcp.mjs) y las pruebas (scripts/prueba-cine-graficos.mjs, con --experimental-strip-types).

export type Idioma = 'es' | 'en';
export type Etapa = 'paso' | 'fase';

/** Palabra del título de paso en cada idioma (el referente: «STEP 1», «PHASE 2»). */
export const PALABRA_ETAPA: Record<Idioma, Record<Etapa, string>> = {
  es: {paso: 'PASO', fase: 'FASE'},
  en: {paso: 'STEP', fase: 'PHASE'},
};

/** Medidas del título de paso, en fracción del alto del cuadro (ficha del referente: 7 % y 3,5 %), y su animación (s). */
export const TITULO_PASO = {cabeza: 0.075, sub: 0.04, entra: 0.45, sale: 0.35, linea: 0.5} as const;

type TituloLike = {id: string; tipo: string; lectura?: string; etapa?: Etapa; numero?: number; desde: number; oculto?: boolean};

/** ¿Es un título de paso/fase? */
export const esTituloPaso = (e: {tipo: string; lectura?: string}) => e.tipo === 'titulo' && e.lectura === 'paso';

/**
 * Número automático de un título de paso: su orden (por `desde`) entre los títulos de paso visibles de la misma etapa;
 * `numero` en el elemento manda. Así «PASO 1, 2, 3…» sigue la secuencia aunque se añadan o muevan pasos.
 */
export const numeroPaso = (e: TituloLike, elementos: readonly {tipo: string}[]): number => {
  if (Number.isFinite(e.numero) && (e.numero as number) > 0) return Math.round(e.numero as number);
  const etapa = e.etapa ?? 'paso';
  const lista = (elementos as TituloLike[]).filter((x) => esTituloPaso(x) && !x.oculto && (x.etapa ?? 'paso') === etapa)
    .sort((a, b) => a.desde - b.desde || a.id.localeCompare(b.id));
  const i = lista.findIndex((x) => x.id === e.id);
  return i < 0 ? 1 : i + 1;
};

/** Cabeza del título de paso: «PASO 2» / «STEP 2». */
export const cabezaPaso = (e: TituloLike, elementos: readonly {tipo: string}[], idioma: Idioma) =>
  `${PALABRA_ETAPA[idioma][e.etapa ?? 'paso']} ${numeroPaso(e, elementos)}`;

// ── Cifras con doble unidad ──────────────────────────────────────────────────────────────────────────────────────────

/** Unidad métrica → imperial (factor exacto: NIST SP 811). */
export const UNIDADES: Record<string, {otra: string; factor: number}> = {
  'km/h': {otra: 'mph', factor: 0.621371192},
  'km/s': {otra: 'mph', factor: 2236.93629},
  'm/s': {otra: 'ft/s', factor: 3.2808399},
  km: {otra: 'mi', factor: 0.621371192},
  m: {otra: 'ft', factor: 3.2808399},
  t: {otra: 'lb', factor: 2204.62262},
  kg: {otra: 'lb', factor: 2.20462262},
  'km²': {otra: 'mi²', factor: 0.386102159},
};
export const UNIDADES_DOBLES = Object.keys(UNIDADES);

/**
 * Cifras significativas con que la fuente da el valor: «28 000» → 2, «1 450» → 3, «6,0» (1 decimal) → 2, «121» → 3.
 * Mínimo 2 (con 1 cifra, «10 km/s», la conversión diría «20 000 mph»; el referente escribe 22,000 MPH).
 */
export const cifrasSignificativas = (valor: number, decimales = 0) => {
  const t = Math.abs(valor).toFixed(Math.max(0, decimales)).replace('.', '').replace(/^0+/, '');
  const sig = decimales > 0 ? t.length : t.replace(/0+$/, '').length;
  return Math.max(2, sig || 1);
};
/** Redondea a n cifras significativas. */
export const redondearSig = (v: number, n: number) => {
  if (!v) return 0;
  const k = 10 ** (Math.floor(Math.log10(Math.abs(v))) - (n - 1));
  return +(Math.round(v / k) * k).toFixed(Math.max(0, -Math.floor(Math.log10(k))));
};

/** Formato de número por idioma: 22 000 / 6,0 (es) y 22,000 / 6.0 (en). Espacio fino de miles en español (RAE). */
export const formatoNumero = (v: number, idioma: Idioma, decimales = 0) => {
  const s = new Intl.NumberFormat(idioma === 'en' ? 'en-US' : 'es-ES', {minimumFractionDigits: decimales, maximumFractionDigits: decimales,
    useGrouping: true}).format(v);
  // es-ES no agrupa los números de 4 cifras; la norma (RAE y SI) usa espacio duro para miles a partir de 10 000 y en
  // tablas también de 1 000: aquí siempre, para que «1 600 km» y «16 000 km» se lean igual.
  if (idioma === 'en') return s;
  const [ent, dec] = s.split(',');
  const limpio = ent.replace(/\./g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec != null ? `${limpio},${dec}` : limpio;
};

export type DobleUnidad = {principal: {valor: number; unidad: string}; secundaria: {valor: number; unidad: string}; texto: string};

/**
 * Cifra con doble unidad: en español manda la métrica («27 000 km/h · 16 800 mph»), en inglés la imperial
 * («16,800 mph · 27,000 km/h»), como hace el referente para su público. `valor` siempre en la unidad métrica (la de la
 * fuente). La secundaria va a 3 cifras significativas. Sin unidad conocida, devuelve null.
 */
export const dobleUnidad = (valor: number, unidad: string, idioma: Idioma, decimales = 0, otro?: number): DobleUnidad | null => {
  const u = UNIDADES[unidad];
  if (!u || !Number.isFinite(valor)) return null;
  const metrica = {valor, unidad};
  // La otra medida: la de la fuente si la da (NASA: ≈ 17 500 mph); si no, la conversión exacta redondeada con la misma
  // precisión que el valor de la fuente (no a 3 cifras a ciegas).
  const imperial = {valor: otro != null && Number.isFinite(otro) ? otro : redondearSig(valor * u.factor, cifrasSignificativas(valor, decimales)), unidad: u.otra};
  const [principal, secundaria] = idioma === 'en' ? [imperial, metrica] : [metrica, imperial];
  const di = Number.isInteger(imperial.valor) ? 0 : 1;
  const f = (x: {valor: number; unidad: string}, d: number) => `${formatoNumero(x.valor, idioma, d)} ${x.unidad}`;
  return {principal, secundaria, texto: `${f(principal, principal === imperial ? di : decimales)} · ${f(secundaria, secundaria === imperial ? di : decimales)}`};
};

/**
 * Decimales de la cifra grande con doble unidad: los del valor FINAL (no los del valor que cuenta). Mientras la cifra
 * crece, el valor imperial intermedio no es entero y salía con un decimal («17,327.7 mph»), más ancho que la tarjeta
 * (reel Necoclí → ISS en inglés, 12-11, t = 39 s).
 */
export const decimalesCifra = (valorFinal: number, unidad: string, idioma: Idioma, decimales = 0, otro?: number) => {
  const d = dobleUnidad(valorFinal, unidad, idioma, decimales, otro);
  if (!d) return decimales;
  return d.principal.unidad === unidad ? decimales : Number.isInteger(d.principal.valor) ? 0 : 1;
};

// ── Rótulo con línea guía en codo ────────────────────────────────────────────────────────────────────────────────────

export type Caja = [number, number, number, number];
export type Guia = {
  /** Caja del texto (px del lienzo). */
  caja: Caja;
  /** Punto del objeto (extremo con el punto), codo y extremo horizontal bajo el texto. */
  punto: [number, number];
  codo: [number, number];
  fin: [number, number];
  /** Cuadrante elegido: +1/−1 en x (derecha/izquierda) y en y (abajo/arriba). */
  lado: [number, number];
  /** Largo de la diagonal elegido (px de 1080) y si sale del propio punto (no del borde de la caja del objeto). */
  largo?: number;
  desdeBase?: boolean;
  /** Sentido de la horizontal (+1 hacia la derecha del codo, −1 a la izquierda). */
  hx?: number;
};

const chocan = (a: Caja, b: Caja, m = 0) => a[0] < b[2] + m && a[2] + m > b[0] && a[1] < b[3] + m && a[3] + m > b[1];
const dentroDe = (a: Caja, z: Caja) => a[0] >= z[0] && a[1] >= z[1] && a[2] <= z[2] && a[3] <= z[3];

/**
 * Coloca un rótulo con línea guía en codo (referente: «BOUNTY HUNTER»): del punto sobre el objeto sale una diagonal a
 * 45° hasta el codo y una horizontal bajo el texto. Prueba los 4 cuadrantes y 3 largos de diagonal; gana el primero que
 * cabe en la zona segura, no toca la caja del objeto (nunca tapa la pieza) ni los obstáculos (otros rótulos, título,
 * cifras). Preferencia: arriba y hacia el lado del cuadro con más sitio. null si no cabe en ningún sitio.
 */
/** ¿El segmento a→b pasa por la caja o (muestreado cada ~4 px)? La línea guía no cruza placas ni textos. */
export const segmentoCruza = (a: readonly [number, number], b: readonly [number, number], o: Caja) => {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n;
    if (x > o[0] && x < o[2] && y > o[1] && y < o[3]) return true;
  }
  return false;
};

export const colocarGuia = (punto: [number, number], objeto: Caja, ancho: number, alto: number, zona: Caja,
  obstaculos: readonly Caja[], u: number,
  opc: {preferido?: [number, number]; largo?: number; desdeBase?: boolean; hx?: number; solo?: boolean; libre?: (c: Caja) => boolean} = {}): Guia | null => {
  const cx = (zona[0] + zona[2]) / 2;
  const ladosX = punto[0] <= cx ? [1, -1] : [-1, 1];
  // Cuadrantes en orden: el del fotograma anterior primero (el rótulo no salta de lado mientras la cámara se mueve).
  // `solo`: únicamente el preferido (22-12, reel de ataque 9:16 t13 → t14: «Arrow 3» saltaba de arriba a la derecha a abajo a
  // la izquierda, 573 px, porque con el preferido sin sitio a 70 px probaba los otros cuadrantes antes que el preferido a 110).
  const cuadrantes: [number, number][] = [-1, 1].flatMap((ly) => ladosX.map((lx) => [lx, ly] as [number, number]))
    .filter((q) => !opc.solo || !opc.preferido || (q[0] === opc.preferido[0] && q[1] === opc.preferido[1]));
  if (opc.preferido) cuadrantes.sort((a, b) => Number(b[0] === opc.preferido![0] && b[1] === opc.preferido![1]) - Number(a[0] === opc.preferido![0] && a[1] === opc.preferido![1]));
  const margen = 10 * u;
  const dentro = (q: readonly [number, number], o: Caja) => q[0] > o[0] && q[0] < o[2] && q[1] > o[1] && q[1] < o[3];
  // Largos de la diagonal: con el anterior primero, el rótulo tampoco se desliza por ella de un fotograma a otro.
  const LARGOS = [70, 110, 160, 220, 320, 450, 600];
  const largos = opc.largo != null && LARGOS.includes(opc.largo) ? [opc.largo, ...LARGOS.filter((l) => l !== opc.largo)] : LARGOS;
  // Primero la diagonal desde el borde de la caja del objeto; si no cabe (9:16 estrecho, Necoclí: el cohete arriba y la
  // telemetría abajo), desde el propio punto hacia un lado y arriba, por el hueco junto a la base del objeto.
  // Con `hx`, primero con la horizontal hacia el mismo lado en todos los largos (darle la vuelta mueve el texto su ancho).
  for (const mismoHx of opc.hx ? [true, false] : [false]) for (const desdeBase of opc.desdeBase ? [true, false] : [false, true]) for (const largo of largos) {
    for (const [lx, ly] of cuadrantes) {
      if (desdeBase && ly > 0) continue;
      // La diagonal sale del borde de la caja del objeto en ese cuadrante (no del centro: así no lo cruza entero).
      const bx = desdeBase ? punto[0] : lx > 0 ? Math.max(punto[0], objeto[2]) : Math.min(punto[0], objeto[0]);
      const by = desdeBase ? punto[1] : ly < 0 ? Math.min(punto[1], objeto[1]) : Math.max(punto[1], objeto[3]);
      const d = largo * u;
      const codo: [number, number] = [bx + lx * d * 0.7, by + ly * d * 0.7];
      // La horizontal sigue hacia fuera; si el texto no cabe (9:16 estrecho), vuelve por encima/debajo del objeto.
      for (const hx of [lx, -lx]) {
        if (mismoHx && hx !== opc.hx) continue;
        const fin: [number, number] = [codo[0] + hx * ancho, codo[1]];
        const x0 = Math.min(codo[0], fin[0]);
        // Texto encima de la horizontal (sobre la línea, como el referente).
        const caja: Caja = [x0, codo[1] - alto - 4 * u, x0 + ancho, codo[1] - 4 * u];
        if (!dentroDe(caja, zona)) continue;
        if (chocan(caja, objeto, margen)) continue;
        if (obstaculos.some((o) => chocan(caja, o, margen))) continue;
        // Ni la diagonal ni la horizontal cruzan una placa, la leyenda u otro texto (Necoclí 9:16: la guía de la
        // plataforma atravesaba la telemetría de la nave).
        if (obstaculos.some((o) => !dentro(punto, o) && (segmentoCruza(punto, codo, o) || segmentoCruza(codo, fin, o)))) continue;
        if (opc.libre && !opc.libre(caja)) continue;
        return {caja, punto, codo, fin, lado: [lx, ly], largo, desdeBase, hx};
      }
    }
  }
  return null;
};
