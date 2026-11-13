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
import {detalleTrabajo, reloj, type Trabajo} from './encargos';
import {idiomaActual} from './i18n';
import {normalizar, nuevoId, type Proyecto} from './proyecto';
import {cargarTablaEscenarios, proyectoEnIngles} from './textos-video';
import {EPOCAS, FILTROS_VACIOS, buscar, epocaDe, rangosResaltado, fichasDeBatallas, fichasDeCadenas, fichasDeColecciones, fichasDeEscenarios, filtrar, textoEra,
  type Ficha, type Filtros, type Lengua, type Tema} from './galeria-catalogo';

export type Formato = 'h' | 'v';
export type Vista = 'escenarios' | 'ciudades' | 'historia' | 'cadenas' | 'cosmodromos' | 'anatomia' | 'editor' | 'renders';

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
  /** Catálogo de la galería (public/escenarios/temas.json, src/galeria-catalogo.ts). */
  tema?: string; era?: {desde: number; hasta: number}; lugar?: string; lugar_en?: string;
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
const FASES_EN: Record<string, string> = {
  'en cola': 'Queued', preparando: 'Preparing', renderizando: 'Rendering', cerrando: 'Saving',
  listo: 'Done', error: 'Error', cancelado: 'Cancelled', rechazado: 'Rejected', reintentando: 'Retrying (network drop)',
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

/** Ruta de la miniatura en inglés de una miniatura española: «x-h.jpg» → «x-h.en.jpg» (vacía si no es un JPG). */
export const miniaturaEn = (ruta: string) => (/\.jpg$/.test(ruta) && !/\.en\.jpg$/.test(ruta) ? ruta.replace(/\.jpg$/, '.en.jpg') : '');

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
  const enIdioma = async (p: Proyecto, lengua: Lengua = en() ? 'en' : 'es') =>
    (lengua === 'en' ? proyectoEnIngles(p, await cargarTablaEscenarios()) : p);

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
    const capaCosmodromos = document.getElementById('cosmodromos');
    if (capaCosmodromos) capaCosmodromos.hidden = v !== 'cosmodromos';
    const capaAnatomia = document.getElementById('anatomia');
    if (capaAnatomia) capaAnatomia.hidden = v !== 'anatomia';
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

  // Teclas de la galería (buscador, tarjetas, «/»): se atienden aquí porque el filtro de abajo para la propagación.
  let teclaGaleria: (ev: KeyboardEvent) => void = () => undefined;
  // Con la galería o la cola delante, los atajos del editor (Espacio, K, Supr, Ctrl+Z…) no deben tocar el
  // proyecto que hay debajo sin que se vea. Se paran aquí, en la fase de captura, antes que los de main.ts.
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && hojaAbierta) {
      cerrarHoja();
      ev.stopPropagation();
      return;
    }
    if (ev.key === 'Escape' && detalleAbierto) {
      cerrarDetalle();
      ev.stopPropagation();
      return;
    }
    if (detalleAbierto && ev.key === 'Tab') atraparFoco(ev, detalleAbierto);
    if (vista === 'editor' && !hojaAbierta) return;
    // Objetos (src/anatomia.ts) handles its own keys (search, picker, figure arrows) and stops them itself in bubble phase.
    if ((ev.target as HTMLElement).closest('#chat, #anatomia')) return;
    teclaGaleria(ev);
    ev.stopPropagation();
  }, true);

  // ── Hoja modal (confirmar render, fuentes) ─────────────────────────────────────────────────────
  let hojaAbierta: HTMLElement | null = null;
  let volverFoco: HTMLElement | null = null;
  const cerrarHoja = () => {
    hojaAbierta?.remove();
    hojaAbierta = null;
  };
  // Panel de detalle de una ficha (a la derecha); la hoja de render se abre por encima.
  let detalleAbierto: HTMLElement | null = null;
  const cerrarDetalle = () => {
    if (!detalleAbierto) return;
    detalleAbierto.remove();
    detalleAbierto = null;
    volverFoco?.focus();
  };
  /** Tab y Mayús+Tab no salen del panel abierto. */
  const atraparFoco = (ev: KeyboardEvent, caja: HTMLElement) => {
    if (hojaAbierta) return;
    const f = [...caja.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, [tabindex="0"]')];
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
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
        const nombre = idiomaActual() === 'en' ? (f === 'h' ? 'Landscape' : 'Vertical') : FORMATOS[f].nombre;
        const b = botonDe(`${FORMATOS[f].icono} ${FORMATOS[f].corto}`, 'gal-chip', `${nombre} ${FORMATOS[f].medida}`);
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
  const confirmarRender = (lista: Escenario[], lengua: Lengua = en() ? 'en' : 'es') => {
    let elegidos = [...formatos];
    const todos = lista.length > 1;
    const resumen = crear('dl', 'gal-resumen');
    // Todo en el idioma de la interfaz (antes «Renderizar 2 vídeos», «Metraje», «calculando…» con la interfaz en inglés).
    const boton = botonDe(T('Renderizar', 'Render'), 'primario');
    const cancelar = botonDe(T('Cancelar', 'Cancel'));
    let pedido = 0;
    const actualizar = async () => {
      const n = lista.length * elegidos.length;
      boton.textContent = en() ? `Render ${n} video${n === 1 ? '' : 's'}` : `Renderizar ${plural(n, 'vídeo', 'vídeos')}`;
      const metraje = lista.reduce((s, e) => s + e.duracion, 0) * elegidos.length;
      const fila = (dt: string, dd: string) => [crear('dt', '', dt), crear('dd', '', dd)];
      const carpeta = todos ? `Salidas\\Escenarios\\ ${T('(una carpeta por escenario)', '(one folder per scenario)')}` : `Salidas\\${conBarrasWindows(carpetaDe(lista[0]))}`;
      const calculando = crear('dd', 'gal-tenue', T('calculando…', 'estimating…'));
      const nombreFormato = (f: Formato) => (en() ? {h: 'Landscape', v: 'Vertical'}[f] : FORMATOS[f].nombre);
      resumen.replaceChildren(
        ...fila(T('Vídeos', 'Videos'), todos ? `${n} (${en() ? `${lista.length} scenario${lista.length === 1 ? '' : 's'}` : plural(lista.length, 'escenario', 'escenarios')} × ${elegidos.map((f) => FORMATOS[f].corto).join(T(' y ', ' and '))})`
          : elegidos.map((f) => `${nombreFormato(f)} ${FORMATOS[f].medida}`).join(' + ')),
        ...fila(T('Metraje', 'Footage'), `${reloj(metraje)} ${T('en total', 'in total')} · 30 fps`),
        crear('dt', '', T('Tiempo estimado', 'Estimated time')), calculando,
        ...fila(T('Se guarda en', 'Saved in'), carpeta),
      );
      const yo = ++pedido;
      const tiempos = await Promise.all(lista.flatMap((e) => elegidos.map((f) => estimar(e, f))));
      if (yo !== pedido) return;
      if (tiempos.some((x) => x == null)) {
        calculando.textContent = T('desconocido (el servidor de render no responde)', 'unknown (the render server is not responding)');
        calculando.className = 'gal-aviso';
      } else {
        const total = (tiempos as number[]).reduce((s, x) => s + x, 0);
        calculando.textContent = `${duracionLarga(total)} ${T('en este ordenador', 'on this computer')}`;
        calculando.className = 'gal-fuerte';
        // Sin tarjeta gráfica (sonda del servidor) se dice aquí, antes de encargar: horas, no minutos.
        const tj = await fetch('/api/render/tarjeta', {cache: 'no-store'}).then((r) => jsonDe<{gpu?: boolean | null}>(r)).catch(() => null);
        if (yo === pedido && tj?.gpu === false) {
          calculando.textContent += T(' · 🐢 sin tarjeta gráfica (render por software, muy lento)', ' · 🐢 no graphics card (software render, very slow)');
          calculando.className = 'gal-aviso';
        }
      }
    };
    const nota = crear('p', 'gal-nota', T('Se hacen de uno en uno, en segundo plano: puedes seguir trabajando o cerrar la pestaña. El avance está en la pestaña Renders.',
      'They are made one at a time, in the background: you can keep working or close the tab. Progress is in the Renders tab.'));
    const error = crear('p', 'gal-error');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const acciones = crear('div', 'gal-hoja-acciones');
    acciones.append(cancelar, boton);
    const titulo = todos ? T('Renderizar todos los escenarios', 'Render all scenarios')
      : en() ? `Render “${tituloDe(lista[0])}”` : `Renderizar «${lista[0].titulo}»${lengua === 'en' ? ' (EN)' : ''}`;
    abrirHoja(titulo, selectorFormatos(elegidos, (f) => {
      elegidos = f;
      void actualizar();
    }), resumen, nota, error, acciones);
    void actualizar();
    cancelar.addEventListener('click', cerrarHoja);
    boton.addEventListener('click', async () => {
      boton.disabled = true;
      boton.textContent = T('Encargando…', 'Queuing…');
      error.hidden = true;
      try {
        const n = await encargar(lista, elegidos, lengua);
        cerrarHoja();
        o.avisar(en() ? `${n} video${n === 1 ? '' : 's'} queued. You can follow the progress in Renders.` : `${plural(n, 'vídeo encargado', 'vídeos encargados')}. Puedes seguir el avance en Renders.`);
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
  const encargar = async (lista: Escenario[], elegidos: Formato[], lengua: Lengua) => {
    const pedidos = await Promise.all(lista.flatMap((e) => elegidos.map(async (f) => {
      const p = await enIdioma(await proyectoDe(e, f).catch((err: Error) => {
        throw new Error(`No pude leer el escenario «${e.titulo}»: ${err.message}`);
      }), lengua);
      // En inglés, el archivo lleva el título inglés: no pisa la versión en español en la misma carpeta.
      const nombre = lengua === 'en' && e.titulo_en ? e.titulo_en : e.titulo;
      return {proyecto: p, anchoCss: anchoReferencia(p.ancho, p.alto), vista: null, carpeta: carpetaDe(e), nombre,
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

  // ── Galería temática ─────────────────────────────────────────────────────────────────────────
  // Escenarios, batallas, cadenas de valor y colecciones en secciones por tema (public/escenarios/temas.json), con
  // búsqueda al instante y filtros (src/galeria-catalogo.ts). Una tarjeta abre su panel de detalle: qué incluye, fuentes,
  // huecos por verificar y las acciones. Textos ya en el idioma de la interfaz (data-no-traducir) y repintados con «ee-idioma».
  const T = (es: string, ing: string) => (en() ? ing : es);
  const L = (): Lengua => (en() ? 'en' : 'es');
  let temas: Tema[] = [];
  let extras: Ficha[] = [];
  let escenariosListos = false;
  const CLAVE_FILTROS = 'electric-eye:filtros-galeria';
  let filtros: Filtros = {...FILTROS_VACIOS};
  try {
    filtros = {...FILTROS_VACIOS, ...JSON.parse(sessionStorage.getItem(CLAVE_FILTROS) ?? '{}')};
  } catch {
    /* sin almacenamiento */
  }
  const guardarFiltros = () => {
    try {
      sessionStorage.setItem(CLAVE_FILTROS, JSON.stringify(filtros));
    } catch {
      /* sin almacenamiento */
    }
  };
  const fichasEsc = () => fichasDeEscenarios(escenarios as unknown as Record<string, unknown>[], temas);
  const todas = () => [...fichasEsc(), ...extras];
  const escenarioDe = (f: Ficha) => escenarios.find((e) => e.id === f.id);
  const PORTADAS_BATALLAS = import.meta.glob(['../docs/img/portadas/*-16x9.jpg', '../docs/img/portadas/*-16x9.en.jpg'],
    {query: '?url', import: 'default', eager: true}) as Record<string, string>;
  const leerJson = (u: string) => fetch(new URL(u, document.baseURI), {cache: 'no-store'})
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const cargarCatalogo = async () => {
    const t = await leerJson('escenarios/temas.json');
    temas = t?.temas ?? [];
    const indiceCadenas = await leerJson('cadenas/indice.json');
    const cadenas = (await Promise.all(((indiceCadenas?.cadenas ?? []) as string[]).map((id) => leerJson(`cadenas/${id}.json`)))).filter(Boolean);
    const batallas = await leerJson('batallas/batallas.json');
    extras = [...fichasDeBatallas(batallas?.batallas ?? [], temas), ...fichasDeCadenas(cadenas, temas),
      ...fichasDeColecciones(t?.colecciones ?? [], temas)];
    pintarGaleria();
  };

  const tituloRenderTodos = () => T(`Renderizar todos · ${plural(escenarios.length * formatos.length, 'vídeo', 'vídeos')}`,
    `Render all · ${escenarios.length * formatos.length} video${escenarios.length * formatos.length === 1 ? '' : 's'}`);
  const botonTodos = botonDe('Renderizar todos', 'primario gal-todos');
  botonTodos.addEventListener('click', () => escenarios.length && confirmarRender(escenarios));
  const estadoServidor = crear('span', 'gal-servidor');
  const rejilla = crear('div', 'gal-secciones');

  const abrirEscenario = async (e: Escenario, f: Formato) => {
    try {
      cerrarDetalle();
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

  /** Carga la miniatura EN si la interfaz está en inglés y, si no existe, la española; sin ninguna, `sinFoto`. */
  const conRespaldo = (img: HTMLImageElement, es: string, enUrl: string, sinFoto: () => void) => {
    const abs = (u: string) => new URL(u, document.baseURI).href;
    if (en() && enUrl && enUrl !== es) {
      img.addEventListener('error', () => {
        img.addEventListener('error', sinFoto, {once: true});
        img.src = abs(es);
      }, {once: true});
      img.src = abs(enUrl);
    } else {
      img.addEventListener('error', sinFoto, {once: true});
      img.src = abs(es);
    }
  };

  /** Miniatura: la del escenario, la portada de la cadena o de la batalla; si no hay, papel de atlas con el título. */
  const miniatura = (f: Ficha) => {
    const caja = crear('div', 'gal-mini sin-foto');
    const e = escenarioDe(f);
    // Con la interfaz en inglés, la versión EN (<miniatura>.en.jpg, scripts/miniaturas-en.mjs); si falla, la española.
    const batalla = (sufijo: string) => PORTADAS_BATALLAS[`../docs/img/portadas/${f.id}-16x9${sufijo}.jpg`] ?? '';
    const src = f.clase === 'escenario' && e ? e.miniatura.h
      : f.clase === 'cadena' ? `cadenas/portadas/${f.id}-16x9.jpg`
        : f.clase === 'batalla' ? batalla('') : '';
    const srcEn = f.clase === 'batalla' ? batalla('.en') : miniaturaEn(src);
    caja.append(crear('span', 'gal-marcador', f.titulo[L()]));
    if (src) {
      const h = crear('img', 'gal-mini-h');
      h.alt = '';
      h.decoding = 'async';
      h.loading = 'eager'; // 33 piezas: con lazy, las miniaturas de una búsqueda a veces no llegaban a pedirse
      h.addEventListener('load', () => caja.classList.remove('sin-foto'));
      conRespaldo(h, src, srcEn, () => h.remove());
      caja.append(h);
    }
    if (f.clase === 'escenario' && e) {
      const v = crear('img', 'gal-mini-v');
      v.alt = '';
      v.loading = 'eager';
      v.addEventListener('load', () => v.classList.add('cargada'));
      conRespaldo(v, e.miniatura.v, miniaturaEn(e.miniatura.v), () => v.remove());
      // Sin número ni duración encima: tapaban el texto que trae la miniatura; la duración ya va en la ficha.
      caja.append(v);
    } else {
      const clase = {cadena: T('Cadena de valor', 'Supply chain'), batalla: T('Batalla', 'Battle'), coleccion: T('Colección', 'Collection'),
        escenario: ''}[f.clase];
      caja.append(crear('span', 'gal-num', clase));
    }
    return caja;
  };

  const etiquetasFicha = (f: Ficha) => {
    const chips = crear('div', 'gal-chips');
    if (f.clase !== 'coleccion') {
      const formatosTxt = f.formatos.map((x) => FORMATOS[x].corto).join(' · ');
      const c1 = crear('span', 'gal-chip-fijo', formatosTxt);
      c1.title = T('Formatos', 'Formats');
      chips.append(c1);
    }
    const c2 = crear('span', 'gal-chip-fijo gal-chip-idioma', f.idiomas.map((x) => x.toUpperCase()).join(' · '));
    c2.title = T('Idiomas del vídeo', 'Video languages');
    chips.append(c2);
    if (f.duracion) chips.append(crear('span', 'gal-dur-txt', `${f.duracion} s`));
    return chips;
  };

  /** Texto con los tramos encontrados en <mark> (lo que coincidió con la búsqueda). */
  const resaltado = (etiqueta: keyof HTMLElementTagNameMap, clase: string, texto: string, terminos: string[]) => {
    const el = crear(etiqueta, clase);
    let i = 0;
    for (const [a, b] of rangosResaltado(texto, terminos)) {
      el.append(texto.slice(i, a), crear('mark', '', texto.slice(a, b)));
      i = b;
    }
    el.append(texto.slice(i));
    return el;
  };
  const tarjeta = (f: Ficha, terminos: string[] = []) => {
    const art = crear('article', 'gal-tarjeta');
    art.dataset.id = f.id;
    art.dataset.clase = f.clase;
    art.tabIndex = 0;
    art.setAttribute('role', 'button');
    art.setAttribute('aria-haspopup', 'dialog');
    art.setAttribute('aria-label', `${f.titulo[L()]} · ${textoEra(f.era, L())} · ${f.lugar[L()]}`);
    const cuerpo = crear('div', 'gal-cuerpo');
    const meta = crear('p', 'gal-meta');
    meta.append(crear('span', 'gal-era', textoEra(f.era, L())), resaltado('span', 'gal-lugar', f.lugar[L()], terminos));
    const sub = resaltado('p', 'gal-tesis', f.subtitulo[L()], terminos);
    cuerpo.append(meta, resaltado('h3', '', f.titulo[L()], terminos), sub, etiquetasFicha(f));
    art.append(miniatura(f), cuerpo);
    const abrir = () => {
      volverFoco = art;
      verDetalle(f);
    };
    art.addEventListener('click', abrir);
    return art;
  };

  // Lo que trae cada proyecto, por tipo de elemento (singular, plural; ES y EN).
  const TIPOS: Record<string, [string, string, string, string]> = {
    pais: ['país resaltado', 'países resaltados', 'highlighted country', 'highlighted countries'],
    pin: ['punto o pieza', 'puntos y piezas', 'point or piece', 'points and pieces'],
    texto: ['rótulo', 'rótulos', 'label', 'labels'], fecha: ['fecha', 'fechas', 'date', 'dates'],
    ruta: ['ruta', 'rutas', 'route', 'routes'], zona: ['zona', 'zonas', 'area', 'areas'],
    capa: ['capa temática', 'capas temáticas', 'thematic layer', 'thematic layers'], epoca: ['época del mapa', 'épocas del mapa', 'map era', 'map eras'],
    leyenda: ['leyenda', 'leyendas', 'legend', 'legends'], cifra: ['cifra', 'cifras', 'figure', 'figures'],
    titulo: ['título', 'títulos', 'title', 'titles'], frente: ['frente', 'frentes', 'front line', 'front lines'],
    territorio: ['territorio', 'territorios', 'territory', 'territories'], trafico: ['flujo de tráfico', 'flujos de tráfico', 'traffic flow', 'traffic flows'],
    grafico: ['gráfico', 'gráficos', 'chart', 'charts'], situacion: ['mapa de situación', 'mapas de situación', 'locator map', 'locator maps'],
  };
  const listaDe = (s: string | undefined) => {
    const ul = crear('ul', 'gal-lista');
    for (const x of (s ?? '').split(' · ').map((x) => x.trim()).filter(Boolean)) ul.append(crear('li', '', x));
    return ul;
  };

  let formatoDetalle: Formato = formatos[0] ?? 'h';
  const verDetalle = (f: Ficha) => {
    cerrarDetalle();
    const e = escenarioDe(f);
    const tema = temas.find((t) => t.id === f.tema);
    const velo = crear('div', 'gal-detalle-velo');
    velo.dataset.noTraducir = '';
    const panel = crear('aside', 'gal-detalle');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'gal-detalle-titulo');
    const cerrar = botonDe('✕', 'gal-detalle-cerrar', T('Cerrar (Esc)', 'Close (Esc)'));
    cerrar.setAttribute('aria-label', T('Cerrar', 'Close'));
    cerrar.addEventListener('click', cerrarDetalle);
    const cuerpo = crear('div', 'gal-detalle-cuerpo');
    const titulo = crear('h2', '', f.titulo[L()]);
    titulo.id = 'gal-detalle-titulo';
    const ceja = crear('p', 'gal-ceja', tema ? (en() ? tema.en : tema.es) : '');
    const resumen = crear('dl', 'gal-resumen');
    const fila = (dt: string, dd: string) => resumen.append(crear('dt', '', dt), crear('dd', '', dd));
    fila(T('Época', 'Period'), textoEra(f.era, L()));
    if (f.lugar[L()]) fila(T('Lugar', 'Place'), f.lugar[L()]);
    if (f.clase !== 'coleccion') fila(T('Formatos', 'Formats'), f.formatos.map((x) => `${FORMATOS[x].corto} (${FORMATOS[x].medida})`).join(' · '));
    fila(T('Idiomas', 'Languages'), f.idiomas.map((x) => (x === 'es' ? T('Español', 'Spanish') : T('Inglés', 'English'))).join(' · '));
    if (f.duracion) fila(T('Duración', 'Length'), `${reloj(f.duracion)} · 30 fps`);
    cuerpo.append(miniatura(f), ceja, titulo, crear('p', 'gal-detalle-sub', f.subtitulo[L()]));
    if (e) cuerpo.append(crear('p', 'gal-tesis-larga', tesisDe(e)));
    else if (f.resumen[L()]) cuerpo.append(crear('p', 'gal-tesis-larga', f.resumen[L()]));
    cuerpo.append(resumen);
    const pie = crear('div', 'gal-detalle-pie');
    if (e) {
      const incluye = crear('ul', 'gal-incluye');
      incluye.append(crear('li', 'gal-tenue', T('Leyendo el proyecto…', 'Reading the project…')));
      void proyectoDe(e, 'h').then((p) => {
        const cuenta = new Map<string, number>();
        for (const el of p.elementos) cuenta.set(el.tipo, (cuenta.get(el.tipo) ?? 0) + 1);
        incluye.replaceChildren(...[...cuenta].sort((a, b) => b[1] - a[1]).map(([tipo, n]) => {
          const t = TIPOS[tipo] ?? [tipo, tipo, tipo, tipo];
          const li = crear('li');
          li.append(crear('strong', '', String(n)), ` ${n === 1 ? t[en() ? 2 : 0] : t[en() ? 3 : 1]}`);
          return li;
        }));
        if (p.narracion?.length) incluye.append(crear('li', '', T('Guion de narración', 'Narration script')));
      }).catch(() => incluye.replaceChildren(crear('li', 'gal-aviso', T('No pude leer el proyecto.', 'Could not read the project.'))));
      cuerpo.append(crear('h3', '', T('Qué incluye', 'What it includes')), incluye,
        crear('h3', '', T('Fuentes', 'Sources')), listaDe((en() && e.fuentes_en) || e.fuentes));
      const avisos = (en() && e.avisos_en) || e.avisos;
      if (avisos) cuerpo.append(crear('h3', 'gal-h-avisos', T('Huecos: por verificar antes de publicar', 'Gaps: to verify before publishing')), listaDe(avisos));
      // Acciones: formato del editor y vídeo en cada idioma.
      const seg = crear('div', 'gal-formatos');
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', T('Formato', 'Format'));
      const pintarSeg = () => seg.replaceChildren(...(['h', 'v'] as Formato[]).map((x) => {
        const b = botonDe(`${FORMATOS[x].icono} ${FORMATOS[x].corto}`, 'gal-chip', `${T(FORMATOS[x].nombre, x === 'h' ? 'Landscape' : 'Vertical')} ${FORMATOS[x].medida}`);
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(formatoDetalle === x));
        b.addEventListener('click', () => {
          formatoDetalle = x;
          pintarSeg();
          (seg.querySelector('[aria-checked="true"]') as HTMLElement | null)?.focus();
        });
        return b;
      }));
      pintarSeg();
      const bAbrir = botonDe(T('Abrir en el editor', 'Open in the editor'), 'primario');
      bAbrir.dataset.accion = 'abrir';
      bAbrir.addEventListener('click', () => void abrirEscenario(e, formatoDetalle));
      const bEs = botonDe(T('Crear vídeo ES', 'Create video ES'), '', T('Renderizar en español (antes te digo cuánto tardará)', 'Render in Spanish (shows the estimated time first)'));
      bEs.dataset.accion = 'video-es';
      bEs.addEventListener('click', () => confirmarRender([e], 'es'));
      const bEn = botonDe(T('Crear vídeo EN', 'Create video EN'), '', T('Renderizar en inglés (antes te digo cuánto tardará)', 'Render in English (shows the estimated time first)'));
      bEn.dataset.accion = 'video-en';
      bEn.disabled = !f.idiomas.includes('en');
      bEn.addEventListener('click', () => confirmarRender([e], 'en'));
      const videos = crear('div', 'gal-detalle-videos');
      videos.append(bEs, bEn);
      const filaAbrir = crear('div', 'gal-detalle-abrir');
      filaAbrir.append(seg, bAbrir);
      pie.append(filaAbrir, videos);
    } else {
      const nombres: Record<string, [string, string]> = {cadenas: ['Cadenas de valor', 'Supply chains'], historia: ['Historia', 'History'], ciudades: ['Ciudades', 'Cities']};
      const n = nombres[f.vista ?? ''] ?? ['', ''];
      cuerpo.append(crear('p', 'gal-nota', f.clase === 'batalla'
        ? T('Se abre y se renderiza desde la pestaña Historia, en 16:9 o 9:16 y en el idioma de la interfaz.', 'It opens and renders from the History tab, in 16:9 or 9:16 and in the interface language.')
        : f.clase === 'cadena' ? T('Se abre y se renderiza desde la pestaña Cadenas de valor, con su idioma de vídeo ES / EN.', 'It opens and renders from the Supply chains tab, with its ES / EN video language.')
          : T('Colección completa en su propia pestaña.', 'Full collection in its own tab.')));
      const ir = botonDe(T(`Ir a ${n[0]}`, `Go to ${n[1]}`), 'primario');
      ir.dataset.accion = 'ir';
      ir.addEventListener('click', () => {
        volverFoco = null;
        cerrarDetalle();
        mostrar(f.vista as Vista);
      });
      pie.append(ir);
    }
    panel.append(cerrar, cuerpo, pie);
    velo.append(panel);
    velo.addEventListener('mousedown', (ev) => {
      if (ev.target === velo) cerrarDetalle();
    });
    document.body.append(velo);
    detalleAbierto = velo;
    (pie.querySelector<HTMLElement>('button.primario') ?? cerrar).focus();
  };

  // ── Búsqueda y filtros ──
  const herramientas = crear('div', 'gal-herramientas');
  herramientas.setAttribute('role', 'search');
  const buscador = crear('input', 'gal-buscar');
  buscador.type = 'search';
  buscador.autocomplete = 'off';
  buscador.spellcheck = false;
  buscador.value = filtros.texto;
  const cuentaResultados = crear('p', 'gal-cuenta');
  cuentaResultados.setAttribute('aria-live', 'polite');
  const limpiar = botonDe('', 'gal-enlace gal-limpiar');
  const chipsTemas = crear('div', 'gal-temas');
  chipsTemas.setAttribute('role', 'group');
  // «Más filtros»: época, formato e idioma, plegados; se abren solos si alguno está puesto.
  const botonMas = botonDe('', 'gal-mas');
  botonMas.setAttribute('aria-controls', 'gal-mas-filtros');
  const filaFiltros = crear('div', 'gal-filtros');
  filaFiltros.id = 'gal-mas-filtros';
  let masAbierto = false;
  const extrasActivos = () => (epocaDe(filtros) || filtros.desde !== FILTROS_VACIOS.desde || filtros.hasta !== FILTROS_VACIOS.hasta ? 1 : 0) +
    (filtros.formato ? 1 : 0) + (filtros.idioma ? 1 : 0);
  /** Grupo de botones de una sola elección (época, formato, idioma). */
  const grupo = (nombre: string, lista: [string, string][], actual: string, elegir: (v: string) => void) => {
    const g = crear('div', 'gal-grupo');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', nombre);
    g.append(crear('span', 'gal-grupo-nombre', nombre));
    for (const [v, t] of lista) {
      const b = botonDe(t, 'gal-chip gal-chip-opcion');
      b.setAttribute('aria-pressed', String(actual === v));
      b.addEventListener('click', () => {
        elegir(v);
        filaFiltros.querySelector<HTMLElement>(`[aria-label="${nombre}"] [aria-pressed="true"]`)?.focus();
      });
      g.append(b);
    }
    return g;
  };
  const pintarHerramientas = () => {
    buscador.placeholder = T('Busca un tema, lugar o año: «tren», «Irán», «1846», «Guerra Fría»…',
      'Search a topic, place or year: “railway”, “Iran”, “1846”, “Cold War”…');
    buscador.setAttribute('aria-label', T('Buscar escenarios', 'Search scenarios'));
    chipsTemas.setAttribute('aria-label', T('Temas', 'Themes'));
    limpiar.textContent = T('Quitar filtros', 'Clear filters');
    const n = extrasActivos();
    if (n) masAbierto = true;
    botonMas.textContent = T('Más filtros', 'More filters');
    if (n) botonMas.append(crear('span', 'gal-mas-n', String(n)));
    botonMas.setAttribute('aria-expanded', String(masAbierto));
    filaFiltros.hidden = !masAbierto;
    const ep = epocaDe(filtros) || (filtros.desde === FILTROS_VACIOS.desde && filtros.hasta === FILTROS_VACIOS.hasta ? '' : 'otra');
    filaFiltros.replaceChildren(
      // Solo las épocas que darían algo con lo demás puesto (sin callejones sin salida).
      grupo(T('Época', 'Period'), [['', T('Todas', 'Any')], ...EPOCAS
        .filter((e) => e.id === ep || buscar(todas(), {...filtros, desde: e.desde, hasta: e.hasta}).length)
        .map((e): [string, string] => [e.id, en() ? e.en : e.es])], ep, (v) => {
        const e = EPOCAS.find((x) => x.id === v);
        cambiar({desde: e?.desde ?? FILTROS_VACIOS.desde, hasta: e?.hasta ?? FILTROS_VACIOS.hasta});
      }),
      grupo(T('Formato', 'Format'), [['', T('Todos', 'All')], ['h', '▭ 16:9'], ['v', '▯ 9:16']], filtros.formato,
        (v) => cambiar({formato: v as Filtros['formato']})),
      grupo(T('Idioma del vídeo', 'Video language'), [['', T('Todos', 'All')], ['es', T('Español', 'Spanish')], ['en', T('Inglés', 'English')]],
        filtros.idioma, (v) => cambiar({idioma: v as Filtros['idioma']})));
  };
  botonMas.addEventListener('click', () => {
    masAbierto = !masAbierto;
    pintarHerramientas();
  });
  const cambiar = (parcial: Partial<Filtros>) => {
    filtros = {...filtros, ...parcial};
    if (filtros.desde > filtros.hasta) filtros = parcial.desde != null ? {...filtros, hasta: filtros.desde} : {...filtros, desde: filtros.hasta};
    guardarFiltros();
    pintarGaleria();
  };
  buscador.addEventListener('input', () => cambiar({texto: buscador.value}));

  limpiar.addEventListener('click', () => {
    buscador.value = '';
    masAbierto = false;
    cambiar({...FILTROS_VACIOS});
    buscador.focus();
  });
  teclaGaleria = (ev) => {
    if (vista !== 'escenarios' || hojaAbierta || detalleAbierto || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const objetivo = ev.target as HTMLElement;
    if (objetivo === buscador) {
      if (ev.key === 'Escape' && buscador.value) {
        buscador.value = '';
        cambiar({texto: ''});
      } else if (ev.key === 'Enter' || ev.key === 'ArrowDown') {
        ev.preventDefault();
        (rejilla.querySelector('.gal-tarjeta') as HTMLElement | null)?.focus();
      }
      return;
    }
    const tarjetaActual = objetivo.closest<HTMLElement>('.gal-tarjeta');
    if (tarjetaActual && (ev.key === 'Enter' || ev.key === ' ')) {
      ev.preventDefault();
      tarjetaActual.click();
      return;
    }
    // Flechas entre tarjetas (en orden de lectura); «/» lleva al buscador, como en muchos catálogos.
    if (tarjetaActual && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(ev.key)) {
      const todasT = [...rejilla.querySelectorAll<HTMLElement>('.gal-tarjeta')];
      const i = todasT.indexOf(tarjetaActual);
      const r = tarjetaActual.getBoundingClientRect();
      let destino: HTMLElement | undefined;
      if (ev.key === 'ArrowRight') destino = todasT[i + 1];
      else if (ev.key === 'ArrowLeft') destino = todasT[i - 1];
      else {
        const abajo = ev.key === 'ArrowDown';
        const candidatos = todasT.filter((t) => (abajo ? t.getBoundingClientRect().top > r.bottom - 2 : t.getBoundingClientRect().bottom < r.top + 2));
        destino = candidatos.sort((a, b) => {
          const da = Math.abs(a.getBoundingClientRect().top - r.top) * 4 + Math.abs(a.getBoundingClientRect().left - r.left);
          const db = Math.abs(b.getBoundingClientRect().top - r.top) * 4 + Math.abs(b.getBoundingClientRect().left - r.left);
          return da - db;
        })[0];
      }
      if (destino) {
        ev.preventDefault();
        destino.focus();
        destino.scrollIntoView({block: 'nearest'});
      }
      return;
    }
    if (ev.key === '/' && !objetivo.closest('input, textarea, select, [contenteditable]')) {
      ev.preventDefault();
      buscador.focus();
    }
  };
  const filaBuscar = crear('div', 'gal-fila-buscar');
  filaBuscar.append(buscador, botonMas);
  const filaEstado = crear('div', 'gal-estado');
  filaEstado.append(cuentaResultados, limpiar);
  herramientas.append(filaBuscar, chipsTemas, filaFiltros, filaEstado);

  let pintadoEn = '';
  const pintarGaleria = () => {
    capaGaleria.dataset.noTraducir = '';
    pintadoEn = L();
    titulo.textContent = T('Escenarios', 'Scenarios');
    subtitulo.textContent = T('Piezas listas y con fuentes. Busca o elige un tema y abre la que quieras.',
      'Ready-made, sourced pieces. Search or pick a theme, then open the one you want.');
    botonTodos.textContent = tituloRenderTodos();
    botonTodos.title = T('Encarga todos los escenarios en los formatos elegidos; antes te digo cuánto tardará',
      'Queues every scenario in the chosen formats; shows the estimated time first');
    botonTodos.disabled = !escenarios.length;
    pintarHerramientas();
    if (errorIndice) {
      const vacio = crear('div', 'gal-vacio');
      vacio.append(crear('strong', '', T('No encuentro los escenarios.', 'Scenarios not found.')), crear('p', '', errorIndice));
      rejilla.replaceChildren(vacio);
      return;
    }
    const lista = todas();
    const resultados = buscar(lista, filtros);
    const visibles = resultados.map((r) => r.ficha);
    const texto = filtros.texto.trim();
    const filtrado = !!(texto || filtros.tema || extrasActivos());
    // Temas: una sola fila; los que no tienen nada con lo buscado se ocultan (sin «0» que parezca un botón roto).
    // La cifra solo aparece cuando hay búsqueda o filtros: es lo que te encontrarías al pulsar.
    const base = buscar(lista, {...filtros, tema: ''}).map((r) => r.ficha);
    const chip = (id: string, nombre: string, n: number) => {
      const b = botonDe('', 'gal-chip gal-chip-tema');
      b.append(nombre);
      if (filtrado && id) b.append(crear('span', 'gal-chip-n', String(n)));
      b.setAttribute('aria-pressed', String(filtros.tema === id));
      if (filtrado && id) b.setAttribute('aria-label', `${nombre}: ${n}`);
      b.addEventListener('click', () => {
        cambiar({tema: filtros.tema === id ? '' : id});
        (chipsTemas.querySelector('[aria-pressed="true"]') as HTMLElement | null ?? chipsTemas.querySelector('button') as HTMLElement | null)?.focus();
      });
      return b;
    };
    chipsTemas.replaceChildren(chip('', T('Todos', 'All'), base.length),
      ...temas.map((t) => [t, base.filter((f) => f.tema === t.id).length] as const)
        .filter(([t, n]) => n || filtros.tema === t.id).map(([t, n]) => chip(t.id, en() ? t.en : t.es, n)));
    // Recuento claro: «2 resultados para «tren»», y lo que filtra además, en palabras.
    const nombreTema = temas.find((t) => t.id === filtros.tema);
    const ep = EPOCAS.find((e) => e.id === epocaDe(filtros));
    const notas = [nombreTema && (en() ? nombreTema.en : nombreTema.es), ep && (en() ? ep.en : ep.es),
      filtros.formato && (filtros.formato === 'h' ? '16:9' : '9:16'), filtros.idioma && filtros.idioma.toUpperCase()].filter(Boolean);
    const n = visibles.length;
    const cuantos = T(`${n} ${n === 1 ? 'resultado' : 'resultados'}`, `${n} ${n === 1 ? 'result' : 'results'}`);
    cuentaResultados.replaceChildren(crear('strong', '', cuantos));
    if (texto) cuentaResultados.append(T(' para ', ' for '), crear('q', '', texto));
    if (notas.length) cuentaResultados.append(T(' en ', ' in '), notas.join(' · '));
    filaEstado.hidden = !filtrado;
    const soloTexto = !filtros.tema && !extrasActivos();
    limpiar.textContent = soloTexto ? T('Borrar búsqueda', 'Clear search') : T('Quitar filtros', 'Clear filters');
    if (!escenariosListos && !escenarios.length) {
      rejilla.replaceChildren(crear('p', 'gal-tenue', T('Cargando…', 'Loading…')));
      return;
    }
    if (!visibles.length) {
      const vacio = crear('div', 'gal-vacio');
      const quitar = botonDe(limpiar.textContent ?? '', 'primario');
      quitar.addEventListener('click', () => limpiar.click());
      const sugerencias = crear('div', 'gal-sugerencias');
      sugerencias.append(crear('span', 'gal-tenue', T('Prueba con:', 'Try:')));
      for (const q of en() ? ['railway', 'Iran', 'Cold War', 'chips', 'Waterloo'] : ['tren', 'Irán', 'Guerra Fría', 'chips', 'Waterloo']) {
        const b = botonDe(q, 'gal-chip');
        b.addEventListener('click', () => {
          buscador.value = q;
          cambiar({...FILTROS_VACIOS, texto: q});
          buscador.focus();
        });
        sugerencias.append(b);
      }
      const otrosFiltros = filtros.tema || extrasActivos();
      vacio.append(crear('strong', '', texto ? T(`Nada coincide con «${texto}».`, `Nothing matches “${texto}”.`) : T('Nada con estos filtros.', 'Nothing with these filters.')),
        crear('p', '', otrosFiltros ? T('Quita los filtros para buscar en todo, o prueba otra palabra (en español o en inglés).',
          'Clear the filters to search everything, or try another word (Spanish or English).')
          : T('Prueba otra palabra, en español o en inglés.', 'Try another word, in Spanish or English.')), sugerencias, quitar);
      rejilla.replaceChildren(vacio);
      return;
    }
    // Con texto: una sola lista, lo más pertinente primero y lo encontrado resaltado.
    if (texto) {
      const sec = crear('section', 'gal-seccion gal-resultados');
      sec.dataset.tema = 'resultados';
      const malla = crear('div', 'gal-rejilla');
      malla.append(...resultados.map((r) => tarjeta(r.ficha, r.terminos)));
      sec.setAttribute('aria-label', T('Resultados', 'Results'));
      sec.append(malla);
      rejilla.replaceChildren(sec);
      return;
    }
    const orden = (a: Ficha, b: Ficha) => (a.numero ?? 999) - (b.numero ?? 999) || a.era.desde - b.era.desde;
    const grupos = [...temas.map((t) => ({id: t.id, nombre: en() ? t.en : t.es, desc: (en() ? t.desc_en : t.desc) ?? ''})),
      {id: '', nombre: T('Otros', 'Other'), desc: ''}];
    rejilla.replaceChildren(...grupos.map((g) => {
      const fichas = visibles.filter((f) => (g.id ? f.tema === g.id : !temas.some((t) => t.id === f.tema))).sort(orden);
      if (!fichas.length) return null;
      const sec = crear('section', 'gal-seccion');
      sec.dataset.tema = g.id;
      const cab = crear('div', 'gal-seccion-cab');
      const h2 = crear('h2', '', g.nombre);
      h2.id = `gal-tema-${g.id || 'otros'}`;
      sec.setAttribute('aria-labelledby', h2.id);
      cab.append(h2, crear('span', 'gal-seccion-n', String(fichas.length)), crear('p', 'gal-seccion-desc', g.desc));
      const malla = crear('div', 'gal-rejilla');
      malla.append(...fichas.map((f) => tarjeta(f)));
      sec.append(cab, malla);
      return sec;
    }).filter((x): x is HTMLElement => !!x));
  };
  // Al cambiar de idioma, todo se repinta en el idioma nuevo.
  window.addEventListener('ee-idioma', () => {
    if (pintadoEn !== L()) pintarGaleria();
  });

  const cabecera = crear('div', 'gal-cabecera');
  const textos = crear('div', 'gal-textos');
  const titulo = crear('h1', '', 'Escenarios');
  const subtitulo = crear('p', 'gal-sub');
  textos.append(titulo, subtitulo);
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
  contenedorGaleria.append(cabecera, herramientas, rejilla);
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
    const nombre = t.archivo ?? t.titulo ?? t.nombre ?? T('Vídeo', 'Video');
    const info = crear('div', 'ren-info');
    info.append(crear('strong', '', nombre), crear('span', 'gal-tenue', [t.carpeta ? conBarrasWindows(t.carpeta) : '', t.formato ?? ''].filter(Boolean).join(' · ')));
    const pct = t.total ? Math.min(100, Math.round((t.hecho / t.total) * 100)) : 0;
    const avance = crear('div', 'ren-avance');
    const barra = crear('div', 'ren-barra');
    const relleno = crear('i');
    relleno.style.width = `${t.fase === 'listo' ? 100 : pct}%`;
    barra.append(relleno);
    // Todo en el idioma de la interfaz (antes «Renderizando · 328/420 fotogramas», «En cola · puesto 1» con la interfaz
    // en inglés, 10-11).
    const fase = (en() ? FASES_EN : FASES)[t.fase] ?? t.fase;
    const detalle = t.fase === 'renderizando' ? `${fase} · ${t.hecho}/${t.total} ${T('fotogramas', 'frames')} · ${pct} %${detalleTrabajo(t) ? ` · ${detalleTrabajo(t)}` : ''}`
      : t.fase === 'listo' ? `${fase}${t.mb != null ? ` · ${en() ? String(t.mb) : String(t.mb).replace('.', ',')} MB` : ''}`
        : t.fase === 'error' || t.fase === 'rechazado' ? `${fase}: ${t.error ?? T('sin detalle', 'no details')}`
          : t.fase === 'en cola' && t.posicion ? `${fase} · ${T('puesto', 'position')} ${t.posicion}` : fase;
    avance.append(barra, crear('span', 'ren-fase', detalle));
    const tiempo = crear('div', 'ren-tiempo');
    if (t.fase === 'en cola') tiempo.textContent = t.empiezaEn != null ? `${T('empieza en', 'starts in')} ${duracionLarga(t.empiezaEn)}` : T('esperando turno', 'waiting its turn');
    else if (TERMINADAS.has(t.fase)) tiempo.textContent = t.segundos ? `${T('tardó', 'took')} ${reloj(t.segundos)}` : '';
    else tiempo.textContent = `⏱ ${reloj(t.segundos ?? 0)}${t.restante != null ? ` · ${T('quedan', 'left')} ~${reloj(t.restante)}`
      : t.fase === 'renderizando' ? ` · ${T('quedan: midiendo', 'left: measuring')}` : ''}`;
    const acciones = crear('div', 'ren-acciones');
    if (!TERMINADAS.has(t.fase)) {
      const b = botonDe(T('Cancelar', 'Cancel'), '', T('Cancelar este vídeo', 'Cancel this video'));
      b.addEventListener('click', () => {
        b.disabled = true;
        void fetch('/api/render/cancelar', {method: 'POST', body: JSON.stringify({id: t.id})})
          .then(() => refrescarCola()).catch(() => o.avisar('El servidor no responde.'));
      });
      acciones.append(b);
    } else if (t.fase === 'listo') {
      const b = botonDe(T('Abrir carpeta', 'Open folder'), 'primario', t.ruta ?? '');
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
    estadoServidor.textContent = c.modo === 'sin-servidor' ? T('Servidor de render sin conexión', 'Render server offline')
      : activos.length ? T(`${plural(activos.length, 'vídeo', 'vídeos')} en marcha`, `${activos.length} video${activos.length === 1 ? '' : 's'} running`)
        : T('Servidor de render listo', 'Render server ready');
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
      ? [activos.length - enCola ? `${activos.length - enCola} ${T('en marcha', 'running')}` : '', enCola ? `${enCola} ${T('en cola', 'queued')}` : '']
        .filter(Boolean).join(' · ') + // sin «0 en cola»
        (c.restanteTotal ? ` · ${T('todo terminado en', 'all done in')} ${duracionLarga(c.restanteTotal)}` : '') +
        (c.modo === 'estado' ? T(' · este servidor solo informa del último vídeo', ' · this server only reports the last video') : '')
      : T('Se hacen de uno en uno, en segundo plano: puedes seguir trabajando o cerrar la pestaña.',
        'They are made one at a time, in the background: you can keep working or close the tab.');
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
        if (t.carpeta && antes && !TERMINADAS.has(antes) && t.fase === 'listo') o.avisar(`${T('Vídeo listo', 'Video ready')}: ${t.archivo ?? t.titulo ?? t.nombre}`);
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
    if (v === 'editor' || v === 'renders' || v === 'escenarios' || v === 'ciudades' || v === 'historia' || v === 'cadenas' || v === 'cosmodromos' || v === 'anatomia') inicial = v;
  } catch {
    /* sin almacenamiento */
  }
  mostrar(inicial);
  pintarGaleria();
  void cargarCatalogo();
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
    .finally(() => {
      escenariosListos = true;
      pintarGaleria();
    });
  void refrescarCola();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ultimaCola) void refrescarCola();
  });

  return {mostrar, vista: () => vista};
};
