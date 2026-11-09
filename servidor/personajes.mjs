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
export const cargoPrincipal = (p, pais = null, anio = null) => {
  const iso = pais ? String(pais).toUpperCase() : null;
  let cs = p.cargos.filter((c) => !iso || c.pais === iso);
  // Con año (una tarjeta de Yalta, 1945): el cargo que tenía ese año, no el que más años ocupó (Stalin en 1945 presidía el
  // Consejo de Comisarios del Pueblo; su secretaría general acaba en 1934 en Wikidata).
  if (anio != null) {
    const ese = cs.filter((c) => (c.desde ?? c.hasta) <= anio && (c.hasta ?? Infinity) >= anio);
    if (ese.length) cs = ese;
  }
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

/**
 * Autor de Commons listo para un crédito en cualquier idioma. Las fotos subidas desde Flickr llevan el autor como
 * «Cuenta from Lugar» («Palácio do Planalto from Brasilia, Brasil»), a veces con «. cropped by X»: ese añadido en inglés
 * no es el nombre del autor y mezclaba idiomas en un vídeo en español. Se queda la cuenta; los textos de relleno de
 * Commons («This image has been extracted from another file») no son un autor y dan ''.
 */
export const autorCommons = (autor) => {
  const s = String(autor ?? '').trim();
  if (/^this (image|file) (has been|was) /i.test(s)) return '';
  return s.replace(/\.?\s*cropped by .+$/i, '').replace(/\s+from\s+.+$/i, '').trim();
};
/** Línea de crédito de la foto para la línea de fuente: «Foto de Lula: Ricardo Stuckert/PR (CC BY 2.0), Wikimedia Commons». */
export const creditoFoto = (p) => (p?.retrato
  ? `Foto de ${p.nombre}: ${autorCommons(p.retrato.autor) || 'autor en Wikimedia Commons'} (${licenciaEs(p.retrato.licencia)}), Wikimedia Commons` : '');
/** Créditos «Foto de N: autor (licencia)» ya guardados en una línea de fuente, con el autor limpio (autorCommons). */
export const limpiarCreditosFoto = (fuente) => String(fuente ?? '').replace(/((?:Foto de|Photo of) [^:·]+?: )([^·]*?)( \([^()·]*\))/g,
  (_m, a, autor, b) => `${a}${autorCommons(autor) || (a.startsWith('Photo') ? 'author on Wikimedia Commons' : 'autor en Wikimedia Commons')}${b}`);
/** Licencia en español para la línea de fuente («Public domain» de Commons → «dominio público»; las CC no se traducen). */
export function licenciaEs(l) { return /^public domain$/i.test(String(l ?? '').trim()) ? 'dominio público' : l; }

/** Miniatura de Commons del ancho pedido (los anchos estándar de Wikimedia: 330, 500, 960). */
export const urlRetrato = (p, ancho = 500) => (p?.retrato?.url ? p.retrato.url.replace(/\/\d+px-/, `/${ancho}px-`) : null);

/** Datos de la tarjeta de un personaje del catálogo (sin la foto, que se descarga aparte). */
export const datosTarjeta = (p, {pais = null, cargo = null, anios = null, anio = null} = {}) => {
  const c = cargoPrincipal(p, pais, anio);
  const iso = (pais ? String(pais).toUpperCase() : null) ?? c.pais;
  const cargoFinal = cargo ? String(cargo) : c.cargo;
  return {persona: p.nombre, qid: p.qid, cargo: cargoFinal, anios: anios ? String(anios) : aniosDeCargo(p, cargo ? null : c.cargo, iso),
    pais: iso, credito: creditoFoto(p), retrato: p.retrato ?? null};
};

// ── Inglés (opciones.idioma 'en') ────────────────────────────────────────────────────
// Cargos del catálogo con su forma inglesa estándar (la que usan el propio cargo en Wikidata y las webs oficiales:
// «President of the United States», «Prime Minister of the United Kingdom», «General Secretary of the CPSU»…).
// Clave: el cargo normalizado (sin acentos ni mayúsculas), así vale el de la ficha y el que se escribe a mano.
const CARGOS_EN_LISTA = [
  ['Canciller federal de Alemania', 'Chancellor of Germany'],
  ['Emperador de Austria', 'Emperor of Austria'],
  ['Emperador de toda Rusia', 'Emperor of All Russia'],
  ['Jefe del Estado español', 'Head of State of Spain'],
  ['Líder Supremo de Irán', 'Supreme Leader of Iran'],
  ['Líder supremo de Corea del Norte', 'Supreme Leader of North Korea'],
  ['Premier de Corea del Norte', 'Premier of North Korea'],
  ['Presidente de Alemania Oriental', 'President of East Germany'],
  ['Presidente de Brasil', 'President of Brazil'],
  ['Presidente de Colombia', 'President of Colombia'],
  ['Presidente de Cuba', 'President of Cuba'],
  ['Presidente de Etiopía', 'President of Ethiopia'],
  ['Presidente de Irak', 'President of Iraq'],
  ['Presidente de Irán', 'President of Iran'],
  ['Presidente de Rusia', 'President of Russia'],
  ['Presidente de Sudáfrica', 'President of South Africa'],
  ['Presidente de la Republica Árabe de Egipto', 'President of Egypt'],
  ['Presidente de la República de China', 'President of the Republic of China'],
  ['Presidente de la República de Polonia', 'President of Poland'],
  ['Presidente del Gobierno de España', 'Prime Minister of Spain'],
  ['Presidente del Partido Comunista de China', 'Chairman of the Chinese Communist Party'],
  ['Primer Ministro de Israel', 'Prime Minister of Israel'],
  ['Primer ministro de Arabia Saudita', 'Prime Minister of Saudi Arabia'],
  ['Primer ministro de Egipto', 'Prime Minister of Egypt'],
  ['Primer ministro de Etiopía', 'Prime Minister of Ethiopia'],
  ['Primer ministro de Irak', 'Prime Minister of Iraq'],
  ['Primer ministro de Polonia', 'Prime Minister of Poland'],
  ['Primer ministro de Ucrania', 'Prime Minister of Ukraine'],
  ['Primer ministro de Vietnam', 'Prime Minister of Vietnam'],
  ['Primer ministro de Yugoslavia', 'Prime Minister of Yugoslavia'],
  ['Reich Chancellor in the Weimar Republic', 'Reich Chancellor (Weimar Republic)'],
  ['Canciller del Reich (República de Weimar)', 'Reich Chancellor (Weimar Republic)'],
  ['Primer ministro de Corea del Norte', 'Premier of North Korea'],
  ['Rey Apostólico de Hungría', 'Apostolic King of Hungary'],
  ['Rey de España', 'King of Spain'],
  ['Rey de Prusia', 'King of Prussia'],
  ['Secretario general del PCCh', 'General Secretary of the Chinese Communist Party'],
  ['Secretario general del PCUS', 'General Secretary of the CPSU'],
  ['Secretario general del Partido del Trabajo de Corea', "General Secretary of the Workers' Party of Korea"],
  ['emperador de Japón', 'Emperor of Japan'],
  ['jefe de Gobierno de España', 'Head of Government of Spain'],
  ['monarca de Australia', 'Monarch of Australia'],
  ['monarca de Canadá', 'Monarch of Canada'],
  ['monarca de Suecia', 'Monarch of Sweden'],
  ['monarca del Reino Unido', 'Monarch of the United Kingdom'],
  ['monarca del Reino Unido de Gran Bretaña e Irlanda', 'Monarch of the United Kingdom of Great Britain and Ireland'],
  ['presidente de Alemania', 'President of Germany'],
  ['presidente de Chile', 'President of Chile'],
  ['presidente de Corea del Sur', 'President of South Korea'],
  ['presidente de Grecia', 'President of Greece'],
  ['presidente de Indonesia', 'President of Indonesia'],
  ['presidente de Israel', 'President of Israel'],
  ['presidente de México', 'President of Mexico'],
  ['presidente de Nigeria', 'President of Nigeria'],
  ['presidente de Pakistán', 'President of Pakistan'],
  ['presidente de Portugal', 'President of Portugal'],
  ['presidente de Siria', 'President of Syria'],
  ['presidente de Turquía', 'President of Turkey'],
  ['presidente de Ucrania', 'President of Ukraine'],
  ['presidente de Venezuela', 'President of Venezuela'],
  ['presidente de Vietnam', 'President of Vietnam'],
  ['presidente de la India', 'President of India'],
  ['presidente de la Nación Argentina', 'President of Argentina'],
  ['presidente de la República Francesa', 'President of France'],
  ['presidente de la República Italiana', 'President of Italy'],
  ['presidente de la República Popular China', "President of the People's Republic of China"],
  ['presidente de la Unión Soviética', 'President of the Soviet Union'],
  ['presidente de los Estados Unidos', 'President of the United States'],
  ['presidente del Comité Ejecutivo Central de la Unión Soviética', 'Chairman of the Central Executive Committee of the Soviet Union'],
  ['presidente del Consejo de Comisarios del Pueblo de la URSS', "Chairman of the Council of People's Commissars of the USSR"],
  ['presidente del Consejo de Estado (RDA)', 'Chairman of the State Council of East Germany'],
  ['presidente del Consejo de Ministros de Italia', 'Prime Minister of Italy'],
  ['presidente del Gobierno de Rusia', 'Prime Minister of Russia'],
  ['presidente del Perú', 'President of Peru'],
  ['presidente del sóviet supremo de la Unión Soviética', 'Chairman of the Supreme Soviet of the Soviet Union'],
  ['primer ministro de Australia', 'Prime Minister of Australia'],
  ['primer ministro de Canadá', 'Prime Minister of Canada'],
  ['primer ministro de Cuba', 'Prime Minister of Cuba'],
  ['primer ministro de Francia', 'Prime Minister of France'],
  ['primer ministro de Grecia', 'Prime Minister of Greece'],
  ['primer ministro de Japón', 'Prime Minister of Japan'],
  ['primer ministro de Pakistán', 'Prime Minister of Pakistan'],
  ['primer ministro de Portugal', 'Prime Minister of Portugal'],
  ['primer ministro de Suecia', 'Prime Minister of Sweden'],
  ['primer ministro de la India', 'Prime Minister of India'],
  ['primer ministro de la República de China', 'Premier of the Republic of China'],
  ['primer ministro de los Países Bajos', 'Prime Minister of the Netherlands'],
  ['primer ministro del Consejo de Estado de la República Popular China', "Premier of the People's Republic of China"],
  ['primer ministro del Reino Unido', 'Prime Minister of the United Kingdom'],
  ['rey de Arabia Saudita', 'King of Saudi Arabia'],
  ['rey de los Países Bajos', 'King of the Netherlands'],
  ['sultán del Imperio Otomano', 'Sultan of the Ottoman Empire'],
  ['vice primer ministro de la Unión Soviética', 'Deputy Premier of the Soviet Union'],
  // Formas cortas que se escriben a mano.
  ['Presidente de EE. UU.', 'President of the United States'], ['Presidente de EEUU', 'President of the United States'],
  ['Primer ministro británico', 'Prime Minister of the United Kingdom'], ['Canciller de Alemania', 'Chancellor of Germany'],
  ['Secretario general del Partido Comunista de la Unión Soviética', 'General Secretary of the CPSU'],
  ['Presidente de Francia', 'President of France'], ['Presidente de China', "President of the People's Republic of China"],
  ['Presidente de México', 'President of Mexico'], ['Presidente de la Federación de Rusia', 'President of Russia'],
];
export const CARGOS_EN = Object.fromEntries(CARGOS_EN_LISTA.map(([es, en]) => [normalizar(es), en]));

/** Cargo en inglés, o null si no está en la tabla (entonces se deja como está: puede venir ya en inglés). */
export const cargoEnIngles = (cargo) => CARGOS_EN[normalizar(cargo)] ?? null;

/** Cargo en español para una ficha antigua con la etiqueta que Wikidata solo tenía en inglés. */
const CARGOS_ES = {[normalizar('Reich Chancellor in the Weimar Republic')]: 'Canciller del Reich (República de Weimar)',
  [normalizar('Premier de Corea del Norte')]: 'Primer ministro de Corea del Norte'};
export const cargoEnEspanol = (cargo) => CARGOS_ES[normalizar(cargo)] ?? cargo;

/** Años de la tarjeta en inglés: «1940–1945 y 1951–1955» → «1940–1945 and 1951–1955», «desde 2025» → «since 2025». */
export const aniosEnIngles = (anios) => String(anios ?? '')
  .replace(/\bdesde\b/gi, 'since').replace(/\s+y\s+/g, ' and ').replace(/–hoy\b/g, '–present')
  .replace(/\((\d+) mandatos\)/g, '($1 terms)').replace(/\ba\. C\./g, 'BC').replace(/\bd\. C\./g, 'AD');

// Nombres ingleses de Wikidata que se leen mal en una tarjeta (solo el nombre de pila) o que faltan.
const NOMBRE_EN_CORTO = {
  Q9439: 'Queen Victoria', Q118725: 'Hafez al-Assad', Q233289: 'Atal Bihari Vajpayee', Q295007: 'Fernando de la Rúa',
};
/** Nombre de la persona en inglés (etiqueta inglesa de Wikidata; sin ella, el del catálogo). */
export const nombreEnIngles = (p) => NOMBRE_EN_CORTO[p?.qid] ?? p?.nombre_en ?? p?.nombre ?? '';

/** Crédito de la foto en inglés: «Photo of Lula: Ricardo Stuckert/PR (CC BY 2.0), Wikimedia Commons». */
export const creditoFotoEn = (p) => (p?.retrato
  ? `Photo of ${nombreEnIngles(p)}: ${autorCommons(p.retrato.autor) || 'author on Wikimedia Commons'} (${p.retrato.licencia}), Wikimedia Commons` : '');

/** Datos de la tarjeta en inglés (los mismos que datosTarjeta, con persona, cargo, años y crédito en inglés). */
export const datosTarjetaEn = (p, opciones = {}) => {
  const d = datosTarjeta(p, opciones);
  return {...d, persona: nombreEnIngles(p), cargo: cargoEnIngles(d.cargo) ?? d.cargo, anios: aniosEnIngles(d.anios), credito: creditoFotoEn(p),
    descripcion: p.descripcion_en ?? p.descripcion ?? ''};
};
