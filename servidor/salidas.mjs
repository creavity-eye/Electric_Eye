// Carpeta de salidas efectiva (vídeos, PNG, proyectos, «Revisión», lotes). Sin dependencias del servidor: se prueba
// sola (scripts/prueba-salidas.mjs) inyectando plataforma, disco D, config y escritura.
//
// Regla: D tiene prioridad SIEMPRE en Windows. Orden:
//   1. EE_SALIDAS o "salidas" del config, si apuntan a una carpeta EXPLÍCITA en otro sitio (otro disco u otra ruta).
//   2. D:\Electric Eye (Carpeta Madre)\Salidas (Windows). Una carpeta local en el config/EE_SALIDAS (./salidas,
//      C:\electric-eye\salidas, en cualquier forma o mayúsculas) NO tapa D: se trata como «sin elegir».
//   3. La carpeta local (C:\electric-eye\salidas = ./salidas) si D no existe o no deja escribir, con aviso.
//   4. Una carpeta temporal si ni la local se deja escribir.
// Se recalcula en CADA guardado: si D falla se cae a la local; cuando D vuelve, se vuelve a usar sola.
import {accessSync, constants, existsSync, mkdirSync} from 'node:fs';
import {posix, win32} from 'node:path';

export const CARPETA_D = 'D:\\Electric Eye (Carpeta Madre)\\Salidas';
export const ANTIGUA_D = 'D:\\ElectricEye\\salidas';
export const LOCAL_WINDOWS = 'C:\\electric-eye\\salidas';
const REINTENTO_MS = 15000;

const probarReal = (dir) => {
  try {
    mkdirSync(dir, {recursive: true});
    accessSync(dir, constants.W_OK);
    return null;
  } catch (e) {
    return String(e?.code ?? e?.message ?? e);
  }
};

/**
 * @param {object} o
 * @param {string} o.raiz carpeta de Electric Eye (./salidas cuelga de aquí)
 * @param {string} o.local carpeta local de respaldo
 * @param {string} o.temporal último recurso
 * @param {string} [o.plataforma] process.platform
 * @param {() => boolean} [o.existeD] ¿está el disco D? (EE_SIMULAR_D=si|no lo fuerza)
 * @param {() => {salidas?: string}} [o.leerConfig]
 * @param {Record<string, string|undefined>} [o.entorno] process.env
 * @param {(dir: string) => string|null} [o.probar] null si se puede escribir; si no, el motivo
 * @param {() => number} [o.ahora]
 * @param {(texto: string) => void} [o.log]
 */
export const crearSalidas = (o) => {
  const plataforma = o.plataforma ?? process.platform;
  const entorno = o.entorno ?? process.env;
  const p = plataforma === 'win32' ? win32 : posix;
  const existeD = o.existeD ?? (() => {
    const s = String(entorno.EE_SIMULAR_D ?? '').toLowerCase();
    if (s) return s === 'si' || s === 'sí' || s === '1';
    return existsSync('D:\\');
  });
  const probar = o.probar ?? probarReal;
  const ahora = o.ahora ?? Date.now;
  const log = o.log ?? ((t) => console.log(`  ${t}`));
  const leerConfig = o.leerConfig ?? (() => ({}));

  const norm = (r) => p.resolve(o.raiz, r).replace(/[\\/]+$/, '').toLowerCase();
  const locales = new Set([o.local, p.join(o.raiz, 'salidas'), LOCAL_WINDOWS].map(norm));
  /** ¿Es la carpeta local de C (en cualquier forma)? Esa no tapa a D. */
  const esLocal = (r) => locales.has(norm(r));

  /** Carpeta elegida explícitamente (EE_SALIDAS o config) que sustituye a D; null si no hay o es la local. */
  const explicita = () => {
    const pedida = entorno.EE_SALIDAS || leerConfig()?.salidas;
    if (!pedida || typeof pedida !== 'string') return null;
    if (norm(pedida) === ANTIGUA_D.toLowerCase()) return null; // la antigua por defecto pasa a ser la de D
    if (plataforma === 'win32' && esLocal(pedida)) return null; // la local no tapa a D
    return p.resolve(o.raiz, pedida);
  };
  /** Carpeta preferida ahora mismo (antes de probar si se puede escribir). */
  const preferida = () => explicita() ?? (plataforma === 'win32' ? CARPETA_D : o.local);

  const malas = new Map();
  let aviso = null;
  let cache = null;

  const ruta = () => {
    if (cache && ahora() < cache.hasta) return cache.valor;
    const pref = preferida();
    const candidatas = [...new Set([pref, o.local, o.temporal])];
    let elegida = null;
    let motivo = null;
    for (const dir of candidatas) {
      const mala = malas.get(dir);
      let fallo = mala && mala.hasta > ahora() ? mala.motivo : null;
      if (!fallo && dir === CARPETA_D && !existeD()) fallo = 'no hay disco D';
      if (!fallo) fallo = probar(dir);
      if (!fallo) {
        elegida = dir;
        break;
      }
      if (!(mala && mala.hasta > ahora()) && fallo !== 'no hay disco D') malas.set(dir, {hasta: ahora() + REINTENTO_MS, motivo: fallo});
      motivo ??= fallo;
    }
    elegida ??= o.local;
    if (elegida !== pref) {
      const texto = `No puedo escribir en ${pref} (${motivo ?? 'sin acceso'}). Guardo en ${elegida} hasta que vuelva; luego se usa sola otra vez.`;
      if (aviso?.texto !== texto) log(`⚠ ${texto}`);
      aviso = {texto, preferida: pref, usando: elegida, motivo, desde: aviso?.desde ?? new Date(ahora()).toISOString()};
    } else if (aviso) {
      log(`${pref} responde otra vez: vuelvo a guardar ahí.`);
      aviso = null;
    }
    cache = {valor: elegida, hasta: ahora() + 2000};
    return elegida;
  };

  return {
    ruta,
    preferida,
    esLocal,
    aviso: () => (ruta(), aviso),
    /** Estado para el indicador del editor, la consola y el chat. */
    estado: () => {
      const usando = ruta();
      const dNoDisponible = plataforma === 'win32' && preferida() === CARPETA_D && usando !== CARPETA_D;
      return {usando, preferida: preferida(), dNoDisponible, aviso,
        texto: dNoDisponible ? `D no disponible: guardando en ${usando}` : `Guardando en: ${usando}`};
    },
    /** Un guardado falló en dir: la siguiente llamada cae a la siguiente carpeta. */
    marcarFallo: (dir, e) => {
      malas.set(dir, {hasta: ahora() + REINTENTO_MS, motivo: String(e?.code ?? e?.message ?? e)});
      cache = null;
      log(`⚠ Falló la escritura en ${dir} (${e?.code ?? e?.message ?? e}).`);
    },
    /** Olvida fallos y caché (tras cambiar la carpeta en el config). */
    reiniciar: (dir) => {
      if (dir) malas.delete(dir);
      cache = null;
    },
  };
};
