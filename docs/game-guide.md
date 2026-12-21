# Octane GP

The solo garage opens with the **McLaren F1 at Lakeside GP**. Pick
**Alpine Pass** at the top to drive in the mountains. Press **A** or **D**
to choose the [Ford Puma Rally1](../index.html?car=puma&track=alpine&items=off&mute=1).
Both cars can race on either solo track.
Use [`?full=1`](../index.html?full=1) for the other cars, rivals, items,
courses and idle demo.
The game runs locally in a browser with Three.js.

With no URL parameters, the game launches McLaren at Lakeside in Simcade
Sport, in clear daylight with full graphics, motion blur and sound enabled.
The idle demo and drive assist start off; the race opens in the cockpit.
Simcade supports McLaren and Puma on Lakeside and Alpine; other combinations
use Arcade. Add `?full=1` for the mixed grid, or `?engine=arcade` to
explicitly use the Arcade driver.
Add `&physicsDebug=1` to a Simcade test to see road triangles, barriers, wheel
rays, forces and body contacts while driving.
Choose Fun, Sport (default), Pro or Simulation under Driving mode. Fun uses the original Arcade driver, including its drift controls; Sport uses the tuned Simcade grip, drift assists and stabilized camera. Pro and Simulation retain their original profiles. Simcade-specific setup, telemetry and assist settings are available only in the physical modes. Switch between Fun and the physical modes in the garage; switch between Sport, Pro and Simulation and adjust individual assists while paused. Adjustments apply to the current page session; reload starts from the launch options.
Sport, Pro and Simulation share a stabilized driving camera, with reduced horizon roll, pitch and G-force shake. Camera smoothing and shake can also be adjusted there. Set either to 0% for immediate camera motion or no extra shake, respectively. The camera never changes the physics or assists.
For the Puma, choose Asphalt, Gravel or Ice / snow in the
garage. The default setup follows the selected track until you choose one.
The setup is locked during the race. Use `setup=auto|tarmac|gravel|snow`
and `mode=fun|sport|pro|simulation` to override the corresponding defaults.
Slow down for the loose snow at the road edges and the ice
near the gallery and bridge. Space applies the physical rear handbrake.
In a Simcade McLaren session, Space switches between low-drag X mode and
high-downforce Z mode. Braking or a strong turn returns to Z mode.
Backspace requests a Simcade rescue to the last safe road position.
The short recovery wait counts in race time. R restarts the whole race.

On rally courses, B enables an assisted driver with braking anticipation, a safe apex line and intentional handbrake drifts for the Puma/Kestrel in Fun and Puma in Sport. It plans the corner entry speed from curvature, keeps the slide under power until the bend’s actual exit approaches, and recovers earlier if the projected line is unsafe. Sport on Alpine with Ice / snow setup uses a WRC-style line: a faster, later entry into tighter bends, a stronger handbrake flick, sustained power and a larger physical slip target that tapers with road margin and the approaching exit. Fun uses the Arcade model. Manual driving, Pro and Simulation keep their existing tuning. It avoids deliberate slides when traffic, road edges, airborne wheels or an unsuitable snow setup make them unsafe. Press B again for normal manual control.

Press T to show or hide the optional Simcade telemetry while driving. The
vehicle readings and wheel diagram share a compact dark motorsport panel on the left (about 10–11% of the game view). The two long pedal meters, signed steering marker, tachometer and G-force dial show actual input/telemetry. The gear is explicitly labelled.
The top-down car diagram shows each wheel's load, slip, suspension travel
and ground surface. Green means grip, amber means sliding, red means high
slip, and blue means airborne or unloaded. The front tires show the actual
steering angle.
Press Y while it is visible to switch between compact and detailed views.
The detailed view includes individual wheel forces and the last 30 seconds
of actual driving data.

Use `lowfx=1` to reduce scene cost. On Lakeside and Alpine it keeps lightweight motion blur unless you explicitly pass `blur=0` or the compatible `sharp=1`. Full graphics has not been verified at a stable 100 FPS; the display and browser can also limit the displayed refresh rate.

## Play

Run `./serve.sh` and open [the garage](http://127.0.0.1:8123/index.html). Use a keyboard and a WebGL browser. A local web server loads the JavaScript modules and textures. There is no build step.

The loading screen shows **0% to 100%**. It stays up until the selected car
is ready to see. You can switch cars without another loading screen.
Drag the car to turn it. Click a track name to see the
track beside the car. Press **Q** or **E** to switch tracks. Open
**Controls** for the keys.

Choose your laps, weather and time of day, then press **Enter**. A second
loading screen covers the full car and track build until the grid is ready.
Restarting a race reuses the same track.

- Pick **Clear** or **Rain** and **Day**, **Dusk** or **Night** on any track.
  The default start is clear daylight. At night, lights line the track.
- Rain adds falling drops, wet roads and tire spray. **Arcade grip and braking
  stay the same.** The developer Simcade mode uses wet asphalt grip. On
  Alpine Pass rain replaces the falling snow.
- Race settings start from explicit URL values or the game defaults, not old browser preferences. You can open a
  [rainy night at Lakeside](../index.html?time=night&weather=rain&items=off&mute=1).

Press **C** to cycle through **Cockpit → Chase → Close → Cockpit**.
Close brings the camera lower and nearer to the rear wing. Press **B** for
an assisted lap. Look for rocky islands and birds from the bridge, then
follow the cabins back through the pines.

The McLaren steering wheel displays gear, speed, engine speed and shift lights.
The McLaren driver pulls the right paddle to shift up and the left paddle
to shift down. In outside views, look at the lower right for the gear, speed,
RPM and **15 shift lights**. Each front wheel spins on a tilted axle
while the blade above it follows steering alone. The paint reflects the
moving scenery and the rear lamps brighten under braking.

In the **Puma**, watch the digital dash for speed, gear, RPM and shift
lights. The right hand works the shifter. To drift, drive above **36 km/h**,
steer and tap **Space** with assist off. The left hand steers while the
right hand pulls the red lever. Hold **Space** to keep the lever back.
Release it to let the lever spring forward and the hand return to the wheel.

The game draws a fixed **1920 × 1080** picture. The browser fits the whole
picture into the window and fills any spare space with black bars.
Use [low effects](../index.html?lowfx=1) for **1280 × 720** with fewer
reflections, shadows and camera effects. Use `?sharp=1` to turn off driving
motion blur.

## Startup overrides

Use only the options you want to change. For example, `?time=dusk&mute=1`
keeps Simcade, the car, full graphics and motion blur, changes the time,
and starts muted. Use `0/1` or `off/on` for switches; legacy bare
`mute`, `lowfx` and `sharp` mean enabled. Invalid choices use defaults.
The old `sharp=1` alias still wins over `blur=1` for conflicting links.
Vehicle paint can be saved locally, but saved race values and driving
preferences do not override a new launch.

## Alpine Pass

[Open Alpine Pass in solo mode](../index.html?track=alpine&items=off&mute=1).
The **7.69 km** loop climbs about **149 m** from the ski village to the pass.
Expect tight turns on packed snow. Brake early, especially in the McLaren.
The yellow jump boards mark six crests. The first is about 416 m from the start.

| Distance | What to look for |
| --- | --- |
| Start | Follow the lights past the wooden chalets and clock tower. |
| 1–2 km | Climb through snow-covered firs, under moving gondolas and around two hairpins. |
| 3 km | Cross the high pass. Watch for the jump and the summit sign. |
| 4 km | Follow the lamps through the open-sided avalanche shelter. |
| 5–6 km | Take the downhill bends, then cross the 352 m red steel viaduct over the frozen reservoir. |
| 7 km | Turn back through the forest and follow the village lights to the finish. |

## Full garage

The following track links and multi-car features use `?full=1`.

| Track | What to expect |
| --- | --- |
| [Cape Zephyr](../index.html?full=1&track=cape&car=comet&view=track) | 3.68 km of coastal asphalt. Watch the lava beast and the stone ape spar beyond the first right turn. |
| [Blossom Pass](../index.html?full=1&track=blossom&car=duck&view=track) | 3.64 km of gravel with four jumps, red gates, drifting petals and balloons. |
| [Orbital Run](../index.html?full=1&track=orbit&car=manta&view=track) | 4.08 km of night asphalt. Look for the launch pads, flying saucer and ringed planet. |
| [Red Mesa Rally](../index.html?full=1&track=mesa&car=rally) | 3.56 km of wide gravel turns through sandstone towers at sunset. |
| [Alpine Pass](../index.html?full=1&track=alpine&car=rally) | 7.69 km on packed snow. The Kestrel R5 has extra grip on this surface. |
| [Neon Loop](../index.html?full=1&track=neon&car=ferrari) | 3.06 km of city streets with three lit tunnels. Brake before the end of the long straight. |
| [Pine Ridge Rally](../index.html?full=1&track=forest&car=rally) | A morning gravel race with ten rivals. Watch for dust, log piles, hay bales and sharp turns through the pines. |
| [Midnight Heights](../index.html?full=1&track=city&car=duck) | A night race under elevated rail bridges. Follow the lit signs past shop windows, office towers and street crossings. |
| [Lakeside GP](../index.html?full=1&track=lake&car=f1) | A dusk run from the pits across a cable-stayed bridge and back through the pines. |

[See the cars and tracks](../previews/index.html). Each track link opens the garage with a suggested car. You can race any car on any course.

## Pelican Sprint and the race demo

[Ride the Pelican Sprint](../index.html?full=1&track=alpine&car=pelican&view=track) or [play the demo now](../index.html?full=1&track=alpine&car=pelican&demo=1). The bike matches the Ferrari GT on a straight with a top speed of 331 km/h. The fork steers, the pedals drive forward and the rider leans into turns. Press **C** for the outside view.

Wait **20 seconds** in the garage or click **Watch demo**. Twelve live shots show the selected track, with close-ups, flybys, item battles and slow motion. The demo uses items even if you switched them off for your race. Press any key or tap to return to the same setup. Press **Enter** to race.

## Race setup and handling

Open [Red Mesa Rally with the Kestrel R5](../index.html?full=1&track=mesa&car=rally&view=track). Set **Laps**, **Rivals** and **Paint** in the garage. Press **Enter** to race. Use **C** to see your car from behind.

- Choose **1, 2, 3, 4, 5, 8 or 10 laps**. The default is three.
- **Easy, Normal, Hard and Expert** change how fast your rivals take bends, how hard they accelerate and how quickly they change lanes. They look for room before passing and try to clear the other car before moving back.
- The Puma and McLaren keep their liveries. Set the paint for each other car separately. Switch cars to paint a rival. The browser saves your choices locally. A link with `?laps=1&difficulty=Hard` overrides only those two default settings.
- The full garage has 13 choices. The Puma and McLaren are player cars. Each grid has 11 different cars. You start in eleventh. The other ten start in random order. Restart keeps this grid. Return to the garage for a new draw.

### Race items

The **Race items** switch applies to everyone. Press **F** for the original item and **E** for your special skill. Each has its own recharge bar. Rivals use both. The E display shows the lock distance or the number of targets. No target means no charge spent. You can switch off items in the garage or open a link with `&items=off`.

- The Duck Kart drops an egg behind it. An opponent that touches the egg loses speed and slides. The egg breaks on contact or disappears after nine seconds. The Duck can drop another after six seconds.
- Every other car fires jets from the rear. They boost your speed up to the car's limit and slow down anyone following too closely. Jet range, power, color and recharge time vary by car.
- **Comet 36** has a strong orange burst. **Manta 82** has longer-lasting blue jets. Both are original open racers with seated pig pilots. Press **C** to switch between the cockpit and the outside view.
- Rivals use their items on straights or when someone follows closely. You cannot trigger an item in midair, in reverse or while recovering from an item hit.

| E skill | Racers | What it does |
| --- | --- | --- |
| Missile | Comet 36, Ferrari GT | Tracks the closest racer ahead within 105 or 150 m. A hit costs 46% of speed and knocks the rear sideways. Jump or shield at impact to dodge. |
| Ice | Manta 82, Kestrel R5, Puma | Hits up to three racers within 32 m or two within 23 m, including those behind you. Cuts speed by 58% and weakens throttle and steering for 1.8 or 2.2 seconds. |
| Lightning | F1, Golf, Mazda 6, Pelican | Jumps to two racers ahead, or three for the Golf. Cuts speed by 24% and interrupts power for 1 to 1.5 seconds. |
| Shield | Duck, Van, Truck | Blocks items and new crash damage for 3, 4 or 5 seconds. Cars can still push you. A shield stops a lightning chain. |

### Impacts

| Point of contact | What you feel |
| --- | --- |
| Front | Weaker steering, acceleration and braking. A hit near a wheel can pull the car to one side. |
| Side | A push, a change in heading and a short loss of grip. |
| Rear | The tail slides more when you turn. |

The game uses the shape, relative speed and mass of each car to estimate the impact. Sparks show where contact happened. Look at the bottom of the screen for the affected area. Handling gradually recovers over a few seconds. Another impact can extend that time. The bodywork keeps its shape.

### Rally jumps

**Pine Ridge has three crests, Blossom Pass has four, Red Mesa has five and Alpine Pass has six.** Look for yellow jump signs and pairs of marker posts. On Red Mesa the first crest is about 435 metres from the start line. Aim straight and try about 140 km/h. Try it slowly to feel the wheels stay on the ground. The exact takeoff speed depends on the slope and your direction.

The tires cannot turn or brake the car in the air. The display shows height during the jump and flight time when you land. The suspension compresses and rebounds, and the tires kick up dust. Hard landings cost speed. Rivals can jump too. A low gear helps the loaded truck start on the uphill side.

Look for marshals and moving flags at the trackside. Midnight Heights and Neon Loop have lit metro stops, and Neon Loop has emergency exits in the tunnels. The gravel roads have loose stones and plants along the banks.

## Animated track previews

[Open Track + car](../index.html?full=1&track=alpine&car=rally&view=track) or press **Q** or **E** in the garage. Each track uses the same route points as the race. The car takes up most of the preview. The small track has wider roads and taller hills so you can see the turns. The scenery is simplified.

- Change the car with **A** or **D** while the track stays in view.
- Drag the car to turn it. Drag the track sideways to rotate or up and down to tilt.
- Select **Garage** for a full view of the vehicle. Select **Track + car** to return.
- Press **Enter** to race the selected pair. If your device requests reduced motion, you can still drag both models.

## Controls

| Key | Action |
| --- | --- |
| Q / E | Switch tracks and open the animated preview |
| A / D or Left / Right | Choose a car in the garage or steer during a race |
| Drag across a model | Rotate the car or the track |
| Enter | Start the race |
| W or Up | Accelerate |
| S or Down | Brake or reverse |
| Space | Tap while turning to drift on any track. Hold to brake. |
| F | Use your race item |
| E while racing | Use your special skill |
| C | Switch between cockpit and chase views. The McLaren and Puma also have a close view. |
| V | Show or hide the live rear-view mirror in the cockpit |
| B | Toggle drive assist. The car drives itself while assist is on. |
| P or Esc | Pause or resume |
| G | Return to the garage while paused or after the finish |
| M | Toggle sound |
| R | Restart the race |

For driving with a standard gamepad, use the left stick to steer, the right
trigger to accelerate, the left trigger to brake, and the bottom face button
for the handbrake. Keyboard race actions remain available.

## Drifting on every track

[Watch the drift in slow motion](../previews/index.html#drift). The clip runs at 30% speed. You can also [see the three new tracks](../previews/index.html#new).

The rear wheels slow down as you pull the handbrake. The car leans into its suspension and the rear swings wide. Entry speed, steering, throttle and wheelbase change the angle. Loose stones bounce behind the tires and the tire marks fade as the dust settles. This is an arcade driving model tuned for a keyboard.

Try the [Kestrel on Pine Ridge](../index.html?full=1&track=forest&car=rally). Press **C** for a chase view so you can see the rear tires slide.

1. With drive assist off, pass **36 km/h** and turn into a bend with **A** or **D**.
2. Tap **Space** and release it. Hold **W** and steer into the turn to keep sliding. Holding Space longer slows the car.
3. To straighten up, lift off **W** or briefly steer the opposite way. The **DRIFT** gauge shows the angle between the car's nose and its direction of travel. It also counts the metres you slide.

All 13 vehicles can drift on asphalt, gravel and snow. Asphalt gives a tighter slide with tire smoke and rubber marks. Gravel gives a wider slide with dust and loose stones. Finishing position still decides the race.

## 1.5 update

The **rear-view mirror** appears after the start lights go out. Look for an amber light on either edge when a rival is close to that side of your car. Press **V** to hide or restore the mirror. It switches off automatically in chase view.

- At **Midnight Heights**, trains cross overhead between lit stations. The road reflects the actual buildings, signs and cars. The wet look is a visual effect. The tires still use the asphalt settings.
- On **Pine Ridge**, timber lodges mark bends in the forest. Watch the moving map and turn distances while you race. The mirror filters out dust so you can spot rivals.
- The old **Lakeside** Ferris wheel was removed in the solo update.

For slower computers, [open the lighter graphics setting](../index.html?lowfx=1). It lowers the resolution, disables dynamic shadows and road reflections, and starts with the mirror off. You can still turn the mirror on with **V**.

## 1.4 update

**Pine Ridge is a race against ten rivals.** Start in eleventh and use the turn hints to plan when to brake. For example, **LEFT 3 · 90 m** means a left bend is 90 metres ahead. A smaller number means a tighter bend. These are on-screen hints. The course has no solo mode.

The fictional **Kestrel R5 Rally** carries number 17. Look for the four extra lamps, vents, roof scoop, wider wheel arches, mud flaps and rear wing. Its five-speed gearbox and gravel grip are tuned for the game. All cars have less grip on gravel. The Kestrel has the most grip there.

The **Duck Kart** uses the F1 Prototype's acceleration, brakes, steering, gears and downforce. Its small body and wheels stay the same. The other choices are Ferrari GT, Mazda 6 Sport, Golf GTI, Family Van and Haul Truck.

The dash shows speed, gear and engine speed. Closed cars have a map that tracks your position. The rally cockpit adds a roll cage and a sequential gear lever. Gloved hands follow the wheel while the sleeves move from the elbows.

### Design references

- [Need for Speed Heat from EA](https://news.ea.com/press-releases/press-releases-details/2019/Race-Into-the-Night-in-Need-for-Speed-Heat-Available-Worldwide-Today/default.aspx) inspired the lit night streets.
- [DiRT Rally 2.0](https://store.steampowered.com/app/690790/dirt_rally_20?l=english) and [this guide to reading rally pace notes](https://www.pushsquare.com/news/2020/04/guide_dirt_rally_2_0_-_tips_and_tricks_for_beginners) informed the loose surface and turn hints.
- [Toyota Gazoo Racing's rally press kit](https://toyotagazooracing.com/pages/contents/en/assets/pdf/release/2017/wrc/0418-01/2017-media-kit-18042017.pdf#page=5) helped guide the rally hatchback proportions. The car and tracks are original game models.

## Files and tuning

See the [architecture and code map](../AGENTS.md#architecture-and-code-map)
for module responsibilities and how to extend a track or car.

- `src/app.js` controls the race and garage. `src/race/config.js` holds race
  settings and difficulty.
- `src/race/vehicle-physics.mjs` holds driving parameters and
  `src/race/race-dynamics.mjs` defines collision and suspension behavior.
- `src/tracks/courses.mjs` defines the routes. The scenes for Lakeside GP and
  Alpine Pass live in `src/tracks/lakeside/` and `src/tracks/alpine/`.
  Both use `src/tracks/structures.js` for bridges and timber buildings.
- `src/vehicles/catalog.js` holds model dimensions, paint and camera positions.
  `src/vehicles/mclaren-art.js` and `src/vehicles/mclaren-cockpit.js` control
  the McLaren. The Puma uses `puma-art.js` and `puma-cockpit.js`.
  Both use `vehicle-finish.js` for reflections and shadows.
- `src/render/conditions.js` sets the weather and track lights.
  `src/ui/garage.js` handles loading, the display size and car details.
  `src/vehicles/instruments.js` keeps the steering wheel and race display in sync.

## GitHub Pages

The GitHub Actions workflow tests and stages only the browser entry files,
modules, and runtime assets. For the same package locally, run
`scripts/build-pages.sh /tmp/octane-pages`. No bundler is required.

To deploy from this repository, select **Settings → Pages → GitHub Actions** and
push to `main` (or run **Build game and deploy Pages** manually). The workflow
runs the Node.js tests, builds `dist/`, and publishes the static site.

## Checks

Run the first command with Node.js. The browser checks use Chrome on macOS and the running local server. The last command drives a full gravel race with assist and checks the return to the garage.

```sh
node --test test/*.test.mjs
OCTANE_PREVIEW=1 OCTANE_DRIFT=1 OCTANE_FULL_RACE=1 OCTANE_URL='http://127.0.0.1:8123/index.html?car=puma&laps=1&items=off&mute=1' node test/cdp-test.mjs
OCTANE_FULL_RACE=1 OCTANE_URL='http://127.0.0.1:8123/index.html?laps=1&items=off&mute=1' node test/cdp-test.mjs
OCTANE_DEMO=1 OCTANE_BIKE=1 OCTANE_ITEMS=1 OCTANE_URL='http://127.0.0.1:8123/index.html?full=1&car=pelican&track=cape&items=off&laps=1' node test/cdp-test.mjs
OCTANE_DEBUG_PORT=9335 OCTANE_URL=http://127.0.0.1:8123/index.html node test/garage-test.mjs
OCTANE_PREVIEW=1 OCTANE_DRIFT=1 OCTANE_NO_WARP=1 OCTANE_URL='http://127.0.0.1:8123/index.html?full=1&track=mesa&car=rally&view=track' node test/cdp-test.mjs
OCTANE_FULL_RACE=1 OCTANE_ITEMS=1 OCTANE_URL='http://127.0.0.1:8123/index.html?full=1&track=cape&car=comet&laps=1&view=track' node test/cdp-test.mjs
OCTANE_FULL_RACE=1 OCTANE_URL='http://127.0.0.1:8123/index.html?full=1&track=forest&car=rally&lowfx=1' node test/cdp-test.mjs
```

## 1.1 realism pass

The garage now presents the selected 3D vehicle. Badges are drawn in code and
appear on the body and steering wheel. The car meshes and textures are original
simplified art, not licensed manufacturer assets or CAD.

| Class | Reference and visual cues |
| --- | --- |
| Formula prototype | [FIA 2024 technical rules](https://api.fia.com/sites/default/files/fia_2024_formula_1_technical_regulations_-_issue_7_-_2024-07-31.pdf). Open wheels, narrow nose, layered wing, sidepods, wishbones, halo and digital race dash. The power estimate is not a team specification. |
| Ferrari GT | [Ferrari 296 GTB technical release](https://www.ferrari.com/content/dam/ferrari-fcom/old/pdf/CS_296_GTB_final_gbr.pdf). 2.60 m wheelbase, wide rear shoulders, short curved cabin, slim lights and side intakes. 610 kW reference; mass is a running estimate rather than the published dry mass. |
| Mazda6 | [Mazda 2021 photo and press page](https://news.mazdausa.com/vehicles-2021-mazda6) and [model specification deck](https://news.mazdausa.com/download/2021-Mazda6-Spec-Deck.pdf). Turbo Signature sedan: approximately 2.83 m wheelbase, long hood, sloping trunk, shield grille with chrome wings, winged Mazda badge, analog instruments and separate upper screen. |
| Golf GTI | [Volkswagen Mk8 photo and press page](https://www.vw.com/en/newsroom/discover-vw/keeping-driving-fun-alive-in-the-2022-volkswagen-golf-gti-and-golf-r.html). Compact hatch, upright tail, slim headlamps and red grille line. DSG-inspired model. |
| Family Van | [Honda Odyssey photo gallery](https://automobiles.honda.com/2026/odyssey). Passenger minivan with upright higher cockpit, sliding-side door rail and kinked belt line. |
| Haul Truck | [Volvo FH reference](https://www.volvotrucks.com/en-en/trucks/models/volvo-fh.html). Cab-over, upright grille, high seat, three axle box-truck interpretation and a 90 km/h game limiter. 18 t is the assumed loaded mass, not an official curb figure. |
| Duck Kart | Fictional molded duck fairing on a short-wheelbase kart. No manufacturer claim. |

The dynamics use separate mass, power, rolling resistance, drag area, wheelbase,
grip and speed limits. Engine force is capped by traction and available power;
the F1-style car gains grip with speed. Combined braking and steering use a
shared grip budget in the player model. AI uses the same longitudinal model on
its existing racing lines. Handling coefficients are tuned estimates. This is
still arcade physics: no validated suspension or tire load curves, no simulated
hybrid deployment, and no claim of reproducing manufacturer test results.

The 1.1 lighting pass uses painted roughness maps, sky reflections, soft shadows,
floodlight pools, original pit facade and container-yard props, and ridged
terrain. Wet highlights are an art effect, not a separate wet-grip simulation.

## 1.2 graphics update

- All seven vehicles now have smoother body meshes, more detailed wheels and brake parts, shaped cabin glass, trim, and class-specific body details. The player cockpit also has updated instruments, gloves and dashboard geometry.
- The circuit uses real photographed asphalt, grass, concrete and a sunset sky. The asphalt has separate color, normal and roughness maps, which control its appearance under light. The updates include track safety fences, guardrails, braking signs, pit garage shutters, windows, seating and animated lake reflections.
- The garage has extra lighting and a class-sized camera. These are original browser-game meshes based on visual references, with hand-built shapes and materials. This update is a step toward a more realistic look, without a validated high-poly vehicle asset pipeline.

## 1.3 vehicle and scenery update

[View the in-game screenshots](../previews/index.html) for both angles of each car and race views.

Drag a car in the garage to inspect both sides. The garage lights reflect in the paint and glass. Press **Enter** to race and **C** to switch between the cockpit and chase views.

The road cars now have separate hood, fender, roof and window profiles. The [Ferrari 296 GTB side view](https://www.hdcarwallpapers.com/ferrari_296_gtb_2022_5k_6-wallpapers) and [Mazda6 photos](https://www.groovecar.com/research/2021/mazda/mazda6/signature-4dr-sedan/) helped guide the proportions. The Ferrari has a single high exhaust and raised panels around the engine cover. The F1 car has a new cockpit opening, steering grips, sidepods and suspension arms. The truck has a new cab and cargo frame. The Duck Kart has a striped helmet and a number plate. Brake lights brighten when the player or a rival brakes.

The original two-arch crossing and port scenery were replaced in the solo update.

### Visual references

- [Formula 1 W15 photo gallery](https://www.formula1.com/nl-NL/latest/article/gallery-every-angle-of-the-new-mercedes-w15-challenger.5tCeyYLld8ReOpck6CXMbD)
- [Ferrari 296 GTB photo gallery](https://www.caranddriver.com/photos/g39297399/2022-ferrari-296gtb-drive-gallery/)
- [Mazda6 Signature exterior photos](https://www.edmunds.com/mazda/6/2021/pictures/)
- [Volkswagen Golf GTI Mk8 exterior photos](https://www.caranddriver.com/photos/g31120238/vw-gti-eighth-generation-photos-info-gallery/)
- [Honda Odyssey exterior photos](https://www.caranddriver.com/photos/g63175049/2025-honda-odyssey-test-exterior-gallery/)
- [Volvo FH model gallery](https://www.volvotrucks.com/en-en/trucks/models/volvo-fh.html)
- Duck Kart is an original design based on a molded rubber duck fairing and small kart chassis.

### Local asset credits

The photograph-based material maps and HDR sky are from Poly Haven, under CC0. They are bundled locally, so the game does not require an internet connection to load them.

- [Asphalt Track](https://polyhaven.com/a/asphalt_track), Dimitrios Savva
- [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire) supplies the visible sky in `assets/coast.jpg`.
- [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky), Sergej Majboroda and Jarod Guest
- [Concrete Wall 003](https://polyhaven.com/a/concrete_wall_003), Dimitrios Savva and Rico Cilliers
- [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) supplies the rally gravel color and normal maps.
- [Leafy Grass](https://polyhaven.com/a/leafy_grass)

`assets/RGBELoader.js` is Three.js r160's HDR image loader, available under the MIT license together with `three.module.js`.

## Vehicle scale and garage previews

One world unit is one metre. The [catalog](../src/vehicles/catalog.js)
sets the size for the garage, player and rivals. The body width excludes
mirrors. Height excludes antennas. The wheels keep their radius and stay
on the road when the body is fitted. The camera keeps a steady distance
as you turn a car. It moves back for the long truck and, in the shorter
track preview, for the tall Pelican rider. The garage has no size labels.

| Vehicle | Scale reference |
| --- | --- |
| Ferrari GT | [Ferrari 296 GTB technical sheet, p. 15](https://cdn.ferrari.com/cms/network/media/pdf/CS_296_GTB_final_ita_update.pdf#page=15) |
| Mazda 6 Sport | [2021 Mazda6 sedan, including the front plate](https://www.mazdausa.com/static/manuals/2021/mazda6/contents/10020101.html) |
| Golf GTI | [Volkswagen Golf Mk8 GTI, Australian specifications](https://www.volkswagen.com.au/idhub/content/dam/onehub_pkw/importers/au/pdfs/showroom-brochures-live/golf/MY24.5_Golf_Full_Brochure_pdf.pdf#page=28) |
| Family Van | [2021 Honda Odyssey EX](https://hondanews.com/en-US/honda-automobiles/releases/release-fe66e016dfbb4b20cd0267afd104156c-2021-odyssey-specifications-features) |
| Puma Rally1 | [Ford wheelbase](https://www.fordpresse.be/content/documents/news/2022/2022_01_15_m_sport_ford_puma_hybrid_rally1_en.pdf#page=3) and [Rally1 width limit](https://www.fordrstteam.com/rallye/histoire-de-ford-en-rallye/ford-puma-rally1-hybrid/). Length and height come from the supplied model. |
| McLaren F1 Concept and F1 Prototype | Both use the [2025 FIA width and wheelbase limits, section 3.4](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=15). Each body has its own length. Height follows the concept model. [McLaren's specification](https://www.mclaren.com/racing/formula-1/2025/mcl39-technical-specification/) does not give full body dimensions. |
| Kestrel R5 | Original hatchback with the [Škoda Fabia R5 class width](https://www.skoda-motorsport.com/en/skoda-fabia-rally2-a-rally2-evo/). Length and spoiler height follow the game body. |
| Haul Truck | The [Volvo FH 6×2 rigid drawing](https://stpi.it.volvo.com/STPIFiles/Volvo/ModelRange/fh62rt3a_prt_prt.pdf#page=1) gives the cab height, front overhang, wheelbase and rear axle spacing. The game uses its own cargo box and a short rear overhang within the range in the drawing. |
| Comet 36, Manta 82, Duck Kart and Pelican Sprint | Original vehicles. The scale comes from their wheels, axles and bodies, including the riders. The Duck retains its short kart wheelbase and F1 handling. |

Both views use the same rotating 3D previews. The garage loads only the
smaller `-garage.glb` files for the imported cars. Other models use fewer
mesh segments and skip the player cockpit. The garage keeps up to three
previews and releases them at race start. Only the selected car gets a
full player model. Restart reuses it.

The preview files ship with the game. To rebuild them offline, run
`node scripts/prepare-garage.mjs` from the repository root with
`@gltf-transform/core`, `@gltf-transform/extensions` and
`@gltf-transform/functions` at 4.5.1, `meshoptimizer` at 1.3.0 and
`sharp` at 0.35.6. These packages are only for the optional art tool.

## Ford Puma Rally1

[Drive the Puma](../index.html?car=puma&items=off&mute=1) or
[enter a full grid](../index.html?full=1&car=puma&track=mesa&items=off&mute=1).
It uses the game's five-speed rally tuning and the Kestrel's items. Both
rally cars get extra grip on gravel and snow. On Lakeside GP and Alpine
Pass, the Puma and McLaren use the same live reflections and close-range
shadows with normal graphics settings.

[2021 | Ford Puma Rally1](https://sketchfab.com/3d-models/2021-ford-puma-rally1-b66d0653ceec4a9dbe9e51ef6e0153ce)
by [kevin (ケビン)](https://sketchfab.com/sohyalebret) is listed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The release includes the unchanged supplied file and
[artist credit](../assets/vehicle-previews/puma-credit.txt). The garage
copy has a lighter mesh and smaller textures. The game adjusts the finish,
glass and lights, rigs the wheels and cockpit controls and adds the dash,
gloves and sleeves.

## McLaren F1 Concept

Open the game with `?car=mclaren` to select McLaren F1 Concept. The original
F1 Prototype remains a separate option at `?full=1&car=f1`. Both can use the same
tracks. The high-detail McLaren is player-selectable and does not increase
the ten-rival grid. It shares the F1 driving and ability setup, but uses
its own livery, wheel meshes and cockpit camera.

The 84.3 MB game-ready GLB lives in
`assets/vehicle-previews/mclaren-mcl39.glb` and is part of the static build.
The game loads this file when you start a race in the McLaren.

**Asset credit:** [F1 2025 McLaren MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34)
by **shunqi**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
It is an original model with McLaren-inspired livery, not a scanned or
official McLaren chassis. The game resizes some textures for delivery,
rescales the model and splits the wheel and aero blade meshes for animation.
The cockpit view adds a curved carbon halo, instrument surround, mirror
housings and tire markings. The hands follow the wheel and the shift paddles.
With the rear view on, both side mirrors show their side of the road behind you.
The fabric in `assets/mclaren/glove.webp` is an original texture made for
Octane GP with OpenAI image generation and converted to WebP. The steering
wheel, gloves and lamps use extra Three.js geometry.
The race GLB is unchanged. The garage copy has fewer triangles and smaller textures.

The Three.js r160 loader and geometry utilities are under the existing
MIT notice in `assets/THREE-LICENSE.txt`.

### Lakeside GP visual references

[Playground Games on sky capture](https://www.youtube.com/watch?v=sSrlShtesSU)
and [Simplygon on Forza Horizon 5 scenery](https://www.simplygon.com/blog/324fd07d-4706-4599-8e49-0521d739afe2)
informed the use of a photographed sky, layered terrain and grouped roadside
meshes. The bridge, pit buildings, road markings and flags are original
Three.js geometry and canvas textures. The sky uses the existing Industrial
Sunset panorama with a separate sun disc and warm light.

### Lakeside GP and Alpine Pass art credits

Lakeside GP uses four original textures made for Octane GP with OpenAI
image generation and converted to WebP in `assets/lakeside/`. The game
wraps `woodland` around the distant shore. It maps `granite` onto the rock
faces and `verge` onto small groups of roadside plants. The road combines
`tarmac` with the existing normal and roughness maps and adds rubber marks.
On all courses, shadows fade out at the edge of the sun's coverage.
Thin branches keep more of their shape in the distance.

Alpine Pass uses nine original textures generated for Octane GP with OpenAI
image generation. The game loads the WebP copies in `assets/alpine/`.
The three panoramas (`valley`, `vista` and `glacier`) wrap around the course.
`snow` and `powder` cover the road and banks. The game blends `slate` with
snow on rock ledges and uses `timber` on the chalets. `fir` and `spectators`
are transparent cutouts. The trees use crossed planes that cast shadows.
The stone barriers also use the Rock Face 03 texture credited below.
The route, viaduct, ski lifts, village and signs use original Three.js
geometry and canvas drawings.

These [Poly Haven assets](https://polyhaven.com/license) use **CC0**. They can be
modified and redistributed, including for commercial use.

- [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) by Rob Tuytel and Rico
  Cilliers. The three trees were rendered in Three.js with an orthographic
  camera, transparent background and directional shadows. Only the three
  768 × 1536 WebP renders ship in `assets/lakeside/pine*.webp`.
- [Rock Face 03](https://polyhaven.com/a/rock_face_03) by Dario Barresi and
  Rico Cilliers. The original 2K diffuse and 1K OpenGL normal maps are
  `rock.jpg` and `rock-normal.jpg`. The scene tints them in the shader.
- [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) by Amal Kumar.
  The original 2K diffuse map is `mountain.jpg`. The terrain uses it at two scales.
- [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) by Rico Cilliers
  (model) and Rob Tuytel (photography), [CC0](https://polyhaven.com/license).
  The game uses two transparent 768 × 1536 WebP renders made in Three.js
  with an orthographic camera and directional shadows. The source model
  stays outside the game. These renders are `assets/lakeside/fir0.webp`
  and `assets/lakeside/fir1.webp`.
