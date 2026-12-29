# Launch options

With no query string, the garage starts with McLaren F1 Concept at
Lakeside GP: **Simcade Sport, clear daylight, sound on, motion blur on,
full graphics and the 30-second cinematic opening demo**. The race starts in the cockpit with
drive assist off, over three laps with eight total cars (player and seven AI).
Use explicit `full=0` for the limited solo-practice garage with no rivals or items.

Only add parameters for settings you want to change. For example:

- [Polo WRC Edition in Sport](../index.html?car=polo&mode=sport&demo=0)
- [Fabia R5 in Simulation](../index.html?car=skoda&track=alpine&mode=simulation&demo=0)
- [Puma on Alpine Pass](../index.html?car=puma&track=alpine)
- [A muted evening lap](../index.html?time=dusk&mute=1&laps=1)
- [The original F1 in the full garage](../index.html?full=1&car=f1)
- [Light graphics without motion blur](../index.html?lowfx=1&blur=0)

Use these URLs with the local server from the [README](../README.md).
Repository file previews do not run the game.

| Parameter | Default | Accepted values and behavior |
| --- | --- | --- |
| `full` | `1` | Full garage and normal rival race. `0` selects the original solo-practice garage. |
| `grid` | `8` | Total cars in a normal race, including the player. Accepts integers 1–11; `grid=11` restores the earlier eleven-car grid. Solo practice still has one car. |
| `car` | `mclaren` | Solo accepts `mclaren`, `puma`, `skoda`, `polo`, and explicit `polo2009`. Old `car=rally` links select `skoda`. Full also accepts `f1`, `ferrari`, `mazda6`, `golf`, `van`, `truck`, `comet`, `manta`, `duck`, `pelican`. The full garage includes [`polo2009`](polo-2009.md) automatically when all bundled assets are present. |
| `track` | `lake` | Solo: `lake`, `alpine`. Full also accepts `cape`, `blossom`, `orbit`, `forest`, `city`, `mesa`, `neon`. See [track names](tracks.md). |
| `engine` | `simcade` | `arcade` or `simcade`. Simcade modes apply only to the four solo cars and the [full-garage Mazda6](mazda6.md) and [Polo Highline](polo-2009.md) on Lakeside/Alpine; other combinations use Arcade. |
| `mode` | `sport` | `fun`, `sport`, `pro`, `simulation`. Fun uses Arcade even when Simcade was requested; the other modes apply only to supported combinations. |
| `setup` | `auto` | `auto`, `tarmac`, `gravel`, `snow`. Puma, Fabia and Polo in Simcade. Auto recommends a setup for the selected course. |
| `time` | `day` | `day`, `dusk`, `night`. |
| `weather` | `clear` | `clear`, `rain`, `snow`. Precipitation is snow on Alpine Pass and rain elsewhere; old `track=alpine&weather=rain` URLs still work. |
| `laps` | `3` | `1`, `2`, `3`, `4`, `5`, `8`, `10`. |
| `difficulty` | `Normal` | `Easy`, `Normal`, `Hard`, `Expert` (case-sensitive). Affects rivals. |
| `items` | `1` where eligible | `0` disables items for everyone. No items in solo or a Simcade-driven player race, regardless of this flag. |
| `view` | `car` | `car` or `track`. Sets the **garage** preview, not the driving camera. |
| `mute` | `0` | `1` starts muted. |
| `lowfx` | `0` | `1` uses 1280 × 720 instead of 1920 × 1080 and reduces rendering effects. |
| `blur` | `1` | `0` turns off driving motion blur. Cartoon Web uses speed-based blur on all nine courses with WebGL 2. Use `lowfx=1` for a lighter effect or change **Motion blur** in Graphics during a pause. |
| `sharp` | `0` | Legacy override. `1` turns motion blur off even if `blur=1`. |
| `demo` | `1` | Plays the cinematic demo on fresh launch in solo or full garage. `0` skips automatic playback; Watch demo is always available. |

Boolean flags accept `1/on/true` or `0/off/false`. Bare `mute`,
`lowfx` and `sharp` enable the corresponding flag for old links.
Invalid choices fall back to defaults. Prior browser race or driving
preferences do not override a fresh launch. In-session changes still work,
and eligible vehicle paint choices can persist locally.

The parser lives in [launch-options.mjs](../src/race/launch-options.mjs),
with app-level garage and engine eligibility checks. Internal flags are
`physicsDebug=1` (physical road and driver diagnostics for Simcade),
`resume=garage` (return flow) and `reel=1` (embedded camera reels only).

On Alpine Pass, selecting Snow uses medium-to-heavy GPU-particle snowfall and
a cooler overcast sky. Clear leaves the packed-snow road intact without
falling snow. The racing line remains packed snow; only short, narrow edge
strips on the bridge and gallery are ice. Snow-compound grip is improved
on packed and loose snow, not on exposed ice. The Sport rally assist is
retuned to retain controlled drift on the revised grip.
