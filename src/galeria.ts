// Pantalla de inicio: galería de escenarios precargados y cola de renders.
//
// Tres pestañas en la barra superior: Escenarios (inicio) → Editor → Renders. La galería y la cola son capas que
// tapan el editor sin desmontarlo (el mapa sigue vivo debajo y no hay que redimensionarlo al volver).
//
// Los escenarios se leen de public/escenarios/indice.json:
//   [{id, numero, titulo, tesis, duracion, miniatura: {h, v}, proyectos: {h, v}, fuentes, avisos, momento?}]
// «Abrir» carga el proyecto 16:9 o 9:16 en el editor; «Renderizar» lo encarga al servidor de render
// (POST /api/render/lote; si el servidor es anterior, POST /api/render uno a uno) con la carpeta
// Escenarios/<NN Título> dentro de la carpeta de salidas.
import './galeria.css';
import {anchoReferencia} from './camara';
import {reloj, type Trabajo} from './encargos';
import {idiomaActual} from './i18n';
import {normalizar, nuevoId, type Proyecto} from './proyecto';
import {cargarTablaEscenarios, proyectoEnIngles} from './textos-video';

export type Formato = 'h' | 'v';
export type Vista = 'escenarios' | 'ciudades' | 'historia' | 'cadenas' | 'editor' | 'renders';

export interface Escenario {
  id: string; numero: number; titulo: string; subtitulo?: string; tesis: string; duracion: number;
  /** Título, subtítulo y tesis en inglés (interfaz «EN»). */
  titulo_en?: string; subtitulo_en?: string; tesis_en?: string;
  /** Fuentes y avisos en inglés (encargo F, parte 3), con los mismos puntos «·» que en español. */
  fuentes_en?: string; avisos_en?: string;
  miniatura: Record<Formato, string>; proyectos: Record<Formato, string>;
  /** Segundo del fotograma de la miniatura (lo usa scripts/miniaturas-escenarios.mjs). */
  momento?: number;
  fuentes?: string; avisos?: string;
}

/** Trabajo tal como lo devuelve /api/render/cola (más datos que /api/render/estado). */
type TrabajoCola = Trabajo & {titulo?: string | null; nombre?: string; carpeta?: string; archivo?: string; posicion?: number;
  empiezaEn?: number | null; encargado?: number; nota?: string; indice?: number};
type Cola = {trabajos: TrabajoCola[]; restanteTotal: number | null; modo: 'cola' | 'estado' | 'sin-servidor'};

interface Opciones {
  /** Carga un proyecto en el editor (cargarProyecto de main.ts). */
  /** `momento`: segundo en que dejar el cabezal al abrir (en t = 0 casi nada ha entrado aún y la vista parece vacía). */
  abrir: (p: Proyecto, momento?: number) => void;
  avisar: (texto: string) => void;
}

const FORMATOS: Record<Formato, {nombre: string; corto: string; icono: string; medida: string}> = {
  h: {nombre: 'Horizontal', corto: '16:9', icono: '▭', medida: '1920×1080'},
  v: {nombre: 'Vertical', corto: '9:16', icono: '▯', medida: '1080×1920'},
};
const FASES: Record<string, string> = {
  'en cola': 'En cola', preparando: 'Preparando', renderizando: 'Renderizando', cerrando: 'Guardando',
  listo: 'Listo', error: 'Error', cancelado: 'Cancelado', rechazado: 'Rechazado', reintentando: 'Reintentando (corte de red)',
};
const TERMINADAS = new Set(['listo', 'error', 'cancelado', 'rechazado']);
const CLAVE_VISTA = 'electric-eye:vista';
const CLAVE_FORMATOS = 'electric-eye:formatos-escenarios';

const nn = (n: number) => String(n).padStart(2, '0');
/** Carpeta del escenario dentro de salidas (la arma igual el servidor con `escenario: {n, titulo}`). */
const carpetaDe = (e: Escenario) => `Escenarios/${nn(e.numero)} ${e.titulo}`;
const conBarrasWindows = (s: string) => s.replace(/\//g, '\\');
/** «≈ 4 min», «≈ 1 h 20 min». */
const duracionLarga = (s: number) => {
  if (s < 90) return `≈ ${Math.max(1, Math.round(s))} s`;
  const min = Math.round(s / 60);
  return min < 60 ? `≈ ${min} min` : `≈ ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
};
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const crear = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  return n;
};
const botonDe = (texto: string, clase = '', titulo = '') => {
  const b = crear('button', clase, texto);
  b.type = 'button';
  if (titulo) b.title = titulo;
  return b;
};

/** Lee una respuesta JSON; null si el servidor no la tiene (404) o devuelve otra cosa (p. ej. la página). */
const jsonDe = async <T>(r: Response | null): Promise<T | null> => {
  if (!r?.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
  try {
    return (await r.json()) as T;
  } catch {
    return null;
  }
};

export const iniciarGaleria = (o: Opciones) => {
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const capaGaleria = $('galeria');
  const capaRenders = $('renders');
  const pestanas = [...document.querySelectorAll<HTMLButtonElement>('#pestanas [data-vista]')];
  let vista: Vista = 'escenarios';
  let escenarios: Escenario[] = [];
  let errorIndice = '';
  let formatos: Formato[] = ['h', 'v'];
  try {
    const f = JSON.parse(localStorage.getItem(CLAVE_FORMATOS) ?? '[]') as Formato[];
    if (Array.isArray(f) && f.length && f.every((x) => x === 'h' || x === 'v')) formatos = f;
  } catch {
    /* sin almacenamiento: los dos formatos */
  }

  // Textos del escenario en el idioma de la interfaz (los de la tarjeta no pasan por el diccionario de i18n).
  const en = () => idiomaActual() === 'en';
  const tituloDe = (e: Escenario) => (en() && e.titulo_en) || e.titulo;
  const tesisDe = (e: Escenario) => (en() && e.tesis_en) || e.tesis;
  /** Con la interfaz en inglés, el escenario se abre y se renderiza en inglés (src/textos-video.ts). */
  const enIdioma = async (p: Proyecto) => (en() ? proyectoEnIngles(p, await cargarTablaEscenarios()) : p);

  // ── Proyectos y estimaciones (en caché: el índice no cambia mientras la pestaña está abierta) ──────────
  const proyectos = new Map<string, Promise<Proyecto>>();
  const proyectoDe = (e: Escenario, f: Formato) => {
    const clave = `${e.id}:${f}`;
    if (!proyectos.has(clave)) {
      const pr = fetch(new URL(e.proyectos[f], document.baseURI), {cache: 'no-store'})
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`no encuentro ${e.proyectos[f]} (${r.status})`))))
        .then((d: Partial<Proyecto>) => normalizar(d));
      pr.catch(() => proyectos.delete(clave)); // un fallo de red no se queda guardado
      proyectos.set(clave, pr);
    }
    return proyectos.get(clave) as Promise<Proyecto>;
  };
  const estimaciones = new Map<string, Promise<number | null>>();
  const estimar = (e: Escenario, f: Formato) => {
    const clave = `${e.id}:${f}`;
    if (!estimaciones.has(clave)) {
      estimaciones.set(clave, proyectoDe(e, f)
        .then((p) => fetch('/api/render/estimar', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({proyecto: p})}))
        .then((r) => jsonDe<{segundos: number}>(r))
        .then((d) => (d && Number.isFinite(d.segundos) ? d.segundos : null))
        .catch(() => null));
    }
    return estimaciones.get(clave) as Promise<number | null>;
  };

  // ── Pestañas ───────────────────────────────────────────────────────────────────────────────
  const mostrar = (v: Vista) => {
    vista = v;
    document.body.dataset.vista = v;
    capaGaleria.hidden = v !== 'escenarios';
    capaRenders.hidden = v !== 'renders';
    const capaCiudades = document.getElementById('ciudades');
    if (capaCiudades) capaCiudades.hidden = v !== 'ciudades';
    const capaHistoria = document.getElementById('historia');
    if (capaHistoria) capaHistoria.hidden = v !== 'historia';
    const capaCadenas = document.getElementById('cadenas');
    if (capaCadenas) capaCadenas.hidden = v !== 'cadenas';
    for (const b of pestanas) b.setAttribute('aria-selected', String(b.dataset.vista === v));
    try {
      sessionStorage.setItem(CLAVE_VISTA, v);
    } catch {
      /* sin almacenamiento */
    }
    if (v === 'renders') void refrescarCola();
    // La galería de ciudades (src/galeria-ciudades.ts) se monta la primera vez que se enseña.
    document.dispatchEvent(new CustomEvent('ee-vista', {detail: v}));
    // El mapa no cambia de tamaño (la galería solo lo tapa), pero por si la ventana cambió mientras tanto:
    if (v === 'editor') window.dispatchEvent(new Event('resize'));
  };
  for (const b of pestanas) b.addEventListener('click', () => mostrar(b.dataset.vista as Vista));

  // Con la galería o la cola delante, los atajos del editor (Espacio, K, Supr, Ctrl+Z…) no deben tocar el
  // proyecto que hay debajo sin que se vea. Se paran aquí, en la fase de captura, antes que los de main.ts.
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && hojaAbierta) {
      cerrarHoja();
      ev.stopPropagation();
      return;
    }
    if (vista === 'editor' && !hojaAbierta) return;
    if ((ev.target as HTMLElement).closest('#chat')) return;
    ev.stopPropagation();
  }, true);

  // ── Hoja modal (confirmar render, fuentes) ─────────────────────────────────────────────────────
  let hojaAbierta: HTMLElement | null = null;
  const cerrarHoja = () => {
    hojaAbierta?.remove();
    hojaAbierta = null;
  };
  const abrirHoja = (titulo: string, ...contenido: HTMLElement[]) => {
    cerrarHoja();
    const velo = crear('div', 'gal-velo');
    const hoja = crear('div', 'gal-hoja');
    hoja.setAttribute('role', 'dialog');
    hoja.setAttribute('aria-modal', 'true');
    hoja.setAttribute('aria-label', titulo);
    hoja.append(crear('h2', '', titulo), ...contenido);
    velo.append(hoja);
    velo.addEventListener('mousedown', (ev) => {
      if (ev.target === velo) cerrarHoja();
    });
    document.body.append(velo);
    hojaAbierta = velo;
    (hoja.querySelector<HTMLElement>('button.primario') ?? hoja.querySelector('button'))?.focus();
    return hoja;
  };

  /** Selector de formatos (16:9 / 9:16) que nunca se queda vacío. */
  const selectorFormatos = (elegidos: Formato[], alCambiar: (f: Formato[]) => void) => {
    const caja = crear('div', 'gal-formatos');
    caja.setAttribute('role', 'group');
    caja.setAttribute('aria-label', 'Formatos');
    const pintar = () => {
      caja.replaceChildren(...(['h', 'v'] as Formato[]).map((f) => {
        const b = botonDe(`${FORMATOS[f].icono} ${FORMATOS[f].corto}`, 'gal-chip', `${FORMATOS[f].nombre} ${FORMATOS[f].medida}`);
        b.setAttribute('aria-pressed', String(elegidos.includes(f)));
        b.addEventListener('click', () => {
          const sin = elegidos.filter((x) => x !== f);
          elegidos = elegidos.includes(f) ? (sin.length ? sin : elegidos) : (['h', 'v'] as Formato[]).filter((x) => x === f || elegidos.includes(x));
          pintar();
          alCambiar(elegidos);
        });
        return b;
      }));
    };
    pintar();
    return caja;
  };

  /** Hoja de confirmación: cuántos vídeos, cuánto tardarán y dónde se guardan. Renderizar = encargar. */
  const confirmarRender = (lista: Escenario[]) => {
    let elegidos = [...formatos];
    const todos = lista.length > 1;
    const resumen = crear('dl', 'gal-resumen');
    const boton = botonDe('Renderizar', 'primario');
    const cancelar = botonDe('Cancelar');
    let pedido = 0;
    const actualizar = async () => {
      const n = lista.length * elegidos.length;
      boton.textContent = `Renderizar ${plural(n, 'vídeo', 'vídeos')}`;
      const metraje = lista.reduce((s, e) => s + e.duracion, 0) * elegidos.length;
      const fila = (dt: string, dd: string) => [crear('dt', '', dt), crear('dd', '', dd)];
      const carpeta = todos ? 'Salidas\\Escenarios\\ (una carpeta por escenario)' : `Salidas\\${conBarrasWindows(carpetaDe(lista[0]))}`;
      const calculando = crear('dd', 'gal-tenue', 'calculando…');
      resumen.replaceChildren(
        ...fila('Vídeos', todos ? `${n} (${plural(lista.length, 'escenario', 'escenarios')} × ${elegidos.map((f) => FORMATOS[f].corto).join(' y ')})`
          : elegidos.map((f) => `${FORMATOS[f].nombre} ${FORMATOS[f].medida}`).join(' + ')),
        ...fila('Metraje', `${reloj(metraje)} en total · 30 fps`),
        crear('dt', '', 'Tiempo estimado'), calculando,
        ...fila('Se guarda en', carpeta),
      );
      const yo = ++pedido;
      const tiempos = await Promise.all(lista.flatMap((e) => elegidos.map((f) => estimar(e, f))));
      if (yo !== pedido) return;
      if (tiempos.some((x) => x == null)) {
        calculando.textContent = 'desconocido (el servidor de render no responde)';
        calculando.className = 'gal-aviso';
      } else {
        const total = (tiempos as number[]).reduce((s, x) => s + x, 0);
        calculando.textContent = `${duracionLarga(total)} en este ordenador`;
        calculando.className = 'gal-fuerte';
      }
    };
    const nota = crear('p', 'gal-nota', 'Se hacen de uno en uno, en segundo plano: puedes seguir trabajando o cerrar la pestaña. El avance está en la pestaña Renders.');
    const error = crear('p', 'gal-error');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const acciones = crear('div', 'gal-hoja-acciones');
    acciones.append(cancelar, boton);
    const titulo = todos ? 'Renderizar todos los escenarios' : `Renderizar «${lista[0].titulo}»`;
    abrirHoja(titulo, selectorFormatos(elegidos, (f) => {
      elegidos = f;
      void actualizar();
    }), resumen, nota, error, acciones);
    void actualizar();
    cancelar.addEventListener('click', cerrarHoja);
    boton.addEventListener('click', async () => {
      boton.disabled = true;
      boton.textContent = 'Encargando…';
      error.hidden = true;
      try {
        const n = await encargar(lista, elegidos);
        cerrarHoja();
        o.avisar(`${plural(n, 'vídeo encargado', 'vídeos encargados')}. Puedes seguir el avance en Renders.`);
        mostrar('renders');
      } catch (err) {
        boton.disabled = false;
        void actualizar();
        error.textContent = err instanceof Error ? err.message : String(err);
        error.hidden = false;
      }
    });
  };

  /** Encarga los vídeos: en un lote si el servidor lo admite; si no, uno a uno. Devuelve cuántos entraron. */
  const encargar = async (lista: Escenario[], elegidos: Formato[]) => {
    const pedidos = await Promise.all(lista.flatMap((e) => elegidos.map(async (f) => {
      const p = await enIdioma(await proyectoDe(e, f).catch((err: Error) => {
        throw new Error(`No pude leer el escenario «${e.titulo}»: ${err.message}`);
      }));
      return {proyecto: p, anchoCss: anchoReferencia(p.ancho, p.alto), vista: null, carpeta: carpetaDe(e), nombre: e.titulo,
        escenario: {n: e.numero, titulo: e.titulo}};
    })));
    const sinServidor = new Error('El servidor de render no responde. Abre Electric Eye con «Iniciar Electric Eye» y vuelve a intentarlo.');
    const r = await fetch('/api/render/lote', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({proyectos: pedidos})}).catch(() => null);
    if (!r) throw sinServidor;
    const lote = await jsonDe<{trabajos: TrabajoCola[]}>(r);
    if (lote) {
      const malos = lote.trabajos.filter((t) => t.fase === 'rechazado');
      if (malos.length) o.avisar(`${plural(malos.length, 'vídeo no entró', 'vídeos no entraron')} en la cola: ${malos[0].error ?? ''}`);
      return lote.trabajos.length - malos.length;
    }
    if (r.status !== 404 && r.status !== 405 && (r.headers.get('content-type') ?? '').includes('json')) {
      const d = await r.json().catch(() => null) as {error?: string} | null;
      throw new Error(`El servidor no aceptó el lote: ${d?.error ?? r.status}`);
    }
    // Servidor anterior (sin lotes): uno a uno. La carpeta la ignora, pero el vídeo se hace igual.
    let n = 0;
    for (const pedido of pedidos) {
      const r1 = await fetch('/api/render', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(pedido)}).catch(() => null);
      if (!(await jsonDe<TrabajoCola>(r1))) {
        if (n) break;
        throw sinServidor;
      }
      n++;
    }
    if (n < pedidos.length) o.avisar(`Solo entraron ${n} de ${pedidos.length} vídeos: el servidor dejó de responder.`);
    return n;
  };

  // ── Galería ─────────────────────────────────────────────────────────────────────────────────
  const tituloRenderTodos = () => `Renderizar todos · ${plural(escenarios.length * formatos.length, 'vídeo', 'vídeos')}`;
  const botonTodos = botonDe('Renderizar todos', 'primario gal-todos', 'Encarga todos los escenarios en los formatos elegidos; antes te digo cuánto tardará');
  botonTodos.addEventListener('click', () => escenarios.length && confirmarRender(escenarios));
  const estadoServidor = crear('span', 'gal-servidor');
  const rejilla = crear('div', 'gal-rejilla');

  const abrirEscenario = async (e: Escenario, f: Formato) => {
    try {
      const p = structuredClone(await enIdioma(await proyectoDe(e, f)));
      // Proyecto propio: así lo que se ajuste se guarda como un trabajo nuevo y no pisa el escenario.
      p.id = nuevoId();
      p.creado = new Date().toISOString();
      // Un segundo representativo: el que usa la miniatura o, si no lo hay, un tercio de la pieza.
      const momento = Math.min(p.duracion, e.momento ?? p.duracion / 3);
      o.abrir(p, Math.round(momento * 10) / 10);
      mostrar('editor');
      o.avisar(`Abierto «${p.nombre}». Si había otro proyecto, Ctrl+Z lo recupera.`);
    } catch (err) {
      o.avisar(`No pude abrir «${e.titulo}»: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const verNotas = (e: Escenario) => {
    const lista = (s: string | undefined) => {
      const ul = crear('ul', 'gal-lista');
      for (const x of (s ?? '').split(' · ').map((x) => x.trim()).filter(Boolean)) ul.append(crear('li', '', x));
      return ul;
    };
    const cerrar = botonDe('Cerrar', 'primario');
    cerrar.addEventListener('click', cerrarHoja);
    const acciones = crear('div', 'gal-hoja-acciones');
    acciones.append(cerrar);
    abrirHoja(`${nn(e.numero)} · ${tituloDe(e)}`,
      crear('p', 'gal-tesis-larga', tesisDe(e)),
      crear('h3', '', 'Fuentes'), lista((en() && e.fuentes_en) || e.fuentes),
      ...(e.avisos ? [crear('h3', '', 'Por verificar antes de publicar'), lista((en() && e.avisos_en) || e.avisos)] : []),
      acciones);
  };

  /** Miniatura con marcador de posición si aún no se ha generado (scripts/miniaturas-escenarios.mjs). */
  const miniatura = (e: Escenario) => {
    const caja = crear('div', 'gal-mini sin-foto');
    caja.dataset.numero = nn(e.numero);
    const h = crear('img', 'gal-mini-h');
    h.alt = '';
    h.decoding = 'async';
    h.addEventListener('load', () => caja.classList.remove('sin-foto'));
    h.addEventListener('error', () => h.remove());
    h.src = new URL(e.miniatura.h, document.baseURI).href;
    const v = crear('img', 'gal-mini-v');
    v.alt = '';
    v.title = 'Versión vertical 9:16';
    v.addEventListener('load', () => v.classList.add('cargada'));
    v.addEventListener('error', () => v.remove());
    v.src = new URL(e.miniatura.v, document.baseURI).href;
    const marcador = crear('span', 'gal-marcador', tituloDe(e));
    caja.append(marcador, h, v, crear('span', 'gal-num', nn(e.numero)), crear('span', 'gal-dur', reloj(e.duracion)));
    return caja;
  };

  const tarjeta = (e: Escenario) => {
    const art = crear('article', 'gal-tarjeta');
    const cuerpo = crear('div', 'gal-cuerpo');
    const tesis = crear('p', 'gal-tesis', tesisDe(e));
    tesis.title = tesisDe(e);
    const chips = crear('div', 'gal-chips');
    for (const f of ['h', 'v'] as Formato[]) chips.append(crear('span', 'gal-chip-fijo', `${FORMATOS[f].icono} ${FORMATOS[f].corto}`));
    chips.append(crear('span', 'gal-dur-txt', `${e.duracion} s`));
    const notas = botonDe('Fuentes', 'gal-enlace', 'Fuentes y datos por verificar');
    if (e.avisos) notas.classList.add('con-avisos');
    notas.addEventListener('click', () => verNotas(e));
    chips.append(notas);

    // Abrir: elige formato en un menú pequeño.
    const abrir = crear('div', 'gal-abrir');
    const bAbrir = botonDe('Abrir ▾', '', 'Abrir en el editor para ajustarlo');
    bAbrir.setAttribute('aria-haspopup', 'menu');
    const menu = crear('div', 'gal-menu');
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    for (const f of ['h', 'v'] as Formato[]) {
      const b = botonDe(`${FORMATOS[f].icono} ${FORMATOS[f].nombre} ${FORMATOS[f].corto}`);
      b.setAttribute('role', 'menuitem');
      b.addEventListener('click', () => {
        menu.hidden = true;
        void abrirEscenario(e, f);
      });
      menu.append(b);
    }
    bAbrir.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const abierto = !menu.hidden;
      for (const m of rejilla.querySelectorAll<HTMLElement>('.gal-menu')) m.hidden = true;
      menu.hidden = abierto;
      bAbrir.setAttribute('aria-expanded', String(!abierto));
    });
    abrir.append(bAbrir, menu);
    const bRender = botonDe('Renderizar', 'primario', 'Hacer el vídeo tal cual (antes te digo cuánto tardará)');
    bRender.addEventListener('click', () => confirmarRender([e]));
    const acciones = crear('div', 'gal-acciones');
    acciones.append(abrir, bRender);

    cuerpo.append(crear('h3', '', tituloDe(e)), tesis, chips, acciones);
    const mini = miniatura(e);
    mini.addEventListener('click', () => void abrirEscenario(e, formatos[0] ?? 'h'));
    mini.title = 'Abrir en el editor';
    art.append(mini, cuerpo);
    return art;
  };
  document.addEventListener('click', () => {
    for (const m of rejilla.querySelectorAll<HTMLElement>('.gal-menu')) m.hidden = true;
  });

  const pintarGaleria = () => {
    botonTodos.textContent = tituloRenderTodos();
    botonTodos.disabled = !escenarios.length;
    if (errorIndice) {
      const vacio = crear('div', 'gal-vacio');
      vacio.append(crear('strong', '', 'No encuentro los escenarios.'), crear('p', '', errorIndice));
      rejilla.replaceChildren(vacio);
      return;
    }
    rejilla.replaceChildren(...escenarios.map(tarjeta));
  };
  // Al cambiar de idioma, las tarjetas se repintan con su título y tesis en el idioma nuevo.
  document.getElementById('b-idioma')?.addEventListener('click', () => setTimeout(pintarGaleria, 0));

  const cabecera = crear('div', 'gal-cabecera');
  const textos = crear('div', 'gal-textos');
  const subtitulo = crear('p', 'gal-sub', 'Piezas listas, con sus fuentes. Ábrelas para ajustarlas o renderízalas tal cual.');
  textos.append(crear('h1', '', 'Escenarios'), subtitulo);
  const lado = crear('div', 'gal-lado');
  lado.append(estadoServidor, selectorFormatos(formatos, (f) => {
    formatos = f;
    try {
      localStorage.setItem(CLAVE_FORMATOS, JSON.stringify(f));
    } catch {
      /* sin almacenamiento */
    }
    botonTodos.textContent = tituloRenderTodos();
  }), botonTodos);
  cabecera.append(textos, lado);
  const contenedorGaleria = crear('div', 'gal-contenedor');
  contenedorGaleria.append(cabecera, rejilla);
  capaGaleria.append(contenedorGaleria);

  // ── Renders: la cola del servidor ─────────────────────────────────────────────────────────────
  const leerCola = async (): Promise<Cola> => {
    try {
      const r = await fetch('/api/render/cola', {cache: 'no-store'});
      const d = await jsonDe<{trabajos?: TrabajoCola[]; enMarcha?: TrabajoCola | null; cola?: TrabajoCola[]; terminados?: TrabajoCola[]; restanteTotal?: number}>(r);
      if (d) {
        const trabajos = d.trabajos ?? [...(d.enMarcha ? [d.enMarcha] : []), ...(d.cola ?? []), ...(d.terminados ?? [])];
        return {trabajos, restanteTotal: d.restanteTotal ?? null, modo: 'cola'};
      }
      // Servidor anterior: solo sabe del último trabajo.
      const e = await jsonDe<TrabajoCola>(await fetch('/api/render/estado', {cache: 'no-store'}));
      if (e) return {trabajos: e.fase === 'ninguno' ? [] : [e], restanteTotal: e.restante ?? null, modo: 'estado'};
    } catch {
      /* sin servidor */
    }
    return {trabajos: [], restanteTotal: null, modo: 'sin-servidor'};
  };

  const cuenta = $('renders-cuenta');
  const listaRenders = crear('div', 'ren-lista');
  const resumenRenders = crear('p', 'gal-sub');
  const fases = new Map<string, string>();
  let ultimaCola: Cola | null = null;

  const abrirCarpeta = (ruta?: string | null) =>
    void fetch('/api/abrir-salidas', {method: 'POST', body: JSON.stringify({ruta: ruta ?? null})})
      .then((r) => (r.ok ? undefined : o.avisar('No pude abrir la carpeta de salidas.')))
      .catch(() => o.avisar('El servidor no responde: no puedo abrir la carpeta.'));

  const filaTrabajo = (t: TrabajoCola) => {
    const fila = crear('div', `ren-fila fase-${t.fase.replace(/\s+/g, '-')}`);
    const nombre = t.archivo ?? t.titulo ?? t.nombre ?? 'Vídeo';
    const info = crear('div', 'ren-info');
    info.append(crear('strong', '', nombre), crear('span', 'gal-tenue', [t.carpeta ? conBarrasWindows(t.carpeta) : '', t.formato ?? ''].filter(Boolean).join(' · ')));
    const pct = t.total ? Math.min(100, Math.round((t.hecho / t.total) * 100)) : 0;
    const avance = crear('div', 'ren-avance');
    const barra = crear('div', 'ren-barra');
    const relleno = crear('i');
    relleno.style.width = `${t.fase === 'listo' ? 100 : pct}%`;
    barra.append(relleno);
    const fase = FASES[t.fase] ?? t.fase;
    const detalle = t.fase === 'renderizando' ? `${fase} · ${t.hecho}/${t.total} fotogramas · ${pct} %`
      : t.fase === 'listo' ? `${fase}${t.mb != null ? ` · ${String(t.mb).replace('.', ',')} MB` : ''}`
        : t.fase === 'error' || t.fase === 'rechazado' ? `${fase}: ${t.error ?? 'sin detalle'}`
          : t.fase === 'en cola' && t.posicion ? `${fase} · puesto ${t.posicion}` : fase;
    avance.append(barra, crear('span', 'ren-fase', detalle));
    const tiempo = crear('div', 'ren-tiempo');
    if (t.fase === 'en cola') tiempo.textContent = t.empiezaEn != null ? `empieza en ${duracionLarga(t.empiezaEn)}` : 'esperando turno';
    else if (TERMINADAS.has(t.fase)) tiempo.textContent = t.segundos ? `tardó ${reloj(t.segundos)}` : '';
    else tiempo.textContent = `⏱ ${reloj(t.segundos ?? 0)}${t.restante != null ? ` · quedan ~${reloj(t.restante)}` : ''}`;
    const acciones = crear('div', 'ren-acciones');
    if (!TERMINADAS.has(t.fase)) {
      const b = botonDe('Cancelar', '', 'Cancelar este vídeo');
      b.addEventListener('click', () => {
        b.disabled = true;
        void fetch('/api/render/cancelar', {method: 'POST', body: JSON.stringify({id: t.id})})
          .then(() => refrescarCola()).catch(() => o.avisar('El servidor no responde.'));
      });
      acciones.append(b);
    } else if (t.fase === 'listo') {
      const b = botonDe('Abrir carpeta', 'primario', t.ruta ?? '');
      b.addEventListener('click', () => abrirCarpeta(t.ruta));
      acciones.append(b);
    }
    fila.append(info, avance, tiempo, acciones);
    return fila;
  };

  const pintarRenders = (c: Cola) => {
    const activos = c.trabajos.filter((t) => !TERMINADAS.has(t.fase));
    cuenta.hidden = !activos.length;
    cuenta.textContent = String(activos.length);
    estadoServidor.className = `gal-servidor ${c.modo === 'sin-servidor' ? 'mal' : 'ok'}`;
    estadoServidor.textContent = c.modo === 'sin-servidor' ? 'Servidor de render sin conexión'
      : activos.length ? `${plural(activos.length, 'vídeo', 'vídeos')} en marcha` : 'Servidor de render listo';
    if (vista !== 'renders') return;
    if (c.modo === 'sin-servidor') {
      resumenRenders.textContent = 'El servidor de render no responde.';
      const vacio = crear('div', 'gal-vacio');
      vacio.append(crear('strong', '', 'Sin conexión con el servidor de render'),
        crear('p', '', 'Abre Electric Eye con «Iniciar Electric Eye» (deja abierta la ventana negra) y vuelve a esta pestaña. Los vídeos se guardan en la carpeta de salidas.'));
      listaRenders.replaceChildren(vacio);
      return;
    }
    const enCola = activos.filter((t) => t.fase === 'en cola').length;
    resumenRenders.textContent = activos.length
      ? `${plural(activos.length - enCola, 'en marcha', 'en marcha')} · ${plural(enCola, 'en cola', 'en cola')}` +
        (c.restanteTotal ? ` · todo terminado en ${duracionLarga(c.restanteTotal)}` : '') +
        (c.modo === 'estado' ? ' · este servidor solo informa del último vídeo' : '')
      : 'Se hacen de uno en uno, en segundo plano: puedes seguir trabajando o cerrar la pestaña.';
    if (!c.trabajos.length) {
      const vacio = crear('div', 'gal-vacio');
      const ir = botonDe('Ver escenarios', 'primario');
      ir.addEventListener('click', () => mostrar('escenarios'));
      vacio.append(crear('strong', '', 'No hay vídeos en la cola'), crear('p', '', 'Elige un escenario y pulsa Renderizar, o usa «Exportar vídeo» en el editor.'), ir);
      listaRenders.replaceChildren(vacio);
      return;
    }
    listaRenders.replaceChildren(...c.trabajos.map(filaTrabajo));
  };

  let temporizador = 0;
  let refrescando = false;
  async function refrescarCola() {
    if (refrescando) return;
    refrescando = true;
    window.clearTimeout(temporizador);
    try {
      const c = await leerCola();
      // Aviso cuando termina un vídeo de escenario (los del editor ya avisan en su pastilla de la barra).
      for (const t of c.trabajos) {
        const antes = fases.get(t.id);
        if (t.carpeta && antes && !TERMINADAS.has(antes) && t.fase === 'listo') o.avisar(`Vídeo listo: ${t.archivo ?? t.titulo ?? t.nombre}`);
        fases.set(t.id, t.fase);
      }
      ultimaCola = c;
      pintarRenders(c);
      const activos = c.trabajos.some((t) => !TERMINADAS.has(t.fase));
      const espera = c.modo === 'sin-servidor' ? 15000 : vista === 'renders' ? 1500 : activos ? 4000 : 10000;
      temporizador = window.setTimeout(() => void refrescarCola(), document.hidden ? Math.max(espera, 10000) : espera);
    } finally {
      refrescando = false;
    }
  }

  const cabRenders = crear('div', 'gal-cabecera');
  const textosRenders = crear('div', 'gal-textos');
  textosRenders.append(crear('h1', '', 'Renders'), resumenRenders);
  const bCarpeta = botonDe('Abrir carpeta de salidas', '', 'D:\\Electric Eye (Carpeta Madre)\\Salidas, o la que se haya elegido');
  bCarpeta.addEventListener('click', () => abrirCarpeta(null));
  const ladoRenders = crear('div', 'gal-lado');
  ladoRenders.append(bCarpeta);
  cabRenders.append(textosRenders, ladoRenders);
  const contenedorRenders = crear('div', 'gal-contenedor');
  contenedorRenders.append(cabRenders, listaRenders);
  capaRenders.append(contenedorRenders);

  // ── Arranque ──────────────────────────────────────────────────────────────────────────────
  let inicial: Vista = 'escenarios';
  try {
    // Tras recargar la pestaña (F5 o versión nueva) se vuelve a la misma pestaña; al abrir la app, a la galería.
    const v = sessionStorage.getItem(CLAVE_VISTA);
    if (v === 'editor' || v === 'renders' || v === 'escenarios' || v === 'ciudades' || v === 'historia' || v === 'cadenas') inicial = v;
  } catch {
    /* sin almacenamiento */
  }
  mostrar(inicial);
  pintarGaleria();
  void fetch(new URL('escenarios/indice.json', document.baseURI), {cache: 'no-store'})
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`falta escenarios/indice.json (${r.status})`))))
    .then((d: Escenario[] | {escenarios: Escenario[]}) => {
      const lista = Array.isArray(d) ? d : d.escenarios;
      if (!Array.isArray(lista)) throw new Error('el índice de escenarios no tiene el formato esperado');
      escenarios = lista.filter((e) => e && e.id && e.proyectos?.h && e.proyectos?.v)
        .map((e) => ({...e, miniatura: e.miniatura ?? {h: `escenarios/mini/${e.id}-h.jpg`, v: `escenarios/mini/${e.id}-v.jpg`}}))
        .sort((a, b) => a.numero - b.numero);
    })
    .catch((err: Error) => {
      errorIndice = `${err.message}. Puedes seguir trabajando en el Editor.`;
    })
    .finally(pintarGaleria);
  void refrescarCola();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ultimaCola) void refrescarCola();
  });

  return {mostrar, vista: () => vista};
};
