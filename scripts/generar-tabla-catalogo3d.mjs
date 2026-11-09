#!/usr/bin/env node
// Genera docs/CATALOGO-3D.md (cuadro comparativo del catálogo 3D: una tabla por familia con pieza, país de origen,
// usuarios y medidas reales) a partir de servidor/catalogo3d.json, la misma lista que usan el chat y el MCP.
// Uso: node scripts/generar-tabla-catalogo3d.mjs [--comprobar]
//   --comprobar: no escribe; sale con código 1 si docs/CATALOGO-3D.md no coincide con el catálogo.
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(RAIZ, 'docs', 'CATALOGO-3D.md');
const cat = JSON.parse(readFileSync(join(RAIZ, 'servidor', 'catalogo3d.json'), 'utf8'));

// Países que el catálogo usa y su índice de nombres no trae (solo para rotular la tabla).
const EXTRA = {THA: 'Tailandia', PHL: 'Filipinas', COL: 'Colombia', CHL: 'Chile', ETH: 'Etiopía', NGA: 'Nigeria', SDN: 'Sudán', VEN: 'Venezuela', KAZ: 'Kazajistán', PER: 'Perú', SVN: 'Eslovenia', BGR: 'Bulgaria', HUN: 'Hungría', JOR: 'Jordania', SYR: 'Siria', SRB: 'Serbia', ARM: 'Armenia', TKM: 'Turkmenistán', UZB: 'Uzbekistán', AUT: 'Austria', OMN: 'Omán', BRA: 'Brasil', ZAF: 'Sudáfrica', MEX: 'México', VAT: 'Ciudad del Vaticano', ECU: 'Ecuador', NZL: 'Nueva Zelanda', PRT: 'Portugal', FJI: 'Fiyi', DOM: 'República Dominicana', SVK: 'Eslovaquia', LBN: 'Líbano', MYS: 'Malasia', AZE: 'Azerbaiyán'};
const pais = (iso) => cat.paises[iso]?.[0] ?? EXTRA[iso] ?? iso;

// Imagen de cabecera y texto de cada familia (grupo del catálogo), en el orden en que se muestran.
const FAMILIAS = [
  ['Aviones', ['arsenal-aviones-occidente.jpg', 'arsenal-aviones-oriente.jpg', 'arsenal-huecos-detalle-aviones.jpg'], 'Cazas, bombarderos y apoyo, con la pintura de cada fuerza aérea.'],
  ['Helicópteros', ['arsenal-aereo.jpg', 'arsenal-aereo-detalle-apache.jpg'], 'Helicópteros de ataque, utilitarios y de carga, con la pintura de cada ejército y las insignias en el botalón.'],
  ['Drones', ['arsenal-aereo-detalle-drones.jpg', 'arsenal-aereo-detalle-rusia.jpg'], 'Drones armados y de vigilancia, municiones merodeadoras y el dron naval Sea Baby.'],
  ['Blindados y carros', ['arsenal-blindados.jpg', 'arsenal-terrestre-paises.jpg', 'arsenal-huecos-detalle-artilleria.jpg'], 'Carros de combate, vehículos de combate de infantería y artillería autopropulsada.'],
  ['Buques', ['arsenal-naval-paises.jpg', 'arsenal-naval-paises-detalle-arleigh-burke-iii.jpg', 'arsenal-huecos-detalle-type45-type26.jpg'], 'Portaaviones, destructores, fragatas y corbetas, con su número de casco y bandera.'],
  ['Submarinos', ['arsenal-naval-paises-detalle-submarinos.jpg'], 'Submarinos nucleares y convencionales.'],
  ['Lanzadores de misiles', ['arsenal-misiles-paises-detalle-tel.jpg', 'arsenal-terrestre-paises-detalle-lanzacohetes.jpg'], 'Lanzadores móviles (TEL) de misiles balísticos y cohetes.'],
  ['Misiles', ['arsenal-misiles-paises.jpg', 'arsenal-misiles-paises-detalle-iran.jpg'], 'Misiles balísticos, de crucero e hipersónicos; vuelan por su ruta orientados al rumbo.'],
  ['Defensa antiaérea', ['arsenal-aereo-detalle-defensa.jpg', 'cupula-de-hierro.jpg'], 'Lanzadores y radares de defensa antiaérea y antimisil.'],
  ['Ejércitos de época: Antigüedad', ['ejercitos-tierra.jpg', 'ejercitos-mar.jpg'], 'Formaciones, carros, elefantes, máquinas y barcos de la Antigüedad; se tiñen con el color del bando. Las formaciones son fragmentos representativos (la nota dice cuántos hombres).'],
  ['Ejércitos de época: Edad Media', ['ejercitos-bandos.jpg'], 'Caballeros, piqueros, arqueros largos, trabuquete, castillo, drakkar y coca; color del bando.'],
  ['Ferrocarriles históricos 1804–1846', ['ferrocarriles-piezas.jpg'], 'Locomotoras, vagones, vías, puentes, viaductos, trincheras y estaciones de 1804–1846, cada una con su periodo y su referencia de museo o Commons.'],
  ['Ferrocarriles históricos 1846–1900', ['ferrocarriles-piezas.jpg', 'ferrocarriles-piezas-1851-2026.jpg'], 'Locomotoras e infraestructura de 1846–1900 (viaducto del Göltzschtal, 1851; Jupiter de Promontory, 1868; Stirling Single, 1870), con periodo y referencia.'],
  ['Ferrocarriles 1900–2026', ['ferrocarriles-piezas-1851-2026.jpg', 'ferrocarriles-piezas-1851-2026-detalle.jpg'], 'Vapor tardío (Mallard), eléctrica (GG1), diésel (EMD F7) y alta velocidad (Shinkansen serie 0, TGV Sud-Est, CR400AF Fuxing), cada una junto a su foto de referencia de Commons, con periodo y fuente.'],
  ['Ejércitos de época: Edad Moderna', ['ejercitos-flechas.jpg'], 'Tercios, mosqueteros, cañón Gribeauval, galeón, navío de línea e infantería napoleónica; color del bando.'],
  ['Estandartes de época', ['ejercitos-estandartes.jpg'], 'SPQR, cuervo vikingo, pendón medieval, cruz de Borgoña y águila napoleónica, como fichas sobre el mapa.'],
  ['Genéricas (color del bando)', ['catalogo-3d.jpg'], 'Piezas de siempre, pintadas con el color del bando; ceden ante una pieza de país con el mismo nombre.'],
  ['Barcos mercantes', ['3d-detalle-petrolero.jpg'], 'Petroleros, portacontenedores y graneleros del tráfico marítimo.'],
  ['Energía e infraestructura', ['civil-energia.jpg'], 'Centrales, renovables, petróleo y gas, redes y puentes.'],
  ['Transporte', ['civil-transporte.jpg'], 'Carretera, ferrocarril, aviación y puertos.'],
  ['Ciudad, tecnología y espacio', ['civil-ciudad.jpg'], 'Ciudad, industria tecnológica, satélites, campo y minería.'],
  ['Objetos técnicos', [], 'Vasija de un PWR Westinghouse de 4 lazos, tarjeta GeForce RTX 2080 y robot humanoide Optimus, con su fuente y su foto de referencia (pestaña Objetos).'],
  ['Estaciones espaciales', [], 'Estación Espacial Internacional con el modelo oficial de NASA (IGOAL), medida contra NASA ±2 %, con licencia y puertos de acoplamiento (docs/ESTACIONES.md).'],
  ['Espacio', ['starship-mision-despegue.jpg', 'starship-mision-captura.jpg'], 'Starship y Super Heavy con su torre de lanzamiento.'],
  ['Espacio: cohetes y plataformas', [], 'Cohetes a escala real con fuente (alto y diámetro ±2 %), plataforma y torre de servicio genéricas; ver docs/INFRAESTRUCTURA-ESPACIAL.md.'],
  ['Kit urbano', ['kit-urbano.jpg'], 'Viviendas por región, calles, puentes, mobiliario, equipamientos y tráfico ligero para escenas a pie de calle.'],
  ['Monumentos de América y Europa', ['monumentos-america-europa.jpg'], 'En su posición real; se encienden con la ciudad 3D.'],
  ['Monumentos de Asia, Oriente Medio, África y Oceanía', ['monumentos-asia-africa.jpg'], 'En su posición real; se encienden con la ciudad 3D.'],
  ['Un icono por ciudad: Asia', ['monumentos-mas-asia.jpg'], 'El monumento más reconocible de ciudades de Asia que no tenían ninguno (castillos, torres, mezquitas, mausoleos); medidas con su fuente e incertidumbre en el código.'],
  ['Un icono por ciudad: Oriente Medio y África', ['monumentos-mas-oriente-africa.jpg'], 'Mezquitas, torres y monumentos de ciudades de Oriente Medio y África; se encienden con la ciudad 3D.'],
  ['Un icono por ciudad: Europa', ['monumentos-mas-europa.jpg'], 'Catedrales, palacios, torres y puentes de capitales y ciudades de Europa; se encienden con la ciudad 3D.'],
  ['Un icono por ciudad: América y Oceanía', ['monumentos-mas-america.jpg'], 'Rascacielos, templos y obras de ciudades de América y Oceanía; se encienden con la ciudad 3D.'],
  ['Un icono por ciudad: las que faltaban', ['monumentos-mas-faltan.jpg'], 'Manila, Jartum, Dakar y Miami: el monumento más reconocible de cada una, en su posición real; se encienden con la ciudad 3D.'],
];

const num = (x) => (Number.isInteger(x) ? String(x) : x.toLocaleString('es-ES', {maximumFractionDigits: 2}));
const medidas = (m) => (m ? m.map(num).join(' × ') : '—');
const celda = (s) => String(s).replaceAll('|', '\\|');
const ancla = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '-'); // como GitHub: conserva las tildes

const grupos = new Map();
for (const p of cat.piezas) grupos.set(p.grupo, [...(grupos.get(p.grupo) ?? []), p]);
const sinFicha = [...grupos.keys()].filter((g) => !FAMILIAS.some(([f]) => f === g));
if (sinFicha.length) throw new Error(`Familias sin cabecera en generar-tabla-catalogo3d.mjs: ${sinFicha.join(', ')}`);

const lineas = [
  '# Catálogo 3D',
  '',
  '<!-- Generado por scripts/generar-tabla-catalogo3d.mjs desde servidor/catalogo3d.json: no editar a mano. -->',
  '',
  `Las **${cat.piezas.length} piezas 3D** de Electric Eye, una tabla por familia. Todas se construyen en el navegador`,
  '(Three.js, sin archivos de modelo) a partir de las medidas públicas de cada clase. **Medidas** es largo × ancho × alto',
  'en metros (en los aviones, largo × envergadura × alto; en los monumentos, la planta y la altura). **Usuarios** son los',
  'países que la usan: al pedirla con un país, sale con su camuflaje, escarapelas y bandera (salvo las piezas sin marcas',
  `nacionales en el original, como varios misiles de crucero o la Cúpula de Hierro, iguales para todos: ${cat.piezas.filter((p) => p.familia === 'militar' && !p.pintura && !p.generica).length} piezas).`,
  '',
  'Todas se han probado una a una en el editor (construcción, tamaño frente a sus metros, pintura por país y giro de',
  'rotores). Última pasada, con las 547 (18-10-2026): [docs/diagnosticos/qa-catalogo-2.md](diagnosticos/qa-catalogo-2.md); la primera, con 427: [qa-catalogo.md](diagnosticos/qa-catalogo.md).',
  '',
  'Se piden en el chat por su nombre, su clave o un sinónimo («Kheibar», «Cúpula de Hierro», «F-35 japonés», «Torre',
  'Eiffel»). Herramientas del MCP: `buscar_modelos_3d` y `anadir_elementos` (ver la [guía de dirección](../servidor/guia-de-direccion.md)).',
  '',
  '| Familia | Piezas |',
  '|---|---:|',
  ...FAMILIAS.filter(([f]) => grupos.has(f)).map(([f]) => `| [${f}](#${ancla(f)}) | ${grupos.get(f).length} |`),
  `| **Total** | **${cat.piezas.length}** |`,
  '',
];

for (const [familia, imagenes, texto] of FAMILIAS) {
  const piezas = grupos.get(familia);
  if (!piezas) continue;
  const monumento = piezas[0].familia === 'monumento';
  lineas.push(`## ${familia}`, '');
  lineas.push(`<p align="center">${imagenes.map((i) => `<img src="img/${i}" alt="${familia}" width="${imagenes.length > 1 ? 49 : 100}%">`).join(' ')}</p>`, '');
  lineas.push(`${texto} ${piezas.length} piezas.`, '');
  if (monumento) {
    lineas.push('| Pieza | Clave | País | Ciudad | Medidas (m) |', '|---|---|---|---|---|');
    for (const p of piezas) lineas.push(`| ${celda(p.nombre)} | \`${p.clave}\` | ${p.origen ? pais(p.origen) : '—'} | ${p.ciudad ?? '—'} | ${medidas(p.metros)} |`);
  } else {
    lineas.push('| Pieza | Clave | País de origen | Usuarios | Medidas (m) |', '|---|---|---|---|---|');
    for (const p of piezas) {
      const usuarios = p.paises.length ? p.paises.map(pais).join(', ') : '—';
      const nota = p.nota ? `<br><sub>${celda(p.nota)}</sub>` : '';
      lineas.push(`| ${celda(p.nombre)}${nota} | \`${p.clave}\` | ${p.origen ? pais(p.origen) : '—'} | ${usuarios} | ${medidas(p.metros)} |`);
    }
  }
  lineas.push('');
}
lineas.push('---', '', 'Medidas sin dato (—): piezas de conjunto (una central, un aeropuerto, un tramo de oleoducto) que se dibujan a',
  'tamaño de mapa y no a escala de una clase concreta.', '');
const md = lineas.join('\n');

if (process.argv.includes('--comprobar')) {
  let antes = '';
  try {
    antes = readFileSync(SALIDA, 'utf8');
  } catch { /* sin copia */ }
  if (antes !== md) {
    console.error('docs/CATALOGO-3D.md no coincide con servidor/catalogo3d.json: ejecuta node scripts/generar-tabla-catalogo3d.mjs');
    process.exit(1);
  }
  console.log(`docs/CATALOGO-3D.md al día: ${cat.piezas.length} piezas.`);
} else {
  writeFileSync(SALIDA, md);
  console.log(`docs/CATALOGO-3D.md: ${cat.piezas.length} piezas en ${grupos.size} familias.`);
}
