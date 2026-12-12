"""Compare identical rays under pressure, including regional and worst local errors.
Run after sightline.js with a result directory. Requires Python, NumPy and Pillow.
"""
import argparse
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageFilter

def mean_box(x, k):
    # Local statistics for rectangular patches. Ignore incomplete edges.
    tx = (x.shape[0] // k) * k
    ty = (x.shape[1] // k) * k
    return x[:tx, :ty].reshape(tx // k, k, ty // k, k).mean((1, 3))

def stats(a, b, area):
    x, y = (np.asarray(i.crop(area).convert("L"), dtype=np.float64) for i in (a, b))
    aa, bb = (mean_box(t, 8) for t in (x, y))
    ab = mean_box(x * y, 8) - aa * bb
    var = mean_box(x * x + y * y, 8) - aa * aa - bb * bb
    sim = ((2 * aa * bb + 6.5025) * (2 * ab + 58.5225)) / (
        (aa * aa + bb * bb + 6.5025) * (var + 58.5225))
    err = np.abs(x - y)
    blur = [np.asarray(i.crop(area).convert("L").filter(ImageFilter.GaussianBlur(3)), dtype=np.float32)
            for i in (a,b)]
    return dict(luma_mae=err.mean(), bias=(y - x).mean(), p95=np.percentile(err, 95),
                tile32=mean_box(err, 32).max(), structure8=sim.mean(),
                illumination=np.abs(blur[1] - blur[0]).mean(), above_24=100. * np.mean(err > 24))

def run(d, room, scale):
    data = json.loads((d / (room + ".json")).read_text())
    samples = {r["sample"]: r for r in data["samples"]}
    ref = samples['rest']
    def read(key):
        assert ref['face'] == samples[key]['face']
        return Image.open(d / (room + "-" + key + ".png")).convert("RGB")
    a = read('rest')
    result={}
    for step in ['turn', 'settled', 'end', 'stop']:
        b = read(step)
        size = a.size if scale else (data['width'], data['height'])
        pair = [x.resize(size, Image.Resampling.LANCZOS) for x in (a,b)]
        boxes = {"frame":(0,0,1,1)}
        if room == "salon":
            boxes.update(clock=(.255,.026,.411,.284), lamp=(.612,.056,.75,.47),
                         crown=(.263,.371,.453,.553), threshold=(.557,.284,.733,.638),
                         floor=(.243,.536,.683,.835))
        result[step] = {}
        for region, coords in boxes.items():
            area=tuple(round(size[i%2]*s) for i,s in enumerate(coords))
            row = stats(*pair,area)
            result[step][region] = {k: round(float(v),4) for k,v in row.items()}
            if step=='turn' or region=='frame':
                print(f"{d.name:12} {room:7} {step:8} {region:10}",*(f"{v:6.3f}" for v in row.values()))
    if args.enforce:
        # Compare local energy as well as the whole view. These limits are
        # for a fixed camera, reduced motion and the salon fixture.
        for moment in ['turn','end']:
            frame=result[moment]['frame']
            assert frame['illumination'] < 3.5, (moment,frame)
            assert frame['above_24'] < 1.5, (moment,frame)
            for name, region in result[moment].items():
                assert region['tile32'] < 15., (moment,name,region)
                assert abs(region['bias']) < 5., (moment,name,region)
        for moment in ['settled','stop']:
            assert result[moment]['frame']['illumination'] < .1
    (d / (room + ("-native" if scale else "-css") + ".json")).write_text(json.dumps(result,indent=2)+"\n")

parser = argparse.ArgumentParser()
parser.add_argument('dirs',nargs='+',type=Path)
parser.add_argument('--enforce', action='store_true')
parser.add_argument('--room', default="salon")
parser.add_argument('--native',action="store_true")
args=parser.parse_args()
print('variant      room    moment   region        MAE   bias    P95  hot32 struct light  %>24')
for directory in args.dirs:
    run(directory,args.room,args.native)
