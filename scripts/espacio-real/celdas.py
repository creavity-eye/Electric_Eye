"""Recorta las celdas de una hoja de contactos 3×3 (o 2×2) en PPM de 160×90 para prueba-espacio-real.mjs --fotogramas.
El rótulo del segundo (arriba a la izquierda) se tapa con el color de la celda para no medirlo.
Uso: python3 -I scripts/espacio-real/celdas.py <hoja.jpg> <carpeta> <segundos,separados,por,comas> [columnas] [filas]
Cada celda se guarda como t-<segundo>.ppm (el segundo del vídeo, para medir el cambio por segundo)."""
import sys
from pathlib import Path
from PIL import Image
hoja, sal = Image.open(sys.argv[1]).convert('RGB'), Path(sys.argv[2])
tiempos = [float(x) for x in sys.argv[3].split(',')]
cols = int(sys.argv[4]) if len(sys.argv) > 4 else 3
filas = int(sys.argv[5]) if len(sys.argv) > 5 else 3
sal.mkdir(parents=True, exist_ok=True)
W, H = hoja.size[0] // cols, hoja.size[1] // filas
for k in range(min(cols * filas, len(tiempos))):
    c = hoja.crop(((k % cols) * W, (k // cols) * H, (k % cols + 1) * W, (k // cols + 1) * H))
    c = c.crop((0, int(H * 0.14), W, H))  # sin el rótulo del segundo
    c.resize((160, 90)).save(sal / f't-{tiempos[k]:07.2f}.ppm')
