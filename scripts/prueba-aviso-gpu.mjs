// Aviso de GPU: clasifica el renderer WebGL y avisa (ES/EN) si el navegador no usa la tarjeta dedicada.
// Uso: node --experimental-strip-types --no-warnings scripts/prueba-aviso-gpu.mjs
import {build} from 'esbuild';
const r = await build({entryPoints: ['src/aviso-gpu.ts'], bundle: true, format: 'esm', write: false, logLevel: 'error', platform: 'neutral'});
const m = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
let mal = 0;
const ok = (c, txt) => { if (!c) { mal++; console.log('MAL:', txt); } };
const casos = [
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)', 'dedicada'],
  ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrada'],
  ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'integrada'],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'cpu'],
  ['ANGLE (AMD, AMD Radeon RX 7600 Direct3D11)', 'dedicada'],
  ['', 'desconocida'],
];
for (const [n, c] of casos) ok(m.claseGpu(n) === c, `${n} → ${m.claseGpu(n)} (esperaba ${c})`);
const es = m.textoAvisoGpu('integrada', 'Intel', false), en = m.textoAvisoGpu('integrada', 'Intel', true);
ok(/Alto rendimiento/.test(es) && !/High performance/.test(es), 'aviso ES en español');
ok(/High performance/.test(en) && !/Alto rendimiento|navegador/.test(en), 'aviso EN en inglés');
console.log(mal ? `${mal} fallo(s)` : 'TODO BIEN: aviso de GPU');
process.exit(mal ? 1 : 0);
