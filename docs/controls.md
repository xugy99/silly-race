# Controller parity
Use a standard Xbox-layout gamepad (the same physical button positions on PlayStation or Switch). In menus use the D-pad or left stick to move, A to confirm and B to return. In setup, left/right changes the active car or circuit, up/down changes the active selector, RB opens the 3D garage and LB opens options. In garage up/down changes paint; left/right selects cars. In settings use up/down to move, left/right to change, A to confirm. In pause, select and confirm Resume, Restart, Mirrors, Graphics or Back to Menu. Menu or B returns from pause/graphics. Select Race Again or Back to Menu after finishing.

| Action | Gamepad | Browser key | Native key |
| --- | --- | --- | --- |
| Accelerate / brake / reverse | RT / LT | W / S | W / S |
| Steer | Left stick | A/D or arrows | A/D or arrows |
| Drift / handbrake | A | Space | Space |
| Straight-line aero, if supported | RB | F (legacy Space also works on McLaren) | F |
| Item / power in Fun | B / X | F / E | F / E |
| Cycle camera | Y | C | C |
| Driving assist | D-pad left | B | B |
| Mirrors | D-pad right | V | M |
| Telemetry / detail (Simcade) | D-pad up / down (independent toggle) | T / Y | T / Y |
| Recover | View | Backspace | R |
| Sound | LB | M | Options |
| Pause | Menu | P / Esc | P / Esc |
| Restart / garage | Pause menu | R / G | Pause menu |
| Choose car / circuit | Setup D-pad | A/D, Q/E | Arrows |
| Skip opening film | Any standard controller input (browser), A or B (native) | Any key | Enter / Esc |

View recovers the car at its current road position without restarting. In browser Arcade, the current lap is excluded from best-time records after recovery. Both have an explicit Restart in Pause. McLaren gamepad A now uses the rear-brake torque already defined in the Simcade preset, matching UE; RB alone switches aero. The browser keyboard keeps legacy Space for McLaren aero and adds F as the canonical aero shortcut. Disabled features give an on-screen explanation instead of silently reassigning buttons. Telemetry and item actions follow each mode's existing rules; disabled features are not invented for parity. Browser audio may require a browser-approved activation gesture. The Web cartoon soundtrack has a separate persistent Music volume (0–10) in Options and Pause Settings; the global Sound shortcut still mutes effects and music together. On macOS Firefox, the BETOP (GAME FOR WINDOWS) USB controller (045e:028e, 15 buttons / 6 axes) is supported by its calibrated raw mapping. If its triggers initially report zero, squeeze and release each once to arm it. Other hardware that does not report standard mapping needs device-specific mapping/calibration; the common controller layout does not claim wheel or pedal support.

## Modern setup

Choose a car with Left / Right or the D-pad. Change circuit with Q / E or LB / RB.
Press L or View to toggle the full nine-circuit list. Drag the car to rotate the live view. Use Up / Down for event settings and
Left / Right to change the selected value. Press B to leave a focused event
control. P or Y opens Settings. O or X opens Online. Esc or B goes back to
the title. Enter or A starts a race from car selection. Menu starts directly
from event settings. The driving and pause bindings above apply.

## Available physics by edition

The actual engine is not determined by the selected mode name alone. Web currently supports Simcade only for the six SDK cars on Lakeside and Alpine; other combinations use Arcade/Fun. Native supports its SDK cars on the existing eligible courses, but deliberately excludes Formula cars on gravel and snow. These existing eligibility rules are unchanged; identical common controller buttons still work even if one edition is in Fun. Mechanical effect varies by tyre, drive layout and physics model. Active aero, detailed tyre-force telemetry and race items intentionally depend on the selected engine/car/settings and report their unavailability instead of secretly becoming a different action.
