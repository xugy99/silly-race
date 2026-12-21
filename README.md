# Octane GP

Race across the Lakeside GP bridge at sunset in the McLaren F1 Concept, or drift through the snow on Alpine Pass in the Ford Puma Rally1.

**[Play online](https://xugy99.github.io/silly-race/)** · [Play this version locally](#play-locally) · [Game guide](docs/game-guide.md)

<p>
  <img src="screenshots/drive.png" width="49%" alt="McLaren crossing the Lakeside GP bridge at sunset">
  <img src="screenshots/puma-drift.png" width="49%" alt="Puma driver pulling the handbrake on Alpine Pass">
</p>

## Your first lap

The solo garage has two cars and two tracks. Use **A / D** to pick a car and **Q / E** to pick a track. Press **Enter** to start.

- Hold **W** to accelerate. Steer with **A / D** and brake with **S**.
- To drift, turn above **36 km/h** and tap **Space** with drive assist off. In the Puma cockpit, watch the driver pull the red handbrake.
- Press **C** to switch views or **B** to turn drive assist on or off.

The [full garage](docs/game-guide.md#full-garage) lets you choose from **13 vehicles and 9 tracks** and race against **10 rivals**.

## Play locally

You need Python 3 and a browser with WebGL. Run this from the project folder.

```sh
./serve.sh
```

Open the [local garage](http://127.0.0.1:8123/) for McLaren at Lakeside, Simcade Sport, clear daylight, sound and motion blur on. Add URL parameters only to override the defaults.

- [Lakeside GP at dusk, muted](http://127.0.0.1:8123/?time=dusk&mute=1)
- [Puma on Alpine Pass](http://127.0.0.1:8123/?car=puma&track=alpine)
- [All cars and tracks](http://127.0.0.1:8123/?full=1)

Press **Ctrl+C** in the terminal to stop the server.

## Vehicle models

- [F1 2025 McLaren MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34) by **[shunqi](https://sketchfab.com/shunqi)**
- [2021 | Ford Puma Rally1](https://sketchfab.com/3d-models/2021-ford-puma-rally1-b66d0653ceec4a9dbe9e51ef6e0153ce) by **[kevin (ケビン)](https://sketchfab.com/sohyalebret)**

Both models use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Octane GP adjusts their scale, paint and lighting, animates the wheels and cockpit controls, and uses lighter copies in the garage. The game builds the other 11 vehicles in Three.js.

The game code uses the [MIT License](LICENSE). See the [game guide](docs/game-guide.md#local-asset-credits) for texture, scenery and library credits.
