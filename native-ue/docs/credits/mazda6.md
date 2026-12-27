# Mazda6 (2008, China market)

The shape is the web game's Mazda6, tuned by the project owner. It is not changed here.

- **Source model:** [Mazda Atenza](https://sketchfab.com/3d-models/mazda-atenza-19d27d433fe64057babd661934218ffd) by Mona x Supercars (@Car2022, the file also credits GT Cars).
- **Licence:** [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). The creator does not endorse these edits.
- **Origin not verified:** a comment on the model's page says that it may come from a car game add-on. We could not check this. The owner decided to use the model.
- **Changes for the web game:** see `assets/vehicle-previews/mazda6-credit.txt`.
- **Conversion:** `Tools/export_web_car.py`, then `Tools/cars/web_car.py`.

## Changes in the Unreal version

The base conversion uses `Tools/cars/web_mazda6.py`. The [native finish pass](../road-photos.md) adjusts the surfaces and adds a dark backing behind the open grille.

- silver metallic paint with clear lacquer and silver rims
- smoother shading on two front bumper panels and the rear corners; no point is moved
- near-black upper dash, grey-beige lower cabin and seats, black lacquer console, satin metal trim
- new dial faces, climate knobs, display and selector plate, drawn by `Tools/cars/road_dials.py`
- live gear, lap and lap times in place of a fixed radio station and a fixed "D"

The colours follow photos of a FAW Mazda6 automatic in Sohu Auto gallery 77150.
The photos were used for looking only. None of them is in the game.

Mazda is a trademark of its owner. This game has no link with the owner.
