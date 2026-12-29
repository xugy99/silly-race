# Player guide

[Start the game](../README.md) · [Launch options](launch-options.md) ·
[Tracks](tracks.md) · [Asset credits](asset-credits.md)

## First race

Choose **McLaren F1 Concept**, **Ford Puma Rally1**, **Škoda Fabia R5**
or **Volkswagen Polo WRC Edition**; the full garage and an eight-car race are the default. Explicit `full=0` selects solo practice.
All four can race at **Lakeside GP** or **Alpine Pass**. Use **A / D** to pick a
car, **Q / E** to change tracks, and **Enter** to start. Drag the car to
inspect it or choose **Track + car** to preview the route. Restarts reuse the
track; the first race loads the full selected car and circuit.

## Controls

| Input | Action |
| --- | --- |
| A / D or Left / Right | Steer; select a car in the garage. |
| W / S or Up / Down | Accelerate / brake. Hold brake at low speed to reverse. |
| Space | Arcade: handbrake/drift. Simcade rally cars use the rear handbrake. Simcade McLaren: X/Z aero toggle. |
| C | Cycle Cockpit, Chase and Close; Close works on the four solo cars. |
| V | Toggle the live rear/side mirrors while racing. |
| B | Toggle drive assist. Off at a fresh start. |
| T / Y | Simcade only: toggle telemetry / switch its visible detail level. |
| Backspace | Simcade only: request rescue to the last safe road position. Recovery time counts. |
| P or Esc | Pause or resume. |
| G | Return to the garage while paused or after the finish. |
| R / M | Restart the race / toggle sound. |
| F / E | Use a regular item / a special skill, when the rules allow items. |

A standard-mapped gamepad uses the same driving layout as the native edition.
The [cross-platform controller reference](controls.md) lists every action and the menu routes for restart, graphics, and settings. No keyboard is required for normal single-player gameplay.

## Driving modes

- **Fun** uses the original Arcade handling. It is the easiest option on a keyboard.
- **Sport** uses tuned Simcade handling and is the default for supported cars and tracks.
- **Pro** and **Simulation** retain their physical driving profiles.

The supported combinations are the four solo cars and the [full-garage Mazda6](mazda6.md) on Lakeside/Alpine. The other
combinations use Arcade. Switch between Fun and physical modes in the
garage. Switch among Sport, Pro and Simulation or adjust individual
assists while paused.

The rally cars’ **Asphalt**, **Gravel** and **Ice / snow** setups change physical
handling, not the road. Auto follows the selected track until you pick a
setup; it stays locked during the race. Rain affects Simcade grip, not
Arcade grip. Alpine has packed snow with looser edges and local ice.

The **Polo** has six gears and the driver shifts with paddles. The
**Fabia** has five gears. Its driver reaches for the silver sequential
lever to shift. Both shift automatically in play. Pull the red handbrake
with **Space**. See [how the cars differ](rally.md).

### Drift and drive assist

For an Arcade drift, turn above roughly 36 km/h, tap **Space**, then use
throttle and steering to hold the slide. Lift or countersteer to recover.
On all three rally cars in Simcade, **Space** operates the physical handbrake; use a
short pull to initiate a slide, not a prolonged pull that bleeds off speed.
On the Simcade McLaren, **Space** switches between low-drag **X** and
high-downforce **Z**; braking or a hard turn returns it to **Z**.

**B** drives the car with the assisted driver. In supported rally cases it
plans entry speed and holds a drift into the exit instead of just tapping
the handbrake. Sport on Alpine with Ice / snow is the most aggressive
tuned case. It backs off near road edges, traffic or airborne sections.
Press **B** again for manual control.

### Cartoon sound effects

The Web cartoon edition uses short original sound effects for menu
selection, three types of item pickup, boosts, special skills, collisions,
drift onset, countdown and finishing. These use the same master volume and
mute switch as engine audio and stop when the browser tab is hidden.
The engine still follows the real vehicle speed and throttle. Sounds
load asynchronously; the existing synthesized cues are the fallback
when a sample is unavailable.

### Cartoon Web race HUD

The red dot marks your place on the full circuit. Each rival has a different
color. Nearby dots spread slightly so you can see the whole pack. The flag
marks the finish. Lap, position and time appear at the top left.

The bottom right shows speed, gear and shift lights in chase view. Item
status appears at the bottom left when items are on. Press **P** or the
controller **Menu** button for the controls and graphics settings.
Motion blur starts above 43 km/h and grows with speed.

### Camera and telemetry

**Motion smoothing** controls how gently the camera follows the car;
**camera shake** controls added motion from forces and impacts. Neither
changes the vehicle physics. Reduce shake if the horizon moves too much.

Telemetry starts hidden. **T** shows measured inputs, RPM, gear, G-force and
all four wheels' load, slip, suspension travel and surface. **Y** expands it
to include more wheel data and the last 30 seconds of driving history.
For lower rendering cost, use [`lowfx=1`](launch-options.md); add
`blur=0` if you also want blur off. Full graphics is not a guarantee of
100 FPS.

## Full garage

The default full garage (or explicit [`?full=1`](launch-options.md)) offers 15 selectable cars, nine courses and
seven AI rivals (eight total). `grid=2..11` overrides the total field size. Polo and Fabia can also appear as rivals. The original F1
Prototype remains separate. Choose a lap count and rival difficulty in the
garage. Restart keeps the grid; going back to the garage starts a new draw.
Paint choices for eligible cars can persist locally. The [Polo Highline](polo-2009.md) is a separate road-going car, available by default when the complete bundled package is present. It is not selected as an AI rival.

Items can be enabled in a full-garage **Arcade** race: **F** uses the
regular item, **E** the car's special skill. Cooldowns are separate and
rivals can use items too. The Duck drops an egg; other cars use a
rear jet as their regular item. Special skills vary by car: lock-on, ice,
lightning or shield. The skill indicator shows range or targets; an
unavailable target does not spend a charge. Solo and Simcade player races disable them for
everyone. **Watch demo** plays the nine-course, 36-shot ultra-wide cinematic trailer
(about 30 seconds of edited footage and closing title, plus asset loading
on slower devices). The garage is unchanged on exit; press any key or
click to skip. The demo buffers fully with a progress display before playback, so gameplay worlds need not render concurrently. The demo opens by default in either garage; use `demo=0` to skip automatic playback.

The [track guide](tracks.md) lists scenery and routes. The
[older preview gallery](../previews/index.html) is a visual archive, not a
reference for the current options.

For tooling, see [vehicle art and garage preparation](vehicle-art.md).


## In-game screenshots

**Ford Puma Rally1 · Alpine Pass · Cockpit · Telemetry on**

![Alpine snow from the Puma cockpit, with the telemetry panel visible on the left](../screenshots/puma-alpine-cockpit-telemetry.webp)

**McLaren F1 Concept · Lakeside GP · Chase · Telemetry off**

![Chase view of the McLaren crossing the Lakeside bridge with the standard race HUD only](../screenshots/mclaren-lakeside-chase.webp)
