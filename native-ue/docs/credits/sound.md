# Sound credits

No sound was downloaded for the native game. The engine recordings come from `assets/audio` of the web game.

## Used from the web game

| Bank | Used by | Origin and author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `mclaren`, 48 loops | McLaren, F1 Prototype, Duck Kart | [GameMog](https://gamemog.com/library), asset `audio-a1-engine-v4`, made with Engine Simulator (AngeTheGreat, MIT). It is a simulated V6 turbo hybrid, not a recording of the McLaren. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Unpacked from FLAC to 16-bit PCM |
| `puma`, 4 loops | Puma | [Pól](https://freesound.org/people/P%C3%B3l/) on Freesound: [385929](https://freesound.org/s/385929/), [385930](https://freesound.org/s/385930/), [385931](https://freesound.org/s/385931/), [385932](https://freesound.org/s/385932/). Car and rpm are not confirmed; the rpm is an estimate. | CC0 1.0 | None here. The web game had already cut, looped and levelled the public previews. |

## Made for this game

`Tools/make_sounds.mjs` calculates everything else. The files in `Tools/sounds/` hold the numbers. These are not recordings of the named cars.

| Sound | How it is made |
| --- | --- |
| `v8`: Ferrari | Eight pressure pulses in two exhaust banks, half a beat apart, with pipe echoes and a silencer |
| `road`: Mazda6, Polo 1.4, Golf | Four pulses behind a strong silencer; the Golf adds turbo sound |
| `rally`: Fabia, Polo WRC | Four uneven pulses, short pipe, nearly no silencer |
| `kart`: Comet, Manta | Two-stroke twin at up to 14 500 rpm |
| Pelican | Chain links and freewheel clicks, no engine |
| Tyres, ground, wind, rain, turbo, gears, places | Filtered noise, tones and small grains in closed loops |
| Hits, gear changes, exhaust pops, items, lights, menu | Short tones and noise |
