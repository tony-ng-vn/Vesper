"""Offline irradiance transfer for the playable house.

Run geometry.js first. Triangle order and per-primitive linear-albedo data
are shared with the exporter. Cast cosine-weighted paths from split corners,
then trace a visibility ray to a sampled key. Glass and decorative halos do
not cast opaque shadows. Average the result before encoding. All samples
are reproducible. No pixel shader texture units are needed at run time.
"""
import os
import sys
import gzip
import time
import zlib
from pathlib import Path
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

root = Path(os.environ["STUDIO"]) / "geometry"
dest = Path(os.environ.get("LIGHT_OUT", "public/materials/bounce"))
dest.mkdir(parents=True,exist_ok=True)
samples = max(8,int(os.environ.get("RAYS","192")))
start = time.monotonic()

def unit(v):
    return v / np.maximum(.00001,np.sqrt(np.sum(v*v,axis=1,keepdims=True)))
def clamp(v):
    return np.clip(v,0,1)
def estimate(id):
    cold = id in {"prison","death","tunnel","exile","sky","horology"}
    garden = id in {"promenade","orangery"}
    geometry = np.fromfile(root/(id+".bin"),dtype="f").reshape(-1,3,3)
    tags = np.fromfile(root/(id+".surfaces"),dtype="u1").reshape(-1,4)
    # A copy of the neighbouring hall closes the open threshold.
    if garden:
        other="orangery" if id=="promenade" else "promenade"
        twin=np.fromfile(root/(other+".bin"),dtype="f").reshape(-1,3,3)
        twin[:,:,2]+=24 if other=="promenade" else -24
        geometry=np.concatenate((geometry,twin))
        tags=np.concatenate((tags,np.fromfile(root/(other+".surfaces"),dtype="u1").reshape(-1,4)))
    assert len(tags)==len(geometry)
    scene=EmbreeScene()
    mesh=TriangleMesh(scene,geometry)
    # Sampled finishes are packed with a square-root curve. Gold is less
    # diffuse than wood and cloth. The floor has a dedicated irradiance map.
    diffuse=(tags[:,:3].astype("f")/255.)**2
    kind=tags[:,3]
    diffuse[kind==1]*=.48
    diffuse[kind==5]=[.21,.158,.125] if not cold else [.13,.157,.176]
    emitter=kind==3
    key=np.array([0,4.8,0],dtype="f")
    warm=np.array([1.0,.672,.4] if not cold else [.53,.805,1.],dtype="f")
    sky=np.array([.73,.84,1.0],dtype="f")
    sun=np.array([-53.,83.,-84.],dtype="f")
    incoming=[]
    with (root/(id+".corners")).open("rb") as f:
        while n:=int.from_bytes(f.read(4),"little"):
            positions,normals=np.fromfile(f,dtype='f',count=6*n).reshape(2,n,3)
            incoming.append(np.concatenate((positions,normals),axis=1))
    # Weld identical samples, retaining splits across sharp crease normals.
    corners=np.vstack(incoming)
    pts,inverse=np.unique(corners.round(5),axis=0,return_inverse=True)
    result=np.zeros((len(pts),3),dtype='f')
    rng=np.random.default_rng(zlib.crc32(id.encode()))
    for l in range(0,len(pts),24576):
        v=pts[l:l+24576]
        count=len(v)
        normal=unit(v[:,3:])
        origin=v[:,:3]+normal*.004
        # Orthonormal tangent frame for the Fibonacci disk.
        guide=np.zeros_like(normal)
        guide[:,0]=(np.abs(normal[:,1])>=.9)
        guide[:,1]=(np.abs(normal[:,1])<.9)
        tangent=unit(np.cross(guide,normal))
        across=np.cross(normal,tangent)
        rotation=rng.random((count,1),dtype='f')*(2*np.pi)
        visibility=np.zeros((count,1),dtype='f')
        energy=np.zeros((count,3),dtype='f')
        for j in range(samples):
            fraction=(j+.5)/samples
            theta=rotation+np.float32(2.399963229728653*j)
            direction=(np.float32(fraction**.5)*(tangent*np.cos(theta)+across*np.sin(theta))
                       +np.float32((1.-fraction)**.5)*normal)
            hit=scene.run(origin,direction,output=1)
            d=np.minimum(hit['tfar'][:,None],40.)
            prim=hit['primID']
            miss=prim<0
            # Contact term fades more slowly in deep architectural reveals.
            visibility+=1.-.57*np.exp(-d*2.8)-.43*np.exp(-d*.46)
            point=origin+direction*d
            n=unit(hit["Ng"])
            n[np.sum(direction*n,axis=1)>0]*=-1
            area=rng.standard_normal(3,dtype='f')
            if garden:
                ray=np.broadcast_to(sun+.43*area,point.shape).copy()
                soft=warm*.55+sky*.45
                falloff=2.05
            else:
                # Alternate chandelier and clerestory. Enclosed spaces
                # receive a diffuse bounce from their artificial lights.
                lamp=key
                if j%3==0:
                    lamp=np.array([-10.,9.4 if id=='arena' else 4.1,
                                   5.7 if j%2 else -5.7],dtype="f")
                ray=lamp+.72*area-point
                soft=warm if j%3 else .51*warm+.49*sky
                falloff=1.32/(1.+np.sum(ray*ray,axis=1,keepdims=True)*.009)
            incidence=clamp(np.sum(n*unit(ray),axis=1,keepdims=True))
            seen=scene.run(point+.007*n,ray,query="DISTANCE")[:,None]>=.993
            indirect=(.22*sky+soft*(incidence*seen*falloff))*diffuse[prim]
            # Practical lights contribute over their actual subtended angle.
            direct=emitter[prim]
            indirect[direct]=diffuse[prim[direct]]*2.55
            indirect[miss]=sky*(.44 if garden else .13)
            energy+=indirect
        visibility/=samples
        energy/=samples
        # This is a colour transfer multiplier for the direct-light shader.
        # Compress outliers to keep the falloff legible on 8-bit displays.
        scatter=energy/(.51+energy)
        factor=(.325+.653*visibility) * ([.99,.975,.97]+scatter*.84)
        if garden: factor=.945*factor+.047
        result[l:l+count]=factor
    value=np.clip(result[inverse.ravel()],.28,1.28)
    packed=np.uint8(np.round((value-.28)*255.))
    # Uncompressed header identifies vertex count, version and bounds.
    stream=b'VGI1'+len(packed).to_bytes(4,'little')+packed.tobytes()
    blob=gzip.compress(stream,compresslevel=6,mtime=0)
    out=dest/(id+'.vgi')
    tmp=out.with_suffix('.part')
    tmp.write_bytes(blob)
    tmp.replace(out)
    print(id,len(pts),len(value),samples,len(blob),np.round(np.percentile(value,[5,50,95]),3),round(time.monotonic()-start,2),flush=True)

for name in sys.argv[1:] or sorted(p.stem for p in root.glob("*.surfaces")):
    estimate(name)
