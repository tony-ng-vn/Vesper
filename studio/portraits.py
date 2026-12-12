"""Table portraits. Run blender -b studio/Atelier.blend -t 3 -P studio/portraits.py."""
import bpy, math, os
from math import sin, cos, pi
from mathutils import Vector
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.device='CPU'
sc.cycles.samples=44
sc.cycles.use_denoising=False
sc.cycles.max_bounces=6
sc.cycles.adaptive_threshold=.034
sc.render.resolution_x=624
sc.render.resolution_y=480
sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('Atrium')
sc.world.color=(.32,.28,.26)
sc.render.film_transparent=True
sc.render.image_settings.file_format='WEBP'
sc.render.image_settings.color_mode='RGBA'
sc.render.image_settings.quality=94
def focus(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def light(title,position,energy,w,h,color):
    bpy.ops.object.light_add(type='AREA',location=position)
    o=bpy.context.object
    o.name=title
    o.data.energy=energy;o.data.color=color
    o.data.shape='RECTANGLE'
    o.data.size=w;o.data.size_y=h
    focus(o,(0,0,.43))
light('North window',(-1.5,-1.12,2.45),123,1.38,1.94,(1,.85,.64))
light('Rim',(1.2,.86,1.51),130,.42,1.9,(1,.61,.28))
light('Glint',(-.78,1.4,1),88,.21,1.9,(.5,.7,1))
light('Reflector',(1.6,-1.5,.57),54,.4,1.8,(.78,.89,1))
bpy.ops.object.camera_add(location=(1.25,-3.9,1.62))
sc.camera=bpy.context.object
sc.camera.data.type='ORTHO'
for m in bpy.data.materials:
    if not m.users:continue
    col=tuple(m.diffuse_color)
    metal=m.metallic
    rough=m.roughness
    m.use_nodes=True
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    p=nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=col
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=.235 if metal else rough
    if m.name in [str(0xb40524),str(0x048069)]:
        p.inputs['Coat Weight'].default_value=.6
        p.inputs['Roughness'].default_value=.115
        p.inputs['Metallic'].default_value=.4
    if m.name==str(0x9d1520):
        p.inputs['Sheen Weight'].default_value=.3
        p.inputs['Sheen Tint'].default_value=(.48,.13,.11,1)
    n=nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value=124
    n.inputs['Detail'].default_value=3
    b=nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value=.16
    b.inputs['Distance'].default_value=.0004 if metal else .0017
    link(n.outputs['Fac'],b.inputs['Height'])
    link(b.outputs['Normal'],p.inputs['Normal'])
for group in list(bpy.data.collections):
    group.hide_render=group.name!='regalia'
def render(name,target,scale):
    sc.camera.data.ortho_scale=scale
    focus(sc.camera,target)
    sc.render.filepath=os.path.abspath('public/materials/'+name+'.webp')
    bpy.ops.render.render(write_still=True)
render('diadem',(0,0,.48),1.23)
bpy.data.collections['regalia'].hide_render=True
def finish(name,color,metal=0,roughness=.24):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=roughness
    p.inputs['Coat Weight'].default_value=.28
    return m
ivory=finish('Bone',(.88,.73,.49))
red=finish('Lacquer',(.25,.004,.012))
black=finish('Obsidian',(.008,.013,.018))
jade=finish('Malachite',(.002,.078,.064))
gold=finish('Old gold',(.79,.41,.1),.84)
satin=finish('Satin brass',(.37,.148,.048),.69,.39)
objects=[]
def material(m,bevel=0):
    o=bpy.context.object;objects.append(o)
    o.data.materials.append(m)
    if bevel:
        mod=o.modifiers.new('Eased','BEVEL')
        mod.width=bevel;mod.segments=5
        mod.harden_normals=True
        o.modifiers.new('Edge normals','WEIGHTED_NORMAL')
    return o
def rotate(x,y,a):
    return x*cos(a)-y*sin(a), x*sin(a)+y*cos(a)
def die(x,y,c,pips,a):
    bpy.ops.mesh.primitive_cube_add(size=.54,location=(x,y,.27),rotation=(0,0,a))
    material(c,.063)
    for face,num in enumerate(pips):
        for spot in [[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]][num-1]:
            u=(spot%3-1)*.138;v=(spot//3-1)*.138
            dx,dy,dz=[(u,v,.268),(u,-.268,v),(.268,u,v),(-.268,u,v)][face]
            dx,dy=rotate(dx,dy,a)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.043,location=(x+dx,y+dy,.27+dz),rotation=(0,0,a))
            o=material(black if c==ivory else ivory)
            o.scale[2 if face==0 else 1 if face==1 else 0]=.23
def clear():
    for item in objects:bpy.data.objects.remove(item,do_unlink=True)
    objects.clear()
die(-.283,.136,ivory,[3,5,1,6],-.34)
die(.288,-.095,red,[5,4,6,1],.24)
render('bones',(0,0,.275),1.62)
clear()
def turn(x,y,profile,m):
    pts=[];faces=[];n=80
    for j,(z,r) in enumerate(profile):
        for i in range(n):
            a=i*2*pi/n
            pts.append((x+r*cos(a),y+r*sin(a),z))
            k=(j-1)*n+i;l=(j-1)*n+(i+1)%n
            if j:faces.append((k,l,l+n,k+n))
    data=bpy.data.meshes.new('Lathe');data.from_pydata(pts,[],faces);data.update()
    o=bpy.data.objects.new('Carving',data);sc.collection.objects.link(o)
    for f in data.polygons:f.use_smooth=True
    data.materials.append(m)
    objects.append(o)
def disc(x,y,z,r,h,m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=72,radius=r,depth=h,location=(x,y,z))
    material(m,min(.006,h*.22))
for x,y,n,c in [(-.233,.15,6,jade),(.211,-.142,3,red)]:
    for j in range(n):
        z=.108*j
        disc(x,y,z+.05,.286,.1,gold)
        disc(x,y,z+.051,.29,.063,c)
        for k in range(16):
            a=k*pi/8+j*.46
            bpy.ops.mesh.primitive_cube_add(size=1,location=(x+.285*cos(a),y+.285*sin(a),z+.051),rotation=(0,0,a))
            o=material(gold,.032);o.scale=(.012,.028,.059)
        disc(x,y,z+.095,.244,.026,c)
        disc(x,y,z+.108,.2,.009,satin)
        disc(x,y,z+.114,.181,.007,gold)
        for i in range(4):
            bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z+.119),rotation=(0,0,i*pi/4))
            o=material(satin,.019);o.scale=(.31 if i%2==0 else .214,.033,.01)
render('stakes',(0,0,.31),1.34)
clear()
for x,y,s,c in [(-.214,.086,1,ivory),(.23,-.078,.76,jade)]:
    def profile(p,m):
        turn(x,y,[(s*z,s*r) for z,r in p],m)
    profile([(0,0),(0,.225),(.018,.245),(.046,.247),(.06,.245),(.07,.21),(.08,.221),(.11,.232),(.14,.201),(.172,.169),(.226,.132),(.311,.099),(.39,.076),(.449,.067),(.494,.083),(.51,.128),(.528,.16),(.548,.153),(.577,.099),(.612,0)],c)
    for z,r in [(.06,.246),(.154,.201),(.51,.146),(.56,.151)]:
        profile([(z-.01,r-.017),(z-.007,r),(z,r+.003),(z+.007,r),(z+.01,r-.017)],gold)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=56,ring_count=36,radius=.162*s,location=(x,y,.712*s))
    material(c)
    bpy.ops.object.shade_smooth()
render('ivories',(0,0,.42),1.38)
