# Private assets

The 3D model, textures, wind data and sound recordings are **not** in this repository, and they must not be added to it. `.gitignore` blocks the usual file types.

The build looks for them in `./assets`, or in the folder set by `ZX25R_ASSETS`.

| File | What it is |
| --- | --- |
| `model.bin` | Bike geometry, compressed with meshoptimizer |
| `model.json` | Part list, groups, materials and buffer layout for `model.bin` |
| `engine.flac` | Engine recording used by the sound engine |
| `engine.json` | Analysis of that recording: rpm curve, firing cycles, starter section |
| `pops.bin` | Backfire samples, 16-bit mono at 48 kHz |
| `skid.flac` | Tyre squeal loop, made from a CC0 recording in [USC SSE Library: Vehicles](https://archive.org/details/SSE_Library_VEHICLES) |
| `aero.bin` | Airflow lines and a surface pressure map for five bike angles |
| `aero.json` | Sizes and value ranges for `aero.bin` |
| `tex/*.webp` | Paint, decals, tyres, gauge, studio floor and environment light |

The build stops with a list of missing files when something is not there.

## Before you commit

`dist/` contains a full copy of the assets, so it is ignored as well. Check what you are about to add:

```bash
git status --short
```

Only source code, tests and text files should be listed.
