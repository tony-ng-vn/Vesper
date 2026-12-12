"""Check resolved detail on the right stone reveal during a Card Salon turn.

Run after a salon capture with YAW=5, or its recorded YAW_PATH equivalent.
A higher density accepted capture can serve both sides of an A/B via --anchor.
This narrow gate complements, and never replaces, the full-frame yaw.py checks.
"""
import argparse
from pathlib import Path

import numpy as np

from yaw import camera, capture_pairs, luma, pixels, require, rms, warp


def reveal(row):
    # Project both 115 mm end faces through the measured eye. The fitting
    # replaces duplicate stone and brass faces at x = 2.480 m. No pixel crop
    # follows this patch through the swing, and the threshold hides its base.
    x, y, z = row['eye']
    require(-3 < x < 0 and 16 < z < 19, 'expected the salon approach')
    v, u = np.ogrid[:row['h'], :row['w']]
    inv = np.linalg.inv(camera(row))
    def ray(i):
        return inv[i, 0]*u + inv[i, 1]*v + inv[i, 2]
    with np.errstate(divide='ignore', invalid='ignore'):
        t = (2.48 - x) / ray(0)
        yp, zp = y + t*ray(1), z + t*ray(2)
    return (t > 0) & (yp > 0) & (yp < .50) & (abs(zp - 12) >= .125) & (abs(zp - 12) <= .24)


def check(directory, anchor=None):
    previous = None
    failures = []
    for row, ref in capture_pairs(directory, 'salon', anchor):
        image, target = pixels(directory, 'salon', row, ref, anchor)
        error = image - target
        mask = reveal(row)
        require(mask.sum() >= 80, 'place the right salon reveal in view')
        spatial = rms(luma(error)[mask])
        temporal = p95 = 0
        if previous is not None:
            old, valid = warp(previous[0], row, previous[1])
            require((valid & mask).sum() >= 80, 'reveal left the field of view')
            delta = (error - old)[valid & mask]
            temporal = rms(luma(delta))
            p95 = float(np.percentile(abs(delta).max(axis=1), 95))
        # Every step must pass, including the worst arc. A stable smear or
        # a constant brightness offset is still caught by spatial error.
        if spatial > 8 or temporal > 8 or p95 > 28:
            failures.append(row['sample'])
        print(row['sample'], int(mask.sum()), f'{spatial:.2f} {temporal:.2f} {p95:.2f}')
        previous = row, error
    require(not failures, 'discontinuous salon reveal in ' + ', '.join(failures))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('directory', type=Path)
    p.add_argument('--anchor', type=Path)
    args = p.parse_args()
    print('step pixels spatial temporal RGB95')
    check(args.directory, args.anchor)
