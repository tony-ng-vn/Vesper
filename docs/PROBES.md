# Light on moving guests and held objects

A lamp warms a guest’s sleeve as they pass a table. A person crossing a shaft of sunlight gets a brighter shoulder on the window side. A cup in the first-person view picks up the colour of that part of the room. These effects use a small, shared light field calculated from the shipped room meshes.

## Runtime

[The sampler](../public/probes.js) fetches [the packed field](../public/materials/probes.bin) once at low priority. It requires no GPU textures or render targets. The field stays in CPU memory during a WebGL reset. The cast samples RGB and a direction at chest height, including seated guests, and applies both in linear light before tone mapping. First-person hands sample RGB 28 cm below the camera. The material can reuse a three-element output buffer each frame.

```js
import { roomAt } from './plan.js'
import { loadProbes, probe, probeDirection, probeSun } from './probes.js'

void loadProbes()
const rgb = new Float32Array(3)
const incident = new Float32Array(3)

function update(x, y, z) {
  const r = roomAt(x, z)
  probe(x, y, z, r, rgb)
  probeDirection(x, y, z, r, incident)
  return probeSun(x, y, z, r)
}
```

Use world metres, including the room’s elevation. RGB is a multiplier in the range 0.76–1.26. The direction points toward the dominant illumination. Its length measures how strongly directional that light is. The cast uses a small dot product with the world normal, so uniform illumination has no preferred side. The optional sun channel gives direct visibility from 0 to 1 before artistic daylight intensity. It can be sampled higher in the room for effects.

Calls made before loading, outside the room, or after a failed download return neutral RGB, a zero vector and zero sun. Concurrent loads share one request. A failed load resolves to `false` and a later call can retry. The loader validates the format, length, room directory, height ordering and CRC before exposing samples.

## Rebuild

The production bake uses the game’s own meshes and materials. No external artwork, maps or measurements were imported. Python 3 with NumPy 2.3.5 and embreex 4.4.0.post1 was used for the supplied field. From the project root with the Node and Python dependencies available, run the following.

```sh
export STUDIO="$(mktemp -d)"
node studio/geometry.js
nice -n 8 python studio/probes.py
node tests/probes.js
```

If the current geometry export already exists, point `STUDIO` to its root or its `geometry` directory and skip the export. The Python pass uses one logical CPU on Linux. `PROBE_OUT` chooses a separate output for comparisons and `PROBE_RAYS` controls the number of sphere directions. Regenerate after changing opaque geometry, light positions, windows or the floor plan. Keep the window profile and room daylight settings in [the baker](../studio/probes.py) aligned with [the renderer](../public/world.js).

## What the bake stores

Each 24 m square has a 25 × 25 grid, including both boundaries. Nine sample planes use local heights of 0.18, 0.75, 1.23, 1.73, 2.56, 4.15, 6.55, 9.65 and 13.8 m. The denser lower bands cover seats, standing guests, tables and hands. The fixed origin of the lower rooms is −3.6 m, even where steps rise within a room.

Each point samples 512 directions over the full sphere with a reproducibly rotated Fibonacci sequence. Rays hit the actual static room triangles, including fixtures, chairs and tables. A secondary ray tests whether the hit surface can see a light source. Its albedo, incidence and distance affect the reflected light. Nearby surfaces reduce ambient access. Explicit shadow rays to area-weighted clusters of emissive triangles help narrow lamps contribute even between sampled directions. Sixteen additional rays across a 42 cm patch test the projected clerestory glazing or the outdoor roof silhouette in rooms with daylight.

The garden and Orangery are traced together. Their shared threshold takes the mean of both estimates. Other open doorways ease to the same neutral value at the boundary. A small horizontal filter suppresses noise, then runtime trilinear interpolation blends the nearest eight points.

The binary contains 118,125 samples and occupies 827,175 bytes. The 12-byte `VPR1` header carries the room count, grid width, height count, stride and a little-endian CRC32 of the remaining bytes. That payload starts with nine little-endian float heights and 21 zero-padded, 12-byte ASCII room IDs. Samples follow in room, height, Z, X order. Each stores three colour multipliers, direct visibility and the three signed components of the luminance-weighted first angular moment, one byte each.

## Checks and limits

`node tests/probes.js` checks every packed point against an independent reader, off-grid interpolation, all 31 room adjacencies, warm and cool colour response, windowless rooms, known sun and shade positions, seated-height bands and failed downloads. It also reports sample time on the current machine. Run `node tests/probes.js --browser` with Chromium installed to exercise mobile loading, HTTP failure, payload damage, delayed responses and recovery without a GPU or a game server. Set `CHROME` to the executable path if needed. The walkable coverage check evaluates 6,779 integer positions at a height of 1.3 m.

This field represents static lighting with one diffuse bounce and a limited directional description. It cannot track moving occluders, simulate reflections in a polished cup or reproduce a narrow shadow edge on individual fingers. The room shader retains its detailed surface lighting and the cast retains its contact shadows. The interpolation and strength limits keep those separate effects readable.
