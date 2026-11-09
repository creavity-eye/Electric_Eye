"""Depresiones de TIERRA bajo el nivel del mar que la batimetría pintaba como mar (09-11: Qattara salía azul).
La máscara de preparar-gebco.py manda al mar todo lo que GEBCO da < −10 m fuera de Natural Earth para no perder islotes,
y eso arrastraba estas cuencas secas. Dentro de cada caja (sin mar dentro, comprobado contra oceano.geojson) lo negativo
pasa a tierra (+2 m). Se aplica a las teselas ya hechas: python3 scripts/gebco-depresiones.py [datos-grandes/gebco]
Fuentes de cotas: Qattara −133 m, Turfán −154 m, Danakil −125 m, Valle de la Muerte −86 m, Chott Melrhir −40 m,
Kati Thanda-Lago Eyre −15 m (cuencas endorreicas, no conectadas al mar)."""
import math, os, sys
import numpy as np
from PIL import Image
DEPRESIONES = {  # lon0, lat0, lon1, lat1
    'Qattara': (25.5, 28.6, 29.8, 30.4), 'Turfán': (88.5, 42.3, 90.5, 43.2), 'Danakil': (40.0, 13.6, 40.6, 14.4),
    'Valle de la Muerte': (-117.3, 35.8, -116.5, 36.7), 'Chott Melrhir': (5.5, 33.6, 7.5, 34.6),
    'Lago Eyre': (136.5, -29.8, 138.5, -27.8),
}
def lon_de(px, n): return px / n * 360 - 180
def lat_de(py, n): return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * py / n))))
def main(dest):
    tocadas = 0
    for z in sorted(int(d) for d in os.listdir(dest) if d.isdigit()):
        n = 256 * 2 ** z
        for nombre, (a, b, c, d) in DEPRESIONES.items():
            x0, x1 = int((a + 180) / 360 * n), int((c + 180) / 360 * n) + 1
            def ypx(lat): return int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n)
            y0, y1 = ypx(d), ypx(b) + 1
            for tx in range(x0 // 256, x1 // 256 + 1):
                for ty in range(y0 // 256, y1 // 256 + 1):
                    p = os.path.join(dest, str(z), str(tx), f'{ty}.png')
                    if not os.path.exists(p): continue
                    im = np.array(Image.open(p).convert('RGB')).astype(np.int64)
                    h = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
                    xs = np.arange(256) + tx * 256; ys = np.arange(256) + ty * 256
                    dentro = ((xs >= x0) & (xs < x1))[None, :] & ((ys >= y0) & (ys < y1))[:, None]
                    m = dentro & (h < 0)
                    if not m.any(): continue
                    v = 2 + 32768
                    im[m] = [v // 256, v % 256, 0]
                    Image.fromarray(im.astype(np.uint8)).save(p); tocadas += 1
    print(f'teselas corregidas: {tocadas}')
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'datos-grandes/gebco')
