// Pestaña «Anatomía»: figuras de despiece interactivas de la skill Anatomy (MIT, wheresryan22/anatomy), servidas
// desde public/anatomia/. El usuario elige objeto y estilo gráfico (src/anatomia-estilos.ts); el estilo se inyecta
// en la figura (mismo origen) sobrescribiendo sus variables --anatomy-*. Pasar el ratón o tocar la figura la despieza.
import './anatomia.css';
import {ESTILOS, cssDe} from './anatomia-estilos';
import {idiomaActual} from './i18n';
import {montarVisor3d} from './objetos3d';
import {FERROCARRILES_HISTORICOS} from './ferrocarriles-historicos';
import type {Proyecto} from './proyecto';

type Doble = {es: string; en: string};
const OBJETOS: {id: string; nombre: Doble; nota: Doble}[] = [
  {id: 'raptor-engine', nombre: {es: 'Motor Raptor 2 (Starship)', en: 'Raptor 2 engine (Starship)'}, nota: {es: 'Despiece en 11 conjuntos y encendido', en: '11-assembly breakdown and firing'}},
  {id: 'desk-computer', nombre: {es: 'Ordenador de sobremesa', en: 'Desk computer'}, nota: {es: 'Interactivo: escribe en él', en: 'Interactive: type on it'}},
  {id: 'arcade-cabinet', nombre: {es: 'Máquina arcade', en: 'Arcade cabinet'}, nota: {es: 'Interactivo, sin despiece', en: 'Interactive, no breakdown'}},
  {id: 'ripple-tank', nombre: {es: 'Cubeta de ondas', en: 'Ripple tank'}, nota: {es: 'Ondas, agua y luz (WebGL)', en: 'Waves, water and light (WebGL)'}},
  {id: 'dial-indicator', nombre: {es: 'Reloj comparador', en: 'Dial indicator'}, nota: {es: 'Interactivo: mueve el carro', en: 'Interactive: slide the carriage'}},
  {id: 'push-button', nombre: {es: 'Pulsador', en: 'Push button'}, nota: {es: 'Interactivo: púlsalo', en: 'Interactive: press it'}},
];
const en = () => idiomaActual() === 'en';
const T = (d: Doble) => (en() ? d.en : d.es);

export const iniciarAnatomia = (o: {abrirProyecto?: (datos: Proyecto) => void} = {}) => {
  const capa = document.getElementById('anatomia');
  if (!capa) return;
  capa.dataset.noTraducir = '';
  // Keys typed here (search boxes, the figure's arrows) reach their controls, but never the editor's shortcuts below.
  capa.addEventListener('keydown', (e) => e.stopPropagation());
  let objeto = OBJETOS[0].id;
  let estilo = 'original';
  let modo: '3d' | 'exact' | 'anatomy' = '3d';
  let exacta = 'loco-rocket-1829';
  let limpiarExacta: (() => void) | null = null;
  let montado = false;
  // The 3D viewer is built once and kept across repaints (language change, mode switch): it keeps its piece and state.
  let visor: HTMLDivElement | null = null;

  const aplicarEstilo = (marco: HTMLIFrameElement) => {
    const doc = marco.contentDocument;
    if (!doc?.head) return;
    let s = doc.getElementById('ee-estilo') as HTMLStyleElement | null;
    if (!s) {
      s = doc.createElement('style');
      s.id = 'ee-estilo';
      doc.head.append(s);
    }
    s.textContent = cssDe(ESTILOS.find((e) => e.id === estilo) ?? ESTILOS[0]);
  };

  const pintar = () => {
    limpiarExacta?.();
    limpiarExacta = null;
    capa.replaceChildren();
    const cont = document.createElement('div');
    cont.className = 'ana-contenedor';
    const lat = document.createElement('div');
    lat.className = 'ana-lateral';
    const h = document.createElement('h2');
    h.textContent = en() ? 'Objects' : 'Objetos';
    const modos = document.createElement('div');
    modos.className = 'ana-modos';
    modos.setAttribute('role', 'group');
    modos.setAttribute('aria-label', en() ? 'Mode' : 'Modo');
    for (const [m, txt] of [['3d', en() ? '3D catalogue' : 'Catálogo 3D'], ['exact', en() ? 'Anatomy exact' : 'Anatomía exacta'], ['anatomy', en() ? 'Anatomy figures' : 'Figuras Anatomy']] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = txt;
      b.dataset.modo = m;
      b.setAttribute('aria-pressed', String(modo === m));
      b.addEventListener('click', () => {
        if (modo === m) return;
        modo = m;
        pintar();
        (capa.querySelector(`[data-modo="${m}"]`) as HTMLElement | null)?.focus();
      });
      modos.append(b);
    }
    const p = document.createElement('p');
    p.textContent = en() ? 'Take a real object apart, piece by piece, then pick the visual style.' : 'Despieza un objeto real pieza a pieza y elige su estilo gráfico.';
    lat.append(h, modos, p);
    if (modo === '3d') {
      p.textContent = en()
        ? 'Pick any object of the 3D catalogue, take it apart, X-ray it, click a part or an assembly to light it up and name it, then record the video.'
        : 'Elige cualquier objeto del catálogo 3D, despiézalo, míralo en rayos X, pulsa una pieza o un conjunto para iluminarlo y ver su nombre, y graba el vídeo.';
      const nuevo = !visor;
      if (!visor) {
        visor = document.createElement('div');
        visor.className = 'obj-visor';
      }
      cont.append(lat, visor);
      capa.append(cont);
      if (nuevo) montarVisor3d(visor);
      return;
    }
    if (modo === 'exact') {
      p.textContent = en() ? 'Railway pieces, a PWR reactor vessel, an RTX 2080 graphics card, Tesla Optimus, Starship, the Abrams, the F-16 and an Arleigh Burke redrawn as true Anatomy figures: every primitive of the 3D model becomes a kit solid. Hover the figure to take it apart.'
        : 'Piezas ferroviarias, la vasija de un reactor PWR, una tarjeta RTX 2080, Tesla Optimus, Starship, el Abrams, el F-16 y un Arleigh Burke redibujados como figuras Anatomy de verdad: cada primitiva del modelo 3D se convierte en un sólido del kit. Pasa el ratón por la figura para despiezarla.';
      const host = document.createElement('div');
      host.className = 'ax-host iso';
      host.dataset.theme = 'light';
      const lista = document.createElement('div');
      lista.className = 'ana-grupo';
      const et = document.createElement('span');
      et.className = 'ana-etiqueta';
      et.textContent = en() ? 'Piece' : 'Pieza';
      const filtro = document.createElement('input');
      filtro.type = 'search';
      filtro.className = 'ana-filtro';
      filtro.placeholder = en() ? 'Search: Rocket, 1830, Planet…' : 'Busca: Rocket, 1830, Planet…';
      filtro.setAttribute('aria-label', en() ? 'Search pieces' : 'Buscar piezas');
      const l = document.createElement('div');
      l.className = 'ana-piezas';
      l.setAttribute('role', 'group');
      l.setAttribute('aria-label', et.textContent);
      lista.append(et, filtro, l);
      lat.append(lista);
      cont.append(lat, host);
      capa.append(cont);
      void import('./anatomy-exact/vista').then(({PIEZAS_EXACTAS, PIEZAS_NO_EXACTAS, montarFiguraExacta, etiquetaExacta}) => {
        const nota = document.createElement('p');
        nota.className = 'ana-nota';
        nota.textContent = en()
          ? `${PIEZAS_EXACTAS.length} pieces. ${PIEZAS_NO_EXACTAS} more (arched viaducts, rock cutting, streamlined trains) are only in the 3D catalogue for now.`
          : `${PIEZAS_EXACTAS.length} piezas. Otras ${PIEZAS_NO_EXACTAS} (viaductos de arcos, trinchera, trenes aerodinámicos) de momento solo están en el catálogo 3D.`;
        if (PIEZAS_NO_EXACTAS) et.after(nota);
        const dibujar = () => {
          limpiarExacta?.();
          host.replaceChildren();
          const w = document.createElement('div');
          w.className = 'ax-wait';
          w.setAttribute('role', 'status');
          const sp = document.createElement('span');
          sp.className = 'ana-giro';
          sp.setAttribute('aria-hidden', 'true');
          w.append(sp, en() ? 'Drawing the figure…' : 'Dibujando la figura…');
          host.append(w);
          setTimeout(() => {
            const n = PIEZAS_EXACTAS.indexOf(exacta) + 1;
            limpiarExacta = montarFiguraExacta(host, exacta, n, o.abrirProyecto);
          }, 30);
        };
        // Grouped by era (first year in service), each row with its year; the search box filters name and year.
        const ERAS: [number, Doble][] = [[1840, {es: 'Pioneros · hasta 1840', en: 'Pioneers · up to 1840'}], [1900, {es: 'Siglo XIX · 1841–1900', en: '19th century · 1841–1900'}],
          [1950, {es: '1901–1950', en: '1901–1950'}], [9999, {es: 'Desde 1951', en: 'Since 1951'}]];
        // Railway pieces carry a year and go by era; the technical objects and catalogue pieces (no year) go first.
        const anio = (c: string) => FERROCARRILES_HISTORICOS[c]?.periodo[0];
        const nombreDe = (c: string) => etiquetaExacta(c);
        const vacio = document.createElement('p');
        vacio.className = 'ana-vacio';
        vacio.textContent = en() ? 'No piece matches. Clear the search to see all of them.' : 'Ninguna pieza coincide. Borra la búsqueda para verlas todas.';
        const filas: HTMLButtonElement[] = [];
        const secciones: HTMLElement[] = [];
        const GRUPOS: [Doble, string[]][] = [[{es: 'Ingeniería y catálogo', en: 'Engineering and catalogue'}, PIEZAS_EXACTAS.filter((c) => anio(c) === undefined)],
          ...ERAS.map(([hasta, rot], i): [Doble, string[]] => {
            const desde = ERAS[i - 1]?.[0] ?? -Infinity;
            return [rot, PIEZAS_EXACTAS.filter((c) => anio(c) !== undefined && anio(c)! > desde && anio(c)! <= hasta).sort((a, b) => anio(a)! - anio(b)!)];
          })];
        for (const [rot, claves] of GRUPOS) {
          if (!claves.length) continue;
          const sec = document.createElement('section');
          const hh = document.createElement('h3');
          hh.textContent = T(rot);
          sec.append(hh);
          for (const clave of claves) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ana-pieza';
            b.dataset.busca = `${nombreDe(clave)} ${anio(clave) ?? ''} ${clave}`.toLowerCase();
            const n = document.createElement('span');
            n.textContent = nombreDe(clave).replace(/\s*\(\d{4}\)$/, '').replace(/,\s*\d{4}\)$/, ')');
            const y = document.createElement('span');
            y.className = 'ana-anio';
            y.textContent = anio(clave) === undefined ? '' : String(anio(clave));
            b.append(n, y);
            b.setAttribute('aria-pressed', String(clave === exacta));
            b.addEventListener('click', () => {
              for (const o of filas) o.setAttribute('aria-pressed', String(o === b));
              exacta = clave;
              dibujar();
              if (matchMedia('(max-width: 820px)').matches) host.scrollIntoView({behavior: 'smooth', block: 'start'});
            });
            filas.push(b);
            sec.append(b);
          }
          secciones.push(sec);
          l.append(sec);
        }
        l.append(vacio);
        vacio.hidden = true;
        const filtrar = () => {
          const q = filtro.value.trim().toLowerCase();
          for (const b of filas) b.hidden = !!q && !b.dataset.busca!.includes(q);
          for (const s of secciones) s.hidden = [...s.querySelectorAll('button')].every((b) => b.hidden);
          vacio.hidden = secciones.some((s) => !s.hidden);
        };
        filtro.addEventListener('input', filtrar);
        // Lo escrito en el buscador antes de que llegara la lista (import diferido) también filtra.
        filtrar();
        l.querySelector('[aria-pressed="true"]')?.scrollIntoView({block: 'nearest'});
        dibujar();
      });
      return;
    }

    const marco = document.createElement('iframe');
    marco.className = 'ana-marco';
    marco.title = en() ? 'Interactive exploded view' : 'Despiece interactivo';
    marco.src = new URL(`anatomia/${objeto}.html`, document.baseURI).href;
    marco.addEventListener('load', () => aplicarEstilo(marco));

    const grupo = (titulo: string, items: {id: string; texto: string; titulo: string; color?: string}[], actual: string, alElegir: (id: string) => void) => {
      const g = document.createElement('div');
      g.className = 'ana-grupo ana-rejilla';
      const et = document.createElement('span');
      et.className = 'ana-etiqueta';
      et.textContent = titulo;
      const l = document.createElement('div');
      l.className = 'ana-lista';
      l.setAttribute('role', 'group');
      l.setAttribute('aria-label', titulo);
      for (const it of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = it.titulo;
        b.setAttribute('aria-pressed', String(it.id === actual));
        if (it.color) {
          const m = document.createElement('span');
          m.className = 'ana-muestra';
          m.style.background = it.color;
          b.append(m);
        }
        b.append(it.texto);
        b.addEventListener('click', () => {
          for (const o of l.children) o.setAttribute('aria-pressed', String(o === b));
          alElegir(it.id);
        });
        l.append(b);
      }
      g.append(et, l);
      return g;
    };
    lat.append(grupo(en() ? 'Object' : 'Objeto', OBJETOS.map((o) => ({id: o.id, texto: T(o.nombre), titulo: T(o.nota)})), objeto, (id) => {
      objeto = id;
      pintar();
    }));
    lat.append(grupo(en() ? 'Style' : 'Estilo', ESTILOS.map((e) => ({id: e.id, texto: T(e.nombre), titulo: T(e.uso), color: e.v.face ?? '#ffffff'})), estilo, (id) => {
      estilo = id;
      aplicarEstilo(marco);
    }));
    const ayuda = document.createElement('div');
    ayuda.className = 'ana-ayuda';
    ayuda.textContent = en()
      ? 'Raptor: hover to take it apart, point at a piece to name it, arrows go piece by piece, Esc reassembles. The other figures react to the mouse and keyboard. Each object\'s note says what it does. Texts inside the figures are in English for now.'
      : 'Raptor: pasa el ratón para despiezarlo, apunta a una pieza para ver su nombre, flechas pieza a pieza, Esc lo vuelve a montar. Las demás figuras responden al ratón y al teclado; la nota de cada objeto dice qué hace. Los textos dentro de las figuras aún están en inglés.';
    const cred = document.createElement('p');
    cred.className = 'ana-credito';
    cred.innerHTML = (en() ? 'Figures: ' : 'Figuras: ') + '<a href="https://github.com/wheresryan22/anatomy" target="_blank" rel="noopener">Anatomy</a> (MIT).';
    ayuda.setAttribute('role', 'note');
    lat.append(cred);
    lat.querySelector('.ana-grupo')?.before(ayuda);
    cont.append(lat, marco);
    capa.append(cont);
  };

  document.addEventListener('ee-vista', (e) => {
    if ((e as CustomEvent).detail === 'anatomia' && !montado) {
      montado = true;
      pintar();
    }
  });
  window.addEventListener('ee-idioma', () => {
    if (montado) pintar();
  });
};
