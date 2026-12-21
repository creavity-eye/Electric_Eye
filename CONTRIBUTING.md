# Contributing to Electric Eye

**English** · [Español](CONTRIBUTING.es.md)

Thanks for wanting to make Electric Eye better. Bug reports, ideas, map styles, 3D pieces, data sources and
translations are all welcome. The rules are few.

## Set up

```bash
git clone --depth 1 https://github.com/creavity-eye/Electric_Eye.git
cd Electric_Eye
npm install
npm run dev        # editor with hot reload (http://127.0.0.1:5173)
npm run iniciar    # full app: built editor, bridge, chat and background render (http://127.0.0.1:5174)
```

Requirements: Node.js 20+, Chrome or Edge. Python 3 for the image-quality tools in `execution/`.

## Good first contributions

- **Translations**: every on-screen text exists in Spanish and English; spotting a wrong or missing English string is a
  great first PR.
- **Data with a source**: a front line, a railway, a battle site or a figure, always with an open licence (see
  [docs/CREDITOS.md](docs/CREDITOS.md)).
- **3D pieces**: a vehicle, ship or landmark built from public measurements in `src/catalogo3d.ts`
  (then run `npm run miniaturas-objetos`).
- **Real references**: a photo or video of how something really looks (rocket plume, city at night, sea from orbit)
  that a test can measure against.

## Before opening a pull request

1. `npm run build` with no errors. It compiles TypeScript and rebuilds `dist/`, which is versioned because users run
   the built editor.
2. **Visual check**: any change to the map is checked with a frame (`vista_previa` from the chat, or **Capture PNG**)
   and, if it affects motion, with a short video passed through quality control:
   `python3 scripts/analizar-video.py video.mp4 --hoja sheet.png`.
3. Compare with a **real reference** (photo, satellite image, printed map or footage), not just with the previous
   version. Every visual rule in the project is backed by a test that compares against real references.
4. If you change how Claude should direct, update `servidor/guia-de-direccion.md`: it is what the chat reads.
5. The full quality gate is `node scripts/noche/verificar.mjs` (long; maintainers run it before merging).

## Code style

- Identifiers, comments and texts are in Spanish, like the rest of the code base. English is fine in issues and PRs.
- Comments explain **why**, not what.
- No invented data: figures, borders and names come from sources with a compatible licence
  ([docs/CREDITOS.md](docs/CREDITOS.md)).

## Reporting a problem

Open an issue with the **Bug report** template and attach, if you can, the video or PNG and the project file
(`salidas/proyectos/*.mapa.json`). With the project the exact frame can be reproduced
([docs/REPRODUCIBILIDAD.md](docs/REPRODUCIBILIDAD.md)).

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE) and that you follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
