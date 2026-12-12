"""Filter the hall's sun-depth bake for ray marching through air.

Also runs from studio/sunlight.py. Surface shadows still use full-resolution
occluder heights. For scattering, compare every ray with each sample plane
BEFORE averaging the clear fraction. Averaging heights would leak through
the roof and make thin iron members disappear.
"""
from pathlib import Path
import numpy as np
from PIL import Image

directory = Path(__file__).resolve().parents[1] / 'public/materials'


def volume(depth):
    # 36 x 42m in the sun projection, starting at x -13, z 35. The hall
    # and its roof project within this inset of the 32 texels/m atlas.
    block = depth[32:1376, 160:1312].astype('f')
    h = (256 * block[..., 0] + block[..., 1]) / 2048
    planes = []
    for y in .08 + np.arange(17, dtype='f'):
        t = np.clip((y - h + .095) / .063, 0, 1)
        clear = t * t * (3 - 2 * t)
        visibility = clear.reshape(112, 12, 96, 12).mean(axis=(1, 3))
        # Compact separable reconstruction kernel on projected air only.
        for axis in (0, 1):
            v = np.swapaxes(visibility, 0, axis)
            padded = np.pad(v, ((1, 1), (0, 0)), mode='edge')
            visibility = np.swapaxes(.5*v + .25*(padded[:-2] + padded[2:]), 0, axis)
        planes.append(np.round(visibility * 255).astype('uint8'))
    # Overlap adjacent slabs at each even plane to sample x, y, z
    # continuously with one bilinear fetch and a channel interpolation.
    tiles = [np.stack(planes[i:i+3], axis=2) for i in range(0, 16, 2)]
    return np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])])


if __name__ == '__main__':
    atlas = volume(np.asarray(Image.open(directory / 'garden-sun.png')))
    Image.fromarray(atlas).save(directory / 'hall-air.png', optimize=True)
