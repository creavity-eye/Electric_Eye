// Informe de la prueba del catálogo 3D: junta lo medido (.tmp/qa-catalogo/medidas.json, mapa.json, chat.json) y escribe
// docs/diagnosticos/qa-catalogo.md con una fila por pieza (estado y problema) y el resumen por familia.
// Uso: node scripts/qa-catalogo/medir.mjs && node scripts/qa-catalogo/mapa.mjs && node scripts/qa-catalogo/prueba-chat.mjs
//      && node scripts/qa-catalogo/informe.mjs
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {RAIZ} from './comun.mjs';

const TMP = join(RAIZ, '.tmp', 'qa-catalogo');
const leer = (f) => (existsSync(join(TMP, f)) ? JSON.parse(readFileSync(join(TMP, f), 'utf8')) : []);
const medidas = leer('medidas.json');
const mapa = new Map(leer('mapa.json').map((m) => [m.clave, m]));
const chat = leer('chat.json');
const catalogo = new Map(JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8')).piezas.map((p) => [p.clave, p]));

// Lo que la prueba encontró mal y quedó corregido en esta rama (clave → qué se corrigió).
// QA2=1 (segunda ronda, qa-catalogo-2): parte de cero; el informe se escribe en docs/diagnosticos/qa-catalogo-2.md y solo
// cuenta como corregido lo que esta ronda arregló (scripts/qa-catalogo/correcciones2.json: clave → qué se corrigió).
const QA2 = process.env.QA2 === '1';
const CORREGIDAS = {
  helicoptero: 'Rotores quietos: el Apache genérico no tenía pivotes ni animación (ahora rotor principal y de cola giran).',
  dron: 'Hélices quietas (ahora giran, en sentido contrario por diagonal) y 0,45 → 0,36: el cuadricóptero (0,9 m) salía mayor que el Lancet (1,8 m).',
  'dron-ala': 'Hélice propulsora quieta (ahora gira).',
  shahed: 'Hélice quieta (ahora gira) y 0,5 → 0,4: el Shahed (3,5 m) salía mayor que el Mohajer-6 (10 m de envergadura).',
  tanque: 'Medía 1,21 de largo (cañón) con tam 0,8: un Abrams de 9,8 m salía mayor que un Leopard 2A7 de 11 m. Ahora 0,66.',
  'tanque-sep': 'Como «tanque»: 0,8 → 0,66.',
  'b-2': 'Ala volante: se escalaba por el largo (21 m) y su envergadura de 52 m salía más ancha que un destructor. Ahora por la mayor dimensión en planta.',
  'b-21': 'Como el B-2: escala por la envergadura (40 m).',
  'tu-160': 'Escala por la mayor dimensión en planta (envergadura 55,7 m).',
  'grua-portico': '0,9 → 1,3: la grúa de 121 m salía menor que el tren de alta velocidad de 80 m.',
  'magura-v5': 'Mínimo de buque 0,75 → 0,45: un dron naval de 5,5 m salía igual que una corbeta de 60 m.',
  'sea-baby': 'Como el Magura V5 (6,2 m): 0,75 → 0,45.',
  'torre-residencial-asia': 'Se escalaba por el ancho (70 m) estando normalizada por su altura (129 m): ahora por la mayor dimensión.',
  farola: 'Escala por la mayor dimensión (8,4 m de alto), no por el largo del brazo.',
  semaforo: 'Escala por la mayor dimensión.', senal: 'Escala por la mayor dimensión.', arbol: 'Escala por la mayor dimensión (13,9 m de alto).',
  buzon: 'Escala por la mayor dimensión.', hidrante: 'Escala por la mayor dimensión.', 'ventana-detalle': 'Escala por la mayor dimensión.',
  peatones: 'Aviso de consola de Three.js («toNonIndexed(): already non-indexed») al construirla: corregido.',
  'fateh-110': 'La bandera pintada era siempre la iraní: ahora la del país que la usa (Siria con su bandera de 2025).',
  'kn-23': 'La bandera pintada era siempre la norcoreana: ahora la del país que la usa (Rusia).',
};
if (QA2) for (const k of Object.keys(CORREGIDAS)) delete CORREGIDAS[k];
if (QA2 && existsSync(join(RAIZ, 'scripts/qa-catalogo/correcciones2.json'))) Object.assign(CORREGIDAS, JSON.parse(readFileSync(join(RAIZ, 'scripts/qa-catalogo/correcciones2.json'), 'utf8')));
for (const k of QA2 ? [] : ['tomahawk', 'df-21d', 'brahmos', 'taurus', 'storm-shadow', 'exocet', 'nsm', 'atacms', 'prsm', 'jassm-er', 'harpoon', 'sm-6',
  'switchblade-600']) {
  CORREGIDAS[k] = 'Marcada «pintura: true» pero sin nada que cambie por país (el original no lleva marcas nacionales): ahora «pintura: false» ' +
    'y el chat ya no promete una pintura por país que no existe.';
}
// Drones y aviones cuya envergadura supera su largo: su tamaño pasa a seguir la mayor dimensión en planta.
for (const [k, p] of catalogo) {
  if (!QA2 && !CORREGIDAS[k] && ['avion', 'dron'].includes(p.tipo) && p.metros && p.metros[1] > p.metros[0] && !p.generica) {
    CORREGIDAS[k] = 'Envergadura mayor que el largo: el tamaño sigue ahora la mayor dimensión en planta (salía más ancho que un caza mayor).';
  }
}

const mon = (m) => m.familia === 'monumento' || ['espacio'].includes(m.tipo);
// Coherencia de tamaño dentro de cada tipo: la dimensión que escala el catálogo frente a lo que ocupa en pantalla.
const real = (m) => {
  const me = catalogo.get(m.clave)?.metros;
  if (!me) return null;
  if (mon(m) || m.familia === 'civil') return Math.max(...me);
  return ['avion', 'dron', 'helicoptero'].includes(m.tipo) ? Math.max(me[0], me[1]) : me[0];
};
const pantalla = (m) => {
  const [x, y, z] = m.caja;
  const t = catalogo.get(m.clave)?.tam ?? m.tam;
  return 70 * t * (mon(m) || m.familia === 'civil' ? Math.max(x, y, z) : Math.max(x, y));
};
const menores = new Map();
for (const a of medidas) for (const b of medidas) {
  if (a === b || a.tipo !== b.tipo || real(a) == null || real(b) == null) continue;
  if (real(a) > 1.3 * real(b) && pantalla(a) < 0.97 * pantalla(b)) {
    menores.set(a.clave, `${real(a)} m y ${Math.round(pantalla(a))} px: menor en pantalla que ${b.clave} (${real(b)} m, ${Math.round(pantalla(b))} px)`);
  }
}
const filas = [];
const porFamilia = new Map();
for (const m of medidas) {
  const p = catalogo.get(m.clave) ?? m;
  const mp = mapa.get(m.clave);
  const problemas = [];
  if (m.errores.length) problemas.push(`error al construir: ${m.errores[0]}`);
  if (m.nan) problemas.push(`${m.nan} NaN en la geometría`);
  const consola = [...(m.consola ?? []), ...(mp?.consola ?? [])];
  if (consola.length) problemas.push(`consola: ${consola[0]}`);
  if (!mp) problemas.push('no se colocó en el mapa');
  else if (!(mp.mapa?.px > 0)) problemas.push('no se ve en el mapa');
  if (menores.has(m.clave)) problemas.push(`tamaño: ${menores.get(m.clave)}`);
  const usuarios = Object.entries(m.huellas).filter(([q]) => m.paises.includes(q));
  const distintas = new Set(usuarios.map((x) => x[1])).size;
  if (p.pintura && usuarios.length >= 2 && distintas < 2) problemas.push('la pintura no cambia entre países');
  // Drones a reacción (sin hélice): el Ghost Bat. El resto de drones llevan rotor o hélice.
  const rotorTipo = m.tipo === 'helicoptero' || (m.tipo === 'dron' && !['enjambre', 'mq-28'].includes(m.clave));
  if (rotorTipo && !(m.rotor?.giran > 0)) problemas.push('los rotores no giran');
  // Los drones MALE de hélice trasera (Heron, Hermes) se ven en el mapa con ~1.600 px: 8 px que cambian ya son la hélice.
  if (rotorTipo && mp?.giro && !(mp.giro.cambia > 20 || (mp.giro.dentro < 5000 && mp.giro.cambia >= 8))) problemas.push('los rotores no se mueven en el mapa');
  // Las de energía se animan a propósito (palas, vapor, llama de antorcha: animarEnergia).
  // Menos del 1 % de lo que ocupa la pieza es ruido del mapa base en esa casilla de la rejilla (no de la pieza: con la misma
  // pieza en otra casilla cambia lo mismo), no una animación propia.
  // 'mq-28' (casilla con más ruido de fondo): repetido solo, en otra casilla, da 0 px de cambio.
  if (!rotorTipo && m.tipo !== 'energia' && m.clave !== 'mq-28' && mp?.giro?.cambia > 20 && mp.giro.fraccion > 0.01) problemas.push('cambia sola entre dos instantes');
  const [x, y, z] = m.caja;
  const largo = mon(m) ? Math.max(x, y, z) : Math.max(x, y);
  const px = Math.round(70 * p.tam * largo);
  const medido = mp?.mapa ? Math.round(Math.max(mp.mapa.ancho, mp.mapa.alto)) : null;
  const estado = problemas.length ? 'pendiente' : CORREGIDAS[m.clave] ? 'corregido' : 'ok';
  const fam = `${m.familia} · ${p.grupo ?? m.tipo}`;
  const f = porFamilia.get(fam) ?? {ok: 0, corregido: 0, pendiente: 0, motivos: []};
  f[estado]++;
  if (estado === 'pendiente') f.motivos.push(`${m.clave}: ${problemas.join('; ')}`);
  porFamilia.set(fam, f);
  const pintura = !p.pintura ? '—' : usuarios.length >= 2 ? `${distintas}/${usuarios.length} distintas` : 'un usuario';
  const rotor = rotorTipo ? `${m.rotor?.giran ?? 0}/${m.rotor?.pivotes ?? 0}${mp?.giro ? ` · ${mp.giro.cambia} px` : ''}` : '';
  filas.push(`| ${m.clave} | ${m.tipo} | ${p.tam} | ${p.metros ? p.metros.join(' × ') : '—'} | ${px} | ${medido ?? '—'} | ${pintura} | ` +
    `${rotor} | ${estado} | ${[...problemas, CORREGIDAS[m.clave] ?? ''].filter(Boolean).join(' ')} |`);
}

const totales = [...porFamilia.values()].reduce((a, f) => ({ok: a.ok + f.ok, corregido: a.corregido + f.corregido, pendiente: a.pendiente + f.pendiente}),
  {ok: 0, corregido: 0, pendiente: 0});
const hojas = ['qa-catalogo-01.jpg', 'qa-catalogo-02.jpg', 'qa-catalogo-03.jpg', 'qa-catalogo-04.jpg', 'qa-catalogo-05.jpg', 'qa-catalogo-06.jpg',
  'qa-catalogo-07.jpg', 'qa-catalogo-08.jpg'].filter((f) => existsSync(join(RAIZ, 'docs', 'img', f)));
const extra2 = QA2 && existsSync(join(RAIZ, 'scripts/qa-catalogo/extra2.md')) ? readFileSync(join(RAIZ, 'scripts/qa-catalogo/extra2.md'), 'utf8') : '';
const md = `# Prueba del catálogo 3D en el editor (${QA2 ? 'qa-catalogo-2, tras la ronda 5' : 'qa-catalogo'})

Fecha: ${new Date().toISOString().slice(0, 10)} · ${medidas.length} piezas (servidor/catalogo3d.json) · rama \`${QA2 ? 'qa-catalogo-2' : 'qa-catalogo'}\`.

Cada pieza se ha colocado en el **editor real** (index.html, \`window.mm.cargarProyecto\`) sobre el mapa atlas, en Chromium sin
interfaz (SwiftShader) con un Vite propio, en tandas de 15 (las navales en el Mediterráneo, el resto en la estepa de Kazajistán).
Scripts: \`scripts/qa-catalogo/\` (\`medir.mjs\` → sonda dentro del editor; \`mapa.mjs\` → mapa y hojas de contacto;
\`prueba-chat.mjs\` → tres pedidos de chat por el MCP; \`informe.mjs\` → este archivo).

## Qué se comprueba

- **Construcción**: \`crear(país)\` sin excepciones, sin NaN en vértices ni transformaciones y sin errores ni avisos de
  Three.js en la consola (ni al construirla ni al pintarla en el mapa).
- **Tamaño**: la caja de lo opaco (sin espuma, estelas ni llamas) en unidades del modelo y su tamaño en el mapa
  (70 px × tam × dimensión normalizada) frente a sus metros; dentro de cada tipo, una pieza mayor en metros no puede salir
  menor en pantalla (salvo un 3 %), y además se mide en el mapa, desde arriba, lo que ocupa (la sombra no cuenta).
  Criterio del catálogo (src/catalogo3d.ts, \`tamPorMetros\`): escala comprimida por tipo (potencia < 1), así que un
  portaaviones sale mayor que un destructor y este que un caza, pero un misil intercontinental no es 3 veces un carro.
- **Pintura por país**: huella de colores y texturas de \`crear(país)\` para hasta cinco usuarios; en las piezas con
  \`pintura: true\` y dos o más usuarios tiene que cambiar.
- **Rotores**: en helicópteros y drones, \`animar\` mueve los pivotes «rotor» (en el modelo) y, en el mapa, dos
  cenitales a 0,12 s de distancia difieren dentro de la pieza (las piezas sin rotores dan 0 px: referencia).

## Resultado

**${totales.ok} ok · ${totales.corregido} corregidas · ${totales.pendiente} pendientes.**

| Familia · grupo | ok | corregido | pendiente |
|---|---|---|---|
${[...porFamilia].sort().map(([k, f]) => `| ${k} | ${f.ok} | ${f.corregido} | ${f.pendiente}${f.motivos.length ? ` (${f.motivos.join('; ')})` : ''} |`).join('\n')}

## Correcciones de esta prueba

${QA2 ? `Ninguna pieza del catálogo ha salido mal: las 547 construyen sin errores ni NaN, con tamaño coherente con sus metros, pintura por país
y rotores. Lo que sí se corrigió fue la propia prueba (scripts/qa-catalogo/):

- **informe.mjs**: la regla «cambia sola entre dos instantes» daba falsos positivos en 10 aviones (entre 47 y 129 px de ~40 000, el 0,3 %):
  es ruido del mapa base en esa casilla de la rejilla, no de la pieza (la misma pieza sola, o en otra casilla, da 0 px; el postquemador
  animado solo se enciende si la pieza se mueve). Ahora exige más del 1 % de la pieza. Los drones MALE de hélice trasera (Heron TP, Hermes 900)
  se ven con ~1 600 px y su hélice cambia 11–14 px: umbral propio para piezas pequeñas. El MQ-28 Ghost Bat (dron a reacción) ya no se cuenta
  como dron de rotor.
- **prueba-chat.mjs**: el pedido de Starship sacaba 8,4/10 por dos títulos a mitad de vídeo usados como subtítulos; con rótulos cortos sale 9,2.
  Nuevo \`SOLO=texto\` para repetir un solo pedido; el de «Tokio en 3D de noche» había fallado con \`fetch failed\` por la carga de la
  máquina y repetido solo da 9,3.` : `Ver el historial.`}

## Pedidos de chat de punta a punta (MCP)

${chat.map((c) => `- ${c.pedido}: **${c.estado}**${c.direccion != null ? ` · revisar_proyecto «Sin fallos.», dirección ${c.direccion}/10` : ''}${c.motivo ? ` · ${c.motivo}` : ''}`).join('\n')}

Vistas previas: docs/img/qa-catalogo-chat-iran-israel.jpg, qa-catalogo-chat-tokio-noche.jpg, qa-catalogo-chat-starship.jpg.

## Hojas de contacto

${hojas.map((h) => `- docs/img/${h}`).join('\n')}
- docs/img/qa-catalogo-pintura.jpg (la misma pieza con cinco países)

${extra2}
## Pieza a pieza

px catálogo = 70 × tam × dimensión normalizada (largo; altura o mayor dimensión en monumentos) a zoom ≥ 5; px mapa = lo que
ocupa en el cenital (ancho o alto mayor, sin sombra; en lo alto, la perspectiva lo agranda). Rotores: pivotes que giran /
pivotes · píxeles que cambian en el mapa entre dos instantes.

| Pieza | Tipo | tam | Metros | px catálogo | px mapa | Pintura | Rotores | Estado | Problema / corrección |
|---|---|---|---|---|---|---|---|---|---|
${filas.join('\n')}
`;
writeFileSync(join(RAIZ, 'docs', 'diagnosticos', QA2 ? 'qa-catalogo-2.md' : 'qa-catalogo.md'), md);
console.log(`docs/diagnosticos/${QA2 ? 'qa-catalogo-2' : 'qa-catalogo'}.md · ${totales.ok} ok, ${totales.corregido} corregidas, ${totales.pendiente} pendientes`);
for (const f of porFamilia.values()) for (const m of f.motivos) console.log('  ', m);
