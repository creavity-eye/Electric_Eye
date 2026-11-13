#!/usr/bin/env python3
"""Color del cuerpo del agua por región (12-11, 2.ª vuelta del mar): el agua viva (src/agua-viva.ts) usaba un mismo verde
turbio de plataforma en todo el mundo, medido en el golfo de Urabá, y Marsella salía verde oliva. Aquí se toma de la
MISMA foto del estilo Hiperreal (Sentinel-2 cloudless 2016 de EOX, CC BY 4.0) a baja frecuencia: solo los píxeles de mar
(máscara de la batimetría GEBCO local, fondo ≤ −3 m), promediados a ~10 km por píxel, con la tierra rellena desde el
agua de alrededor (empuje-tirón) y un suavizado: el Mediterráneo sale azul claro, Urabá verde turbio, el Pacífico azul
marino. Salida: public/data/agua-color.jpg, Web Mercator de 4096 × 4096 (z4 × 256 px), la que lee agua-viva.

Entradas: teselas GEBCO Terrarium z5 locales ($EE_DATOS_GRANDES/gebco/5, scripts/preparar-gebco.py) y la red de EOX
(z4 todas; z5 solo las de costa). Caché de descargas en $EE_DATOS_GRANDES/agua-color/. Uso:
  python3 execution/preparar_agua_color.py [--sin-red]"""
import io, os, sys, concurrent.futures as cf, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

R = Path(__file__).resolve().parents[1]
DG = Path(os.environ.get('EE_DATOS_GRANDES') or '/tmp/claude-0/datos-grandes')
GEBCO = DG / 'gebco'
CACHE = DG / 'agua-color'
URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
SAL = R / 'public' / 'data' / 'agua-color.jpg'
N = 4096                                   # z4 × 256
SIN_RED = '--sin-red' in sys.argv


def eox(z, x, y):
    f = CACHE / str(z) / str(x) / f'{y}.jpg'
    if not f.exists():
        if SIN_RED:
            return None
        f.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(URL.format(z=z, x=x, y=y), headers={'User-Agent': 'ElectricEye-agua-color/1.0'})
        for _ in range(3):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    f.write_bytes(r.read())
                break
            except Exception:  # noqa: BLE001
                continue
        else:
            return None
    return np.asarray(Image.open(f).convert('RGB'), dtype=np.float32)


def prof(z, x, y):
    f = GEBCO / str(z) / str(x) / f'{y}.png'
    if not f.exists():
        return None
    a = np.asarray(Image.open(f).convert('RGB'), dtype=np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def main():
    # 1) Máscara de mar a z5 (8192²) y qué teselas z5 son de costa, de mar entero o de tierra.
    suma = np.zeros((N, N, 3), np.float64)
    peso = np.zeros((N, N), np.float64)
    tareas = []
    # 13-11 («mar claro»): en la costa, la foto a z5 (~4,9 km/px) mezcla la tierra en el agua de su píxel y el relleno
    # suavizado la arrastraba mar adentro: el golfo de Marsella salía (28, 37, 46), R/B 0,61, gris pizarra, cuando el
    # Sentinel-2 del mismo mar a z9–z11 da (8–24, 23–44, 46–77), R/B 0,20–0,31, azul intenso. Ahora las teselas z5 de
    # costa se leen a z7 (~1,2 km/px, la foto a z7 tiene el mismo color que a z9–z11 en mar abierto: medido) con la
    # máscara GEBCO z7 erosionada 1 px: solo agua sin tierra mezclada, y el agua turbia de verdad de la orilla (pluma del
    # Atrato en Urabá) se conserva.
    from scipy import ndimage as ndi
    for x in range(32):
        for y in range(32):
            h = prof(5, x, y)
            if h is None:
                continue
            mar = h <= -3
            fr = mar.mean()
            if fr == 0:
                continue
            tareas.append((x, y, mar, fr))
    print(f'{len(tareas)} teselas z5 con mar')

    def costa7(x, y):
        """Suma y peso a 128² de una tesela z5 de costa leída por sus 16 teselas z7 (agua a ≥ 1 px z7 de la tierra)."""
        s = np.zeros((128, 128, 3)); w = np.zeros((128, 128))
        hubo = False
        for j in range(4):
            for i in range(4):
                x7, y7 = x * 4 + i, y * 4 + j
                h = prof(7, x7, y7)
                if h is None:
                    continue
                m = ndi.binary_erosion(h <= -3, structure=np.ones((3, 3), bool), iterations=1, border_value=1)
                if not m.any():
                    continue
                img = eox(7, x7, y7)
                if img is None:
                    return None
                hubo = True
                mm = m.astype(np.float64)
                s[j * 32:(j + 1) * 32, i * 32:(i + 1) * 32] = (img * mm[..., None]).reshape(32, 8, 32, 8, 3).sum(axis=(1, 3)) / 16
                w[j * 32:(j + 1) * 32, i * 32:(i + 1) * 32] = mm.reshape(32, 8, 32, 8).sum(axis=(1, 3)) / 16
        return (s, w) if hubo else None

    def una(t):
        x, y, mar, fr = t
        if fr < 0.98:
            r = costa7(x, y)
            if r is not None:
                return (x, y) + r
        img = eox(5, x, y) if fr < 0.98 else None
        if img is None:  # mar entero (o sin red): la z4 que la contiene, ampliada
            p = eox(4, x >> 1, y >> 1)
            if p is None:
                return None
            ox, oy = (x & 1) * 128, (y & 1) * 128
            img = np.asarray(Image.fromarray(p[oy:oy + 128, ox:ox + 128].astype(np.uint8)).resize((256, 256), Image.BILINEAR), np.float32)
        m = mar.astype(np.float64)
        # A 128² (cada píxel de salida = 2×2 de z5), ponderado por el mar.
        s = (img * m[..., None]).reshape(128, 2, 128, 2, 3).sum(axis=(1, 3))
        w = m.reshape(128, 2, 128, 2).sum(axis=(1, 3))
        return x, y, s, w

    with cf.ThreadPoolExecutor(16) as ex:
        for i, r in enumerate(ex.map(una, tareas)):
            if r is None:
                continue
            x, y, s, w = r
            suma[y * 128:(y + 1) * 128, x * 128:(x + 1) * 128] += s
            peso[y * 128:(y + 1) * 128, x * 128:(x + 1) * 128] += w
            if i % 100 == 0:
                print(f'  {i}/{len(tareas)}', flush=True)
    # 2) Solo píxeles con ≥ 1 de 4 muestras de mar limpias (a z7 ya sin tierra mezclada; a z5, la mitad del píxel).
    ok = peso >= 1
    col = np.zeros((N, N, 3), np.float32)
    col[ok] = (suma[ok] / peso[ok][:, None]).astype(np.float32)
    # 3) Relleno empuje-tirón: la tierra toma el color del agua de alrededor (sin bordes; sigue siendo continuo).
    def empujar(c, w):
        if c.shape[0] <= 2:
            return c
        h2, w2 = c.shape[0] // 2, c.shape[1] // 2
        cw = (c * w[..., None]).reshape(h2, 2, w2, 2, 3).sum(axis=(1, 3))
        ww = w.reshape(h2, 2, w2, 2).sum(axis=(1, 3))
        cc = np.where(ww[..., None] > 0, cw / np.maximum(ww, 1e-9)[..., None], 0)
        gruesa = empujar(cc, (ww > 0).astype(np.float32))
        # Ampliación bilineal (no por bloques: el relleno de la tierra llega a la orilla sin escalones).
        from scipy import ndimage as nd
        arriba = np.stack([nd.zoom(gruesa[..., k], 2, order=1, mode='nearest', grid_mode=True) for k in range(3)], -1)
        return np.where(w[..., None] > 0, c, arriba)
    col = empujar(col, ok.astype(np.float32))
    # 4) Suavizado (σ ≈ 1,5 px ≈ 15 km): baja frecuencia, sin las costuras de las teselas de la foto.
    from scipy import ndimage
    for k in range(3):
        col[..., k] = ndimage.gaussian_filter(col[..., k], 1.5, mode='nearest')
    # Hielo, brillo del sol o bajos blancos de la foto no son color del agua: luminancia (gris de 0–255) hasta 95.
    lum = col @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    col *= np.minimum(1.0, 95.0 / np.maximum(lum, 1e-3))[..., None]
    SAL.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(SAL, quality=88, optimize=True)
    print(f'{SAL} · {SAL.stat().st_size / 1e6:.1f} MB')
    # Muestras de control (lon, lat).
    import math
    for nom, lon, lat in (('Urabá', -76.85, 8.4), ('Marsella', 5.30, 43.20), ('Golfo de León', 4.6, 42.4), ('Mallorca', 3.3, 39.3),
                          ('Mar del Norte', 3.5, 52.5), ('San Andrés', -81.7, 12.3), ('Dubái', 55.1, 25.2), ('Pacífico', -140, -10)):
        px = int((lon + 180) / 360 * N)
        py = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)
        print(nom, col[py, px].round(0))


if __name__ == '__main__':
    main()
