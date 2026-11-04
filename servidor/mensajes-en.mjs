// Mensajes del servidor MCP en inglés (encargo F, parte 3). Con un proyecto en inglés (opciones.idioma 'en'), lo que
// las herramientas devuelven para que se lea o se corrija (fallos y resultado de revisar_proyecto, puntuación de
// dirección, avisos, notas, que_hacer) sale en inglés: el chat en inglés no tiene que traducirlo ni enseñarlo en español.
// Se traduce el texto ya montado, con un patrón por mensaje: así ninguna de las comprobaciones (que comparan estos
// textos, p. ej. evaluarDireccion con «representa un reclamo o disputa») cambia. Lo citado entre «» es contenido del
// proyecto y se deja tal cual. Un mensaje sin patrón sale como estaba (en español): la prueba
// scripts/prueba-mensajes-en.mjs exige que los de revisar_proyecto estén todos.

/** Claves cuyas cadenas (o listas de cadenas) son mensajes para el que dirige. */
const CLAVES = new Set(['fallos', 'avisos', 'aviso', 'notas', 'que_hacer', 'resultado', 'lo_que_mas_baja', 'problema', 'cambio',
  'rotulos', 'pendientes', 'aviso_coordenadas', 'hitos_ajustados_osm', 'mensaje', 'error']);

const s = (n) => (String(n) === '1' ? '' : 's');
const coma = (x) => String(x).replace(/(\d),(\d)/g, '$1.$2');
const TIPO_LECTURA = {'título': 'title', fecha: 'date', 'rótulo': 'label', cartela: 'caption card', 'subtítulo': 'subtitle', aviso: 'notice',
  leyenda: 'legend', cierre: 'closing line', 'tarjeta de personaje': 'leader card'};
const tipoL = (t) => TIPO_LECTURA[t] ?? t;
const DONDE = {
  'fuera del cuadro': 'out of frame', 'fuera de la franja del sujeto (derecha, junto a los botones de la app)': 'outside the subject band (right, next to the app buttons)',
  'bajo los botones de la app (derecha)': 'under the app buttons (right)', 'fuera de la franja del sujeto (izquierda)': 'outside the subject band (left)',
  'bajo la franja del mapa (sobre la leyenda fija o el pie de la app)': 'below the map band (over the fixed legend or the app footer)',
  'bajo el pie de texto de la app (abajo)': 'under the app caption (bottom)', 'en el borde de abajo': 'on the bottom edge',
  'sobre la franja del mapa (en la cabecera de fecha y título)': 'above the map band (in the date and title header)',
  'bajo la cabecera de la app (arriba)': 'under the app header (top)', 'en el borde de arriba': 'on the top edge', 'pegada al borde': 'against the edge',
};
const TIPO_EL = {texto: 'text', ruta: 'route', pais: 'country', zona: 'zone', titulo: 'title', cifra: 'figure', columna: 'column',
  grafico: 'chart', capa: 'layer', territorio: 'territory', leyenda: 'legend', ataque: 'strike', fecha: 'date', modelo: 'model', trafico: 'traffic'};
const CRITERIO = {foco: 'focus', contenido: 'content', legibilidad: 'legibility', ritmo: 'pacing', cierre: 'ending'};

/** [patrón en español, cómo se dice en inglés]. El orden importa: los más concretos primero. */
const PATRONES = [
  // ── revisar_proyecto ──
  [/^Ya se está renderizando «([^»]+)»: este proyecto no se ha encargado\. Espera a que termine \(esperar_render\) y vuelve a exportar, o cancela aquel\.$/, (_, t) => `«${t}» is already rendering: this project was not queued. Wait for it to finish (esperar_render) and export again, or cancel that one.`],
  [/^Sin fallos\.$/, () => 'No issues.'],
  [/^Corrige cada uno \(editar_elemento \/ borrar_elementos\) y vuelve a revisar\.$/, () => 'Fix each one (editar_elemento / borrar_elementos) and review again.'],
  [/^«(.*)»: está en el punto del catálogo de (.+), pero en OpenStreetMap está a (\d+) m \((.+)\): muévelo a \[(.+)\] con editar_elemento\.$/s,
    (_, a, b, m, por, c) => `«${a}»: it sits on the catalogue point of ${b}, but in OpenStreetMap it is ${m} m away (${por}): move it to [${c}] with editar_elemento.`],
  [/^Lectura: (.+)$/s, (_, x) => `Reading: ${traducirMensaje(x)}`],
  [/^Vida: (.+)$/s, (_, x) => `Lifetime: ${traducirMensaje(x)}`],
  [/^Solape: El título «(.*)» tapa «(.*)» hacia el segundo ([\d.]+): dos textos no se pisan nunca\. Haz que el rótulo entre cuando sale el título o muévelo fuera de su caja \(ajustar_lectura lo hace solo\)\.$/s,
    (_, a, b, t) => `Overlap: the title «${a}» covers «${b}» around second ${t}: two texts must never overlap. Make the label enter when the title leaves, or move it out of the title box (ajustar_lectura does it automatically).`],
  [/^el rótulo 3D «(.*)» del plano de detalle se lee ([\d.]+) s y necesita ([\d.,]+) s: alarga el plano hasta el segundo ([\d.]+) \(hasta\)\.$/s,
    (_, a, b, c, d) => `the 3D label «${a}» of the detail shot is readable for ${b} s and needs ${coma(c)} s: extend the shot to second ${d} (hasta).`],
  [/^El mapa usa calles de OpenStreetMap: añade «© OpenStreetMap contributors» a la línea de fuente \(configurar_estilo\(\{fuente\}\)\)\.$/,
    () => 'The map uses OpenStreetMap streets: add «© OpenStreetMap contributors» to the source line (configurar_estilo({fuente})).'],
  [/^La cámara sigue a un vehículo \((.+)\) en (.+) s, pero no hay ningún lanzamiento \(o el "elemento" no existe\): añade el lanzamiento o quita "seguir"\.$/s,
    (_, a, b) => `The camera follows a vehicle (${a}) at ${b} s, but there is no launch (or the "elemento" does not exist): add the launch or remove "seguir".`],
  [/^(«.*»): el cohete es el protagonista y en el despegue \(segundo ([\d.]+)\) se ve de lejos, como un palito: pon ese plano en primer plano con planos_de_camara seguir_vehiculo \(objetivo "starship", zoom 12–12,5, inclinación 45°\)\.$/s,
    (_, n, t) => `${n}: the rocket is the protagonist and at liftoff (second ${t}) it is seen from far away, like a stick: make that shot a close-up with planos_de_camara seguir_vehiculo (objetivo "starship", zoom 12–12.5, pitch 45°).`],
  [/^(«.*»): sale de un sitio que no es una plataforma real de Starship: añade «sitio hipotético» a la línea de fuente \(configurar_estilo\(\{fuente\}\)\)\.$/s,
    (_, n) => `${n}: it launches from a site that is not a real Starship pad: add «hypothetical site» to the source line (configurar_estilo({fuente})).`],
  [/^(«.*»): columna sin valor y unidad: no se sabe qué mide\.$/s, (_, n) => `${n}: column without value and unit: it is not clear what it measures.`],
  [/^(«.*»): gráfico sin unidad \(pon "unidad" o la unidad entre paréntesis en el título, y "sufijo" para las cifras\)\.$/s,
    (_, n) => `${n}: chart without a unit (set "unidad" or the unit in brackets in the title, and "sufijo" for the figures).`],
  [/^(«.*»): gráfico sin "conclusion" \(el titular debe decir qué concluir, p\. ej\. «La luz de Colombia es 70 % agua»\)\.$/s,
    (_, n) => `${n}: chart without "conclusion" (the headline must say what to conclude, e.g. «Colombia's power is 70 % hydro»).`],
  [/^(«.*»): gráfico sin "fuente"\.$/s, (_, n) => `${n}: chart without "fuente" (source).`],
  [/^(«.*»): cifra sin unidad ni etiqueta\.$/s, (_, n) => `${n}: figure without unit or label.`],
  [/^(«.*»): la misión llega al reingreso y al amerizaje \(en el Índico si sale de Starbase\) pero ningún plano va allí: pon un corte de cámara sobre el amerizaje o quita esas fases\.$/s,
    (_, n) => `${n}: the mission reaches re-entry and splashdown (in the Indian Ocean if it leaves from Starbase) but no shot goes there: add a camera cut over the splashdown or remove those phases.`],
  [/^(«.*»): el ataque termina en ([\d.]+) s y la pieza dura ([\d.]+) s: no se ve llegar \(adelanta "desde" o acorta "duracion"\)\.$/s,
    (_, n, a, b) => `${n}: the strike ends at ${a} s and the piece lasts ${b} s: it is not seen arriving (bring "desde" forward or shorten "duracion").`],
  [/^(«.*»): los modelos 3D están apagados en Opciones: el ataque no se pinta\.$/s, (_, n) => `${n}: 3D models are switched off in Options: the strike is not drawn.`],
  [/^(«.*»): combate urbano con la ciudad 3D apagada en Opciones: no se verá el daño en los edificios\.$/s,
    (_, n) => `${n}: urban combat with the 3D city switched off in Options: the damage to the buildings will not show.`],
  [/^(«.*»): el modelo 3D "(.*)" \((\w+)\) no existe en el catálogo: no se verá en 3D\.(?: ¿Querías (.+)\?| Búscalo con buscar_modelos_3d\.)$/s,
    (_, n, m, c, p) => `${n}: the 3D model "${m}" (${c}) does not exist in the catalogue: it will not show in 3D.${p ? ` Did you mean ${p}?` : ' Look it up with buscar_modelos_3d.'}`],
  [/^(«.*»): país de la pintura "(.*)" no es un código ISO-3 \(IRN, ISR, USA…\)\.$/s, (_, n, p) => `${n}: paint country "${p}" is not an ISO-3 code (IRN, ISR, USA…).`],
  [/^(«.*»): rótulo largo \((\d+) letras\): sobre el mapa no se lee; acórtalo a 2–4 palabras\.$/s,
    (_, n, l) => `${n}: long label (${l} characters): it cannot be read on the map; shorten it to 2–4 words.`],
  [/^(«.*») y («.*») se pisan en pantalla hacia el segundo ([\d.]+) \(zoom ([\d.]+)\)\. Mueve uno \(≈ (\d+) km\) o haz que no coincidan en el tiempo\.$/s,
    (_, a, b, t, z, km) => `${a} and ${b} overlap on screen around second ${t} (zoom ${z}). Move one (≈ ${km} km) or make them not coincide in time.`],
  [/^(«.*») y («.*») están a (\d+) km y a la vez: se tapan\. Sepáralos o haz que aparezcan en momentos distintos\.$/s,
    (_, a, b, km) => `${a} and ${b} are ${km} km apart at the same time: they cover each other. Separate them or make them appear at different moments.`],
  [/^(«.*») es un rótulo de agua pero el (\d+) % cae sobre tierra: muévelo a mar abierto \(con una línea fina hasta el lugar si hace falta\), acórtalo o pártelo en dos líneas\.$/s,
    (_, n, p) => `${n} is a water label but ${p} % of it falls on land: move it to open sea (with a thin line to the place if needed), shorten it or split it into two lines.`],
  [/^El texto («.*») repite el nombre del país resaltado a la vez: el mapa ya lo rotula; quítalo o di otra cosa\.$/s,
    (_, n) => `The text ${n} repeats the name of the country highlighted at the same time: the map already labels it; remove it or say something else.`],
  [/^El texto («.*») no se ve en ningún momento \(queda fuera de cuadro toda su vida\): abre o mueve la cámara de su plano para que entre, o quítalo\.$/s,
    (_, n) => `The text ${n} is never visible (it stays out of frame its whole life): widen or move the camera of its shot so it fits, or remove it.`],
  [/^El texto («.*») queda bajo la leyenda \(abajo a la izquierda del reel\) la mayor parte de su vida: súbelo, llévalo a la derecha o mueve la cámara\.$/s,
    (_, n) => `The text ${n} sits under the legend (bottom left of the reel) most of its life: move it up, to the right, or move the camera.`],
  [/^El texto («.*») cae en la franja desenfocada \(muy arriba o muy abajo del cuadro\) la mayor parte de su vida: no se lee\. Llévalo hacia el centro del cuadro o mueve la cámara\.$/s,
    (_, n) => `The text ${n} falls in the blurred band (very high or very low in the frame) most of its life: it cannot be read. Move it towards the centre of the frame or move the camera.`],
  [/^La cifra («.*») queda a (\d+) km de lo que mide: sobre el mapa se lee como un nombre más\. Ponla junto a su ruta o elemento, o usa el panel de cifra \(tipo cifra\)\.$/s,
    (_, n, km) => `The figure ${n} is ${km} km from what it measures: on the map it reads as just another name. Put it next to its route or element, or use the figure panel (tipo cifra).`],
  [/^El texto («.*») pisa el nombre de (.+) \(país resaltado\) la mayor parte de su vida: muévelo a un lado del nombre o al mar\.$/s,
    (_, n, p) => `The text ${n} covers the name of ${p} (highlighted country) most of its life: move it beside the name or out to sea.`],
  [/^El texto («.*») tiene su punto fuera del cuadro la mayor parte de su vida y asoma por el borde \(el motor lo funde\): acércalo al centro o mueve la cámara\.$/s,
    (_, n) => `The text ${n} has its point out of frame most of its life and peeks in at the edge (the engine fades it): bring it towards the centre or move the camera.`],
  [/^El rótulo («.*») nombra (.+), pero no está a la vista mientras se lee \(([\d.]+)–([\d.]+) s\): alarga la vida de la pieza a ese plano o pon el rótulo donde se ve\.$/s,
    (_, n, x, a, b) => `The label ${n} names ${x}, but it is not in view while it is read (${a}–${b} s): extend the piece's life to that shot or put the label where it is visible.`],
  [/^La medida («.*») sale en el plano (\d+), pero lo que mide \((«.*»), a (\d+) km\) entra en el plano (\d+): ponla en ese plano \(alárgalo si hace falta para leerla\)\.$/s,
    (_, n, a, x, km, b) => `The measurement ${n} appears in shot ${a}, but what it measures (${x}, ${km} km away) enters in shot ${b}: put it in that shot (lengthen it if needed to read it).`],
  [/^(«.*») queda (.+?) en el segundo ([\d.]+): abre o mueve la cámara de ese plano para que entre en la zona útil( \(cambiar_formato reencuadra solo cada plano con su foco\))?, o mueve la pieza\.$/s,
    (_, n, d, t, ref) => `${n} is ${DONDE[d] ?? d} at second ${t}: widen or move the camera of that shot so it fits in the safe area${ref ? ' (cambiar_formato reframes each shot on its focus automatically)' : ''}, or move the piece.`],
  [/^La ruta («.*») no enseña su destino en ningún momento: abre la cámara para que se vea dónde llega \(rotulado\) o acórtala a lo que cabe\.$/s,
    (_, n) => `The route ${n} never shows its destination: widen the camera so you can see where it arrives (labelled) or shorten it to what fits.`],
  [/^El plano que empieza en el segundo ([\d.]+) no estrena nada en su primer segundo \(ni texto, ni país, ni ruta, ni pieza\): el corte enseña un mapa quieto sin protagonista\. Haz que algo entre con el corte\.$/,
    (_, t) => `The shot that starts at second ${t} introduces nothing in its first second (no text, country, route or piece): the cut shows a still map with no subject. Make something enter with the cut.`],
  [/^La ruta («.*») tacha el nombre de (.+): desvíala un poco o mueve la cámara para que no cruce el rótulo\.$/s,
    (_, n, p) => `The route ${n} crosses out the name of ${p}: bend it slightly or move the camera so it does not cross the label.`],
  [/^(«.*») parece una frontera o línea de control dibujada como ruta con flecha: .*$/s,
    (_, n) => `${n} looks like a border or line of control drawn as a route with an arrow: a border has no direction and a hand-drawn line invents the course. ` +
      'Use an era or layer with the real line (the disputed territories layer: listar_capas({buscar}) in Spanish or English); if it is not there, the whole ' +
      "country's territory with hatching (with a side) and remove the line."],
  [/^El cierre queda mudo: .*$/s, () => 'The ending is silent: in the last 2 seconds there is no text, title, figure or chart. End with the conclusion (a title or text with the key fact) until the last frame.'],
  [/^La capa («.*») coincide en el tiempo con el país («.*») relleno de color: .*$/s,
    (_, c, p) => `The layer ${c} coincides in time with the country ${p} filled with colour: the colours mix and the layer's legend no longer holds. ` +
      "End the country highlight before the layer comes in (or lower its opacity to 0.2)."],
  [/^El vídeo no da ni una cifra: .*$/s, () => 'The video gives not a single figure: add 2 or 3 data points with unit and source (figure panel, chart or text next to what they measure). Without data the map makes no argument.'],
  [/^(\d+) países en color sin «bando»: .*$/s, (_, n) => `${n} coloured countries without a «bando» (side): give them a side (what that colour means, e.g. «Iran and its allies», «Gulf monarchies») so the legend explains it.`],
  [/^(«.*») \(círculo de (.+) km, (.+)–(.+) s\) representa un reclamo o disputa \((«.*»)\): .*$/s,
    (_, n, r, a, b, m) => `${n} (circle of ${r} km, ${a}–${b === 'fin' ? 'end' : b} s) represents a claim or dispute (${m}): a circle is not the claimed territory. ` +
      'Use the disputed territories layer (listar_capas({buscar: "<territory or country>"}) in Spanish or English → anadir_capa «disputados» with its category ' +
      'and hatching; give its area in km² with «≈») or the whole country with hatching (territory with hatching and side), not a circle.'],
  [/^Hay (\d+) país\(es\) o zona\(s\) en color y ninguna leyenda: .*$/s,
    (_, n) => `There are ${n} coloured country(ies) or zone(s) and no legend: add a legend element (with the side of each colour) so it is clear what each colour means.`],
  [/^Cifra sin fuente: «(.*)» = (.+) no está en servidor\/datos\/cifras-verificadas\.json ni viene de un conector: .*$/s,
    (_, n, v) => `Figure without a source: «${n}» = ${v} is not in servidor/datos/cifras-verificadas.json and does not come from a connector: ` +
      'request it with dato_con_fuente (banco-mundial, wikidata, eia, r4v, acnur) and pass aplicar_a with the element id, or register it with its source and URL.'],
  [/^El plan prometía (.+) \((«.*»)\) y no está en pantalla: .*$/s,
    (_, x, l) => `The plan promised ${x} (${l}) and it is not on screen: show it with its source (listar_capas({buscar}) gives areas in km², medir gives distances) or, if there is no reliable data, rewrite the plan with escribir_plan without that promise and say in the report why it is missing.`],
  // ── Lectura (servidor/lectura.mjs, legibilidad.mjs) y vida (vida-guion.mjs) ──
  [/^(«.*») \(([^,()]+), (\d+) palabras\) necesita ([\d.,]+) s de lectura y el máximo de un (.+) es ([\d.,]+) s: recórtalo a (\d+) palabras o divídelo en dos\.$/s,
    (_, c, t, n, a, _t, m, k) => `${c} (${tipoL(t)}, ${n} words) needs ${coma(a)} s of reading and the maximum for a ${tipoL(t)} is ${coma(m)} s: cut it to ${k} words or split it in two.`],
  [/^(«.*») \(([^()]+)\) dura menos de lo que tarda en leerse: ([\d.,]+) s de lectura \(([\d.,]+) s en pantalla menos los fundidos\) y necesita ([\d.,]+) s; alárgalo hasta el segundo ([\d.,]+) \(hasta: ([\d.,]+)\) o recorta el texto\.$/s,
    (_, c, t, a, b, n, h) => `${c} (${tipoL(t)}) lasts less than it takes to read: ${coma(a)} s of reading (${coma(b)} s on screen minus the fades) and needs ${coma(n)} s; extend it to second ${coma(h)} (hasta: ${coma(h)}) or shorten the text.`],
  [/^(«.*») \(([^()]+)\) sobra: ([\d.,]+) s de lectura y el máximo de un .+ es ([\d.,]+) s; termínalo en el segundo ([\d.,]+) \(hasta: [\d.,]+\)( en vez de dejarlo hasta el final)?\.$/s,
    (_, c, t, a, m, h, f) => `${c} (${tipoL(t)}) stays too long: ${coma(a)} s of reading and the maximum for a ${tipoL(t)} is ${coma(m)} s; end it at second ${coma(h)} (hasta: ${coma(h)})${f ? ' instead of leaving it until the end' : ''}.`],
  [/^(«.*») \(([^()]+)\) entra en el plano (\d+) \(([\d.,]+)–([\d.,]+) s\) y sigue ([\d.,]+) s en el siguiente: .*$/s,
    (_, c, t, p, a, b, x) => `${c} (${tipoL(t)}) enters in shot ${p} (${coma(a)}–${coma(b)} s) and carries on ${coma(x)} s into the next: end it before the cut (hasta: ${coma(b)}) or, if it deliberately continues with the same role, mark it with "cruza": true.`],
  [/^(«.*») entra en el segundo ([\d.,]+), en los últimos ([\d.,]+) s del plano (\d+) \(termina en ([\d.,]+) s\): no da tiempo a leerlo\. Hazlo entrar con el plano siguiente \(desde: ([\d.,]+)\) o antes del segundo ([\d.,]+)\.$/s,
    (_, c, d, m, p, f, x, y) => `${c} enters at second ${coma(d)}, in the last ${coma(m)} s of shot ${p} (ends at ${coma(f)} s): there is no time to read it. Make it enter with the next shot (desde: ${coma(x)}) or before second ${coma(y)}.`],
  [/^El plano (\d+) \(([\d.,]+)–([\d.,]+) s, ([\d.,]+) s\) mete (\d+) palabras de título, cartela, aviso o subtítulo y caben (\d+) \(3 por segundo\): (.*)\. Recorta o pasa un texto al plano siguiente\.$/s,
    (_, p, a, b, d, n, k, l) => `Shot ${p} (${coma(a)}–${coma(b)} s, ${coma(d)} s) packs ${n} words of title, caption card, notice or subtitle and ${k} fit (3 per second): ${l}. Cut some or move a text to the next shot.`],
  [/^(«.*») se lee ([\d.,]+) s de los ([\d.,]+) s que necesita \(en pantalla ([\d.,]+)–([\d.,]+) s, pintado ([\d.,]+)–([\d.,]+) s: .*\)\..*$/s,
    (_, c, a, b, d, h, p1, p2) => `${c} is readable for ${coma(a)} s of the ${coma(b)} s it needs (on screen ${coma(d)}–${coma(h)} s, drawn ${coma(p1)}–${coma(p2)} s: camera cuts and the frame take the rest). ` +
      'Bring its entry forward to the start of the shot, extend it to the next cut or move it to the shot where it is visible (ajustar_lectura does it automatically).'],
  [/^(«.*») y («.*») están a la vez en el mismo hueco de pantalla \(([\d.,]+)–([\d.,]+) s\): .*$/s,
    (_, a, b, d, h) => `${a} and ${b} are in the same screen slot at the same time (${coma(d)}–${coma(h)} s): they overlap and neither can be read. The second one enters when the first leaves (recortar_vidas does it automatically, respecting both reading times).`],
  [/^(«.*») \((\w+)\): elemento persistente sin motivo: (se queda hasta el final|dura ([\d.,]+) s de ([\d.,]+)) y cruza (\d+) planos, pero (?:solo los planos (.+) lo nombran|ningún texto lo nombra)\. .*$/s,
    (_, n, t, _q, v, d, k, pl) => `${n} (${TIPO_EL[t] ?? t}): persistent element with no reason: ${v ? `lasts ${coma(v)} s of ${coma(d)}` : 'stays until the end'} and crosses ${k} shots, but ` +
      `${pl ? `only shots ${pl} name it` : 'no text names it'}. Make it appear when the narration deals with it and leave afterwards: recortar_vidas() fits its desde/hasta to those shots (or, if it is the protagonist, set "fijo": true).`],
  // ── Puntuación de dirección (evaluarDireccion) ──
  [/^\[(\w+)\] (.+) → (.+)$/s, (_, c, p, k) => `[${CRITERIO[c] ?? c}] ${traducirMensaje(p)} → ${traducirMensaje(k)}`],
  [/^(\d+) plano\(s\) de más de 7,5 s \((.+)\)$/, (_, n, l) => `${n} shot(s) longer than 7.5 s (${l})`],
  [/^Pártelos con planos_de_camara en planos de 4–6 s: .*$/s, () => 'Split them with planos_de_camara into 4–6 s shots: each cut changes bearing by 15–45° and scale, and introduces a piece.'],
  [/^(\d+) plano\(s\) de menos de 2,5 s: no da tiempo a leerlos$/, (_, n) => `${n} shot(s) shorter than 2.5 s: there is no time to read them`],
  [/^Únelos al plano vecino \(encadenar\) o dales 4 s\.$/, () => 'Join them to the neighbouring shot (encadenar) or give them 4 s.'],
  [/^(\d+) plano\(s\) donde solo entra un título \((.+)\): el mapa no enseña nada nuevo$/, (_, n, l) => `${n} shot(s) where only a title enters (${l}): the map shows nothing new`],
  [/^Que cada plano estrene algo EN el mapa .*$/s, () => 'Make each shot introduce something ON the map that proves what the title says: the territory (layer or country with hatching), a pin of the named place, a route or a figure next to what it measures.'],
  [/^(\d+) títulos a mitad de vídeo usados como subtítulos: .*$/, (_, n) => `${n} titles mid-video used as subtitles: the eye reads the bottom and does not look at the map`],
  [/^Título solo de gancho .*$/s, () => 'Titles only for the hook (0–3.5 s) and the ending; in between, short texts (2–4 words) or figures next to what they explain.'],
  [/^(\d+) plano\(s\) con más de 5 piezas a la vez \((.+)\)$/, (_, n, l) => `${n} shot(s) with more than 5 pieces at once (${l})`],
  [/^Deja 2–4 piezas por plano: .*$/, () => 'Keep 2–4 pieces per shot: one protagonist; the rest out or in another shot.'],
  [/^Solo una cifra con unidad en todo el vídeo$/, () => 'Only one figure with a unit in the whole video'],
  [/^Ninguna cifra con unidad en todo el vídeo \(las fechas no argumentan\)$/, () => 'No figure with a unit in the whole video (dates make no argument)'],
  [/^Da 2–3 datos con unidad y fuente: .*$/s, () => 'Give 2–3 data points with unit and source: the area of the territory (listar_capas({buscar}) → «≈ X km²»), a distance (medir) or a figure from the user, next to what they measure.'],
  [/^El territorio reclamado es un círculo inventado, no el real$/, () => 'The claimed territory is an invented circle, not the real one'],
  [/^listar_capas\(\{buscar: "<territorio o país>"\}\) y anadir_capa .*$/s, () => 'listar_capas({buscar: "<territory or country>"}) and anadir_capa «disputados» with that category and hatching (or the whole country with hatching); delete the circular zone and give its area in km² with «≈».'],
  [/^(\d+) promesa\(s\) del plan sin montar: (.*)$/s, (_, n, l) => `${n} promise(s) of the plan not built: ${l}`],
  [/^Monta cada cifra prometida .*$/, () => 'Build each promised figure or rewrite the plan without it (escribir_plan) and say so in the report.'],
  [/^Hay cifras y la línea de fuente no dice de dónde salen$/, () => 'There are figures and the source line does not say where they come from'],
  [/^configurar_estilo\(\{fuente\}\) con la fuente de cada cifra\.$/, () => 'configurar_estilo({fuente}) with the source of each figure.'],
  // La lista son trozos de 60 letras de los fallos en español: en inglés quedan solo los textos citados.
  [/^(\d+) rótulo\(s\) que no se leen bien: (.*)$/s, (_, n, l) => `${n} label(s) that do not read well: ${[...new Set([...l.matchAll(/«[^»]*»/g)].map((x) => x[0]))].slice(0, 3).join(' · ')}`],
  [/^Mueve, acorta o cambia de tiempo cada rótulo .*$/, () => 'Move, shorten or retime each label until revisar_proyecto no longer flags it.'],
  [/^El final no dice nada: .*$/, () => 'The ending says nothing: there is no conclusion on screen in the last 2 seconds'],
  [/^Cierra con un título o texto que diga qué está en juego .*$/, () => "End with a title or text that says what is at stake (the key fact), until the last frame."],
  [/^El cierre repite el título del principio$/, () => 'The ending repeats the opening title'],
  [/^Cierra con la conclusión \(qué está en juego\), no con el título\.$/, () => 'End with the conclusion (what is at stake), not with the title.'],
  // ── Avisos de cámara (servidor/direccion.mjs, planos-cine.mjs) ──
  [/^Corte en ([\d.]+) s casi sin cambio de encuadre \(rumbo (\d+)°, zoom ([\d.,]+)\): .*$/s,
    (_, t, r, z) => `Cut at ${t} s with almost no change of framing (bearing ${r}°, zoom ${coma(z)}): it looks like a jump. Change the bearing by 15–45° or the zoom by 0.5–1.5, or remove the cut (encadenar: true).`],
  [/^El plano de ([\d.]+) a ([\d.]+) s dura ([\d.]+) s sin corte: CaspianReport corta cada 4–6 s\. .*$/s,
    (_, a, b, d) => `The shot from ${a} to ${b} s lasts ${d} s without a cut: CaspianReport cuts every 4–6 s. Split it into shots (planos_de_camara cuts automatically).`],
  [/^Reel, plano (\d+) \(([\d.]+)–([\d.]+) s\): (.+)$/s, (_, n, a, b, x) => `Reel, shot ${n} (${a}–${b} s): ${traducirMensaje(x)}`],
  [/^Plano de ([\d.]+) a ([\d.]+) s: (.+)$/s, (_, a, b, x) => `Shot from ${a} to ${b} s: ${traducirMensaje(x)}`],
  [/^el zoom va a ([\d.,]+) niveles\/s \(aviso desde ([\d.,]+); CaspianReport 0,03–0,06\)\. .*$/s,
    (_, a, b) => `zoom moves at ${coma(a)} levels/s (warning from ${coma(b)}; CaspianReport 0.03–0.06). For a big zoom change, cut to a new shot instead of moving the camera.`],
  [/^gira a ([\d.,]+)°\/s \(aviso desde ([\d.,]+)°\/s; CaspianReport ~0,75°\/s\)\. .*$/s,
    (_, a, b) => `rotates at ${coma(a)}°/s (warning from ${coma(b)}°/s; CaspianReport ~0.75°/s). A big change of bearing goes in the cut.`],
  [/^se desplaza ([\d.,]+) anchos de pantalla\/s \(aviso desde ([\d.,]+); .*$/s,
    (_, a, b) => `pans ${coma(a)} screen widths/s (warning from ${coma(b)}; CaspianReport drift 0.034–0.044). Cut to the new place, pull the camera back or use vuelo: true for a long jump.`],
  [/^la inclinación cambia ([\d.,]+)°\/s; .*$/s, (_, a) => `tilt changes ${coma(a)}°/s; CaspianReport keeps it fixed within the shot (55–60°). Change the tilt in the cut.`],
  [/^orbita_choque en ([\d.,]+) s: zoom ([\d.,]+) para que quepan las (\d+) posiciones en (9:16|el encuadre)\.$/,
    (_, t, z, n, f) => `orbita_choque at ${coma(t)} s: zoom ${coma(z)} so all ${n} positions fit ${f === '9:16' ? 'in 9:16' : 'in frame'}.`],
  [/^la cámara está quieta\. .*$/, () => 'the camera is still. CaspianReport never stops it: use a shot type (establecer, deriva, orbita).'],
  [/^Rumbo de más de ±(\d+)° en (.+) s: .*$/s, (_, r, l) => `Bearing beyond ±${r}° at ${l} s: the relief light comes from below and mountains read inverted. Keep it between −60° and 60°.`],
  [/^Inclinación por debajo de (\d+)° en (.+) s: .*$/s, (_, r, l) => `Tilt below ${r}° at ${l} s: the atlas reads in perspective (58° by default, 60–65° in 9:16).`],
  [/^Inclinación de más de (\d+)° en (.+) s: asoma el horizonte \(el editor la limita\)\.$/, (_, r, l) => `Tilt above ${r}° at ${l} s: the horizon shows (the editor limits it).`],
  [/^Hilera de (\d+) fichas: un frente de la referencia lleva 8–30\.$/, (_, n) => `Row of ${n} tokens: a front line in the reference has 8–30.`],
  [/^Reel: ningún título en los 2 primeros segundos .*$/, () => 'Reel: no title in the first 2 seconds (hook, §7.7). Put the title from second 0.'],
  [/^Reel: el primer plano no se mueve .*$/, () => 'Reel: the first shot does not move and there is no cut before 2 s (hook, §7.7): start with a zoom or a pan.'],
  [/^dura ([\d.,]+) s; en el reel van de 2,5 a 4 s .*$/s, (_, d) => `lasts ${coma(d)} s; in the reel shots run 2.5 to 4 s (warning outside 2–4.5; §7.6). Split it with a cut or join it to its neighbour.`],
  [/^el zoom llega a ([\d.,]+)× por segundo .*$/, (_, z) => `zoom reaches ${coma(z)}× per second (max. 1.5×; §7.3). Lengthen the shot or zoom in less.`],
  [/^el paneo llega a (\d+) px\/s .*$/, (_, v) => `the pan reaches ${v} px/s (max. 270 px/s, 25 % of the width; §7.4). Cut to the new place or travel less.`],
  // ── Avisos sueltos de herramientas (servidor/mcp.mjs, catalogo3d.mjs) ──
  [/^(.+): (\w{3}) no figura entre sus usuarios \((.+)\)\. Fiel a la realidad: usa una pieza que ese país tenga \(buscar_modelos_3d\(\{pais: "(\w{3})"\}\)\)\.$/s,
    (_, p, i, l, i2) => `${p}: ${i} is not among its users (${l}). To stay true to reality, use a piece that country has (buscar_modelos_3d({pais: "${i2}"})).`],
  [/^Peana en el atlas: CaspianReport usa fichas hexagonales de pie, sin peana\.$/, () => 'Plinth in the atlas: CaspianReport uses standing hexagonal tokens, without a plinth.'],
  [/^Foco en el atlas: .*$/s, () => 'Focus in the atlas: CaspianReport does not dim the rest of the map (Iran and Qatar in the same cream in f_0004). Highlight with a side colour.'],
  [/^Flecha de ataque en el atlas: .*$/s, () => 'Attack arrow in the atlas: CaspianReport hardly uses arrows; the advance is told with colour that spreads (territory with sweep) or a moving front.'],
  [/^Combate urbano: la ciudad 3D está apagada .*$/s, () => 'Urban combat: the 3D city is switched off in the project options; fire and smoke will show but not the damage to the buildings (turn on «ciudad3d» or use a style with a city).'],
  [/^Resolución o fps altos: .*$/s, () => 'High resolution or fps: call estimar_render before exporting (4K/60 takes ≈ 8× 1080p/30 and uses a lot of memory).'],
  [/^Nada con esos criterios\. .*$/, () => 'Nothing matches those criteria. Try fewer words, in English, or only by country or type.'],
  [/^No hay fronteras de (.+): se muestra (.+), la instantánea más cercana\.$/, (_, a, b) => `There are no borders for ${anio(a)}: showing ${anio(b)}, the closest snapshot.`],
  [/^(.+) → se muestra (.+) \(instantánea más cercana\)\.$/, (_, a, b) => `${anio(a)} → showing ${anio(b)} (closest snapshot).`],
  [/^El Paleolítico no admite cambios de año \(no hay estados que fundir\): se ignoran\.$/, () => 'The Palaeolithic takes no year changes (there are no states to fade between): ignored.'],
  [/^No entiendo la época «(.+)»\. Usa un año .*$/, (_, a) => `I don't understand the era “${a}”. Use a year (−500 = 500 BC) or: Palaeolithic, Neolithic, Antiquity, Roman Empire, Middle Ages, 1750, 1800, First/Second World War, Cold War, today.`],
  [/^No hay fronteras de (.+): se usan las de (.+) \(las más cercanas\)\.$/, (_, a, b) => `There are no borders for ${anio(a)}: those of ${anio(b)} are used (the closest).`],
  [/^"(.+)" no está en (-?\d+)(?: \(¿(.+)\?\))?: no se pinta\.$/, (_, n, a, p) => `"${n}" does not exist in ${a}${p ? ` (${p}?)` : ''}: it is not drawn.`],
  [/^"(.+)" es de uso NO comercial \((.+)\)\.(.*)$/s, (_, n, l, r) => `"${n}" is for NON-commercial use only (${l}).${r}`],
  [/^Selección por relevancia, no un censo; .*$/, () => 'A selection by relevance, not a census; operator and type according to Wikidata (may be missing or outdated); no troop numbers.'],
];

const anio = (a) => String(a).replace(/(\d+) a\. C\./, '$1 BC').replace(/(\d+) d\. C\./, 'AD $1');

/** Un mensaje del servidor al inglés; si no tiene patrón, sale igual. */
export function traducirMensaje(m) {
  if (typeof m !== 'string') return m;
  for (const [re, f] of PATRONES) {
    const r = m.match(re);
    if (r) return f(...r);
  }
  return m;
}

/** Copia de una respuesta de herramienta con sus mensajes en inglés (solo las claves de CLAVES; el resto, datos). */
export function mensajesEnIngles(t, clave = null) {
  if (typeof t === 'string') return clave === null || CLAVES.has(clave) ? traducirMensaje(t) : t;
  if (Array.isArray(t)) return t.map((x) => mensajesEnIngles(x, clave));
  if (!t || typeof t !== 'object') return t;
  const out = {};
  for (const [k, v] of Object.entries(t)) out[k] = mensajesEnIngles(v, k);
  return out;
}
