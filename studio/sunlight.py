"""Bake the first sun occluder from the two playable meshes. World origin,
bounds and basis must match the light-volume lookup in public/world.js.
The frontmost y height is stored as two 8-bit channels. The depth test
also works in empty space, where it lights dust in the air.
"""
from pathlib import Path
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
from PIL import Image
from hall_air import volume
import os
import numpy as np

src=Path(os.environ['STUDIO'])/'geometry'
scene=EmbreeScene()
objects=[]
for name,depth in [('orangery',48),('promenade',72)]:
    geometry=np.fromfile(src/(name+'.bin'),dtype='f').reshape((-1,3,3))
    geometry[:,:,2]+=depth
    objects.append(TriangleMesh(scene,geometry))
ny,nx=2048,1536
result=np.zeros((ny,nx,3),dtype='uint8')
for k in range(0,ny,96):
    j,i=np.mgrid[k:min(ny,k+96),:nx]
    x,z=(i.flatten()+.5)/32.-18,(j.flatten()+.5)/32.+34
    beam=np.broadcast_to(np.array([53./83.,-1.,84./83.],dtype='f'),(x.size,3)).copy()
    start=np.stack([x,np.zeros(x.size),z],axis=-1).astype('f')-beam*24.
    distance=scene.run(start,beam,query='DISTANCE')
    y=np.clip(24.-distance,0,24.)
    pixels=np.uint16(np.round(y*2048)).reshape(i.shape)
    result[k:k+96,:,0]=pixels>>8
    result[k:k+96,:,1]=pixels&255
Image.fromarray(result).save('public/materials/garden-sun.png',optimize=True)
Image.fromarray(volume(result)).save('public/materials/hall-air.png', optimize=True)
print('Sun · metres',result[:,:,0].max()*.125,'coverage',np.mean(result[:,:,0]>0))
