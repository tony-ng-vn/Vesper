# Diffuse colour transfer

In the Living Quarters, look at the undersides of the mouldings and the edges of the sofa cushions nearest the windows. At Crown & Ash, look under the table rail. These surfaces receive some of the colour of nearby lit cloth, wood and metal. A corner hidden from the direct light can still see a bright patch on the next wall.

The [C++ kernel](../studio/transfer.cpp) extends the [first lighting pass](../studio/indirect.py) by following three more segments of each diffuse path. The [Python driver](../studio/transport.py) combines the result with the first pass in the same compressed VGI1 format. The browser still reads three bytes per static corner and uses the existing shader. There are no extra draw calls, textures, native dependencies or network requests for these reflections.

## What is calculated

1. Read the triangles, materials and ordered split corners from [the mesh exporter](../studio/geometry.js). Include chair instances as occluders. The two rooms at the glass threshold share a ray scene, aligned by their 24 m offset. Elsewhere a ray that leaves the room sees the ambient sky.
2. Weld receiver samples only where both position and normal match to five decimal places. Start each primary ray 4 mm above the receiver. Sample the hemisphere with a rotated cosine-weighted disk. Measure the same distance-dependent visibility response as the first pass.
3. Carry RGB throughput from the first hit into each successive hemisphere, using a new tangent frame at each intersection. The cosine-weighted density cancels the cosine and the diffuse BRDF's factor of 1/π. The remaining factor per reflection is the linear reflectance. Square the stored colour to decode it, reduce metal's diffuse contribution to 48% and cap the brightest reflected channel at 0.91 while preserving hue. A room-specific floor colour approximates the floor material.
4. For a later surface hit, sample a light and trace a shadow ray. The interior uses the main light and two side positions in a 4∶1∶1 ratio. The exterior uses the same sun direction as the first pass. Sample the aperture for soft shadows. Disturb successive ray directions with separate dimensions of a shifted Halton sequence. A room seed makes the result repeatable on the same toolchain.
5. Skip all first-hit radiance because it already contributes to the input VGI1. A later hit on a luminous surface earns its emitted colour once and ends the path. A later escape earns sky colour and also ends the path. A path stops early when its strongest throughput channel falls below 0.00008.
6. Keep the three new energy estimates independent in the offline cache. Restore the full corner order, including duplicated vertices. Add only the increment that fits the original display response and pack one fused VGI1 per room.

The first pass applies a compressive curve to energy before multiplying by visibility. Let `s = E / (0.51 + E)`, let `d` be the new linear energy times the selected gain and let `r = 1 - s`. The incremental response is `d × r² / (0.51 + d × r)`. We estimate `r` from the existing bytes, the original room tint and the new visibility samples. The original byte remains the starting point, so finite sampling of visibility cannot dim the baseline. A zero gain restores the original compressed file byte for byte. Gain above one is an artistic adjustment.

## Build a candidate

Start at the repository root. Follow [the studio guide](STUDIO.md) for the first-pass dependencies. The extension requires a Linux C++17 compiler, Intel Embree 4 development headers and `libembree4.so.4`. The cloud build used GCC 14.2, the Debian 4.3.3 Embree runtime and the matching `libembree-dev` headers. If the headers live outside the compiler's normal include paths, set `CPLUS_INCLUDE_PATH` to the directory containing `embree4/rtcore.h`. The native solver is compiled into a temporary directory at bake time.

Use a clean directory. The following commands leave the playable assets untouched. If a matching first pass already exists under `STUDIO/geometry` and `STUDIO/bounce`, skip the geometry and indirect commands.

```sh
export STUDIO="$(mktemp -d)"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export LIGHT_OUT="$STUDIO/bounce"
export TRANSPORT_OUT="$STUDIO/transport"
node studio/geometry.js
RAYS=1024 python studio/indirect.py arena promenade home orangery library kitchen horology
RAYS=768 python studio/indirect.py garden dorm death prison sky bids workshop scribe mint council cards tunnel exile vault
nice -n 7 python studio/transport.py --samples 240
nice -n 7 node tests/transport.js --catalogue
```

Set `BOUNCE_IN` when the original VGI1 files are in a different directory. For a quick draft, append room names after the options, for example `python studio/transport.py --samples 96 arena home`. Use the same geometry export for both passes. The initial VGI1 header stores the corner count and cannot detect a reordering with the same count.

| Candidate directory | Contents |
| --- | --- |
| `bounce/` | The only files needed by the browser. The release step selects these for `public/materials/bounce/`. |
| `paths/` | NumPy archives with a visibility estimate, three linear RGB energies per unique corner, the corner-order lookup and source hashes. Keep these for adjustments. |
| `reports/` | Per-room JSON with ray counts by depth, shadow queries, mean energy by order, colour deltas, additional saturated channels, sizes and time. |

To compare a softer treatment without retracing or overwriting the previous candidate, run the following. The original first-pass files and geometry must still be available. The driver rejects a stale cache if the geometry, source data or solver has changed.

```sh
export TRANSPORT_PATHS="$TRANSPORT_OUT/paths"
export TRANSPORT_OUT="$STUDIO/softer"
nice -n 7 python studio/transport.py --mix-only --paths "$TRANSPORT_PATHS" --gain 0.65
nice -n 7 node tests/transport.js --catalogue-only
```

`--bounces 1`, `2` or `3` selects how many additional segments to keep. The first pass is always retained. To validate the release after copying the selected candidates, run `LIGHT_REPORT=docs/checks/lighting.json node tests/light.js` with the same `STUDIO`.

## Measured bake

The 21-room run used 240 paths at each of 1,505,288 distinct receiver samples, three extra segments and a gain of one. The secondary pass took 18 minutes 16 seconds on a single worker sharing the cloud CPU. The 1,753,522,536 ray queries included 454,785,390 light visibility tests. A fresh geometry export matched all 84 input files byte for byte.

| VGI1 measurement | Result |
| --- | ---: |
| Packed corner records | 1,808,007 |
| Records with at least one changed channel | 797,122 |
| New channels reaching the packing ceiling | 63 of 5,424,021 |
| Compressed first pass | 2,485,557 bytes |
| Compressed combined pass | 2,671,414 bytes |
| Additional payload across the house | 185,857 bytes |

The mean red, green and blue multiplier increases were 0.00443, 0.00239 and 0.00098 over the house. The Living Quarters showed a warmer change of 0.01247, 0.00601 and 0.00161. These figures describe the packed field before the renderer weights the tints. The runtime skips the floor and light emitters when applying that field.

We compared a 96-path draft against the 240-path run in the Arena, Living Quarters, Library, Refectory, Private Council and Bedchambers. Of the RGB channels across 608,024 corners, 94.9% agreed within one quantization step. The mean absolute difference was 0.00115 in multiplier units. This measures sensitivity to sample count. Both estimates can still share the same modelling error.

## Checks and limits

[The fixture tests](../tests/transport.js) use a pair of planes with known red and green reflectance, a black absorber, a direct emitter, a sealed box and a matte chamber containing lights. They check analytical colour throughput, complete shadow occlusion, decreasing energy across bounces, hard normal splits, unchanged direct emission, exact gain-zero restoration and rejection of a stale material cache. The catalogue check independently reconstructs the input geometry hashes, including the paired exterior volumes, verifies all corner counts and recalculates reported colour changes from the bytes. Repacking all 21 rooms at gain one reproduced the combined files exactly. At gain zero it reproduced all 21 original files.

Reflected light is static. Moving visitors and changing candle flames do not update it. Specular highlights, glazing and the separate floor treatment remain in the real-time renderer. This finite approximation samples diffuse colours from triangle tags, omits transparent decorative billboards and accepts quantization and sampling noise. It cannot recover details finer than the corner spacing, spectral effects or moving shadows. The scalar ambient fallback still works if the RGB field is absent.

## Sources

The solver, orchestration and fixtures were written for Vesper. [Intel Embree](https://github.com/RenderKit/embree) supplies the CPU intersection queries under Apache 2.0. Its library and development headers stay on the build machine. The geometry, material data and their references are described in [the studio sources](STUDIO.md).
