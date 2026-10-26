// Prueba rápida de los subtítulos (K): reglas (≤ 42 caracteres, ≤ 2 líneas, ≥ 1 s, sin solapes) en todos los reels de 90 s
// y plantillas, imán de cortes, inglés, formatos .srt/.vtt y el paso de quemado del lote. Sin navegador. Va en la puerta.
import {readdirSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {aSRT, aVTT, bloquesDeTexto, generarSubtitulos, partirLineas, revisarSubtitulos, subtitularProyecto} from '../servidor/subtitulos.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO ' + m); } };

// 1. Reglas en proyectos reales (con narración y sin ella).
let n = 0;
for (const dir of ['scripts/reel-maestro/proyectos', 'scripts/plantillas/proyectos']) {
  for (const f of readdirSync(join(RAIZ, dir)).filter((f) => f.endsWith('.json'))) {
    const p = JSON.parse(readFileSync(join(RAIZ, dir, f), 'utf8'));
    const cues = generarSubtitulos(p);
    const mal = revisarSubtitulos(cues, p.duracion ?? 60);
    ok(!mal.length, `${f}: ${mal.slice(0, 3).join('; ')}`);
    n += cues.length;
  }
}
ok(n > 100, `pocos subtítulos en la galería (${n})`);

// 2. Texto largo: bloques de ≤ 2 líneas de ≤ 42, sin acabar línea en palabra débil.
const largo = 'Rusia mantiene la presión sobre el frente del Donbás mientras Ucrania refuerza sus defensas en la orilla ' +
  'izquierda del Dniéper, y los dos bandos se preparan para un invierno largo de desgaste.';
const bl = bloquesDeTexto(largo);
ok(bl.every((b) => b.length <= 2 && b.every((l) => l.length <= 42)), 'bloques fuera de medida');
ok(bl.flat().join(' ') === largo, 'se pierde o cambia texto al partir');
ok(!bl.some((b) => b.length === 2 && /\s(de|la|el|y|en)$/.test(b[0])), 'primera línea acaba en palabra débil');
ok(partirLineas('x'.repeat(30) + ' ' + 'y'.repeat(30) + ' ' + 'z'.repeat(30)) === null, 'cabe en 2 líneas algo que no cabe');

// 3. Sincronía con los planos, mínimo 1 s y sin solapes con narración apretada.
const p = {duracion: 12, camara: [{t: 0}, {t: 4.2, corte: true}, {t: 8, corte: true}], elementos: [], narracion: [
  {desde: 0, hasta: 4, texto: largo}, {desde: 4, hasta: 4.3, texto: 'Corto.'}, {desde: 4.25, hasta: 5, texto: 'Se solapa'},
  {desde: 7.85, hasta: 11.9, texto: 'El último tramo acaba casi en el final del vídeo'}]};
const c = generarSubtitulos(p);
ok(!revisarSubtitulos(c, 12).length, 'reglas en narración apretada: ' + revisarSubtitulos(c, 12).join('; '));
ok(c.some((x) => x.desde === 8), 'el borde a 0,15 s del corte de 8 s no se llevó al corte');

// 4. Formatos e idioma.
const srt = aSRT(c), vtt = aVTT(c, 'en');
ok(/^1\n00:00:00,000 --> 00:00:0\d,\d{3}\n/.test(srt), 'cabecera .srt');
ok(vtt.startsWith('WEBVTT\nLanguage: en\n') && /00:00:00\.000 --> /.test(vtt), 'cabecera .vtt');
const en = subtitularProyecto({...p, opciones: {idioma: 'en'}, narracion: [{desde: 0, hasta: 5, texto: 'Russia keeps the pressure on the front of the Donbas while Ukraine digs in.'}]});
ok(en.idioma === 'en' && en.vtt.includes('Language: en'), 'proyecto en inglés sin idioma en');
ok(en.cues.every((x) => !/\s(the|of|and|on)$/.test(x.lineas[0])), 'inglés: línea acaba en palabra débil');

// 5. Paso de quemado (lote y herramienta MCP): deja p.subtitulos; sin quemar, lo quita. Título abajo → arriba.
const q = subtitularProyecto({...p, elementos: [{id: 't', tipo: 'titulo', texto: 'X', posicion: 'abajo', desde: 0, hasta: 3}]}, {quemar: true});
ok(q.proyecto.subtitulos?.quemar && q.proyecto.subtitulos.cues.length === q.cues.length, 'quemar no deja subtitulos en el proyecto');
ok(q.proyecto.subtitulos.cues[0].arriba === true && !q.proyecto.subtitulos.cues.at(-1).arriba, 'no sube con un título abajo');
ok(!subtitularProyecto(q.proyecto).proyecto.subtitulos, 'quemar=false no los quita');
const {encargarLote} = await import('../servidor/render.mjs').catch(() => ({}));
ok(typeof encargarLote === 'function', 'encargarLote no se carga');

console.log(fallos ? `${fallos} fallo(s)` : `subtítulos bien (${n} en la galería)`);
process.exit(fallos ? 1 : 0);
