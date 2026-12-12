"""The Vesper timekeeper. Run from the project root with
blender -b --factory-startup -t 2 -P studio/watch.py
Set MESH_ONLY=1 to export without rendering a transparent Cycles portrait.
"""
import sys,os
sys.path.insert(0,os.path.abspath("studio"))
from metal import *
turn('Case',[(0,.01),(.382,.012),(.454,.027),(.483,.053),(.498,.095),(.48,.149),(.461,.167),(.421,.172),(.402,.144),(.39,.11),(0,.11)],gold)
for i,(r,z,t,m) in enumerate([(.489,.067,.006,dark),(.499,.094,.008,edge),(.482,.144,.006,dark),(.458,.167,.008,edge),(.427,.17,.012,gold),(.412,.162,.005,edge)]):
    wire('Bezel',r,t,z,m)
turn('Enamel face',[(0,.117),(.415,.117),(.414,.148),(.404,.151),(0,.151)],face)
# Rose-gold bow, turned winding crown, interrupted groove around the case.
wire('Bow',.104,.023,.092,edge,(0,.635),28,8)
turn('Stem',[(.044,.46),(.044,.507),(.067,.513),(.061,.538),(.043,.55),(.043,.586),(.066,.597),(.079,.628),(.065,.649),(.052,.659),(0,.659)],gold,24,(0,0,.092),-pi/2)
for j in range(3):
    turn('Knurling',[(.072,.611+j*.009),(.08,.615+j*.009),(.072,.62+j*.009)],dark,24,(0,0,.092),-pi/2)
for k in range(60):
    a=-k*pi/30
    def radial(name,r,w,h,z,m,dx=0,slant=0):
        plaque(name,dx*cos(a)-r*sin(a),dx*sin(a)+r*cos(a),z,w,h,a+slant,m)
    radial('Minute track',.38,.011 if k%5==0 else .004,.049 if k%5==0 else .027,.152,ink)
    radial('Reeding',.471,.011,.021,.155,edge)
    if k%5:continue
    marks=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][k//5]
    widths=[.02 if c=='I' else .04 for c in marks]
    delta=-sum(widths)*.5
    for letter,w in zip(marks,widths):
        dx=delta+w*.5;delta+=w
        if letter=='I':radial('Numeral',.3,.009,.078,.152,ink,dx)
        else:
            for d in [-1,1]:
                radial('Numeral',.3,.008,.08,.152,ink,dx if letter=='X' else dx+d*.013,-d*.338)
    for r in [.26,.34]:radial('Serif',r,sum(widths),.003,.152,ink)
for j in range(2):
    wire('Seconds dial',.089-j*.006,.0024,.155,gold,(0,-.152),32,5)
for k in range(12):
    a=k*pi/6
    plaque('Seconds',-.069*sin(a),-.152+.069*cos(a),.153,.005,.012,a,ink)
plaque('Seconds hand',-.015,-.171,.16,.006,.1,-.73,garnet)
for a,r,h in [(1.016,.22,.169),(-1.06,.357,.179)]:
    plaque('Hand',-sin(a)*r*.397,cos(a)*r*.397,h,.014,r*1.18,a,ink,.009)
    wire('Breguet eye',.022,.006,h+.006,ink,(-sin(a)*r*.75,cos(a)*r*.75),14,5)
turn('Arbor',[(.029,.165),(.031,.19),(.026,.198),(0,.198)],gold,16)
turn('Stepped jewel',[(.015,.198),(.012,.208),(.009,.21),(0,.21)],garnet,12)
# Use a separate mesh bundle that the viewer and renderer both decode.
bpy.context.view_layer.update()
batches={}
for obj in items:
    mesh=obj.data;mesh.calc_loop_triangles()
    mat=mesh.materials[0]
    verts,idx,seen=batches.setdefault((mat['rgb'],mat['kind']),([],[],{}))
    for tri in mesh.loop_triangles:
        for loop in tri.loops:
            a=mesh.vertices[mesh.loops[loop].vertex_index].co
            n=mesh.corner_normals[loop].vector
            point=struct.pack('<hhhhhh',*[round(v*12500) for v in (a.x,a.z,-a.y)],*[round(v*32767) for v in (n.x,n.z,-n.y)])
            if point not in seen:
                seen[point]=len(verts)
                verts.append(point)
            idx.append(seen[point])
out=bytearray()
for (t,k),(v,i,_) in batches.items():
    out+=struct.pack('<12sIIII',b'watch',t,k,len(v),len(i))+b''.join(v)+struct.pack('<'+'H'*len(i),*i)
print('Watch',len(out),'bytes',sum(len(i)//3 for _,i,_ in batches.values()),'triangles')
Path('public/materials/watch.bin').write_bytes(out)
bpy.ops.object.camera_add(location=(.87,-3.6,6.72))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=1.332
aim(cam);scene.camera=cam
scene.render.filepath='//../public/materials/timekeeper.webp'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('studio/Timekeeper.blend'),compress=True)
if not os.getenv('MESH_ONLY'):bpy.ops.render.render(write_still=True)
