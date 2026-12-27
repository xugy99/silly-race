# Live 3D race setup

Both editions render the selected vehicle in the selected circuit's actual
world rather than overlaying a vehicle cutout on a photograph. Circuit facts,
route maps, selection controls and the configuration flow remain available.
The dedicated circuit-details page retains its reference image and 3D option.

## Browser

The live-preview subsystem stages the actual course and vehicle with one
camera, road contact, lighting and shadows. It prepares replacement worlds
asynchronously, shows preparation status, preserves the last valid frame
until the next one renders, and discards stale requests and unused resources.
Garage caching retains the currently displayed vehicle until it is safe to
release. The race keeps its normal scene, vehicle selection and grid path.

Camera placement considers the actual vehicle envelope, road and obstructing
geometry. Bounded ray checks treat a budget-exhausted result as conservatively
blocked rather than falsely reporting a clear view. Short preview movements
reuse the last checked view. No preview-only vehicle scaling is used.

## Native

Race setup, car choice and race configuration render the real viewport.
Vehicle preparation uses the existing asynchronous garage loading path.
A selected course is preloaded, then switched under the loading cover.
Camera candidates use the actual vehicle bounds and road corridor; the
chosen view may face the rear where a front quarter is obstructed.
The original race camera, dimensions and driving physics are unchanged.

## Verification

Before integrating with the latest main branch, V4 was built and captured
in all nine circuits: 135 Web selections (15 cars), 117 UE selections
(13 cars). Prior truck barrier/pillar and native Mesa/Forest/Alpine/Blossom
vehicle occlusion were corrected. The Web entry point, car/course selection,
race configuration, race startup, pause, graphics adjustment and resume
were also exercised in muted headless Chrome. Node and standalone C++
projection/road tests passed; this is visual and functional smoke coverage,
not full-race performance certification.

Known remaining art limitations include dark night previews, excessive
reflections on some wet roads and model-detail differences between editions.
The previews are not a claim of photographic fidelity or 100 FPS.

Reproduce Web checks with a local HTTP server and a separate headless Chrome
profile:

```sh
make web-test
OCTANE_URL='http://127.0.0.1:8147/index.html?lowfx=0' \
OCTANE_DEBUG_PORT=19477 OCTANE_MENU_MATRIX=1 \
OCTANE_SHOT_DIR=/tmp/octane-menu-evidence \
node test/native-menu-browser.mjs
```

For UE, use the guarded `native-ue/Tools/capture-mac.py` setup check after
building the editor. Capture each of the nine circuits separately with
`--option OctaneSetupMatrix --option OctaneSingleCourse` and its track ID.
Do not run foreground game windows during background verification.

After integrating the current controller, multiplayer and cache changes, the
242 browser unit tests, native asset/parity/sound checks, 2,304 projected-bound
fits and 486 road-safe envelopes passed. The native editor built successfully
and the guarded setup flow captured all 14 expected screenshots. Browser
controller navigation (McLaren and Puma), a two-client Alpine Sport online
race, and cold/warm cache behavior were also exercised successfully. This
does not certify public-network latency or hardware controller compatibility.
