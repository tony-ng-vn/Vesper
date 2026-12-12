"""Ambient visibility at corners of the actual render mesh. One byte per vertex."""
import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from pathlib import Path
import os
cache=Path(os.environ['STUDIO'])/'geometry'
for path in sorted(cache.glob('*.corners')):
    scene=EmbreeScene()
    mesh=TriangleMesh(scene,np.fromfile(path.with_suffix('.bin'),dtype='f').reshape(-1,3,3))
    rng=np.random.default_rng(2371)
    baked=[]
    with open(path,'rb') as stream:
        while n:=int.from_bytes(stream.read(4),'little'):
            positions,normals=np.fromfile(stream,dtype='f',count=6*n).reshape(2,n,3)
            pts,sel=np.unique(np.concatenate((positions,normals),1),axis=0,return_inverse=True)
            size=len(pts)
            ns=pts[:,3:]
            start=pts[:,:3]+ns*.003
            result=np.zeros(size)
            # A cosine-weighted hemisphere about each individual corner normal.
            samples=40 if path.stem=='arena' else 28
            for j in range(samples):
                xyz=rng.standard_normal((size,3),dtype='f')
                xyz/=np.linalg.norm(xyz,axis=1)[:,None]+1e-8
                xyz+=ns
                xyz/=np.linalg.norm(xyz,axis=1)[:,None]+1e-8
                dist=scene.run(start,xyz,query='DISTANCE')
                result+=.54*np.exp(-dist*2.4)+.46*np.exp(-dist*.49)
            baked.append(np.uint8(255*np.clip(1-result[sel.flatten()]/samples,0,1)))
    values=np.concatenate(baked)
    values.tofile(Path('public/materials')/(path.stem+'.ao'))
    print(path.stem,len(values),round(values.mean()),flush=True)
