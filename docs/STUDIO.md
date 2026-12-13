# Art and sound sources

The release includes the finished game assets and movies. The steps here reproduce the source art and instructional library from the repository root. They are optional for players. Use Node 24, Blender 4.3 or newer, ffmpeg with libx264 and AAC, a Python environment with NumPy, Pillow, SciPy, embreex, soundfile and kokoro-onnx, and fonts Bitstream Charter and DejaVu Sans. Use a writable directory outside the repository for `STUDIO`.

## World

```sh
npm ci
export STUDIO="$HOME/vesper-studio-cache"
mkdir -p "$STUDIO"
blender -b -t 3 --factory-startup -P studio/atelier.py
blender -b studio/Atelier.blend -t 3 -P studio/portraits.py
blender -b --factory-startup -t 2 -P studio/watch.py
blender -b --factory-startup -t 2 -P studio/balance.py
blender -b --factory-startup -t 2 -P studio/tokens.py
node studio/foliage.js
node studio/engraving.js
node studio/inspector.js
node studio/materials.js
node studio/geometry.js
python studio/light.py
python studio/felt.py
node studio/pack-felt.js
python studio/ambient.py
python studio/sunlight.py
```

`Atelier.blend` contains near and distance versions of the chair, the coronet and cap, a turned taper, the mantle, mask, sleeves, gloves and boots. The builder writes indexed geometry with quantized positions and normals to `public/materials/atelier.bin`. The source collections contain the detachable costume pieces. The rest of each resident is assembled in the game. Preserve a copy of hand edits before rerunning the generator.

The base Atelier portrait run uses Cycles on the CPU at 44 samples for four transparent menu illustrations. The three-dimensional inspector bundles the same mesh decoder as the game and a local copy of Three.js. Its studio lighting is specific to the viewer. For the map, run `node studio/rooms.js` with a local server running after changing the room designs. It records each of the 21 locations directly from the game.

`felt.py` samples the stepped playing surface and four flames at the Crown & Ash table. `ambient.py` traces corner visibility and writes a one-byte-per-vertex stream for each room. Rebuild these together after modifying static geometry. The loader checks stream lengths and falls back to the real-time shading pass if the stream is unavailable.

The geometry extractor reads the same room builders as the client. Rebuild visibility maps after changing chair locations, large static props or architectural geometry. The three channels are hemispherical visibility, overhead soft light and light from the side. Scanned material maps use diffuse, OpenGL normal and roughness channels. Packed maps store two normal components and roughness. The reflection camera and the contact pass run in the client. Source art, levels, diagrams, lesson writing, costumes and custom props are original to Vesper.

## Films

Download the Kokoro v1.0 int8 ONNX weights and voice pack from the [Kokoro ONNX model files](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) into `$STUDIO/voice/kokoro-v1.0.int8.onnx` and `$STUDIO/voice/voices-v1.0.bin`. The weights are external to the game. The English narration is synthesized with the af_heart voice using the [Kokoro 82M model](https://huggingface.co/hexgrad/Kokoro-82M). There are no clips from television footage.

```sh
python studio/narrate.py
FORCE=1 node studio/films.js
node studio/chapters.js
node studio/gallery.js
npm run films
```

Pass one or more game IDs after `studio/films.js` to render just those films. For example, use `FORCE=1 node studio/films.js crown`. The scripts expect the same chapter text and narration timing. The gallery reads its local MP4s by relative path. Serve the `public/lessons` directory on its own or open the gallery from an extracted folder in a browser that allows local video. Use `node tests/library.js` to check the standalone directory and the game server together.

## Materials

The physically based source maps come from [Poly Haven](https://polyhaven.com/license) under CC0. These links identify the original scans. The game's geometry, layout and lighting were made for Vesper.

* [Stone Block Wall](https://polyhaven.com/a/stone_block_wall)
* [Granite Tile 04](https://polyhaven.com/a/granite_tile_04)
* [Marble 01](https://polyhaven.com/a/marble_01)
* [Herringbone Parquet](https://polyhaven.com/a/herringbone_parquet)
* [American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer)
* [Velour Velvet](https://polyhaven.com/a/velour_velvet)
* [Metal Plate 02](https://polyhaven.com/a/metal_plate_02)

## Vesper 2.3 sources and rights

The following assets are for the playable house. References guide proportions, assembly, visual texture or lighting. No historical prints or photographs have been inserted as buildings, people or backgrounds.

| Source | Use and rights |
| --- | --- |
| The two supplied glass hall references | Visual study of the bright opening in the sky, repeated iron bays, gathering of fabric, foot traffic, depth and reflections. Images remain outside the build. |
| [Paxton plan](https://commons.wikimedia.org/wiki/File:Crystal.Palace.Paxton.Plan.jpg) and [second plan](https://commons.wikimedia.org/wiki/File:Crystal_Palace_-_plan.jpg) | Reference only for axial circulation, the relationship of the transept to the wings and cadence of supports. Vesper has an original, much shorter plan. |
| [Interior study](https://commons.wikimedia.org/wiki/File:Crystal_Palace_-_interior.jpg) and [Handel festival](https://commons.wikimedia.org/wiki/File:Handel_festival_QE4_99.jpg) | Reference only for tiering, the scale of the pipes and layering of light over an occupied floor. |
| [Garden view](https://commons.wikimedia.org/wiki/File:Crystal_Palace_General_view_from_Water_Temple.jpg) and [exterior print](https://commons.wikimedia.org/wiki/File:Kristallpalast_Sydenham_1851_aussen.png) | Reference only for the towers, broken skyline, fountain spacing and long low silhouette. Rights for each historical file remain as recorded on its own page. |
| [Pocket watch](https://commons.wikimedia.org/wiki/File:MontreGousset001.jpg) and [construction overview](https://en.wikipedia.org/wiki/Pocket_watch) | Proportion study of the raised bezel, bow, stem and seconds register. Original Blender model, independent markings and hands. |
| [Evening Road 01 Pure Sky](https://polyhaven.com/a/evening_road_01_puresky) | Sergej Majboroda and Jarod Guest, Poly Haven CC0. The 8192 × 4096 source was prepared as the 4096 × 2048 garden sky. The scene samples the sky for highlights in the glazing and water. |
| [flag-icons 7.8.0](https://github.com/lipis/flag-icons) | Eighteen SVGs for The Embassy, Panayiotis Lipiridis, MIT. The original license accompanies the assets in `public/materials/flags`. Descriptions in `public/patterns.js` give colour and design without disclosing the country name. |
| Generated artwork for this project | The table surround, ivory card stock, brazier and blank illustrated teaching components are supplied as flattened decorative source artwork. Regeneration is not bit-exact. Ranks, suits, choices, score, timing, captions and review states come from code. See [film assets and licenses](FILMS.md). |
| Original procedural and Blender work | The architecture, four botanical cutouts, floor and table illumination, jewellery, chair, costuming, pieces and instruments ship with their source. Room thumbnails come from the live application. The Web Audio sound effects are synthesized. |

## Working files

* `studio/Timekeeper.blend` and `watch.py` provide the watch on the physical table at Clock Court. The binary is 158,952 bytes for 9,844 triangles. The transparent enamel and gilt portrait uses 112 Cycles samples.
* `studio/Balance.blend` and `balance.py` build an independent beam scale around two shallow turned dishes and six suspension lines. An 80-sample Cycles portrait is used in the seating dialog and while solving. The larger hanging balance in the 3D room is separately modeled in code. Both Python files share the metal and enamel bench in `metal.py`.
* `studio/Tokens.blend` holds seven piece designs. To save the source alone, run `BLEND_ONLY=studio/Tokens.blend blender -b --factory-startup -t 2 -P studio/tokens.py`. Without BLEND_ONLY, the script creates the transparent piece renders. `Atelier.blend` is the source for the other game models. Keep all four files inside the studio directory when using relative output paths.
* `public/palace.js` builds the south addition in metres, with 7.6 m arch radius, 7.8 m eaves, repeated piers, galleries, a real threshold and two flanking fountains. `studio/sunlight.py` traces the garden and glass room from the same light vector used for shading. `public/world.js` contains the remaining room builders including shaped drapery, gangways, hanging lights, metalwork and drives. `studio/foliage.js` regenerates the planted cutouts.
* `public/acoustics.js` makes impacts, footsteps, two spatially separated fountain beds and short architectural cues. No remote audio is required for these sounds. The instructional films have a separate narrated audio track.
* The optional regeneration tools require the upstream material maps, fonts, voice model and the Python packages described above. The runnable archive supplies the finished derivatives. The archive excludes external model weights, temporary geometry caches and original HDR downloads.

## Room lighting in 2.4

The split corner stream keeps both faces of a molding distinct. The exporter walks the same geometry order as the browser. Rebuild after changing meshes, triangle order or surface colours. The baked .vgi field includes the direct sky, a diffuse reflection from visible neighbours and sampled occlusion. The shader keeps view-dependent highlights live. A separate .ao stream serves as the fallback. The compressed .vst file stores far geometry through aligned doorways. Its positions are quantized to a millimetre.

For the shipping bake, complete the World steps above, then run the following from the project root with Python 3.12, numpy 2.3.5 and embreex 4.4.0.post1. Each of the two sampling commands below processes a separate group of rooms. Use fewer rays for a draft.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
node studio/geometry.js
RAYS=1024 python studio/indirect.py arena promenade home orangery library kitchen horology
RAYS=768 python studio/indirect.py garden dorm death prison sky bids workshop scribe mint council cards tunnel exile vault
python studio/vistas.py
LIGHT_REPORT=docs/checks/lighting.json node tests/light.js
```

Keep STUDIO set to the cache path during verification to validate against the actual geometry. Run `npm run vistas` and `npm run thresholds` with the game running to compare portal views and verify that the locked route stays hidden. For live captures, start an isolated server, then run `WIDTH=3840 SHOTS=captures/light node tests/palace.js approach organ clock mint`. This sets the render buffer before capturing each settled image.

Other production notes cover the [cast and costumes](CAST.md), [furniture and clearance](ROOMS.md), [sound bank](SOUND.md) and [instructional films](FILMS.md).

### Final lighting and wear

The commands above generate the input to the final colour-transfer stage. Preserve a copy of the first-pass VGI files in the studio cache. Apply the [three extra diffuse segments](TRANSPORT.md) only once. Repack and validate the final catalogue, then rerun the lighting check. Rebuild the [probe grids](PROBES.md) and [traffic maps](PATINA.md) for a changed plan. The [fountain](WATER.md) also has a separate reflection camera.

The [playable brief and rendering checklist](PROMPT.md) credit the engine discussion and distinguish the techniques adapted here. No video-game source assets or code came from that example. The small vehicles, lights and moving parts in the [performance fixture](EFFECTS.md) are original procedural test assets and are excluded from the shipped house.
