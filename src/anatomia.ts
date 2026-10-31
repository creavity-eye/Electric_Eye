// Pestaña «Anatomía»: figuras de despiece interactivas de la skill Anatomy (MIT, wheresryan22/anatomy), servidas
// desde public/anatomia/. El usuario elige objeto y estilo gráfico (src/anatomia-estilos.ts); el estilo se inyecta
// en la figura (mismo origen) sobrescribiendo sus variables --anatomy-*. Pasar el ratón o tocar la figura la despieza.
import './anatomia.css';
import {ESTILOS, cssDe} from './anatomia-estilos';
import {idiomaActual} from './i18n';
import {montarVisor3d} from './objetos3d';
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
    modos.className = 'ana-lista';
    modos.setAttribute('role', 'group');
    modos.setAttribute('aria-label', en() ? 'Mode' : 'Modo');
    for (const [m, txt] of [['3d', en() ? '3D catalogue' : 'Catálogo 3D'], ['exact', en() ? 'Anatomy exact' : 'Anatomía exacta'], ['anatomy', en() ? 'Anatomy figures' : 'Figuras Anatomy']] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = txt;
      b.setAttribute('aria-pressed', String(modo === m));
      b.addEventListener('click', () => {
        modo = m;
        pintar();
      });
      modos.append(b);
    }
    const p = document.createElement('p');
    p.textContent = en() ? 'Take a real object apart, piece by piece, then pick the visual style.' : 'Despieza un objeto real pieza a pieza y elige su estilo gráfico.';
    lat.append(h, p, modos);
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
      const l = document.createElement('div');
      l.className = 'ana-lista ana-lista-larga';
      l.setAttribute('role', 'group');
      l.setAttribute('aria-label', et.textContent);
      lista.append(et, l);
      lat.append(lista);
      cont.append(lat, host);
      capa.append(cont);
      void import('./anatomy-exact/vista').then(({PIEZAS_EXACTAS, PIEZAS_NO_EXACTAS, montarFiguraExacta, etiquetaExacta}) => {
        const nota = document.createElement('p');
        nota.textContent = en()
          ? `${PIEZAS_EXACTAS.length} railway pieces. ${PIEZAS_NO_EXACTAS} more (arched viaducts, the rock cutting, streamlined trains) use free-form shapes the kit conversion does not cover yet; they stay in the 3D catalogue.`
          : `${PIEZAS_EXACTAS.length} piezas ferroviarias. Otras ${PIEZAS_NO_EXACTAS} (viaductos de arcos, la trinchera en roca, trenes aerodinámicos) usan formas libres que la conversión al kit aún no cubre; siguen en el catálogo 3D.`;
        if (PIEZAS_NO_EXACTAS) et.after(nota);
        const dibujar = () => {
          limpiarExacta?.();
          host.replaceChildren();
          const w = document.createElement('div');
          w.className = 'ax-wait';
          w.textContent = en() ? 'Drawing the figure…' : 'Dibujando la figura…';
          host.append(w);
          setTimeout(() => {
            const n = PIEZAS_EXACTAS.indexOf(exacta) + 1;
            limpiarExacta = montarFiguraExacta(host, exacta, n, o.abrirProyecto);
          }, 30);
        };
        for (const clave of PIEZAS_EXACTAS) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = etiquetaExacta(clave);
          b.setAttribute('aria-pressed', String(clave === exacta));
          b.addEventListener('click', () => {
            for (const o of l.children) o.setAttribute('aria-pressed', String(o === b));
            exacta = clave;
            dibujar();
          });
          l.append(b);
        }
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
      g.className = 'ana-grupo';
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
    lat.append(ayuda, cred);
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
