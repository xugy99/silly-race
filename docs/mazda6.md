# 2008 FAW Mazda6 2.3 automatic (GG)

Open the [full garage in Sport](../index.html?full=1&car=mazda6&track=lake&mode=sport&demo=0&items=off&mute=1)
or [try Simulation](../index.html?full=1&car=mazda6&track=lake&mode=simulation&demo=0&items=off&mute=1).
Use **W** to accelerate, **A/D** to steer, **S** to brake and **Space** to pull
the rear parking brake. **C** switches between cockpit and chase. **V** toggles
the mirror. The solo launch still starts with the McLaren.

The car has one stock road setup and fixed Cloud Silver Metallic (云层银), Mazda paint code 25H / Silver Contrail Metallic. The factory code is identified in the [Mazda repair manual paint chart](https://www.clearchain.com/~benjsc/download/Mazda6/3360-1E-02C.pdf#page=107) and [FAW configuration](https://auto.sina.com.cn/news/2009-02-05/1609455272.shtml). The game uses a neutral light gray metallic base and clearcoat, an approximate screen appearance rather than a spectrophotometric match.
Sport, Pro and Simulation use Simcade on Lakeside GP and Alpine Pass.
Fun, the other courses and computer rivals use Arcade. Arcade estimates
gears from speed and keeps the game's drift and item rules.

## Vehicle references

The Chinese first-generation facelift is modeled as the 2.3 flagship sedan,
using the [FAW Mazda configuration table](https://auto.sina.com.cn/2005-09-29/157/734.html)
and period [2008 review](https://auto.sina.com.cn/news/2008-11-21/0030431059.shtml).
The [Mazda 2008 technical specifications](https://news.mazdausa.com/download/2008-MAZDA6-5-Door-Spec.pdf)
provide the same-generation 5-speed automatic ratio reference, not a claim
that the US five-door is identical to the China sedan.

| Part | Reference |
| --- | --- |
| China sedan | 4,670 × 1,780 × 1,435 mm, 2,675 mm wheelbase, 1,540 mm track |
| Weight | 1,437 kg; modeled 60% front and 40% rear |
| Engine | L3X inline-four, 2,261 cc, 120 kW at 6,500 rpm, 204 Nm at 4,000 rpm |
| Gearbox | 5-speed Activematic; 3.620, 1.925, 1.285, 0.933, 0.692, reverse 3.405, final drive 3.863 |
| Wheels | 205/55R16 (China-market sedan) |
| Suspension | Double wishbone front and E-type multi-link rear |
| Top speed | Published 201 km/h; this is the Arcade target |

The imported shell is now dimensionally fitted to the China sedan: 4,670 × 1,780 × 1,435 mm. The 2,675 mm wheelbase is preserved, with the reduction applied to the overhangs. The 205/55R16 tire envelope and 1,540 mm track are shared by the visual and simulation models. China-market rear bumper trim is reconstructed from period photographs; the automatic torque converter behavior is not independently modeled. The engine and gearbox use the above
China trim figures and ratio reference.

## What the game models

- The [road preset](../src/simcade/presets/mazda6.js) drives the front axle.
  It uses an open differential model, a rear parking brake and no hybrid,
  turbo or rally drift assist. The game shifts automatically. There is no
  player-operated clutch. The selector stays in D during forward automatic shifts and follows N/R on direction changes.
- The retained 130 mm GG model clearance serves as the starting ride
  height. Tire grip, spring and damper rates, brake torque, steering limits,
  drag, centre of mass height, intermediate engine torque and shift timing
  are estimates. The simulation uses wheel rays and springs for suspension.
- The [left-hand cockpit](../src/vehicles/mazda-cockpit.js) uses live speed
  and RPM. Fuel and coolant have printed scales only. The stereo display
  and climate controls are decorative. The side mirrors crop the shared
  rear camera when mirrors are on. The hands slide on the rim at large
  steering angles. The driver keeps both hands on the wheel in D; the right hand operates the parking brake.
- The [engine voice](../src/render/audio/engine-voice.mjs) synthesizes two
  firings per crank revolution with its own intake and exhaust settings.
  It uses no recorded Mazda audio or race-car sample bank.

## Model and trim

The game uses the supplied [Mazda Atenza](https://sketchfab.com/3d-models/mazda-atenza-19d27d433fe64057babd661934218ffd)
by [Mona x Supercars (@Car2022)](https://sketchfab.com/Car2022) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The embedded
credit calls the same account GT Cars. The source node says 2008 Mazda
Atenza. This is a photo-referenced reconstruction of the 2008 Chinese trim based on the imported body; it is not an official CAD mesh. The original exterior is modified with five-spoke wheels, exterior side molding, a body-color rear bumper, rear reflectors and separate dual exhausts. The source front bumper, upper and lower grilles, and front emblem are preserved. The exterior roof antenna and rear wing are omitted. The [2007 GG four-door orthographic drawing](https://getoutlines.com/blueprints/8855/2007-mazda-6-sedan-blueprints) is a proportional reference; it lists 4,690 mm, not the 4,670 mm China specification, so it is not a factory FAW CAD drawing. The upper nose was raised 35 mm as one continuous surface to align the bonnet and headlamps with the drawing; the lower grille and original grille topology are retained. See [period Chinese dealer photographs](https://auto.sina.com.cn/photo/07Mazda6s/index.shtml), particularly photographs 166797–166804. The tail uses the right-side Chinese badge “一汽轿车”,
consistent with [the period badge reference](https://auto.sohu.com/20110211/n303015601.shtml).

The [art adapter](../src/vehicles/mazda-art.js) uses the supplied body,
seats, doors, dash, console, wheel, switches, mirrors and lamps. The wheels
use the 205/55R16 envelope with a rebuilt five-spoke alloy observed in [the period wheel photo](https://auto.sina.com.cn/photo/07Mazda6s/166803.shtml). The cabin follows the period FAW trim: dark upper instrument panel and black lacquer console, pale sand-gray lower instrument panel, door cards, pillars and seats. The three centre vents, red dials and automatic selector are modeled for the game.
Only the model and live game geometry appear in the driver view. The driver camera sits near the left seat center to keep the road visible. The steering rim
can cover part of the auxiliary dial. The wheel, gauges, AT range selector and left-side parking brake move with the car controls. The cabin uses baked vertex occlusion, crease-aware normals and a CC0 scanned leather material. Local diffuse skylight varies with time and weather without changing the lighting of the track or other vehicles. See the [credit and edits](../assets/vehicle-previews/mazda6-credit.txt)
and [rebuild steps](vehicle-art.md#rebuild-the-mazda6).

## Local checks

Run the [standard regression commands](development.md) including
`test/mazda6.test.mjs`. In both physical modes check the mirror and road
view, steering, a Space pull and release, and the shift from first to
second. Compare the driver's hands with both levers and the instrument
needles with the telemetry. A lap under drive assist tests race progress.
Human driving and listening checks remain separate.

The [garage browser test](../test/garage-test.mjs) checks the fixed paint,
dimensions and forward view. It also builds a second driver rig and samples
the right glove at 120 Hz during steering, shifts and brake use. It compares
glove vertices with the rim and handle shapes and checks that the selector
stays in D across forward gears. The moving RPM/speed needles are also checked against four input pairs. This covers three steering positions. It cannot rule out every intersection
between triangles or every combination of player inputs.
