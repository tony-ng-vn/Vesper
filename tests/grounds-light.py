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
