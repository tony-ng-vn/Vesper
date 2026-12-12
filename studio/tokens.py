"""Carved table pieces. From the project root, run
blender -b -t 2 --factory-startup -P studio/tokens.py
Set STUDY=1 and OUTDIR to render a small proof. No external textures.
"""
import os
from math import pi, cos, sin
from mathutils import Vector
import bpy

out = os.environ.get('OUTDIR', 'public/materials')
os.makedirs(out, exist_ok=True)
study = os.environ.get('STUDY')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12 if study else 160
scene.cycles.adaptive_threshold = .045 if study else .011
scene.cycles.max_bounces = 7
scene.cycles.use_denoising = False
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Walnut Room')
scene.world.color = (.35, .32, .28)
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 97

def aim(obj, target=(0, 0, 0)):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def softbox(name, pos, power, size, tint):
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.shape = 'RECTANGLE'
    obj.data.size, obj.data.size_y = size
    obj.data.energy = power
    obj.data.color = tint
    aim(obj)

softbox('Chamber window',(-1.05,1.46,1.82),96,(1.16,1.34),(1,.89,.72))
softbox('Warm bounce',(-1.87,.4,.49),46,(.10,1.55),(1,.64,.33))
softbox('Reflection',(.8,-1.65,.62),46,(.35,1.85),(1,.78,.52))
softbox('Sky',(1.8,.65,.96),50,(.3,1.37),(.65,.77,1))
bpy.ops.object.camera_add(location=(0,-.4,4))
cam = scene.camera = bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=1.008
aim(cam,(0,0,.08))

def finish(name, color, metal=0, rough=.22, accent=None, grain=(1,1,1), freq=5, coat=.25):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    p=nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    p.inputs['Coat Weight'].default_value=coat
    p.inputs['Coat Roughness'].default_value=.24
    if accent:
        tex=nodes.new('ShaderNodeTexCoord')
        stretch=nodes.new('ShaderNodeVectorMath')
        stretch.operation='MULTIPLY'
        stretch.inputs[1].default_value=grain
        link(tex.outputs['Object'],stretch.inputs[0])
        noise=nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=freq
        noise.inputs['Detail'].default_value=5.0
        noise.inputs['Roughness'].default_value=.61
        noise.inputs['Distortion'].default_value=.18
        link(stretch.outputs[0],noise.inputs[0])
        ramp=nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position=.32
        ramp.color_ramp.elements[0].color=(*color,1)
        ramp.color_ramp.elements[1].position=.67
        ramp.color_ramp.elements[1].color=(*accent,1)
        link(noise.outputs['Fac'],ramp.inputs[0])
        link(ramp.outputs[0],p.inputs['Base Color'])
    speck=nodes.new('ShaderNodeTexNoise')
    speck.inputs['Scale'].default_value=160
    speck.inputs['Detail'].default_value=2
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.17
    bump.inputs['Distance'].default_value=.00054 if metal else .00028
    link(speck.outputs['Fac'],bump.inputs['Height'])
    link(bump.outputs['Normal'],p.inputs['Normal'])
    return m

gold=finish('Gilt',(.93,.54,.143),.90,.226,(.59,.241,.051),freq=18)
silver=finish('Palladium',(.51,.63,.76),.88,.19,(.68,.8,.91),freq=17)
bronze=finish('Burnished field',(.029,.008,.002),.66,.53,(.065,.021,.008),freq=12,coat=.04)
nickel=finish('Blued field',(.009,.018,.026),.64,.46,(.027,.054,.074),freq=9,coat=.04)
sun=finish('Chased gold',(.7,.29,.04),.56,.34,(1,.7,.23),freq=18)
moon=finish('Hammered silver',(.49,.57,.65),.5,.32,(.79,.87,.95),freq=18)
ivory=finish('Clam shell',(.49,.36,.20),0,.201,(.97,.87,.68),(1,19,3),freq=2.25,coat=.58)
obsidian=finish('Black jade',(.004,.009,.008),.16,.235,(.012,.026,.032),(1,3.7,.7),freq=2)
wood=finish('Golden maple',(.40,.192,.059),0,.57,(.825,.558,.254),(.7,17,.78),freq=3.6,coat=.08)
root=[]
def body(obj,mat):
    obj.data.materials.append(mat)
    root.append(obj)
    return obj
def turn(profile,mat,steps=160):
    pts=[];faces=[]
    for j,(r,z) in enumerate(profile):
        for i in range(steps):
            a=2*pi*i/steps
            pts.append((r*cos(a),r*sin(a),z))
            k=(j-1)*steps+i;l=(j-1)*steps+(i+1)%steps
            if j:faces.append((k,l,l+steps,k+steps))
    mesh=bpy.data.meshes.new('Turned surface')
    mesh.from_pydata(pts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new('Lathe',mesh)
    scene.collection.objects.link(obj)
    for f in mesh.polygons:f.use_smooth=True
    return body(obj,mat)
def ring(r,z,thickness,mat):
    turn([(r+thickness*cos(k*pi/10),z+thickness*sin(k*pi/10)) for k in range(21)],mat)
def raised(r,z,w,l,h,a,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(r*cos(a),r*sin(a),z),rotation=(0,0,a))
    obj=body(bpy.context.object,mat)
    obj.dimensions=(l,w,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=obj.modifiers.new('Soft edges','BEVEL')
    mod.width=min(.012,h*.42,w*.33)
    mod.segments=3
    mod.harden_normals=True
    obj.modifiers.new('Normals','WEIGHTED_NORMAL')
    return obj
def render(name,px):
    scene.render.resolution_x=scene.render.resolution_y=min(px,224) if study else px
    scene.render.filepath=os.path.abspath(os.path.join(out,name+'.webp'))
    if os.getenv('BLEND_ONLY'):
        # Each collection has a single grip at its centre. The models retain
        # their procedural materials and editable edge modifiers.
        group=bpy.data.collections.new(name.title())
        scene.collection.children.link(group)
        grip=bpy.data.objects.new(name,None)
        grip.empty_display_size=.125
        group.objects.link(grip)
        for obj in root:
            for c in list(obj.users_collection): c.objects.unlink(obj)
            group.objects.link(obj)
            obj.parent=grip
            obj.name=name+' '+obj.data.materials[0].name
        grip.location=((-1.81+1.22*(len(scene.collection.children)-1)%4.88),.66 if len(scene.collection.children)<=4 else -.64,0)
    else:
        bpy.ops.render.render(write_still=True)
        for obj in root:bpy.data.objects.remove(obj,do_unlink=True)
    root.clear()

for name,metal,field in [('sovereign',gold,bronze),('cinder',silver,nickel),('sovereign-lit',gold,sun),('cinder-lit',silver,moon)]:
    turn([(0,.001),(.466,.001),(.491,.01),(.497,.019),(.497,.063),(.496,.077),(.489,.086),(.461,.086),(.456,.07),(.38,.064),(0,.064)],metal)
    turn([(.468,.053),(.462,.071),(.459,.076),(.454,.079),(.413,.079),(.411,.074),(.383,.073),(.38,.074),(.374,.077),(.363,.077),(0,.077)],field)
    ring(.47,.085,.007,metal)
    ring(.399,.081,.009,metal)
    ring(.377,.078,.004,metal)
    for k in range(64):
        raised(.435,.080,.012,.056 if k%4==0 else .032,.014,pi*k/32,metal)
    render(name,300)
for name,mat in [('shell',ivory),('jade',obsidian)]:
    # Shallow biconvex stone
    turn([(.492*sin(pi*j/56),.16-.156*cos(pi*j/56)) for j in range(57)],mat)
    render(name,224)
raised(0,0,1.16,1.14,.09,.045,wood)
cam.location=(0,0,4)
aim(cam)
render('maple',1272)

if os.getenv('BLEND_ONLY'):
    cam.location=(0,-1.68,6.44)
    aim(cam,(0,0,.05))
    cam.data.ortho_scale=5.09
    scene.render.resolution_x=2000
    scene.render.resolution_y=1180
    bpy.ops.object.select_all(action='DESELECT')
    scene.render.filepath='//Tokens.webp'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.getenv('BLEND_ONLY')),compress=True)
