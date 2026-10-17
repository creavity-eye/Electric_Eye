// Estado del modo nocturno de un vistazo: la cola (docs/noche/cola.md), cada worktree de agente (rama, commits por
// delante de main, archivos sin commit) y las ramas de respaldo wip/* en GitHub.
// Uso: node scripts/noche/estado.mjs [carpeta de worktrees]   (por defecto /tmp/claude-0)
import {execSync} from 'node:child_process';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

const sh = (c, cwd) => { try { return execSync(c, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim(); } catch { return ''; } };
const base = process.argv[2] ?? '/tmp/claude-0';
const raiz = sh('git rev-parse --show-toplevel', process.cwd());

console.log('== Cola (docs/noche/cola.md): tareas sin terminar');
const cola = readFileSync(join(raiz, 'docs/noche/cola.md'), 'utf8').split('\n').filter((l) => /^\| *`/.test(l) && !/✅/.test(l));
console.log(cola.length ? cola.join('\n') : '(vacía: no queda nada)');

console.log('\n== Worktrees de agentes');
sh('git fetch -q origin main', raiz);
for (const d of existsSync(base) ? readdirSync(base).filter((d) => d.startsWith('wt-')) : []) {
  const wt = join(base, d);
  const rama = sh('git rev-parse --abbrev-ref HEAD', wt);
  if (!rama) continue;
  const delante = sh('git rev-list --count origin/main..HEAD', wt);
  const sucios = sh('git status --porcelain', wt).split('\n').filter((l) => l && !/ (dist|\.tmp|node_modules)\b/.test(l)).length;
  const fusionada = sh(`git merge-base --is-ancestor HEAD origin/main && echo si`, wt) === 'si';
  console.log(`${rama.padEnd(22)} ${fusionada && !sucios ? 'sin trabajo pendiente (todo está en main)' : `${delante} commit(s) por delante, ${sucios} archivo(s) sin commit`}  · ${sh('git log -1 --format=%h\\ %s', wt).slice(0, 70)}`);
}

console.log('\n== Respaldos en GitHub (wip/*)');
console.log(sh('git ls-remote --heads origin "wip/*"', raiz).split('\n').filter(Boolean).map((l) => l.replace(/^(\w{7})\w+\s+refs\/heads\//, '$1 ')).join('\n') || '(ninguno)');
