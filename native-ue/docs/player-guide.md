# Octane GP — player guide

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Drive | WASD or arrow keys | Triggers and left stick |
| Camera | C | Y |
| Drift (Fun) or handbrake (Simcade) | Space | A |
| Use the item / the car's power (Fun) | F / E | B / X |
| Straight-line wings (Simcade, open-wheel cars) | F | RB |
| Back on the road | R | View |
| Compact or detailed telemetry | T / Y | D-pad up / down |
| Self driving | B | D-pad left |
| Live cockpit mirrors | M | D-pad right |
| Sound on/off | Options | LB |
| Pause | Esc or P | Menu |

See the [cross-platform controller reference](../../docs/controls.md) for menu and driving parity. The hint line at the bottom of each menu shows its keys. Menus also work with a mouse:
click to choose, right-click to go back. The pause menu shows driving controls, the live mirrors toggle, and a Graphics page. Graphics presets, render scale (Auto/60/75/90/100/125%), geometry, view distance, textures, shadows, global illumination, reflections, anti-aliasing, foliage, effects, post-processing, shading, display mode, motion blur, sharpness, VSync and frame-rate limit are individually adjustable; settings update the renderer while race progress stays frozen; resume to continue the same race.

## Options

Everything that was a URL flag in the browser game is now in the menus: driving mode,
laps, grid, rivals, items, time of day, weather, car setup, camera, motion smoothing, camera shake, mirrors, telemetry,
units, sound, graphics, window or full screen, and the opening film. Your choices are saved.

Choose **Race** to browse cars and circuits together in the unified photo-based setup. For the Mazda6, 2009 Polo and Golf GTI, each circuit has a [native photograph](road-photos.md) of the factory car on that road. Other cars use a day or night vehicle render over a circuit photo. The bottom dock displays the current and adjacent choices in each carousel. Up/down focuses a selector; left/right chooses an entry; Enter opens race configuration. Press P (RB on gamepad) for the optional detailed 3D garage and paint selection. In that garage, the first visit prepares exterior meshes and first Metal draws behind a progress indicator; full cockpits and rivals are prepared for the selected race only. The old car remains visible if the next asset needs to finish streaming. Photos are native game captures, not live camera feeds.

The car page also offers ten paints. Press up or down, or click a colour. Each car keeps
its own choice. The Mazda6 and the 2009 Polo stay in their real colour.

The opening film plays at launch and again when a menu is left alone for a minute. It is
a real race on the chosen circuit. Any key skips it. Live mirrors work in the cockpit view.
Cars without a mirror inside the cabin also show a strip at the top of the screen. An orange
bar in it warns of a car beside you.

C / gamepad Y cycles Cockpit, Chase, and Close (McLaren, road Polo, and rally cars; other cars have two views). Chase follows road travel instead of inheriting vehicle roll and pitch. Motion smoothing and camera shake use the browser game’s per-car Simcade settings (0–100, default 55/65). Use `-view=Close -motion-smooth=75 -camera-shake=10` for a test run. None of these settings changes the driving physics.

Any option can also be given at the start, for tests. It then counts for this launch only:

```sh
make run ARGS="-track=cape -car=ferrari -mode=Pro -time=Dusk -graphics=Maximum"
```

The full list is one table in `../Source/OctaneNative/Core/OctaneSettings.cpp`.
