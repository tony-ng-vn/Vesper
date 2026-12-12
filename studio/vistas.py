"""Small architectural LODs for collinear lines of sight across multiple rooms.

Run after studio/geometry.js. Keep triangles in their real positions, strip
small ornaments, and approximate colour in the same haze as the world shader.
The floor and the door jambs use a 1 mm grid so each opening remains aligned.
"""
import gzip, os, struct
from pathlib import Path
import numpy as np

base = Path(os.environ["STUDIO"]) / "geometry"
out = Path(os.getenv("VISTAS", "public/materials/vistas.vst"))
pack = bytearray(b"VST1")
for file in sorted(base.glob("*.surfaces")):
    room = file.stem
    tri = np.fromfile(file.with_suffix(".bin"), "<f4").reshape(-1, 3, 3)
    mats = np.fromfile(file, np.uint8).reshape(-1, 4)
    normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(normal, axis=1) * 0.5
    # Small metal moldings and upholstery are below a pixel in the portal.
    # Keep illuminated fittings visible from as far as three rooms away.
    keep = (area > np.choose(mats[:, 3], [.18, .21, .18, .014, .14, .1]))
    keep &= tri[:, :, 1].min(axis=1) < 8.9
    keep &= np.max(np.abs(tri), axis=(1, 2)) < 32
    x = tri[keep]
    n = normal[keep] / (2*area[keep, None])
    data = mats[keep]
    kind = data[:, 3]
    base_color = (data[:, :3].astype(np.float32)/255)**2
    cold = room in {"prison","death","tunnel","exile","sky","horology"}
    wing = room in {"promenade","orangery","mint","horology"}
    sun = np.array([-.41,.67,-.59])
    lit = np.maximum(0, n @ sun)
    ambient = np.array([.41,.5,.61] if cold else [.58,.46,.35])
    lamp = np.array([.28,.45,.76] if cold else [.68,.48,.24])
    rgb = base_color * (ambient[None] * (.56 + .38*n[:,1:2]) + lamp[None] * lit[:,None] * (.97 if wing else .57))
    rgb[kind==1] += np.array([.105,.067,.022])
    rgb[kind==3] = base_color[kind==3]*1.65
    rgb[kind==5] = np.array([.116,.089,.068] if not cold else [.066,.09,.12])
    fog = np.array([.021,.057,.095] if cold else [.066,.061,.068])
    if wing: fog = np.array([.207,.159,.127])
    # Match the two rows of wall fixtures in the travel shader. Use the
    # triangle centre for the compact one-colour-per-face transfer.
    cx, cy, cz = x.mean(axis=1).T
    d, u = np.maximum(np.abs(cx),np.abs(cz)), np.minimum(np.abs(cx),np.abs(cz))
    radius = np.minimum(np.abs(u-3.15),np.abs(u-9.35))**2 + (d-10.74)**2
    lamp_key = 3.65/(.78+radius+(cy-(3.25 if room=="arena" else 2.75))**2)
    if room=="arena": lamp_key += 4.15/(1.1+radius+(cy-8.15)**2)
    warm = np.array([.44,.73,1.] if cold else [1.,.571,.27])
    rgb += (base_color+.021) * lamp_key[:,None] * warm[None]
    rgb = .73*rgb + .27*fog[None]
    rgb[kind==3] = base_color[kind==3]*1.95
    rgb = rgb / (1+.6*rgb)
    # 21 bytes per face. Delta-friendly planar layout then gzip.
    b = room.encode("ascii")
    pack.extend(struct.pack("<BI", len(b), len(x)))
    pack.extend(b)
    pack.extend(np.rint(1000*x).astype("<i2").tobytes())
    pack.extend(np.clip(np.rint(255*np.sqrt(rgb)),0,255).astype(np.uint8).tobytes())
    print(room, len(x), "of",len(tri))
out.write_bytes(gzip.compress(pack, compresslevel=7, mtime=0))
print(out, len(pack), "=>", out.stat().st_size)
