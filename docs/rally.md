# Polo WRC Edition and Fabia R5

[Drive the Polo](../index.html?car=polo&demo=0) ·
[Drive the Fabia](../index.html?car=skoda&demo=0) ·
[Garage and cockpit photos](../previews/index.html#rally) ·
[Model credits](asset-credits.md) · [Rebuild the art](vehicle-art.md#rebuild-the-polo-and-fabia)

Both cars are in the four-car solo garage. Old `car=rally` links select
the Fabia. The default remains McLaren at Lakeside. On Lakeside and
Alpine, Sport, Pro and Simulation use each car's own Simcade preset.
Fun, the other seven tracks and computer rivals use Arcade. Both cars
have their own Arcade data too.

## What to expect

The Polo changes direction faster, pulls harder and shifts with paddles.
The Fabia has longer pauses between gears, softer rear roll control and
more rear grip. Its driver moves the silver sequential stick. Gear changes
are automatic. On both cars the right glove takes the red handbrake when
you press **Space**. The left hand keeps steering. Use **T** for live
telemetry and **C** for the other views.

## References and estimates

The Polo body is NDesigns' custom “WRC Edition 2022” model. It is not an
official 2022 WRC entry. The physics reference is the 2015–16 Polo R WRC.
See [Volkswagen Motorsport, page 35](https://rally.ie/uploads/2016/12/22/ce7877b8d6b05d2dd2281789675f2628a42140ca.pdf#page=35).
The Fabia uses [Škoda Motorsport's original R5 specifications](https://www.skoda-motorsport.com/en/skoda-fabia-r5/)
and the [2015 wheelbase listed by Auta5P](https://auta5p.eu/katalog/skoda/fabia_r5_01.php).
For power we use Škoda's figure.

| Reference | Polo R WRC | Fabia R5 |
| --- | --- | --- |
| Turbo inline four | 1.6 L, 234 kW (318 PS) at 6,250 rpm | 1.62 L, 210 kW |
| Peak torque | 430 Nm at 5,000 rpm | 420 Nm |
| Minimum mass | 1,200 kg | 1,230 kg |
| Length × width | 3,976 × 1,820 mm | 3,994 × 1,820 mm |
| Wheelbase | 2,480 mm | 2,470 mm |
| Sequential gearbox | Six speeds, hydraulic paddle | Five speeds, manual lever |
| Drive | Permanent AWD, nominal 50/50 | AWD with no centre differential |

Both references have mechanical axle differentials. The game uses a
limited-slip model on each axle. It approximates the coupling by moving
torque between axles with wheel speed, with a stronger lock on the Fabia.
The handbrake cuts rear drive so the front can still pull. While the
rear drive is disconnected, only the front wheels set the coupled engine
speed. This keeps locked rear wheels from forcing a downshift. Neither car
uses hybrid power. The suspension models spring and damper forces at each
wheel. It simplifies the Fabia's McPherson geometry.

| Game settings | Polo | Fabia |
| --- | --- | --- |
| Running mass, adding 80 kg | 1,280 kg | 1,310 kg |
| Front weight | 55% | 57% |
| Height without aerial | 1,356 mm | 1,430 mm |
| Track / rolling radius | 1,610 / 303 mm | 1,572 / 322 mm |
| Travel on asphalt / loose surfaces | 180 / 275 mm | 165 / 260 mm |
| Idle / limit | 1,450 / 7,500 rpm | 1,250 / 6,900 rpm |
| Final drive / shift time | 4.25 / 45 ms | 4.16 / 95 ms |

Polo height, track and travel follow the press kit. Fabia height and
track use the fitted model. The remaining setup values, gear ratios,
torque between known points, aero, tyre forces and [engine sounds](audio-system.md)
are game estimates. See the [two presets](../src/simcade/presets/rally.js).
The Polo's published 0–100 km/h time is about 3.9 seconds. Speeds around
200 km/h are a reference, not a guaranteed speed on every setup.

## Model and paint

The No. 24 blue and white design takes its colour direction from the
[2015 Polo launch](https://speedcafe.com/news/volkswagen-uncovers-2015-wrc-fighter/).
No. 17 uses the green, black and white of [Škoda in Sweden](https://www.skoda-motorsport.com/en/wrc-sweden-home-rally-tidemand-andersson/).
The lines, numbers and Octane GP team lettering are drawn offline for
each shell. Each side has its own UV panel. The glass, lamps, hardware
and tyres use separate materials. Both cars use the live rear view for
the two side mirrors with different crops. They share one rear camera.

| GLB | Source size | Race size / triangles | Garage and rival size / triangles |
| --- | --- | --- | --- |
| Polo | 119.1 MiB | 16.6 MiB / 611,691 | 4.4 MiB / 184,316 |
| Fabia | 35.5 MiB | 15.4 MiB / 204,843 | 6.2 MiB / 78,322 |

Counts include repeated wheel meshes and exclude the added game cockpit.
The race livery is 4096 × 1536. The garage uses 2048 × 768. The game
adds separate wheel pivots, cockpit controls, hands and live instruments.

The staged files matched all four worktree GLBs byte for byte. They use
JPEG images. The garage measured 3.976 × 1.820 × 1.356 m for the Polo and
3.994 × 1.818 × 1.428 m for the Fabia, excluding the aerial. A static
check spun each tyre through 32 angles about its axle. The lowest vertex
stayed within 2.42 mm of the ground on the race models and 2.82 mm on
the previews. This measures tyre shape at rest, without suspension travel.

## Test notes

These results are from the rally worktree based on `528edaf`. They leave
the [formal release and human checks](simcade/README.md) open.

[Dry-plane test](../test/rally-pair.test.mjs) at 120 Hz, asphalt setup,
full throttle from rest. All three physical modes reached these launch
figures. The last column is a timed reading, not a top speed test.

| Car | 0–100 km/h | At 100 km/h | Highest gear reached | Speed after 20 s |
| --- | --- | --- | --- | --- |
| Polo | 3.675 s | 3rd, 6,283 rpm | 6 | 192.76 km/h |
| Fabia | 4.025 s | 3rd, 5,807 rpm | 5 | 183.00 km/h |

A separate test starts at 22 m/s with 26% steering and 28% throttle.
It pulls the handbrake for 0.4 seconds and measures peak absolute body
slip over 1.125 seconds.

| Car | Sport | Pro | Simulation |
| --- | --- | --- | --- |
| Polo | 28.18° | 12.94° | 11.96° |
| Fabia | 28.71° | 8.24° | 8.08° |

The [Sport controller test](../test/rally-autopilot.test.mjs) drove
the 7.687 km Alpine road on snow. The Polo covered it in 368.28 s,
the Fabia in 365.87 s and the Puma in 365.28 s. The maximum distances
from the centre line were 3.79, 3.65 and 3.97 m respectively. This test
runs the physics and route in Node without traffic or a browser race.

The first [browser checks](development.md#polo-and-fabia), before the
rear drive and cockpit fixes, used the staged game
entry point, clear weather, daytime, full graphics, blur and a muted,
isolated Chrome. Each detailed run entered the race from the garage,
checked the actual preset, mode, paint, mirrors and instruments, then
captured shifting, steering, handbrake, release, telemetry and both
outside views. All eight runs recorded zero rescues and zero game errors.
The hand tracked the moving control. At the measured grip, the nearest
vertices on the palm, fingers and thumb were within 0.31 mm of the handle
surface. This samples contact and does not rule out clipping in every pose.

| Two-second cockpit sample | Polo fps / p95 frame | Fabia fps / p95 frame |
| --- | --- | --- |
| Lakeside Sport | 60.0 / 16.8 ms | 49.0 / 33.4 ms |
| Lakeside Simulation | 54.0 / 33.3 ms | 60.0 / 16.7 ms |
| Alpine Sport | 60.0 / 16.7 ms | 45.8 / 33.4 ms |
| Alpine Simulation | 42.4 / 33.4 ms | 60.0 / 16.7 ms |

Apple M4 Pro, headless Chrome 159.0.8154.113, 1920 × 1080 game canvas
in a 1600 × 900 window. These short animation-frame samples do not
establish a hard cap or sustained 100 fps. The gamepad test injects a
standard controller through the browser API. The audio test renders the
actual worklet offline. Physical gamepad feel, listening, human driving
and a long performance run remain unverified.

In a separate five-second check with Chrome's frame limiter and GPU
vsync disabled, the same graphics settings gave the following results.
Only two of the four samples averaged at least 100 fps.

| Track and mode | Polo fps / p95 frame | Fabia fps / p95 frame |
| --- | --- | --- |
| Lakeside Sport | 106.4 / 15.2 ms | 84.3 / 23.6 ms |
| Alpine Simulation | 98.9 / 16.3 ms | 100.6 / 16.3 ms |

### Other checks

- Node 22 passed 202 game tests, 34 SDK tests and the physics verifier.
  The static build included both credit files and both model sizes.
- Both cars ran in Fun on all nine courses and in Pro on Lakeside and
  Alpine. These 22 short starts checked the three cameras and loaded
  paint. Full grids included ten rivals. A collision stopped the Fabia
  during an early Pine Ridge check. The test now requires forward motion
  after contact. The complete repeat passed.
- All 14 garage models passed the size and ground checks. The existing
  Puma and McLaren tests checked wheel positions under acceleration,
  steering and braking.
- The live opening on this branch showed both cars on Pine Ridge.
  The final stills run covered all 36 shots with zero holds. It took
  30.10 seconds from the first shot through the title and back to the
  garage. Skip restored the original setup. This checks the live edit
  only. The buffered video on main has its own recording step.

## Pig racers: Arcade/Fun loose-road handling

Comet 36 and Manta 82 have distinct loose-road Arcade tuning. On gravel and
snow only, the steering responds more quickly, uses greater low-speed lock,
and has greater lateral and braking grip. The loose-road maximum speeds are
208.8/219.6 km/h (gravel) and 162/172.8 km/h (snow), respectively, rather than
the asphalt top speeds. Comet is more agile; Manta is faster on the straight.
Asphalt profiles and the Simcade Sport/Pro/Simulation solver are unchanged.
Both browser and native Arcade use identical values; the Native Fun race parity
suite drives both cars with the same scripted full-key inputs on Blossom,
Pine Ridge, Red Mesa and Alpine. This is deterministic controller regression,
not personal driving acceptance.
