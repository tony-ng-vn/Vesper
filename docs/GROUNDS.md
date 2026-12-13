# South Gardens and the Orangery

From the South Gardens, walk between the fountains toward the clock. The paired metal strips bend around the stone bases and continue through the arch. The four games in the Orangery are Brass Balance, Sum of Stars, The Impostor and The Circuit. The north exit below the organ leads to the Card Salon. Turn back to see the South Gardens sign under the other face of the clock. The unobstructed doorway frames the bandstand.

## Working parts

* The Orangery has nine iron ribs on a 2.963 m grid. A four-sided extrusion joins the faces along each curve. Broad ribs, gallery arches, the main door and the wing fanlights remain in place as the guest walks. Narrow secondary bands can drop out. The two tower frames bear on the roof deck above the Mint and Clock Court. The side bays contain recessed planters, sills and transoms. Bracketed lanterns flank the entrance.
* Water sits at 0.576 m, inside a stone coping that rises to 0.674 m. Fourteen angled outlets per basin match the existing ballistic streams. Each central jet leaves the 2.25 m nozzle as a continuous rising column and breaks up into droplets. The [basin reflections](WATER.md) remain live.
* Each glass panel has local coordinates tied to its frame. The sky, the glazing and moving water share the same sky lookup. Wrapped longitude derivatives avoid a dotted mip boundary as the player turns. The sky and sun direction match the opaque shader. Garden foliage receives the directional visibility at the corners of each spray. Geometry that occludes the sun is collected from both rooms.
* The organ case carries seven groups of thirteen visible pipes. The silk canopy gathers below the truss and clears the circular vault. The console beside the north door has two 61-key manuals, eight stops and 32 pedals. The ivory and black key banks stay visible in motion. The 1024 × 672 score shows three staves per system. The porcelain drawknobs name the pedal, accompanying manual II and solo manual I. Each inscription takes its rank and foot length directly from the recital registration. Bars 9–16 use the same melody, left hand and pedal values as [First Light](../public/organ.js). Start the recital from the in-game music control.

The bandstand and planting beyond the railing give depth to the view. They are scenery outside the walkable boundary. The console displays the recital score and does not accept individual key presses. Garden leaves are intersecting textured sprays, with soft approximate shadows under distant trees. Window reflections sample the sky with a small curvature per pane. They do not trace guests or interior furnishings.

## Geometry and release checks

The [geometry checks](../tests/grounds.js) trace rays around both rims and through both doors, inspect the terrace gaps, test occupied space below the towers, and verify the canopy, organ and banner clearances. They trace the sightlines to the drawknobs and check the backing under the ink. They also check six navigation targets from the garden, including all four tables. An additional graph checks that no opaque component is wholly separated by air from its supports at a tolerance of 2 mm. This bounding-box test cannot verify the exact joinery of every part.

| Both rooms combined | Initial | Revised |
| --- | ---: | ---: |
| Static light samples before deduplication | 368,727 | 295,655 |
| Exported opaque triangles including chairs | 356,432 | 334,580 |

The two geometry exports were repeated and compared byte for byte. The other 19 rooms kept identical SHA-256 values for each of their positions and normals, triangles, material records and table manifests. The clearance test found no conflicts on the playable floor or along resident routes. All 65,536 sampled solar depths agreed with the exported opaque geometry within 0.245 mm. The mean difference across 114 neighboring floor-map pairs at the threshold was 2.04 levels of 255 in the ambient visibility channel.

## Light and transfer costs

The scalar visibility maps are fallbacks for the RGB lighting. The new RGB field uses 1,024 rays per welded corner followed by 240 samples for three more diffuse bounces. That last pass traced 248,948,360 rays across both rooms. Recompute the sunlight atlas, floor visibility and both room fields whenever geometry changes.

| Asset or resource | Initial | Revised |
| --- | ---: | ---: |
| Both RGB fields | 523,946 B | 444,383 B |
| Both scalar fields | 368,727 B | 295,655 B |
| Two floor maps and the sun atlas | 1,467,285 B | 1,601,374 B |
| All seven maps on disk | 2,359,958 B | 2,341,412 B |
| Palace source under `gzip -9nc` | 13,222 B | 26,138 B |

The three PNG files grew by 134,089 bytes. A normal session downloads the color fields and skips the two scalar fallbacks, so its five maps grew by 54,526 bytes. The score and all eight inscriptions share one 1120 × 672 canvas. It needs 2.87 MiB of RGBA8 storage before mipmaps. The lettering adds sixteen triangles to the score pass and no image request.

## Eye-level checks

The controlled comparison starts from revision `f758c48` and changes only the gardens, hall and their lighting. Chromium and SwiftShader ran on one shared CPU core with automatic quality. Each version used 14 matched views at 1.81 m, with simulation held during capture. The drawing buffer was 960 × 600 at rest with an HDR intermediate and 644 × 402 in motion. A second pass sampled 30 successive travel positions down the center aisle from world Z 80.65 to 40.978 m. The results below include secondary draws such as water reflections.

| View | Initial triangles | Revised triangles | Initial draws | Revised draws |
| --- | ---: | ---: | ---: | ---: |
| Median at rest | 173,582 | 182,070 | 58 | 60 |
| Median in motion | 48,561 | 62,699 | 32 | 32.5 |
| Garden entrance at rest | 603,588 | 671,062 | 171 | 177 |
| Garden entrance in motion | 88,530 | 118,592 | 40 | 42 |
| Median along the 30-step walk | 80,083 | 91,335 | 37 | 38 |

Keeping the structural arches visible during travel increases the number of submitted triangles. Across the walk, peak typed-array storage for geometry in visible groups fell from 16.34 to 14.70 MiB. This excludes textures, render targets, and hidden rooms. The walk's median render and synchronous pixel read took 319.1 ms before and 389.6 ms after in software. These timings include shared host contention and cannot predict frame rates on hardware GPUs. This comparison did not measure native 4K.

* At `(9.25, 63.6)` with yaw −1.04 and pitch 0.36, the seam in the sky over the east facade vanished. Along the computed longitude wrap, 122 of 276 sky rows previously showed a sharp dark step above ten luminance levels. The revision showed two. This is a local contrast check on the captured JPEG, sensitive to cloud edges and encoding.
* All 36 sightlines to the four gallery and portal signs were clear. Neither edited room lost its RGB lighting across the original 116 frames or the eight follow-ups. The Clock Court side room used its fallback at one hall pose on the first run. Repeating that pose confirmed the color field loaded in all six visible rooms. The garden and wing views also drew without errors when the foliage received no sun map.
* At 960 × 540 the [water test](../tests/water.js) rendered both basins and the near lip. Disabling reflected architecture changed 26,269 pixels at the terrace. Advancing the water changed 23,746. A forced WebGL reset regenerated the reflection.

## Daylight at eye height

The sky, glass and water sample the same panorama. The bright cloud opening near 18 degrees lines up with the sun at 40 degrees. The mapping keeps the horizon level and leaves the sky opposite the sun unchanged. The two faces of a thin pane contribute to the reflection at grazing angles.

The shadow map stores height along the sun rays. On the building, the full view compares the receiver height with four neighbouring samples before blending their coverage. The paving keeps its baked solar penumbra. In the hall, eight samples of the visibility field estimate how much of the view ray reaches sunlight. Skylight and direct scatter share one attenuation term. Performance mode uses a room average for air visibility.

The outer decks extend past the sun map. Beyond its boundary, the shader projects the two roof rectangles onto the lawn. This estimate omits the finer ribs and trees.

The two porch lamps project through both ends of the arched soffit. The [light test](../tests/grounds-light.py) compares those projections with 16,384 lines of sight from the aisle. The projection approximates the opening and omits smaller obstructions.

The organ canopy takes light through the cloth from the fanlight behind it. As the folds become too narrow to resolve, their normals approach the slope of the gathered fabric.

## Reproduce the pair

Use the dependencies in [the studio guide](STUDIO.md) and [transport notes](TRANSPORT.md). Run from a clean build copy. The scalar maps and sun atlas are written into the playable assets by the studio scripts. The commands below use a fresh workspace for the pair so that the lighting pass cannot accidentally include unrelated intermediate room exports.

```sh
export STUDIO="$(mktemp -d)"
export LIGHT_OUT="$STUDIO/bounce"
export BOUNCE_IN="$LIGHT_OUT"
export TRANSPORT_OUT="$STUDIO/transport"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
node studio/geometry.js promenade orangery
python studio/sunlight.py
python studio/ambient.py
python studio/light.py
RAYS=1024 python studio/indirect.py promenade orangery
python studio/transport.py --samples 240 promenade orangery
cp "$TRANSPORT_OUT"/bounce/promenade.vgi "$TRANSPORT_OUT"/bounce/orangery.vgi public/materials/bounce/
node tests/grounds.js
node tests/furnish-bake.js promenade orangery
node tests/water.js --geometry
python tests/grounds-light.py
env -u STUDIO node tests/light.js
```

With the local test server running and Chromium installed, run `RESET_WATER=1 WIDTH=960 node tests/water.js` for the mirror and reset checks. For the exterior and organ, run `WIDTH=960 node tests/palace.js approach organ`.

The full-house probe and distant mesh exports use all rooms. Follow the full build steps in the studio guide when rebuilding those shared assets.

## Sources

The structural studies, two supplied architectural references and license for the existing Poly Haven sky are in the [studio source log](STUDIO.md). The garden geometry, moldings, trusses, musical engraving, planting arrangement and shaders are procedural source in [palace.js](../public/palace.js). The dimensions are design choices for Vesper. This pass reuses the existing leaf atlas, window and banner artwork and the game's own score. It introduces no additional third-party images, audio or fonts.
