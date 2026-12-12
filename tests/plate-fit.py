"""Compare the individual rendered pieces at their actual device scale.
Requires tests/sightline.py, Pillow and NumPy. Input is never resampled.
"""
import argparse
import json
from pathlib import Path
from PIL import Image
from sightline import stats, critical

def compare(a, b, selector):
    report = []
    files = sorted(a.glob(selector + ".png"))
    assert files and [f.name for f in files] == [f.name for f in sorted(b.glob(selector + ".png"))]
    for f in files:
        g = b/f.name
        original = json.loads(f.with_suffix(".json").read_text())
        candidate = json.loads(g.with_suffix(".json").read_text())
        assert len(original) == len(candidate) and original, (f,"region count")
        a_image = Image.open(f).convert("RGB")
        b_image = Image.open(g).convert("RGB")
        w, h, *scale = map(int, f.stem.split("-")[-1].split("x"))
        d = scale[0] if scale else 1
        assert a_image.size == b_image.size == (w*d, h*d), (f, a_image.size, b_image.size)
        for index, (before, after) in enumerate(zip(original, candidate)):
            assert before["file"] == after["file"] and before["area"] == after["area"], (f, before, after)
            s = stats(a_image, b_image, before["area"])
            vals = {k: round(float(v), 6) for k,v in s.items()}
            report.append(dict(asset=after["file"], compact=after["compact"], frame=f.stem,
                               index=index, problems=critical(s), metrics=vals))
    return report

def review(records):
    failures = [r for r in records if r["problems"]]
    print(f'{len(set(r["frame"] for r in records))} pairs, {len(records)} crops including '
          f'{sum(r["compact"] for r in records)} compact images, {len(failures)} failures')
    print('Asset                 errors / count     SSIM    bias   light  edge Δ   rgb99  rgb999   peak4   peak8  peak32')
    for asset in sorted({r['asset'] for r in records}):
        group = [r for r in records if r['asset']==asset]
        bad = [r for r in group if r['problems']]
        maxes = []
        for k in ['structure8','bias','illumination','edge_ratio','rgb99','rgb_tail','peak4','peak8','peak32']:
            vals = [r['metrics'][k] for r in group]
            if k == 'structure8':
                stat = min(vals)
            elif k == 'bias':
                stat = max(map(abs, vals))
            elif k == 'edge_ratio':
                stat = max(abs(x-1) for x in vals)
            else:
                stat = max(vals)
            maxes.append(stat)
        print('%-20s %6d / %5d' % (asset,len(bad),len(group)),*(f'{v:7.4f}' for v in maxes))
        if bad:
            print('  ',sorted({(r['frame'], ','.join(r['problems'])) for r in bad})[:12])
    return failures

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("baseline",type=Path)
    parser.add_argument("candidate",type=Path)
    parser.add_argument("--pattern",default="*")
    parser.add_argument("--name",default="detail")
    args = parser.parse_args()
    records = compare(args.baseline, args.candidate, args.pattern)
    (args.candidate/(args.name+'.json')).write_text(json.dumps(records,indent=1)+'\n')
    failures = review(records)
    raise SystemExit(bool(failures))
