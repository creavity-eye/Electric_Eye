#!/usr/bin/env python3
"""Relieve grabado de Electric Eye: relieve/grabado/{z}/{x}/{y}.webp (niveles 0–6), tinta sepia transparente.

Estilo «Grabado / papel antiguo» (src/estilos.ts): sin datos nuevos, del mismo modelo de elevación que el relieve fijo
(Terrarium de Mapzen/Joerd, AWS Terrain Tiles). Cada nivel se calcula de la elevación de SU nivel, así el trazo
mide lo mismo en pantalla a cualquier zoom, como en una lámina impresa a esa escala.

Cómo se dibuja (los atlas grabados del XIX, Lehmann y sus herederos):
  · Normales (hachures): trazos cortos que bajan por la pendiente, más gruesos cuanto más empinada y más en sombra
    (luz del noroeste). Se orientan con la dirección de máxima pendiente (8 orientaciones mezcladas sin costuras).
  · Filas: los trazos se cortan en bandas de igual altitud (huecos finos que siguen las curvas de nivel).
  · Llanuras sin tinta: el papel queda limpio.

Uso: python3 scripts/generar-grabado.py <carpeta con {z}/x_y.png Terrarium>
"""
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ORIGEN = sys.argv[1] if len(sys.argv) > 1 else '.tmp/dem'
DESTINO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'relieve', 'grabado')
TINTA = (74, 48, 28)
ZMAX = 5
SOLO = [int(a) for a in sys.argv[2:]]  # pruebas: z x y


def elevacion(z, x, y):
    n = 2 ** z
    x %= n
    if y < 0 or y >= n:
        return np.zeros((256, 256), np.float32)
    ruta = os.path.join(ORIGEN, str(z), f'{x}_{y}.png')
    if not os.path.exists(ruta):
        return np.zeros((256, 256), np.float32)
    a = np.asarray(Image.open(ruta).convert('RGB'), np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def grabar(z, x, y):
    # Tesela de 512 px (se muestra a 256 px CSS: trazo fino, como el buril) hecha con la elevación del nivel z+1.
    m = 8
    L = z + 1
    bloque = np.block([[elevacion(L, 2 * x + dx, 2 * y + dy) for dx in (-1, 0, 1, 2)] for dy in (-1, 0, 1, 2)])
    e = bloque[256 - m:768 + m, 256 - m:768 + m]
    if e.max() <= 30:
        return None
    z, x, y = L, 2 * x, 2 * y
    n = 2 ** z
    e = gaussian_filter(e, 1.4)
    filas = (y * 256 - m + np.arange(512 + 2 * m) + 0.5) / (256 * n)
    lat = np.arctan(np.sinh(np.pi * (1 - 2 * filas)))
    px = (40075016.686 / (256 * n)) * np.cos(lat)[:, None]
    # Exageración que crece al alejarse: a escala de continente las cordilleras también tienen que leerse.
    exag = 3.0 * 1.75 ** (ZMAX + 1 - z)
    gy, gx = np.gradient(e)
    gx = gx * exag / px
    gy = gy * exag / px
    pend = np.arctan(np.hypot(gx, gy))
    # Orientación de los trazos con la pendiente suavizada: sin ella los trazos se enroscan como gusanos.
    orient = np.arctan2(gaussian_filter(gy, 5), gaussian_filter(gx, 5))  # sentido de subida
    # Luz del noroeste (arriba a la izquierda en pantalla: y crece hacia abajo).
    lx, ly = -math.cos(math.radians(45)), -math.sin(math.radians(45))
    nx, ny = -np.sin(pend) * np.cos(orient), -np.sin(pend) * np.sin(orient)
    luz = np.cos(pend) * math.cos(math.radians(50)) + (nx * lx + ny * ly) * math.sin(math.radians(50))
    sombra = np.clip(1 - luz / math.cos(math.radians(50)), 0, 1.6) / 1.6
    grados = np.degrees(pend)
    empinado = np.clip((grados - 3) / 22, 0, 1)
    tierra = np.clip(e / 15, 0, 1)
    # Grosor del trazo (fracción del periodo): pendiente y sombra.
    grosor = (0.18 + 0.62 * empinado ** 0.7 * (0.3 + 0.7 * sombra)) * (empinado > 0.03) * tierra
    # Coordenadas globales de píxel: el dibujo casa entre teselas.
    jj, ii = np.meshgrid(x * 256 - m + np.arange(512 + 2 * m), y * 256 - m + np.arange(512 + 2 * m))
    periodo = 4.6
    trazo = np.zeros_like(e)
    peso_t = np.zeros_like(e)
    for k in range(8):
        th = k * math.pi / 8
        # Trazos a lo largo de la pendiente: varían a lo ancho, es decir, a lo largo de la curva de nivel.
        u = -jj * math.sin(th) + ii * math.cos(th)
        onda = 0.5 + 0.5 * np.cos(2 * math.pi * u / periodo)
        w = np.cos(orient - th) ** 2
        w = w ** 6
        trazo += onda * w
        peso_t += w
    trazo /= np.maximum(peso_t, 1e-6)
    tinta = np.clip((trazo - (1 - grosor)) / 0.18 + 0.5, 0, 1) * (grosor > 0.19)
    # Filas cortadas por las curvas de nivel (huecos finos), como las hileras de normales de los grabados.
    paso = 600 * 2 ** ((ZMAX + 1 - z) * 0.55)
    fr = (e / paso) % 1
    tinta *= np.clip((fr - 0.06) / 0.05, 0, 1)
    # Aguada de sombra muy ligera bajo los trazos: da cuerpo a la montaña sin tapar el papel.
    aguada = 0.55 * sombra ** 1.5 * np.clip((grados - 2) / 16, 0, 1) * tierra
    tinta = np.maximum(tinta, aguada)
    tinta = tinta[m:-m, m:-m]
    if tinta.max() < 0.08:
        return None
    a = (tinta * 235).astype(np.uint8)
    rgba = np.dstack([np.full((512, 512), c, np.uint8) for c in TINTA] + [a])
    return rgba


def main():
    total = 0
    zs = [SOLO[0]] if SOLO else range(ZMAX + 1)
    for z in zs:
        carpeta_dem = os.path.join(ORIGEN, str(z))
        teselas = sorted({tuple(map(int, f[:-4].split('_'))) for f in os.listdir(carpeta_dem) if f.endswith('.png')})
        if SOLO:
            teselas = [(SOLO[1], SOLO[2])]
        hechas = 0
        for x, y in teselas:
            t = grabar(z, x, y)
            if t is None:
                continue
            os.makedirs(os.path.join(DESTINO, str(z), str(x)), exist_ok=True)
            ruta = os.path.join(DESTINO, str(z), str(x), f'{y}.webp')
            Image.fromarray(t, 'RGBA').save(ruta, 'WEBP', quality=70, method=4)
            total += os.path.getsize(ruta)
            hechas += 1
        print(f'z{z}: {hechas} teselas, {total / 1e6:.1f} MB', flush=True)


if __name__ == '__main__':
    main()
