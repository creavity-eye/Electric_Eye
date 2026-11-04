// Chat con Claude dentro del editor. El servidor local (servidor/chat.mjs) lanza Claude Code con las herramientas
// de Electric Eye y devuelve el avance línea a línea (texto, acciones y errores).
const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Markdown mínimo de las respuestas: negritas, cursivas, código y listas con guion. */
const markdown = (t: string) => escapar(t)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/^- /gm, '• ');

/** 75 → "1:15". */
import {reloj, textoTiempo} from './encargos';
import {idiomaActual} from './i18n';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const CLAVE_PESTAÑA = 'ee-chat'; // '1' = Claude, '0' = Inspector (el nombre viene de cuando el chat era un panel aparte)
const leerPreferencia = () => {
  try {
    const v = localStorage.getItem(CLAVE_PESTAÑA);
    return v === '0' ? 'inspector' : v === '1' ? 'claude' : null;
  } catch {
    return null; // sin almacenamiento: se usa la pestaña por defecto
  }
};

/**
 * Columna derecha: pestaña «Inspector» (edición a mano) o «Claude» (chat). Con recordar, la elección se guarda (solo
 * cuando la elige el usuario; al seleccionar un elemento el editor muestra el inspector sin cambiar la preferencia).
 */
export const verPestaña = (cual: 'inspector' | 'claude', recordar = false) => {
  const claude = cual === 'claude';
  $('chat').hidden = !claude;
  $('panel-inspector').hidden = claude;
  for (const [id, activa] of [['pest-inspector', !claude], ['pest-claude', claude]] as const) {
    $(id).classList.toggle('activo', activa);
    $(id).setAttribute('aria-selected', String(activa));
  }
  $('b-chat').classList.toggle('activo', claude);
  if (recordar) {
    try {
      localStorage.setItem(CLAVE_PESTAÑA, claude ? '1' : '0');
    } catch {
      /* sin almacenamiento: da igual */
    }
  }
  if (claude && recordar) $<HTMLTextAreaElement>('chat-texto').focus();
};

/** Idioma del vídeo que pide el chat (selector «Vídeo: ES/EN»): el que elija el usuario o, si no ha elegido, el de la interfaz. */
/**
 * Atajo local del chat: pedidos que el editor resuelve solo, sin llamar a Claude ni gastar API («añade los ferrocarriles
 * de 1900» → src/capas-datos.ts). Devuelve la respuesta que se enseña, o null si el mensaje va a Claude.
 */
let atajo: ((mensaje: string) => Promise<string | null>) | null = null;
export const fijarAtajoChat = (fn: typeof atajo) => (atajo = fn);

let idiomaVideoElegido: 'es' | 'en' | null = null;
export const idiomaVideo = (): 'es' | 'en' => idiomaVideoElegido ?? (idiomaActual() === 'en' ? 'en' : 'es');

export const iniciarChat = () => {
  const selIdioma = document.getElementById('chat-idioma-video') as HTMLSelectElement | null;
  if (selIdioma) {
    const sincronizar = () => { selIdioma.value = idiomaVideo(); };
    sincronizar();
    selIdioma.addEventListener('change', () => { idiomaVideoElegido = selIdioma.value === 'en' ? 'en' : 'es'; });
    // Mientras el usuario no elija, sigue al idioma de la interfaz.
    selIdioma.addEventListener('focus', sincronizar);
    window.addEventListener('ee-idioma', sincronizar);
  }
  const panel = $<HTMLElement>('chat');
  const lista = $<HTMLDivElement>('chat-mensajes');
  const texto = $<HTMLTextAreaElement>('chat-texto');
  const enviar = $<HTMLButtonElement>('chat-enviar');
  let ocupado = false;

  const añadir = (clase: string, contenido: string) => {
    const d = document.createElement('div');
    d.className = `chat-msg ${clase}`;
    if (clase === 'claude') d.innerHTML = markdown(contenido);
    else d.textContent = contenido;
    lista.appendChild(d);
    lista.scrollTop = lista.scrollHeight;
    return d;
  };

  $('pest-inspector').addEventListener('click', () => verPestaña('inspector', true));
  $('pest-claude').addEventListener('click', () => verPestaña('claude', true));
  // El botón de la barra lleva a la pestaña de Claude (y, si ya está en ella, vuelve al inspector).
  $('b-chat').addEventListener('click', () => verPestaña(panel.hidden ? 'claude' : 'inspector', true));
  // Pestaña al arrancar: la última que eligió el usuario; la primera vez, el chat (la forma principal de trabajar).
  verPestaña(leerPreferencia() === 'inspector' ? 'inspector' : 'claude');
  // Desplegable «Plantillas»: rellena el cuadro con el pedido de ejemplo (editable) de public/plantillas-chat.json.
  const plantillas = $<HTMLSelectElement>('chat-plantillas');
  // En inglés (botón «EN»), títulos y pedidos en inglés (campos *_en del JSON); se repinta al cambiar de idioma.
  type Plantilla = {id: string; titulo: string; ejemplo: string; ejemplo_vertical?: string; titulo_en?: string; ejemplo_en?: string;
    ejemplo_vertical_en?: string; variantes?: {id: string; titulo: string; ejemplo: string; titulo_en?: string; ejemplo_en?: string}[]};
  fetch('/plantillas-chat.json')
    .then((r) => (r.ok ? (r.json() as Promise<Plantilla[]>) : []))
    .then((lista) => {
      const pintar = () => {
        const en = idiomaActual() === 'en';
        while (plantillas.options.length > 1) plantillas.remove(1);
        // Cada plantilla, en horizontal (16:9) y en vertical (9:16, reel): el pedido de ejemplo de cada formato.
        for (const t of lista) {
          const titulo = en ? t.titulo_en ?? t.titulo : t.titulo;
          plantillas.add(new Option(`${titulo} · 16:9`, en ? t.ejemplo_en ?? t.ejemplo : t.ejemplo));
          const vert = en ? t.ejemplo_vertical_en ?? t.ejemplo_vertical : t.ejemplo_vertical;
          if (vert) plantillas.add(new Option(`${titulo} · 9:16`, vert));
          // Variantes probadas de la misma plantilla (Batalla histórica: Gaugamela, Hastings, Waterloo), con su pedido.
          for (const v of t.variantes ?? []) plantillas.add(new Option(`${titulo.replace(/\s*\([^)]*\)$/, '')}: ${en ? v.titulo_en ?? v.titulo : v.titulo} · 16:9`, en ? v.ejemplo_en ?? v.ejemplo : v.ejemplo));
        }
      };
      pintar();
      $('b-idioma')?.addEventListener('click', () => setTimeout(pintar, 0));
      plantillas.addEventListener('change', () => {
        if (!plantillas.value) return;
        texto.value = plantillas.value;
        plantillas.selectedIndex = 0;
        texto.focus();
        texto.setSelectionRange(texto.value.length, texto.value.length);
      });
    })
    .catch(() => {
      plantillas.hidden = true;
    });
  $('chat-nuevo').addEventListener('click', async () => {
    await fetch('/api/chat/nuevo', {method: 'POST'}).catch(() => undefined);
    lista.replaceChildren();
    añadir('claude', 'Conversación nueva. ¿Qué mapa hacemos?');
  });

  const mandar = async () => {
    const mensaje = texto.value.trim();
    if (!mensaje || ocupado) return;
    const local = atajo ? await atajo(mensaje).catch(() => null) : null;
    if (local) {
      texto.value = '';
      añadir('yo', mensaje);
      const r = añadir('claude', local);
      r.classList.add('local');
      r.append(Object.assign(document.createElement('small'), {className: 'chat-local',
        textContent: idiomaActual() === 'en' ? 'Done in the editor, without calling Claude.' : 'Hecho en el editor, sin llamar a Claude.'}));
      lista.scrollTop = lista.scrollHeight;
      return;
    }
    ocupado = true;
    document.body.dataset.chatOcupado = '1'; // no recargar la página mientras Claude trabaja
    // Mientras trabaja, el botón sirve para pararlo.
    enviar.textContent = 'Detener';
    enviar.classList.add('detener');
    texto.value = '';
    añadir('yo', mensaje);
    const espera = añadir('estado', '');
    const inicio = performance.now();
    let cambios = 0;
    let paso = '';
    const pintarEstado = (fin = false) => {
      const t = reloj((performance.now() - inicio) / 1000);
      espera.textContent = fin
        ? (idiomaActual() === 'en' ? `⏱ Time: ${t}  ·  ✏️ Changes: ${cambios}` : `⏱ Tiempo: ${t}  ·  ✏️ Modificaciones: ${cambios}`)
        : `${paso ? `${paso}\n` : ''}⏱ ${t}  ·  ✏️ ${cambios} ${idiomaActual() === 'en' ? 'changes' : 'modificaciones'}`;
    };
    pintarEstado();
    const tic = window.setInterval(() => pintarEstado(), 1000);
    try {
      const r = await fetch('/api/chat', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mensaje, idioma: idiomaActual(), idiomaVideo: idiomaVideo()})});
      if (!r.ok || !r.body) throw new Error(r.status === 404 ? 'el servidor de chat no está en marcha en esta página' : `error ${r.status}`);
      const lector = r.body.getReader();
      const dec = new TextDecoder();
      let resto = '';
      for (;;) {
        const {done, value} = await lector.read();
        if (done) break;
        resto += dec.decode(value, {stream: true});
        const lineas = resto.split('\n');
        resto = lineas.pop() ?? '';
        for (const l of lineas) {
          if (!l.trim()) continue;
          let ev: {tipo: string; texto?: string; modifica?: boolean; n?: number; total?: number};
          try {
            ev = JSON.parse(l);
          } catch {
            continue; // una línea mal formada (p. ej. un aviso suelto del servidor) no corta la conversación
          }
          if (ev.tipo === 'fase') {
            paso = `Paso ${ev.n} de ${ev.total} · ${ev.texto}`;
            pintarEstado();
          } else if (ev.tipo === 'texto') añadir('claude', ev.texto ?? '');
          else if (ev.tipo === 'ocupado') {
            // Otro encargo seguía en marcha (p. ej. tras recargar la pestaña): se ve su avance aquí y el mensaje vuelve al cuadro.
            añadir('estado', ev.texto ?? '');
            if (!texto.value) texto.value = mensaje;
          }
          else if (ev.tipo === 'accion') {
            if (ev.modifica) cambios++;
            // Acciones repetidas seguidas (comprobar la exportación…) se agrupan: "· Comprobando ×4".
            const previo = espera.previousElementSibling as HTMLDivElement | null;
            if (previo && previo.dataset.accion === ev.texto) {
              const n = Number(previo.dataset.n ?? 1) + 1;
              previo.dataset.n = String(n);
              previo.textContent = `· ${ev.texto} ×${n}`;
            } else {
              añadir('accion', `· ${ev.texto}`).dataset.accion = ev.texto;
            }
            lista.appendChild(espera); // el contador siempre al final
          }
          else if (ev.tipo === 'error') añadir('error', ev.texto ?? 'Error');
        }
      }
    } catch (e) {
      añadir('error', `No pude hablar con Electric Eye: ${(e as Error).message || 'el servidor no responde'}. Abre «Iniciar Electric Eye» y deja su ventana abierta.`);
    } finally {
      window.clearInterval(tic);
      pintarEstado(true);
      lista.appendChild(espera);
      lista.scrollTop = lista.scrollHeight;
      ocupado = false;
      delete document.body.dataset.chatOcupado;
      enviar.disabled = false;
      enviar.textContent = 'Enviar';
      enviar.classList.remove('detener');
    }
  };

  // Tiempo de render: el editor avisa al empezar y al terminar cada exportación.
  let render: {nodo: HTMLDivElement; tic: number; inicio: number} | null = null;
  let avance: {hecho: number; total: number; restante?: number | null; cuando: number} | null = null;
  window.addEventListener('ee-render-progreso', (e) => (avance = {...(e as CustomEvent).detail, cuando: Date.now()}));
  window.addEventListener('ee-exportacion', (e) => {
    const d = (e as CustomEvent).detail as {fase: string; inicio: number; segundos?: number; ruta?: string; mb?: number; error?: string; calidad?: string; tarjeta?: string};
    if (d.fase === 'renderizando' && !render) {
      const nodo = añadir('estado render', '');
      avance = null;
      const pintar = () => {
        const pct = avance?.total ? ` ${Math.round((avance.hecho / avance.total) * 100)} %` : '';
        const falta = avance?.restante != null ? Math.max(0, avance.restante - (Date.now() - avance.cuando) / 1000) : null;
        nodo.textContent = `🎬 ${idiomaActual() === 'en' ? 'Rendering' : 'Renderizando'}…${pct} · ${textoTiempo((Date.now() - d.inicio) / 1000, falta)}`;
      };
      pintar();
      render = {nodo, tic: window.setInterval(pintar, 1000), inicio: d.inicio};
      return;
    }
    if (d.fase !== 'renderizando') {
      const r = render ?? {nodo: añadir('estado render', ''), tic: 0, inicio: d.inicio};
      window.clearInterval(r.tic);
      const seg = d.segundos ?? (Date.now() - r.inicio) / 1000;
      r.nodo.textContent = d.fase === 'listo'
        ? `🎬 Render: ${reloj(seg)}${d.mb ? `  ·  ${d.mb} MB` : ''}${d.ruta ? `\n📁 ${d.ruta}` : ''}${d.calidad ? `\n🔎 ${d.calidad}` : ''}${d.tarjeta ? `\n${d.tarjeta}` : ''}`
        : idiomaActual() === 'en' ? `🎬 The render failed after ${reloj(seg)}: ${d.error ?? ''}` : `🎬 El render falló tras ${reloj(seg)}: ${d.error ?? ''}`;
      render = null;
    }
  });

  // Sugerencias de un clic: rellenan el cuadro para editar o enviar.
  lista.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-texto]') as HTMLButtonElement | null;
    if (!b) return;
    texto.value = (idiomaActual() === 'en' ? b.dataset.textoEn : undefined) ?? b.dataset.texto ?? '';
    texto.focus();
  });

  $('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (ocupado && (e as SubmitEvent).submitter === enviar) {
      enviar.disabled = true;
      enviar.textContent = 'Deteniendo…';
      void fetch('/api/chat/detener', {method: 'POST'}).catch(() => undefined);
      return;
    }
    void mandar();
  });
  texto.addEventListener('keydown', (e) => {
    e.stopPropagation(); // los atajos del editor (Espacio, K, Supr…) no deben saltar mientras escribes
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void mandar();
    }
  });
};
