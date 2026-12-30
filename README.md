# Octane GP

A 3D racing game with two independent renderers, a browser edition and an Unreal Engine 5.9 native macOS edition. Both use the [shared vehicle source catalog](assets/vehicles/catalog.mjs).

## Browser edition

**Play online:** [xugy99.github.io/silly-race/](https://xugy99.github.io/silly-race/)

- [Play Cartoon](https://xugy99.github.io/silly-race/?edition=cartoon) · The default game. Choose a pig racer, a road car or a racing bird. Race in daylight with optional items and ten music tracks.
- [Play Simulation](https://xugy99.github.io/silly-race/?edition=simulation) · Race eleven real vehicles with cockpit views, changing weather and driving modes. Press a key to skip the opening movie.
- [Play Modern · Extreme Circuit](https://xugy99.github.io/silly-race/?edition=modern) · Six original fantasy racers, nine cinematic semi-realistic circuits, a live 3D garage, Arcade handling and optional race items.

Choose a car and circuit, configure the event and press Start Race (or Enter). Modern includes a unified garage, expandable circuit list, graphics and driving settings, and password-protected online rooms. No local server is required for the browser game; online rooms connect to a compatible race server.

| Cartoon gameplay | Simulation gameplay |
| --- | --- |
| ![Cartoon gameplay](screenshots/cartoon.jpg) | ![Simulation gameplay](screenshots/simulation.jpg) |

| Modern live garage | Modern gameplay · Cape Zephyr |
| --- | --- |
| ![Modern live garage](screenshots/modern-garage.jpg) | ![Modern gameplay at Cape Zephyr](screenshots/modern-cape.jpg) |

## Unreal Engine edition (Apple Silicon Mac)

Install UE 5.9, Xcode/Metal, Python 3, Node.js and Chrome; see the [native setup guide](native-ue/README.md).

```sh
make native-setup     # first-time assets and editor build
make native-package   # standalone Shipping App
make native-run       # start the App, not Unreal Editor
```

| Mazda6 selection | Golf GTI in Pine Ridge |
| --- | --- |
| ![Native Mazda6 select screen](screenshots/native-mazda6-lakeside.jpg) | ![Native Golf GTI driving](screenshots/native-golf-forest.jpg) |

All pictures show actual game renders. The native edition is under active development.

## Developer quick start

For local browser development, run `make web` with Python 3 installed, then open the local address printed by the server. Stop it with Ctrl+C. See [launch options](docs/launch-options.md) for edition parameters.

`make help` lists both editions' entry points. `make models CAR=golf` exports a portable GLB from the shared authoring source (generated locally). See [shared models](docs/shared-vehicle-assets.md), [native developer guide](native-ue/docs/development.md), [browser launch options](docs/launch-options.md), [documentation](docs/README.md), and [asset credits](docs/asset-credits.md).
