"""Common Cycles bench, lathe and light rig for Vesper instruments."""
import bpy, struct, os
from math import pi,sin,cos
from mathutils import Vector,Matrix
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=112
scene.cycles.device='CPU'
scene.cycles.max_bounces=7
scene.cycles.adaptive_threshold=.014
scene.cycles.use_denoising=False
scene.render.resolution_x=720
scene.render.resolution_y=744
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=98
scene.render.film_transparent=True
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('Sky under glass')
scene.world.color=(.242,.194,.146)
def finish(name,rgb,metal,rough,kind=1):
    mat=bpy.data.materials.new(name)
    mat['rgb']=rgb;mat['kind']=kind
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    p=nodes.get('Principled BSDF')
    col=[((rgb>>k&255)/255.)**2.2 for k in [16,8,0]]
    p.inputs['Base Color'].default_value=(*col,1)
    mat.diffuse_color=(*col,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    p.inputs['Coat Weight'].default_value=.24
    p.inputs['Coat Roughness'].default_value=.134
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=127
    noise.inputs['Detail'].default_value=3
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.17
    bump.inputs['Distance'].default_value=.00083
    mat.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
    mat.node_tree.links.new(bump.outputs[0],p.inputs['Normal'])
    return mat
gold=finish('Brushed gold',0xe2a952,.91,.241)
edge=finish('Vermeil',0xfdda88,.94,.144)
dark=finish('Patina',0x774b20,.82,.35)
face=finish('Kiln enamel',0xffebc3,.08,.19,4)
ink=finish('Blue steel',0x12222e,.521,.188)
garnet=finish('Garnet',0xaf1e13,.39,.18)
items=[]
def part(title,v,f,mat,smooth=True):
    geo=bpy.data.meshes.new(title)
    geo.from_pydata(v,[],f)
    geo.update()
    obj=bpy.data.objects.new(title,geo)
    scene.collection.objects.link(obj)
    geo.materials.append(mat)
    items.append(obj)
    if smooth:
        for p in geo.polygons:p.use_smooth=True
    return obj
def turn(name,profile,m,n=56,move=(0,0,0),rot=0):
    points=[];faces=[]
    for i,(r,z) in enumerate(profile):
        for k in range(n):
            a=k*2*pi/n
            pt=Matrix.Rotation(rot,3,'X')@Vector((r*cos(a),r*sin(a),z))
            points.append(pt+Vector(move))
            if i:
                x=(i-1)*n+k;y=(i-1)*n+(k+1)%n
                faces.append((x,y,y+n,x+n))
    part(name,points,faces,m)
def wire(name,r,thick,z,m,at=(0,0),n=56,steps=6):
    profile=[(r+thick*cos(j*2*pi/steps),z+thick*sin(j*2*pi/steps)) for j in range(steps+1)]
    turn(name,profile,m,n,(*at,0))
def plaque(name,x,y,z,w,h,angle,m,d=.003):
    corners=[]
    for height in (z,z+d):
        for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            corners.append((x+i*.5*w*cos(angle)-j*.5*h*sin(angle),y+i*.5*w*sin(angle)+j*.5*h*cos(angle),height))
    part(name,corners,[(4,5,6,7)]+[(t,(t+1)%4,(t+1)%4+4,t+4) for t in range(4)],m,False)
def aim(o):
    o.rotation_euler=(Vector((0,.109,.09))-o.location).to_track_quat('-Z','Y').to_euler()
for name,loc,p,w,h,c in [('Skylight',(-.83,1.35,1.71),90,1.8,1.1,(1,.96,.86)),('Return',(1.4,.86,.81),46,.18,1.27,(.83,.95,1)),('Rim',(-1.83,-.92,.72),63,.25,1.63,(1,.71,.41)),('Fill',(.27,-2.41,1.57),55,1,.45,(1,.84,.64))]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    lamp=bpy.context.object;lamp.name=name;lamp.data.energy=p
    lamp.data.shape='RECTANGLE';lamp.data.size=w;lamp.data.size_y=h;lamp.data.color=c
    aim(lamp)
