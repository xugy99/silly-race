# Modern · Extreme Circuit

**Visual target for the third Web edition. Owner review of gameplay is still required.**
Use the nine approved course paintings and modern-menu for composition. When a
painting invents bodywork, numbers, stats, a turn or a lap count, trust the full
GLBs, original-six-actual-glb sheet and game data. Use approved-lakeside-original-six
for the chase view. None of the paintings belongs on a runtime surface.

## Owner direction for Round 5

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
relationships even with a lower detail setting. Source context supplied by the
owner includes the [TV clip](https://www.mgtv.com/b/609361/20275879.html) and
[film coverage](https://www.chinanews.com/cul/2026/04-27/10611548.shtml).
Keep the episode frames private. Do not include them in documentation or builds.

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
test cannot establish visual acceptance. Only the owner can approve release.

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
                         + landmarks.js    lodges, spaceport and rally structures
                         + paddock.js      live garage and crew
```

The registry loads one presentation. The Modern menu moves existing event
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

## Round 3 art review

**The owner rejected Round 3.** The Round 2 source run
covered all nine courses and six steering cases. It reached the display limit
at 1280 × 720. The package passed entry checks for all three editions and five
course comparisons before the run stopped during Alpine. There was no failure
message in the last log lines. Live room tests remain open.

The main weakness in Round 2 was depth. The nearest scenery occupied much of
the sky and hid the places that make each race distinct. The repeating trees
and bridge faces made even the bends look alike. The following changes need
comparison at speed with each painting and the previous real frames.

| Scene | Round 2 problem | Round 3 change to check |
| --- | --- | --- |
| Lakeside | Rock filled the space behind the viaduct. Water read as a strip. | Lower, separated spurs with trees rooted on real ledges. Look for water between the rails and bridge. |
| Cape | Thin palm silhouettes and a green bank blocked the sea. | Tapered 3D fronds, a lower coast and a deck near the bend. |
| Blossom | Repeated forks and hidden temple roofs gave little sense of place. | Pink leaf clusters on branches, with two temple terraces along the approaches. |
| Pine | Even rows made a dark corridor. The lodge was hard to see. | Gaps between fir groups, staggered depths, warmer timber and lit windows. |
| Mesa | Orange hills had little relief. The verge looked painted flat. | Broken sandstone shelves, lower sun and gravel grain across the runoff. |
| Alpine | Trees crowded the peaks and the drift covered the kerb. | Thinner fir groups, a cleared strip beside the road and long streaks of ice. |
| Midnight | A solid span cut off the same skyline as Neon. | A glazed pedestrian hall over the street, warm lamps and spaces between towers. |
| Neon | The solid bridge and round pink pools competed with the driver. | An open lit truss with a smaller sign and broken reflections near the edge. |
| Orbital | Oversized roof arches and empty hills replaced the launch site after the start. | Corrected hangar axes, ribbed roofs, side glazing and launch pads on the approaches to both review bends. |
| Title and garage | The car shape was clear. The paint and pit crew looked dull against the sky. | Side light, a cooler rim and a work light in the preview bay. Check the red body, visor, gold flames and dark wing together. |

Check the shadow under each car during turns. The new light direction should
leave the car readable on both sides of the track. Modern omits the exhaust
sprites that crossed the chase camera. Wheel dust and snow fade close to the
lens. Check that spray still follows the rear tyres. Watch for thin foliage
at grazing angles, repeated roof shapes and glare in the night scenes.
The HUD and original cockpit framing stay in place for the comparison.

## Round 4 direction after the owner rejected Round 3

I compared the three actual stations on every course with the paintings and
Round 2. The wider sky and clear chase lens helped. The long empty strip between
the rail and horizon still makes most of these places look like test tracks.
The same sign, mesh fence, checkerboard and square suite dominate the starts.
The paintings put the driver's eye closer to the tail and show a bend. Our
grid often faces a long straight. Keep that straight and use the buildings and
tree line to lead the eye. Judge the actual bends separately.

First fix the missing driver sight lines and wheel contact. Next rebuild the
middle distance and the composition of the starts. Then balance the materials
and moving light. Check the same full frames again before scoring Round 4.
Gap is my visual judgement of Round 3, from 0 (matches the painting) to
5 (needs a rebuild). It is independent of performance and owner acceptance.

| Scene and gap | Camera and horizon | Foreground to middle distance | Architecture, material and light |
| --- | --- | --- | --- |
| Lakeside 4 | The gate is half the target width. A thin tree line floats against repeated cliffs. | Frame the left with canopy shade, lead along a blue bay to wooded limestone shelves. | Wider split sign, deep box seats, layered steel and sunlit concrete over dark arches. |
| Cape 5 | The tower disappears behind the map and the sector looks inland. | Cut a sea view, flank with windblown palms and breaking water below pale rock. | Swept silver arch, blue fascia, wider glazed lookout and flared supports. |
| Blossom 5 | A giant tower on a green drum runs off screen. | Open the road edge to flower banks, windblown petals and smaller tree clusters. | Leave sky above the road. Seat a smaller temple with detailed eaves on an irregular green hillside. |
| Pine 5 | Bare ground replaces the left grandstand and trees look like poles. | Frame both sides with fir banks, gravel shoulders, boulders and dappled shade. | Open start, deep timber canopy, windows and a lookout above the trees. |
| Mesa 5 | The sector has one distant rounded lump in pink fog. | Separate near cactus and rubble, middle escarpment and distant mesas. | Expose the sky over the grid. Use stepped sandstone, darker ledges and warm lateral light. |
| Alpine 4 | Needle peaks rise behind a blank snow wall. | Lower that wall, group snowy firs under broad broken ridges, keep the rail visible. | Blue portal and snow cap, trackside control cabin, cold ruts and shaded banks. |
| Midnight 4 | Identical square bridges frame empty lots under a pink sky. | Add occupied lower floors and a skyline with spires through the openings. | Glazed gallery with angled ends and interior light, warm street lamps under a blue sky. |
| Neon 4 | The towers crowd the horizon. Round pools barely read as reflections. | Vary tower spacing and height, light the street below and open the sight line through the truss. | A luminous stage with billboard, restrained pink and cyan streaks on dark asphalt. |
| Orbital 4 | Rockets returned but hangars repeat on a featureless lawn. | Carry a runway apron past service blocks to a blue mountain horizon. | Deep launch doors, window bands, tower bracing and a broad red and white launch portal. |
| Garage 4 | The crew hides behind the wing and empty walls fill the left. | Keep the live three-quarter framing and bring tools and lit bays forward. | Stronger paint highlights, darker contact, visible pit markings and glass. |
| Cockpit 5 | Frost Phantom's face blocks the road. Hands and sleeves separate as the wheel turns. | Verify a ray from the eye to the wheel on every full model. | Use only original parts and preserve the complete driver outside the cockpit. |

### What to check in the Round 4 captures

The implementation now separates the start structures in `portals.js` from
the longer venue in `venues.js`. The dry rallies use side lights. Check that
the lamps are easy to find on the grid. The other starts use profiled metal,
a glazed span or an open stage. Compare the width of the gate to the car and
look for the silhouette of the next bend. Keep the actual route in view.

`habitat.js` samples the terrain under the middle tree belt. The heavy near
trees still cast shadows. The far vegetation uses instanced cutouts and
distance culling. Watch the edge of the screen for sudden changes in density,
branches clipping the road, and rows that look flat when viewed sideways.
Check that the temple sits on rock at both bends and that the coastal deck
stands clear of the map. Check the new street galleries and launch buildings
for overlaps with the skyline. The shallow road reflections use the road
normal map. They cannot reproduce individual reflections of passing cars.

The first two GLBs specify double-sided paint. Modern respects that setting.
The other four have their hands in the body group. The first two have separate
cockpit sleeves and gloves on the steering assembly. In first person,
`src/vehicles/modern-cockpit.js` turns the original rigid parts together about
the steering pivot. The visual yoke stops at 0.56 radians each way. This does
not change steering input or handling. Frost Phantom hides the remaining face
parts from inside the helmet. All exterior parts return in chase. The offline
test checks each display with a ray and measures relative glove and sleeve
transforms. Review the full arm motion in Chrome for clipping at both limits.

**The owner rejected Round 4.** The review below covers its actual frames. The Round 3 combined smoke run stopped at countdown with a
Ready label. A fresh isolated browser passed. The cause remains unknown.
The runner now records the GPU renderer when exposed, visibility, frame gaps
and WebGL context state. Keep the original timeout and all three editions in
the same run. Compare a foreground run at the same buffer size before drawing
performance conclusions. Live transport and fallback checks remain separate.

## Round 5 review of the real Round 4 images

### Cape Zephyr is the lighting reference

The coast has a clear diagonal. A high cliff at upper left steps down behind
one elevated glass lookout and a silver bridge. Pale stone faces the sun,
cool blue cracks turn away and dark green scrub gathers on the shelves.
The pale distant cape crosses behind these shapes and a bright gap opens to
the right above the ocean. The sky goes from intense blue overhead to pale
blue at sea level. Dark near leaves and sky holes break the top left corner.
Water has a deep blue body, a shallow green edge and a few broken white
reflections. This makes the coast feel large even at thumbnail size.

Approximate image measurements use the approved 1672 by 941 painting and
1280 by 720 source captures. They guide the eye. The actual straight runs
into a bend further down the course, so compare both stations.

| Relationship | Cape painting | Round 4 start and bend |
| --- | --- | --- |
| Car and eye line | Red body spans 31% of width, helmet starts around 55% down. The distant road meets sky level at about 37%. | Width already 31%. Helmet around 49%, level straight converges near 38%. Too much top deck, wing and canopy overlap the pack. |
| Middle distance | Gate spans about 30% of width. Stand is set back with a planted lower storey. Lookout spans 10%, clear against sky above the opening. | Gate about 30%. Stand runs into the camera. Lookout only about 6% and dark against bare rock, mistaken for a short water tank. |
| Edge scale | Rail around a wheel high, fence mostly transparent. Palm is two to three fence heights with a crown about as wide as its trunk is tall. | Rail section close in height, broad grey sheen. Tall dark net on both sides. Thin separated leaf fingers and a naked strip of lime grass. |
| Surface values | Lower right asphalt median RGB 62,69,99. Fine streaks, 10th to 90th percentile spans about 10 levels. Palm shade and cast shadow extend left. | Same area at 68–75% across and 76.5–85.7% down measures 67,77,106 with 4–6 levels of spread. Car sits over a black soft rectangle. |
| Focus and colour | Small warm highlights, deep red sides and dark cool diffuser. Detail softens with distance. Only the near edge blurs strongly along the road. | Red has a pale stripe on the centre line. White rivals lose contour. The same strip reflection and flat canopy appear at dusk. Solid red boards, cliffs and fencing compete with cars. |

### Gap to the matching concept

Scale from 0 for a match to 5 for a rebuild. These are my judgments of the
**previous** start, bend and sector captures, independent of frame rate.

| Course and gap | Composition and depth | Material and lighting priority |
| --- | --- | --- |
| Lakeside 4 | Good bridge silhouette. The bend points into bare stair steps. The menu has a row of lollipops. | Break green hills into rocky cuts, sunlit crowns and shadowed valleys. Give water depth and shadows a clear direction. |
| Cape 5 | The same terraces as Lake block the sea. The sector looks like grassland. | Give this coast a pale broken headland with dark planted ledges, a silver lookout in sky, broad windblown palms and turquoise shallows. |
| Blossom 4 | Temple size improved. Its pedestal is bare and the repeated tree crosses have visible vertical seams. | Group pink sprays around dark limbs. Seat them in green shade. Warm compacted strips should cut through loose gravel. |
| Pine 5 | The trees have exposed straight stems, little sky depth and a flat orange lodge. | Break up the canopy light, expose golden needles above blue green shadow and give timber grain. Carry earth and stones to the lane edge. |
| Mesa 5 | Three copies of a fluted drum float above bare sand in the sector. | Break the silhouette into long plateaus with sloping debris below undercut strata. Cool violet shadow, warm side light and russet wheel paths. |
| Alpine 4 | Fir scale works better. Large smooth white peaks and repetitive powder lose the slope direction. | Expose diagonal slate faces on steep ridges. Light the banks separately from blue compressed snow tracks and retain white paint detail. |
| Midnight 4 | Blocks fade evenly into pink haze. Two bridges read as a solid slab above a very shiny road. | Separate lit interiors, directional sky reflections and structural frames. Keep dusk blue and the tarmac dry. |
| Neon 4 | Cylinders read clearly but the towers flatten together. Bright boards dominate the pack. | Use a dark indigo sky, local bands of light reflected in glass and short broken glints on road grain. |
| Orbital 4 | Launch silhouettes are clear. The empty apron makes hangars and service blocks look like miniatures. | Anchor buildings with occlusion, panel seams, glass gradients, blue mountain cuts and readable shaded white roofs. |
| Garage 4 | The red car fills the right amount of frame. Hard black bays and grey visor flatten it against an evenly lit blue floor. | Use the same sun and sky as the set, raking over pit aggregate, glass and cladding. Hold detail under the wing and inside the bay. |

Priorities in order are the relationship of sun to reflected sky and road
contact, the large planes of rock and vegetation that define the horizon,
then the scale of surface detail on the ground and stands. Preserve all
course stations and traffic. Recheck in motion after the lighting change.

## Round 5 light and material decisions

In the Round 4 frames the road, steel, glass and paint had similar broad
light bands. Fully lit rock and thin trees met the skyline at the same
contrast. The black patch below the car kept its shape in turns. Together
these cues made even full-size structures look molded. Check the response
of each surface in the same frame.

* The light on the paint comes from the scene. A warm key has a matching
  bright spot in the reflection map. The lower half of that map stays dark
  except for reflected ground light. A broken horizon gives the original
  glass, exhausts and paint separate light shapes. A static map cannot show
  another car driving past.
* Use a single shadow direction. Darken the road under each chassis and
  tyre in road space so the contact follows a crest. Keep the falloff
  broader under the body. Ground under trees and buildings uses a separate
  map baked from the placed instances. The second channel marks shoreline
  rocks where wind streaks break into foam.
* Follow the size of the material. Fine aggregate, swept paths and loose
  shoulders affect the road at different scales. Use metres for facade
  panels and metal laps. Keep leaves diffuse. Large rock faces share one
  tile of erosion depth and slopes. Rock angle controls vegetation and
  exposed slate. Sandstone layers follow world height.
* Keep highlight detail at speed. On supported WebGL2 devices Modern uses
  the custom tone curve in Three r160 and a linear half-float target in
  the shared speed pass. The curve runs once on display. This costs more
  colour bandwidth than the standard target. Low FX and devices without
  multisampled half-float support keep the standard path. Check the switch
  from garage to race for a brightness jump and check the rear of white
  cars in open sun. Recheck the custom shader hook on any Three upgrade.

The reflection builder uses linear colour addition. Use the course tests
in `test/modern.test.mjs` after changing it. They execute the vendored
Three code in both detail levels and check for invalid half floats. They
cannot detect a shader compile error or prove a live frame rate.

## Round 5 self-review of the new Chrome frames

These are provisional gap scores from the actual garage, start and bend
captures. Zero means a close match and five means a rebuild. The sector
views and owner decision are still open. Traffic varies on each run.
Judge the empty road as well as the pack.

| Scene | Gap | What reads better | Where the painting still leads |
| --- | --- | --- | --- |
| Cape Zephyr | 3 | Light cuts across the palms. The walkway leads into the lookout. The open side of the first bend is on the right. | The bank across the bend is still a strip of bright grass. Palm crowns repeat. The sea lacks a long sun path. The gate partly covers the first lookout. |
| Lakeside GP | 3 | The approach layers the bay, trees on stone and a cooler far ridge. | The arch span is too regular. The tree forks and cloud patches have similar outlines. The driver sits high in the composition. |
| Blossom Pass | 3 | Light reaches the tops of the pink sprays and the temple has a planted approach. | A few crossing leaf planes remain visible at the top. Branches fork at the same height. The dry shoulder needs a softer transition. |
| Pine Ridge Rally | 4 | Shadows cross the gravel and the stand of pines has a dark interior. | The trunks still form ranks. The large lodge has flat panes and the orange timber draws attention away from the bend. |
| Red Mesa Rally | 3 | The broken terraces and sloping lower rocks catch the low sun. | The repeated upright cacti and regular bedding give away the construction. Dust can turn the red body brown. |
| Alpine Pass | 3 | Slate flanks and light snow lines give the mountains scale. | Repeated fir silhouettes, a hard lodge edge and a pale cloud over the diffuser weaken the sense of contact. |
| Midnight Heights | 4 | Light from the sunset separates paint from the dark lane. The crossing has visible supports. | The same stepped top repeats in the skyline. Too many windows have the same brightness. The gallery still forms a large bar over the road. |
| Neon Loop | 3 | Warm interior lights break up the cold glass. The tower bands are narrower and the arena sign recedes. | The cylinders keep the same spacing between light bands. Road highlights run too far in parallel. |
| Orbital Run | 4 | Roof lights, panel scale and glass separate the hangars from the hills. | The apron is flat and bright. Repeated rockets and the same red bands compete for attention. Collision sparks can obscure the car. |
| Live garage | 3 | The gold flames, wheels and splitter read clearly against darker asphalt. | The visor is still milky. The bay and crew look stiff. The trees behind the timing line at Lakeside form a bright row. |

In the last Cape start sample the lower-right patch measured RGB 62,69,99
with roughly 8 to 12 levels of spread. The red car still has broader,
softer highlights than the painting. Near its upper edge the canopy starts
at about 49% of the frame height. Moving the camera lower alone would hide
more of the opponents. Recheck sight lines, motion and the approach to a
turn together before changing this again.

**No visual acceptance yet.** The next comparison should prioritize the
shoreline at driving height, the screen space occupied by repeated shapes
and the contrast on paint in shadow. Verify the foreground frame budget
with the same browser and grid before increasing scene complexity.

## Round 6 priorities after the owner rejected Round 5

**Semi-realistic 3D, realistic proportions and lighting, simplified details,
a mature racing feel.** Look at the real frames at road speed. The Cape
comparison changed my assessment of the last round. Matching a patch of
asphalt did little for the overall sense of scale.

At the bend the two palms on the right have the same elbow halfway up.
Their fronds read as dark, closed triangles. The same crown repeats in
miniature almost to the vanishing point. The sector makes the cloning
especially clear. The fence, bare grass and a thin row of trunks make three
parallel stripes. The lookout appears perched on tree tops. Farther back,
a single blue mountain edge meets a few blurred white patches.

The painting uses a close cropped trunk to frame the left. Light goes
through the leaflets. One crown stands against the sky on the right, with a
smaller one lower behind it. A low band of leaves and broken stone joins the
base to the rail. The ocean makes a bright opening. The cliff, bridge and
lookout overlap and read as one place. The next ridge loses contrast but
keeps its sunlit rock planes. Each distance has a different job.

| Priority and scene | Near edge | Middle distance | Far shape and value |
| --- | --- | --- | --- |
| 1 Cape | Replace the bent pipe and solid leaves with a leaning, ringed stem and separate feathered sprays. | Break the rows, open water between trunks, shade the bank. | Tie the lookout to stone. Keep a pale blue gap across the bay. |
| 1 Lake | Replace identical Y forks with a low limb, smaller forks and light through the crown. | Leave a break under the canopy to see the bridge. | Reduce the scale of trees on rock and show sun and shade on distant folds. |
| 1 Blossom | The pink crosses show planar seams in all three views. Grow clusters along dark spreading limbs. | Separate groups with green ground and a clear view of the temple. | Layer the orchard against cooler wooded cuts. |
| 2 Pine | The dark grove reads like broadleaf foliage. Give it pointed tips and lit boughs. | Set the lodge behind smaller firs and vary heights at the bend. | Let the mountain show through the forest. |
| 2 Alpine | The same snow tree repeats with a brown stick through it. | Vary the droop and width of branches along the bank. | Break up the flat blue peaks behind the sharp slate. |
| 2 Mesa | The upright plants have square elbows. Use ribs, rounded arms and low scrub. | Keep dry gaps through the ochre floor. | Separate the dark base of each buttress from the distant warm haze. |
| 3 Midnight | The street trees are brighter than the offices. Use deeper leaves. | Reduce the wall of identical shop windows. | Break up the identical stepped crowns against the sunset. |
| 3 Neon | The glass and roadside lighting compete. | Give the ribbons different spacing and brightness. | Vary tower width and keep the skyline opening. |
| 3 Orbital | The apron runs straight to the wall. Keep a few low planted breaks at the rail. | Separate the light hangar walls and shadowed door recesses. | Recede the green mountains behind the launch complex. |
| Garage | The line of bright green balls through the gate dominates the live view. | Preserve the pit opening and sight lines. | Check the real background from every car choice. |

Review the same near trees in motion, from the garage and from both
cockpit and chase height. Keep the track samples and the six car rigs fixed.

### How Round 6 builds a view

```text
chase camera    rail       bank and branches       lookout       distant shore
     o ---------||---------/   /   /   ----- water ----| |-------- /\ ___ /\
                 sharp       light through gaps      overlap      cooler rock
```

* **Near.** A palm has a tapering trunk and 19 curved fronds. The newest
  stand up. Older fronds bend down and twist along the rib. A cutout
  on each curved surface separates the leaflets. The sun reaches the
  underside and the centre stays dark. The bark and crown share a root
  and turn together. They cast shadows near the car.
* **Middle.** Separate the broad crowns, flowering limbs and tiers of fir
  branches by how they grow. Give each a different outline and open space
  between groups. Lift the tips of a leafy spray, let snow weigh down the
  needles and leave a clear patch of ground at each lodge. Check whether
  branches cover the racing line, an arrow board or the roof of a house.
* **Far.** Sample heights on the triangles of the visible ground. A distant
  tree uses eight triangles folded around a shared base, with a cooler
  lower half. Groups on cliffs follow the rock shelves. The far side of
  the lake has its own belt of trees with gaps at the bridge. Test the
  base of each Alpine rock from below as the road descends.

All these surfaces use local geometry, procedural maps or existing credited
textures. The camera and traffic remain under the normal race loop. The
review saves a live setup image for each course once the six car thumbnails
are ready. Judge a close trunk in front of the sky and the same type of
tree on a bank. Both tests matter because the background changes how much
of the leaf outline the eye can see.
