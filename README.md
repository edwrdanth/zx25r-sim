# ZX-25R Sim

An interactive 3D motorcycle in the browser: start it, rev it, ride it, and take it apart.

[**Try the live demo**](https://zx25rsim-snowden-works.vercel.app)

[![ZX-25R Sim Studio: a green and black ZX-25R in a 3D studio, with the throttle, brake, wheelie, light and explode controls below it](docs/screenshot.png)](https://zx25rsim-snowden-works.vercel.app)

It runs on plain JavaScript and three.js, on desktop and touch screens, with no framework and no server code.

> **Code only.** The 3D model, textures and sound recordings are private and are not in this repository. You can read the code and run the tests, but a full build needs the asset folder described in [docs/ASSETS.md](docs/ASSETS.md).

## What it does

- **Physics:** engine, clutch, six gears, rev limiter, tyre grip, drag, suspension and weight transfer. Wheelies and stoppies come from the forces, so they fail when the speed or the throttle is wrong, and the app tells you why.
- **Engine sound:** a recording is cut into firing cycles and put back together live to follow rpm and load. Starter, idle, limiter and engine braking are included.
- **Backfire:** pops and flames when you close the throttle at high rpm.
- **Burnout:** hold the front brake and open the throttle in first or second gear. The rear tyre breaks loose, heats up, squeals, smokes and leaves rubber on the floor. Let go of the brake and the bike launches.
- **Moving parts:** steering, fork, swingarm, chain, sprockets, levers, pedals, ignition key and a working gauge.
- **Lights:** low and high beam, turn signals, hazards, brake light, and a night studio.
- **Aero view:** airflow lines and surface pressure from a rough wind simulation of the model.
- **Exploded view:** body, chassis, engine, bolts, tyres and cables come apart in order.

The physics and wind figures are estimates, not manufacturer data.

## Run the tests

You need [Node.js](https://nodejs.org) 20 or newer. The tests do not need the assets.

```bash
npm ci
npm test
```

## Build

```bash
npm ci
ZX25R_ASSETS=/path/to/private-assets npm run build
```

| Output | Use |
| --- | --- |
| `dist/zx25r-sim.html` | One file, opens with a double-click |
| `dist/site/` | Folder for any static web host |

Without `ZX25R_ASSETS`, the build looks in `./assets`. `npm run build:dev` gives readable JavaScript.

Both outputs contain the assets, so `dist/` must not be committed.

## Keyboard

| Action | Key | Action | Key |
| --- | --- | --- | --- |
| Ignition | `I` | Turn signals | `Z` `X` |
| Start engine | `Enter` | Hazards | `H` |
| Throttle (hold) | `W` | Headlight | `L` |
| Front brake (hold) | `S` | Night | `N` |
| Rear brake (hold) | `Space` | Backfire on or off | `B` |
| Steer (hold) | `A` `D` | Aero view | `V` |
| Shift down, up | `Q` `E` | Explode | `P` |
| Auto gears | `T` | Camera | `1` to `5` |
| Wheelie (hold) | `F` | Mute | `M` |
| Stoppie (hold) | `G` | Show or hide the guide | `K` |
| Burnout (hold) | `R` | | |

## Code map

| File | Job |
| --- | --- |
| `src/main.js` | App loop, controls, cameras, gauge |
| `src/sim.js` | Physics |
| `src/rig.js` | Turns the physics into part positions |
| `src/model.js` | Loads the bike, materials and lights |
| `src/studio.js`, `src/post.js` | Studio lighting, floor reflection, motion blur, bloom, colour |
| `src/enginecore.js`, `src/audio.js`, `src/sfx.js` | Engine sound and effects |
| `src/backfire.js` | Exhaust flames |
| `src/burnout.js` | Tyre smoke and rubber marks |
| `src/aero.js` | Airflow and pressure view |
| `src/explode.js` | Exploded view |
| `build.mjs` | Build script |
| `test/` | Physics tests |

Comments inside `src/` are in Indonesian.

## License and credits

No open-source license has been chosen yet, so all rights are reserved.

Built with [three.js](https://threejs.org) (MIT), [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT), [esbuild](https://esbuild.github.io) (MIT) and the [Barlow](https://github.com/jpt/barlow) typeface (SIL Open Font License).

Tyre squeal: [USC SSE Library: Vehicles](https://archive.org/details/SSE_Library_VEHICLES) (CC0).

This is an unofficial fan project. It is not affiliated with or endorsed by Kawasaki. Kawasaki, Ninja and ZX-25R are trademarks of their owner.
