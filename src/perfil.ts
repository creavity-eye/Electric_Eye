// Perfil del render (solo con ?perfil=1 en la página): cuánto se lleva cada paso de cada fotograma. Sin el parámetro
// no mide nada (una comprobación por llamada). Sirve para decidir con datos qué acelerar (scripts de rendimiento).
export const perfilActivo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('perfil');
const activo = perfilActivo;
const totales = new Map<string, {ms: number; n: number}>();

export const anotar = (clave: string, ms: number) => {
  if (!activo) return;
  const x = totales.get(clave) ?? {ms: 0, n: 0};
  x.ms += ms;
  x.n++;
  totales.set(clave, x);
};

export const medir = <T>(clave: string, f: () => T): T => {
  if (!activo) return f();
  const a = performance.now();
  try {
    return f();
  } finally {
    anotar(clave, performance.now() - a);
  }
};

export const medirAsync = async <T>(clave: string, f: () => Promise<T>): Promise<T> => {
  if (!activo) return f();
  const a = performance.now();
  try {
    return await f();
  } finally {
    anotar(clave, performance.now() - a);
  }
};

/**
 * Con el perfil activo, espera a que la GPU termine lo encargado hasta aquí (lee un píxel) y lo anota en `clave`. El
 * dibujo de WebGL y del lienzo 2D es diferido: sin esto todo su coste caía en la primera lectura (el control de calidad)
 * y parecía que lo caro era medir.
 */
export const sincronizar = (clave: string, c: HTMLCanvasElement) => {
  if (!activo) return;
  const a = performance.now();
  const gl = c.getContext('webgl2') ?? c.getContext('webgl');
  if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  else c.getContext('2d')?.getImageData(0, 0, 1, 1);
  anotar(clave, performance.now() - a);
};

/** Totales (ms y llamadas) por paso, y vacía la cuenta. */
export const leerPerfil = () => {
  const r = Object.fromEntries([...totales].map(([k, v]) => [k, {ms: Math.round(v.ms), n: v.n, medio: +(v.ms / v.n).toFixed(1)}]));
  totales.clear();
  return r;
};

if (activo) (window as unknown as {eePerfil?: typeof leerPerfil}).eePerfil = leerPerfil;

/**
 * ?renderClasico=1 (o globalThis.eeRenderClasico = true): la composición del render como antes del 12-11 (etalonaje de
 * foto por la CPU, desenfoque de profundidad y halation sobre el cuadro entero). Solo para la prueba de render rápido
 * (scripts/prueba-render-rapido.mjs), que exige la misma imagen y menos tiempo.
 */
export const renderClasico = () => (globalThis as unknown as {eeRenderClasico?: boolean}).eeRenderClasico === true ||
  (typeof location !== 'undefined' && new URLSearchParams(location.search).get('renderClasico') === '1');
