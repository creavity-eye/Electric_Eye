// El etalonaje de foto no enfría escenas cálidas (barrido global 11-11: Sahara oliva en hiperreal). Desierto EOX tras la
// gradación (R/B ≈ 1,7): ganancias 1/1. Escena fría (mar, R/B 0,6): se calienta (rojo > 1, azul < 1), como antes.
import {balanceBlanco} from '../src/balance-blanco.ts';
const casos = [['desierto (R/B 1,7)', 1.7, 1, (r, b) => r === 1 && b === 1], ['otoño (R/B 1,3)', 1.3, 1, (r, b) => r === 1 && b === 1],
  ['mar (R/B 0,6)', 0.6, 1, (r, b) => r > 1 && b < 1]];
let mal = 0;
for (const [n, rb, sb, ok] of casos) {
  const [r, b] = balanceBlanco(rb, sb, 0.3);
  const bien = ok(r, b);
  mal += !bien;
  console.log(`${bien ? 'BIEN' : 'MAL '} ${n}: rojo ×${r.toFixed(3)} azul ×${b.toFixed(3)}`);
}
console.log(mal ? `${mal} casos mal` : 'TODO BIEN: el etalonaje no enfría escenas cálidas');
process.exit(mal ? 1 : 0);
