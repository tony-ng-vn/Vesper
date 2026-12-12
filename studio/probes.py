"""Bake the field for moving objects, using geometry.js's production meshes.

STUDIO points to the geometry exporter root or the geometry directory itself.
Uses one local CPU, no external assets, deterministic sampling. See docs/PROBES.md.
"""
import os
import struct
import time
import zlib
from pathlib import Path

for env in ("OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS", "OMP_NUM_THREADS"):
    os.environ[env] = "1"
if hasattr(os, "sched_getaffinity"):
    os.sched_setaffinity(0, {min(os.sched_getaffinity(0))})

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene

ROOT = Path(os.environ["STUDIO"])
if (ROOT / "geometry").is_dir():
    ROOT = ROOT / "geometry"
OUTPUT = Path(os.environ.get("PROBE_OUT", "public/materials/probes.bin"))
SAMPLES = max(32, int(os.environ.get("PROBE_RAYS", "512")))
HEIGHTS = np.array([.18, .75, 1.23, 1.73, 2.56, 4.15, 6.55, 9.65, 13.8], dtype="<f4")
SIZE = 25
CHANNELS = 7
Y, Z, X = np.meshgrid(HEIGHTS, *[np.linspace(-12, 12, SIZE, dtype="f")] * 2, indexing="ij")
POINTS = np.column_stack([v.ravel() for v in (X, Y, Z)])
SKY = np.array([.73, .84, 1.], dtype="f")
LUMA = np.array([.2126, .7152, .0722], dtype="f")
COLD = {"prison", "death", "tunnel", "exile", "sky", "horology"}
NO_WINDOWS = {"library", "prison", "tunnel", "vault", "death"}
GARDENS = {"promenade", "orangery"}


def unit(v):
    return v / np.maximum(.00001, np.linalg.norm(v, axis=-1, keepdims=True))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def geometry(name):
    triangles = np.fromfile(ROOT / (name + ".bin"), dtype="<f4").reshape(-1, 3, 3)
    tags = np.fromfile(ROOT / (name + ".surfaces"), dtype="u1").reshape(-1, 4)
    if not len(triangles) or len(tags) != len(triangles):
        raise ValueError("Invalid geometry for " + name)
    return triangles, tags


def window(name, point):
    # Exactly the local window coordinates of world.js's mullions(). Shadow
    # rays stop inside the reveal. The wall behind the virtual glass is opaque.
    x, y, z = point.T
    u = np.abs(np.abs(z - .37 * (x + 11.6)) - 6.235) - 1.545
    v = y + .76 * (x + 11.6) - (9.66 if name == "arena" else 4.35)
    top = (3.03 if name == "arena" else 2.58) - u * u * .75
    trim = (1 - smooth(.88, 1.15, np.abs(u))) * smooth(-2.76, -2.45, v)
    trim *= 1 - smooth(top - .18, top + .07, v)
    h = np.abs(((u + .34) / .68) % 1 - .5)
    k = np.abs(((v + .4) / 1.98) % 1 - .5)
    return trim * (.3 + .7 * smooth(.01, .17, h) * smooth(0., .07, k))


def key_visibility(scene, name, ray):
    if name in NO_WINDOWS:
        return np.zeros(len(POINTS), dtype="f")
    # Integrate across a hand-sized patch, preserving hard shadows of the
    # roof trusses while reducing aliasing from thin rails and narrow glazing.
    visibility = np.zeros(len(POINTS), dtype="f")
    for i in range(16):
        theta = i * 2.399963229728653
        r = .21 * np.sqrt((i + .5) / 16)
        origin = POINTS + np.array([r * np.cos(theta), 0, r * np.sin(theta)], dtype="f")
        direction = np.broadcast_to(ray, origin.shape).copy()
        depth = scene.run(origin, direction, query="DISTANCE")
        if name in GARDENS:
            visibility += depth > 64
        else:
            visibility += (depth > origin[:, 0] + 10.56) * window(name, origin)
    return visibility / 16


def fixtures(triangles, diffuse):
    """Cluster actual emissive geometry by area, not triangle count."""
    centers = triangles.mean(axis=1)
    a, b, c = triangles.transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(a - c, b - c), axis=1) * .5
    _, idx = np.unique(np.rint(centers / .8), axis=0, return_inverse=True)
    idx = idx.ravel()
    total = np.bincount(idx, area).astype("f")
    keep = total > .003
    def weighted(values):
        sums = np.column_stack([np.bincount(idx, area * v) for v in values.T])
        return (sums[keep] / total[keep, None]).astype("f")
    return weighted(centers), weighted(diffuse), total[keep, None]


def lamp_light(scene, triangles, diffuse, warm):
    centers, color, area = fixtures(triangles, diffuse)
    energy = np.zeros_like(POINTS)
    moment = np.zeros_like(POINTS)
    if not len(centers):
        return energy, moment
    # Rank sources by their apparent solid angle. Trace the most significant
    # ones, allowing the ray to end on the near side of a luminous fixture.
    power = np.minimum(area, 1.35)
    d2 = sum((POINTS[:, j, None] - centers[:, j]) ** 2 for j in range(3))
    count = min(8, len(centers))
    best = np.argpartition(-power.T / (.5 + d2), count - 1, axis=1)[:, :count]
    for k in best.T:
        direction = centers[k] - POINTS
        d = np.linalg.norm(direction, axis=1)
        depth = scene.run(POINTS, direction, query="DISTANCE")
        lit = d * (1 - depth) < np.minimum(.29, .045 + .25 * np.sqrt(area[k, 0]))
        strength = power[k, 0] * lit / (.65 + d * d)
        flux = strength[:, None] * (.35 * color[k] + .65 * warm)
        energy += flux
        moment += unit(direction) * (flux @ LUMA)[:, None]
    return energy, moment


def environment(scene, name, diffuse, emitter, warm, ray):
    """Spherical diffuse transfer and luminance-weighted first moment."""
    rng = np.random.default_rng(zlib.crc32(name.encode("ascii")))
    spin = rng.uniform(0, 2 * np.pi, len(POINTS)).astype("f")
    energy = np.zeros_like(POINTS)
    moment = np.zeros_like(POINTS)
    access = np.zeros(len(POINTS), dtype="f")
    outside = name in GARDENS
    for i in range(SAMPLES):
        y = 1 - 2 * (i + .5) / SAMPLES
        radius = np.sqrt(1 - y * y)
        a = spin + np.float32(i * 2.399963229728653)
        direction = np.empty_like(POINTS)
        direction[:, 0] = np.cos(a) * radius
        direction[:, 1] = y
        direction[:, 2] = np.sin(a) * radius
        hit = scene.run(POINTS, direction, output=1)
        prim = hit["primID"]
        d = np.minimum(hit["tfar"], 40)
        # Near occlusion under furniture and a second scale for recesses.
        access += 1 - .57 * np.exp(-d * 2.8) - .43 * np.exp(-d * .46)
        n = unit(hit["Ng"])
        n[(n * direction).sum(axis=1) > 0] *= -1
        p = POINTS + direction * d[:, None]
        jitter = rng.standard_normal(3, dtype="f")
        if outside:
            source = np.broadcast_to(ray + .004 * jitter, p.shape).copy()
            tint, falloff = warm * .55 + SKY * .45, 2.05
        else:
            clerestory = name not in NO_WINDOWS and i % 3 == 0
            lamp = [-10., 9.4 if name == "arena" else 4.1, 5.7 if i % 2 else -5.7] if clerestory else [-1.6, 5.1, 1.3]
            source = np.array(lamp, dtype="f") + .72 * jitter - p
            tint = .51 * warm + .49 * SKY if clerestory else warm
            falloff = 1.32 / (1 + (source * source).sum(axis=1) * .009)
        incidence = np.maximum(0, (unit(source) * n).sum(axis=1))
        visible = scene.run(p + .007 * n, source, query="DISTANCE") >= .993
        radiance = diffuse[prim] * (.22 * SKY + tint * (incidence * falloff * visible)[:, None])
        light = emitter[prim]
        radiance[light] = diffuse[prim[light]] * 1.4
        radiance[prim < 0] = SKY * (.46 if outside else .13) * (.9 + .46 * y)
        energy += radiance
        moment += direction * (radiance @ LUMA)[:, None]
    return energy / SAMPLES, moment / SAMPLES, access / SAMPLES


def bake(name):
    triangles, tags = geometry(name)
    outside = name in GARDENS
    if outside:
        # Both sides of the glazed threshold must see the same roof.
        twin, materials = geometry("promenade" if name == "orangery" else "orangery")
        twin[:, :, 2] += 24 if name == "orangery" else -24
        triangles = np.concatenate((triangles, twin))
        tags = np.concatenate((tags, materials))
    scene = EmbreeScene()
    mesh = TriangleMesh(scene, triangles)  # keep the mesh alive for all queries
    diffuse = (tags[:, :3].astype("f") / 255.) ** 2
    kind = tags[:, 3]
    diffuse[kind == 1] *= .48
    diffuse[kind == 5] = [.13, .157, .176] if name in COLD else [.21, .158, .125]
    emitter = kind == 3
    cold = name in COLD
    warm = np.array([.53, .805, 1.] if cold else [1., .672, .4], dtype="f")
    ray = np.array([-.53, .83, -.84] if outside else [-1., .76, -.37], dtype="f")
    sun = key_visibility(scene, name, ray)
    energy, moment, openness = environment(scene, name, diffuse, emitter, warm, ray)
    lamps, facing = lamp_light(scene, triangles[emitter], diffuse[emitter], warm)
    daylight = 1 if outside or name == "arena" else .62 if name in {"home", "kitchen", "dorm"} else .52
    lit = sun[:, None] * daylight * (.23 if outside else .34) * (.74 * warm + .26 * SKY)
    energy += lit + .42 * lamps
    moment += unit(ray) * (lit @ LUMA)[:, None] + .42 * facing

    # The shader already supplies room colour and a key. Bake a *correction*
    # around the normal eye-height exposure. Respect hard shadows and coloured
    # bounces without bleaching a coat or crushing a face against a wall.
    reference = (np.abs(POINTS[:, 0]) < 10) & (np.abs(POINTS[:, 2]) < 10)
    reference &= (POINTS[:, 1] >= .75) & (POINTS[:, 1] < 2)
    luminance = energy @ LUMA
    baseline = np.median(luminance[reference])
    value = np.log((.062 + luminance) / (.062 + baseline))
    correction = .226 * np.tanh(value * 1.46 + (openness - .86) * 2.55)
    chroma = (energy - luminance[:, None]) / (.12 + luminance[:, None])
    rgb = 1.012 + correction[:, None] + .109 * chroma
    axis = moment / (.045 + luminance[:, None])
    field = np.column_stack((rgb, sun, axis)).reshape(len(HEIGHTS), SIZE, SIZE, CHANNELS)
    # Conservative horizontal low pass for sparse rays. Keep vertical bands
    # independent so that parapet and tabletop contacts remain local.
    for dim in (1, 2):
        before = np.maximum(np.arange(SIZE) - 1, 0)
        after = np.minimum(np.arange(SIZE) + 1, SIZE - 1)
        field = .8 * field + .1 * (field.take(before, axis=dim) + field.take(after, axis=dim))
    if not np.isfinite(field).all():
        raise ValueError("Non-finite probe for " + name)
    return field


def join_thresholds(fields):
    # Fade to neutral only inside traversable portal widths. Ordinary room
    # exports do not include their neighbours, and ramps may change altitude.
    for name, field in fields.items():
        for idx in (0, -1):
            section = slice(SIZE // 2 - 3, SIZE // 2 + 4)
            field[:, section, idx] = [1, 1, 1, 0, 0, 0, 0]
            if (name, idx) not in {("orangery", -1), ("promenade", 0)}:
                field[:, idx, section] = [1, 1, 1, 0, 0, 0, 0]
    if GARDENS <= fields.keys():
        a, b = fields["orangery"][:, -1], fields["promenade"][:, 0]
        a[:] = b[:] = (a + b) * .5


def encode(field):
    out = np.empty(field.shape, dtype="u1")
    out[..., :3] = np.rint((np.clip(field[..., :3], .76, 1.26) - .76) * 510)
    out[..., 3] = np.rint(np.clip(field[..., 3], 0, 1) * 255)
    out[..., 4:] = np.rint(np.clip(field[..., 4:], -1, 1) * 127 + 128)
    return out.tobytes()


def main():
    names = sorted(p.stem for p in ROOT.glob("*.surfaces"))
    if len(names) != 21 or any(len(n) > 12 for n in names):
        raise ValueError("Expected the complete set of 21 exported rooms")
    start = time.monotonic()
    fields = {}
    for name in names:
        field = fields[name] = bake(name)
        print(name, "RGB p05/50/95", np.percentile(field[1:4, 2:-2, 2:-2, :3], [5, 50, 95]).round(3),
              "sun max", round(float(field[..., 3].max()), 3),
              "elapsed", round(time.monotonic() - start, 2), flush=True)
    join_thresholds(fields)
    body = HEIGHTS.tobytes() + b"".join(n.encode("ascii").ljust(12, b"\0") for n in names)
    body += b"".join(encode(fields[n]) for n in names)
    header = struct.pack("<4sBBBBI", b"VPR1", len(names), SIZE, len(HEIGHTS), CHANNELS, zlib.crc32(body))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUTPUT.with_suffix(".part")
    tmp.write_bytes(header + body)
    tmp.replace(OUTPUT)
    print(len(names) * len(POINTS), "probes,", SAMPLES, "directions,", OUTPUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
