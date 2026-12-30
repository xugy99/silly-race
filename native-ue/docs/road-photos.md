# Road cars in the native game

Race setup shows the Mazda6, Polo 2009 and Golf GTI on the selected circuit. The car, windows, road and lighting are in the same UE frame. This view shows factory paint and the circuit's usual weather. Use P or RB to see custom paint in 3D. A saved paint choice still applies in the race.

## How it works

```text
Existing car.glb -> road_finishes.py -> native materials
                                              |
Active circuit + weather + car rig -> UE viewport
                                              |
                           3 cars x 9 tracks -> 27 JPEGs
                                              |
                            async photo cache -> Race setup
```

- The normal car import and the shorter materials pass both use `Tools/car_finishes.py`. `Tools/road_finishes.py` sets the clear coat, metal, alloy, glass and lamp surfaces. These changes apply to the drivable assets. The Golf keeps its paint parameter.
- `OctaneWeather.cpp` adjusts the map's own sun, sky, fog and camera on clear days and at night. Night circuits use their regular floodlights. The headlamp surfaces respond to night, dusk and precipitation. The Golf also uses daytime lights.
- `OctaneCar.cpp` projects a shallow contact decal under the player's road car. The wheel locations come from its rig. The Mazda has a dark backing behind its open grille. Neither addition participates in collision or changes the suspension. The normal shadow maps still supply directional shadows.
- `OctaneQA.cpp` uses a fixed beauty camera and the normal car loader. Each map has its own stopping point. The archived car-by-circuit photos remain useful for model review and documentation. The live setup no longer loads them; the Track screen still uses `UI/TrackPreviews` for circuit-only preview images. Car-by-circuit photos are not included in player builds.

## Rebuild and check

Run from `native-ue` after the regular game assets have been built. Use fresh output directories. Run one UE job at a time. All the commands below use the project queue. The photo and material checks run inside `capture-mac.py` with sound off, memory checks, and the window and focus guard.

```sh
python3 Tools/ue.py build
python3 Tools/ue.py shoot /tmp/road-materials --alone --check road-finishes
python3 Tools/ue.py shoot /tmp/road-frames --alone --check road-gallery --car mazda6 --track lake --quality maximum --size 1920x1080 --option render-scale=100 --max-fps 60
python3 Tools/stage_road_photos.py /tmp/road-frames
python3 Tools/ue.py shoot /tmp/road-menu --alone --launcher --check setup --size 1280x720 --option OctaneHeroRoadOnly --option OctaneIncludeRally
python3 Tools/ue.py shoot /tmp/road-lap --alone --check drive --track lake --car mazda6 --quality balanced --size 1600x900 --option OctaneViaSetup --option OctaneAsyncRace --option mode=Sport --option grid=1
```

The materials check writes generated UE assets. It uses the silent command-line editor because the ordinary editor commandlet opens a Mac log window. The gallery check writes lossless PNGs. Inspect each car and its tyre contact before staging. The staging script checks the full set and dimensions and encodes JPEGs at quality 96. It does no retouching or compositing.

For a single course, add `--option OctaneSingleCourse` to the gallery check and change `--track`. Use `--option OctanePhotoAt=0.3` to try a different lap fraction. Keep the chosen fraction in the gallery's spot table.

To check only the Polo's low beams on the three night circuits, start at Orbital Run. Inspect the three PNGs and replace the matching frames in the full set before staging again.

```sh
python3 Tools/ue.py shoot /tmp/polo-night --alone --check road-gallery --car polo2009 --track orbit --quality maximum --size 1920x1080 --option render-scale=100 --max-fps 60 --option OctaneNightPhotos --option OctaneSingleCar
```

The setup check rejects a missing photo. The driving check can follow the title, menu, setup and event actions with `OctaneViaSetup`. It uses assisted driving. Timing includes screenshot readback and excludes loading.

For game checks, `--launcher` routes the guarded command through `Tools/run-mac.sh`. Its final `exec` keeps the process ID that the window guard watches. Keep the offscreen and sound flags in the capture tool. The materials command uses the command-line editor directly.

## Reference material

### Proportion checks

Compare the body separately from the mirrors. The rig's `size` for the two imported cars covers the whole model. Wheelbase is the distance between front and rear wheel centres in `GeneratedInput/cars/<key>/rig.json`. All numbers below are in millimetres.

| Car | Published length × width × height | Published and native wheelbase | Native check |
| --- | --- | --- | --- |
| [FAW Mazda6 sedan](https://auto.sina.com.cn/2005-09-29/157/734.html) | 4670 × 1780 × 1435 | 2675 | Rig length 4672. The painted shell is 1780 wide and 1435 high. The mirrors take the full width to 1980. |
| [Shanghai VW Polo hatch](https://auto.sina.com.cn/z/koreamvc/index.shtml) | 3916 × 1650 × 1465 | 2460 | Painted shell length 3916 and height 1465. The paint below the mirrors spans 1650. The rig also includes protruding parts. |
| [VW Golf GTI Mk8](https://www.volkswagen.com.au/idhub/content/dam/onehub_pkw/importers/au/pdfs/showroom-brochures-live/my23-5/my23.5-golf-full-brochure.pdf#page=30) | 4287 × 1789 × 1463 | 2631 | The three rig dimensions match. |

These are checks against the model families. They do not establish the exact equipment of a given model year or trim. This pass preserves the original wheel positions and body shapes.

### Photos and credits

The existing [Mazda6](credits/mazda6.md), [Polo](credits/polo2009.md) and [Golf](credits/golf.md) credits still apply. The first two credits describe unresolved source history. No additional car assets were imported. For finish and lamp comparisons only, see the [silver Mazda6](https://img.pconline.com.cn/images/upload/upc/tx/auto5/1011/06/c25/5769565_5769565_1289021272853.jpg), [Shanghai VW Polo front end](https://img.pconline.com.cn/images/upload/upc/tx/auto5/1011/06/c62/5771134_5771134_1289029933937.jpg) and [Mk8 GTI](https://www.car.blog.br/2020/09/vw-golf-gti-mk8-dsg-7-venda-precos-e.html). The silver Polo picture shows a sibling sedan’s front end. This [2009 hatchback](https://www.ttpai.cn/jiaxing/54783111) shows the body and lamp shape in another trim. The original Highline rim geometry stays in place. No reference photo is included in game files.
