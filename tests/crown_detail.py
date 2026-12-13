"""Track the Crown table's bright lip and stacks through a Card Salon turn.

Use the same YAW_PATH and reference discipline as yaw.py. This small moving
target tests preservation of detail independently of the room-wide report.
"""
import argparse
from pathlib import Path
import numpy as np

from yaw import camera, capture_pairs, details, luma, pixels, require, rms, warp


def plate(row):
    """Project the 2.34 m table and its two outer courses into the eye."""
    x, y, z = row['eye']
    require(row['room'] == 'cards' and z > 13.7, 'need the distant Crown from the Card Salon')
    v, u = np.ogrid[:row['h'], :row['w']]
    inv = np.linalg.inv(camera(row))
    def axis(j):
        return inv[j, 0]*u + inv[j, 1]*v + inv[j, 2]
    dx, dy, dz = (axis(i) for i in range(3))
    # Both door faces occlude the table. A ray must clear each end.
    with np.errstate(divide='ignore', invalid='ignore'):
        visible = (dz < 0) & (dy < 0)
        for door in (11.76, 12.24):
            visible &= abs(x + (door-z)*dx/dz) < 2.48
        # Intersect the ray's horizontal projection with a cylinder
        # containing the brass inlay (R = 1.008 × table radius).
        a = dx*dx + dz*dz
        b = -(x*dx + z*dz)
        disc = b*b - a*(x*x + z*z - (2.34*1.008)**2)
        spread = np.sqrt(np.maximum(0, disc))
        front = y + (b-spread)*dy/a
        back = y + (b+spread)*dy/a
    # 936.5 mm is the lower edge of the band. The taller 5-chip
    # stack and its token extend to 1,359 mm.
    return visible & (b > 0) & (disc >= 0) & (front >= .9365) & (back <= 1.359)


def compare(row, image, target, previous):
    mask = plate(row)
    require(mask.sum() >= 240, 'insufficient Crown coverage')
    error = image - target
    spatial = rms(luma(error)[mask])
    y = luma(target)
    hf, _ = details(y)
    detail, _ = details(luma(image))
    edge = (abs(hf) >= 8) & mask
    edge[[0, -1]] = edge[:, [0, -1]] = False
    require(edge.sum() >= 64, 'need resolved detail on the table')
    response = (detail[edge]*hf[edge]).sum()/(hf[edge]**2).sum()
    strength = rms(detail[edge])/rms(hf[edge])
    temporal = p95 = 0
    if previous:
        old, valid = warp(previous[0], row, previous[1])
        require((valid & mask).sum() >= 240, 'lost table between frames')
        delta = (error - old)[valid & mask]
        temporal = rms(luma(delta))
        p95 = float(np.percentile(abs(delta).max(axis=1), 95))
    return (int(mask.sum()), spatial, response, strength, temporal, p95), (row, error)


def resolved(m):
    _, spatial, response, strength, temporal, p95 = m
    return (spatial <= 10 and temporal <= 10 and p95 <= 28 and
            .70 <= response <= 1.35 and .78 <= strength <= 1.65)


def check(directory, anchor, critical):
    previous = None
    failures = []
    for row, ref in capture_pairs(directory, 'salon', anchor):
        image, target = pixels(directory, 'salon', row, ref, anchor)
        m, previous = compare(row, image, target, previous)
        count, spatial, response, strength, temporal, p95 = m
        if not resolved(m):
            failures.append(row['sample'])
        print(row['sample'], count, *(f'{v:.3f}' for v in m[1:]))
    if critical:
        require(not failures, 'unresolved table detail in ' + ', '.join(failures))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('directory', type=Path)
    p.add_argument('--anchor', type=Path)
    p.add_argument('--critical', action='store_true')
    args = p.parse_args()
    print('step pixels spatial response strength temporal RGB95')
    check(args.directory, args.anchor, args.critical)
