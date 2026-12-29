# Silly Race Web — cartoon racing art direction

**Status:** owner-approved design language for the Web cartoon edition.
**Visual authority:** Concept A below, approved on 2026-12-28. It is a visual target,
not a screenshot of implemented gameplay. The native Unreal edition is outside
this art direction unless the owner explicitly requests it.

![Approved Concept A — cinematic cartoon lakeside racing](web-cartoon-concept-a.png)

## 1. The visual promise

A bright, expressive 3D animated feature-film world that is easy to read at racing
speed. Think sculpted, toy-like geometry, a sunny and playful world, richer depth
than generic low-poly scenery, and a confident graphic identity. Prioritize
silhouette, art-directed color, material response and composition over
photorealistic detail or expensive post-processing. The scene must be genuinely
three-dimensional and interactive, not a flat backdrop with a car overlaid.

- Rounded, generous forms with purposeful exaggeration; no stock cone forests,
  faceted cliffs, featureless plains, wire-like grass, or random prop scattering.
- Broad, readable masses first; hand-crafted medium-scale detail second; tiny
  texture noise last. Details should reinforce a shape and be visible in motion.
- Each track has its own landscape identity; the whole game belongs to one world.
- The original route layout, car identity and dimensions remain unchanged.
  Stylization changes visual treatment, not vehicle handling or geometry scale.

## 2. Color system

The following sRGB hex values are design tokens approximated from A, not exact
sampled material albedos. Rendered colors depend on light, exposure and shading.
Use hue families and tonal relationships, not the same flat fill everywhere.

| Role | Guiding swatches | Rule |
| --- | --- | --- |
| Sky and atmosphere | `#319CEB`, `#75C9F4`, `#D9EFFB` | Saturated cyan-blue sky above, light cool distance, no gray haze. |
| Clouds | `#FFF5ED`, `#D4E2F5`, `#A8BCD9` | White warm sunlit lobes, cool blue/lavender undersides. |
| Grass | `#A4C64A`, `#7CA638`, `#557E2F` | Warm yellow-green sun, rich green mids, darker green contact shade. |
| Pine needles | `#8CAF42`, `#477E38`, `#245D36` | Bright upper tips and broad deep-green shaded tiers. |
| Bark and wood | `#B67837`, `#765032` | Warm, softly shaded wood; no uniform brown cylinders. |
| Cliff sandstone | `#E5A28B`, `#C88072`, `#946B79` | Peach/ochre sun faces, warm pink midtones, lavender-brown recessed cuts. |
| Lake | `#27CEDB`, `#179EC8`, `#86E8ED` | Clear turquoise, deeper blue away from shore; bright broken glints. |
| Road | `#6B6979`, `#4D4D5D`, `#9D98A5` | Cool neutral asphalt keeps colorful cars legible; subtle directional grain. |
| Curbs and road edges | `#F34553`, `#FFF6E7`, `#FFCE3C` | Crisp red and cream kerbs plus golden yellow edge strip. |
| Track infrastructure | `#245DB1`, `#F8C52B`, `#DF5146`, `#F4F2E5` | Blue supports, warm timber, yellow directional accents, red/cream structures. |
| HUD | `#F22635`, `#FFD22E`, `#15304B`, `#FAFBFF` | Red brand, yellow emphasis, dark blue translucent cards, white numerals. |

Keep the environment bright but not washed-out. Reserve strong red, white and
yellow accents for racing infrastructure, signs, HUD and key interactions.
Avoid oversaturated neon foliage, muddy shadows, pure-white overexposure and
strong global color filters. Do not turn every biome green: translate its own
palette through warm highlights, cool shadows and readable saturated accents.

## 3. Shapes and landscape vocabulary

| Element | Required visual treatment |
| --- | --- |
| Evergreen trees | Hand-sculpted pine silhouettes: wide overlapping, scalloped and curled bough tiers, rounded tapered tips, visible branch/trunk structure, directional shading on the undersides. Mix height, lean, tier count and crown width. No stacked primitive cones. |
| Other trees and shrubs | Overlapping rounded canopy masses and irregularly arranged leaf clusters, softly shaded lobes, visible trunks and warm/cool leaf tones. Vary species in natural groups with negative space. |
| Ground | Rolling, soft grassy slopes. Thick green edges, low clusters of grass, shrubs and occasional flowers near roadside; no dense noise that obscures navigation. Ground props have believable contact shadows. |
| Hills and cliffs | Oversized sculpted sandstone masses, rounded shoulders and layered terraces. Vertical grooves, broad flat faces and curved seams; caps of green turf drape over edges. Warm faces, cooler recessed creases. Vary scale and silhouette. Avoid long identical walls and random pyramids or angular rocks. |
| Water and shore | Blue/turquoise animated water with subtle reflection/refraction impression, shallow cyan edge and coherent distant color. Broken highlights, gentle ripples and visible shore contact. Curved grassy headlands, low rocks and reeds integrate land and water. |
| Clouds and sky | Puffy sculpted cloud groups with varied size and soft layered shading. Distant mountains shift toward cool blue as atmospheric depth increases; no flat empty sky or repeated white blobs. |
| Bridges and architecture | Rounded robust 3D forms, deliberate structural details. Lake bridge has open pale arches and consistent surfaces; grandstands have stepped seating, painted fascia and curved red/yellow awnings, not tiny box rows. |
| Roadside racing | Red/cream curbs, yellow edge lines, blue posts and warm rounded rails. Blue rounded-rectangular signboards with bold yellow chevrons oriented along the route. Painted race branding, readable flag shapes and ordered lamp posts. |
| Audience | Expressive small bunnies, bears, cats and dogs, with distinct ears, rounded faces, bodies, visible eyes and excited gestures. Cluster naturally in stands; choose varied believable sizes and friendly colors. Never an undifferentiated repeated silhouette wall. |
| Cars | Existing model geometry, identity, livery and believable dimensions; art-directed smooth shade, cohesive clear coat, bright but controlled reflections, readable shape, grounded tires/contact shadows. Use appropriate LODs for distant rivals. |

Near the camera, foliage and roadside furniture should overlap, form depth and
cast soft shadows. Middle ground tells the story (fans, boats, pavilions and
interesting track-side landmarks); background is a composition of varied larger
forms. Deliberately frame bends with scenery in both directions. Avoid placing
obstacles in the track or hiding signs/visibility behind scenery.

## 4. Lighting, material and motion

- Warm neutral daylight from a clear sun direction, cool soft ambient fill,
  smooth material falloff, crisp but softened contact shadows; stronger direct
  shadows under cars/trees rather than generic black patches.
- Use simple, coherent roughness, vertex color and baked/instanced shading
  where suitable. A smooth rounded silhouette plus tonal gradients does more
  for feature-film quality than high-resolution noisy textures.
- Primary cars, road edges and navigation remain readable at racing speed.
  Use lightweight camera-relative streaking/directional world motion blur
  that grows with speed; road and peripheral landscape imply movement, while
  car, HUD and near-center racing information stay sharp. No ghosting,
  full-screen mush or blur at low speed/stationary. Allow low-quality fallback.
- Keep fixed attractive daytime clear lighting in Web; no weather or
  simulation modes reintroduced as visual features.
- Use real Three.js geometry/material effects. Never use a photo overlay or
  render a single point of view that falls apart at different camera angles.

### Vehicle finish review

- Look at the whole car at normal chase distance first. The bright tops of
  the fenders, the shaded gaps beside the driver and the dark underside
  should still read when a rival pulls away. Check that the wing casts a
  soft patch of shade on the body and that trim follows the existing livery.
- Look for broad warm highlights that move across curved panels as the view
  changes. Keep cool fill on the shaded side and stronger shade near the road.
  Preserve color in the highlights, especially on white and silver panels.
- Paint gets the strongest gloss. Keep printed graphics legible under it.
  Use softer highlights on trim and a faint sheen on rubber. Check the tire
  contact patches, including the middle pair on Star.
- In setup, check the eyes and expression through both the canopy and the
  helmet visor. In the cockpit, turn off the extra face light, keep the
  windshield clear and check the steering wheel and instruments.
- On Polo and Mazda, look for a clear break between the silver doors, blue
  glass and dark tires. Keep the lamp shapes and badges legible. Check the
  change in brake lights when pressing and releasing the brake.
- Compare all nine vehicles in setup, chase, close and cockpit views.
  Check the setup camera after automatic framing. For a fair comparison,
  also capture the new body from the previous camera position and angle.
- Keep the source meshes and shared dimensions intact. The Web display
  can reshape the shell around the original rig. Check the visible wheel
  centers, tire contact and steering at full lock. Keep each car's livery,
  original cockpit fit, collision shape and handling. Count the extra
  Web parts in the 75,000 triangle budget for each distant pig racer.

For repeatable parked shots, set `OCTANE_URL`, `OCTANE_DEBUG_PORT` and a
private `OCTANE_SHOT_DIR` for each run. Save the output to compare camera
and model transforms. Run moving eight-car tests separately.

```sh
CARTOON_FINISH=1 CARTOON_GRID=1 CARTOON_ITEMS=0 CARTOON_CAR=rotate \
  CARTOON_COURSES=lake,lake,lake,lake,lake,lake,lake,lake \
  node test/cartoon-race-browser.mjs
```

## 5. Interface art and visual hierarchy

A is the default race HUD, with a deliberately unobtrusive visual footprint.

- **Top left:** angled red SILLY RACE brand badge; adjoining dark translucent
  lap pill, large white italic type, current lap yellow.
- **Top right:** compact rounded blue translucent full-loop map, white route
  with dark outline, checkered finish marker, distinct racer dots and a
  prominent player marker. Preserve correct route/progress for every track.
- **Bottom right:** slim dark angled speed panel, bold white italic speed,
  small km/h, yellow gear outlined on the right, multicolor horizontal
  segments under the speed. Maintain readable information at a glance.
- Secondary race status/position/time, assist and items use compact contextual
  UI. Pause contains help and detailed controls; telemetry remains optional.
  Never hide important interactive information or gamepad functions.
- Typeface: bold, sporty, slightly italic display numerals/headings, clean
  sans serif for controls. Soft rounded corners, restrained outlines,
  graphic color accents. Reuse one visual token system across selection,
  loading, settings, pause and results. No giant panels blocking the track.

## 6. Performance and technical constraints

- Prioritize smooth physics and predictable input; preserve all nine routes,
  eight-car grid and item/collision behavior. Avoid expensive high-detail
  geometry in distant scenery; use instancing, merged batches, LOD, culling
  and shared materials/textures. Scale shadow and effects costs by quality tier.
- Use low-cost shading and geometry deliberately; do not increase batch count
  or memory without measurement. A Mac M4 Pro should be able to approach the
  owner's 100 FPS goal; 60 Hz headless measurements are capped and are not
  100 FPS proof. Measure actual GPU path/frame times and long-race behavior;
  distinguish software renderer results.
- Preload selected cars and world before showing gameplay. No late white
  models or texture pop-in. Don't introduce photo composites, copyrighted
  extracted art, unapproved model publication, or new engine/framework.

## 7. The art review checklist

For every new or revised Web course/asset/interface:

1. Compare against the Concept A reference, not the previous code alone.
   Track-specific motifs can differ, the shape/color/light grammar cannot.
2. Capture actual game frames at matching chase camera, resolution, speed and
   daylight: at least two corners, a straight, a close foreground tree/prop,
   and a distant scene; include other relevant cockpit/camera views.
3. Review silhouettes, size, spacing, contact shadows, road/curb readability,
   color palette, texture and animated effects. Inspect the HUD at a glance.
   Identify mismatches element by element and correct them before calling
   a visual pass complete.
4. Test eight-car gameplay on all nine tracks, controller/keyboard access,
   map racer positions, HUD scaling, item effects, optional low-quality
   paths, a full race, and static build/automated regression tests.
5. Present actual rendered before/after screenshots and measured results,
   explicitly noting anything not yet verified. A concept render is never
   evidence of implementation. Do not claim exact parity simply from passing
   unit tests.

The owner approved the A visual direction and requested it be the durable Web
design language. Changes to this language should be deliberate and reviewed,
not accidental drift toward photorealism or simplified stock low-poly scenery.

### Menu extension: generated Concept B (2026-12-29)

The owner requested new AI-generated interface concepts after reviewing the
actual title and garage. Concept B extends A, not replaces its driving HUD.
Keep live park/track rendering, real scale, vehicle poses and the shared
physics; do not use generated scenes as production background textures.

- Title: oversized angled red logo, cream lettering, racing checker accent,
  a gold raised Press Start button, and a large grounded car on the right.
- Main: navy left-side gradient, cream beveled action cards with dark red
  display type, gold primary Play; concise Online, Settings, Car and Circuit.
- Garage: cream spec plate, accurate numbers, compact stylized car badges,
  clear selected check and Continue. Keep the car as the visual focus.
- Race setup: cream track/rules card and actual route map with circuit arrows,
  accessible laps, grid, difficulty and power-ups. No weather or mode selector.
- Multiplayer: matching cream entry card, owner-only creation remains gated,
  room password remains protected, readiness and player roles come from the
  server; separate roster and configuration in lobby. Spectator controls
  use the same gold/cream/navy palette. Never invent player readiness.
- Tokens: cream #fff4da, gold #ffda20, red #c71930 and navy #18345a.
  Use bold italic display typography, thick rounded silhouettes, warm
  bevel shadows, high contrast and generous spacing. Maintain keyboard and
  gamepad interactions, accessibility and lightweight rendering.
- The generated mockups are local design references in .cartoon-review;
  they are not in-game screenshots or shipping vehicle art.

### Reviewing the live menus

The title uses a front view and the main menu looks over the rear wing.
A single low-detail rival appears in these two views. It uses the track pose
and stays separate from the race grid. Parked shadows refresh when the
composition changes. The garage fits the projected car inside the space above the nine cards.
Check tire contact and clearance around the wing when switching models.
The small badges are original vector illustrations. Keep private models
and captures out of the repository and release package.

The track picture comes from a separate draw of the active preview world
with the car hidden. The map uses the actual route, rotated to fit the card.
The lobby only shows the picture when its track matches the loaded preview.
During preparation, count loaded drivers separately from local asset progress.

Validation: Web unit tests, static build, menu-to-race WebAudio browser
smoke, and local two-human plus spectator browser flow passed (five spectator
cameras). Run the UI-specific multiplayer smoke with `OCTANE_UI_ONLY=1` and
`OCTANE_GRID=2`. The current legacy Go server fills AI seats using its historic
vehicle roster, which includes cars excluded from this edition. A mixed
human/AI cartoon room needs a versioned cartoon-specific server roster;
the client now reports an incompatible roster rather than silently stalling.

### English presentation

Use English throughout the Web edition's built-in interface. The six hero
racer display names are Flame Tiger, Sonic Leopard, Crimson Mirage,
Thunderwing, Frost Phantom and Starfall. Define them in
`src/vehicles/cartoon-names.mjs` and reuse them across the garage, race HUD
and online lobby. Do not change the stable vehicle IDs or authentic model
badges and credits. Player-chosen names are not restricted by UI language.

Pelican Sprint is the ninth selectable racer: a procedural teal-and-gold bicycle with a cream-feathered rider, animated pedals/lean, rounded toy-enamel frame and expressive eyes. Preserve the original bicycle contact points and physics. Race grids still have at most eight entrants.
