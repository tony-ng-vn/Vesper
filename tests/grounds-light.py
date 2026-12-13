"""Independent spot checks on the released sun atlas and the two threshold texels."""

import os
from pathlib import Path

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from PIL import Image

source = Path(os.environ["STUDIO"]) / "geometry"
maps = Path("public/materials")
sun = np.array(Image.open(maps / "garden-sun.png"), dtype=np.uint32)
assert sun.shape == (2048, 1536, 3)
scene = EmbreeScene()
objects = []
for room, z in (("promenade", 72), ("orangery", 48)):
    triangles = np.fromfile(source / (room + ".bin"), np.float32).reshape(-1, 3, 3)
    triangles[:, :, 2] += z
    objects.append(TriangleMesh(scene, triangles))

# Sample texel centres along the same world-space ray that drives the sky,
# the stone shader and the leafy sprays. The two channels store 1/2048 m.
rng = np.random.default_rng(7332)
j = rng.integers(0, 2048, 65536)
i = rng.integers(0, 1536, 65536)
x = (i + .5) / 32 - 18
z = (j + .5) / 32 + 34
foot = np.stack((x, np.zeros(x.size), z), -1).astype(np.float32)
beam = np.broadcast_to(np.array([53 / 83, -1, 84 / 83], np.float32), foot.shape).copy()
distance = scene.run(foot - 24 * beam, beam, query="DISTANCE")
first_hit = np.clip(24 - distance, 0, 24)
decoded = (sun[j, i, 0] * 256 + sun[j, i, 1]) / 2048
error = np.abs(first_hit - decoded)
bad = np.count_nonzero(error > .00025)
print(len(i), "sun samples,", bad, "outliers, max", error.max() * 1000, "mm")
# Allow a few rays exactly tangent to different triangle edges on other CPUs.
assert bad < 7

# Blue is direct sunlight, which changes as a shadow crosses the doorway.
# Use the slowly varying red visibility channel to catch a reversed row
# or an unbaked strip at the seam of the two independently filtered maps.
def floor(room):
    image = Image.open(maps / (room + "-bake.png"))
    assert image.size == (768, 768)
    return np.asarray(image, np.float32)


aperture = slice(384 - 57, 384 + 57)
delta = np.abs(floor("orangery")[-1, aperture, 0] - floor("promenade")[0, aperture, 0])
print(len(delta), "threshold pairs, mean absolute AO difference", delta.mean(), "of 255")
assert delta.mean() < 6

# Both lamps must illuminate the aisle through the same opening as the
# visitor. Compare the two projected arcs used by the shader with actual
# lines of sight. Stop 295 mm short to exclude the lamp's own housing.
receivers = np.random.default_rng(54235).uniform(
    [-2., .04, 51.], [2., 1.81, 58.7], (8192, 3)
).astype(np.float32)
for side in (-1., 1.):
    source = np.array([side * 2.56, 3.19, 60.532], np.float32)
    to_lamp = source - receivers
    distance = np.linalg.norm(to_lamp, axis=1)
    hit = scene.run(receivers, to_lamp / distance[:, None], query="DISTANCE")
    clear = hit >= distance - .295
    x, y, z = receivers.T
    t = (np.array([58.735, 59.886])[:, None] - z) / to_lamp[:, 2]
    radius = np.hypot(x + t * to_lamp[:, 0], np.maximum(0., y + t * to_lamp[:, 1] - 2.43))
    edge = np.clip((2.62 - radius.max(axis=0)) / .34, 0., 1.)
    light = edge * edge * (3 - 2 * edge)
    error = np.mean(np.abs(clear - light))
    print(source, "mean absolute visibility error", error)
    assert error < .18
    assert np.mean(light * ~clear) < .12

# The real roof extends beyond garden-sun.png at x=-18 and x=30 m.
# Compare the deck alone with full geometry on both outlying lawn strips.
for side, edge in ((-1., -18.), (1., 30.)):
    lower, upper = sorted([edge, edge + side * 14.])
    lawn = np.random.default_rng(7684).uniform(
        [lower, 0., 60.5], [upper, .85, 74.5], (16384, 3)
    ).astype(np.float32)
    sun_ray = np.broadcast_to(beam[0], lawn.shape).copy()
    foot = lawn + lawn[:, 1:2] * sun_ray
    beyond = side * (foot[:, 0] - edge) > 0.
    projected = foot - 8.237 * sun_ray
    x = np.abs(np.abs(projected[:, 0]) - 23.99) - 12.19
    z = np.abs(projected[:, 2] - 53.5) - 6.655
    cover = np.clip(.5 - np.maximum(x, z) / .14, 0., 1.)
    deck = cover * cover * (3. - 2. * cover)
    hit = scene.run(lawn - 24 * sun_ray, sun_ray, query="DISTANCE") < 24.
    error = np.mean(np.abs(hit - deck)[beyond])
    print(edge, "m edge, mean absolute visibility error", error)
    assert error < .5 * hit[beyond].mean()
    assert np.mean((deck * ~hit)[beyond]) < .001
