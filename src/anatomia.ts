// Pestaña «Objetos»: un único panel organizado POR OBJETO, no por tecnología.
//   · Izquierda: biblioteca por tema (src/objetos-biblioteca.ts) con búsqueda, miniatura, recuento por tema y las vistas
//     que admite cada objeto. Arriba, los destacados; aparte, los «Ejemplos del kit Anatomy» (figuras de demostración).
//   · Centro: un solo visor con selector de vista (solo las que tiene el objeto): «3D» (src/objetos3d.ts: órbita, rayos X)
//     e «Ilustración (Anatomía exacta)» (src/anatomy-exact/vista.ts), con la misma barra de acciones en orden fijo:
//     Despiezar ↔ Montar · Rayos X · Aislar conjunto · Estilo · Formato · Grabar vídeo (lo que no aplica sigue visible,
//     desactivado y con su motivo).
//   · Derecha (debajo en pantallas estrechas): qué es, medidas reales, fuentes y licencia, y la lista de CONJUNTOS como
//     forma principal de diseccionar el objeto (pulsar uno lo ilumina; «Aislar conjunto» deja solo ese).
import './anatomia.css';
import {ESTILOS, cssDe} from './anatomia-estilos';
import {idiomaActual} from './i18n';
import {montarVisor3d, type Visor3d} from './objetos3d';
import {construirBiblioteca, contarTemas, DESTACADOS, KIT, TEMAS, type Doble, type ObjetoBib} from './objetos-biblioteca';
import {FERROCARRILES_HISTORICOS} from './ferrocarriles-historicos';
import {OBJETOS_TECNICOS} from './objetos-tecnicos';
import type {Proyecto} from './proyecto';
import type {FiguraExacta} from './anatomy-exact/vista';
import {crearAvance, descargar, grabarLienzo, TAM_FORMATO, type Formato, type Grabacion} from './grabar-lienzo';

type Vista = '3d' | 'exacta' | 'kit';
const en = () => idiomaActual() === 'en';
const T = (d: Doble) => (en() ? d.en : d.es);
const L = (ing: string, es: string) => (en() ? ing : es);
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', texto = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (texto) n.textContent = texto;
  return n;
};
const fmt = (m: number) => (m < 1 ? `${(m * 1000).toLocaleString(en() ? 'en-US' : 'es-ES', {maximumFractionDigits: 1})} mm` : `${m.toLocaleString(en() ? 'en-US' : 'es-ES', {maximumFractionDigits: 2})} m`);
const giro = (texto: string) => {
  const w = el('p', 'od-espera');
  w.setAttribute('role', 'status');
  const g = el('span', 'ana-giro');
  g.setAttribute('aria-hidden', 'true');
  w.append(g, texto);
  return w;
};

// ── Thumbnails: pre-rendered WebP files (scripts/miniaturas-objetos.mjs → public/objetos/miniaturas/, listed in its
// indice.json) loaded lazily by the browser over a neutral placeholder. The index is asked for as soon as the app starts
// (it is tiny), so a row gets its <img> the moment it is built. Only an object missing from the index is drawn live,
// once, small, by its own renderer, when its row comes on screen (src/miniatura-objeto.ts); if even that fails the
// placeholder settles into a quiet «3D» mark instead of shimmering for ever.
const miniaturas = (() => {
  const DIR = 'objetos/miniaturas/';
  let indice: Promise<Set<string>> | null = null;
  let hay: Set<string> | null = null;
  const leerIndice = () =>
    (indice ??= fetch(new URL(`${DIR}indice.json`, document.baseURI).href)
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: {piezas?: Record<string, unknown>}) => (hay = new Set(Object.keys(j.piezas ?? {}))))
      .catch(() => (hay = new Set<string>())));
  // Resolves when every thumbnail on screen has loaded (or after `max` ms): the heavy 3D viewer waits for it.
  const esperas: (() => void)[] = [];
  const revisar = () => {
    if (!esperas.length) return;
    const fuera = [...document.querySelectorAll<HTMLElement>('#anatomia .od-mini[data-clave]:not(.lista):not(.sin)')].some((m) => {
      const b = m.getBoundingClientRect();
      return b.width > 0 && b.bottom > 0 && b.top < innerHeight;
    });
    if (!fuera) esperas.splice(0).forEach((f) => f());
  };
  const cache = new Map<string, string>();
  const cola: {clave: string; img: HTMLElement}[] = [];
  let dibujar: ((clave: string) => string) | null = null;
  let ocupado = false;
  const poner = (img: HTMLElement, url: string) => {
    if (url) img.style.backgroundImage = `url(${url})`;
    img.classList.add(url ? 'lista' : 'sin');
    revisar();
  };
  const siguiente = async () => {
    if (ocupado) return;
    const t = cola.shift();
    if (!t) return;
    ocupado = true;
    if (!dibujar) {
      const m = await import('./miniatura-objeto');
      dibujar = (c) => m.dibujarMiniatura(c);
    }
    const idle = (window as {requestIdleCallback?: (f: () => void, o?: {timeout: number}) => number}).requestIdleCallback;
    (idle ? (f: () => void) => idle(f, {timeout: 400}) : (f: () => void) => setTimeout(f, 16))(() => {
      if (!cache.has(t.clave) && t.img.isConnected) {
        try {
          cache.set(t.clave, dibujar!(t.clave));
        } catch {
          cache.set(t.clave, '');
        }
      }
      poner(t.img, cache.get(t.clave) ?? '');
      ocupado = false;
      void siguiente();
    });
  };
  const obs = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      const img = e.target as HTMLElement;
      obs.unobserve(img);
      cola.push({clave: img.dataset.clave!, img});
    }
    void siguiente();
  });
  const enVivo = (img: HTMLElement) => {
    const clave = img.dataset.clave!;
    if (cache.has(clave)) poner(img, cache.get(clave)!);
    else obs.observe(img);
  };
  const conFoto = (img: HTMLElement, pronto: boolean) => {
    const clave = img.dataset.clave!;
    if (!hay!.has(clave)) return enVivo(img);
    const foto = el('img');
    foto.alt = '';
    foto.decoding = 'async';
    // The first rows of the list load at once; the rest when they scroll near (the browser's own lazy loading).
    foto.loading = pronto ? 'eager' : 'lazy';
    if (pronto) foto.setAttribute('fetchpriority', 'high');
    foto.width = 54;
    foto.height = 36;
    foto.addEventListener('load', () => (img.classList.add('lista'), revisar()), {once: true});
    foto.addEventListener('error', () => (foto.remove(), enVivo(img)), {once: true});
    foto.src = new URL(`${DIR}${clave}.webp`, document.baseURI).href;
    img.append(foto);
  };
  return {
    leerIndice,
    vigilar: (img: HTMLElement, pronto = false) => {
      if (hay) conFoto(img, pronto);
      else void leerIndice().then(() => img.isConnected && conFoto(img, pronto));
    },
    /** Resolves once the thumbnails on screen are in (at most `max` ms). */
    listas: (max: number) =>
      new Promise<void>((ok) => {
        esperas.push(ok);
        setTimeout(ok, max);
        requestAnimationFrame(revisar);
      }),
  };
})();

export const iniciarAnatomia = (o: {abrirProyecto?: (datos: Proyecto) => void} = {}) => {
  const capa = document.getElementById('anatomia');
  if (!capa) return;
  capa.dataset.noTraducir = '';
  // Keys typed here (search box, the figure's arrows) reach their controls, never the editor's shortcuts.
  capa.addEventListener('keydown', (e) => e.stopPropagation());
  let montado = false;
  let esperarVisor = false;
  void miniaturas.leerIndice();
  let biblioteca: ObjetoBib[] = [];
  let exactas: string[] = [];
  let vistaMod: typeof import('./anatomy-exact/vista') | null = null;
  let sel = 'loco-rocket-1829';
  let vista: Vista = '3d';
  let consulta = '';
  let aislar = false;
  let estiloKit = 'original';
  // Recording of the illustration (the 3D view records itself, src/objetos3d.ts).
  let grabEx: Grabacion | null = null;
  let formatoEx: Formato = '16x9';
  const ocupado = () => !!visor?.grabando() || !!grabEx;
  const abiertos = new Set<string>(['destacados']);
  // The 3D viewer is built once and kept (it keeps its piece and state across repaints and view switches).
  let visorEl: HTMLDivElement | null = null;
  let visor: Visor3d | null = null;
  let figura: FiguraExacta | null = null;
  let pintarFicha: () => void = () => {};
  let refrescarBarra: () => void = () => {};

  const objeto = () => biblioteca.find((x) => x.clave === sel);
  const vistasDe = (ob: ObjetoBib): Vista[] => [...(ob.vistas.d3 ? ['3d' as const] : []), ...(ob.vistas.exacta ? ['exacta' as const] : []), ...(ob.vistas.kit ? ['kit' as const] : [])];
  const NOMBRE_VISTA: Record<Vista, Doble> = {'3d': {es: '3D', en: '3D'}, exacta: {es: 'Ilustración (Anatomía exacta)', en: 'Illustration (Anatomy exact)'}, kit: {es: 'Figura del kit', en: 'Kit figure'}};
  const elegidoAhora = () => (vista === '3d' ? visor?.conjunto() ?? null : vista === 'exacta' ? figura?.elegido() ?? null : null);
  const alCambiarVisor = () => {
    pintarFicha();
    refrescarBarra();
  };

  // ── Library ──
  const pintarBiblioteca = (lib: HTMLElement) => {
    lib.replaceChildren();
    const h = el('h2', 'od-titulo', L('Objects', 'Objetos'));
    h.id = 'od-titulo';
    const intro = el('p', 'od-intro', L('Pick an object to take it apart, isolate its assemblies and record it.', 'Elige un objeto para despiezarlo, aislar sus conjuntos y grabarlo.'));
    const lab = el('label', 'od-buscar');
    const q = el('input', 'gal-buscar gal-buscar-compacto');
    q.type = 'search';
    q.autocomplete = 'off';
    q.value = consulta;
    q.placeholder = 'Abrams, PWR, Rocket, 1830…';
    lab.append(el('span', 'od-etq', L('Search objects', 'Buscar objetos')), q);
    const resumen = el('p', 'od-resumen');
    resumen.setAttribute('role', 'status');
    const lista = el('nav', 'od-temas');
    lista.setAttribute('aria-label', L('Object library by theme', 'Biblioteca de objetos por tema'));
    const leyenda = el('p', 'od-leyenda');
    leyenda.append(el('span', 'od-ins od-ins-3d', '3D'), L(' take apart, X-ray, record · ', ' despiece, rayos X, grabar · '), el('span', 'od-ins od-ins-ex', L('Illustration', 'Ilustración')), L(' Anatomy exact figure', ' figura Anatomía exacta'));
    lib.append(h, intro, lab, resumen, leyenda, lista);
    if (!biblioteca.length) {
      lista.append(giro(L('Loading the library…', 'Cargando la biblioteca…')));
      return;
    }
    const n = contarTemas(biblioteca);
    let filasHechas = 0;
    const fila = (ob: ObjetoBib) => {
      const b = el('button', 'od-item');
      b.type = 'button';
      b.dataset.clave = ob.clave;
      b.tabIndex = -1;
      b.setAttribute('aria-current', String(ob.clave === sel));
      const img = el('span', `od-mini od-mini-${ob.tema}`);
      img.setAttribute('aria-hidden', 'true');
      img.dataset.clave = ob.clave;
      const txt = el('span', 'od-item-txt');
      const insignias = el('span', 'od-insignias');
      if (ob.vistas.d3) insignias.append(el('span', 'od-ins od-ins-3d', '3D'));
      if (ob.vistas.exacta) insignias.append(el('span', 'od-ins od-ins-ex', L('Illustration', 'Ilustración')));
      if (ob.vistas.kit) insignias.append(el('span', 'od-ins od-ins-kit', L('Kit figure', 'Figura del kit')));
      txt.append(el('span', 'od-item-nombre', T(ob.nombre)), insignias);
      b.append(img, txt);
      if (ob.vistas.d3) miniaturas.vigilar(img, filasHechas++ < 16);
      b.addEventListener('click', () => elegirObjeto(ob.clave));
      return b;
    };
    const palabras = consulta.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const casa = (ob: ObjetoBib) => palabras.every((p) => ob.busca.includes(p));
    let total = 0;
    // Roving focus: one row in the tab order; arrows move between rows, Home/End to the ends.
    const rovingInicial = () => {
      const filas = [...lista.querySelectorAll<HTMLButtonElement>('.od-item')];
      if (filas.length && !filas.some((f) => f.tabIndex === 0)) (filas.find((f) => f.getAttribute('aria-current') === 'true') ?? filas[0]).tabIndex = 0;
    };
    for (const t of TEMAS) {
      const obs = t.id === 'destacados' ? DESTACADOS.map((k) => biblioteca.find((x) => x.clave === k)).filter((x): x is ObjetoBib => !!x) : biblioteca.filter((x) => x.tema === t.id);
      const vis = obs.filter(casa);
      if (!vis.length) continue;
      if (t.id !== 'destacados') total += vis.length;
      const d = el('details', `od-tema od-tema-${t.id}`);
      d.open = palabras.length > 0 || abiertos.has(t.id);
      const s = el('summary');
      const c = el('span', 'od-tema-n', palabras.length ? `${vis.length}/${n[t.id]}` : String(n[t.id]));
      s.append(el('span', 'od-tema-nombre', T(t.nombre)), c);
      s.setAttribute('aria-label', `${T(t.nombre)}, ${palabras.length ? L(`${vis.length} of ${n[t.id]} objects`, `${vis.length} de ${n[t.id]} objetos`) : L(`${n[t.id]} objects`, `${n[t.id]} objetos`)}`);
      d.append(s);
      if (t.id === 'kit') d.append(el('p', 'od-tema-nota', L('Demo figures that ship with the Anatomy kit (MIT); not part of our catalogue.', 'Figuras de demostración que trae el kit Anatomy (MIT); no son de nuestro catálogo.')));
      const cont = el('div', 'od-items');
      cont.setAttribute('role', 'list');
      d.append(cont);
      // Rows are built when the theme is opened (500+ objects: only what is shown is built).
      const llenar = () => {
        d.dataset.lleno = '1';
        let sub = '';
        for (const ob of vis) {
          const s2 = ob.sub && t.id !== 'destacados' ? T(ob.sub) : '';
          if (s2 && s2 !== sub) {
            sub = s2;
            cont.append(el('h3', 'od-sub', s2));
          }
          const li = el('div');
          li.setAttribute('role', 'listitem');
          li.append(fila(ob));
          cont.append(li);
        }
        rovingInicial();
      };
      d.addEventListener('toggle', () => {
        if (d.open) abiertos.add(t.id);
        else if (!palabras.length) abiertos.delete(t.id);
        if (d.open && !d.dataset.lleno) llenar();
      });
      if (d.open) llenar();
      lista.append(d);
    }
    resumen.textContent = palabras.length
      ? total ? total === 1 ? L('1 object matches', '1 objeto coincide') : L(`${total} objects match`, `${total} objetos coinciden`) : ''
      : L(`${biblioteca.length} objects in ${TEMAS.length - 1} themes`, `${biblioteca.length} objetos en ${TEMAS.length - 1} temas`);
    if (palabras.length && !total) {
      const v = el('div', 'gal-vacio od-vacio');
      v.append(el('p', '', L(`Nothing matches «${consulta.trim()}». Try another word: tank, reactor, locomotive…`, `Nada coincide con «${consulta.trim()}». Prueba otra palabra: tanque, reactor, locomotora…`)));
      const b = el('button', 'od-btn', L('Clear search', 'Borrar la búsqueda'));
      b.type = 'button';
      b.addEventListener('click', () => {
        consulta = '';
        pintarBiblioteca(lib);
        (lib.querySelector('input[type=search]') as HTMLInputElement | null)?.focus();
      });
      v.append(b);
      lista.append(v);
    }
    lista.addEventListener('keydown', (e) => {
      const filas = [...lista.querySelectorAll<HTMLButtonElement>('.od-item')].filter((f) => f.offsetParent);
      const i = filas.indexOf(document.activeElement as HTMLButtonElement);
      if (i < 0) return;
      const j = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? filas.length - 1 : -2;
      if (j === -2) return;
      e.preventDefault();
      const f = filas[Math.max(0, Math.min(filas.length - 1, j))];
      for (const x of filas) x.tabIndex = -1;
      f.tabIndex = 0;
      f.focus();
    });
    let tq = 0;
    q.addEventListener('input', () => {
      clearTimeout(tq);
      tq = window.setTimeout(() => {
        consulta = q.value;
        const pos = q.selectionStart;
        pintarBiblioteca(lib);
        const nq = lib.querySelector('input[type=search]') as HTMLInputElement;
        nq.focus();
        nq.setSelectionRange(pos, pos);
      }, 160);
    });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const f = lista.querySelector<HTMLButtonElement>('.od-item');
        if (!f) return;
        for (const x of lista.querySelectorAll<HTMLButtonElement>('.od-item')) x.tabIndex = -1;
        f.tabIndex = 0;
        f.focus();
      } else if (e.key === 'Enter') lista.querySelector<HTMLButtonElement>('.od-item')?.click();
    });
  };

  const elegirObjeto = (clave: string) => {
    if (ocupado()) return;
    const ob = biblioteca.find((x) => x.clave === clave);
    if (!ob) return;
    sel = clave;
    abiertos.add(ob.tema);
    const vs = vistasDe(ob);
    if (!vs.includes(vista)) vista = vs[0];
    aislar = false;
    for (const b of capa.querySelectorAll<HTMLElement>('.od-item')) b.setAttribute('aria-current', String(b.dataset.clave === clave));
    pintarCentro();
    if (matchMedia('(max-width: 820px)').matches) centro.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  // ── Centre: name, view switcher, action bar, stage ──
  const centro = el('section', 'od-centro');
  const ficha = el('aside', 'od-ficha');
  const pintarCentro = () => {
    figura?.();
    figura = null;
    centro.replaceChildren();
    const ob = objeto();
    if (!ob || esperarVisor) {
      centro.append(giro(L('Loading…', 'Cargando…')));
      ficha.replaceChildren();
      return;
    }
    centro.setAttribute('aria-label', T(ob.nombre));
    const cab = el('div', 'od-cab');
    const vistas = el('div', 'od-vistas');
    vistas.setAttribute('role', 'group');
    vistas.setAttribute('aria-label', L('View', 'Vista'));
    for (const v of vistasDe(ob)) {
      const b = el('button', '', T(NOMBRE_VISTA[v]));
      b.type = 'button';
      b.dataset.vista = v;
      b.setAttribute('aria-pressed', String(v === vista));
      b.addEventListener('click', () => {
        if (v === vista || ocupado()) return;
        vista = v;
        aislar = false;
        visor?.aislar(false);
        pintarCentro();
        (centro.querySelector(`.od-vistas [data-vista="${v}"]`) as HTMLElement | null)?.focus();
      });
      vistas.append(b);
    }
    cab.append(el('h2', 'od-nombre', T(ob.nombre)), vistas);
    const barra = el('div', 'od-acciones');
    barra.setAttribute('role', 'toolbar');
    barra.setAttribute('aria-label', L('Actions', 'Acciones'));
    const pie = el('div', 'od-pie');
    const escenario = el('div', 'od-escenario');
    centro.append(cab, barra, pie, escenario);

    if (vista === '3d') {
      if (!visorEl) {
        visorEl = el('div', 'obj-visor');
        escenario.append(visorEl);
        visor = montarVisor3d(visorEl, true);
        visor.alCambiar(alCambiarVisor);
      } else escenario.append(visorEl);
      if (visor!.clave() !== ob.clave) {
        const w = giro(L('Building the object…', 'Construyendo el objeto…'));
        w.classList.add('od-cargando');
        escenario.append(w);
        setTimeout(() => {
          if (objeto()?.clave === ob.clave) visor!.cargar(ob.clave);
          visor!.aislar(false);
          w.remove();
          alCambiarVisor();
        }, 30);
      } else visor!.aislar(aislar);
      pie.append(visor!.controles.progreso, visor!.controles.estado);
    } else if (vista === 'exacta' && vistaMod && ob.exacta) {
      const host = el('div', 'ax-host iso');
      host.dataset.theme = 'light';
      const w = giro(L('Drawing the figure…', 'Dibujando la figura…'));
      w.className = 'ax-wait';
      host.append(w);
      escenario.append(host);
      const clave = ob.exacta;
      const vigente = () => objeto()?.exacta === clave && vista === 'exacta' && host.isConnected;
      setTimeout(() => {
        if (!vigente()) return;
        void vistaMod!.prepararFiguraExacta(clave).catch(() => undefined).then(() => {
          if (!vigente()) return;
          figura = vistaMod!.montarFiguraExacta(host, clave, exactas.indexOf(clave) + 1, o.abrirProyecto);
          figura.alCambiar(alCambiarVisor);
          alCambiarVisor();
        });
      }, 30);
    } else if (vista === 'kit') {
      const marco = el('iframe', 'ana-marco');
      marco.title = L(`${T(ob.nombre)}: interactive figure`, `${T(ob.nombre)}: figura interactiva`);
      marco.src = new URL(`anatomia/${ob.clave.slice(4)}.html`, document.baseURI).href;
      marco.addEventListener('load', () => aplicarEstiloKit(marco));
      escenario.append(marco);
    }

    // Action bar, always in this order. What a view cannot do stays visible, disabled, with the reason as tooltip.
    // What a view cannot do: the reason is the tooltip and, on click or Enter, a visible line under the bar (nothing hidden).
    const avisoMotivo = el('div', 'od-motivo');
    avisoMotivo.setAttribute('role', 'status');
    pie.append(avisoMotivo);
    const motivo = (b: HTMLElement, por: string) => {
      b.setAttribute('aria-disabled', 'true');
      b.title = por;
      b.classList.add('od-no');
      if (!b.dataset.motivo) b.addEventListener('click', () => {
        if (b.getAttribute('aria-disabled') === 'true') avisoMotivo.textContent = b.title;
      });
      b.dataset.motivo = '1';
    };
    const boton = (texto: string, cls = '') => {
      const b = el('button', `od-btn ${cls}`.trim(), texto);
      b.type = 'button';
      return b;
    };
    const grupo = (cls: string, ...h: HTMLElement[]) => {
      const g = el('div', `od-grupo ${cls}`);
      g.append(...h);
      return g;
    };
    const soloKit = L('The kit figure takes itself apart: hover it or use its own keys.', 'La figura del kit se despieza sola: pasa el ratón o usa sus teclas.');
    let despiece: HTMLElement[];
    let rayos: HTMLElement;
    let estilo: HTMLElement;
    let formato: HTMLElement;
    let grabar: HTMLElement;
    let aEx: HTMLButtonElement | null = null;
    const c = visor?.controles;
    if (vista === '3d' && c) {
      despiece = [c.apart, c.desliz];
      c.apart.classList.add('od-btn');
      c.rayos.classList.add('od-btn');
      c.estilo.classList.add('od-sel');
      c.formato.classList.add('od-sel');
      c.grabar.classList.add('od-btn', 'od-grabar');
      [rayos, estilo, formato, grabar] = [c.rayos, c.estilo, c.formato, c.grabar];
    } else {
      aEx = boton(L('Take apart', 'Despiezar'));
      aEx.setAttribute('aria-pressed', 'false');
      if (vista === 'kit') motivo(aEx, soloKit);
      else
        aEx.addEventListener('click', () => {
          if (figura && !grabEx) figura.ponerApart(!figura.apart());
        });
      despiece = [aEx];
      rayos = boton(L('X-ray', 'Rayos X'));
      if (vista === 'kit') motivo(rayos, L('The kit figure has no X-ray: switch to «3D» or «Illustration».', 'La figura del kit no tiene rayos X: cambia a «3D» o a «Ilustración».'));
      else {
        rayos.setAttribute('aria-pressed', String(!!(figura as FiguraExacta | null)?.conRayos()));
        rayos.title = L('See through: every part is drawn whole, so clear fills show the parts behind', 'Ver a través: cada pieza está dibujada entera, así que con los rellenos transparentes se ven las de detrás');
        rayos.addEventListener('click', () => {
          if (!figura || grabEx) return;
          figura.rayos(!figura.conRayos());
          rayos.setAttribute('aria-pressed', String(figura.conRayos()));
        });
      }
      const sEst = el('select', 'od-sel');
      sEst.setAttribute('aria-label', L('Style', 'Estilo'));
      sEst.title = L('Style', 'Estilo');
      if (vista === 'kit') {
        sEst.append(...ESTILOS.map((e) => new Option(T(e.nombre), e.id)));
        sEst.value = estiloKit;
        sEst.addEventListener('change', () => {
          estiloKit = sEst.value;
          const m = centro.querySelector('iframe') as HTMLIFrameElement | null;
          if (m) aplicarEstiloKit(m);
        });
      } else {
        sEst.append(new Option(L('Anatomy line', 'Línea Anatomía'), 'linea'));
        sEst.disabled = true;
        sEst.title = L('The illustration is always drawn in the Anatomy line', 'La ilustración se dibuja siempre en línea Anatomy');
      }
      estilo = sEst;
      const sFor = el('select', 'od-sel');
      sFor.append(new Option('16:9', '16x9'), new Option('9:16', '9x16'));
      sFor.setAttribute('aria-label', L('Video format', 'Formato del vídeo'));
      formato = sFor;
      grabar = boton(L('● Record video', '● Grabar vídeo'), 'od-grabar');
      if (vista === 'kit') {
        sFor.disabled = true;
        sFor.title = L('Video format: in the 3D view and the illustration', 'Formato del vídeo: en la vista 3D y en la ilustración');
        motivo(grabar, L('The kit figure cannot be recorded: switch to «3D» or «Illustration» to record this object.', 'La figura del kit no se puede grabar: cambia a «3D» o a «Ilustración» para grabar este objeto.'));
      } else {
        sFor.value = formatoEx;
        sFor.title = L('Video format', 'Formato del vídeo');
        const nombreVideo = () => `illustration-${(objeto()?.exacta ?? sel).replace(/[^\w.-]+/g, '-')}-${formatoEx}.webm`;
        const avance = crearAvance();
        const progreso = avance.progreso;
        const esEs = () => L('en', 'es') === 'es';
        const estado = el('div', 'obj-estado');
        estado.setAttribute('role', 'status');
        const destino = () => (estado.textContent = L(`Saved to your Downloads folder as ${nombreVideo()}`, `Se guarda en tu carpeta de Descargas como ${nombreVideo()}`));
        destino();
        pie.append(progreso, estado);
        sFor.addEventListener('change', () => {
          formatoEx = sFor.value as Formato;
          destino();
        });
        grabar.title = L('Records assembled → apart → each assembly → reassembled (10 s) as WebM: 1920×1080 in 16:9, 1080×1920 in 9:16',
          'Graba montada → despiece → cada conjunto → montada (10 s) en WebM: 1920×1080 en 16:9, 1080×1920 en 9:16');
        const bloquear = (si: boolean) => {
          for (const b of [sFor, aEx, rayos as HTMLButtonElement]) if (b) (b as HTMLButtonElement | HTMLSelectElement).disabled = si;
          for (const b of capa.querySelectorAll<HTMLButtonElement>('.od-conj, .od-vistas button')) b.disabled = si;
          ais.disabled = si;
        };
        grabar.addEventListener('click', () => {
          if (grabEx) {
            grabEx.cancelar();
            return;
          }
          if (!figura) return;
          const [W, H] = TAM_FORMATO[formatoEx];
          const lienzo = Object.assign(document.createElement('canvas'), {width: W, height: H});
          // CPU canvas: the frame is pasted from bitmaps, then read back by the encoder; on the GPU each frame waited for a
          // round trip to the GPU process (~3 s per frame with a software GPU).
          const ctx = lienzo.getContext('2d', {willReadFrequently: true})!;
          const g = figura.grabador(W, H);
          const nombre = nombreVideo();
          const cancelarTxt = (p: number) => L(`■ Cancel · ${p} %`, `■ Cancelar · ${p} %`);
          grabar.textContent = cancelarTxt(0);
          grabar.title = L('Stop and discard this recording', 'Detiene y descarta esta grabación');
          grabar.classList.add('grabando');
          grabar.setAttribute('aria-busy', 'true');
          avance.empezar(300, esEs());
          estado.textContent = L(`Recording ${W}×${H} → ${nombre}`, `Grabando ${W}×${H} → ${nombre}`);
          const rec = grabarLienzo(lienzo, 10, 30, (s) => g.dibujar(ctx, s), (f) => {
            avance.pintar(f, 300, esEs());
            grabar.textContent = cancelarTxt(Math.floor(f * 100));
          });
          grabEx = rec;
          bloquear(true);
          const fin = (blob: Blob | null, error = false) => {
            grabEx = null;
            g.terminar();
            bloquear(false);
            avance.ocultar();
            grabar.classList.remove('grabando');
            grabar.removeAttribute('aria-busy');
            grabar.textContent = L('● Record video', '● Grabar vídeo');
            if (blob) {
              descargar(blob, nombre);
              capa.dataset.ultimoVideo = String(blob.size);
              estado.textContent = L(`Saved: ${nombre} (${(blob.size / 1e6).toLocaleString('en-US', {maximumFractionDigits: 1})} MB) in Downloads`,
                `Guardado: ${nombre} (${(blob.size / 1e6).toLocaleString('es-ES', {maximumFractionDigits: 1})} MB) en Descargas`);
            } else estado.textContent = error ? L('This browser cannot encode video. Use an up-to-date Chrome or Edge.', 'Este navegador no puede codificar vídeo. Usa Chrome o Edge actualizados.')
              : L('Recording cancelled: nothing was saved.', 'Grabación cancelada: no se ha guardado nada.');
            refrescarBarra();
          };
          rec.hecho.then((b) => fin(b), (e) => {
            console.error('[grabar]', e);
            fin(null, true);
          });
        });
      }
    }
    const ais = boton(L('Isolate assembly', 'Aislar conjunto'));
    ais.addEventListener('click', () => {
      if (ais.getAttribute('aria-disabled') === 'true' || ocupado()) return;
      aislar = !aislar;
      if (vista === '3d') visor?.aislar(aislar);
      else figura?.aislar(aislar);
      refrescarBarra();
    });
    barra.append(grupo('od-g-despiece', ...despiece), grupo('od-g-ver', rayos, ais), grupo('od-g-estilo', estilo, formato), grupo('od-g-video', grabar));
    refrescarBarra = () => {
      const elegido = elegidoAhora();
      if (!elegido && aislar) aislar = false;
      ais.setAttribute('aria-pressed', String(aislar));
      ais.classList.remove('od-no');
      ais.removeAttribute('aria-disabled');
      ais.title = L('Show only the chosen assembly', 'Muestra solo el conjunto elegido');
      if (vista === 'kit') motivo(ais, soloKit);
      else if (!elegido) motivo(ais, L('Choose an assembly in the list first', 'Elige antes un conjunto de la lista'));
      if (vista === 'exacta') rayos.setAttribute('aria-pressed', String(!!figura?.conRayos()));
      if (aEx && vista === 'exacta') {
        const on = !!figura?.apart();
        aEx.textContent = on ? L('Reassemble', 'Montar') : L('Take apart', 'Despiezar');
        aEx.setAttribute('aria-pressed', String(on));
        // Until the figure is drawn, take apart, X-ray and record say why they wait (a click shows the reason).
        const esperando = L('Wait: the figure is still being drawn', 'Espera: la figura aún se está dibujando');
        for (const b of [aEx, rayos, grabar]) {
          if (!figura) {
            if (b.dataset.tit === undefined) b.dataset.tit = b.title;
            motivo(b, esperando);
          } else if (b.dataset.tit !== undefined) {
            b.removeAttribute('aria-disabled');
            b.classList.remove('od-no');
            b.title = b.dataset.tit;
            delete b.dataset.tit;
          }
        }
        if (figura && avisoMotivo.textContent === esperando) avisoMotivo.textContent = '';
      }
    };
    refrescarBarra();
    pintarFicha();
  };

  const aplicarEstiloKit = (marco: HTMLIFrameElement) => {
    const doc = marco.contentDocument;
    if (!doc?.head) return;
    let s = doc.getElementById('ee-estilo') as HTMLStyleElement | null;
    if (!s) {
      s = doc.createElement('style');
      s.id = 'ee-estilo';
      doc.head.append(s);
    }
    s.textContent = cssDe(ESTILOS.find((e) => e.id === estiloKit) ?? ESTILOS[0]);
  };

  // ── Object panel: what it is, real size, assemblies (to dissect), sources ──
  pintarFicha = () => {
    const foco = document.activeElement instanceof HTMLElement && ficha.contains(document.activeElement) ? [...ficha.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    ficha.replaceChildren();
    const ob = objeto();
    if (!ob) return;
    const p = ob.pieza;
    const sec = (titulo: string) => {
      const s = el('section', 'od-sec');
      s.append(el('h3', 'od-sec-t', titulo));
      ficha.append(s);
      return s;
    };
    const tema = TEMAS.find((t) => t.id === ob.tema);
    const que = sec(L('What it is', 'Qué es'));
    if (tema) que.append(el('p', 'od-tema-chip', T(tema.nombre) + (ob.sub ? ` · ${T(ob.sub)}` : '')));
    const kit = KIT.find((k) => `kit:${k.id}` === ob.clave);
    const desc = kit ? T(kit.nota) : p ? (en() ? p.descripcion_en : p.descripcion) : '';
    if (desc) que.append(el('p', 'od-desc', desc));
    const tec = OBJETOS_TECNICOS[ob.clave];
    const fer = FERROCARRILES_HISTORICOS[ob.clave];
    const m = tec?.metros ?? fer?.metros ?? p?.metros;
    if (m || fer?.periodo) {
      const dl = el('dl', 'od-datos');
      const dato = (k: string, v: string) => dl.append(el('dt', '', k), el('dd', '', v));
      if (m && p?.diametro) {
        dato(L('Real size (diameter × height)', 'Medidas reales (diámetro × alto)'), `${fmt(p.diametro)} × ${fmt(m[2])}`);
        if (m[0] > p.diametro * 1.02) dato(L('Widest point (fairing, fins, boosters or legs)', 'Parte más ancha (cofia, aletas, aceleradores o patas)'), fmt(m[0]));
      } else if (m) dato(L('Real size (L × W × H)', 'Medidas reales (largo × ancho × alto)'), m.map(fmt).join(' × '));
      if (fer?.periodo) dato(L('In service', 'En servicio'), `${fer.periodo[0]}${fer.periodo[1] === 9999 ? L('–today', '–hoy') : fer.periodo[1] !== fer.periodo[0] ? `–${fer.periodo[1]}` : ''}`);
      que.append(dl);
    }

    // Assemblies: the main way to dissect.
    const de3d = vista === '3d' && visor && visor.clave() === ob.clave;
    const cs = de3d ? visor!.conjuntos() : vista === 'exacta' && figura ? figura.conjuntos : [];
    const total = de3d ? visor!.partes() : vista === 'exacta' && figura ? figura.partes : 0;
    const elegido = elegidoAhora();
    const sc = sec(L('Assemblies', 'Conjuntos'));
    if (vista === 'kit') sc.append(el('p', 'od-desc', L('The kit figure carries its own breakdown: hover it to take it apart. Its labels are in English.', 'La figura del kit trae su propio despiece: pasa el ratón para despiezarla. Sus rótulos están en inglés.')));
    else if (!cs.length) sc.append(giro(L('Reading the assemblies…', 'Leyendo los conjuntos…')));
    else {
      sc.append(el('p', 'od-cuenta', L(`${cs.length} assemblies · ${total} parts. Pick one to light it up; «Isolate assembly» leaves only that one.`, `${cs.length} conjuntos · ${total} piezas. Pulsa uno para iluminarlo; «Aislar conjunto» deja solo ese.`)));
      const ul = el('div', 'od-conjuntos');
      ul.setAttribute('role', 'group');
      ul.setAttribute('aria-label', L('Assemblies', 'Conjuntos'));
      for (const c of [null, ...cs]) {
        const b = el('button', 'od-conj');
        b.type = 'button';
        b.setAttribute('aria-pressed', String((c?.id ?? null) === elegido));
        b.append(el('span', 'od-conj-n', c ? c.nombre : L('All', 'Todos')), el('span', 'od-conj-c', String(c ? c.n : total)));
        b.disabled = ocupado();
        b.addEventListener('click', () => {
          if (ocupado()) return;
          const id = c?.id ?? null;
          if (id === null) aislar = false;
          if (vista === '3d') {
            visor?.elegirConjunto(id);
            visor?.aislar(aislar);
          } else {
            figura?.elegir(id);
            figura?.aislar(aislar);
          }
        });
        ul.append(b);
      }
      sc.append(ul);
    }

    // Sources and licence.
    const sf = sec(L('Sources', 'Fuentes'));
    const enlace = (url: string, texto: string) => {
      const a = el('a', '', texto);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      return a;
    };
    const li = (...h: (Node | string)[]) => {
      const x = el('p', 'od-fuente');
      x.append(...h);
      sf.append(x);
    };
    const host = (u: string) => new URL(u).hostname.replace(/^www\./, '');
    if (kit) li(L('Figure: ', 'Figura: '), enlace('https://github.com/wheresryan22/anatomy', 'Anatomy'), ' (MIT).');
    else if (tec) {
      li(en() ? tec.fuente_en : tec.fuente, '. ', enlace(tec.url_fuente, host(tec.url_fuente)));
      li(en() ? tec.pie_en : tec.pie);
    } else if (fer) {
      li(en() ? fer.fuente_en || fer.fuente : fer.fuente);
      li(L('Measurements: ', 'Medidas: '), enlace(fer.url_fuente, host(fer.url_fuente)));
      li(L('Reference image: ', 'Imagen de referencia: '), enlace(fer.referencia.commons, 'Wikimedia Commons'), ` · ${fer.referencia.autor} · ${fer.referencia.licencia}`);
    } else if (p?.fuente) li(en() ? p.fuente_en || p.fuente : p.fuente);
    // Catalogue note (what the model stands for, with its citations); English when it has one, Spanish otherwise.
    if (!kit && p?.nota) li(en() ? p.nota_en || p.nota : p.nota);
    if (!sf.querySelector('.od-fuente'))
      sf.append(el('p', 'od-desc', L('The catalogue cites no source for this model; its size is the catalogue entry\'s.', 'El catálogo no cita fuente para este modelo; sus medidas son las de su ficha del catálogo.')));
    if (foco >= 0) ficha.querySelectorAll('button')[foco]?.focus();
  };

  // Once the illustration module is in: the «Illustration» badge on the rows that have one, without rebuilding the list.
  const marcarExactas = () => {
    const con = new Set(biblioteca.filter((x) => x.vistas.exacta).map((x) => x.clave));
    for (const b of capa.querySelectorAll<HTMLElement>('.od-item')) {
      const ins = b.querySelector('.od-insignias');
      if (ins && con.has(b.dataset.clave!) && !ins.querySelector('.od-ins-ex')) ins.append(el('span', 'od-ins od-ins-ex', L('Illustration', 'Ilustración')));
    }
  };
  const pintar = () => {
    capa.replaceChildren();
    const raiz = el('div', 'od');
    const lib = el('aside', 'od-lib');
    lib.setAttribute('aria-labelledby', 'od-titulo');
    pintarBiblioteca(lib);
    ficha.setAttribute('aria-label', L('About this object', 'Sobre este objeto'));
    raiz.append(lib, centro, ficha);
    capa.append(raiz);
    pintarCentro();
  };

  // Otra pestaña pide un objeto concreto (Cosmódromos → «Ver en Objetos»): antes de montar, es el inicial.
  document.addEventListener('ee-objeto', (e) => {
    const clave = String((e as CustomEvent).detail ?? '');
    if (!clave) return;
    if (!montado) sel = clave;
    else elegirObjeto(clave);
  });
  document.addEventListener('ee-vista', (e) => {
    if ((e as CustomEvent).detail === 'anatomia' && !montado) {
      montado = true;
      // The library is painted at once from the 3D catalogue (already in the editor bundle) and its thumbnails come in
      // first; the 3D viewer and the illustration module (both heavy on the main thread) start only once they are on
      // screen (or after 4 s), so the list never waits behind them. The «Illustration» badges are added in place.
      biblioteca = construirBiblioteca([]);
      // Objeto pedido desde otra pestaña: su tema abierto para que se vea su fila.
      const pedido = biblioteca.find((x) => x.clave === sel);
      if (pedido) abiertos.add(pedido.tema);
      esperarVisor = true;
      pintar();
      // Two frames after the thumbnails are in, so they are painted before the viewer takes the main thread.
      const tras2Cuadros = () => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 0))));
      void miniaturas.listas(4000).then(tras2Cuadros).then(() => {
        esperarVisor = false;
        pintarCentro();
        return import('./anatomy-exact/vista');
      }).then((m) => {
        vistaMod = m;
        exactas = m.PIEZAS_EXACTAS;
        biblioteca = construirBiblioteca(exactas);
        marcarExactas();
        pintarCentro();
      });
    }
  });
  // A language change repaints everything: never in the middle of a recording (it would drop the figure being filmed).
  let idiomaPendiente = false;
  window.addEventListener('ee-idioma', () => {
    if (!montado) return;
    if (ocupado()) idiomaPendiente = true;
    else pintar();
  });
  setInterval(() => {
    if (idiomaPendiente && !ocupado()) {
      idiomaPendiente = false;
      pintar();
    }
  }, 500);
};
