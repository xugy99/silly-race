# Launch options

| Address | What opens |
| --- | --- |
| [Cartoon](https://xugy99.github.io/silly-race/?edition=cartoon) | The default garage. Nine racers, Fun mode, Arcade handling, clear daytime, up to eight cars and optional items. |
| [Simulation](https://xugy99.github.io/silly-race/?edition=simulation) | The real-car garage and opening movie. Add `demo=0` to go directly to setup. |
| [Modern](https://xugy99.github.io/silly-race/?edition=modern) | Extreme Circuit. Six original racers, live car and circuit setup, Fun handling and optional items. |

Unknown editions open Cartoon. **Use `edition` to pick a game and `mode` to pick a driving mode.**
For example, [Simulation with McLaren in Simulation mode](../index.html?edition=simulation&car=mclaren&mode=simulation&demo=0)
uses the original handling. Cartoon and Modern always select Fun, Arcade, day and clear weather.
They ignore demo, car setup and incompatible roster options. Track, laps, grid,
difficulty, items, sound, graphics and online links work in all three editions.

Keep `edition` on room links. All editions use WSS for race decisions and the same
optional WebRTC visual updates. Use `p2p=off` to force WSS. Cartoon and Modern require the
versioned arcade rules. Simulation requires `simulation-realistic-v1`. All clients reject empty or mismatched room tags.
The garage and reconnect token are saved separately for each edition.

## Modern options

Open [Extreme Circuit](https://xugy99.github.io/silly-race/?edition=modern) on GitHub Pages. For local development use the server printed by `make web` with `?edition=modern`.
The defaults are Flame Tiger, Lakeside GP, chase camera, six cars, three laps,
Normal difficulty and items on. Use `grid=1` through `grid=6` in local races.
Use `car=comet`, `manta`, `rose`, `ember`, `abyss` or `star`. Other car IDs fall back
to Flame Tiger. All nine track IDs work. `view=track` opens the combined selector
with circuit focus. Each venue has its own lighting. Sound controls racing effects.
Only Cartoon has music. A shared Arcade room can have up to eight racers and can
include remote Cartoon vehicles. The local selector still has six choices.

## Simulation options

**The full roster** includes McLaren, Puma, F1, Ferrari, Golf, Mazda6, Polo 2009,
Polo, Skoda, van and truck. Solo practice starts with the four original practice cars.
A fantasy car ID falls back to McLaren. The same roster limit applies to computer
drivers, movie scenes, saved colors and online races.


With no further options, the garage starts with McLaren F1 Concept at
Lakeside GP: **Simcade Sport, clear daylight, sound on, motion blur on,
full graphics and the 30-second cinematic opening demo**. The race starts in the cockpit with
drive assist off, over three laps with eight total cars (player and seven AI).
Use explicit `full=0` for the limited solo-practice garage with no rivals or items.

Only add parameters for settings you want to change. For example:

- [Polo WRC Edition in Sport](../index.html?edition=simulation&car=polo&mode=sport&demo=0)
- [Fabia R5 in Simulation](../index.html?edition=simulation&car=skoda&track=alpine&mode=simulation&demo=0)
- [Puma on Alpine Pass](../index.html?edition=simulation&car=puma&track=alpine)
- [A muted evening lap](../index.html?edition=simulation&time=dusk&mute=1&laps=1)
- [The original F1 in the full garage](../index.html?edition=simulation&full=1&car=f1)
- [Light graphics without motion blur](../index.html?edition=simulation&lowfx=1&blur=0)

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
