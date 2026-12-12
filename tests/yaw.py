"""Measure room detail in native pixels through a continuous turn.
Use YAW=5 YAW_SCALE=2 LOCATIONS=salon,glass node tests/sightline.js software
with PORT and SHOTS set. Run python tests/yaw.py "$SHOTS/software".

Each reference is independently rendered at the same pose. Subtract its
pixel-area integral BEFORE reprojecting. This removes the expected optical
change, including ordinary movement of an edge across the sensor. A separate
contrast check compares the candidate to the sharper reference at zero lag.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from sightline import hot_patch, read


def require(condition, message):
    if not condition:
        raise ValueError(message)


def camera(row):
    """World orientation and inverse pixel ray basis from a Three camera."""
    yaw, pitch = np.asarray(row['face'][2:]) * .5
    sy, cy = np.sin(yaw), np.cos(yaw)
    sx, cx = np.sin(pitch), np.cos(pitch)
    x, y, z, w = q = np.array(row['angle'])
    expected = np.array([sx * cy, cx * sy, -sx * sy, cx * cy])
    require(min(np.linalg.norm(q - expected), np.linalg.norm(q + expected)) < 1e-7,
            'camera pose inconsistent with yaw or horizon')
    r = np.array([[1 - 2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                  [2*(x*y+z*w), 1 - 2*(x*x+z*z), 2*(y*z-x*w)],
                  [2*(x*z-y*w), 2*(y*z+x*w), 1 - 2*(x*x+y*y)]])
    p = np.array(row['eyeProjection']).reshape(4, 4).T
    require(np.isfinite(p).all() and p[0, 0] > 0 and p[1, 1] > 0 and
            np.allclose(p[3], [0, 0, -1, 0]) and np.allclose(p[:2, 3], 0), 'bad perspective')
    # Half pixels matter. NDC y points up, image rows down.
    a, b = row['w'] / 2, row['h'] / 2
    sensor = np.array([[a, 0, a-.5], [0, -b, b-.5], [0, 0, 1]])
    return sensor @ p[[0, 1, 3], :3] @ r.T


def warp(source, destination, field):
    """Sample the preceding residual on rays through this frame's centres."""
    h, w = field.shape[:2]
    hmap = camera(source) @ np.linalg.inv(camera(destination))
    y, x = np.ogrid[:h, :w]
    def row(i):
        return hmap[i, 0]*x + hmap[i, 1]*y + hmap[i, 2]
    depth = row(2)
    u, v = row(0)/depth, row(1)/depth
    valid = (depth > 0) & (u >= 1) & (v >= 1) & (u < w-2) & (v < h-2)
    require(valid.mean() > .60, 'insufficient shared rays')
    u, v = u.clip(0, w-1.001), v.clip(0, h-1.001)
    i, j = u.astype(int), v.astype(int)
    du = (u-i).astype('f')[..., None]
    dv = (v-j).astype('f')[..., None]
    a = field[j, i] * (1-du) + field[j, i + 1] * du
    b = field[j+1, i] * (1-du) + field[j+1, i + 1] * du
    return a * (1-dv) + b * dv, valid


def luma(image):
    return image[..., 0]*.24 + image[..., 1]*.62 + image[..., 2]*.14


def rms(a):
    return float(np.sqrt(np.mean(a*a)))


def details(a):
    ring = [np.roll(a, step, axis=axis) for axis in [0, 1] for step in [-1, 1]]
    return a - sum(ring)/4, np.maximum.reduce([abs(a-q) for q in ring])


def measure(image, reference, row, previous):
    """All results use code values on a 0–255 display scale."""
    y = luma(reference)
    hf, slope = details(y)
    high, _ = details(luma(image))
    edge = abs(hf) >= 8
    edge[[0, -1]] = edge[:, [0, -1]] = False
    require(edge.sum() >= 64, 'reference lacks resolved detail')
    error = image - reference
    result = dict(spatial=rms(luma(error)), mean=float(luma(error).mean()),
                  sharpness=float((high[edge]*hf[edge]).sum()/(hf[edge]**2).sum()),
                  strength=rms(high[edge])/rms(hf[edge]))
    if previous is not None:
        prior, valid = warp(previous[0], row, previous[1])
        flicker = error - prior
        rgb = np.max(abs(flicker), axis=2)
        yy = luma(flicker)
        flat = valid & (slope < 4)
        result.update(rms=rms(yy[valid]), edges=rms(yy[edge & valid]),
                      flat=rms(yy[flat]) if flat.any() else None,
                      rgb99=float(np.percentile(rgb[valid], 99)),
                      rgb999=float(np.percentile(rgb[valid], 99.9)))
        for size in (4, 8, 32):
            # A missing edge pixel invalidates a window, including at the
            # right/bottom margin. No alignment to a coarser tile grid.
            hot, left, top = hot_patch(np.where(valid, rgb, -1e6).astype('d'), size)
            result[f'peak{size}'] = [hot, left, top]
    return result, (row, error)


def validate(data):
    count, scale = data['turnCount'], data['referenceScale']
    require(count >= 3 and scale >= 2 and data['layer'] == 'room' and not data['errors'],
            'need an isolated sweep and independent high-resolution references')
    rows = data['samples']
    require(len(rows) == 2 * count and len({r['sample'] for r in rows}) == len(rows),
            'duplicate or missing sample')
    first = rows[0]
    require(data['yawStep'] > 0 and len({tuple(o['face']) for o in rows[:count]}) >= 3,
            'need at least three distinct orientations')
    trail = data.get('trail')
    if trail is not None:
        require(len(trail) == count, 'incomplete recorded path')
    for n, row in enumerate(rows):
        i = n % count
        factor = 1 if n < count else scale
        name = 'yaw'+str(i)+('ref' if factor > 1 else '')
        require(row['sample'] == name and not row['pendingMaps'] and row['triangles'] > 0
                and row['light'] and row['mirror'] == 1, 'unfinished capture '+name)
        require(row['w'] == first['w']*factor and row['h'] == first['h']*factor,
                'not the declared drawing buffer')
        for k in ('eye', 'room', 'eyeProjection', 'guard', 'software'):
            require(row[k] == first[k], 'inconsistent '+k)
        target = first['face'].copy()
        target[2] += i*data['yawStep']
        if trail is not None:
            target = trail[i]
        require(row['face'][:2] == first['face'][:2] and
                np.allclose(row['face'], target, rtol=0, atol=1e-8), 'unexpected camera step')
        camera(row)
    return rows[:count], rows[count:]


def critical(item):
    # Strict investigation thresholds in 8-bit code values. Check small
    # regions independently. Correlated edge contrast and total edge energy
    # reject an apparently stable image produced by suppressing detail.
    issues = []
    if not .70 <= item['sharpness'] <= 1.35 or not .78 <= item['strength'] <= 1.65:
        issues.append('edge contrast')
    if abs(item['mean']) > 2 or item['spatial'] > 6:
        issues.append('pixel fidelity')
    if 'rms' in item:
        if item['rms'] > 5 or (item['flat'] or 0) > 2 or item['rgb99'] > 32:
            issues.append('shimmer')
        for patch, limit in [('peak4', 48), ('peak8', 28), ('peak32', 12)]:
            value, x, y = item[patch]
            if value > limit:
                issues.append(f'{patch} at {x},{y}')
    return issues


def capture_pairs(directory, room, anchor=None):
    def series(folder):
        return validate(json.loads((folder / (room + '.json')).read_text()))
    frames, refs = series(directory)
    if anchor:
        targets, others = series(anchor)
        keys = ('eye', 'angle', 'eyeProjection', 'room', 'w', 'h', 'guard', 'software')
        require(len(frames) == len(targets) and
                all(a[k] == b[k] for a, b in zip(frames, targets) for k in keys),
                'different reference pose or quality')
        require(others[0]['w'] >= refs[0]['w'], 'lower density target')
        refs = others
    return list(zip(frames, refs))


def pixels(directory, room, row, ref, anchor=None):
    image = np.asarray(read(directory, room, row), dtype='f')
    target = np.asarray(read(anchor or directory, room, ref), dtype='f')
    h, w = image.shape[:2]
    scale = target.shape[0] // h
    # Uniform box over supersampled pixel centres, with no resize kernel.
    return image, target.reshape(h, scale, w, scale, 3).mean(axis=(1, 3))


def run(directory, room, anchor=None, stride=1):
    pairs = capture_pairs(directory, room, anchor)
    require(0 < stride < len(pairs), 'invalid temporal stride')
    previous = [None] * stride
    report = []
    for i, (row, ref) in enumerate(pairs):
        a, oracle = pixels(directory, room, row, ref, anchor)
        j = i % stride
        item, previous[j] = measure(a, oracle, row, previous[j])
        item['issues'] = critical(item)
        report.append(item)
        def fmt(k):
            v = item.get(k)
            if v is None:
                return '-'
            if isinstance(v, list):
                return f'{v[0]:.1f}@{v[1]},{v[2]}'
            return f'{v:.3f}'
        print(room, row['sample'], *(fmt(k) for k in
              ('spatial', 'mean', 'sharpness', 'strength', 'rms', 'flat', 'edges', 'rgb99', 'peak4', 'peak8', 'peak32')))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('--rooms', nargs='+', default=['salon', 'glass'])
    parser.add_argument('--anchor', type=Path)
    parser.add_argument('--stride', type=int, default=1, help='compare N steps apart')
    parser.add_argument('--critical', action='store_true', help='fail on any reported issue')
    args = parser.parse_args()
    failures = []
    print('Room step spatial bias match strength temporal flat edges RGB99 hot4 hot8 hot32')
    for name in args.rooms:
        rows = run(args.directory, name, args.anchor, args.stride)
        failures.extend((name, i, r['issues']) for i, r in enumerate(rows) if r['issues'])
        suffix = '-anchor' if args.anchor else ''
        output = args.directory / f'{name}-yaw-{args.stride}{suffix}.json'
        output.write_text(json.dumps(rows, indent=2, allow_nan=False)+'\n')
    if args.critical and failures:
        raise SystemExit(str(failures))
