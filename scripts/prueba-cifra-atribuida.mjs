#!/usr/bin/env node
// Prueba: toda cifra del registro que es de UN sistema (servidor/datos/cifras-verificadas.json, campo «sistema») lleva su
// nombre en cada texto de pantalla que la enseña, en el idioma de ese texto (23-12, reel «ataque»: «Alcance: ≈ 4–70 km»
// entraba con el lanzador de Arrow 3 y su rótulo en cuadro, y el alcance de la Cúpula de Hierro se leía como el de Arrow 3;
// regla madre: todo verificable con fuentes, y una cifra bien tomada atribuida al sistema equivocado es una cifra falsa).
// Mira los proyectos generados (plantillas, gráficos de cine, reel maestro) con sus traducciones y las cadenas de las
// fuentes que los montan. Sin navegador. Uso: node scripts/prueba-cifra-atribuida.mjs
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const reg = JSON.parse(readFileSync(join(RAIZ, 'servidor/datos/cifras-verificadas.json'), 'utf8'));
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log(`FALLO ${m}`); } };

/** Núcleo numérico de la cifra («4–70» de «Cúpula de Hierro: ≈ 4–70 km»), con el guion de rango en cualquier forma. */
const nucleo = (c) => {
  const resto = c.texto.replace(c.sistema.es, '').replace(c.sistema.en, '');
  const m = /\d[\d  .,]*(?:\s*[–-]\s*\d[\d.,]*)?/.exec(resto);
  return m ? new RegExp(m[0].trim().replace(/[.,]/g, '\\$&').replace(/\s*[–-]\s*/, '\\s*[–-]\\s*').replace(/[  ]/g, '[  ]?')) : null;
};
const conSistema = reg.cifras.filter((c) => c.sistema?.es && c.sistema?.en).map((c) => ({...c, re: nucleo(c)})).filter((c) => c.re);
ok(conSistema.length >= 1, 'el registro no tiene ninguna cifra con «sistema» (la de la Cúpula de Hierro lo lleva)');

/** Fallo si `texto` enseña la cifra sin nombrar su sistema en `idioma` ('es', 'en' o null = cualquiera). */
const revisar = (texto, idioma, donde) => {
  const malos = [];
  for (const c of conSistema) {
    if (!c.re.test(texto)) continue;
    const nombres = idioma ? [c.sistema[idioma]] : [c.sistema.es, c.sistema.en];
    if (!nombres.some((n) => texto.toLowerCase().includes(n.toLowerCase()))) malos.push(`${donde}: «${texto}» enseña ${c.re.source} sin nombrar «${nombres.join('» o «')}»`);
  }
  return malos;
};

// Malo y bueno conocidos: el rótulo antiguo del reel cae; el nuevo, en los dos idiomas, pasa; el de otro idioma, no.
ok(revisar('Alcance: ≈ 4–70 km', 'es', 'malo').length === 1, 'el rótulo antiguo «Alcance: ≈ 4–70 km» no se caza');
ok(revisar('Range: ≈ 4-70 km', 'en', 'malo').length === 1, 'el rótulo antiguo en inglés «Range: ≈ 4-70 km» no se caza');
ok(!revisar('Cúpula de Hierro: ≈ 4–70 km', 'es', 'bueno').length, 'el rótulo con el sistema se da por malo');
ok(!revisar('Iron Dome: ≈ 4–70 km', 'en', 'bueno').length, 'el rótulo en inglés con el sistema se da por malo');
ok(revisar('Cúpula de Hierro: ≈ 4–70 km', 'en', 'mezcla').length === 1, 'un texto inglés con el nombre en español pasa');

// Textos de pantalla de un proyecto: títulos, textos, cifras y pines, con sus traducciones.
const textosDe = (p) => p.elementos.filter((e) => !e.oculto).flatMap((e) => {
  const out = [];
  const idiomaP = p.opciones?.idioma === 'en' ? 'en' : 'es';
  for (const k of ['texto', 'subtitulo', 'etiqueta']) if (typeof e[k] === 'string' && e[k]) out.push([e[k], idiomaP, `${e.tipo} ${e.id}`]);
  for (const [id, tr] of Object.entries(e.traducciones ?? {})) {
    for (const k of ['texto', 'subtitulo', 'etiqueta']) if (typeof tr?.[k] === 'string' && tr[k]) out.push([tr[k], id, `${e.tipo} ${e.id} (${id})`]);
  }
  return out;
});
let vistos = 0;
for (const dir of ['scripts/plantillas/proyectos', 'scripts/cine-graficos/proyectos', 'scripts/reel-maestro/proyectos']) {
  const abs = join(RAIZ, dir);
  if (!existsSync(abs)) continue;
  for (const f of readdirSync(abs).filter((x) => x.endsWith('.json'))) {
    let p;
    try { p = JSON.parse(readFileSync(join(abs, f), 'utf8')); } catch { continue; }
    if (!Array.isArray(p?.elementos)) continue;
    for (const [t, idioma, que] of textosDe(p)) {
      if (conSistema.some((c) => c.re.test(t))) vistos++;
      for (const m of revisar(t, idioma, `${dir}/${f} · ${que}`)) ok(false, m);
    }
  }
}
// Las fuentes que montan esos proyectos (cadenas entre comillas simples): ninguna con la cifra sin su sistema.
for (const f of ['scripts/plantillas/casos.mjs', 'scripts/plantillas/prueba-ingles.mjs', 'scripts/cine-graficos/generar-proyectos.mjs']) {
  const src = readFileSync(join(RAIZ, f), 'utf8');
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
    if (conSistema.some((c) => c.re.test(m[1]))) vistos++;
    for (const x of revisar(m[1], null, f)) ok(false, x);
  }
}
ok(vistos >= 4, `solo ${vistos} textos con la cifra de la Cúpula de Hierro (¿se dejó de mirar el reel «ataque»?)`);
console.log(`${vistos} textos con cifras de un sistema revisados`);
console.log(fallos ? `${fallos} fallos` : 'TODO BIEN');
process.exit(fallos ? 1 : 0);
