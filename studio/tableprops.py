"""Original table pieces for Vesper, generated with Blender 4.3 and Cycles.
From the project root, run
    blender -b --factory-startup -t 1 -P studio/tableprops.py
Set ONLY=die,rook to render selected props, STUDY=1 for proofs or
MODELS_ONLY=1 to rebuild the native scene without rendering.
"""
from pathlib import Path
import os
import sys
from math import pi, cos, sin, sqrt

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from metal import bpy, scene, items, Vector, Matrix, turn, wire, part, finish, edge, face, ink, gold, dark, garnet

proof = bool(os.getenv('STUDY'))
out = Path(os.getenv('OUTDIR', str(here.parent / 'public/materials/table')))
out.mkdir(parents=True, exist_ok=True)
only = set(filter(None, os.getenv('ONLY', '').split(',')))
scene.cycles.samples = 8 if proof else 72
scene.cycles.adaptive_threshold = .05 if proof else .017
scene.cycles.max_bounces = 6
scene.render.image_settings.quality = 97
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.clip_start = .001

# Enamels and metal finishes on the same light stage as Brass Balance.
ivory = finish('Carved bone resin', 0xf5deaa, .012, .201)
obsidian = finish('Black nephrite', 0x122939, .23, .22)
walnut = finish('Oiled walnut', 0x662e13, .04, .264)
chalk = finish('Handmade paper', 0xfff3cc, .032, .41)
sapphire = finish('Deep blue glaze', 0x154a82, .35, .214)
oxblood = finish('Scarlet glaze', 0xb82b2a, .21, .224)
jade = finish('Malachite glaze', 0x087461, .24, .24)
wax = finish('Lamp wax', 0xffd77e, .04, .11)
glass = finish('Lantern glass', 0xff9424, .12, .182)
p = glass.node_tree.nodes.get('Principled BSDF')
p.inputs['Emission Color'].default_value = (1,.32,.036,1)
p.inputs['Emission Strength'].default_value = 4.5
silver = finish('Pearl silver', 0xb4cbe0, .75, .23)
slate = finish('Carbon black', 0x070b10, .014, .37)

def bevel(o, amount=.008, segments=2):
    mod = o.modifiers.new('Cut edge', 'BEVEL')
    mod.width = amount
    mod.segments = segments
    mod.harden_normals = True
    mod.limit_method = 'ANGLE'
    mod.angle_limit = .36
    o.modifiers.new('Face normals', 'WEIGHTED_NORMAL')
    return o

def box(name, loc, dims, m, edge=.006, rot=0, smooth=3):
    x,y,z = loc
    w,d,h = (q/2 for q in dims)
    points = [(x+a*cos(rot)-b*sin(rot), y+a*sin(rot)+b*cos(rot), c+z)
              for c in [-h,h] for a,b in [(-w,-d),(w,-d),(w,d),(-w,d)]]
    faces = [(3,2,1,0),(4,5,6,7)] + [(i,(i+1)%4,(i+1)%4+4,4+i) for i in range(4)]
    return bevel(part(name,points,faces,m,False), edge, smooth)

def bar(name,p,q,r,m,n=16):
    u,v=Vector(p),Vector(q)
    rot=(v-u).to_track_quat('Z','X').to_matrix()
    points=[end+rot@Vector((r*cos(i*2*pi/n),r*sin(i*2*pi/n),0))
            for end in [u,v] for i in range(n)]
    return part(name,points,[(i,(i+1)%n,n+(i+1)%n,i+n) for i in range(n)] +
            [tuple(reversed(range(n))),tuple(range(n,2*n))],m)

def dome(loc,r,m,n=40):
    turn('Turned bead',[(r*cos(a*pi/24),r*sin(a*pi/24)) for a in range(-12,13)],m,n,loc)

def rivets(n,r,z,s,m):
    for i in range(n):
        a=i*2*pi/n
        dome((r*cos(a),r*sin(a),z),s,m,12)

def disc(name,r,z,h,m,n=64,shift=(0,0)):
    bevel = min(.009,h*.35)
    turn(name,[(0,z),(r-bevel,z),(r,z+bevel),(r,z+h-bevel),
               (r-bevel,z+h),(0,z+h)],m,n,(*shift,0))

def vertical_halo(x,y,z,r,t,m):
    pts=[(r+t*cos(j*pi/5),t*sin(j*pi/5)) for j in range(11)]
    turn('Arch',pts,m,56,(x,y,z),pi/2)

# Keep each object set in a named collection and author a camera per piece.
props=[]
def frame(name, size, loc=(0,-3.7,1.73), centre=(0,0,.28), pixels=288):
    col=bpy.data.collections.new(name.title())
    scene.collection.children.link(col)
    for o in items:
        scene.collection.objects.unlink(o)
        col.objects.link(o)
    col['camera_location']=list(loc)
    col['camera_centre']=list(centre)
    col['camera_scale']=size
    col.hide_render=True
    props.append((name,col,pixels))
    items.clear()

# A gaming die. The pips are printed in the live layer from the actual roll.
box('Carved ivory die',(0,0,0),(.82,.82,.82),ivory,.128,smooth=12)
frame('die',.866,(0,-.14,4),(0,0,0),256)

# Turned playing pieces. Head and crenellations distinguish the two roles
# even against the high contrast brass-and-boxwood board.
for rook in [False,True]:
    m=obsidian if rook else ivory
    turn('Foot',[(0,0),(.2,0),(.215,.011),(.233,.038),(.228,.07),
        (.199,.098),(.19,.118),(.19,.144),(.141,.155),(.122,.16),
        (.083 if not rook else .107,.26),(.077 if not rook else .12,.36),
        (.099 if not rook else .147,.424),(.145,.436),(.151,.463),(.132,.476),(0,.48)],m,80)
    for r,z,w in [(.224,.022,.009),(.191,.118,.008),(.191,.137,.006),(.148,.447,.008)]:
        wire('Polished collar',r,w,z,edge)
    if rook:
        turn('Battlement',[(0,.458),(.159,.467),(.178,.493),
             (.181,.566),(.162,.571),(.097,.571),(.093,.534),(0,.534)],m,64)
        wire('Rounded lip',.179,.008,.515,gold)
        for i in range(6):
            a=i*pi/3
            box('Merlon',(.143*cos(a),.143*sin(a),.604),(.073,.083,.089),m,.009,a)
            box('Traced gold',(.143*cos(a),.143*sin(a),.637),(.075,.085,.015),edge,.005,a)
    else:
        dome((0,0,.585),.14,m)
        wire('Cap',.112,.009,.492,gold)
    frame('rook' if rook else 'pawn',.782,(1,-3.7,1.92),(0,0,.318),244)

# Openwork lantern with pierced crown and amber light well.
turn('Lantern base',[(0,0),(.195,0),(.217,.008),(.215,.045),(.19,.063),(.178,.092),
                     (.205,.103),(.204,.128),(0,.133)],ink)
wire('Foot trim',.21,.008,.039,edge)
wire('Base trim',.202,.008,.114,gold)
disc('Light',.165,.129,.314,glass,72)
for i in range(8):
    a=i*pi/4+pi/8
    x,y=.186*cos(a),.186*sin(a)
    bar('Rib',(x,y,.126),(x,y,.466),.012,gold)
    dome((x,y,.124),.018,edge,16)
    b=a+pi/4
    for z in [.172,.367]:
        bar('Brace',(.196*cos(a),.196*sin(a),z),(.196*cos(b),.196*sin(b),z),.006,edge)
turn('Lantern roof',[(0,.449),(.216,.444),(.232,.453),(.206,.481),(.151,.509),
      (.099,.574),(.108,.591),(.099,.612),(.031,.616),(0,.645)],ink)
wire('Collar',.225,.008,.459,edge)
wire('Eyelets',.108,.009,.596,gold)
rivets(14,.149,.521,.009,edge)
dome((0,0,.641),.034,edge)
vertical_halo(0,0,.715,.079,.011,gold)
frame('lantern',.87,(-.38,-4.3,1.35),(0,0,.389),356)

# Numbered code lock. Dials are kept separate so the rolling slots are live.
for dx in [-.146,.146]:
    bar('Shackle',(dx,.012,.36),(dx,.012,.576),.032,edge)
    disc('Bracket',.058,.407,.043,ink,32,(dx,.012))
    wire('Polished sleeve',.057,.006,.447,edge,(dx,.012))
turn('Loop',[(.146+.032*cos(j*pi/8),.032*sin(j*pi/8)) for j in range(17)],edge,64,(0,.012,.576),pi/2)
box('Rounded lock case',(0,0,.238),(.545,.211,.436),gold,.063,smooth=8)
for z in [.061,.087,.39,.413]:
    box('Gilt bands',(0,-.022,z),(.542,.179,.012),edge,.005)
for r,y,m in [(.147,-.099,dark),(.133,-.108,edge),(.122,-.111,ink)]:
    bar('Key plate',(0,y,.234),(0,y-.007,.234),r,m,72)
vertical_halo(0,-.122,.234,.104,.004,gold)
bar('Key bow',(0,-.124,.257),(0,-.136,.257),.041,edge,48)
box('Ward',(0,-.132,.201),(.038,.013,.102),edge,.005)
for x in [-.205,.205]:
    for z in [.128,.343]:
        dome((x,-.107,z),.015,ink)
frame('lock',.81,(1.03,-4.7,1.91),(0,0,.343),296)

# Jewel cabochons keep distinct cuts, mounts and hues at small size.
for name,n,col,orient in [('amber',12,0xdc5716,0),('jade',4,0x05ab82,0),('onyx',8,0x263355,pi/8)]:
    crystal=finish(name.title()+' cut stone',col,.36,.13)
    deep=finish(name.title()+' facet',col,.58,.24)
    turn('Collet',[(0,0),(.298,.01),(.373,.087),(.397,.11),(.39,.147),(.31,.151),(0,.123)],
         gold,80)
    wire('Bezel',.386,.011,.138,edge)
    wire('Reeded edge',.363,.009,.147,dark)
    rivets(36,.379,.149,.009,edge)
    levels=[(.348,.123,0),(.344,.18,0),(.258,.263,pi/n),(.159,.301,0)]
    def vertex(level,j):
        r,z,a=levels[level]
        return r*cos(a+2*pi*j/n+orient),r*sin(a+2*pi*j/n+orient),z
    for k in range(len(levels)-1):
        for j in range(n):
            q=[vertex(k,j),vertex(k,j+1),vertex(k+1,j+1),vertex(k+1,j)]
            part('Facet',q,[(0,1,2)],deep if k==1 else crystal,False)
            part('Facet',q,[(2,3,0)],crystal if k==1 else deep,False)
    part('Table',[vertex(3,j) for j in range(n)],[tuple(range(n))],crystal,False)
    for j in range(4):
        a=j*pi/2+orient
        dome((.334*cos(a),.334*sin(a),.182),.023,edge)
    frame(name,.826,(0,-1.21,4),(0,0,.093),246)

# Small carved cards for the risk games. Side stripes are separate leaves.
for j in range(8):
    a=0 if j<6 else .018*(j-4)
    box('Ivory leaves',(0,0,.011+j*.016),(.48,.686,.016),ivory,.007,a)
    box('Edge',(0,0,.018+j*.016),(.479,.685,.003),dark,.001,a)
leather = finish('Pressed leather',0x761511,.012,.7)
leather.node_tree.nodes.get('Principled BSDF').inputs['Coat Weight'].default_value=0
for k,m in enumerate([leather,edge,leather,gold,leather]):
    box('Lacquer back',(0,0,.131+k*.003),(.48-k*.019,.686-k*.019,.005),m,.002,.054)
for i in range(12):
    a=i*pi/6
    box('Wind rose',(.105*cos(a),.105*sin(a),.149),(.087,.013,.004),edge,.0015,a)
for r in [.044,.059,.158,.165]:
    wire('Raised foil',r,.004,.149,edge)
disc('Signet',.019,.148,.008,gold)
frame('pack',.868,(.91,-1.1,4.34),(0,0,.046),330)

# Distinct stamps for the keeper's three possible seals.
for index,(name,m) in enumerate([('sun',oxblood),('moon',sapphire),('star',jade)]):
    disc('Signet',.376,0,.107,gold)
    for r,t,z,mat in [(.364,.016,.106,edge),(.34,.014,.119,dark),(.306,.009,.135,edge)]:
        wire('Knurled rim',r,t,z,mat)
    rivets(36,.34,.134,.009,edge)
    disc('Enamel',.305,.106,.033,m)
    if index==0:
        disc('Sun',.112,.134,.041,edge)
        for i in range(12):
            a=pi*i/6
            box('Ray',(.194*cos(a),.194*sin(a),.154),(.108,.023,.03),edge,.008,a)
    elif index==1:
        # Raised crescent with a concave inner edge.
        pts=[]
        for i in range(37):
            a=pi*.30+pi*1.4*i/36
            pts.append((.215*cos(a),.215*sin(a),.171))
            t=-pi*.5+i*pi/36
            pts.append((.215*cos(.3*pi)-.191*cos(t),-.215*sin(.3*pi)*sin(t),.171))
        top=part('Crescent',pts,[(i,i+2,i+3,i+1) for i in range(0,72,2)],face,False)
        top.modifiers.new('Depth','SOLIDIFY').thickness=.027
        bevel(top,.004)
        dome((.134,.007,.155),.031,edge)
    else:
        for j in range(10):
            a=pi/2+j*pi/5
            b=a+pi/5
            r,u=(.259,.113) if j%2==0 else (.113,.259)
            part('Star points',[(r*cos(a),r*sin(a),.14),(u*cos(b),u*sin(b),.14),(0,0,.211)],[(0,1,2)],edge,False)
    frame(name,.807,(0,-1.3,4.2),(0,0,.084),250)

# Three miniature commodities. Unglazed porcelain, rock salt, reeled silk.
porcelain=finish('Sea green porcelain',0x087069,.14,.156)
infusion=finish('Black tea',0x6c1d05,.15,.089)
turn('Saucer',[(0,.012),(.127,.012),(.201,.023),(.299,.058),
   (.353,.096),(.365,.106),(.359,.117),(.292,.094),(.198,.062),(.13,.048),(0,.048)],porcelain,80)
wire('Saucer edge',.361,.007,.11,edge)
wire('Fine line',.315,.004,.103,edge)
wire('Rings',.176,.009,.062,gold)
turn('Tea cup',[(0,.049),(.119,.05),(.128,.055),(.122,.078),(.157,.092),(.192,.121),
     (.214,.156),(.23,.216),(.236,.298),(.242,.312),(.225,.31),(.205,.143),(0,.08)],porcelain,80)
for z,r in [(.058,.125),(.102,.172),(.239,.232),(.266,.236),(.308,.24)]:
    wire('Rolled lip',r,.008,z,edge)
rivets(36,.236,.252,.008,edge)
for i in range(12):
    a=i*pi/6
    for dz in [0,.022,-.022]:
        t=.225 + dz*.2
        dome((t*cos(a),t*sin(a),.187+dz),.014,edge if dz==0 else ivory,16)
vertical_halo(.244,.0,.205,.085,.021,edge)
disc('Tea',.222,.276,.013,infusion,72)
frame('tea',.78,(-.52,-3.2,2.07),(0,0,.164),288)

silk=finish('Carmine silk',0xba1025,.10,.28)
silk.node_tree.nodes.get('Principled BSDF').inputs['Sheen Weight'].default_value=.34
turn('Silver spool',[(0,0),(.256,0),(.266,.023),(.257,.043),(.168,.067),(.168,.464),
                    (.262,.479),(.269,.497),(.267,.524),(.083,.534),(.069,.515),(.069,.044),(0,.044)],gold,76)
for z in [.018,.041,.487,.519]:
    wire('Bead',.263,.008,z,edge)
for r in [.099,.186,.244]:
    wire('Spun rim',r,.006,.529,edge)
rivets(28,.214,.529,.009,edge)
turn('Silk',[(.15,.056),(.227,.064),(.235,.119),(.232,.438),(.216,.464),(.154,.469)],silk)
for j in range(57):
    wire('Thread',.23+.002*cos(j*.51),.0052,.071+.0069*j,silk,n=48,steps=5)
frame('silk',.76,(.16,-3.7,1.89),(0,0,.256),288)

halite=finish('Salt crystal',0xe9fcff,.04,.31)
turn('Salt cellar',[(0,.011),(.186,.013),(.227,.047),(.294,.175),(.312,.26),
                       (.307,.278),(.288,.276),(.279,.178),(.229,.113),(0,.109)],sapphire,72)
for z,r in [(.013,.18),(.041,.22),(.19,.294),(.215,.302),(.269,.308)]:
    wire('Rim',r,.009,z,edge)
rivets(30,.291,.177,.009,edge)
# The facets point upwards at varying angles, giving the mound separate highlights.
for layer in range(5):
    count=27-6*layer
    radius=.231-layer*.05
    for j in range(count):
        a=j*2*pi/count+.858*layer
        salt=box('Salt',(0,0,0),(.092,.101,.099),halite if j%3 else chalk,.008)
        salt.location=Vector((radius*cos(a),radius*sin(a),.268+layer*.036+.015*sin(3*a)))
        salt.rotation_euler=(.69*cos(5*a),.47*sin(a*4),a*.79)
frame('salt',.76,(.26,-4,1.93),(0,0,.188),288)

# A leather dice cup. Oblique decorative view only. The turn's true face
# is painted by the browser once the player rolls.
hide=finish('Oxblood hide',0x64141e,.05,.43)
turn('Shaker',[(0,.008),(.184,.008),(.19,.026),(.224,.541),(.232,.569),(.227,.591),
                (.194,.588),(.186,.525),(.163,.092),(.121,.076),(0,.076)],hide,80)
for r,z,t in [(.19,.029,.014),(.193,.064,.006),(.219,.489,.006),(.225,.532,.009),(.211,.59,.016)]:
    wire('Cup band',r,t,z,edge)
rivets(36,.225,.511,.01,gold)
disc('Interior',.178,.421,.008,slate)
for j in range(12):
    a=pi*j/6
    for k in range(2):
        b=a+(-.17 if k else .17)
        bar('Motif',(.207*cos(a),.207*sin(a),.261),(.216*cos(b),.216*sin(b),.422),.005,gold)
        bar('Motif',(.207*cos(a),.207*sin(a),.261),(.198*cos(b),.198*sin(b),.113),.005,gold)
    dome((.207*cos(a),.207*sin(a),.261),.019,edge,20)
box('Decorative die',(.18,-.22,.11),(.22,.22,.22),ivory,.026,-.1,smooth=6)
for u,v in [(-.053,-.053),(-.053,.053),(.053,.053),(.053,-.053),(0,0)]:
    disc('Five',.017,.219,.003,ink,24,(.18+u+.1*v,-.22+v-.1*u))
for v in [-.051,.051]:
    bar('Two',(.17+v,-.333-.1*v,.113+v),(.17+v,-.326-.1*v,.113+v),.018,ink,24)
for u,v in [(0,0),(-.053,-.053),(.053,.053)]:
    bar('Three',(.292+.1*u,-.231+u,.108+v),(.289+.1*u,-.231+u,.108+v),.018,ink,24)
frame('shaker',.837,(1.64,-3.6,2.05),(0,0,.26),308)

# Astrological orb. Separate glass, glow and ring layers, lit on the same
# stage as its Scriptorium counterpart. No numeral is baked into the glass.
aqua=finish('Azure glass',0x2f9aa6,.09,.161)
orb=aqua.node_tree.nodes.get('Principled BSDF')
orb.inputs['Transmission Weight'].default_value=.42
orb.inputs['Coat Weight'].default_value=.48
orb.inputs['IOR'].default_value=1.52
turn('Pedestal',[(0,.01),(.194,.01),(.215,.027),(.214,.061),(.168,.082),(.131,.128),(.094,.144),(.154,.195),(.164,.216),(0,.213)],gold,72)
for r,z,t,m in [(.211,.046,.011,edge),(.195,.073,.014,ink),(.115,.129,.009,edge),(.156,.19,.016,ink)]:
    wire('Orb foot',r,t,z,m)
rivets(18,.156,.182,.011,edge)
dome((0,0,.412),.259,aqua,80)
dome((0,0,.419),.117,glass,56)
for dx in [-.288,.288]:
    dome((dx,0,.411),.029,gold)
vertical_halo(0,0,.411,.287,.012,edge)
turn('Equator',[(.283+.012*cos(a*pi/6),.012*sin(a*pi/6)) for a in range(13)],gold,80,(0,0,.411),.41)
dome((0,0,.702),.024,edge)
frame('orb',.799,(1.77,-4.5,1.8),(0,0,.345),296)

# Green-glazed stone bowl for The Well. The risk markers are digital.
turn('Offering bowl',[(0,.014),(.151,.014),(.172,.029),(.171,.07),(.278,.12),(.327,.196),
      (.36,.315),(.36,.355),(.336,.359),(.31,.228),(.219,.142),(0,.116)],porcelain,72)
for r,z,t,m in [(.172,.043,.009,edge),(.151,.071,.007,gold),(.349,.33,.009,edge),(.355,.353,.013,gold),(.329,.205,.008,edge)]:
    wire('Bowl lip',r,t,z,m)
rivets(32,.348,.304,.008,edge)
for j in range(16):
    a=j*pi/8
    dome((.335*cos(a),.335*sin(a),.251),.019,edge,18)
for j in range(10):
    a=2*pi*j/10
    dome((.232*cos(a),.232*sin(a),.304+.017*sin(a*3)),.077,obsidian if j%3 else jade,22)
for j in range(5):
    a=2*pi*j/5
    dome((.128*cos(a),.128*sin(a),.352+.014*cos(a)),.079,obsidian if j else oxblood,22)
dome((0,0,.425),.087,oxblood,36)
frame('well',.821,(-.38,-3.4,2.46),(0,0,.215),294)

# The parchment is shared by the pact and its broken alternative. Cut
# geometry makes the tear, so both torn edges cast a real shadow.
def sheet(name,xy,z,mat):
    paper=part(name,[(x,y,z) for x,y in xy],[tuple(range(len(xy)))],mat,False)
    paper.modifiers.new('Paper depth','SOLIDIFY').thickness=.013
    bevel(paper,.002)
for broken in [False,True]:
    jag=[-.024,.009,-.016,.025,-.015,.018,-.021,.019,-.013,.03,-.015,.013,-.008]
    if broken:
        for s in [-1,1]:
            edgepoints=[(s*.039+x,.05*j-.30) for j,x in enumerate(jag)]
            edgepoints+=[(s*.384,.30),(s*.384,-.30)]
            sheet('Torn leaf',edgepoints if s==-1 else edgepoints[::-1],.053,chalk)
    else:
        sheet('Pact',[(-.359,-.3),(.359,-.3),(.359,.3),(-.359,.3)],.053,chalk)
    dx=.025 if broken else 0
    for s in [-1,1]:
        u=s*(.357+dx)
        bar('Rolled vellum',(u,-.303,.059),(u,.303,.059),.048,ivory,40)
        for t in [-1,1]:
            v=t*.296
            bar('Gilded baton',(u,v,.059),(u,v+t*.039,.059),.032,gold)
            dome((u,v+.045*t,.059),.031,edge)
        for j in range(4):
            box('Signatory lines',(s*(.146+dx),.169-.052*j,.057),(.211-j*.017,.015,.004),dark,.001)
    for s in ([-1,1] if broken else [0]):
        u=.163*s
        disc('Seal',.121,.056,.047,oxblood if broken else jade,44,(u,-.109))
        wire('Seal edge',.104,.009,.101,gold,(u,-.109))
        box('House mark',(u,-.109,.108),(.077,.077,.008),edge,.003,pi/4)
    frame('breach' if broken else 'bond',.979,(-.69,-1.53,4.13),(0,0,.031),318)

# Render each on transparent film. The .blend opens with the whole display
# arranged for orbit inspection, rather than a stack of coincident objects.
def look(loc,centre,size):
    cam.location=loc
    cam.rotation_euler=(Vector(centre)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=size
for j,(name,col,pixels) in enumerate(props):
    if only and name not in only or os.getenv('MODELS_ONLY'):
        continue
    col.hide_render=False
    look(col['camera_location'],col['camera_centre'],col['camera_scale'])
    scene.render.resolution_x=scene.render.resolution_y=pixels//2 if proof else pixels
    scene.render.filepath=str(out/(name+'.webp'))
    bpy.ops.render.render(write_still=True)
    (out/(name+'.webp')).chmod(0o644)
    col.hide_render=True
for j,(name,col,pixels) in enumerate(props):
    col.hide_render=False
    for obj in col.objects:
        obj.location += Vector(((j%5-2)*1.05,(1.5-j//5)*1.13,0))
look((.3,-4.27,5.35),(0,0,.14),5.51)
scene.render.filepath='//TablePieces.webp'
scene.render.resolution_x=scene.render.resolution_y=1550
if not proof and not only:
    filename=here/'tablepieces.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(filename),compress=True)
    filename.chmod(0o644)
