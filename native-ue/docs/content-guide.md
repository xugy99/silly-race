# Content guide

How cars and circuits get into the native game. Each car and each circuit is one
module, so many people can work at the same time without touching shared files.

```text
 web game source            build tools (no Unreal)              Unreal (through a queue)
 ───────────────            ───────────────────────              ──────────────────────────
 courses, routes ──┐
                   ├─► Tools/bake_track.py <key> ─► GLB + data ─► Tools/ue.py track <key> ─► /Game/Maps/<Key>
 Tools/tracks/<key>.py ┘                                               uses <key>_look.py

 Tools/cars/<key>.py ──► Tools/blender.sh ─► car.glb + rig.json ─► Tools/ue.py car <key> ─► /Game/Generated/Cars/<key>

                         Tools/ue.py shoot OUT --check stills|car|tour|drive  ─► silent screenshots
```

`Tools/ue.py` keeps a queue with three places. A course, the kit and the props take two
places, other jobs take one. A build does not queue. If the queue is full, your job waits.
Never start
Unreal in any other way. Never build C++ outside `Tools/ue.py build`.

## Axes and units

| Place | Axes | Unit |
| --- | --- | --- |
| Unreal | X forward, Y right, Z up | cm |
| Track tools (`mesh_glb.py`) | same as Unreal | m |
| Blender car files | +X nose, **+Y left**, Z up, ground at 0 | m |
| Web and Simcade | X = Unreal Y, Y = Unreal Z, Z = −Unreal X | m |

## A circuit

`Tools/tracks/lake.py` and `Tools/tracks/lake_look.py` are the worked example.

**`Tools/tracks/<key>.py`** (plain Python, no Unreal)

- `PROFILE = Profile(...)`: barrier distance, bridges, kerbs.
- `bake(out: Path)`: writes `World.glb` and, for far scenery, `Skyline*.glb` into
  `out`, and the planting with `planting.write(key, kinds, plants)`.
- `circuit(key)` gives the driven line: `pos`, `right`, `at(i, offset, z)`,
  `barrier`, `curvature`, `line`, `brake`, `bridge`. Do not change the route.
- `trackside.py` sweeps the road, kerbs, verge and barrier along it. The physics
  uses the same numbers, so visible edges and driven edges agree.
- Give each mesh a unique name. Split large ground into tiles. Add an `AxisProbe`
  box like Lakeside does.
- Material slots are names. They get their look in the next file.

**`Tools/tracks/<key>_look.py`** (Unreal editor Python)

- `SWEPT`: names of flat strips that should not use Nanite.
- `surfaces()`: slot name → material. Reuse `scene_materials.painted`, `scanned`,
  `circuit_surfaces` and write new ones with `shader_graph.Graph`. Put your own
  materials in a folder: `Graph('cape/M_Cliff')`.
- `light()`: sun, sky, fog, clouds, lamps, then saves nothing itself.
- `dress(world)` is optional: spawn lights, decals or extra actors. Use labels that
  start with `Octane_`.

**Shared props** are in `/Game/Generated/Props/<Name>`: seated and standing people,
marshals, catch fence, tyre wall, flag, marshal post, light mast, camera tower,
transporter, hospitality unit, tent, crowd barrier, big screen and traffic cone (`TrafficCone`). They are built
by `Tools/props/build.py` and imported by `Tools/ue.py props`. Place them with
`planting.Kind`, as `Tools/tracks/lake_dress.py` does. +X faces the track.

Scanned textures and models come from Poly Haven (CC0) through
`Tools/fetch_scans.py`. Add yours in a list of your own, `Tools/tracks/<key>_scans.py`,
or in your track file, and reuse its download function.

## A car

**`Tools/cars/<key>.py`** runs in Blender and uses `Tools/cars/kit.py`.

- Top objects: `Body`, `Cockpit`, `SteeringWheel`, `WheelFL`, `WheelFR`, `WheelRL`,
  `WheelRR`. A wheel's origin is its hub. The steering wheel's origin is the centre
  of its hub, and its turning axis is local X before the tilt.
- `Cockpit` is only visible from the driver's seat. Parts of `Body` that would block
  the driver's eye go in `hidden_in_cockpit`, by material name.
- `kit.material(name, finish, ...)`: paint, carbon, metal, chrome, glass, rubber,
  plastic, leather, fabric, lamp or display. `Tools/car_finishes.py` turns each one
  into an Unreal material.
- Mirror glass: flat, facing back, on `Body`, finish chrome, with `mirror` in its
  material name. `Tools/mirrors.py` finds it and the game shows a live picture there.
- `kit.export(key, rig)` and `kit.preview(folder, ...)`. Look at previews first; they
  take seconds. Use Unreal only for the final check.
- Budget: 250k to 900k triangles for the body with its cockpit, 60k per wheel.

Wheel positions, wheel size, length, width and height come from
`src/vehicles/catalog.js` and `src/race/vehicle-physics.mjs` in the web game.

### Cars taken over from the web game

The McLaren, Puma, Skoda, Polo GTI, Mazda6 and 2009 Polo were tuned by the owner in the web
game. Their shape, wheels and positions must not change here. Two scripts take them over:

```sh
python3 Tools/export_web_car.py ~/src/silly-race puma    # the finished web car as one file
bash Tools/blender.sh Tools/cars/web_car.py -- puma      # parts, surfaces and rig for Unreal
python3 Tools/ue.py car puma
```

`Tools/cars/web_<key>.py` holds the few allowed changes: paint finish, small livery changes,
and for the Mazda6 and the 2009 Polo the cabin colours of the real car of that year. To check
a car, compare it with the web game from the same angle.

## Outside files

Only use files with a clear licence: CC0, CC BY, or your own work. Record author,
source, licence and changes in `../docs/asset-credits.md` in the same change. No
content from other games. Photos of real cars and places are for looking only; do
not copy them into the game.

## The quality bar

The target is Forza Motorsport. Judge your own pictures against real photos and
Forza screenshots of a similar scene, and fix the biggest difference first:

1. Light: one clear key light, soft sky fill, contact shadows, believable exposure.
2. Materials: no flat colour, no visible repeats, edges are worn or wet where they
   should be, real gloss differences.
3. Shape: no sharp 90° edges on made objects; panel gaps, bolts, seams, thickness.
4. Scale and density: enough detail at 1 m, 20 m and 500 m.
5. Speed: at least 45 frames per second at 1600 × 900 with `--quality maximum`.
