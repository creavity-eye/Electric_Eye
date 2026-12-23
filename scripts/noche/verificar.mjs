// Puerta de calidad del modo nocturno (y de cualquier fusión a main). Nada se sube si esto no sale «TODO BIEN».
// Uso: node scripts/noche/verificar.mjs [raíz del repo o del worktree]   (por defecto, el directorio actual)
// Comprueba, en orden: tipos (tsc), build de producción (regenera el catálogo 3D), catálogo 3D al día, sintaxis del
// servidor, teselas del mar y de las áreas bien trianguladas (scripts/comprobar-teselas.mjs) y la revisión automática
// de todos los proyectos de la galería (revisarProyecto de servidor/mcp.mjs).
// Sale con código 1 si algo falla e imprime qué y por qué.
// Velocidad (09-11; antes ~2 h en serie): los 4 pasos base (tsc, build, catálogo, sintaxis) van en orden y el resto en
// EE_PUERTA_HILOS carriles a la vez (2 por defecto; cada prueba con navegador tiene su puerto), las más largas primero
// según los tiempos medidos (.tmp/puerta-tiempos.json). Con `--desde <ref>` (fusionar.sh pasa la main de antes) una prueba
// con `solo` se omite si ningún archivo cambiado casa con su patrón; sin --desde corre todo.
import {spawnSync} from 'node:child_process';
import {statfsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
// Disco lleno (23-11, puerta de la fusión 23: «Render veloz» con fotogramas distintos, piezas con ERR_INSUFFICIENT_RESOURCES
// y «contexto WebGL perdido», «Target crashed»). El Chromium de Playwright lleva --disable-dev-shm-usage y guarda su memoria
// compartida en el directorio temporal (/tmp): con el disco al 100 % (304 MB libres) cada página se quedaba sin memoria para
// sus descargas y lienzos. Las mismas pruebas solas con TMPDIR=/dev/shm pasan (misma imagen, máx 0). Si al temporal le
// quedan < 3 GB y /dev/shm (memoria) tiene > 4 GB, las pruebas usan /dev/shm; y se avisa.
if (process.platform === 'linux') {
  const libreGB = (d) => { try { const s = statfsSync(d); return (s.bavail * s.bsize) / 2 ** 30; } catch { return 0; } };
  const t = libreGB(tmpdir()), shm = libreGB('/dev/shm');
  if (t < 3 && shm > 4 && tmpdir() !== '/dev/shm') {
    console.log(`AVISO: al temporal (${tmpdir()}) le quedan ${t.toFixed(1)} GB: las pruebas usan /dev/shm (${shm.toFixed(0)} GB libres). Libera disco.`);
    process.env.TMPDIR = '/dev/shm';
  } else if (t < 3) console.log(`AVISO: al temporal (${tmpdir()}) le quedan ${t.toFixed(1)} GB: Chromium puede fallar (ERR_INSUFFICIENT_RESOURCES). Libera disco.`);
}
// Puertos propios de cada ejecución: varios agentes pasan la puerta a la vez y los fijos chocaban.
// 14 puertos por ejecución (reel, barra, leyenda, menú «Más», cuadros, estilos, arsenal, idioma, historia, historia en inglés +9,
// vídeo EN/ES +10, épocas +11, capa histórica +12, cadenas de valor +13, ferrocarriles 1800–2000 +14). Subir el multiplicador al añadir una prueba con
// puerto propio: si no, dos ejecuciones se pisan. (13 → 14 el 27-10 por cadenas de valor; 25 → 32 el 04-11: hasta +31, idioma total; 32 → 33 el 09-11: +32, hiperreal.)
const PUERTO_BASE = 6000 + (process.pid % 1000) * 33;

const raiz = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '.');
const pasos = [
  ['Tipos (tsc)', 'npx', ['tsc', '--noEmit', '-p', '.']],
  // CLAUDE.md, AGENTS.md y GEMINI.md siempre idénticos (execution/sincronizar_instrucciones.py).
  ['Instrucciones de agentes idénticas', 'python3', ['execution/sincronizar_instrucciones.py', '--comprobar']],
  ['Build de producción', 'npm', ['run', 'build']],
  ['Catálogo 3D al día', 'node', ['scripts/generar-catalogo3d.mjs', '--comprobar']],
  ['Sintaxis del servidor', 'node', ['--check', 'servidor/mcp.mjs']],
  // La puerta repite solas las pruebas caídas con los carriles en paralelo, sin tapar un fallo real (16-11).
  ['Puerta: repite solas las caídas por carga, no tapa un fallo real', 'node', ['scripts/prueba-puerta-repite.mjs']],
  ['Lectura por plano y plantilla de 90 s', 'node', ['scripts/prueba-lectura-planos.mjs']],
  // Vida por guion y lectura real (docs/APRENDIZAJES.md, reglas 1 y 3): aviso «elemento persistente sin motivo», su
  // corrección automática y el tiempo legible con cortes y cuadro (caso T-90M).
  ['Vida por guion y lectura real', 'node', ['scripts/prueba-vida-guion.mjs']],
  // Ningún texto pisa a otro (título sobre rótulo) ni dura < 3 s, en cada plantilla, ES/EN y 16:9/9:16 (servidor/legibilidad.mjs).
  ['Textos legibles: sin solapes y ≥ 3 s', 'node', ['scripts/prueba-textos-legibles.mjs']],
  // Servidor a prueba de fallos: cola, cancelar, vigilante y reintento tras un corte de red en las teselas (render simulado).
  ['Servidor y reintento de render', 'node', ['scripts/prueba-servidor.mjs']],
  ['Render sin tarjeta: estimación y vista previa con carga', 'node', ['scripts/prueba-render-gpu.mjs']],
  // Vista previa con la pestaña oculta o la pantalla bloqueada: el editor responde al momento y se dibuja en el navegador oculto.
  ['Vista previa sin pestaña visible', 'node', ['scripts/prueba-vista-oculta.mjs']],
  // Carpeta de salidas: D tiene prioridad (una local en el config no la tapa), C si D falla, D otra vez al volver.
  ['Carpeta de salidas: D primero', 'node', ['scripts/prueba-salidas.mjs']],
  // Indicador «Guardando en: …»: su franja no se cruza con nada en Escenarios, Historia y Editor (1280 y 1920).
  ['Indicador de salidas: no tapa nada', 'node', ['scripts/prueba-indicador-salidas.mjs', String(PUERTO_BASE + 13000)]],
  ['Sintaxis del chat', 'node', ['--check', 'servidor/chat.mjs']],
  // Ningún plano de más de 2 niveles de zoom (director, seguimiento, galería) y misión de Starship sin español en un vídeo
  // EN (src/planos-zoom.ts; caso Starship desde Necoclí, 03-11).
  ['Planos ≤ 2 niveles de zoom y Starship en inglés', 'node', ['scripts/prueba-planos-zoom.mjs']],
  // Starship desde cualquier sitio: rumbo real (Starbase, Cabo Cañaveral, Tokio, Necoclí, Madrid interior), «sitio
  // hipotético» en la fuente, textos EN y placa de telemetría que no tapa la pieza ni la línea de fuentes.
  ['Starship desde cualquier sitio: rumbo, fuente y placa', 'node', ['scripts/prueba-lanzamiento-sitios.mjs']],
  // Placas de telemetría (WebGL) frente a títulos, cifras y paneles (13-11, 9:16 t 14–17 s: «PASO 2» encima de
  // «STARSHIP · ASCENSO»): nunca se pisan, salen en las cajas del fotograma y el crítico ve el choque.
  ['Placas de telemetría: nunca pisan títulos ni cifras y salen en las cajas del fotograma', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-placas-texto.mjs']],
  // Reels 9:16 de la galería (23-12): ninguna pastilla de la leyenda viva sale con el texto cortado (letra real, ES y EN,
  // a 1080 y a la escala del crítico) y los cortes que el crítico veía (bloqueo-taiwan t6/t29, ormuz-flota t2/t17):
  // fotograma del corte del plano nuevo, rellenos que no entran pegados a un corte y mar temático con fundido.
  ['Leyenda viva: ningún texto de pastilla se corta (ES y EN)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-leyenda-cabe.mjs']],
  ['Galería 9:16: el fotograma del corte es del plano nuevo y nada cambia el cuadro pegado a un corte', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-cortes-galeria.mjs']],
  ['Crítico de vídeo: TEXTO ve una placa de telemetría pisada por el título (9:16 t14–17) y no marca la versión arreglada', 'python3', ['scripts/critico/prueba-critico-rotulos.py']],
  ['Crítico de vídeo: TEXTO caza la cifra que tapa el cohete y la torre o va pegada al título (9:16 t3, 14-11) y no marca el arreglo', 'python3', ['scripts/critico/prueba-critico-texto-sujeto.py']],
  // Llegada a órbita y acoplamiento (concepto): fases NASA presentes y en orden, escala real, sin interpenetración, ES/EN.
  ['Starship en órbita: fases, escala, acoplamiento y ES/EN', 'node', ['scripts/prueba-orbita-acople.mjs']],
  // Encuadre de la vista espacial (revisión del reel Necoclí → ISS, 12-11): nave y objetivo siempre en cuadro, sin saltos de
  // cámara y la pareja acoplada bajo los rótulos, 16:9 y 9:16 (src/camara-orbita.ts).
  ['Espacio: carga, fuente y cifras en el idioma del vídeo', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-idioma-orbita.mjs']],
  ['Espacio: encuadre de la nave y la ISS sin cuadros vacíos ni saltos', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-encuadre-orbita.mjs']],
  ['Relevo mapa → órbita: Sol del mapa en la vista espacial, sin velo gris ni saltos de luz (fotogramas de calibración)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-sol-relevo.mjs', '--calibracion']],
  // 13-11: sin NASA GIBS (cortado en la prueba con page.route → abort) la tesela fina del relevo sale de la foto del mapa,
  // nunca la Tierra global de ~5 km ampliada; el exportador la espera antes del primer fotograma.
  ['Relevo mapa → órbita: detalle aun sin NASA GIBS (tesela fina de la foto del mapa)', 'node', ['scripts/prueba-relevo-detalle.mjs', String(PUERTO_BASE + 16740)]],
  // 22-11 (render del PC al 50 %): toda descarga de la página del render va por una cola con límite, plazo y reintento;
  // con un servidor lento que deja peticiones colgadas el pico no pasa del límite y el fotograma sale igual que con el sano.
  ['Cola de red del render: servidor lento con peticiones colgadas → ≤ 24 en vuelo, fotograma idéntico al del servidor sano', 'node', ['scripts/prueba-cola-red.mjs', String(PUERTO_BASE + 16750)]],
  // Todo lanzamiento de Starship enseña el regreso del Super Heavy (queja «Necoclí → ISS», 10-11).
  ['Starship: regreso y captura del Super Heavy siempre en cámara', 'node', ['scripts/prueba-regreso-propulsor.mjs']],
  ['Starship: tamaño en pantalla sin saltos, cortes motivados y llegada del propulsor en un plano', 'node', ['scripts/prueba-escala-cohete.mjs']],
  ['Starship: telemetría con física y fuentes (separación ~69 km, caída con arrastre, aterrizaje T+6:30 a ≤ Mach 1; nave desde 0 km/h y sin frenar tras separar)', 'node', ['scripts/prueba-telemetria-fisica.mjs']],
  ['Tierra desde la órbita: el juez pasa las fotos de la NASA y veta el limbo lavanda y el mar saturado', 'python3', ['scripts/qa/prueba-tierra-orbital.py']],
  ['Sin tierra falsa en el mar: el sombreado de detalle no dibuja colinas en el agua (Nuuk)', 'node', ['scripts/prueba-dem-mar.mjs']],
  ['Tierra de OSM bajo el plano: Natural Earth no pinta de mar medio Nuuk (y sin islotes de Terrarium al norte de 60°)', 'node', ['scripts/prueba-tierra-osm.mjs']],
  ['Coste con la misma imagen: saltos exactos en bocanadas, llama y agua (lo que no se ve no se calcula)', 'node', ['scripts/prueba-coste-exacto.mjs']],
  ['Llamas de cohete naturales e incandescentes: telemetría de imagen calibrada con los IFT-3/IFT-5 (borde vivo, núcleo blanco, se enfría, parpadea, alumbra la nube)', 'node', ['scripts/prueba-llama-natural.mjs']],
  ['Blancos fílmicos: lo que emite (núcleo de llama, alfa 250) llega a blanco con hombro de techo 1,0; la tierra conserva su techo 0,875 (FS = GPU = CPU)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-blancos-filmicos.mjs']],
  // Partículas suaves (src/particulas-suaves.ts, 23-12): la nube del despegue y el humo de un impacto se funden con el suelo,
  // la mesa y la fachada (corte recto en el contacto en el rango del IFT-5 real; main, el malo conocido, se sale), sin
  // partículas el mismo fotograma byte a byte y el despegue del banco de llamas ≤ +5 % de coste.
  ['Humo suave contra suelo, mesa y fachadas (contacto sin corte recto, sin humo idéntico, coste ≤ +5 %)', 'node', ['scripts/prueba-humo-suave.mjs', `--puerto=${PUERTO_BASE + 16760}`],
    {solo: /(particul|efectos|mision-starship|capa-ataques|luz-piezas3d|detector_bache|humo|three|package-lock)/i}],
  // Nube del despegue con la luz del IFT-5 (23-12, src/luz-nube.ts): encendida por la llama junto a la mesa y gris en su
  // sombra; en el banco (t 3 / 4,5 / 6 s del reel) rango de luz, p95, incandescente, sombra, R/B y saturación dentro de
  // los de las fotos reales, main (malo conocido) fuera; sin partículas idéntico byte a byte y coste ≤ ×1,10.
  ['Nube del despegue con la luz del IFT-5 (encendida junto a la mesa, gris en su sombra, main fuera, coste ≤ ×1,10)', 'node', ['scripts/prueba-nube-despegue.mjs', `--puerto=${PUERTO_BASE + 16770}`],
    {solo: /(particul|efectos|mision-starship|luz-nube|medir_nube|nube-despegue|humo-suave-banco|llama|three|package-lock)/i}],
  ['Crítico de vídeo: ESCALA no confunde un objeto que sale del cuadro con un salto (y no tapa uno real); MAR casi negro o en bloques', 'python3', ['scripts/critico/prueba-critico-video.py']],
  ['Tono de la tierra frente al Sentinel-2 real del sitio: Urabá sigue verde con la hora dorada (no pardo)', 'python3', ['scripts/critico/prueba-tono-satelite.py']],
  // Juez de entrega con veto (13-11): rechaza el reel viejo (bitrate, repetidos, quemado), no veta a AI Telly ni a la NASA,
  // veta la Tierra «de tinta» y los títulos que saltan (.claude/skills/entrega-video/SKILL.md).
  // Juez del MP4 del PC con las cajas del motor (informe.json → cajas) y el fotograma exacto de cada segundo (23-11: ESCALA ×3,3
  // en t32 del render 1129 era el vapor de la captura juzgado sin cajas; `fps=1` tomaba i + 0,5 s).
  // Golfo de Urabá del reel (23-11): agua turbia como el Sentinel-2 del sitio con la batimetría de respaldo NOAA, no azul marino.
  ['Golfo de Urabá: agua turbia frente al Sentinel-2 (no azul marino) con los datos del PC', 'python3', ['scripts/critico/prueba-golfo-color.py']],
  ['QUEMADO de la caída del propulsor: relieve atenuado con la altura del punto mirado (t26–27 ≤ 0,070)', 'python3', ['scripts/critico/prueba-quemado-altura.py']],
  ['Nubes del relevo mapa → órbita: blancas y sin manchas blandas estiradas hacia el horizonte (t39)', 'python3', ['scripts/critico/prueba-relevo-nubes.py']],
  ['Juez del MP4: cajas del motor y fotograma exacto de cada segundo (ESCALA t32 del PC era sin cajas)', 'python3', ['scripts/critico/prueba-juez-cajas.py']],
  ['Juez de entrega: veto calibrado con malos conocidos (reel viejo, MP4 a 0,6 Mbps) y referentes reales (AI Telly, NASA)', 'python3', ['scripts/qa/prueba-juez-entrega.py']],
  ['Agua y costa: teselas solapadas (madre + hijas) se pintan una sola vez', 'node', ['scripts/prueba-teselas-solape.mjs']],
  // Fuentes locales (15-11): «calles» pedía «Noto Sans Medium» a OpenFreeMap, que no la tiene (404 en cada rótulo).
  ['Fuentes: toda letra de los rótulos está en public/fonts (también en «calles»)', 'node', ['scripts/prueba-fuentes-locales.mjs']],
  // Red troncal a z9–10 (15-11): el plano de OSM entraba entero a z10,4 y a z10 ningún estilo dibujaba una carretera.
  ['Red troncal: autopistas desde z9 y principales desde z10 en los estilos gráficos', 'node', ['scripts/prueba-red-troncal.mjs']],
  ['Cartografía de región: lugares e hidrografía de OSM y red troncal perfilada en los estilos de carta', 'node', ['scripts/qa/prueba-cartografia-rotulos.mjs']],
  // Humo sin «bolas» (ruido 3D + autosombreado), estelas con turbulencia, despegue de Falcon/otros cohetes con tiempos reales y
  // aterrizaje de propulsores: partículas presentes, deterministas y dentro del presupuesto de relleno (≤ ~3 s/fotograma GPU).
  ['Efectos brutales: humo, estelas, despegues y aterrizajes', 'node', ['scripts/prueba-particulas.mjs']],
  ['Cifras atribuidas: un alcance en pantalla nombra su sistema (ES y EN)', 'node', ['scripts/prueba-cifra-atribuida.mjs']],
  ['Luz del relieve (Copernicus GLO-30, sombras del sol, cielo) y perspectiva aérea en todos los estilos', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-relieve-luz.mjs']],
  ['Starship: captura en la torre de cerca en todo proyecto (editor incluido)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-captura-siempre.mjs']],
  ['Crítico Starship: torre a escala de la pila, captura visible, descenso vertical, zonas seguras de texto, agua sin lámina ni rejilla', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-critico-starship.mjs']],
  // Tejados variados por región en foto y gráficos (z12–16), sin manchas de un color (crítico 11-11).
  ['Tejados por región: teja, zinc, fibrocemento, azotea, adobe y pizarra, poco saturados', 'node', ['scripts/prueba-tejados-region.mjs']],
  ['Pueblo real: el casco (Necoclí, Turbo, Villa de Leyva, Tombuctú) medido frente a su ortofoto, sin meseta crema', 'node', ['scripts/prueba-pueblo-real.mjs']],
  ['Exposición del etalonaje de foto: la tierra a su media sin tope corto (el casco de Necoclí no sube a crema; muestra real de t27,5)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-curva-foto.mjs']],
  ['Exposición de Satélite y Tierra: los niveles no oscurecen una escena sin negro (selva y Sahara reales de EOX y Esri)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-niveles-foto.mjs']],
  ['Pulido Starship: dosel con sol y sin camuflaje, nube del encendido baja, sin guía al penacho, apertura hacia Necoclí, mesa con textura', 'node', ['scripts/prueba-pulido-starship.mjs']],
  ['Plataforma en el terreno: claro desbrozado de área real y borde irregular, sombras con el sol real, acceso a la vía real de OSM, árboles apartados', 'node', ['scripts/prueba-plataforma-terreno.mjs']],
  ['Detector de baches (calibración con capturas del usuario)', 'python3', ['scripts/critico/prueba-detector-bache.py']],
  // Paso al espacio continuo y Tierra con detalle de ~1 km (quejas «Necoclí → ISS», 10-11).
  ['Espacio real: subida continua y Tierra nítida', 'node', ['scripts/prueba-espacio-real.mjs']],
  // Plataformas en tierra firme con margen a la costa (queja de la captura sobre el mar, 10-11).
  ['Sitios de lanzamiento en tierra firme', 'node', ['scripts/prueba-sitios-tierra.mjs']],
  // Viaje al espacio (docs/ESPACIO.md): efemérides contra JPL Horizons ±2 %, escala medida en píxeles ±2 %, transición del
  // mapa al espacio sin fotogramas negros y rótulos/leyenda sin el otro idioma (ES y EN, 16:9 y 9:16). Necesita el build.
  ['Viaje al espacio: posiciones, escala, transición e idioma', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-espacio-base.mjs', String(PUERTO_BASE + 15500)]],
  // Infraestructura espacial (docs/INFRAESTRUCTURA-ESPACIAL.md): coordenadas válidas y con fuente, ES/EN sin mezcla, cohetes 3D
  // a escala de su fuente (alto y diámetro ±2 %) y proyectos de lanzamiento/puerto/Guerra Fría sin avisos del revisor.
  ['Infraestructura espacial: datos, fuentes, idiomas y escala', 'node', ['scripts/prueba-espacio-infra.mjs']],
  // Pestaña Cosmódromos con clics reales: buscar, nación, Guerra Fría, «Simular lanzamiento» (Ariane 6 desde ELA-4), «Ver en
  // Objetos», idioma de la pestaña y sin desplazamiento horizontal a 430 y 1280 px. Necesita el build.
  ['Cosmódromos: panel, simular lanzamiento y Objetos', 'node', ['scripts/prueba-espacio-infra-panel.mjs', String(PUERTO_BASE + 15900)]],
  // Capas del espacio (docs/ESPACIO.md): ISS por SGP4 contra astronomy-engine (< 0,05°) y en su píxel, anillos sin deriva,
  // Starlink completo, capas que cambian el cuadro y leyenda viva sin el otro idioma.
  ['Espacio por capas: satélites reales (CelesTrak + SGP4) y capas', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-espacio-capas.mjs', String(PUERTO_BASE + 15600)]],
  // Atmósfera de Bruneton del globo (docs/MAPA-HIPERREAL.md): tablas, determinismo por fotograma y capturas antes/después.
  ['Globo: atmósfera de Bruneton y determinismo', 'node', ['scripts/prueba-espacio-atmosfera.mjs', String(PUERTO_BASE + 15800)]],
  // «¿Qué estilos tienes?»: el texto de sistema lista todos los del catálogo (es/en), sin llamar a la API (< 1 s).
  ['Chat: lista completa de estilos', 'node', ['scripts/prueba-chat-estilos.mjs']],
  // Flujos del chat (UX 3): aviso sin servidor en la primera apertura, sugerencias de los 3 flujos de referencia, error con
  // «Reintentar», reintento y pasos/acciones/errores del servidor en ES y EN sin mezcla. Necesita el build.
  ['Chat: flujos, sin servidor, reintento y ES/EN', 'node', ['scripts/prueba-chat-flujos.mjs', String(PUERTO_BASE + 16400)]],
  // Subtítulos (K): ≤ 42 caracteres, ≤ 2 líneas, ≥ 1 s, sin solapes, imán de cortes, inglés, .srt/.vtt y quemado del lote.
  ['Subtítulos .srt/.vtt y quemado', 'node', ['scripts/prueba-subtitulos.mjs']],
  // Plantillas de pedido (public/plantillas-chat.json): cada una completa, con su versión 16:9 y 9:16 y su hoja.
  ['Plantillas de pedido', 'node', ['scripts/plantillas/comprobar-plantillas.mjs']],
  // Miniaturas de la biblioteca de Objetos: una por pieza 3D del catálogo, en el índice, llena (≥ 60 % del lado) y centrada.
  ['Miniaturas de Objetos: todas y bien encuadradas', 'node', ['scripts/prueba-miniaturas-objetos.mjs']],
  // Acabado PBR (src/acabado-pbr.ts): ninguna pieza militar plana (≥ 60 % de superficie con paneles/remaches/suciedad,
  // ≥ 80 % PBR) y el sombreador compila en una foto real por tipo. Rutas con sombra proyectada, filo y brillo de avance.
  ['Acabado PBR de las piezas militares', 'node', ['scripts/prueba-acabado-piezas.mjs', String(PUERTO_BASE + 31)],
    {solo: /(3d|catalogo|acabado|armas|modelos|three|package-lock)/i}],
  // Cámara real en las capas Three.js (src/camara-capa3d.ts): ojo del sombreador en su sitio en modelos, árboles,
  // decorado y multitud (antes, vista en la identidad: brillo blanco de sol en un carro a la sombra).
  ['Cámara real en las capas 3D (modelos, árboles, decorado, multitud, ataques, vida de la ciudad)', 'node', ['scripts/prueba-camara-capas3d.mjs', String(PUERTO_BASE + 16730)],
    {solo: /(3d|camara|ataques|efectos-ataque|llama|arboles|decorado|multitud|modelos|three|package-lock)/i}],
  ['Rutas con volumen: sombra, filo, brillo de avance y cabeza 3D', 'node', ['scripts/prueba-rutas-acabado.mjs']],
  ['Legibilidad de rótulos: halo en todo texto del mapa y contraste de leyenda', 'node', ['scripts/prueba-legibilidad-rotulos.mjs']],
  // Galería temática (src/galeria-catalogo.ts): cada escenario, cadena, batalla y colección con tema, época y lugar, y
  // encontrable por su título ES y EN; búsquedas reales («ferrocarril», «railway», «1846», «iran» sin tilde).
  // Gráficos de cine (directives/estilo-cine-realista.md, reglas 9–12): títulos de paso numerados ES/EN sin mezcla, doble
  // unidad, línea guía en codo que apunta a su objeto sin taparlo y dentro de la zona segura (render real 16:9 y 9:16) y ritmo.
  ['Gráficos de cine: pasos, guías, doble unidad y ritmo', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-cine-graficos.mjs', String(PUERTO_BASE + 16500)]],
  // Lenguaje gráfico único (src/lenguaje-grafico.ts): una tinta para todas las placas y la cifra en el registro del título.
  // Mar de OSM a escala de ciudad: la tierra procedimental no tapa dársenas que WorldCover da por construidas (Vieux Port).
  ['Mar de OSM sobre la cobertura a escala de ciudad', 'node', ['scripts/prueba-mar-osm-ciudad.mjs']],
  ['Lenguaje gráfico: placas, cifra y contraste', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-lenguaje-grafico.mjs']],
  ['Paridad pruebas/servidor: mismas teselas que el usuario', 'node', ['scripts/qa/prueba-paridad-servidor.mjs']],
  ['Crédito corto del reel: fuentes separadas, sin espacios sueltos ES/EN', 'node', ['scripts/prueba-resumir-fuente.mjs']],
  ['Galería temática: temas y búsqueda', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-galeria-temas.mjs']],
  // Mar y áreas sin caras planas: la triangulación de MapLibre (geojson-vt + earcut) cuadra en todas las teselas z0–z5.
  ['Teselas del mar y de las áreas', 'node', ['--max-old-space-size=4000', 'scripts/comprobar-teselas.mjs']],
  // Modo reel (docs/REELS-ESPECIFICACION.md §8): fotogramas reales de 4 reels; falla si hay texto fuera de la caja segura,
  // cortado o solapado, más de 4 textos de mapa, si la leyenda no está fija en su hueco o si un texto dura menos de lo
  // que tarda en leerse o sobra (docs/REELS-CINE.md §6). Necesita el build de arriba.
  ['Modo reel: textos, lectura y leyenda fija', 'node', ['scripts/comprobar-reel.mjs', String(PUERTO_BASE)]],
  // Barra superior (docs/APRENDIZAJES.md, regla 8): clic real en cada desplegable a 1280/1440/1920 px, que siga abierto
  // y que el valor llegue al proyecto; «Chat» y «Exportar vídeo» enteros con la pastilla del render.
  ['Barra superior: desplegables y botones', 'node', ['scripts/prueba-barra.mjs', String(PUERTO_BASE + 1)]],
  // Menú «⋯ Más» (regla 14): cada acción con pulsación humana a 1280/1440/1920 px hace lo suyo de verdad (proyecto vacío,
  // .json guardado y reabierto, trabajos, demo, PNG descargado, borrador encargado, tema persistente, zona y fps al render).
  // Pulido UX del editor (ux-editor, 10-11): pestañas ≥ 12 px, lectura de cámara y barras de la línea de tiempo con
  // contraste AA, lista de elementos con teclado, línea de tiempo vacía explicada en ES/EN y orden del menú «⋯ Más».
  ['UX del editor: legibilidad, contraste y teclado', 'node', ['scripts/prueba-ux-editor.mjs', String(PUERTO_BASE + 16710)]],
  // Cierre de la UX (10-11): Demo con nombres ES/EN (localizarProyecto), inspector «Unidad que viaja» sin «Ninguna»
  // suelto y con «…», Exportar → Renders y hoja de render de escenarios sin mezclar idiomas.
  ['UX final: Demo bilingüe, inspector de ruta y Renders ES/EN', 'node', ['scripts/prueba-ux-final.mjs', String(PUERTO_BASE + 16720)]],
  ['Menú «⋯ Más»: cada acción funciona', 'node', ['scripts/prueba-menu-mas.mjs', String(PUERTO_BASE + 3)]],
  // Interfaz en inglés (encargo F, src/i18n.ts): «EN» con clic real a 1280/1920 px; barra y menú «⋯ Más» sin textos en
  // español, idioma recordado tras recargar y «ES» que devuelve los originales (~100 s).
  ['Interfaz en inglés: barra y menú sin español', 'node', ['scripts/prueba-idioma.mjs', String(PUERTO_BASE + 7)]],
  // Datos en inglés (encargo F, parte 3): catálogo 3D, capas, escenarios y mensajes de revisar_proyecto.
  ['Datos y mensajes del servidor en inglés', 'node', ['scripts/prueba-mensajes-en.mjs']],
  // Red de seguridad del idioma (todas las opciones): con la interfaz y el vídeo en EN, ningún texto visible en español, y
  // al revés: 7 pestañas, menús, diálogos, confirmaciones, un elemento de cada tipo con su inspector, vista previa y
  // fotogramas del render (overlay y rótulos del mapa); más la revisión estática de los textos fijos (~9 min por idioma).
  ['Idioma total EN: nada en español (y revisión estática)', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-idioma-total.mjs', String(PUERTO_BASE + 31), '--solo=en']],
  ['Idioma total ES: nada en inglés', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-idioma-total.mjs', String(PUERTO_BASE + 26), '--solo=es']],
  // Cazador de errores rápido (docs/qa/README.md): 6 proyectos reales (Starship desde Bogotá, sitios ES/EN en atlas e
  // hiperreal, galería en inglés, plantilla 9:16) con sus detectores (ciudad ausente, textos cortados, idioma, negro…);
  // falla ante cualquier hallazgo de gravedad alta (~2 min). La completa es `npm run cazar`, cada noche.
  ['Aviso de tarjeta gráfica (GPU integrada o CPU) ES/EN', 'node', ['scripts/prueba-aviso-gpu.mjs']],
  ['Cazador de errores (rápido)', 'node', ['scripts/qa/cazar.mjs', '--rapida', `--puerto=${PUERTO_BASE + 16200}`]],
  // Un corte de red pasajero de un servidor EXTERNO (S3 de Terrarium, 12-11) es un aviso, no un error de la app.
  ['Cazador: cortes de red externos no son errores de la app', 'node', ['scripts/qa/prueba-red-externa.mjs']],
  // Barrido global (orden del 11-11: el nivel de Necoclí en TODOS los mapas): 4 de los 36 casos de scripts/qa/global.mjs
  // (selva hiperreal, costa atlas, ciudad geopolítica, océano abierto) a zooms 6/10/14/17 con los detectores del cazador
  // y execution/detector_bache.py (manchas planas y bordes rectos). El completo: `node scripts/qa/cazar.mjs --global`.
  // Calibración del detector (borrón, mar liso, rayas): los fotogramas malos del barrido deben salir BACHE.
  ['Detector de baches calibrado', 'python3', ['execution/prueba_detector_global.py']],
  // LAVADO por género (16-11): calibrado con ~95 referentes reales del mismo sitio y escala (foto, cartografía profesional,
  // noche) y sus malos conocidos con velo; la selva real es oscura y plana y la cartografía de la selva, una lámina.
  ['Contraste lavado calibrado por género', 'node', ['scripts/qa/prueba-lavado-genero.mjs']],
  // Grabado a escala de continente (16-11): normales por la línea de máxima pendiente, filas desfasadas y teselas hasta z6
  // (antes, rejillas de periodo fijo ampliadas ×4 a z7: trama 0,35 en Cusco; el grabado real de 1893, 0,12–0,27).
  ['Grabado: normales por la pendiente, sin sello, densidad y tono del Baluarte 1893 y sin espigas', 'python3', ['scripts/prueba-grabado-trazos.py']],
  ['Juez del PC en UTF-8 (Windows cp1252)', 'python3', ['scripts/qa/prueba-utf8-windows.py']],
  // Noche (15-11): el Black Marble solo hasta su dato (×16 a z10 quemaba Nueva York), luces de OSM con el color de las fotos
  // de la ISS y luna con la foto real del suelo (src/luces-noche.ts). Con píxeles: RAPIDOS_NOCHE en el barrido rápido.
  ['Noche a escala de región y ciudad', 'node', ['scripts/prueba-luces-noche.mjs']],
  // Noche más encendida a z9–z12 (16-11): luz urbana de las calles de dos niveles más abajo por área × Black Marble, con la
  // exposición de una cámara que fotografía las luces (velo negro sobre la ciudad); Nueva York en el rango de la ISS.
  // 17-11: núcleo de la ciudad con el volumen construido de GHSL (el Black Marble satura), encendido en el rango de la ISS y
  // «noche dramática» con el sodio de 2013 (ISS035-E-8056).
  // 23-11 (noche-luz-iss): «luces» y «noche dramática» contra su foto de la ISS en el MISMO encuadre (execution/encuadre_iss.py),
  // con la respuesta por canal del sensor, los patios alumbrados y el piso del aire.
  ['Luz urbana de noche a escala de región', 'node', ['scripts/prueba-luz-urbana.mjs']],
  // El cazador no fotografía el servidor de otro con el puerto ocupado (23-11: un preview de depuración dejó la noche sin luz).
  ['Cazador: puerto ocupado', 'node', ['scripts/qa/prueba-cazador-puerto.mjs']],
  // Satélite y Tierra a escala de calle sin borrón (17-11): imagen alta si está configurada; si no, la cobertura de foto
  // entera y el suelo aéreo del cultivo sin cuadrícula (Járkov emulado frente a la foto real de Esri).
  ['Satélite y Tierra nítidos a escala de calle', 'node', ['scripts/prueba-suelo-foto-nitido.mjs']],
  // Revelado de la foto EOX como foto aérea en Satélite y Tierra (21-12): el campo de Járkov pardo malva y oscuro frente a
  // Esri del mismo encuadre; calibrado en 18 sitios de cultivo y validado fuera de la muestra (Marsella, Nuuk, selva, Sahara).
  ['Revelado de la foto de Satélite y Tierra', 'node', ['scripts/prueba-revelado-foto.mjs']],
  ['Sahara quemado y su pueblo: luz, tono y tejados de la foto real (Tamanrasset)', 'node', ['scripts/prueba-sahara-ocre.mjs']],
  ['Casco del Sahara central: casas de patio, sombra de pretil y recintos abiertos (Tamanrasset)', 'node', ['scripts/prueba-sahara-pueblo.mjs']],
  // Casas generadas del tejido iguales de z14 a z18 (17-11): con la cobertura de foto hasta z18 el casco de Marsella era un
  // cascajo de motas (la orientación de las calles se medía en la tesela de salida y los lotes giraban alrededor del origen).
  ['Tejido urbano sin motas a escala de calle', 'node', ['scripts/prueba-tejido-zoom.mjs']],
  // «Minimal» a escala de calle en los grises de Positron (17-11, Marsella z17: mosaico rosado de tejados, rayas 5,18 > 5).
  ['Minimal sin tejados de colores (Positron)', 'node', ['scripts/prueba-minimal-positron.mjs']],
  // Agua viva del satélite solo a escala de calle (17-11): Nuuk z17 era la foto EOX ampliada ×16 (borrón 3,35, borde recto
  // 0,43); GEBCO como dato y peso por metros por píxel (0 a escala de región: el mar de la foto no cambia).
  ['Satélite: agua viva a escala de calle (Nuuk z17), foto intacta a escala de región', 'node', ['scripts/prueba-agua-satelite.mjs']],
  ['Grano de suelo sin rayas', 'node', ['scripts/prueba-grano-isotropo.mjs']],
  ['Batimetría sin huecos (tesela madre)', 'node', ['scripts/prueba-gebco-madre.mjs']],
  // Batimetría sin GEBCO local (17-11, render del PC 1129: la cuadrícula del golfo era el respaldo de AWS, no la GPU): NOAA
  // (ETOPO 2022) antes que AWS, GEBCO siempre primero, y el golfo de Urabá con su fondo real (AWS daba 2,4 m frente a 22,8).
  ['Batimetría de respaldo: NOAA antes que AWS sin GEBCO local (golfo de Urabá con su fondo real), NOAA con turno y /gebco/ con plazo', 'node', ['scripts/prueba-batimetria-respaldo.mjs']],
  ['Etalonaje de foto: no enfría escenas cálidas', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-etalonaje-calido.mjs']],
  ['Barrido global de calidad (rápido)', 'node', ['scripts/qa/cazar.mjs', '--global', '--rapida', `--puerto=${PUERTO_BASE + 16210}`]],
  // Estilos de imagen a escala de región (15-11, «si sube el nivel, debe subir todo»): tierra, hipsométrico, coberturas,
  // grabado, realista y documental a z10 en selva, costa, ciudad y montaña, sin borrón (nada ampliado ×16 sin atenuar).
  ['Estilos de imagen nítidos a escala de región (z10)', 'node', ['scripts/qa/prueba-estilos-region.mjs', `--puerto=${PUERTO_BASE + 16220}`]],
  // «Calles» y «minimal» fuera de la ciudad (16-11): sin retazos de relieve (luz tapada por el margen de tierra), con sombreado
  // de 30 m, WorldCover y red de OSM a su escala, y el tono de «minimal» coherente de z10 a z17 (selva del Congo z6–z17).
  ['Calles y minimal con datos a su escala en la selva (z6–z17)', 'node', ['scripts/qa/prueba-estilos-graficos-selva.mjs', `--puerto=${PUERTO_BASE + 16230}`]],
  // Someras con borde definido a escala de región (sin halos celestes borrosos alrededor de islotes y bahías).
  ['Someras con borde definido a z10–11 y degradado a escala de ciudad', 'node', ['scripts/prueba-orilla-nitida.mjs']],
  // Iconos sin dibujar (regla 18): ruta medida Tunja–Puente de Boyacá (16:9 y 9:16) y dos plantillas con rutas, sin
  // ningún cuadro blanco macizo en el fotograma (servidor/cuadros-blancos.mjs).
  // Estilo Hiperreal (docs/MAPA-HIPERREAL.md): el mismo fotograma da los mismos píxeles, textura real (no color plano)
  // si están los datos ($EE_DATOS_GRANDES/hiperreal) y nada de la textura en git ni en dist/.
  ['Hiperreal: determinismo y textura real', 'node', ['scripts/prueba-hiperreal.mjs', String(PUERTO_BASE + 16)]],
  ['Extremos de ruta: punto, nunca cuadro blanco', 'node', ['scripts/prueba-cuadros-blancos.mjs', String(PUERTO_BASE + 4)]],
  // Regla 16 en los 6 estilos: el nombre de época (ÁFRICA bajo «ROMA EN SU APOGEO») y la ciudad tapados por un texto se apagan.
  ['Nombres tapados por textos: los 6 estilos', 'node', ['scripts/prueba-rotulos-estilos.mjs', String(PUERTO_BASE + 5)]],
  ['Leyenda viva: entrada fuera de cuadro no se pinta', 'node', ['scripts/comprobar-leyenda-viva.mjs', String(PUERTO_BASE + 2)]],
  // Cámara del reel (docs/REELS-ESPECIFICACION.md §7): planos con nombre, un movimiento por plano, velocidades máximas,
  // sujeto en y = 760 y los 18 reels de la galería sin avisos de cámara (regla 12 con la forma de cada zona) (servidor/planos-cine.mjs).
  // Regla 19: datos con fuente automática (conectores, caché, revisor de cifras en 3 plantillas), con red simulada.
  ['Datos con fuente automática', 'node', ['scripts/prueba-datos.mjs']],
  // Encargo K (lotes): CSV → N proyectos revisados + informe, cifras con dato_con_fuente, con red simulada.
  ['Lotes: CSV a proyectos revisados', 'node', ['scripts/lotes/prueba.mjs']],
  ['Arsenal por país: piezas reales y con fuente', 'node', ['scripts/prueba-arsenales.mjs']],
  // Botón «Colocar arsenal de un país…» con clic real: España (sin bombardero) y EE. UU. en fila junto a la capital.
  ['Arsenal por país: botón del editor', 'node', ['scripts/prueba-arsenal-editor.mjs', String(PUERTO_BASE + 6)]],
  // Pestaña «Historia» con clics reales: año y fronteras, «Usar en el proyecto», Cannas y Waterloo (9:16) abiertos,
  // un personaje, una pieza de época y el arsenal de Francia añadidos, y la pestaña entera en la barra a 1280/1440/1920 px.
  ['Pestaña Historia: épocas, batallas, personajes y arsenal', 'node', ['scripts/prueba-historia.mjs', String(PUERTO_BASE + 8)]],
  // Versión rápida (≤ 8 min): pestaña EN/ES, «Abrir» visible de Cannas, Hastings y Zama y vídeo de Hastings (EN) y Zama (ES). La
  // completa (las 8 batallas, ~35 min) es `npm run prueba-historia-en-completa`, para el QA nocturno.
  ['Historia en inglés y español (rápida): pestaña, «Abrir» visible y vídeo sin el otro idioma', 'node', ['scripts/prueba-historia-en.mjs', String(PUERTO_BASE + 9)]],
  // Vídeo en EN y en ES (T3–T4), versión rápida (~8 min): 4 escenarios fijos, Yalta 1945 con personajes, la foto rota y
  // la época 1914, en los dos idiomas; ningún texto del overlay ni rótulo del mapa en el idioma equivocado. La completa
  // (18 escenarios, ~45 min) es `npm run prueba-video-idiomas-completa`, para el QA nocturno.
  ['Vídeo en inglés y en español (rápida): personajes y épocas', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-video-idiomas.mjs', String(PUERTO_BASE + 10)]],
  // Historia → Épocas hasta 2026: 1815, 1994 y 2026 aplicados al editor con el botón (aviso y entidades del año), render
  // de cada año y en inglés (botón, aviso y nombres de país).
  ['Épocas hasta 2026: botón que aplica las fronteras', 'node', ['scripts/prueba-epocas.mjs', String(PUERTO_BASE + 11)]],
  // Capa histórica (panel del editor): rellenos de color en globo, 1750 → «se muestra 1783», Paleolítico con tierra
  // emergida y hielo, cambio de año por plano 1914 → 1920 → 1945 y nombres sin pisarse; panel en inglés.
  ['Capa histórica: globo, cambio de año y nombres', 'node', ['scripts/prueba-capa-historica.mjs', String(PUERTO_BASE + 12)]],
  // Cadenas de valor (≤ 6 min): cada nodo, flujo y cifra con fuente, flujos a nodos que existen, validador estricto, sin
  // mezcla de idiomas, «Abrir»/«Esquema» con clic real muestran la cadena en el editor (16:9 ES, 9:16 EN), pestaña en inglés.
  ['Cadenas de valor: fuentes, idiomas y «Abrir»', 'node', ['scripts/prueba-cadenas.mjs', String(PUERTO_BASE + 13)]],
  // Ferrocarriles 1800–2000 (Editor → Capas temáticas): datos fechados y citados, deslizador de año que filtra todas las
  // capas del grupo (clic, teclado y marcas de época), año guardado en el proyecto, ▶ que hace avanzar el año en el vídeo
  // y panel/leyenda en español e inglés.
  ['Ferrocarriles 1800–2000: datos, año y ES/EN', 'node', ['scripts/prueba-ferro-1800-2000.mjs', String(PUERTO_BASE + 14)]],
  // Internet 1850–2026 (mismo patrón): telégrafo, ARPANET y fibra con año común, retiradas (`fin`), huecos y ES/EN.
  ['Internet 1850–2026: datos, año y ES/EN', 'node', ['scripts/prueba-internet-1850-2026.mjs', String(PUERTO_BASE + 28)]],
  // Cables submarinos (TeleGeography, CC BY-NC-SA 3.0, uso no comercial aprobado el 08-11-2026): datos, licencia y atribución,
  // filtros por año y amarre, color por cable/año/propietario, resaltado, MCP cables_submarinos, panel y render ES/EN.
  ['Cables submarinos: datos, licencia, filtros, MCP y ES/EN', 'node', ['scripts/prueba-cables-submarinos.mjs', String(PUERTO_BASE + 27)]],
  // «Capas de datos» (barra izquierda): pedidos del chat ES/EN, MCP anadir_capas_de_datos y, con clics reales, buscar
  // «railways» → «+ Add» → 12 capas en 1900 con leyenda, sección visible sin desplazar a 1280/1440/1920, «Untitled» en
  // inglés y «añade los ferrocarriles de 1870» en el chat SIN llamar a /api/chat.
  ['Capas de datos: buscar, añadir, chat sin API y MCP', 'node', ['scripts/prueba-capas-datos.mjs', String(PUERTO_BASE + 15)]],
  // Capas animadas (trazo, crecimiento por año, encendido, pulso): progreso 0 → 1 y mismo fotograma = mismos píxeles, 16:9 y 9:16.
  // Hiperreal es UN estilo (textura EOX + agua viva GEBCO + luz y etalonaje): además de la textura (arriba), pedido por
  // chat/MCP/plantillas ES/EN, luz y grano por fotograma deterministas, y el agua viva (determinismo y rendimiento).
  ['Hiperreal: chat, MCP y plantillas (ES/EN)', 'node', ['scripts/prueba-acabado-pedido.mjs']],
  // Hiperreal sin «bachas» (queja Necoclí → ISS, 10-11): ascenso, ciudad, región y continente, 16:9/9:16, ES/EN; ninguna
  // zona grande de color liso (plano de OSM, mancha urbana, mar sin batimetría, anillo de la viñeta) sobre la foto.
  // Mar sin bloque de tierra (queja «Starship desde Necoclí», atlas, 10-11): el suelo del plano/ciudad 3D/calles se
  // recorta con la tierra real y el fondo es agua; medidor de tierra sobre el mar con máscara de agua.
  ['Mar sin bloque de tierra (todos los estilos)', 'node', ['scripts/prueba-mar-sin-bache.mjs']],
  ['Cobertura del suelo: teselas WorldCover deterministas y sin plano', 'node', ['scripts/prueba-cobertura-suelo.mjs']],
  // Escala de calle en estilos gráficos (crítico 12-11, ISS sobre Boca Chica en atlas): sin píxeles cian/azul por vuelta de
  // 8 bits, sin rejilla de 10 m y sin malla en el grano; 10 estilos × marisma, desierto, hielo, selva y ciudad.
  ['Cobertura gráfica a escala de calle: sin cian/azul, rejilla de 10 m ni malla en el grano', 'node', ['scripts/prueba-cobertura-saturados.mjs']],
  ['Tintas del mar por profundidad (estilos gráficos)', 'node', ['scripts/prueba-tintas-mar.mjs']],
  // Costa viva z11–16 (src/costa-viva.ts): orilla real de OSM con distancia por tesela (sin bordes rectos ni costuras),
  // exposición (sin rompientes en dársenas), espuma animada con el tiempo del vídeo, sol del mapa, arena mojada en foto.
  ['Costa viva: espuma, someras→profundas, brillo y arena mojada (orilla real)', 'node', ['scripts/prueba-costa-viva.mjs']],
  ['Hiperreal: foto real sin bachas a toda escala', 'node', ['scripts/prueba-hiperreal-bachas.mjs', String(PUERTO_BASE + 16002)]],
  // Perfil de luz de cine (directives/estilo-cine-realista.md): contraste ≥ 0,40, luminancia 0,28–0,55, R/B ≥ 0,95,
  // dos temperaturas y sin quemar, medido con execution/medir_estilo_video.py sobre fotogramas reales del Hiperreal.
  // Película de cine (src/lente-mapa.ts) y pulso de cámara (src/camara.ts) medidos contra el perfil hora dorada del referente
  // (R/B 1,25–1,6, contraste 0,45–0,70); la tarde sin viraje y el atlas intacto.
  // Hora dorada sin teñir las piezas 3D (crítico 11-11 Necoclí): calor del sol 3D, sombras frías y película con máscara.
  ['Hora dorada: acero y hormigón 3D grises, suelo dorado (Necoclí t=0, 4, 32)', 'node', ['scripts/prueba-dorada-piezas3d.mjs', String(PUERTO_BASE + 16005)]],
  ['Película de cine: hora dorada medida, AgX, halation y pulso de cámara', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-cine-pelicula.mjs', String(PUERTO_BASE + 16004)]],
  ['Hiperreal: perfil de luz de cine (contraste, calidez, dos temperaturas)', 'node', ['scripts/prueba-perfil-luz.mjs', String(PUERTO_BASE + 16003)]],
  // Brechas medidas con AI Telly (12-11): perspectiva aérea en los planos altos y croma sin mar de tinta ni verde neón.
  ['Estilo AI Telly: perspectiva aérea y croma en la parte terrestre de Necoclí → ISS', 'node', ['scripts/prueba-estilo-aitelly.mjs', String(PUERTO_BASE + 16007)]],
  ['Hiperreal: luz, etalonaje y grano deterministas', 'node', ['scripts/prueba-hiperreal-luz.mjs', String(PUERTO_BASE + 16001), '--rapida']],
  // Render rápido (12-11, Necoclí → ISS a ~1,5 s/fotograma): etalonaje de foto en GPU con la misma imagen (3 fotogramas),
  // codificación en paralelo y una sola lectura de control por fotograma.
  ['Render rápido: misma imagen, sin lecturas de más y codificación en paralelo', 'node', ['scripts/prueba-render-rapido.mjs', String(PUERTO_BASE + 16006)]],
  // Render en paralelo por piezas (12-11, reel de 2055 fotogramas a 0,34 f/s y barra que volvía atrás): reparto, N automático,
  // reintento de una sola pieza con la barra monótona (servidor simulado) y 2 páginas = 1 página fotograma a fotograma.
  ['Render en paralelo por piezas: misma imagen, reintento de una pieza y barra que nunca baja', 'node', ['scripts/prueba-render-tramos.mjs', String(PUERTO_BASE + 16011)]],
  // Render veloz (13-11, reel Necoclí → ISS en ≤ 30 min): los fotogramas que la vista espacial tapa entera no colocan, no
  // esperan ni dibujan el mapa (misma imagen, ≥ 1,5× más rápidos, menos espera de teselas) y el servidor reparte por coste.
  ['Render veloz: fotogramas tapados sin mapa, misma imagen y más rápidos', 'node', ['scripts/prueba-render-veloz.mjs', String(PUERTO_BASE + 16012)]],
  // La cobertura del suelo se pinta en hilos (30-11: la pieza t20 → t30 esperaba 21–22 s a «listo», también en main).
  ['Cobertura del suelo en hilos: byte a byte igual, ≥ 1,5× más rápida con 3 hilos y sin perder teselas si un hilo se cae', 'node', ['scripts/prueba-cobertura-hilos.mjs']],
  ['Carga de la orilla con la cámara de seguimiento (t7,6 y t27 sueltos y como inicio de pieza, pieza t20 → t30): «listo» < 20 s, /costa pedida y cargada, cobertura ≤ 200 teselas', 'node', ['scripts/prueba-costa-carga.mjs', String(PUERTO_BASE + 16013)]],
  ['Render fiable: página colgada o caída, poca memoria, reinicio del servidor a mitad, sin avance, contexto WebGL perdido con dos páginas (sigue UNA), banco por coste; estado en texto y comando del PC', 'node', ['scripts/prueba-render-fiable.mjs']],
  ['Hiperreal: agua viva, determinismo y rendimiento', 'node', ['scripts/prueba-agua-viva.mjs', String(PUERTO_BASE + 16000)]],
  // Agua igual en toda GPU (16-11, render del PC con la RTX 4050: cuadrícula clara sobre el golfo que SwiftShader no pinta):
  // datos con textureLod y muestreadores propios, derivadas antes del discard, pow sin base negativa y, con Direct3D 11
  // emulado en SwiftShader (filtro anisótropo con mipmaps, NaN de HLSL), el mismo fotograma t17 y t37.
  // 17-11: y sin GEBCO local (el PC del usuario) el golfo sale como con GEBCO; con el respaldo de AWS se reproduce la cuadrícula.
  ['Agua y costa iguales en toda GPU y sin GEBCO local: sin estado de textura ajeno, derivadas tras discard ni NaN (Direct3D emulado); golfo con el respaldo de NOAA como con GEBCO', 'node', ['scripts/prueba-agua-gpu.mjs', String(PUERTO_BASE + 16014)]],
  // Mar claro (13-11): el Mediterráneo salía azul pizarra (R/B 0,62–0,77) y de cerca el agua era un dibujo blando de baldosas
  // (trama 0,23–0,46); medido contra la ortofoto IGN y Sentinel-2 (execution/medir_mar.py). Calibración: el antes falla.
  ['Mar claro: color del agua contra IGN/Sentinel-2 y oleaje de foto aérea sin trama', 'python3', ['scripts/prueba-mar-claro.py', String(PUERTO_BASE + 16012)]],
  // Mar cerca (13-11): un islote que falta en el mar de OSM salía cubierto de agua; el relieve real lo devuelve a tierra.
  ['Islotes: el relieve real devuelve a tierra lo que el mar de OSM no recorta (sin mover la orilla buena)', 'node', ['scripts/prueba-islotes-relieve.mjs']],
  ['Capas animadas: determinismo y progreso', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-capas-animadas.mjs', String(PUERTO_BASE + 29)]],
  // Grabación de Objetos (≤ 12 min): Rocket 3D 16:9 e Ilustración 9:16 con clics reales; 10,0 s, 300 fotogramas, sin negros,
  // nada cortado, llenado ≥ 50 %, barra con tiempo restante y la Ilustración en < 1 min (lienzo en CPU: antes ~15 min).
  ['Grabación de Objetos: duración, fotogramas y llenado', 'node', ['scripts/prueba-grabacion-objetos.mjs', String(PUERTO_BASE + 30)]],
  ['Cámara de cine y reglas del reel', 'node', ['scripts/prueba-planos-cine.mjs']],
  // Reel de 90 s (QA 03-11, reglas 25 y 26): Taiwán, Irán, Ucrania, Taiwán en inglés y uno con menos pasos que planos;
  // ningún rótulo cruza a un plano donde su punto queda fuera del cuadro o desenfocado y ningún plano queda sin estreno.
  ['Reel de 90 s: cruces de plano y estrenos', 'node', ['scripts/prueba-reel-90.mjs']],
  // Estilo videojuego (H, fase 1): cámara de estrategia, registro en editor/MCP/chat y acabado 3D de juego en las piezas.
  ['Estilo videojuego', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-videojuego.mjs']],
  // Salto visual (lente de cine 3D y del mapa, sombras suaves del sol, humo con luz de llama, motion blur): existe, conectado y determinista.
  ['Salto visual: lente, sombras y humo', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-salto-visual.mjs']],
  // Escala real de las piezas 3D (docs/ESCALA-REAL.md): todo el catálogo en el mapa mide lo que su ficha (±2 %) a 26° y 60° N;
  // Ford/F-35, Starship/torre y Ford/Abrams en la misma escena; marcador (no agrandar) a zoom 5; «no a escala» solo si se pide.
  ['Escala real de las piezas 3D', 'node', ['scripts/prueba-escala-real.mjs', String(PUERTO_BASE + 14000)],
    {solo: /(3d|catalogo|objeto|pieza|modelo|escala|unidad|anatom|three|package-lock)/i}],
  // Estaciones espaciales (docs/ESTACIONES.md): el .glb oficial de NASA de la ISS mide 109 × 73 m ±2 %, sin espejo, con
  // licencia, nombres ES/EN y puertos de acoplamiento en la ficha; Tiangong descartada (no comprobable ±2 %).
  ['Estaciones espaciales: ISS de NASA ±2 %, licencia y puertos', 'node', ['scripts/prueba-estaciones.mjs']],
  // La ISS se VE en el mapa (píxeles del modelo en el centro, no solo su sombra ni su caja) y captura ISS + Starship.
  ['Estaciones espaciales: la ISS se ve en el mapa', 'node', ['scripts/prueba-estaciones-visible.mjs', String(PUERTO_BASE + 14001)]],
  // A escala urbana la ciudad se ve SIEMPRE (09-11: Starship desde Bogotá a z12 salía sin ciudad): mancha urbana de Natural
  // Earth, plano de OSM (con internet) y el nombre de la ciudad, en Bogotá (atlas, con la misión) y Medellín (fuera del
  // catálogo, 9:16, EN). Render real (render.html).
  ['Ciudades a escala urbana: mancha, plano y nombre', 'node', ['scripts/prueba-ciudades-siempre.mjs', String(PUERTO_BASE + 16100)]],
  // Ciudades 3D brutales (11-11): Bogotá, Nueva York, Dubái y Kiev con fachadas texturadas, sombras de día y ventanas de noche.
  ['Ciudades 3D: textura, sombras y noche', 'node', ['scripts/prueba-brutal-ciudades.mjs', String(PUERTO_BASE + 16450)]],
  // Catálogo grande (~2000 ciudades): pestaña Ciudades, buscador, desplegable del editor y una ciudad nueva en 3D, con
  // límites de tiempo (scripts/prueba-rendimiento-ciudades.mjs). Solo si cambian ciudades, la galería o el editor.
  ['Rendimiento con el catálogo de ciudades', 'node', ['scripts/prueba-rendimiento-ciudades.mjs', String(PUERTO_BASE + 16300)],
    {solo: /(ciudad|galeria|main\.ts|index\.html|i18n|package-lock)/i}],
  ['Formatos 4K/60 y zonas seguras', 'node', ['--experimental-strip-types', '--no-warnings', 'scripts/prueba-formatos.mjs']],
  // Regla del usuario (17-10): solo fuentes de uso libre. Falla si el catálogo o las atribuciones citan licencias NC, ND, «no comercial»
  // o «sin licencia», o series de TeleGeography (cuyos términos limitan el uso). Excepción explícita (lista blanca): DeepStateMap,
  // uso decidido por el usuario el 17-10-2026; su línea de ATRIBUCIONES debe citar «uso decidido por el usuario el 17-10-2026» y sus
  // términos (deepstatemap.live/license-en.html). Cualquier otra fuente NC/ND sigue bloqueada.
  // Segunda excepción (lista blanca): «Historical Canadian Railroads» (U. de Toronto, doi:10.5683/SP2/UCCFVQ, CC BY-NC-SA 4.0),
  // uso aprobado por el usuario el 31-10-2026; la capa es ferro-canada (el panel la marca «Licencia no comercial (NC)») y su
  // línea de ATRIBUCIONES debe citar «uso aprobado por el usuario el 31-10-2026» y el DOI.
  ['Licencias', 'node', ['--input-type=module', '-e', `
    import {readFileSync} from 'node:fs';
    const malas = /\\b(CC[ -]?BY-)?(NC|ND)(-SA|-ND)?\\b(?![a-záéíóú])|BY-NC|BY-ND|Non-?Commercial|No-?Derivatives|[Nn][Oo] comercial|[Ss]in licencia|TeleGeography/;
    const listaBlanca = /DeepStateMap/;
    const excepcionOk = /uso decidido por el usuario el 17-10-2026.*deepstatemap\\.live\\/license-en\\.html/;
    let n = 0;
    const canadaOk = /UCCFVQ.*uso aprobado por el usuario el 31-10-2026|uso aprobado por el usuario el 31-10-2026.*UCCFVQ/;
    // Tercera excepción: cables submarinos de TeleGeography (CC BY-NC-SA 3.0), pedidos expresamente por el usuario el 08-11-2026.
    const teleOk = /TeleGeography.*uso aprobado por el usuario el 08-11-2026/;
    const teleCat = (c) => /^cables-tg/.test(c.id) && /aprobado expresamente por el usuario el 08-11-2026/.test(c.licencia) && /no comercial/i.test(c.licencia);
    for (const f of ['public/data/tematicas/catalogo.json', 'public/ATRIBUCIONES.md']) {
      let txt = readFileSync(${JSON.stringify(raiz)} + '/' + f, 'utf8');
      // La capa ferro-canada (excepción aprobada) se quita del catálogo antes de buscar; en ATRIBUCIONES vale su línea documentada.
      if (f.endsWith('.json')) txt = JSON.stringify(JSON.parse(txt).filter((c) => c.id !== 'ferro-canada' && !teleCat(c)), null, 2);
      else txt = txt.split('\\n').filter((l) => !canadaOk.test(l) && !teleOk.test(l)).join('\\n');
      txt.split('\\n').forEach((l, i) => { if (listaBlanca.test(l) && !excepcionOk.test(l)) { n++; console.log(f + ':' + (i + 1) + ' DeepStateMap sin la excepción documentada → ' + l.slice(0, 140)); } const m = l.match(malas); if (m) { n++; console.log(f + ':' + (i + 1) + ' «' + m[0] + '» → ' + l.slice(0, 140)); } });
    }
    console.log(n ? n + ' líneas con licencias NC/ND, «sin licencia» o fuentes restringidas' : 'licencias libres');
    process.exit(n ? 1 : 0);`]],
  ['Revisión de la galería', 'node', ['--input-type=module', '-e', `
    import {readFileSync, readdirSync} from 'node:fs';
    const {revisarProyecto} = await import(${JSON.stringify(resolve(raiz, 'servidor/mcp.mjs'))});
    let malos = 0;
    // La galería y los reels de 90 s (scripts/reel-maestro/proyectos). Bloqueante: tiempo de lectura real de cada texto
    // (cortes y cuadro, servidor/legibilidad.mjs) y vida por guion (nada persistente sin motivo, servidor/vida-guion.mjs).
    // También las pruebas de las plantillas de pedido (scripts/plantillas/proyectos, 16:9 y 9:16).
    for (const dir of [${JSON.stringify(resolve(raiz, 'public/escenarios'))} + '/', ${JSON.stringify(resolve(raiz, 'scripts/reel-maestro/proyectos'))} + '/',
      ${JSON.stringify(resolve(raiz, 'scripts/plantillas/proyectos'))} + '/']) {
      // De las plantillas, solo las que están en el desplegable (las pendientes de nota no cuentan hasta entrar).
      // Con sus variantes (<id>-<variante>: Gaugamela, Hastings y Waterloo de «Batalla histórica»).
      const enDesplegable = new Set(JSON.parse(readFileSync(${JSON.stringify(resolve(raiz, 'public/plantillas-chat.json'))}, 'utf8'))
        .flatMap((t) => [t.id, ...(t.variantes ?? []).map((v) => t.id + '-' + v.id)]));
      const vale = (f) => !dir.endsWith('plantillas/proyectos/') || enDesplegable.has(f.replace(/\\.(16x9|9x16)\\.json$/, ''));
      for (const f of readdirSync(dir).filter((f) => /\\.(16x9|9x16)\\.json$/.test(f) && vale(f))) {
        const r = revisarProyecto(JSON.parse(readFileSync(dir + f, 'utf8'))).filter((x) => /./.test(x));
        if (r.length) { malos++; console.log(f + '\\n  ' + r.join('\\n  ')); }
      }
    }
    console.log(malos ? malos + ' proyectos con avisos' : 'galería sin avisos');
    process.exit(malos ? 1 : 0);`]],
];

const {spawn} = await import('node:child_process');
const {existsSync, readFileSync, writeFileSync, mkdirSync} = await import('node:fs');
const desdeI = process.argv.indexOf('--desde');
const desde = desdeI > 0 ? process.argv[desdeI + 1] : null;
const cambiados = desde ? spawnSync('git', ['diff', '--name-only', desde, 'HEAD'], {cwd: raiz, encoding: 'utf8'}).stdout.split('\n').filter(Boolean) : null;
const HILOS = Math.max(1, Number(process.env.EE_PUERTA_HILOS ?? 2));
const fTiempos = resolve(raiz, '.tmp/puerta-tiempos.json');
const tiempos = existsSync(fTiempos) ? JSON.parse(readFileSync(fTiempos, 'utf8')) : {};
// Solo para scripts/prueba-puerta-repite.mjs: sustituye la lista de pruebas por la de un JSON (sin pasos base).
if (process.env.EE_PUERTA_PRUEBA) pasos.splice(0, pasos.length, ...JSON.parse(readFileSync(process.env.EE_PUERTA_PRUEBA, 'utf8')));
const BASE = process.env.EE_PUERTA_PRUEBA ? 0 : 4; // tsc, build, catálogo y sintaxis: el resto necesita el build hecho.

let fallos = 0;
// Una prueba con el mismo comando dos veces corre en dos carriles a la vez contra sus propios temporales (30-11: la
// telemetría de Starship quedó duplicada tras una fusión y cayó en 0 s en la puerta, sola pasaba): no se corre la puerta.
{
  const vistos = new Map();
  for (const [nombre, cmd, args] of pasos) {
    const k = JSON.stringify([cmd, args]);
    if (vistos.has(k)) { console.log(`FALLO prueba duplicada en la puerta: «${nombre}» = «${vistos.get(k)}» (${cmd} ${args.join(' ')})`); process.exit(1); }
    vistos.set(k, nombre);
  }
}
// Pruebas que fallan con los carriles en paralelo (16-11: el coste de las llamas dio 1708 ms con otra prueba de Chromium al
// lado y la carga en 7; sola, < 1500). Al final se repiten SOLAS una vez: si pasan, era la carga; si vuelven a fallar, es real.
const caidas = [];
let repitiendo = false;
const informar = (nombre, ok, s, salida) => {
  console.log(`${ok ? 'ok   ' : 'FALLO'} ${nombre} (${s} s)${repitiendo ? ' [repetida sola]' : ''}`);
  if (!ok) { fallos++; console.log(salida.trim().split('\n').slice(-25).map((l) => '      ' + l).join('\n')); }
};
const correr = (nombre, cmd, args) => new Promise((fin) => {
  const t0 = Date.now();
  let salida = '';
  const h = spawn(cmd, args, {cwd: raiz, stdio: ['ignore', 'pipe', 'pipe']});
  h.stdout.on('data', (d) => { salida += d; }); h.stderr.on('data', (d) => { salida += d; });
  const reloj = setTimeout(() => { salida += '\n(tiempo agotado: 60 min)'; h.kill('SIGKILL'); }, 60 * 60_000);
  h.on('close', (codigo) => {
    clearTimeout(reloj);
    const s = Math.round((Date.now() - t0) / 1000);
    tiempos[nombre] = s;
    informar(nombre, codigo === 0, s, salida);
    fin(codigo === 0);
  });
});
for (const [nombre, cmd, args] of pasos.slice(0, BASE)) await correr(nombre, cmd, args);
if (fallos) {
  console.log(`\n${fallos} comprobación(es) fallida(s): NO subir.`);
  process.exit(1);
}
const cola = pasos.slice(BASE).filter(([nombre, , , opc]) => {
  if (!opc?.solo || !cambiados || cambiados.some((f) => opc.solo.test(f))) return true;
  console.log(`omit  ${nombre} (sin cambios que la afecten desde ${desde.slice(0, 7)})`);
  return false;
}).sort((a, b) => (tiempos[b[0]] ?? 60) - (tiempos[a[0]] ?? 60));
await Promise.all(Array.from({length: HILOS}, async () => {
  for (let p = cola.shift(); p; p = cola.shift()) {
    // Cada carril mira SU resultado: con `fallos` compartido, una prueba sana que acababa mientras otro carril fallaba
    // entraba también en la lista (16-11: 4 repetidas por 2 caídas y la cuenta acabó en −2, «NO subir» con todo bien).
    if (!(await correr(p[0], p[1], p[2]))) caidas.push(p);
  }
}));
if (caidas.length && HILOS > 1 && process.env.EE_PUERTA_SIN_REPETIR !== '1') {
  console.log(`\nRepito solas ${caidas.length} prueba(s) caída(s) con ${HILOS} carriles a la vez (descartar la carga):`);
  repitiendo = true;
  for (const p of caidas) {
    // Pasa sola → el fallo de antes era la carga y no cuenta; falla sola → cuentan los dos (es real).
    if (await correr(p[0], p[1], p[2])) fallos--;
  }
}
if (!process.env.EE_PUERTA_PRUEBA) try { mkdirSync(resolve(raiz, '.tmp'), {recursive: true}); writeFileSync(fTiempos, JSON.stringify(tiempos, null, 1)); } catch {}
console.log(fallos ? `\n${fallos} comprobación(es) fallida(s): NO subir.` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
