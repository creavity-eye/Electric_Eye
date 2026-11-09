// «Estilo: <nombre>» en el mensaje del chat, con cualquier plantilla: el estilo de mapa pedido manda sobre el de la
// plantilla, el del escenario o el que elija Claude. Lo leen el chat (nota pegada al mensaje) y el servidor MCP (cada
// proyecto que se carga en el editor sale con ese estilo), así no depende de que el modelo se acuerde.

const sinAcentos = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Nombres que se aceptan para cada estilo (id, nombre del selector del editor y sinónimos habituales). */
export const NOMBRES_ESTILO = {
  atlas: ['atlas', 'atlas 3d', 'geopolitico 3d', 'caspian', 'caspianreport'],
  documental: ['documental', 'papel'],
  geopolitico: ['geopolitico', 'geopolitico relieve'],
  realista: ['realista', 'montanas'],
  noche: ['noche'],
  luces: ['luces', 'tierra de noche', 'luces de noche'],
  minimal: ['minimal', 'minimalista'],
  satelite: ['satelite'],
  calles: ['calles', 'osm', 'calles osm'],
  hipsometrico: ['hipsometrico', 'hipsometrico clasico', 'tintas hipsometricas', 'relieve por altitud'],
  tierra: ['tierra', 'tierra real', 'blue marble', 'foto real'],
  'noche-dramatica': ['noche dramatica', 'noche-dramatica', 'black marble'],
  coberturas: ['coberturas', 'coberturas del suelo', 'cobertura del suelo', 'worldcover', 'usos del suelo'],
  videojuego: ['videojuego', 'video juego', 'estilo videojuego', 'estrategia', 'estrategia en tiempo real', 'rts', 'juego'],
  hiperreal: ['hiperreal', 'hiperrealista', 'hiper real', 'mar vivo', 'hyperreal', 'hyperrealistic', 'fotorrealista', 'photoreal', 'cinematografico real'],
  grabado: ['grabado', 'papel antiguo', 'lamina antigua', 'grabado antiguo', 'sepia'],
};

/**
 * Acabados de un estilo (hoy, solo del atlas): «Estilo: hiperreal» = atlas con opciones.acabado 'hiperreal' (luz suiza
 * del relieve, etalonaje, grano por fotograma, aire y lente suave; docs/MAPA-HIPERREAL.md). ES y EN.
 */
export const NOMBRES_ACABADO = {
  hiperreal: ['hiperreal', 'hiperrealista', 'atlas hiperreal', 'hiperreal atlas', 'hyperreal', 'hyper real', 'hyperrealistic',
    'hyperreal atlas', 'atlas hyperreal'],
};
export const ESTILO_DE_ACABADO = {hiperreal: 'hiperreal'};

const limpiar = (s) => sinAcentos(s).replace(/[()«»"'.,;]/g, ' ').replace(/[\s_-]+/g, ' ').trim();
const TABLA = Object.entries(NOMBRES_ESTILO).flatMap(([id, ns]) => ns.map((n) => [limpiar(n), id]))
  .sort((a, b) => b[0].length - a[0].length); // el nombre más largo primero: «noche dramatica» antes que «noche»

const TABLA_ACABADO = Object.entries(NOMBRES_ACABADO).flatMap(([id, ns]) => ns.map((n) => [limpiar(n), id]))
  .sort((a, b) => b[0].length - a[0].length);
const valorPedido = (texto) => {
  const m = sinAcentos(texto).match(/(?:^|[\n.;(])\s*(?:estilo(?: de mapa)?|style|map style|acabado|finish)\s*[:=]\s*([^\n.;)]+)/);
  return m ? limpiar(m[1]) : null;
};
/** Acabado pedido con «Estilo: hiperreal» / «Style: hyperreal» / «Acabado: hiperreal», o null. */
export const acabadoPedido = (texto) => {
  const v = valorPedido(texto);
  if (!v) return null;
  for (const [n, id] of TABLA_ACABADO) if (v === n || v.startsWith(`${n} `)) return id;
  return null;
};

/** Id del estilo pedido con «Estilo: <nombre>» (o «estilo <nombre>» al principio de línea), o null. */
export const estiloPedido = (texto) => {
  const ac = acabadoPedido(texto);
  if (ac) return ESTILO_DE_ACABADO[ac];
  const v = valorPedido(texto);
  if (!v) return null;
  for (const [n, id] of TABLA) if (v === n || v.startsWith(`${n} `)) return id;
  return null;
};

/** El último estilo pedido en los mensajes del encargo (el usuario puede cambiarlo en un mensaje posterior). */
export const estiloDelEncargo = (mensajes) => {
  for (const m of [...(mensajes ?? [])].reverse()) {
    const id = estiloPedido(m?.texto ?? m);
    if (id) return id;
  }
  return null;
};

/** Impone en un proyecto el estilo pedido en el encargo. Devuelve true si lo cambió (el editor aplica entonces las
 * opciones propias del estilo, OPCIONES_DE_ESTILO). */
export const aplicarEstiloPedido = (proyecto, mensajes) => {
  const pedido = estiloDelEncargo(mensajes);
  if (!pedido || !proyecto) return false;
  let cambia = false;
  if (proyecto.estilo !== pedido) {
    proyecto.estilo = pedido;
    cambia = true;
  }
  // Acabado del último mensaje que pidió estilo: «Estilo: hiperreal» lo pone; «Estilo: atlas» lo quita.
  const ultimo = [...(mensajes ?? [])].reverse().find((m) => estiloPedido(m?.texto ?? m));
  const acabado = acabadoPedido(ultimo?.texto ?? ultimo) ?? (pedido === 'atlas' ? 'atlas' : undefined);
  if (acabado && (proyecto.opciones?.acabado ?? 'atlas') !== acabado) {
    proyecto.opciones = {...proyecto.opciones, acabado};
    cambia = true;
  }
  return cambia;
};
