"""Extend Vesper's VGI1 lighting with three additional diffuse path segments.

Requires a complete STUDIO/{geometry,bounce} export and libembree-dev v4.
Writes separate linear energies under TRANSPORT_OUT/paths and a fused VGI1
under TRANSPORT_OUT/bounce. Use --mix-only to change gain without tracing.
"""
import argparse
import ctypes as ct
import gzip
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess
import tempfile
import time
import zlib

import numpy as np

SOURCE = Path(__file__).with_name("transfer.cpp")
SOLVER = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
COLD = {"prison", "death", "tunnel", "exile", "sky", "horology"}
GARDEN = {"orangery": "promenade", "promenade": "orangery"}
PREFERRED = ("arena", "home", "library", "kitchen", "council", "dorm")


def build_kernel(folder):
    shared = folder / "transfer.so"
    command = [
        os.getenv("CXX", "g++"), "-std=c++17", "-O3", "-fPIC", "-shared",
        str(SOURCE), "-l:libembree4.so.4", "-o", str(shared)
    ]
    subprocess.run(command, check=True)
    kernel = ct.CDLL(str(shared)).solve
    u = ct.c_uint32
    ptr = ct.c_void_p
    kernel.argtypes = [u, ptr, ptr, ct.c_int, u, ptr, u, u, ptr, ptr]
    kernel.restype = ct.c_int
    if SOLVER != hashlib.sha256(SOURCE.read_bytes()).hexdigest():
        raise RuntimeError("Source changed while compiling the transport kernel")
    return kernel


def points(path):
    batches = []
    with path.open("rb") as src:
        while head := src.read(4):
            n, = struct.unpack("<I", head)
            if not n or n*24 > path.stat().st_size-src.tell():
                raise ValueError(f"Invalid geometry group in {path}")
            p, nrm = np.fromfile(src, dtype="<f4", count=6*n).reshape(2, n, 3)
            batches.append(np.hstack((p, nrm)))
    data = np.vstack(batches)
    if not np.isfinite(data).all():
        raise ValueError(f"Non-finite corners in {path}")
    return data


def geometry(root, name):
    def room(key):
        binary = root / (key+".bin")
        if binary.stat().st_size % 36:
            raise ValueError(f"Incomplete triangle stream in {key}")
        t = np.fromfile(binary, dtype="<f4").reshape(-1, 3, 3)
        f = np.fromfile(root / (key+".surfaces"), dtype="u1").reshape(-1, 4)
        if not len(t) or len(t) != len(f) or not np.isfinite(t).all():
            raise ValueError(f"Invalid faces in {key}")
        return t, f
    tri, finishes = room(name)
    if name in GARDEN:
        other, materials = room(GARDEN[name])
        other[:, :, 2] += 24 if name == "orangery" else -24
        tri = np.concatenate((tri, other))
        finishes = np.concatenate((finishes, materials))
    corners = points(root / (name+".corners"))
    digest = hashlib.sha256()
    for a in (tri, finishes, corners):
        digest.update(a)
    return tri, finishes, corners, digest.hexdigest()


def trace(kernel, data, name, samples):
    tri, finishes, corners, digest = data
    # Exactly the weld and normal splits used by the single-bounce pass.
    pts, inverse = np.unique(corners.round(5), axis=0, return_inverse=True)
    pts = np.ascontiguousarray(pts, dtype="f")
    result = np.empty((len(pts), 10), dtype="f")
    queries = np.zeros(5, dtype="uint64")
    flags = (name in COLD) | ((name in GARDEN) << 1) | ((name == "arena") << 2)
    err = kernel(len(tri), tri.ctypes.data, finishes.ctypes.data, flags, len(pts),
                 pts.ctypes.data, samples, zlib.crc32(name.encode()),
                 result.ctypes.data, queries.ctypes.data)
    if err:
        raise RuntimeError(f"Transport failed for {name}, kernel code {err}")
    if not np.isfinite(result).all() or result.min() < 0 or result[:, 0].max() > 1.0001:
        raise ValueError(f"Invalid energy in {name}")
    return dict(
        scene=digest, samples=samples, queries=queries, inverse=inverse.ravel().astype("<u4"),
        visibility=result[:, 0], extra=result[:, 1:].reshape(-1, 3, 3),
        solver=SOLVER
    )


def mix(packed, energy, visibility, garden, gain):
    """Evaluate the change in E/(.51+E), preserving first-pass visibility."""
    if gain == 0:
        return packed.copy()
    # Approximate the original visibility from the receiver rays. Invert
    # the first pass's display response only to find *remaining* headroom.
    # Never replace the original visibility, direct or one-bounce signal.
    q = (.325 + .653 * visibility[:, None]) * (.945 if garden else 1.)
    previous = .28 + packed.astype("f")/255
    raw = (previous - (.047 if garden else 0)) / q
    tint = np.array([.99, .975, .97], dtype="f")
    remaining = 1 - np.clip((raw - tint)/.84, 0, 1)
    delta = gain*energy
    change = q*.84*delta*remaining**2/(.51+delta*remaining)
    return np.minimum(255, packed + np.rint(255*change)).astype("u1")


def store(path, blob):
    tmp = path.with_suffix(".part")
    tmp.write_bytes(blob)
    tmp.replace(path)


def estimate(args, kernel, name):
    begin = time.monotonic()
    data = geometry(args.studio / "geometry", name)
    path = args.paths / (name+".npz")
    baseline = (args.base / (name+".vgi")).read_bytes()
    raw = gzip.decompress(baseline)
    count = len(data[2])
    if len(raw) != count*3+8 or raw[:8] != struct.pack("<4sI", b"VGI1", count):
        raise ValueError(f"Source VGI1 does not match {name}")
    packed = np.frombuffer(raw, dtype="u1", offset=8).reshape(count, 3)
    source = hashlib.sha256(raw).hexdigest()
    if args.mix_only:
        with np.load(path, allow_pickle=False) as cache:
            p = {key: cache[key] for key in cache.files}
        if str(p["scene"]) != data[3] or str(p["base"]) != source:
            raise ValueError(f"Cache no longer matches geometry or source: {name}")
        if str(p["solver"]) != SOLVER:
            raise ValueError(f"Stale solver cache: {name}")
        n = len(p["visibility"])
        if (p["extra"].shape != (n, 3, 3)
                or p["inverse"].shape != (count,) or p["inverse"].max() >= n
                or not np.isfinite(p["extra"]).all() or p["extra"].min() < 0
                or not np.isfinite(p["visibility"]).all()):
            raise ValueError(f"Invalid transport cache: {name}")
    else:
        p = trace(kernel, data, name, args.samples)
        p["base"] = source
        part = path.with_suffix(".part")
        with part.open("wb") as f:
            np.savez(f, **p)
        part.replace(path)
    # Scatter back in the exact order used by world.js, including repeated
    # vertices from seams. The unquantized cache never goes to the browser.
    inverse = p["inverse"]
    extra = p["extra"]
    energy = extra[:, :args.bounces].sum(axis=1)[inverse]
    final = mix(packed, energy, p["visibility"][inverse], name in GARDEN, args.gain)
    blob = baseline if np.array_equal(packed, final) else gzip.compress(
        raw[:8]+final.tobytes(), compresslevel=6, mtime=0)
    if np.any(final < packed):
        raise ValueError(f"Negative gain in {name}")
    store(args.out / "bounce" / (name+".vgi"), blob)
    delta = (final.astype("f")-packed)/255.
    stats = dict(
        room=name, corners=count, unique=len(extra), samples=int(p["samples"]),
        gain=args.gain, bounces=args.bounces, bytes=len(blob), originalBytes=len(baseline),
        queries=p["queries"].tolist(), scene=data[3], base=source, solver=str(p["solver"]),
        energy=extra.astype("d").mean(axis=0).round(8).tolist(),
        delta=delta.astype("d").mean(axis=0).round(7).tolist(),
        delta95=np.percentile(delta, 95, axis=0).round(7).tolist(),
        changed=int(np.count_nonzero(np.any(final != packed, axis=1))),
        clipped=int(np.count_nonzero((final == 255) & (packed != 255))),
        seconds=round(time.monotonic()-begin, 2),
    )
    store(args.out / "reports" / (name+".json"), (json.dumps(stats, indent=2)+"\n").encode())
    print(name, stats["unique"], "points", sum(stats["queries"]), "rays",
          "mean RGB change", stats["delta"], stats["bytes"], "bytes", stats["seconds"], "s",
          flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--samples", type=int, default=240)
    ap.add_argument("--gain", type=float, default=1.)
    ap.add_argument("--bounces", type=int, choices=(1, 2, 3), default=3)
    ap.add_argument("--mix-only", action="store_true")
    ap.add_argument("--paths", type=Path, help="Read an existing paths directory for a separate mix")
    ap.add_argument("rooms", nargs="*")
    args = ap.parse_args()
    if not 0 <= args.gain <= 8 or not 6 <= args.samples <= 4096:
        ap.error("Use a gain in [0,8] and 6–4096 samples")
    args.studio = Path(os.environ["STUDIO"])
    args.base = Path(os.getenv("BOUNCE_IN", args.studio / "bounce"))
    args.out = Path(os.getenv("TRANSPORT_OUT", args.studio / "transport"))
    if args.paths is not None and not args.mix_only:
        ap.error("--paths is only used with --mix-only")
    args.paths = args.paths or args.out / "paths"
    if args.base.resolve() == (args.out / "bounce").resolve():
        ap.error("Keep the single-bounce files as a separate source")
    names = {p.stem for p in (args.studio / "geometry").glob("*.surfaces")}
    if not names or set(args.rooms) - names:
        ap.error("Check STUDIO/geometry and the requested room names")
    if not args.mix_only:
        args.paths.mkdir(parents=True, exist_ok=True)
    for d in ("bounce", "reports"):
        (args.out / d).mkdir(parents=True, exist_ok=True)
    rooms = args.rooms or [n for n in PREFERRED if n in names] + sorted(names-set(PREFERRED))
    with tempfile.TemporaryDirectory() as build:
        kernel = None if args.mix_only else build_kernel(Path(build))
        for room in rooms:
            estimate(args, kernel, room)


if __name__ == "__main__":
    main()
