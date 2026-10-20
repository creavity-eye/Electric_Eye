# epocas-2 · pulir los mapas de épocas
Vistos en docs/img/epoca-muestra-16x9.jpg (20-10):
1. Nombres sin traducir de la fuente («Bell-shaped burials culture», «Plain pottery culture», «Brushed pottery culture», «White Sheep Turks», «Emirate of…»): traducir al español todos los nombres de historical-basemaps (tabla de traducción completa, revisada) y no rotular culturas arqueológicas sin estado salvo que se pidan.
2. Rótulos que se pisan («Congreso de Viena» / «Reino de las Dos Sicilias», «Trajano» / «Italia»): regla general en el revisor.
3. 9:16: zona de interés arriba con medio cuadro vacío aunque haya < 3 países: ampliar la regla 12 a cualquier zona resaltada.
4. Año de la esquina en 9:16 encima de la línea de fuente: separarlos.
5. Fallo intermitente bajo carga (fronteras de otro año o vacías): confirmar si es esperarListo (30 s) y hacer que el render espere a que las fronteras del año pedido estén cargadas, no a un tiempo fijo.
6. Licencia: historical-basemaps es GPL-3.0; documentar en ATRIBUCIONES qué implica (los datos redistribuidos quedan bajo GPL-3.0; los vídeos generados no).
Hojas regeneradas, nota ≥ 9.

## Petición del usuario (20-10): mapa más limpio y libertad de estilo
7. La época NO impone estilo: el selector «Estilo» (atlas habitual, geopolítico, hipsométrico, tierra, noche, coberturas, grabado) funciona con cualquier época. Grabado deja de ser obligatorio antes de 1900; por defecto, el estilo habitual (atlas).
8. Mapa limpio por defecto: rotular solo los estados protagonistas y sus vecinos inmediatos (como en los mapas actuales), no todas las culturas y pueblos de la fuente; menos texto, sin relleno de nombres menores. Los demás nombres, opcionales.
Hojas antes/después en estilo atlas y en otro estilo.
