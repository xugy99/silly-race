# Runtime preparation and setup flow

The race setup is a two-step flow: combined Car + Circuit → Event. For the Mazda6, 2009 Polo and Golf GTI the first page uses a single [native frame of the car on the selected road](road-photos.md). One worker request at a time loads the latest selection. The cache keeps four recent photographs and discards stale results. The other cars use transparent native vehicle images over the scenic circuit photo. Both paths share the same selectors and dock. Both selections and the route profile remain immediately visible. World rendering is disabled while these photo-based pages cover the viewport. The optional detailed 3D garage (P / RB) uses the existing real-time render and paint controls. The track photograph changes with the highlighted course; it is not a live second world rendered in the menu.

## Ownership and lifecycle

- **Vehicle resources:** The game-thread cache owns streamable handles for each exterior and cockpit. It resolves the complete requested rig, waits for mesh resources, world-platform shader maps, resident texture mips and component PSO preparation, then swaps the complete visible rig. The first garage visit warms the 13 exteriors and first visible Metal draw behind a load screen. Unused exteriors are evicted when a race roster is prepared. Cockpits are not preloaded for all 13 cars.
- **Race:** The exact player/rival roster is planned before starting. Player cockpit, rival parts, item pools and weather work are prepared before the countdown. The first draws of the grid and camera views run behind the loading screen with motion stopped.
- **Circuit:** Highlighting a different circuit selects the right cached preview and begins package prefetch after a short debounce. Confirmation activates the selected map. The map handle survives the transition. World activation and game-thread actor/component creation still have a synchronous lower bound; this is not a World Partition conversion.
- **Metadata and preview images:** Route, rig and photo file reads and parsing run on a worker. Preview texture uploads occur on the game thread in bounded steps.
- **Vegetation, weather and effects:** Data and meshes are prepared separately; registration, instancing, night lamps, wet surfaces, item and particle allocations are staged across frames. These are not arbitrary UObject creations on a worker.
- **Audio:** Manifest and sound packages are loaded asynchronously and the PCM bank is assembled in small game-thread batches. The audio render path never waits for a disk read.
- **Settings:** Writes are coalesced and flushed on shutdown. Offscreen QA does not persist player settings or lap records.
- **Slate:** Text measurement uses display scale instead of rasterizing four-times oversized glyphs; the font atlas retains a bounded number of pages to prevent global cache-flush hitches.

The native uncooked launch path explicitly enables Unreal's **editor** async loading and async post-load settings as well as the runtime settings. Do not remove these editor settings just because the packaged game already defaults to an async loading thread.

## Verification

Use the guarded, silent native capture tool, not a screenshot of a mockup:

```sh
python3 Tools/capture-mac.py /tmp/garage-shots --check garage-switch --size 960x540
python3 Tools/capture-mac.py /tmp/garage-timing --check garage-switch --size 960x540 --max-fps 120 --option OctaneGarageNoShots --option OctaneGarageDwell=0.7
python3 Tools/capture-mac.py /tmp/course-pages --check tracks-preview --size 960x540
python3 Tools/capture-mac.py /tmp/setup-pages --check setup --size 960x540
python3 Tools/capture-mac.py /tmp/controls --check controls --size 960x540
python3 Tools/capture-mac.py /tmp/live-graphics --check pause-graphics --size 1280x720 --option grid=8 --option mode=Sport
python3 Tools/capture-mac.py /tmp/course-travel --check travel --option OctaneTravelTo=forest --size 960x540
python3 Tools/capture-mac.py /tmp/race-drive --check drive --option OctaneAsyncRace --option grid=8 --option mode=Sport --size 960x540
```

Keep initial preparation time, switching latency, frame-time percentiles, peak process memory, and first-frame screenshot checks separate. Screenshot readback itself can introduce hitches; use the no-shot test for timing. Compare on the same machine, resolution and quality. An offscreen 960×540 development test is not a packaged-build, full-screen frame-rate guarantee.

## Mac development acceptance, 2026-12-26

On the Apple Silicon M4 Pro with 48 GiB RAM, Balanced 960×540, silent
guarded UE editor-game runs:

| Check | Result |
| --- | --- |
| Cold garage switching after asynchronous package load alone | P95 38.9 ms, P99 1,195.9 ms, max 2,932.0 ms; several first rendered frames still showed default materials. |
| Detail garage after explicit exterior first-draw preparation | First preparation 30.76 s; 13 vehicles plus rapid re-selection with 0.7 s dwell, 844 frames: P95 15.94 ms, P99 17.69 ms, max 19.41 ms, peak process physical memory 11.05 GiB. |
| Detail garage pictures | 14/14 first-frame screenshots; no default white-material flashes observed after preparation. |
| Eight-car Lakeside Sport race | One complete assisted lap, 53.367 s simulation / 54.33 s wall, zero barrier contacts; mean 17.84 ms, P95 23.65 ms, P99 27.65 ms. First 21.12 s of roster/renderer preparation occurred before the start, not during driving. |
| Course picker and unified setup | Nine full-resolution car-free course scenes across actual map travel, 26 native day/night vehicle heroes, and 14 final unified UI captures covering all 13 cars and nine courses. Two frames from the same selection confirm the background moves. |
| Controls | McLaren and Polo 2009 pause legend, assist on/off and mirror on/off/re-enable verified with real viewport screenshots. |

The regular unified photo chooser does **not** perform the all-car first-draw preparation; that cost applies only when entering the optional detailed 3D garage. The screenshots are evidence of these named runs, not a claim that every race or graphics preset sustains 100 FPS.

## Live graphics settings, 2026-12-27

The race pause menu exposes the same rendering options as the main graphics menu. Individual quality settings default to Auto (inherit the graphics preset); native resolution and 125% supersampling are explicit choices. Rendering adjustments do not restart the race, change physics, replace rivals, or reset progress. The guarded Mac 1280×720 eight-car Lakeside Sport test captured eight stages, applied Cinematic and individual overrides including 125%, verified renderer settings, returned to the same race state, and resumed from 3.425 to 7.617 seconds of simulation. This is an in-game graphics settings acceptance test, not an FPS benchmark.

The road-car selector correction preserves the original Mazda6, Polo 2009 and Golf assets, using six separately generated day/night native previews with corrected framing, isolation and contact shadows. The first offscreen isolated view lost exposure state; keeping the physical-camera exposure history fixed the clipping, and the full vehicle warm-up was retained to prevent incompletely rendered textures. The detached Polo underside fragment is filtered in the preview matte, not removed from the playable model.
