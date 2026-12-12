# Floor wear

The stone and timber carry a static record of plausible travel through the house. The bake simulates walks with the live route planner. It reads no player histories, accounts or saved matches. It does not accumulate wear during a session.

## Sources and scale

- `public/plan.js` supplies the 24 m room grid, links, residents, table radii, collision tests and path planner. The unlocked layout gives the hidden passage an older trail even when the gate is shut.
- `public/world.js` supplies the approach distances. A table accepts a guest within its radius plus 1.54 m. A resident accepts an approach within 1.75 m.
- `public/life.js` and `public/rest-places.js` supply seat centres, orientations and sizes. The script chooses a nearby clear grid point for standing up. It also visits beds, sofas and service points.
- `studio/atelier.py` sets chair leg centres at ±0.307 m and ±0.295 m before scaling. Four traces per chair follow a 0.21–0.41 m pull and up to 0.28 radians of swivel. Sofas and beds stay put.
- All patterns are generated here from project geometry and seeded noise. No external photographs, texture libraries or additional art licences are involved.

## Bake

From the project root, use Node with the installed development dependencies and Python with NumPy, SciPy and Pillow with WebP support. This build used Node 24.22.3, NumPy 2.3.5, SciPy 1.17.0 and Pillow 13.0.0. The web server needs none of the Python tooling.

```sh
nice -n 6 node studio/patina.js /tmp/vesper-wear
nice -n 6 env RAYON_NUM_THREADS=1 UV_THREADPOOL_SIZE=1 node tests/patina.js /tmp/vesper-wear
```

The output directory defaults to `public/materials/wear` for both commands. To rebake selected floors, append room IDs after the directory, for example `node studio/patina.js /tmp/vesper-wear arena library`. Retest the complete set after any changes to doorways, furniture or navigation. The generator processes one floor at a time. Seeds derive from the room ID and shared threshold positions. Encoder and library versions can affect compressed bytes.

## Method

Every opening leads to every other opening, playable table, seal, seat, service point and local resident. Lower-weight trips model switching tables or walking around the fountain basins. These relative weights express an art direction choice. A baker cannot infer the popularity of a game from its geometry.

The integrator weights each segment by its length and adds gentle lateral drift that tapers at turns. Gaussian radii of 0.4 m, 0.76 m and 1.36 m spread the paths into overlapping walking lanes. A feathered walkability mask keeps the central pedestals and closed wall bays dark. Chair feet can reach inside that mask. Fine scuff lines use a 48 mm radius, with a wider patch for someone pivoting behind a seat. Four scales of seeded grain break up the sheen. A matched threshold profile blends into each room over 1.52 m. The 96th percentile normalises each floor independently so a private room can still show a favourite path.

## Sampling

Each 512 × 512 WebP covers one 24 m square, or 46.875 mm per texel. In the image, X increases rightwards and Z increases downwards. With the default Three.js texture flip, sample the same UVs as the baked floor lighting, `vec2(.5 + p.x / 24., .5 - p.z / 24.)`. Clamp both axes and read red directly as linear data. Zero is untouched and one is highly polished. The shader adjusts roughness, surface relief and tint. The map contains no painted light.

A decoded RGBA8 texture would use about 1 MiB before mipmaps, or 1.33 MiB with the full chain. Transfer size and GPU allocation differ. The physical effect is deliberately small. The bake cannot predict a particular player's path or leave a live chair mark, and floor coverings may hide portions of it.

## Verification

`tests/patina.js` reads the delivered files, checks dimensions, coverage, scalar values, uniqueness and download budget, then follows the simulated routes. It verifies clear walking segments, dark table centres, chair foot exposure and the entire boundary at each connected doorway. Checking the off-centre tables catches rotations and flipped UVs.

The verified set contains 21 maps totalling 324,782 bytes. It covers 31 linked openings, 61 playable tables, the Seal, 246 game chairs, 12 dining chairs and 16 other domestic positions. Of 1,509 planned trips, five start in interaction range and add no distance. The other 1,504 span 19,858 metres in aggregate. Samples along the paths averaged 0.638 on the 0–1 scale. The lowest individual room mean was 0.501. The largest difference between adjacent decoded boundary samples was 5 out of 255.
