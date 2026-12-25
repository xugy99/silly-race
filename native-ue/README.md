# Octane GP — native macOS build

The full game in Unreal Engine 5.9: 9 circuits, 13 cars, Fun (arcade) and Simcade
driving. The browser game in the repository root stays as it is.

## Set up and play

You need an Apple Silicon Mac, Unreal Engine 5.9, Xcode, Python 3, Node.js 22,
Google Chrome and about 60 GB of free disk space. If `xcrun -f metallib` fails, run
`xcodebuild -downloadComponent MetalToolchain` first.

```sh
cd native-ue
bash Tools/setup-mac.sh     # builds circuits, cars, code and Unreal assets
bash Tools/run-mac.sh       # plays the game
bash Tools/package-mac.sh   # makes a stand-alone app in Builds/
```

The stand-alone app is signed for this Mac only. macOS keeps its settings and best laps in
`~/Library/Containers/com.YourCompany.OctaneNative`.

Six cars come from the web game. The sibling `silly-race` main checkout is detected automatically when this branch lacks the latest web models. For a different checkout, set
`WEB_GAME` to one that has them: `WEB_GAME=~/src/silly-race bash Tools/setup-mac.sh`.

The first setup takes long. Files that did not change are reused later. Set `UE_ROOT`
if Unreal is not in `/Users/Shared/Epic Games/UE_5.9`. Generated assets are not in Git.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Drive | WASD or arrow keys | Triggers and left stick |
| Camera | C | Y |
| Drift (Fun) or handbrake (Simcade) | Space | A |
| Use the item / the car's power (Fun) | F / E | B / X |
| Straight-line wings (Simcade, open-wheel cars) | F | RB |
| Back on the road | R | View (also X in Simcade) |
| Compact or detailed telemetry | T / Y | D-pad up / down |
| Self driving | B | — |
| Pause | Esc or P | Menu |

The hint line at the bottom of each menu shows its keys. Menus also work with a mouse:
click to choose, right-click to go back.

## Options

Everything that was a URL flag in the browser game is now in the menus: driving mode,
laps, grid, rivals, items, time of day, weather, car setup, camera, motion smoothing, camera shake, mirrors, telemetry,
units, sound, graphics, window or full screen, and the opening film. Your choices are saved.

The car page also offers ten paints. Press up or down, or click a colour. Each car keeps
its own choice. The Mazda6 and the 2009 Polo stay in their real colour.

The opening film plays at launch and again when a menu is left alone for a minute. It is
a real race on the chosen circuit. Any key skips it. Live mirrors work in the cockpit view.
Cars without a mirror inside the cabin also show a strip at the top of the screen. An orange
bar in it warns of a car beside you.

C / gamepad Y cycles Cockpit, Chase, and Close (McLaren, road Polo, and rally cars; other cars have two views). Chase follows road travel instead of inheriting vehicle roll and pitch. Motion smoothing and camera shake use the browser game’s per-car Simcade settings (0–100, default 55/65). Use `-view=Close -motion-smooth=75 -camera-shake=10` for a test run. None of these settings changes the driving physics.

Any option can also be given at the start, for tests. It then counts for this launch only:

```sh
bash Tools/run-mac.sh -track=cape -car=ferrari -mode=Pro -time=Dusk -graphics=Maximum
```

The full list is one table in `Source/OctaneNative/OctaneSettings.cpp`.

## How it is built

[Content guide](docs/content-guide.md) explains how circuits, cars and props are made.

| Folder | What it holds |
| --- | --- |
| `Source/OctaneNative/Simcade/` | Physics engine, a C++ port of the web Simcade engine. No Unreal types. |
| `Source/OctaneNative/Race/` | Fun driving model, rivals, items and race rules. No Unreal types. |
| `Source/OctaneNative/UI/` | Menus, HUD and telemetry, drawn as vectors. |
| `Source/OctaneNative/` | Cars, race flow, effects, sound and checks. |
| `Tools/tracks/`, `Tools/cars/`, `Tools/props/` | One module per circuit, car and prop set. |
| `Tools/ue.py` | The only way to start Unreal for builds, imports and captures. |

## Tests

```sh
python3 Tests/test_assets.py         # baked circuits, planting and car rigs
node --test Tests/*_parity.mjs       # physics and race rules against the web game
python3 Tests/circuits.py            # self-driven laps with every car on every circuit
python3 Tests/test_sound.py          # loops, pitch and levels; needs node Tools/make_sounds.mjs
python3 Tools/ue.py shoot OUT --check stills --track lake --car mclaren
python3 Tools/ue.py shoot OUT --check drive  --track lake --car mclaren
```

`shoot` runs the real game without sound or a visible window and saves screenshots in
an empty folder `OUT`. It stops if a window appears or takes the focus. `drive` runs a
full lap and reports lap time, barrier contacts and frame times. Other checks are `car`,
`race` (all laps, then the results page), `tour` (menus), `items` and `film`.

Sources and licences are in the [asset credits](../docs/asset-credits.md) and
[docs/credits](docs/credits/).

### Camera checks

Run `node --test Tests/camera_parity.mjs` against the web checkout (override with `OCTANE_WEB`). To capture the three views with zero and ±30° drift in the real renderer without showing a window: `python3 Tools/ue.py shoot /tmp/octane-cameras --check camera --car puma --track alpine --option mode=Sport --alone`. The nine captures hold the car at the same track coordinate; drift is injected into the camera input for repeatability, not a driven race.
