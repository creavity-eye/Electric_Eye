// Barra superior que cabe en cualquier ancho (1280–1920 px y más): si no cabe, los botones menos usados pasan, en este
// orden, a un menú «⋯ Más» al final de la barra. Se mueven los mismos nodos (conservan sus eventos) y vuelven a su sitio
// cuando hay hueco. «Chat» y «Exportar vídeo» nunca se pliegan.
// En pantallas de 1280–1366 px, después de los botones también se pliegan los selectores de FPS, zona segura y formato.
const ORDEN = ['b-demo', 'b-trabajos', 'b-tema', 'b-borrador', 'b-png', 'b-abrir', 'b-guardar', 'b-nuevo', 'l-fps', 'l-zona', 'l-formato'];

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
  const ajustar = () => {
    // Todo a su sitio y se vuelve a plegar desde cero: así sirve igual al agrandar que al encoger la ventana.
    for (const [el, marca] of sitios) marca.after(el);
    boton.hidden = true;
    if (cabe()) { menu.hidden = true; return; }
    boton.hidden = false;
    for (const el of sitios.keys()) {
      if (cabe()) break;
      menu.append(el);
    }
    // Orden del menú: el de la barra (Nuevo, Abrir, Guardar…), no el de plegado.
    const enMenu = [...sitios.keys()].filter((el) => el.parentElement === menu);
    const ordenBarra = ['b-nuevo', 'b-abrir', 'b-guardar', 'b-trabajos', 'b-demo', 'b-png', 'b-borrador', 'b-tema', 'l-formato', 'l-zona', 'l-fps'];
    enMenu.sort((a, b) => ordenBarra.indexOf(a.id) - ordenBarra.indexOf(b.id)).forEach((el) => menu.append(el));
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
    pedido = requestAnimationFrame(() => {
      pedido = 0;
      ajustando = true;
      ajustar();
      requestAnimationFrame(() => (ajustando = false));
    });
  };
  // Solo el ancho de la propia barra: observar sus hijos hacía oscilar el plegado (cada ajuste cambia sus tamaños).
  new ResizeObserver(pedir).observe(barra);
  new MutationObserver(pedir).observe(barra, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class']});
  document.fonts?.ready.then(pedir);
  addEventListener('resize', pedir);
  // Red de seguridad: algunos cambios de ancho (opciones de un select, textos que llegan tarde) no avisan a ningún
  // observador; mientras haya algo plegado se comprueba cada 1,5 s si ya cabe de nuevo (un plegado sin cambios no repinta).
  setInterval(() => { if (!boton.hidden && menu.hidden) pedir(); }, 1500);
  ajustar();
}
