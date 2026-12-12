# Walking the house

Start in the Grand Arena. Head east into the Living Quarters. Turn right just past the arch for the two sofas and the tiled hearth. The brass plate on the opposite side of the room is still part of the house puzzle. Continue east into the Bedchambers, then south into the Refectory. Go west through the Private Council to the Card Salon. Turn north for the Arena, then west for the Library.

The pictures below pair the original rooms on the left with the furnished rooms on the right. Each pair uses the same in-game camera position and orientation. The room comparison was recorded before the final table and indirect-light passes. The captures hide the controls with H and leave the inhabitants in the scene.

![Living Quarters, Bedchambers, Refectory, Library and Private Council, each before and after furnishing](checks/rooms.jpg)

| Room | What to look for |
| --- | --- |
| Living Quarters | A mantel clock above glazed tile, candle stubs, the fire basket, tea, two game counters and an open book between the sofas. The pendant fixtures hang in the gaps between the oak beams. |
| Bedchambers | A low curved vault, moonlit glass, cloth canopies on paired beds and brass-bound luggage at their feet. Walk around the bed ends to see the fabric folds and cord trim. |
| Refectory | The long dining table faces a copper range hood, dark cabinets, hanging pans and matching pendant lights. Place settings, cups, bread and serving bowls have depth at eye level. |
| Library | The gallery lifts into a fan vault. Look up for the glass rosette and suspended globe. At shelf height, look for book stacks, individual headbands and gilt spines. |
| Private Council | The sightlines between games follow the actual freestanding screens. Walk the centre aisle to see the alternating marquetry, pierced rails, finials and enamel lights. |

## Take a break

There are six places on the two sofas by the fire, eight on the edges of the beds and twelve at the long supper table. For refreshments, approach the tea table between the sofas or the counter to the right of the copper hood in the Refectory. The Library and Private Council have chairs at the game tables.

[The seating plan](../public/rest-places.js) puts the seat pivots on the cushions and folded bedcovers. Each height is measured from the local floor. The two refreshment points use the surface of the table or counter. During construction we checked all 28 positions against the exported room meshes. Each had a clear approach from the Arena to within two metres. We checked clearance for the torso, lap and lower legs at the 26 seats using boxes in the direction of the seat. Animated gestures and loose clothing can reach beyond those boxes.

## How the rooms are made

[The furnishing kit](../public/furnish.js) builds in metres using the same draw batches as the house. It shares profiles and texture objects between repeated fittings. Thick timber surrounds, layered leadwork, cloth folds, clocks, furniture, dishes and fixtures turn with the camera. The glass, book spines and textile patterns are surface art. The sealed windows have opaque illuminated backings. The mantel clock is decorative. The game timers run independently.

[The fire and candles](../public/embers.js) share one moving mesh. Watch the four tapers at Crown & Ash or the candles and rising sparks by the hearth. The flames bend in three dimensions. Furniture and guests can obscure the light. The room's reflected light remains baked. While travelling, in speed mode or with reduced motion, the static glow remains and the extra draw is skipped.

[The texture generator](../studio/furnish.js) draws the seven original WebP assets with seeded grain, curves, borders and radial glazing. They total 702,664 bytes on disk. All seven matched a second generation byte for byte in the same Node environment. These patterns use no external photographs, fonts or image downloads. The source art and code are part of Vesper. The existing Blender crown, taper and chair workshops and the shared material sources are documented in [Art and sound sources](STUDIO.md).

The Crown & Ash table displays two opposing seven-card hands. The green cloth and outer candle rail have different heights. Chips, holders and the coronet cushion use the corresponding support surfaces. Printed ranks on the showroom table illustrate a fresh hand. The live deal, private cards and outcomes come from the server after a guest joins.

## Rebuild and verify

Players need only the shipped files. For an art rebuild, use the Node and Python dependencies in [the studio guide](STUDIO.md) and run these commands from the repository root. Use a fresh working directory for the exported meshes so old rooms cannot contribute extra triangles.

```sh
export STUDIO="$(mktemp -d)"
node studio/furnish.js
node studio/geometry.js
python studio/ambient.py
python studio/light.py
python studio/felt.py
node --test tests/furnish-support.test.js
node tests/furnish-bake.js
node tests/embers.js
```

Use the same geometry directory to rebuild indirect illumination and distant views with `python studio/indirect.py` and `python studio/vistas.py`. Refresh map thumbnails from a running game using `node studio/rooms.js`.

The [geometry report](checks/rooms.txt) covers the complete house. The exporter counted 1,808,007 static corners and 3,354,632 opaque triangles including individual chairs. These totals sum all 21 rooms at full detail. A rendered frame uses a visible subset with cheaper distant geometry and fewer small details while walking.

- The camera test intersects the meshes with three eye heights around 1.81 m, accounting for the raised Arena and basement stairs. It samples each cut every 8 cm or less against the navigation plan with the secret door open.
- The character check traces a 52 cm wide box along each of 25 straight walking lanes, from 9 cm to 1.86 m above the floor. It also checks the route from the Arena to conversation distance for all 12 residents. This catches blocked bodies. It does not simulate every animated hand, cape or meeting between visitors.
- The table test checks all 62 pedestals at ground level and compares the mesh footprint with the registered radius. It groups triangles by shared vertices and follows contacts up from the floor with a 3 mm tolerance. Intersecting bounding boxes can hide subtle gaps or overlaps. The visual checks remain useful.
- The bake check verifies finite coordinates, one ambient byte per exported static corner, and image dimensions for the floor masks and the stepped felt. Rebuild if positions change, even when the number of vertices stays the same.

The comparison run captured 20 matched camera pairs at 1120 × 700. A second pass checked 14 views at 1280 × 800 with the updated table meshes. Chromium reported no script errors or pending texture requests at capture. Across those views the renderer reported 18–106 draws and 68,070–434,526 triangles. Sampled JavaScript heap usage was 25–55 MiB. These figures describe single settled frames on a shared software renderer and exclude GPU memory.

For a visual check, start a disposable local server and run the camera script in a second terminal. Set `CHROME` if Chromium is installed outside `/usr/bin/chromium`. The test adds a camera probe to the local browser response only. It uses legal viewpoints, waits for motion and texture loading to settle, and writes each capture with a JSON report. Run without camera names to visit every preset.

```sh
VESPER_SAVE="$(mktemp -d)/walk.sqlite" PORT=3173 npm start
```

```sh
PORT=3173 WIDTH=1280 SHOTS=/tmp/vesper-rooms node tests/furnish.js arena-crown home dorm-bed kitchen library-door council-door
PORT=3173 SHOTS=/tmp/vesper-embers node tests/embers.js --webgl
```

The second test holds guest movement still and advances the flames alone. In software WebGL at 900 × 563, all five views showed visible motion across three timestamps. An opaque panel hid the effect from all four tested directions in both rooms. The effect adds one draw per visible pass, with 456 triangles in the Arena or 1,960 in the Living Quarters. A separately rendered close-up can draw it again.
