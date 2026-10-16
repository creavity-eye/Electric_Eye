// Catálogo de piezas 3D para el servidor (MCP y chat): lee servidor/catalogo3d.json, la copia que
// scripts/generar-catalogo3d.mjs genera desde src/catalogo3d.ts (la misma fuente que el editor y el render). Si la
// copia es más vieja que las fuentes la regenera al cargar; si no puede, sigue con la que hay y lo dice por stderr
// (stdout es del protocolo MCP).
import {execFileSync} from 'node:child_process';
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const JSON_CATALOGO = join(RAIZ, 'servidor', 'catalogo3d.json');
const GENERADOR = join(RAIZ, 'scripts', 'generar-catalogo3d.mjs');
/** Fuentes del catálogo: src/catalogo3d.ts y los módulos de piezas que importa. */
const FUENTES = /^(catalogo3d|hitos-registro|armas-.*|monumentos-.*|modelos-civiles-.*|modelos-nuevos|modelos-reales|kit-urbano)\.ts$/;

const vieja = () => {
  if (!existsSync(JSON_CATALOGO)) return true;
  const t = statSync(JSON_CATALOGO).mtimeMs;
  try {
    return readdirSync(join(RAIZ, 'src')).filter((f) => FUENTES.test(f)).some((f) => statSync(join(RAIZ, 'src', f)).mtimeMs > t + 1000);
  } catch {
    return false; // instalación sin src/: vale la copia
  }
};

const cargar = () => {
  if (vieja() && existsSync(GENERADOR)) {
    try {
      execFileSync(process.execPath, [GENERADOR], {cwd: RAIZ, stdio: ['ignore', 'ignore', 'pipe'], timeout: 60000});
    } catch (e) {
      console.error(`[catálogo 3D] no se pudo regenerar servidor/catalogo3d.json (${String(e.stderr ?? e.message).trim().slice(0, 300)}); uso la copia que hay.`);
    }
  }
  try {
    return JSON.parse(readFileSync(JSON_CATALOGO, 'utf8'));
  } catch (e) {
    console.error(`[catálogo 3D] sin servidor/catalogo3d.json (${e.message}): ejecuta node scripts/generar-catalogo3d.mjs`);
    return {piezas: [], indice: {}, paises: {}, legado: {}};
  }
};

const C = cargar();
export const PIEZAS = C.piezas;
const POR_CLAVE = new Map(PIEZAS.map((p) => [p.clave, p]));
const LEGADO = C.legado ?? {};

const sinAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** Igual que normalizarNombre de src/catalogo3d.ts: sin acentos, minúsculas, solo letras y cifras. */
export const normalizarNombre = (s) => sinAcentos(s).replace(/[^\p{L}\p{N}]/gu, '');

export const piezaPorClave = (clave) => POR_CLAVE.get(clave);

/**
 * Pieza para un nombre cualquiera, con el mismo orden que modeloPara (src/modelos3d.ts): clave exacta, nombres de
 * siempre (legado), y clave, nombre o sinónimo del catálogo. Devuelve {pieza} o {sinModelo: true} para un nombre que a
 * propósito no tiene 3D (soldado), o null si no existe.
 */
export const resolverModelo = (nombre) => {
  if (nombre == null || nombre === '') return null;
  const s = String(nombre);
  if (POR_CLAVE.has(s)) return {pieza: POR_CLAVE.get(s)};
  const legado = LEGADO[s] ?? LEGADO[s.replace(/️/g, '')] ?? LEGADO[sinAcentos(s)];
  if (legado === '') return {sinModelo: true};
  if (legado && POR_CLAVE.has(legado)) return {pieza: POR_CLAVE.get(legado)};
  if (legado === undefined) {
    const c = C.indice[normalizarNombre(s)];
    if (c && POR_CLAVE.has(c)) return {pieza: POR_CLAVE.get(c)};
  }
  return null;
};

const INDICE_PAIS = new Map(Object.entries(C.paises ?? {}).flatMap(([iso, ns]) => [iso, ...ns].map((n) => [normalizarNombre(n), iso])));
export const resolverPaisCatalogo = (s) => (s ? INDICE_PAIS.get(normalizarNombre(s)) ?? null : null);

/** Búsqueda como buscarPiezas de src/catalogo3d.ts: texto libre (nombre, sinónimo, tipo, país), país, tipo y familia. */
export const buscarModelos = ({texto, pais, tipo, familia} = {}) => {
  const iso = pais ? (/^[A-Za-z]{3}$/.test(pais) ? pais.toUpperCase() : resolverPaisCatalogo(pais)) : null;
  const t = tipo ? normalizarNombre(tipo) : null;
  let lista = PIEZAS.filter((p) => (!familia || p.familia === familia) && (!iso || p.paises.includes(iso) || p.origen === iso)
    && (!t || normalizarNombre(p.tipo) === t || normalizarNombre(p.grupo).includes(t)));
  const q = String(texto ?? '').trim();
  if (!q) return lista;
  const exacta = resolverModelo(q)?.pieza?.clave;
  const palabras = q.split(/[\s,;]+/).map(normalizarNombre).filter(Boolean);
  const puntos = new Map();
  for (const p of lista) {
    const isos = [...new Set([...(p.origen ? [p.origen] : []), ...p.paises])];
    const textos = [p.clave, p.nombre, p.tipo, p.grupo, ...p.sinonimos, ...(p.ciudad ? [p.ciudad] : []),
      ...isos.flatMap((i) => [i, ...(C.paises?.[i] ?? [])])].map(normalizarNombre);
    let s = p.clave === exacta ? 100 : 0;
    let todas = true;
    for (const w of palabras) {
      const m = textos.some((x) => x === w) ? 10 : textos.some((x) => x.startsWith(w)) ? 6 : w.length >= 5 && textos.some((x) => x.includes(w)) ? 3 : 0;
      if (!m) {
        todas = false;
        break;
      }
      s += m;
    }
    if (!todas && p.clave !== exacta) continue;
    if (s > 0) puntos.set(p, s + (p.generica ? 0 : 1));
  }
  lista = [...puntos.keys()].sort((a, b) => puntos.get(b) - puntos.get(a));
  return lista;
};

/** Ficha corta de una pieza para la respuesta de una herramienta. */
export const fichaCorta = (p) => ({clave: p.clave, nombre: p.nombre, familia: p.familia, tipo: p.tipo,
  ...(p.origen ? {origen: p.origen} : {}), ...(p.paises.length ? {paises: p.paises} : {}), ...(p.metros ? {metros: p.metros} : {}),
  tam: p.tam, ...(p.vuela ? {vuela: true} : {}), ...(p.naval ? {naval: true} : {}), ...(p.pintura ? {pintura: 'del país'} : {}),
  ...(p.generica ? {generica: 'color del bando'} : {}), ...(p.en ? {en: p.en, ciudad: p.ciudad} : {}), ...(p.nota ? {nota: p.nota} : {})});

const distancia = (a, b) => {
  const d = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
};
/** Piezas parecidas a un nombre que no existe: por búsqueda y, si no sale nada, por erratas (≤ 2 letras de distancia). */
export const parecidasA = (nombre, max = 6) => {
  const porTexto = buscarModelos({texto: nombre});
  if (porTexto.length) return porTexto.slice(0, max);
  // El nombre entero y cada palabra por separado («F-36 Raptor» → «f36» ≈ «f35»).
  const formas = [...new Set([nombre, ...String(nombre).split(/\s+/)].map(normalizarNombre).filter((x) => x.length >= 2))];
  const mejores = new Map();
  for (const n of formas) {
    const tope = n.length <= 4 ? 1 : 2;
    for (const [nom, clave] of Object.entries(C.indice)) {
      const d = distancia(n, nom);
      if (d <= tope && (mejores.get(clave) ?? 99) > d) mejores.set(clave, d);
    }
  }
  return [...mejores].sort((a, b) => a[1] - b[1]).slice(0, max).map(([c]) => POR_CLAVE.get(c));
};

/**
 * Valida un nombre de modelo: devuelve la pieza o lanza un error claro con las piezas parecidas (nunca falla en
 * silencio: un nombre que no existe se vería como una figura plana o no se vería).
 */
export const exigirModelo = (nombre, campo = 'modelo') => {
  const r = resolverModelo(nombre);
  if (r?.pieza) return r.pieza;
  if (r?.sinModelo) throw new Error(`"${nombre}" no tiene modelo 3D (es una ficha). Usa forma hexagono o elige una pieza con buscar_modelos_3d.`);
  const parecidas = parecidasA(nombre);
  const sugerencia = parecidas.length ? parecidas.map((p) => `${p.clave} (${p.nombre})`).join(', ')
    : 'ninguna parecida; busca con buscar_modelos_3d({texto, pais, tipo})';
  throw new Error(`El modelo 3D "${nombre}" (${campo}) no existe en el catálogo. Parecidas: ${sugerencia}.`);
};

/** Aviso si el país no usa la pieza (un portaaviones solo si ese país lo tiene). */
export const avisoPais = (p, iso) => {
  if (!iso || !p.paises?.length || p.paises.includes(iso) || p.origen === iso) return null;
  return `${p.nombre}: ${iso} no figura entre sus usuarios (${p.paises.join(', ')}). Fiel a la realidad: usa una pieza que ese país tenga ` +
    `(buscar_modelos_3d({pais: "${iso}"})).`;
};

/** Resumen por familia y tipo, para la descripción de la herramienta. */
export const resumenCatalogo = () => {
  const n = (f) => PIEZAS.filter(f).length;
  return `${PIEZAS.length} piezas: ${n((p) => p.familia === 'militar')} militares (aviones, helicópteros, blindados, buques, ` +
    `submarinos, misiles, defensa antiaérea, lanzadores, drones), ${n((p) => p.familia === 'civil')} civiles y ` +
    `${n((p) => p.familia === 'monumento')} monumentos`;
};
