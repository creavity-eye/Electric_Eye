#!/usr/bin/env python3
"""CLAUDE.md es la fuente; AGENTS.md y GEMINI.md son copias idénticas.
Uso: python3 execution/sincronizar_instrucciones.py            -> copia CLAUDE.md a los otros dos
     python3 execution/sincronizar_instrucciones.py --comprobar -> falla (código 1) si alguno difiere"""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FUENTE = RAIZ / "CLAUDE.md"
COPIAS = [RAIZ / "AGENTS.md", RAIZ / "GEMINI.md"]

MARCAS = ("<<<<<<< ", "=======\n", ">>>>>>> ")  # restos de una fusión sin resolver (13-11: pasaron la comprobación)


def marcas_de_fusion(texto: str) -> list[int]:
    """Líneas (1-based) con marcas de conflicto de git al principio de línea."""
    return [i for i, l in enumerate(texto.splitlines(keepends=True), 1) if l.startswith(MARCAS[0]) or l == MARCAS[1] or l.startswith(MARCAS[2])]


def main() -> int:
    texto = FUENTE.read_text(encoding="utf-8")
    lineas = marcas_de_fusion(texto)
    if lineas:
        print(f"MAL: CLAUDE.md tiene marcas de conflicto de fusión en las líneas {lineas}; resuélvelas antes de sincronizar")
        return 1
    if "--comprobar" in sys.argv:
        distintos = [c.name for c in COPIAS if not c.exists() or c.read_text(encoding="utf-8") != texto]
        if distintos:
            print(f"MAL: {', '.join(distintos)} no es igual a CLAUDE.md; ejecuta python3 execution/sincronizar_instrucciones.py")
            return 1
        print("CLAUDE.md, AGENTS.md y GEMINI.md: idénticos")
        return 0
    for c in COPIAS:
        c.write_text(texto, encoding="utf-8")
    print("sincronizados: AGENTS.md, GEMINI.md")
    return 0

if __name__ == "__main__":
    sys.exit(main())
