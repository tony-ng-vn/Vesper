"""Bake floor visibility and soft shadow masks from production geometry with Embree."""
from pathlib import Path
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
import numpy as np, os
from scipy.ndimage import gaussian_filter
from PIL import Image
cache=Path(os.environ['STUDIO'])/'geometry'
rng=np.random.default_rng(5967)
output=Path('public/materials')
for path in sorted(cache.glob('*.bin')):
    name=path.stem
    scene=EmbreeScene()
    mesh=TriangleMesh(scene,np.fromfile(path,dtype=np.float32).reshape((-1,3,3)))
    # The glass roof casts a grid of narrow bars. Reuse the optical sun
    # direction of the shader and include both rooms across the threshold.
    glazed=name in ('orangery','promenade')
    if glazed:
        other='orangery' if name=='promenade' else 'promenade'
        twin=path.with_name(other+'.bin')
        if twin.exists():
            extra=np.fromfile(twin,dtype=np.float32).reshape(-1,3,3)
            extra[:,:,2]+=(-24 if name=='promenade' else 24)
            neighbor=TriangleMesh(scene,extra)
    w=768 if glazed else 512 if name=='arena' else 320
    z,x=np.mgrid[:w,:w]
    x,z=[((v.flatten()+.5)*(24./w)-12.).astype('f') for v in (x,z)]
    start=np.stack((x,x*0+.007,z),axis=-1)
    size=len(x)
    samples=56 if name=='arena' else 24 if glazed else 32
    occlusion=np.zeros(size); key=np.zeros(size); side=np.zeros(size)
    for _ in range(samples):
        uv=rng.random((2,size),dtype=np.float32)
        r=np.sqrt(uv[0]);a=uv[1]*2*np.pi
        direction=np.stack((r*np.cos(a),np.sqrt(1-uv[0]),r*np.sin(a)),axis=-1)
        dist=scene.run(start,direction,query='DISTANCE')
        occlusion+=1-.65*np.exp(-dist*1.35)-.35*np.exp(-dist*.37)
        if _<12:
            # Soft key from the middle chandelier plus a rectangular side source.
            for acc,source in [(key,[0,4.85,0]),(side,[-10.15,9.6 if name=='arena' else 4.2,-5.7])]:
                if glazed and acc is side:
                    ray=np.array([-53.,83.,-84.],dtype='f')+direction*.62
                else:
                    ray=np.array(source,dtype='f')-start+direction*.78
                acc+=scene.run(start,ray,query='DISTANCE')>=.995
    rgb=np.stack([gaussian_filter(v.reshape(w,w),blur) for v,blur in [(occlusion/samples,.87),(key/12,1.1),(side/12,.8 if glazed else 1.6)]],axis=-1)
    Image.fromarray(np.uint8(np.clip(rgb,0,1)*255+.5)).save(output/(name+'-bake.png'),optimize=True)
    print(name,round(rgb[:,:,0].mean(),2),flush=True)
