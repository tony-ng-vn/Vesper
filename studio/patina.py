"""Bake one 24 m floor's exposure field. Input comes from studio/patina.js."""
import base64
import json
from pathlib import Path
import sys
import zlib

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

SIZE = 512
METRES = 24 / SIZE
axis = (np.arange(SIZE) + 0.5) * METRES - 12
X, Z = np.meshgrid(axis, axis)


def canvas():
    return np.zeros((SIZE, SIZE), dtype='f')


def smooth(a, radius):
    return gaussian_filter(a, radius / METRES, mode='reflect')


def stamp(a, x, z, strength):
    """Accumulate exposure, including coincident points in the same texel."""
    i = np.clip(((x + 12) / METRES).astype(int), 0, SIZE - 1)
    j = np.clip(((z + 12) / METRES).astype(int), 0, SIZE - 1)
    np.add.at(a, (j, i), strength)


def flow_field(tracks, rng):
    """Travel density per unit of path length, independent of waypoint count."""
    paths = canvas()
    for walk in tracks:
        line = np.asarray(walk['points'], float)
        traffic = walk['weight'] * rng.uniform(0.83, 1.17)
        for a, b in zip(line, line[1:]):
            length = np.linalg.norm(b - a)
            if length < 0.001:
                continue
            n = int(np.ceil(length / METRES * 1.5))
            t = (np.arange(n) + 0.5) / n
            p = a + (b - a) * t[:, None]
            normal = np.array([a[1] - b[1], b[0] - a[0]]) / length
            # Lateral wander tapers at doors and turns. Short segments get
            # less displacement so the route does not loop back on itself.
            phase = rng.uniform(0, 2 * np.pi)
            drift = rng.normal(0, 0.27) + 0.08 * np.sin(phase + length * t * 0.75)
            drift *= np.sin(np.pi * t) * min(1, length / 3)
            p += drift[:, None] * normal
            stamp(paths, p[:, 0], p[:, 1], length * traffic / n)
    # A spread of stride paths around a central lane. Wider blur represents
    # detours around groups, with most weight on the main route.
    flow = 0.58 * smooth(paths, 0.76) + 0.3 * smooth(paths, 0.4) + 0.12 * smooth(paths, 1.36)
    return flow / (np.percentile(flow, 96) + 1e-6)


def chair_marks(seats, rng):
    """Pull a chair away from the table with a small yaw change about its centre."""
    dust, pivots = canvas(), canvas()
    for seat in seats:
        if seat['kind'] not in ('chair', 'stool'):
            continue
        x, z = seat['p']
        yaw, scale = seat['yaw'], seat['scale']
        s, c = np.sin(yaw), np.cos(yaw)
        # The guest turns behind the seat before sitting down.
        stamp(pivots, x + s * 0.65, z + c * 0.65, rng.uniform(0.27, 0.46))
        t = np.linspace(0, 1, 35)
        angle = yaw + t * rng.uniform(-0.28, 0.28)
        pull = t * rng.uniform(0.21, 0.41)
        for side in (-1, 1):
            for back in (-1, 1):
                # Local leg centres of the turned chair from studio/atelier.py.
                dx, dz = side * 0.307 * scale, back * 0.295 * scale
                px = x + dx * np.cos(angle) + dz * np.sin(angle) + s * pull
                pz = z - dx * np.sin(angle) + dz * np.cos(angle) + c * pull
                stamp(dust, px, pz, rng.uniform(0.012, 0.027) * (1 - 0.4 * t) / len(t))
    return smooth(pivots, 0.28) / METRES**2, smooth(dust, 0.048) / METRES**2


def grain(rng):
    def band(radius):
        a = smooth(rng.standard_normal((SIZE, SIZE), dtype='f'), radius)
        return (a - a.mean()) / np.std(a)

    return 0.12 * band(0.61) + 0.068 * band(0.14) + 0.038 * band(0.037) + 0.012 * band(0)


def sill(origin, x, z):
    """Match both ends of a corridor by seeding from the shared midpoint."""
    key = f"sill/{origin[0] + x}/{origin[1] + z}"
    rng = np.random.default_rng(zlib.crc32(key.encode()))
    lateral = axis - rng.uniform(-0.095, 0.095)
    width = rng.uniform(0.88, 1.06)
    gate = 0.986 * np.exp(-0.5 * (lateral / width)**2)
    # Tread varies from side to side. Do not let it erase the worn centre.
    ridges = gaussian_filter(rng.normal(size=SIZE), 0.12 / METRES)
    gate *= 1 + 0.18 * ridges * np.minimum(1, np.abs(lateral))
    return gate[:, None] if x else gate[None, :]


def integrate(layout):
    seed = zlib.crc32(('vesper/' + layout['id']).encode())
    rng = np.random.default_rng(seed)
    flow = flow_field(layout['tracks'], rng)
    pivots, dust = chair_marks(layout['seats'], rng)
    # Clip pedestrian wear to reachable floor, with feathering for shoe
    # width. Chair legs can reach inside the player collision boundary.
    mask = np.frombuffer(base64.b64decode(layout['mask']), 'u1').reshape((layout['size'],) * 2)
    mask = zoom(mask.astype('f'), SIZE / layout['size'], order=1, grid_mode=True, mode='nearest')
    flow += 0.026 * smooth(mask, 0.49)
    density = (flow + 0.17 * pivots) * smooth(mask, 0.25) + 0.72 * dust
    wear = 1 - np.exp(-1.55 * density * np.clip(1 + grain(rng), 0.38, 1.82))
    # Match opposing thresholds in world space, with zero slope at the join.
    for x, z in layout['doors']:
        d = 12 - X * np.sign(x) - Z * np.sign(z)
        gate = sill(layout['origin'], x, z)
        t = np.clip((d - 0.04) / 1.52, 0, 1)
        wear += (gate - wear) * (1 - t * t * (3 - 2 * t))
    return np.clip((wear - 0.012) * 1.025, 0, 1)


if __name__ == '__main__':
    layout = json.load(sys.stdin)
    wear = integrate(layout)
    out = Path(sys.argv[1]) / (layout['id'] + '.webp')
    Image.fromarray(np.uint8(wear * 255 + 0.5)).save(out, quality=91, method=6)
    print(layout['id'], len(layout['tracks']), len(layout['seats']),
          np.round(np.percentile(wear, [0, 25, 50, 80, 98, 100]), 3), out.stat().st_size)
