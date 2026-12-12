"""Brass Balance, original beam scales. Blender -b --factory-startup -t 2 -P studio/balance.py"""
import sys,os
sys.path.insert(0,os.path.abspath('studio'))
from metal import *
# Camera looks towards positive Y. A turned blackwood plinth with feet, fluted brass upright.
wood=finish('Ebonized pear',0x2c1910,.17,.258)
turn('Plinth',[(0,0),(.202,0),(.227,.009),(.235,.029),(.229,.054),(.204,.061),(.201,.075),(.17,.085),(0,.085)],wood,96)
for r,t,z,m in [(.23,.006,.036,edge),(.206,.004,.058,gold),(.184,.007,.08,edge),(.121,.008,.085,dark)]:wire('Inlay',r,t,z,m)
turn('Column',[(0,.084),(.112,.084),(.116,.092),(.111,.115),(.09,.124),(.065,.129),(.063,.148),(.08,.163),(.08,.181),(.047,.196),(.03,.228),(.03,.71),(.053,.73),(.053,.743),(.038,.759),(.042,.847),(.071,.873),(.03,.897),(.025,1.035),(0,1.04)],gold)
for i in range(12):
    a=i*pi/6
    turn('Flute',[(0,.217),(.007,.23),(.006,.682),(0,.71)],edge,8,(.03*cos(a),.03*sin(a),0))
for z,r,m in [(.118,.101,edge),(.14,.068,ink),(.182,.08,dark),(.218,.039,gold),(.687,.039,edge),(.713,.049,dark),(.804,.041,dark)]:
    wire('Reed',r,.007,z,m)
def cord(name,p,q,t,m):
    u,v=Vector(p),Vector(q)
    a=(v-u).to_track_quat('Z','X').to_matrix()
    verts=[end+a@Vector((t*cos(i*pi/6),t*sin(i*pi/6),0)) for end in (u,v) for i in range(12)]
    part(name,verts,[(i,(i+1)%12,12+(i+1)%12,i+12) for i in range(12)],m)
def rosette(x,y,z,r,m):
    turn('Boss',[(r*cos(a*pi/16),r*sin(a*pi/16)) for a in range(-8,9)],m,26,(x,y,z))
for dx in [-1,1]:
    x=.518*dx
    turn('Polished dish',[(0,0),(.082,.008),(.162,.035),(.199,.069),(.201,.08),(.195,.081),(.164,.051),(.086,.019),(0,.011)],gold,84,(x,0,.236))
    wire('Rolled lip',.201,.006,.315,edge,(x,0),84)
    wire('Dish foot',.057,.006,.24,dark,(x,0))
    for k in range(3):
        a=k*2*pi/3-pi/2+.28
        foot=(x+.194*cos(a),.194*sin(a),.323)
        cord('Chain',foot,(x,0,.837),.0047,edge)
        rosette(*foot,.013,edge)
    rosette(x,0,.842,.021,ink)
    cord('Hook',(x,0,.842),(x,0,.913),.01,gold)
    rosette(x,0,.915,.031,edge)
    for way in [-1,1]:
        points=[(x*i/36,0,.914+way*(.018+.034*(1-i/36)**2)+.027*sin(pi*i/36)) for i in range(37)]
        for p,q in zip(points,points[1:]):cord('Forged bow',p,q,.012,edge if way>0 else gold)
    for i in [.267,.52,.84]:
        cord('Bridge',(x*i,0,.917),(x*i,0,.978-i*.026),.009,gold)
    cord('Sight',(0,0,1.019),(dx*.098,0,1.065),.01,edge)
    rosette(dx*.098,0,1.065,.013,gold)
for y,r,m in [(-.02,.077,edge),(-.068,.055,ink),(-.105,.03,garnet),(0,.065,gold)]:rosette(0,y,.925,r,m)
turn('Needle',[(.024,1.008),(.016,1.093),(0,1.146)],edge,20)
bpy.ops.object.camera_add(location=(.49,-6.4,2.09))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=1.51
cam.rotation_euler=(Vector((0,0,.55))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera=cam
scene.render.resolution_x=840
scene.render.resolution_y=674
scene.cycles.samples=80
scene.render.filepath='//../public/materials/balance.webp'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('studio/Balance.blend'),compress=True)
if not os.getenv('MESH_ONLY'):bpy.ops.render.render(write_still=True)
