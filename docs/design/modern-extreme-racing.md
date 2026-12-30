# Modern · Extreme Circuit

The third Web edition, with an original live 3D garage and six full authored
racing models. Concept paintings are design references only; the game
renders its scene, vehicles and UI in real time.

## Owner art direction

> 半写实 3D，真实比例和光影，简化细节，成熟竞速感

**Semi-realistic 3D, realistic proportions and lighting, simplified details,
a mature racing feel.** Judge a whole frame at driving speed. Start with the
silhouette of the terrain and the opening above the next bend. Keep the
strongest local contrast on the cars. Sunlight should pick out a few edges
on the body and rails. Stone and earth need large patterns of light and
shade that read well from a distance. The same light must reach the pit,
trees, water and road. Keep the authored vehicle finishes.

## What gives the race its scale

The three private study frames show three distances. At track level the tyres
meet a crisp painted edge, long trunks rise through a fine wire fence and distant
leaves overlap in haze. On the grid a single road stripe and the space between
cars tell us how wide the bodies are. In the cabin the brightest reflections
trace the visor and rim, while the track moves past the driver. Keep those
relationships even with a lower detail setting. Keep private episode frames and design references out of documentation and builds.

* Chase from low behind. Aim for roughly 30% of frame width for the hero at
  speed, tyre contact near the bottom sixth, a clean horizon above the canopy
  and open space through the turn. Let motion soften the margins. Keep the
  diffuser, steering, signs, faces and HUD legible.
* Light like a sports feature. One clear shadow direction, cool sky fill,
  a bright upper reflection and a dark lower reflection separate paint,
  metal, rubber and glass. The strongest red belongs to Flame Tiger. Keep
  roads cool blue slate with subtle longitudinal wear. Preserve the visible
  grain of dirt and the cold sheen of compressed snow. Spray starts at wheels.
* Repeat human-scale details at different intervals. Folded metal rails,
  narrow catch posts and mesh, low kerbs, apex arrows, glass timing rooms,
  a deep cantilevered spectator roof and rows of small people establish scale.
  Frame the start with a cut-corner timing bridge and working signal lamps.
  Leave sight lines between structures. Use luminous strips at joints.
* Break up ridgelines with eroded shelves, vertical cuts and overlapping
  spurs. Vary crown density, branches, gaps and trunk lean. Keep atmospheric
  layers behind the road. Avoid balloon hills, cone forests, giant mascots,
  toy barriers, gritty filters and a uniform glow over the scene.

| Course | Surface | Identity and light |
| --- | --- | --- |
| Lakeside GP | Asphalt | Open blue bay, stone arch viaduct, summer canopy, green ledges and pale rock |
| Cape Zephyr | Asphalt | Turquoise surf, wind-bent palms, limestone and a sea-facing observation deck |
| Blossom Pass | Gravel | Branching pink trees against green foothills, stepped temple eaves, warm wood |
| Pine Ridge Rally | Gravel | Tall broken fir silhouettes, sun through branches, rock cuts and timber stands |
| Red Mesa Rally | Gravel | Layered flat-topped sandstone, tall cactus arms, low amber sun and red dust |
| Alpine Pass | Packed snow | Serrated white peaks, snow on dark boughs, clear blue shadows and powder |
| Midnight Heights | Asphalt | Cool dusk, stacked glass offices, warm lit floors and a pedestrian skybridge |
| Neon Loop | Asphalt | Violet evening, round tower crowns, restrained cyan and pink bands reflected at the edges |
| Orbital Run | Asphalt | Bright daytime launch complex, white hangars, radomes, red-tipped rockets and service towers |

## Garage and race direction

The six full files each have a separate Export_SteeringWheel and independent
wheel nodes. Starfall has middle wheels too. Preserve the authored camera,
cockpit visibility rules and wheel pivots. Check #36 gold flames, black wing
and twin pipes, #82 turbine and fenders, pink with cyan trim, white with orange,
green with purple fins and the white and cyan six-wheeler from both ends.
Never scale the rig to fill a card. Move the camera. Use no additional body
shell, tyre, wing, head mask or paint pass.

Use a red and gold slanted Silly Race signature, condensed italic white type,
midnight glass panels, thin cyan focus edges and one yellow action. Keep small
labels readable. Use English and show only real controls and measured values.

```text
 Title -> Solo / live grid -----------------> Start -> Loading -> Race -> Results
          | Event settings  3D car  Circuit |                       |       |
          |        six car choices         |                     Pause    Retry
          + Online room    + Settings                             |         |
              Ready         Graphics                        Resume / Garage
```

* Title uses the live grid with a start cue. Solo is the main selection screen.
  Leave the middle half clear for the three-quarter nose and full canopy.
  Place event choices and vehicle data left, sampled map and circuit list
  right, all six choices along the bottom. Keep the selected car in view.
* Online uses a room code and a roster with actual ready states. Settings
  groups controls by purpose. Keep a visible focus ring for pad and keyboard.
* Loading reports real work. Pause keeps the race behind compact controls.
  Results emphasise position and measured times. Use the same yellow action
  and focus language throughout.
* Keep lap, position and clock together at top left. Draw the actual route
  at top right. Put speed, gear and rev segments at bottom right and leave
  the line ahead clear. Items must remain readable on snow and at dusk.

## Review

Check each course at speed with the same chase lens and grid, then inspect
all six cars in the garage and from the driver's seat. Compare each capture
with its painting, recording gaps, frame rate and draw calls alongside the
same Cartoon run. Check both source and package. A concept or a scene graph
test cannot establish visual acceptance. Release visual changes only after actual in-game review and owner authorization.

## Implementation

```text
game.js -> edition.mjs -> app.js
             |               + shared Arcade, input, WSS and WebRTC
             + modern.js
                 + modern-menu.js + modern.css -> live-setup.js
                 + tracks/modern/world.js      <- preview and race
                         + daylight.js     sun, sky fill and reflection map
                         + exposure.js     display curve for HDR rendering
                         + circuit.js      pavement, rails and kerbs
                         + surface-light.js  moving contact shadows and road light
                         + ground.js       ground shade and water around rocks
                         + landscape.js    water, groves and sight lines
                         + groves.js       bark, limbs, fronds and leaf light
                         + relief.js       sky, ridges and ledges
                         + geology.js      stone, strata and snow cover
                         + habitat.js      ground samples, distant woods and scrub
                         + finishes.js     metal, glazing, trim and timber
                         + venues.js       stands, timing and city bridges
                         + portals.js      start lights and timing structures
                         + landmarks.js    lodges, spaceport buildings and rally structures
                         + spaceport.js    launch vehicles, towers and receivers
                         + paddock.js      live garage and crew
```

The registry loads one presentation. The menu includes an expandable list of all nine circuits, asynchronous car thumbnails with loading/failure states, direct return from either settings tab, and an advanced connection disclosure for room setup. The Modern menu moves existing event
controls and keeps the shared settings, pause, loading and results handlers.
The centre view uses the real track and full car. Small selector canvases
render once from those same GLBs. The preview ray test splits long indexed
meshes into small ranges that share the original buffers. Rendering still
uses the original geometry.

Both Arcade editions use the same sampled track, surface profiles, tire marks,
steering and item rules. Modern uses the existing instancing, terrain grid,
stabilized shadow camera, reflected light, speed blur and minimap. The road combines drawn wear and the existing asphalt and gravel normal maps.
The hills and runoff share world coordinates for grass, concrete, loose gravel
or powder. The fir cutouts already ship with Lakeside and Alpine. Vehicle origins and credits stay in the
[shared asset contract](../shared-vehicle-assets.md) and [credits](../asset-credits.md).
No new third-party asset or episode frame is distributed.

Modern sends `arcade-balance-v1` on create, join, configure and resume.
A local driver chooses one of six. Remote drivers, AI and spectator targets
may use any valid Arcade vehicle, including the two road cars and Pelican.
Unknown IDs and wrong rules are rejected. The server owns results, contact
and items. Only visual poses can take the peer path. A private six-only room
would require coordination with the server owner.

## Running the review

On a machine with Chrome, Node 22, Python 3 and loopback access, run
`python3 scripts/review-modern.py` from the worktree. Set `OCTANE_CONCEPTS`
to the local reference folder if it is outside `.cartoon-review/modern-concepts`.
The runner prints a private output path and shuts down each server. It checks
the original two games and Modern on source and the packaged subpath. The
extended check saves individual JPGs and a local `review.html` with links to
the paintings. It also saves four-second frame rate and mean draw call samples
in `performance.json`. Compare the same track, camera, resolution and grid
size. The two editions draw different rivals, so check the recorded roster.
Only the Lakeside results test waits for a completed assisted lap.

Set `OCTANE_PREVIOUS` to an earlier capture folder to compare matching starts,
bends, sectors, title, setup and cockpit views. Check the actual metres and
speed before judging a difference in framing. After a completed source run,
`python3 scripts/review-modern.py --package-only` builds again and repeats the
entire package check. Keep both reports. A failed browser check still fails
the run even when it saves a diagnostic screenshot.

For a room review use the existing authorized **local** test server and test
creator key with `test/multiplayer-browser.mjs`. Set `OCTANE_URL`, `OCTANE_WS`,
`OCTANE_SHOT_DIR` and an unused `OCTANE_DEBUG_PORT` with two free ports above it.
Use `OCTANE_EDITION=modern OCTANE_GUEST_EDITION=cartoon OCTANE_CAR_B=mazda6`
for the mixed grid. Use `OCTANE_P2P_TEST=1` to check direct poses followed by
forced WSS fallback. Repeat for the two original room types as described in
[development](../development.md). Do not use production credentials.

## Release verification

The driving presentation is the reviewed Round 8 baseline. The final UI pass
changes the menu only. The shared steering rig preserves the F1 visual yoke
limit (±1.65 radians), fixed shoulders and planted rim contact. Validate all
six cockpit rigs at both steering limits, with each exterior restored.
The six full GLBs, road/vehicle physics, on-track lighting, camera and HUD
are shared with the accepted driving baseline; avoid coupling menu-only
styling to those systems. Verify source and packaged builds of all three
editions, local room owner and guest paths, keyboard/controller selection,
portrait and landscape layout, and the entry-to-race transition.
