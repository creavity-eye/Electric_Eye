"""Juez del PC del usuario (Windows): todo texto de execution/ se lee y escribe en UTF-8 (16-11).

El render 20261116-1220 de la RTX 4050 terminó, pero su juez se cayó al escribir informe.md: en Windows, Python abre los
archivos de texto en cp1252 y «→», «≥» o «ñ» no caben (UnicodeEncodeError en critico_video.py). Aquí, con locale UTF-8,
nunca falla, así que la prueba es estática: ninguna lectura/escritura de texto de execution/ sin encoding explícito, y
scripts/pc/juez-revision.ps1 fuerza PYTHONUTF8=1 por si un módulo nuevo se olvida. Y la dinámica: con el locale en ASCII
(LC_ALL=C, PYTHONUTF8=0, lo que más se parece a cp1252 sin Windows) critico_video escribe su informe con flechas y tildes.
"""
import io, os, pathlib, subprocess, sys, tempfile, tokenize, json

R = pathlib.Path(__file__).resolve().parents[2]
mal = []
for p in sorted((R / 'execution').rglob('*.py')):
    src = p.read_text(encoding='utf-8')
    toks = list(tokenize.generate_tokens(io.StringIO(src).readline))
    for i, t in enumerate(toks):
        if t.type != tokenize.NAME or t.string not in ('read_text', 'write_text', 'open') or i + 1 >= len(toks) or toks[i + 1].string != '(':
            continue
        if t.string == 'open' and toks[i - 1].string == '.':
            continue
        prof, j, modos = 0, i + 1, []
        while True:
            s = toks[j].string
            if s in '([{': prof += 1
            elif s in ')]}':
                prof -= 1
                if prof == 0: break
            if prof == 1 and toks[j].type == tokenize.STRING: modos.append(s.strip('\'"'))
            if prof == 1 and toks[j].string == 'encoding': break
            j += 1
        if toks[j].string == 'encoding':
            continue
        if t.string == 'open' and not any(m in ('w', 'r', 'a', 'w+', 'r+') for m in modos):
            continue
        mal.append(f'{p.relative_to(R)}:{t.start[0]} {t.string}( sin encoding')

ps1 = (R / 'scripts/pc/juez-revision.ps1').read_text(encoding='utf-8')
for nombre in ('juez-revision.ps1', 'render-revision.ps1'):  # PowerShell 5.1 lee un .ps1 sin BOM como ANSI: solo ASCII
    raro = [c for c in (R / 'scripts/pc' / nombre).read_text(encoding='utf-8') if ord(c) > 126]
    if raro:
        mal.append(f'scripts/pc/{nombre} con caracteres no ASCII: {"".join(raro[:5])!r}')
if "PYTHONUTF8 = '1'" not in ps1:
    mal.append("scripts/pc/juez-revision.ps1 no fuerza $env:PYTHONUTF8 = '1'")

# Dinámica: critico_video escribe su informe (con «→» y tildes) con el locale en ASCII.
with tempfile.TemporaryDirectory() as d:
    from PIL import Image
    for k in range(3):
        Image.new('RGB', (96, 54), (40 + 30 * k, 70, 90)).save(f'{d}/t{k}.png')
    (pathlib.Path(d) / 'fotos.json').write_text(json.dumps({'proyecto': 'prueba → ñ', 'fps': 1, 'ancho': 96, 'alto': 54, 'anchoCajas': 54,
        'fotos': [{'archivo': f't{k}.png', 't': k, 'cajas': []} for k in range(3)]}, ensure_ascii=False), encoding='utf-8')
    env = {**os.environ, 'LC_ALL': 'C', 'LANG': 'C', 'PYTHONUTF8': '0', 'PYTHONIOENCODING': 'utf-8'}
    r = subprocess.run([sys.executable, '-c', f'import sys; sys.path.insert(0, {str(R / "execution")!r}); import critico_video; critico_video.main({d!r})'],
                       env=env, capture_output=True, text=True, encoding='utf-8')
    if 'UnicodeEncodeError' in r.stderr or 'UnicodeDecodeError' in r.stderr:
        mal.append('critico_video con el locale en ASCII: ' + r.stderr.strip().splitlines()[-1])
    elif not (pathlib.Path(d) / 'informe.md').exists():
        mal.append('critico_video no escribió informe.md: ' + (r.stderr.strip().splitlines() or ['?'])[-1])

for m in mal:
    print('MAL ', m)
print('TODO BIEN: el juez del PC escribe en UTF-8' if not mal else f'{len(mal)} fallos')
sys.exit(1 if mal else 0)
