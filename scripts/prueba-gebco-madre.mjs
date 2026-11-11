// Batimetría sin huecos (barrido global 11-11: un CUADRADO de otro mar en el Pacífico, junto a las Marquesas, donde faltaba
// una tesela z7 de GEBCO). Con solo la tesela madre z6 en disco y sin red, la z7 debe salir (ampliada de la madre) y con
// las mismas profundidades en su cuarto.
import {mkdirSync, mkdtempSync, copyFileSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const fuente = join(process.env.EE_DATOS_GRANDES || '/tmp/claude-0/datos-grandes', 'gebco', '6', '7', '33.png');
if (!existsSync(fuente)) { console.log(`Sin GEBCO local (${fuente}): prueba omitida`); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), 'gebco-'));
mkdirSync(join(dir, 'gebco', '6', '7'), {recursive: true});
copyFileSync(fuente, join(dir, 'gebco', '6', '7', '33.png'));
process.env.EE_DATOS_GRANDES = dir;
process.env.EE_HIPERREAL_SIN_RED = '1';
const {teselaGebco, leerPng} = await import('../servidor/gebco-teselas.mjs');
const hija = await teselaGebco(7, 14, 67);
const madre = leerPng(await teselaGebco(6, 7, 33));
let ok = Boolean(hija);
if (ok) {
  const h = leerPng(hija);
  const el = (p, i) => p.rgb[i * 3] * 256 + p.rgb[i * 3 + 1] + p.rgb[i * 3 + 2] / 256 - 32768;
  // Píxel (100, 100) de la hija = píxel (50, 128 + 50) de la madre (cuarto inferior izquierdo: x par, y impar).
  ok = Math.abs(el(h, 100 * h.w + 100) - el(madre, (128 + 50) * madre.w + 50)) < 1;
}
console.log(ok ? 'TODO BIEN: la tesela que falta sale de su madre (sin cuadrados en el mar)' : 'MAL: tesela de batimetría ausente (cuadrado en el mar)');
process.exit(ok ? 0 : 1);
