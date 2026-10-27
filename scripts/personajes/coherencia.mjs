// Años de los personajes coherentes (lo comprueba scripts/prueba-video-idiomas.mjs). Wikidata deja a veces un cargo sin
// fecha de fin (Tesfaye Dinka, primer ministro de Etiopía en 1991, «desde 1991» aunque murió en 2016) o una fecha de
// nacimiento imposible (Hailu Yimenu, «nacido en 2000» y primer ministro en 1989). Una tarjeta con «desde» dice que sigue
// en el cargo hoy: solo puede llevarlo quien vive y no tiene sucesor en ese cargo. Reglas, sin inventar fechas:
//   1. Nacimiento posterior a su primer cargo: dato roto, se quita (la tarjeta no lo usa).
//   2. Muerto: el cargo sin fin, o con fin después de la muerte, acaba como muy tarde el año de su muerte…
//   3. …y un cargo sin fin acaba el año en que lo ocupa el siguiente (mismo cargo y mismo Estado).
// Uso: node scripts/personajes/coherencia.mjs [public/data/personajes.json]  (también lo llama catalogo.mjs)
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Fechas de cargo que Wikidata no tiene (o que cambió después de generar el catálogo), con su fuente (no se deducen: se comprueban uno a uno).
export const CORRECCIONES = {
  // Tesfaye Dinka, primer ministro interino de Etiopía del 26 de abril al 6 de junio de 1991 (en.wikipedia.org/wiki/Tesfaye_Dinka).
  // Vitold Fokin: Wikidata (revisado el 27-10-2026) da 1991–1992 como primer ministro de Ucrania; el catálogo traía 1990.
  Q927993: [{cargo: 'Primer ministro de Ucrania', desde: 1990, nuevoDesde: 1991, hasta: 1992, fuente: 'wikidata.org/wiki/Q927993'}],
  Q335738: [{cargo: 'Primer ministro de Etiopía', desde: 1991, hasta: 1991, fuente: 'en.wikipedia.org/wiki/Tesfaye_Dinka'}],
};

export const coherenciaAnios = (personas) => {
  const cambios = [];
  const porCargo = new Map();
  for (const x of personas) for (const c of x.cargos) {
    const k = `${c.cargo}|${c.estado}`;
    if (!porCargo.has(k)) porCargo.set(k, []);
    porCargo.get(k).push({c, x});
  }
  for (const x of personas) {
    const primero = Math.min(...x.cargos.map((c) => c.desde ?? c.hasta ?? Infinity));
    if (x.nace != null && x.nace > primero) {
      cambios.push(`${x.nombre}: nace ${x.nace} después de su primer cargo (${primero}): se quita`);
      x.nace = null;
    }
    for (const c of x.cargos) {
      const fijo = CORRECCIONES[x.qid]?.find((k) => k.cargo === c.cargo && k.desde === c.desde);
      if (fijo) {
        const d = fijo.nuevoDesde ?? c.desde;
        if (c.hasta !== fijo.hasta || d !== c.desde) cambios.push(`${x.nombre}: ${c.cargo} ${c.desde}–${c.hasta ?? 'hoy'} → ${d}–${fijo.hasta} (${fijo.fuente})`);
        c.desde = d;
        c.hasta = fijo.hasta;
        continue;
      }
      const topes = [];
      if (x.muere != null && (c.hasta == null || c.hasta > x.muere)) topes.push([x.muere, 'muere']);
      if (c.hasta == null && c.desde != null) {
        const luego = porCargo.get(`${c.cargo}|${c.estado}`).filter((o) => o.x.qid !== x.qid && o.c.desde != null && o.c.desde > c.desde)
          .sort((a, b) => a.c.desde - b.c.desde)[0];
        if (luego) topes.push([luego.c.desde, `lo sucede ${luego.x.nombre}`]);
      }
      if (topes.length) {
        const [h, por] = topes.sort((a, b) => a[0] - b[0])[0];
        cambios.push(`${x.nombre}: ${c.cargo} ${c.desde ?? '?'}–${c.hasta ?? 'hoy'} → ${c.desde ?? '?'}–${h} (${por})`);
        c.hasta = h;
      }
    }
  }
  return cambios;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = process.argv[2] ?? 'public/data/personajes.json';
  const d = JSON.parse(readFileSync(f, 'utf8'));
  const cambios = coherenciaAnios(d.personas);
  writeFileSync(f, JSON.stringify(d));
  console.log(`${cambios.length} correcciones:\n  ${cambios.join('\n  ')}`);
}
