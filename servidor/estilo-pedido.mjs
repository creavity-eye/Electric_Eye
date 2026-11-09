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
  hiperreal: ['hiperreal', 'hiperrealista', 'hyperreal', 'fotorrealista', 'photoreal', 'cinematografico real'],
  grabado: ['grabado', 'papel antiguo', 'lamina antigua', 'grabado antiguo', 'sepia'],
};

const limpiar = (s) => sinAcentos(s).replace(/[()«»"'.,;]/g, ' ').replace(/[\s_-]+/g, ' ').trim();
const TABLA = Object.entries(NOMBRES_ESTILO).flatMap(([id, ns]) => ns.map((n) => [limpiar(n), id]))
  .sort((a, b) => b[0].length - a[0].length); // el nombre más largo primero: «noche dramatica» antes que «noche»

/** Id del estilo pedido con «Estilo: <nombre>» (o «estilo <nombre>» al principio de línea), o null. */
export const estiloPedido = (texto) => {
  const m = sinAcentos(texto).match(/(?:^|[\n.;(])\s*estilo(?: de mapa)?\s*[:=]\s*([^\n.;)]+)/);
  if (!m) return null;
  const v = limpiar(m[1]);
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
  if (!pedido || !proyecto || proyecto.estilo === pedido) return false;
  proyecto.estilo = pedido;
  return true;
};
