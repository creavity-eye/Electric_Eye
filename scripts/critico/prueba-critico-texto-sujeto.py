#!/usr/bin/env python3
"""Crítico de vídeo (execution/critico_video.py), criterio TEXTO frente al SUJETO y entre placas (14-11).
Queja del usuario (reel Necoclí → ISS, 9:16 en inglés, t3,3): la cifra «397 ft · Starship height» caía pegada al título
y ENCIMA del cohete y la torre, y el crítico daba «TODO BIEN» (no miraba los sujetos ni el aire entre placas).
Casos reales (scripts/critico/casos/texto-sujeto-916, t3,0 con las cajas del motor):
  antes/    la cifra en el centro, sobre el vehículo y la torre → TEXTO alta «tapa …» y media «pegado a …»;
  despues/  la cifra colocada por colocarEnZonaSegura con los sujetos como obstáculo (src/reel.ts) → sin esos hallazgos.
Y (29-11, 16:9 t63–66, scripts/critico/casos/texto-sujeto-iss): «PASO 7 · ACOPLAMIENTO» sobre los paneles de la ISS. La caja
de la ISS (anotarSujeto de la vista espacial) es tan grande que el título solo cubría el 6 % de ELLA: se mide también el
% del título sobre un sujeto grande (≥ 4 × el texto).
  antes/    t64 con el título donde lo pintaba el render del PC (y 0,27–0,41) y la ISS del encuadre de antes → TEXTO alta;
  despues/  t64 del juez local con el encuadre nuevo (la ISS bajo el título) → sin TEXTO.
Uso en la puerta: python3 scripts/critico/prueba-critico-texto-sujeto.py"""
import shutil, subprocess, sys, tempfile
from pathlib import Path

R = Path(__file__).resolve().parents[2]
CASOS = R / 'scripts' / 'critico' / 'casos' / 'texto-sujeto-916'


def criticar(caso, casos=CASOS):
    with tempfile.TemporaryDirectory() as d:
        for f in (casos / caso).iterdir():
            shutil.copy(f, d)
        subprocess.run([sys.executable, str(R / 'execution' / 'critico_video.py'), d], capture_output=True, text=True)
        return (Path(d) / 'informe.md').read_text()


fallos = 0
antes, despues = criticar('antes'), criticar('despues')
def lineas(inf, gravedad, clave):
    return [l for l in inf.splitlines() if f'| {gravedad} | TEXTO |' in l and clave in l]
if not lineas(antes, 'alta', 'tapa'):
    print('MAL: antes, la cifra sobre el cohete y la torre no da TEXTO alta «tapa»'); fallos += 1
if not lineas(antes, 'media', 'pegado'):
    print('MAL: antes, la cifra pegada al título no da TEXTO media «pegado»'); fallos += 1
if lineas(despues, 'alta', 'tapa') or lineas(despues, 'media', 'pegado'):
    print('MAL: después sigue habiendo texto sobre el sujeto o pegado:', lineas(despues, 'alta', 'tapa') + lineas(despues, 'media', 'pegado')); fallos += 1
ISS = R / 'scripts' / 'critico' / 'casos' / 'texto-sujeto-iss'
iss_antes, iss_despues = criticar('antes', ISS), criticar('despues', ISS)
if not lineas(iss_antes, 'alta', 'encima de iss'):
    print('MAL: antes, «PASO 7» sobre los paneles de la ISS no da TEXTO alta'); fallos += 1
if lineas(iss_despues, 'alta', 'iss'):
    print('MAL: después sigue el título sobre la ISS:', lineas(iss_despues, 'alta', 'iss')); fallos += 1
if fallos:
    sys.exit(1)
print('Crítico TEXTO: el texto que tapa el cohete, la torre o la ISS y las placas pegadas se cazan; el arreglo pasa')
