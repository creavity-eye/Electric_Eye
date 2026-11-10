// Inglés de los avisos que el servidor del chat manda al editor (pasos, acciones, agentes, errores y «ocupado").
// El servidor los escribe en español; cada línea sale con `texto` y `texto_en`, y el editor enseña el del idioma de la
// interfaz (src/chat.ts). Así una pestaña en inglés no ve «Paso 2 de 5 · Montando el mapa» ni errores en español, aunque
// cambie de idioma a mitad del encargo o se enganche a un encargo lanzado desde otra pestaña.
// Las respuestas de Claude (tipo «texto») ya llegan en el idioma pedido (notaDeIdioma) y no pasan por aquí.
// Prueba: scripts/prueba-chat-flujos.mjs (todo texto fijo del chat tiene inglés y no lleva español).

/** Textos fijos: los nombres de herramientas, los papeles del equipo, los pasos y los avisos sin datos. */
export const EN_FIJO = {
  // Pasos (FASES de servidor/chat.mjs) y sus variantes.
  'Escribiendo el plan': 'Writing the plan', 'Montando el mapa': 'Building the map', 'Revisando que todo se entienda': 'Checking that everything reads clearly',
  'Renderizando el vídeo': 'Rendering the video', 'Revisando el vídeo entero': 'Reviewing the whole video',
  'Entregando la mejor versión': 'Delivering the best version', 'Renderizando un borrador rápido': 'Rendering a quick draft',
  'Renderizando la corrección (modo rápido)': 'Rendering the fix (quick mode)', 'Renderizando el vídeo (modo rápido)': 'Rendering the video (quick mode)',
  // Acciones (NOMBRES de servidor/chat.mjs).
  'Leyendo la guía': 'Reading the guide', 'Buscando lugares': 'Looking up places', 'Creando el proyecto': 'Creating the project',
  'Ajustando el estilo': 'Setting the style', 'Esperando a que termine el render': 'Waiting for the render to finish', 'Cambiando el formato': 'Changing the format',
  'Moviendo la cámara': 'Moving the camera', 'Montando los planos de cámara': 'Building the camera shots', 'Añadiendo elementos': 'Adding elements',
  'Editando': 'Editing', 'Borrando': 'Deleting', 'Revisando un fotograma': 'Checking a frame', 'Guardando PNG': 'Saving PNG',
  'Exportando el vídeo': 'Exporting the video', 'Comprobando la exportación': 'Checking the export',
  'Revisando el vídeo fotograma a fotograma': 'Reviewing the video frame by frame', 'Revisando la claridad del proyecto': 'Checking the project reads clearly',
  'Mirando la cola de render': 'Looking at the render queue', 'Guardando el proyecto': 'Saving the project', 'Abriendo proyecto': 'Opening project',
  'Mirando la pieza entera': 'Looking at the whole piece', 'Releyendo el encargo': 'Re-reading the request', 'Mirando el editor': 'Looking at the editor',
  'Carpeta de salida': 'Output folder', 'Poniendo la ficha de un líder': 'Adding a leader card', 'Poniendo una ficha de emblema': 'Adding an emblem card',
  'Comprobando quién gobierna': 'Checking who governs', 'Buscando un personaje': 'Looking up a person', 'Poniendo la tarjeta de un personaje': 'Adding a person card',
  'Midiendo distancias': 'Measuring distances', 'Mirando las capas de datos': 'Looking at the data layers',
  'Buscando cables, oleoductos y estrechos': 'Looking up cables, pipelines and straits', 'Buscando bases militares': 'Looking up military bases',
  'Añadiendo una capa de datos': 'Adding a data layer', 'Añadiendo capas de datos con su año': 'Adding data layers with their year',
  'Poniendo los cables submarinos': 'Adding the submarine cables', 'Animando la entrada de una capa': 'Animating a layer entrance',
  'Abriendo el plano de la ciudad': 'Opening the city plan',
  // Equipo de agentes (ROLES de servidor/chat.mjs).
  '🎬 Guionista: escribiendo la escaleta': '🎬 Scriptwriter: writing the outline', '🔍 Verificador: comprobando precisión': '🔍 Fact-checker: checking accuracy',
  '🎥 Camarógrafo: montando la cámara': '🎥 Camera operator: setting up the camera', '✅ Control de calidad: puntuando la pieza': '✅ Quality control: scoring the piece',
  // Avisos y errores.
  'Encargo detenido. Lo hecho en el mapa se queda; si un render seguía, sigue en segundo plano.':
    'Request stopped. What was done on the map stays; if a render was running, it carries on in the background.',
  'El editor no está conectado con el chat. Recarga esta pestaña (F5) y vuelve a enviar el mensaje. Si sigue igual, cierra la ventana negra de Electric Eye y ábrelo otra vez desde el icono.':
    'The editor is not connected to the chat. Reload this tab (F5) and send the message again. If nothing changes, close the black Electric Eye window and open it again from its icon.',
  'No encuentro Claude Code en este ordenador. Instálalo (https://claude.com/claude-code), abre una terminal, escribe "claude" y entra con tu cuenta. Después vuelve a escribir aquí.':
    'I cannot find Claude Code on this computer. Install it (https://claude.com/claude-code), open a terminal, type "claude" and sign in. Then write here again.',
  'Claude Code no tiene la sesión iniciada: abre una terminal, escribe "claude" y entra con tu cuenta.':
    'Claude Code is not signed in: open a terminal, type "claude" and sign in with your account.',
  'Claude no pudo terminar.': 'Claude could not finish.',
};

/** Textos con cifras o datos: [patrón en español, cómo se dice en inglés]. */
const PATRONES = [
  [/^Renderizando la versión (\d+) de (\d+)$/, (_, a, b) => `Rendering version ${a} of ${b}`],
  [/^Corrigiendo lo más grave antes de la versión (\d+)$/, (_, v) => `Fixing the most serious issues before version ${v}`],
  [/^Agente: (.+)$/, (_, r) => `Agent: ${r === 'ayudante' ? 'helper' : r}`],
  [/^Claude sigue con el encargo anterior \(lleva (\d+) min\)\. Te muestro su avance aquí; cuando termine, vuelve a enviar tu mensaje\. Si prefieres pararlo, pulsa «Detener»\.$/,
    (_, m) => `Claude is still on the previous request (${m} min so far). Its progress is shown here; when it finishes, send your message again. To stop it, press «Stop».`],
  [/^Claude llevaba más de (\d+) min con este encargo y lo he parado\. Lo hecho en el mapa se queda; si un render seguía en marcha, sigue en segundo plano\. Vuelve a escribir para continuar\.$/,
    (_, m) => `Claude had spent more than ${m} min on this request, so I stopped it. What was done on the map stays; if a render was running, it carries on in the background. Write again to continue.`],
  // El detalle técnico (stderr de Claude Code) va tal cual: suele estar ya en inglés.
  [/^Claude Code terminó con un error\.\s*(.*)$/s, (_, d) => `Claude Code stopped with an error.${d ? ` ${d}` : ''}`],
];

/** Inglés de un aviso del servidor del chat; null si no se conoce (el editor enseña entonces el original). */
export const textoEn = (es) => {
  const t = String(es ?? '');
  if (EN_FIJO[t] !== undefined) return EN_FIJO[t];
  for (const [re, f] of PATRONES) {
    const m = t.match(re);
    if (m) return f(...m);
  }
  return null;
};

/** Añade `texto_en` a una línea del chat (todas menos las respuestas de Claude, que ya vienen en su idioma). */
export const conIngles = (datos) => {
  if (!datos || datos.tipo === 'texto' || typeof datos.texto !== 'string' || datos.texto_en) return datos;
  const en = textoEn(datos.texto);
  return en ? {...datos, texto_en: en} : datos;
};
