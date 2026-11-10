// Barra superior que cabe en cualquier ancho (1280–1920 px y más): si no cabe, los botones menos usados pasan, en este
// orden, a un menú «⋯ Más» al final de la barra. Se mueven los mismos nodos (conservan sus eventos) y vuelven a su sitio
// cuando hay hueco. «Chat» y «Exportar vídeo» nunca se pliegan.
// En pantallas de 1280–1366 px, después de los botones también se pliegan los selectores de época, FPS, zona segura y formato.
// Época y FPS (se tocan una vez por proyecto) se pliegan antes que Nuevo/Abrir/Guardar/PNG, que se usan a diario: a 1920 px
// salían todos los botones al menú para dejar sitio a dos selectores (20-10).
// Zona segura y Formato (también una vez por proyecto; «▭ Horizontal / ▯ Reel» sigue en la barra) se pliegan antes que
// los botones: a 1920 px ocupaban ~440 px y mandaban Abrir, Trabajos, Demo, Capturar PNG y Borrador rápido al menú (21-10).
// La pastilla de fluidez (fps de la vista previa) es lo primero en plegarse: es informativa y robaba ancho a las pestañas (ux-editor).
const ORDEN = ['fluidez', 'l-epoca', 'l-fps', 'l-zona', 'l-formato', 'b-demo', 'b-trabajos', 'b-idioma', 'b-tema', 'b-borrador', 'b-png', 'b-abrir', 'b-guardar', 'b-nuevo'];

export function iniciarBarraMas(): void {
  const barra = document.querySelector<HTMLElement>('.barra');
  const derecha = barra?.querySelector<HTMLElement>('.grupo.derecha');
  if (!barra || !derecha) return;
  const boton = document.createElement('button');
  boton.id = 'b-mas';
  boton.type = 'button';
  boton.textContent = '⋯ Más';
  boton.title = 'Más acciones (las que no caben en la barra)';
  boton.setAttribute('aria-haspopup', 'menu');
  boton.hidden = true;
  derecha.prepend(boton);
  const menu = document.createElement('div');
  menu.id = 'menu-mas';
  menu.className = 'menu-mas';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  document.body.append(menu);
  const sitios = new Map<HTMLElement, Comment>();
  for (const id of ORDEN) {
    const el = document.getElementById(id);
    if (!el) continue;
    const marca = document.createComment(`sitio de #${id}`);
    el.before(marca);
    sitios.set(el, marca);
  }
  const cabe = () => barra.scrollWidth <= barra.clientWidth + 1;
  // Un control en uso (desplegable abierto, campo con el cursor) no se toca: mover su nodo en el DOM cierra el
  // desplegable nativo y le quita el foco. Era el fallo de «Formato» y «Zona segura», que no se dejaban usar (20-10):
  // la red de seguridad de abajo replegaba la barra cada 1,5 s y los cerraba al instante. Se reintenta después.
  // «En uso» desde que se pulsa o se teclea en un control de la barra hasta que se elige una opción, pierde el foco o se
  // pulsa en otro sitio. Sin límite de tiempo: un desplegable puede quedarse abierto lo que quiera el usuario.
  let enUsoAhora = false;
  const esControl = (e: Event) => Boolean((e.target as HTMLElement | null)?.closest?.('select, input, textarea'));
  // Con un botón pulsado tampoco se mueve nada: recolocar la barra entre el pointerdown y el pointerup dejaba el botón
  // fuera del dedo y el clic no llegaba (todas las acciones del menú «⋯ Más» fallaban con una pulsación normal, 20-10).
  // Se reajusta al soltar.
  let pulsado = false;
  document.addEventListener('pointerdown', (e) => {
    pulsado = true;
    enUsoAhora = esControl(e) && (barra.contains(e.target as Node) || menu.contains(e.target as Node));
  }, true);
  const soltar = () => {
    if (!pulsado) return;
    pulsado = false;
    if (!enUsoAhora) window.setTimeout(pedir, 0);
  };
  document.addEventListener('pointerup', soltar, true);
  document.addEventListener('pointercancel', soltar, true);
  addEventListener('blur', soltar);
  for (const zona of [barra, menu]) {
    zona.addEventListener('keydown', (e) => { if (esControl(e)) enUsoAhora = true; }, true);
    // Elegida una opción, el desplegable ya se ha cerrado: la barra puede recolocarse en seguida.
    zona.addEventListener('change', () => { enUsoAhora = false; window.setTimeout(pedir, 0); }, true);
    // El foco que pasa de un control de la barra a otro (pulsar el desplegable siguiente) no lo suelta: ese focusout
    // desmarcaba «en uso» con el desplegable nuevo ya abierto y la barra lo cerraba (fallo intermitente al arrancar).
    zona.addEventListener('focusout', (e) => {
      const a = (e as FocusEvent).relatedTarget as HTMLElement | null;
      if (a?.matches?.('select, input, textarea') && (barra.contains(a) || menu.contains(a))) return;
      enUsoAhora = false;
      window.setTimeout(pedir, 0);
    }, true);
  }
  const enUso = () => {
    if (pulsado) return true;
    const a = document.activeElement as HTMLElement | null;
    return enUsoAhora && Boolean(a && a.matches('select, input, textarea') && (barra.contains(a) || menu.contains(a)));
  };
  const firma = () => `${barra.clientWidth}|${barra.scrollWidth}|${[...barra.children].map((c) => (c as HTMLElement).offsetWidth).join(',')}`;
  let ultimaFirma = '';
  const ajustar = () => {
    ajustarYa();
    ultimaFirma = firma();
  };
  const ajustarYa = () => {
    // Todo a su sitio y se vuelve a plegar desde cero: así sirve igual al agrandar que al encoger la ventana.
    // Solo se mueve lo que no está ya en su sitio (mover un nodo sin necesidad lo reinicia).
    for (const [el, marca] of sitios) if (marca.nextSibling !== el) marca.after(el);
    boton.hidden = true;
    if (cabe()) { menu.hidden = true; return; }
    boton.hidden = false;
    for (const el of sitios.keys()) {
      if (cabe()) break;
      menu.append(el);
    }
    // Segunda pasada: el plegado va en orden y uno grande (Época, FPS) puede dejar hueco de sobra; lo que quepa de lo ya
    // plegado vuelve a la barra (a 1920 px casi todo acababa en «⋯ Más» con sitio libre, 20-10).
    for (const [el, marca] of sitios) {
      if (el.parentElement !== menu) continue;
      marca.after(el);
      if (!cabe()) menu.append(el);
    }
    if (![...sitios.keys()].some((el) => el.parentElement === menu)) { boton.hidden = true; menu.hidden = true; }
    // Orden del menú: el de la barra (Nuevo, Abrir, Guardar…), no el de plegado.
    const enMenu = [...sitios.keys()].filter((el) => el.parentElement === menu);
    const ordenBarra = ['b-nuevo', 'b-abrir', 'b-guardar', 'b-trabajos', 'b-demo', 'b-png', 'b-borrador', 'b-idioma', 'b-tema', 'l-formato', 'l-zona', 'l-fps', 'l-epoca', 'fluidez'];
    enMenu.sort((a, b) => ordenBarra.indexOf(a.id) - ordenBarra.indexOf(b.id));
    if (enMenu.some((el, i) => menu.children[i] !== el)) enMenu.forEach((el) => menu.append(el));
  };
  const colocar = () => {
    const r = boton.getBoundingClientRect();
    menu.style.top = `${r.bottom + 6}px`;
    menu.style.right = `${Math.max(8, innerWidth - r.right)}px`;
  };
  boton.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    if (!menu.hidden) colocar();
  });
  // Un clic en una acción del menú la ejecuta (su propio evento) y cierra el menú; fuera también lo cierra.
  // Los selectores plegados (FPS, zona segura, formato) no cierran el menú al abrirlos.
  menu.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('label, select')) menu.hidden = true; });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target as Node)) menu.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.hidden = true; });
  // Se recalcula si cambia la ventana o el contenido de la barra (nombre del proyecto, aviso de render, fuentes…).
  // Un fotograma de espera agrupa los avisos; los cambios que hace ajustar() mismo no vuelven a dispararlo.
  let pedido = 0;
  let ajustando = false;
  const pedir = () => {
    if (ajustando || pedido) return;
    if (enUso()) return; // se rehace al soltar el control (focusout) o en la próxima comprobación
    // Temporizadores y no requestAnimationFrame: con el editor a 1–2 fps (modo rendimiento) un fotograma tarda en
    // llegar y los cambios de la barra en esa ventana (fps, aviso de render) se perdían, dejando «Exportar» fuera.
    pedido = window.setTimeout(() => {
      pedido = 0;
      if (enUso()) return; // pedido antes del clic y llegado ya con el desplegable abierto (pasa con la CPU cargada)
      // Nada cambió desde el último plegado (mismo ancho de la barra y de sus piezas, y cabe o ya hay menú): no se mueve
      // nada. Replegar «por si acaso» sacaba y volvía a meter los nodos del menú con él abierto, y un clic que caía en
      // ese instante se perdía (Abrir y Guardar fallaban de vez en cuando, 20-10).
      if (firma() === ultimaFirma && (cabe() || (!boton.hidden && menu.children.length))) return;
      ajustando = true;
      ajustar();
      window.setTimeout(() => (ajustando = false), 0);
    }, 30);
  };
  // Solo el ancho de la propia barra: observar sus hijos hacía oscilar el plegado (cada ajuste cambia sus tamaños).
  new ResizeObserver(pedir).observe(barra);
  new MutationObserver(pedir).observe(barra, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class']});
  document.fonts?.ready.then(pedir);
  addEventListener('resize', pedir);
  // Red de seguridad: algunos cambios de ancho (opciones de un select, textos que llegan tarde) no avisan a ningún
  // observador; mientras haya algo plegado se comprueba cada 1,5 s si ya cabe de nuevo (un plegado sin cambios no repinta).
  // Solo si algo cambió (no cabe, o la barra o su contenido cambiaron de ancho desde el último ajuste): replegar sin
  // motivo cada 1,5 s movía los nodos y cerraba los desplegables abiertos.
  setInterval(() => { if (!cabe() || (!boton.hidden && firma() !== ultimaFirma)) pedir(); }, 1500);
  ajustar();
}
