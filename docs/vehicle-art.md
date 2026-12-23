# Vehicle art

[Asset credits](asset-credits.md) identifies the sources and licenses.

## Scale and garage previews

One world unit is one metre. The [catalog](../src/vehicles/catalog.js)
sets the size for the garage, player and rivals. The body width excludes
mirrors. Height excludes antennas. The wheels keep their radius and stay
on the road when the body is fitted. The camera keeps a steady distance
as you turn a car. It moves back for the long truck and, in the shorter
track preview, for the tall Pelican rider. The garage has no size labels.

| Vehicle | Scale reference |
| --- | --- |
| Ferrari GT | [Ferrari 296 GTB technical sheet, p. 15](https://cdn.ferrari.com/cms/network/media/pdf/CS_296_GTB_final_ita_update.pdf#page=15) |
| [2008 FAW Mazda6 2.3 automatic](mazda6.md) | [FAW Mazda specifications](https://auto.sina.com.cn/2005-09-29/157/734.html) |
| Golf GTI | [Volkswagen Golf Mk8 GTI, Australian specifications](https://www.volkswagen.com.au/idhub/content/dam/onehub_pkw/importers/au/pdfs/showroom-brochures-live/golf/MY24.5_Golf_Full_Brochure_pdf.pdf#page=28) |
| Family Van | [2021 Honda Odyssey EX](https://hondanews.com/en-US/honda-automobiles/releases/release-fe66e016dfbb4b20cd0267afd104156c-2021-odyssey-specifications-features) |
| Puma Rally1 | [Ford wheelbase](https://www.fordpresse.be/content/documents/news/2022/2022_01_15_m_sport_ford_puma_hybrid_rally1_en.pdf#page=3) and [Rally1 width limit](https://www.fordrstteam.com/rallye/histoire-de-ford-en-rallye/ford-puma-rally1-hybrid/). Length and height come from the supplied model. |
| McLaren F1 Concept and F1 Prototype | Both use the [2025 FIA width and wheelbase limits, section 3.4](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf#page=15). Each body has its own length. Height follows the concept model. [McLaren's specification](https://www.mclaren.com/racing/formula-1/2025/mcl39-technical-specification/) does not give full body dimensions. |
| Polo WRC Edition | [2015–16 Polo R WRC reference and custom body](rally.md). The road wheels share straight rear geometry with separate pivots. |
| Fabia R5 | [2015 R5 dimensions and measured wheel positions](rally.md). Height excludes the aerial. |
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

## Imported vehicles

The separate race and garage GLBs are in [assets/vehicle-previews](../assets/vehicle-previews/). The McLaren F1 Concept and the procedural F1 Prototype are distinct garage choices. See [launch options](launch-options.md) for their IDs.

### Rebuild the Mazda6

Use the [credited Atenza export](asset-credits.md) outside the project. The
[conversion script](../scripts/prepare-mazda.py) checks its SHA-256 digest
before using mesh numbers specific to that file. It needs Python 3 with
NumPy 2, SciPy and Pillow. For the garage copy, use the same offline Node
packages as above. Both outputs retain the GLB credit.

```sh
python3 scripts/prepare-mazda.py /path/to/mazda_atenza.glb assets/vehicle-previews/mazda6.glb
node scripts/prepare-garage.mjs assets/vehicle-previews mazda6
python3 scripts/smooth-mazda-interior.py assets/vehicle-previews/mazda6.glb assets/vehicle-previews/mazda6-garage.glb
python3 scripts/bake-mazda-cabin-ao.py assets/vehicle-previews/mazda6.glb assets/vehicle-previews/mazda6-garage.glb
python3 scripts/fit-mazda-china.py assets/vehicle-previews/mazda6.glb assets/vehicle-previews/mazda6-garage.glb
python3 scripts/align-mazda-nose.py assets/vehicle-previews/mazda6.glb assets/vehicle-previews/mazda6-garage.glb
python3 scripts/smooth-mazda-paint.py assets/vehicle-previews/mazda6.glb assets/vehicle-previews/mazda6-garage.glb
```

### Rebuild the Polo and Fabia

Use the same offline package versions listed above and the original GLBs
from [asset credits](asset-credits.md). The script creates the player and
garage files together. Keep the downloads outside the game.

```sh
node scripts/prepare-rally.mjs polo /path/to/volkswagen_polo_wrc_edition_2022.glb
node scripts/prepare-rally.mjs skoda /path/to/skoda_fabia_r5_rally_car.glb
```

The source coordinates, component names and cuts apply to those two
downloads. The script bakes transforms and generates a separate UV panel
for each side so both numbers read correctly. It reduces tread and fine
hardware while keeping the player body mesh. Its last pass makes the
lighter garage and AI files. JPEG textures work with the shipped loader.
The procedural cabin and live controls are added by the game at load time.
