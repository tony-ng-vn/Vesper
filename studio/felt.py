"""Trace diffuse occlusion, key visibility and four flame contributions across the stepped felt."""
from pathlib import Path
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
import numpy as np, os
from scipy.ndimage import gaussian_filter
from PIL import Image
rng=np.random.default_rng(1831)
scene=EmbreeScene()
mesh=TriangleMesh(scene,np.fromfile(Path(os.environ['STUDIO'])/'geometry/arena.bin',dtype='f').reshape((-1,3,3)))
w=640
z,x=np.mgrid[:w,:w]
x,z=[((v.flatten()+.5)*(4.68/w)-2.34).astype('f') for v in (x,z)]
y=np.where(x*x+z*z<1.804**2,1.138,1.126).astype('f')
start=np.stack((x,y,z),axis=-1)
ao,key,flame=np.zeros((3,x.size))
for j in range(64):
    u,v=rng.random((2,x.size),dtype='f')
    a=v*2*np.pi
    ray=np.stack((np.sqrt(u)*np.cos(a),np.sqrt(1-u),np.sqrt(u)*np.sin(a)),axis=-1)
    d=scene.run(start,ray,query='DISTANCE')
    ao+=1-.66*np.exp(-d*10)-.34*np.exp(-d*2.4)
    if j<24:
        key+=scene.run(start,np.array([-1.6,5.1,1.3],'f')-start+ray*.71,query='DISTANCE')>=.995
    if j<12:
        for sx,sz in [(1,1),(1,-1),(-1,-1),(-1,1)]:
            ray2=np.array([sx*1.355,1.825,sz*1.355],'f')-start+ray*.035
            # The last 10 cm contain the emissive flame itself.
            flame+=(scene.run(start,ray2,query='DISTANCE')>.86)/(.55+np.sum(ray2**2,axis=1))**1.55
rgb=np.stack([gaussian_filter(f.reshape(w,w),.95) for f in [ao/64,key/24,flame/12]],axis=-1)
Image.fromarray(np.uint8(np.clip(rgb,0,1)*255+.5)).save('public/materials/felt.png',optimize=True)
