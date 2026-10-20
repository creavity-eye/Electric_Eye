// Personajes: búsqueda en el catálogo de líderes (public/data/personajes.json, scripts/personajes/catalogo.mjs) y los
// datos de su tarjeta (cargo, años de mandato, país, crédito de la foto). Sin dependencias: lo usan el conector
// (servidor/mcp.mjs: buscar_personaje, anadir_personaje, tipo «personaje» de anadir_elementos) y el editor (src/main.ts,
// herramienta «Personaje»), así que el editor y el chat ponen la misma tarjeta para la misma persona.

/** Sin acentos ni mayúsculas, para buscar «Lula», «lula da silva» o «Luiz Inácio» igual. */
export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

// Nombres por los que se conoce a un líder y que no están en su etiqueta de Wikidata («FDR», «Lula»).
const ALIAS = {
  fdr: 'Franklin D. Roosevelt', lula: 'Luiz Inácio Lula da Silva', jfk: 'John F. Kennedy', amlo: 'Andrés Manuel López Obrador',
  'mao tse tung': 'Mao Zedong', stalin: 'Iósif Stalin', 'de gaulle': 'Charles de Gaulle', bibi: 'Benjamin Netanyahu',
  churchill: 'Winston Churchill', thatcher: 'Margaret Thatcher', gorbachov: 'Mijaíl Gorbachov', jomeini: 'Ruhollah Jomeini',
};

/**
 * Busca líderes por nombre (todas las palabras, sin acentos), y opcionalmente por país (ISO-3) y año en el cargo.
 * Devuelve las personas del catálogo ordenadas: nombre exacto, luego las que empiezan así, luego con retrato libre.
 */
export const buscarPersonajes = (lista, consulta, {pais = null, anio = null, limite = 12} = {}) => {
  const q0 = normalizar(consulta);
  const q = normalizar(ALIAS[q0] ?? consulta);
  const palabras = q.split(' ').filter(Boolean);
  const iso = pais ? String(pais).toUpperCase() : null;
  const fuera = [];
  for (const p of lista) {
    const n = normalizar(p.nombre);
    if (palabras.length && !palabras.every((w) => n.split(' ').some((x) => x.startsWith(w)))) continue;
    if (iso && !p.cargos.some((c) => c.pais === iso)) continue;
    if (anio != null && !p.cargos.some((c) => (c.desde ?? -1e9) <= anio && (c.hasta ?? 1e9) >= anio)) continue;
    const puntos = (n === q ? 100 : 0) + (n.startsWith(q) ? 20 : 0) + (p.retrato ? 5 : 0) + Math.min(5, p.cargos.length);
    fuera.push({p, puntos});
  }
  return fuera.sort((a, b) => b.puntos - a.puntos).slice(0, limite).map((x) => x.p);
};

/** Primera letra en mayúscula («presidente de los Estados Unidos» → «Presidente de los Estados Unidos»). */
const capital = (s) => (s ? s[0].toLocaleUpperCase('es') + s.slice(1) : s);

/**
 * Cargo de la tarjeta: el que más años ocupó (en el país pedido, si se da). Wikidata etiqueta algunos cargos con su
 * nombre oficial largo; se deja tal cual (es el dato) y el que llama puede pasar uno más corto.
 */
export const cargoPrincipal = (p, pais = null) => {
  const iso = pais ? String(pais).toUpperCase() : null;
  const cs = p.cargos.filter((c) => !iso || c.pais === iso);
  const total = new Map();
  for (const c of cs.length ? cs : p.cargos) {
    const d = Math.max(0.5, (c.hasta ?? new Date().getFullYear()) - (c.desde ?? c.hasta ?? 0));
    total.set(c.cargo, (total.get(c.cargo) ?? 0) + d);
  }
  const [cargo] = [...total.entries()].sort((a, b) => b[1] - a[1])[0] ?? [''];
  return {cargo: capital(cargo), pais: (cs[0] ?? p.cargos[0])?.pais ?? null};
};

/**
 * Años en el cargo, con los mandatos seguidos unidos: «1940–1945 y 1951–1955», «2017–2021 y desde 2025», «1933–1945».
 * Si hay más de dos tramos, el primero y el último («1966–1977 … 1980–1984» se lee mal): «1966–1984 (4 mandatos)».
 */
export const aniosDeCargo = (p, cargo = null, pais = null) => {
  const iso = pais ? String(pais).toUpperCase() : null;
  const cn = cargo ? normalizar(cargo) : null;
  let cs = p.cargos.filter((c) => (!iso || c.pais === iso) && (!cn || normalizar(c.cargo) === cn));
  if (!cs.length) cs = p.cargos.filter((c) => !iso || c.pais === iso);
  if (!cs.length) cs = p.cargos;
  const tramos = [];
  for (const c of [...cs].sort((a, b) => (a.desde ?? a.hasta) - (b.desde ?? b.hasta))) {
    const d = c.desde ?? c.hasta;
    const h = c.hasta; // null: sigue en el cargo
    const u = tramos[tramos.length - 1];
    if (u && u.h !== null && d <= u.h + 1) u.h = h === null ? null : Math.max(u.h, h);
    else if (u && u.h === null) continue;
    else tramos.push({d, h});
  }
  const fmt = ({d, h}) => (h === null ? `desde ${d}` : d === h ? `${d}` : `${d}–${h}`);
  if (tramos.length <= 2) return tramos.map(fmt).join(' y ');
  const u = tramos[tramos.length - 1];
  return `${tramos[0].d}–${u.h ?? 'hoy'} (${tramos.length} mandatos)`;
};

/** Línea de crédito de la foto para la línea de fuente: «Foto de Lula: Ricardo Stuckert/PR (CC BY 2.0), Wikimedia Commons». */
export const creditoFoto = (p) => (p?.retrato
  ? `Foto de ${p.nombre}: ${p.retrato.autor || 'autor en Wikimedia Commons'} (${p.retrato.licencia}), Wikimedia Commons` : '');

/** Miniatura de Commons del ancho pedido (los anchos estándar de Wikimedia: 330, 500, 960). */
export const urlRetrato = (p, ancho = 500) => (p?.retrato?.url ? p.retrato.url.replace(/\/\d+px-/, `/${ancho}px-`) : null);

/** Datos de la tarjeta de un personaje del catálogo (sin la foto, que se descarga aparte). */
export const datosTarjeta = (p, {pais = null, cargo = null, anios = null} = {}) => {
  const c = cargoPrincipal(p, pais);
  const iso = (pais ? String(pais).toUpperCase() : null) ?? c.pais;
  const cargoFinal = cargo ? String(cargo) : c.cargo;
  return {persona: p.nombre, qid: p.qid, cargo: cargoFinal, anios: anios ? String(anios) : aniosDeCargo(p, cargo ? null : c.cargo, iso),
    pais: iso, credito: creditoFoto(p), retrato: p.retrato ?? null};
};
