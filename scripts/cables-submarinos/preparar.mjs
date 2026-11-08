// Cables submarinos (TeleGeography Submarine Cable Map) → public/datos/cables-submarinos/.
// Licencia de los datos: CC BY-NC-SA 3.0 (© TeleGeography — submarinecablemap.com). Uso NO comercial, aprobado
// expresamente por el usuario el 08-11-2026. Ver public/datos/cables-submarinos/README.md y docs/CABLES-SUBMARINOS.md.
//
// Entradas:
//   1. cable-geo.json y landing-point-geo.json (copia del 24-05-2026 en el repo MIT bilawalsidhu/gods-eye-view,
//      src/data/local_data/telegeography_submarine_cables/; o de https://www.submarinecablemap.com/api/v3/…).
//   2. La ficha de cada cable (https://www.submarinecablemap.com/api/v3/cable/<id>.json: año de servicio, propietarios,
//      longitud, amarres), en una carpeta de caché (se descarga lo que falte).
// Uso: node scripts/cables-submarinos/preparar.mjs <carpeta con los dos geojson> <carpeta caché de fichas>
// Salida: cables.geojson (líneas) y amarres.geojson (puntos). Coordenadas a 3 decimales (≈ 100 m: invisible a escala de cable).
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const [ORIGEN = '/tmp/claude-0/ext/gods-eye-view/src/data/local_data/telegeography_submarine_cables', CACHE = '/tmp/claude-0/ext/tg-cables'] = process.argv.slice(2);
const SALIDA = 'public/datos/cables-submarinos';
mkdirSync(SALIDA, {recursive: true});
mkdirSync(CACHE, {recursive: true});

const cables = JSON.parse(readFileSync(`${ORIGEN}/cable-geo.json`, 'utf8'));
const amarresGeo = JSON.parse(readFileSync(`${ORIGEN}/landing-point-geo.json`, 'utf8'));

// ── Países: nombre de TeleGeography → ISO-3 (Natural Earth de public/data/paises.geojson + los que se escriben distinto) ──
const ne = JSON.parse(readFileSync('public/data/paises.geojson', 'utf8')).features.map((f) => f.properties);
const ISO = Object.fromEntries(ne.map((p) => [p.nombre_en, p.iso]));
Object.assign(ISO, {
  'Antigua and Barbuda': 'ATG', 'Bonaire, Sint Eustatius and Saba': 'BES', 'British Indian Ocean Territory': 'IOT', 'Cape Verde': 'CPV',
  'Cayman Islands': 'CYM', 'Christmas Island': 'CXR', 'Cocos (Keeling) Islands': 'CCK', 'Congo, Dem. Rep.': 'COD', 'Congo, Rep.': 'COG',
  'Cook Islands': 'COK', 'Dominican Republic': 'DOM', 'Equatorial Guinea': 'GNQ', 'Faroe Islands': 'FRO', 'French Guiana': 'GUF',
  'French Polynesia': 'PYF', 'Guadeloupe': 'GLP', 'Marshall Islands': 'MHL', 'Martinique': 'MTQ', 'Mayotte': 'MYT',
  'Northern Mariana Islands': 'MNP', 'Réunion': 'REU', 'Saint Barthélemy': 'BLM', 'Saint Helena, Ascension and Tristan da Cunha': 'SHN',
  'Saint Kitts and Nevis': 'KNA', 'Saint Martin': 'MAF', 'Saint Pierre and Miquelon': 'SPM', 'Saint Vincent and the Grenadines': 'VCT',
  'Sao Tome and Principe': 'STP', 'Solomon Islands': 'SLB', 'Tokelau': 'TKL', 'Turks and Caicos Islands': 'TCA',
  'Virgin Islands (U.K.)': 'VGB', 'Virgin Islands (U.S.)': 'VIR', 'Wallis and Futuna': 'WLF', 'United States': 'USA',
  'United Kingdom': 'GBR', 'Bosnia and Herzegovina': 'BIH', 'Puerto Rico': 'PRI',
});
// ── Regiones (id estable; nombres ES/EN en src/cables-submarinos.ts) ──
const REG = {
  europa: 'ALB BEL BGR HRV CYP DNK EST FRO FIN FRA DEU GIB GRC GGY ISL IRL IMN ITA JEY LVA LTU MLT MCO NLD NOR POL PRT ROU RUS ESP SWE UKR GBR GEO TUR MNE SVN',
  'america-norte': 'CAN USA MEX BMU GRL SPM',
  caribe: 'AIA ATG ABW BHS BRB BLZ BES CYM CRI CUB CUW DMA DOM GRD GLP GTM HTI HND JAM MTQ MSR NIC PAN PRI BLM KNA LCA MAF VCT SXM TTO TCA VGB VIR SLV',
  'america-sur': 'ARG BRA CHL COL ECU GUF GUY PER SUR URY VEN',
  africa: 'DZA AGO BEN CMR CPV COM COD COG CIV DJI EGY GNQ GAB GMB GHA GIN GNB KEN LBR LBY MDG MRT MUS MYT MAR MOZ NAM NGA REU SHN STP SEN SYC SLE SOM ZAF SDN TZA TGO TUN UGA ERI',
  'oriente-medio': 'BHR IRN IRQ ISR JOR KWT LBN OMN QAT SAU SYR ARE YEM',
  asia: 'BGD IOT BRN KHM CHN IND IDN JPN MYS MDV MMR PAK PHL SGP KOR LKA TWN THA TLS VNM HKG MAC CXR CCK',
  oceania: 'ASM AUS COK FJI PYF GUM KIR MHL FSM NRU NCL NZL NIU MNP PLW PNG WSM SLB TKL TON TUV VUT WLF',
};
const REGION = {};
for (const [r, l] of Object.entries(REG)) for (const i of l.split(' ')) REGION[i] = r;

// ── Fichas de cada cable (caché en disco) ──
const ids = [...new Set(cables.features.map((f) => f.properties.id))];
const ficha = {};
const cola = ids.filter((id) => !existsSync(`${CACHE}/${id}.json`) && !existsSync(`${CACHE}/${id}.json.html`));
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => {
  while (cola.length) {
    const id = cola.shift();
    try {
      const r = await fetch(`https://www.submarinecablemap.com/api/v3/cable/${id}.json`);
      const t = await r.text();
      writeFileSync(`${CACHE}/${id}.json${t.trim().startsWith('{') ? '' : '.html'}`, t);
    } catch {}
  }
}));
for (const id of ids) {
  try {
    ficha[id] = JSON.parse(readFileSync(`${CACHE}/${id}.json`, 'utf8'));
  } catch {}
}

// ── Color por propietario: tono estable a partir del nombre del primer propietario ──
const hsl = (h, s, l) => {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};
const tono = (s) => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 360);
};
const r3 = (x) => Math.round(x * 1000) / 1000;
const redondear = (l) => {
  const out = [];
  for (const [x, y] of l) {
    const q = [r3(x), r3(y)];
    const u = out[out.length - 1];
    if (!u || u[0] !== q[0] || u[1] !== q[1]) out.push(q);
  }
  return out;
};

const anioDe = {};
const cablesDe = {};
const sinPais = new Set();
const feats = [];
for (const f of cables.features) {
  const q = f.properties;
  const fi = ficha[q.id];
  const paises = [...new Set((fi?.landing_points ?? []).map((l) => {
    const i = ISO[l.country];
    if (!i) sinPais.add(l.country);
    return i;
  }).filter(Boolean))].sort();
  const regiones = [...new Set(paises.map((i) => REGION[i]).filter(Boolean))].sort();
  for (const i of paises) if (!REGION[i]) sinPais.add(`región de ${i}`);
  const propietarios = fi?.owners ?? '';
  const primero = propietarios.split(',')[0]?.trim() ?? '';
  const anio = Number.isInteger(fi?.rfs_year) ? fi.rfs_year : null;
  const km = Number(String(fi?.length ?? '').replace(/[^\d.]/g, '')) || null;
  for (const l of fi?.landing_points ?? []) {
    (cablesDe[l.id] ??= new Set()).add(q.id);
    if (anio != null) anioDe[l.id] = Math.min(anioDe[l.id] ?? 9999, anio);
  }
  const lineas = (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map(redondear).filter((l) => l.length > 1);
  if (!lineas.length) continue;
  feats.push({type: 'Feature', properties: {
    id: q.id, nombre: q.name, color: q.color,
    colorProp: primero ? hsl(tono(primero), 0.62, 0.48) : '#7A8590',
    anio, planificado: fi?.is_planned ? 1 : 0, km, propietarios, proveedores: fi?.suppliers ?? '',
    paises: paises.join(','), regiones: regiones.join(','),
    // Etiquetas de filtro (minúsculas, separadas por espacios): países ISO-3 y regiones donde amarra.
    amarre: [...paises, ...regiones].join(' ').toLowerCase(),
    url: `https://www.submarinecablemap.com/submarine-cable/${q.id}`,
    sinFicha: fi ? undefined : 1,
  }, geometry: {type: 'MultiLineString', coordinates: lineas}});
}
const amarres = [];
for (const f of amarresGeo.features) {
  const q = f.properties;
  const m = /^(.*),\s*([^,]+(?:,\s*(?:Dem\. Rep\.|Rep\.))?)$/.exec(q.name);
  // «Muanda, Congo, Dem. Rep.» → ciudad «Muanda», país «Congo, Dem. Rep.»
  let ciudad = q.name;
  let pais = '';
  const c2 = /^(.*?),\s*(Congo, (?:Dem\. )?Rep\.|Saint Helena, Ascension and Tristan da Cunha|Bonaire, Sint Eustatius and Saba)$/.exec(q.name);
  if (c2) [ciudad, pais] = [c2[1], c2[2]];
  else if (m) [ciudad, pais] = [m[1], m[2]];
  const iso = ISO[pais] ?? '';
  const n = cablesDe[q.id]?.size ?? 0;
  if (!n) continue; // amarre sin cable vivo en la lista (cable retirado): no se dibuja
  amarres.push({type: 'Feature', properties: {
    id: q.id, nombre: ciudad.trim(), pais: iso, cables: n, anio: anioDe[q.id] ?? null, tbd: q.is_tbd ? 1 : 0,
    amarre: [iso, REGION[iso]].filter(Boolean).join(' ').toLowerCase(),
  }, geometry: {type: 'Point', coordinates: f.geometry.coordinates.map(r3)}});
}
const fc = (features) => JSON.stringify({type: 'FeatureCollection', features});
writeFileSync(`${SALIDA}/cables.geojson`, fc(feats));
writeFileSync(`${SALIDA}/amarres.geojson`, fc(amarres));
const conAnio = feats.filter((f) => f.properties.anio != null).length;
console.log(`${feats.length} cables (${conAnio} con año, ${feats.filter((f) => f.properties.planificado).length} planificados), ${amarres.length} amarres`);
if (sinPais.size) console.log('Sin ISO/región:', [...sinPais].join(' | '));
