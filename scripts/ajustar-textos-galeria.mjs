// Regla de los 3 s y textos que no se pisan (27-10): pasa ajustar_lectura (servidor/legibilidad.mjs) a cada proyecto de
// la galería (public/escenarios), de los reels de 90 s (scripts/reel-maestro/proyectos) y de las pruebas de las
// plantillas (scripts/plantillas/proyectos) y lo guarda si queda con menos fallos. Uso: node scripts/ajustar-textos-galeria.mjs [--comprobar]
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {ajustarLectura, sinFallosNuevos} from '../servidor/legibilidad.mjs';
import {tramosDePlanos} from '../servidor/lectura.mjs';

const raiz = resolve(import.meta.dirname, '..');
const {revisarProyecto} = await import('../servidor/mcp.mjs');
const comprobar = process.argv.includes('--comprobar');
let quedan = 0, cambiados = 0;
for (const d of ['public/escenarios', 'scripts/reel-maestro/proyectos', 'scripts/plantillas/proyectos']) {
  const dir = resolve(raiz, d);
  for (const f of readdirSync(dir).filter((x) => /\.(16x9|9x16)\.json$/.test(x))) {
    const ruta = resolve(dir, f);
    const txt = readFileSync(ruta, 'utf8');
    let p = JSON.parse(txt);
    const antes = revisarProyecto(p).length;
    if (!antes) continue;
    for (let k = 0; k < 4; k++) {
      const n0 = revisarProyecto(p).length;
      if (!n0) break;
      const r = ajustarLectura(p, {aceptar: sinFallosNuevos(revisarProyecto, p)});
      const q = {...p, elementos: r.elementos};
      if (revisarProyecto(q).length >= n0) break;
      p = q;
    }
    // Plano demasiado corto para los 3 s de su rótulo (reel de 2,8 s): su corte final se retrasa lo que falta, si el plano
    // siguiente sigue dando ≥ 2,5 s; lo que entraba con ese corte entra con el nuevo.
    for (const e of p.elementos ?? []) {
      if (!Array.isArray(e.en) || !['texto', 'pin', 'columna'].includes(e.tipo)) continue;
      const nom = String(e.texto ?? '').trim();
      const n0 = revisarProyecto(p);
      // Los que ajustar_lectura retiró (oculto) también: mejor alargar su plano que dejarlo vacío.
      if (!nom || !(e.oculto || n0.some((f) => f.includes(`«${nom.slice(0, 40)}`)))) continue;
      const tr = tramosDePlanos(p);
      const i = tr.findIndex((x) => (e.desde ?? 0) >= x.desde - 1e-6 && (e.desde ?? 0) < x.hasta - 1e-6);
      if (i < 0 || i === tr.length - 1) continue;
      const c = tr[i].hasta, falta = Math.round((3.25 - (c - tr[i].desde)) * 100) / 100;
      if (falta <= 0) continue;
      const r2 = (v) => Math.round(v * 100) / 100;
      let q = null;
      if (tr[i + 1].hasta - c - falta >= 2.5) {
      const nc = r2(c + falta);
      q = {...p, camara: (p.camara ?? []).map((k) => (k.t > c - 0.25 && k.t < nc + 1e-6 ? {...k, t: Math.round((k.t + falta) * 100) / 100} : k)),
        elementos: p.elementos.map((y) => (y === e ? {...y, oculto: false, desde: tr[i].desde, hasta: nc, fundido: 0.2}
          : (y.desde ?? 0) >= c - 1e-6 && (y.desde ?? 0) < nc ? {...y, desde: Math.round((nc + 0.05) * 100) / 100,
            ...(y.hasta != null && y.hasta < nc + 3 ? {hasta: Math.round((y.hasta + falta) * 100) / 100} : {})} : y))};
      } else if (i > 0 && tr[i].desde - tr[i - 1].desde - falta >= 2.5) {
        // Si el siguiente no puede ceder, cede el anterior: el corte de entrada se adelanta.
        const a0 = tr[i].desde, na = r2(a0 - falta);
        q = {...p, camara: (p.camara ?? []).map((k) => (k.t > na - 1e-6 && k.t < a0 + 0.05 ? {...k, t: r2(k.t - falta)} : k)),
          elementos: p.elementos.map((y) => (y.oculto && y.tipo === 'texto' && y.desde >= a0 - 1e-6 && y.desde < c ? {...y, oculto: false, desde: na, hasta: c, fundido: 0.2}
            : y === e ? {...y, oculto: false, desde: na, hasta: c, fundido: 0.2}
              : y.hasta != null && y.hasta > na && y.hasta <= a0 + 1e-6 && (y.desde ?? 0) < na ? {...y, hasta: na} : y))};
      }
      if (!q) continue;
      let mejor = revisarProyecto(q).length < n0.length ? q : null;
      // Rótulo libre (texto, no un lugar con pin) en la franja desenfocada del plano alargado: se acerca al centro de la
      // toma (un cuarto, la mitad) hasta que se lee.
      if (e.tipo === 'texto' && !mejor) {
        const k0 = [...q.camara].filter((k) => k.t <= tr[i].desde + 0.3).at(-1);
        for (const f of [0.25, 0.5, 0.75]) {
          if (!k0?.centro) break;
          const en = [0, 1].map((j) => Math.round((e.en[j] + (k0.centro[j] - e.en[j]) * f) * 1000) / 1000);
          const q2 = {...q, elementos: q.elementos.map((y) => (y.id === e.id ? {...y, en} : y))};
          if (revisarProyecto(q2).length < n0.length) { mejor = q2; break; }
        }
      }
      if (mejor) p = mejor;
    }
    // Último recurso: el rótulo del mapa que sigue sin sus 3 s (plano de < 3 s, fuera de cuadro en los de al lado) se
    // retira si así el proyecto queda con menos fallos.
    for (const e of p.elementos ?? []) {
      if (e.oculto || !Array.isArray(e.en) || !['texto', 'pin', 'columna'].includes(e.tipo)) continue;
      const n0 = revisarProyecto(p);
      const nom = String(e.texto ?? '').trim();
      if (!nom || !n0.some((f) => f.includes(`«${nom.slice(0, 40)}`))) continue;
      const q = {...p, elementos: p.elementos.map((y) => (y === e ? {...y, oculto: true} : y))};
      if (revisarProyecto(q).length < n0.length) p = q;
    }
    const despues = revisarProyecto(p);
    if (despues.length < antes && !comprobar) {
      writeFileSync(ruta, JSON.stringify(p, null, /\n( +)"/.exec(txt)?.[1].length ?? 0) + (txt.endsWith('\n') ? '\n' : ''));
      cambiados++;
    }
    if (despues.length) { quedan++; console.log(`${d}/${f}: ${antes} → ${despues.length}\n  ${despues.join('\n  ')}`); }
  }
}
console.log(`${cambiados} proyectos ajustados; ${quedan} con fallos`);
process.exit(0);
