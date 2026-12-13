"""Compare the shipped hall air field to dense, direct sun samples at eye height.
Run python tests/hall-air.py from the project root after studio/sunlight.py.
"""
from pathlib import Path

import numpy as np
from PIL import Image

maps = Path('public/materials')
depth = np.asarray(Image.open(maps / 'garden-sun.png'), dtype=np.float32)
height = (256 * depth[..., 0] + depth[..., 1]) / 2048
image = np.asarray(Image.open(maps / 'hall-air.png'))
assert image.shape == (224, 384, 3)
tiles = image.reshape(2, 112, 4, 96, 3).transpose(0, 2, 4, 1, 3).reshape(8, 3, 112, 96)
assert np.array_equal(tiles[:-1, 2], tiles[1:, 0]), 'Discontinuous height slabs'
assert (tiles[:, 1:] >= tiles[:, :-1]).all(), 'Clear fraction must increase with height'
air = np.concatenate([tiles[:, :2].reshape(16, 112, 96), tiles[-1, 2:]]) / 255.


def visibility(u, v, y):
    # Centre the samples, then interpolate across four neighbours on each plane.
    coord = np.stack([y - .08, (v - 35) * 8/3 - .5, (u + 13) * 8/3 - .5])
    coord = np.clip(coord, 0, np.array(air.shape)[:, None, None] - 1.00001)
    lo = coord.astype(int)
    frac = coord - lo
    result = np.zeros_like(y)
    for corner in np.ndindex(2, 2, 2):
        i = np.array(corner)[:, None, None]
        weight = np.where(i, frac, 1 - frac).prod(axis=0)
        result += weight * air[tuple(lo + i)]
    return result


def scatter(hits, count, field=False, phase=.5):
    eye = np.array([0., 1.81, 57.2])
    delta = hits - eye
    # Match the bounded march from the surface back toward the viewer.
    distance = np.linalg.norm(delta, axis=1)
    span = np.minimum(23., distance)
    t = 1. - (np.arange(count)[None, :] + phase) / count * (span / distance)[:, None]
    x, y, z = (eye + delta[:, None, :] * t[..., None]).transpose(2, 0, 1)
    u, v = x + y * 53/83, z + y * 84/83
    if field:
        clear = visibility(u, v, y)
    else:
        h = height[((v - 34) * 32).astype(int), ((u + 18) * 32).astype(int)]
        s = np.clip((y - h + .095) / .063, 0, 1)
        clear = s * s * (3 - 2*s)
    # The same air attenuates both skylight and sunlight. Only the
    # fraction reached by the sun contributes to the forward lobe.
    density = .0038
    return clear.mean(axis=1) * span * (-np.expm1(-density * distance) / (density * distance))


# Organ, trusses, galleries and floor, including rays beyond the march limit.
rng = np.random.default_rng(65)
x = rng.uniform(-7.5, 7.5, 512)
z = rng.uniform(37, 56, 512)
hits = np.concatenate([
    np.stack([x, rng.uniform(.1, 8, len(x)), np.full_like(x, 36.6)], axis=1),
    np.stack([x, 7.8 + np.sqrt(7.6**2 - x**2), z], axis=1),
    np.stack([np.sign(x) * 10, rng.uniform(.1, 7.5, len(x)), z], axis=1),
    np.stack([x, np.full_like(x, .08), z], axis=1),
])
dense = scatter(hits, 256)
old = scatter(hits, 12, phase=rng.random((len(hits), 1)))
filtered = scatter(hits, 8, field=True)


def error(v):
    return np.sqrt(np.mean((v - dense)**2))


print(f'{len(hits)} rays, RMS {error(old):.3f} -> {error(filtered):.3f} m, '
      f'mean {filtered.mean():.3f} vs {dense.mean():.3f} m')
assert error(filtered) < .8 * error(old)
assert abs(filtered.mean() / dense.mean() - 1.) < .04
