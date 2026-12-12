"""Measure matched WebGL captures. Compare actual rasters as well as CSS sizes.

Requires NumPy and Pillow. --critical checks local outliers, colour and resolved
detail independently. --enforce retains the older, coarser continuity check.
Neither grade establishes that the scene itself is physically realistic.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter


def mean_box(x, k):
    # Keep partial blocks on the bottom and the right. Do not lose a thin
    # bright edge or a discontinuity at an odd-size viewport boundary.
    h, w = x.shape
    y = np.pad(x, ((0, -h % k), (0, -w % k)), mode="edge")
    return y.reshape(y.shape[0] // k, k, y.shape[1] // k, k).mean((1, 3))


def hot_patch(x, k):
    # Exact sliding-window maximum, not just the most prominent aligned tile.
    k = min(k, *x.shape)
    summed = np.pad(x.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    windows = summed[k:, k:] - summed[k:, :-k] - summed[:-k, k:] + summed[:-k, :-k]
    y, left = np.unravel_index(windows.argmax(), windows.shape)
    return float(windows[y, left]) / (k * k), int(left), int(y)


def detail(x):
    return np.abs(np.diff(x, axis=1)).sum() + np.abs(np.diff(x, axis=0)).sum()


def stats(a, b, area):
    images = [i.crop(area) for i in (a, b)]
    grey = [i.convert("L") for i in images]
    x, y = (np.asarray(i, dtype=np.float64) for i in grey)
    aa, bb = (mean_box(t, 8) for t in (x, y))
    ab = mean_box(x * y, 8) - aa * bb
    var = mean_box(x * x + y * y, 8) - aa * aa - bb * bb
    sim = ((2 * aa * bb + 6.5025) * (2 * ab + 58.5225)) / (
        (aa * aa + bb * bb + 6.5025) * (var + 58.5225))
    err = np.abs(x - y)
    blur = [np.asarray(i.filter(ImageFilter.GaussianBlur(3)), dtype=np.float32)
            for i in grey]
    rgb = np.abs(np.asarray(images[1], dtype=np.int16) - np.asarray(images[0]))
    strongest = rgb.max(axis=2)
    hot, left, top = hot_patch(strongest.astype(np.float64), 8)
    return dict(luma_mae=err.mean(), bias=(y - x).mean(), p95=np.percentile(err, 95),
                tile32=mean_box(err, 32).max(), structure8=sim.mean(),
                illumination=np.abs(blur[1] - blur[0]).mean(), above_24=100. * np.mean(err > 24),
                edge_ratio=(1. + detail(y)) / (1. + detail(x)),
                rgb99=np.percentile(strongest, 99), rgb_tail=np.percentile(strongest, 99.9),
                peak8=hot, left=left + area[0], top=top + area[1],
                peak32=hot_patch(strongest.astype(np.float64), 32)[0],
                peak4=hot_patch(strongest.astype(np.float64), 4)[0])


def critical(row):
    # Evaluate every region separately. Do not average an objectionable
    # highlight or a flickering edge away against a large quiet background.
    return [key for key, bad in [
        ("illumination", row["illumination"] > .6),
        ("bias", abs(row["bias"]) > .5),
        ("structure", row["structure8"] < .99),
        ("detail", abs(row["edge_ratio"] - 1.) > .03),
        ("outliers", row["above_24"] > .05),
        ("colour", row["rgb99"] > 7 or row["rgb_tail"] > 18),
        ("patch", row["peak4"] > 30 or row["peak8"] > 18 or row["peak32"] > 6),
    ] if bad]


def boxes(room):
    result = {"frame": (0, 0, 1, 1)}
    if room == "salon":
        result.update(clock=(.255, .026, .411, .284), lamp=(.612, .056, .75, .47),
                      crown=(.263, .371, .453, .553), threshold=(.557, .284, .733, .638),
                      floor=(.243, .536, .683, .835))
    elif room == "arena":
        result.update(dial=(.38, .035, .615, .355), crown=(.402, .43, .595, .615),
                      railing=(.11, .25, .865, .405), aisle=(.11, .395, .35, .694))
    return result


def read(d, room, row):
    with Image.open(d / (room + "-" + row["sample"] + ".png")) as f:
        if f.size != (row["w"], row["h"]) or f.format != "PNG":
            raise ValueError("capture does not match drawing buffer")
        # Transparent black must never masquerade as a matching dark frame.
        if "A" in f.getbands() and f.getchannel("A").getextrema()[0] != 255:
            raise ValueError("incomplete drawing buffer")
        return f.convert("RGB")


def run(d, room, scale, enforce, strict, require_sweep=False, minimum=None):
    data = json.loads((d / (room + ".json")).read_text())
    samples = {r["sample"]: r for r in data["samples"]}
    if data["errors"] or len(samples) != len(data["samples"]):
        raise ValueError("duplicate sample or graphics error")
    if strict:
        rest = samples["rest"]
        if minimum and (rest["w"] < minimum[0] or rest["h"] < minimum[1]):
            raise ValueError("resting buffer below required dimensions")
        if data["quality"] == "auto" and data["pressure"] and not samples["turn"]["adaptive"]:
            raise ValueError("no pressure on the adaptive renderer")
        if not all(k in rest for k in ("guard", "mirror", "software", "light", "eyeProjection")):
            raise ValueError("incomplete capture metadata")
    if require_sweep and not all("pan" + str(i) in samples and "pan" + str(i) + "ref" in samples
                                 for i in range(15)):
        raise ValueError("the moving-camera sequence is missing")
    result, failures = {}, []
    if require_sweep:
        seen = {tuple(samples["pan"+str(i)]["angle"]) for i in range(15)}
        if len(seen) < 12:
            raise ValueError("camera did not complete the sweep")
    steps = ["turn", "settled", "end", "stop"]
    steps += [k for k in samples if k.startswith("pan") and not k.endswith("ref")]
    for step in steps:
        ref = samples[step + "ref" if step.startswith("pan") else "rest"]
        current = samples[step]
        for key in ("face", "room", "eye", "angle", "eyeProjection"):
            if ref.get(key) != current.get(key) or (strict and key not in ref):
                raise ValueError(f"{step} mismatched or unverified camera {key}")
        for row in (ref, current):
            if row["pendingMaps"] or not row["triangles"]:
                raise ValueError(f"{step} captured before scene completion")
            if strict:
                if row.get("software") != (not data["pressure"]):
                    raise ValueError("wrong renderer path")
                if minimum and (row["w"] < minimum[0] or row["h"] < minimum[1]):
                    failures.append((step, "undersized", row["w"], row["h"]))
                if row.get("light") is not True:
                    failures.append((step, "missing indirect light"))
        if strict and (ref["w"], ref["h"]) != (current["w"], current["h"]):
            failures.append((step, "resolution", current["w"], current["h"], ref["w"], ref["h"]))
        if strict and (ref.get("guard") != current.get("guard") or ref["mirror"] != current["mirror"]):
            failures.append((step, "reflection or colour pipeline"))
        a, b = (read(d, room, row) for row in (ref, current))
        size = a.size if scale else (data["width"], data["height"])
        pair = [x if x.size == size else x.resize(size, Image.Resampling.LANCZOS) for x in (a, b)]
        if strict and np.std(np.asarray(pair[0].convert('L'))) < 8:
            failures.append((step, "reference lacks detail"))
        result[step] = {}
        for region, coords in boxes(room).items():
            area = tuple(round(size[i % 2] * s) for i, s in enumerate(coords))
            row = stats(*pair, area)
            result[step][region] = {k: round(float(v), 6) for k, v in row.items()}
            if strict:
                issues = critical(row)
                if issues:
                    failures.append((step, region, issues, int(row["left"]), int(row["top"])))
            if enforce:
                if step in ("settled", "stop"):
                    if row["illumination"] >= .1:
                        failures.append((step, region, "drift"))
                elif (row["tile32"] >= 15 or abs(row["bias"]) >= 5 or
                      region == "frame" and (row["illumination"] >= 3.5 or row["above_24"] >= 1.5)):
                    failures.append((step, region, "continuity"))
            if step == "turn" or region == "frame":
                print(f"{d.name:12} {room:8} {step:8} {region:10}", *(f"{v:7.3f}" for v in row.values()))
    key = room + ("-native" if scale else "-css")
    (d / (key + ".json")).write_text(json.dumps(result, indent=2) + "\n")
    if strict or enforce:
        mode = "-critical" if strict else "-continuity"
        report = {"passed": not failures, "failures": failures, "steps": steps}
        (d / (key + mode + ".json")).write_text(json.dumps(report, indent=2) + "\n")
    return failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("dirs", nargs="+", type=Path)
    parser.add_argument("--enforce", action="store_true")
    parser.add_argument("--critical", action="store_true")
    parser.add_argument("--room", default="salon")
    parser.add_argument("--native", action="store_true")
    parser.add_argument("--sweep", action="store_true")
    parser.add_argument("--minimum", nargs=2, type=int, metavar=("W", "H"),
                        help="Reject a smaller reference as well as smaller live frames.")
    args = parser.parse_args()
    if args.minimum and (not args.critical or min(args.minimum) < 1):
        parser.error("--minimum requires positive dimensions and --critical")
    if args.critical and not args.native:
        parser.error("critical inspection requires --native")
    print("variant      room     moment   region         MAE    bias     P95   hot32  struct   light     %>24   edges   RGB99  RGB999    hot8    left     top  RGB32    RGB4")
    failed = []
    for directory in args.dirs:
        bad = run(directory, args.room, args.native, args.enforce, args.critical, args.sweep, args.minimum)
        if bad:
            failed.append((str(directory), len(bad), bad[:3]))
    if failed:
        raise SystemExit(str(failed))
