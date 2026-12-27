# Octane GP

A 3D racing game with two independent renderers, a browser edition and an Unreal Engine 5.9 native macOS edition. Both use the [shared vehicle source catalog](assets/vehicles/catalog.mjs).

## Browser edition

[Play online](https://xugy99.github.io/silly-race/) (published from `main`), or run locally with Python 3:

```sh
make web
```

Open [the local garage](http://127.0.0.1:8123/). Skip the opening film with any key, then enter the menu and select a car and circuit. Press Enter to configure the race, then Enter again to start. Use `?demo=0` to enter setup directly. Press P for the 3D garage/paint and Esc to return; `?full=0` opens solo practice. Ctrl+C stops the server.

| F1 at Lakeside | Rally cockpit at Alpine |
| --- | --- |
| ![Web McLaren chase view](screenshots/mclaren-lakeside-chase.webp) | ![Web Puma Alpine cockpit](screenshots/puma-alpine-cockpit-telemetry.webp) |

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

`make help` lists both editions' entry points. `make models CAR=golf` exports a portable GLB from the shared authoring source (generated locally). See [shared models](docs/shared-vehicle-assets.md), [native developer guide](native-ue/docs/development.md), [browser launch options](docs/launch-options.md), [documentation](docs/README.md), and [asset credits](docs/asset-credits.md).
