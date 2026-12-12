"""Blender asset workshop. Run from the repository with blender -b -t 3 -P studio/atelier.py."""
import bpy, math, struct, os
from pathlib import Path
from math import sin,cos,pi,sqrt,exp
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
gold=(0xe5ab54,1); bright=(0xffdfa2,1); brass=(0x98612d,1); oak=(0x532b19,2)
leather=(0x9d2633,4); velvet=(0x9d1520,4); jade=(0x048069,1); ruby=(0xb40524,1)
wool=(0x123456,0); lining=(0x1c1922,0); trim=(0xd19549,0); face=(0xf4be65,0)
def v(p):return (p[0],-p[2],p[1])
def start(name):
    global group
    group=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
def mesh(name,points,faces,material,bevel=0,smooth=True):
    data=bpy.data.meshes.new(name)
    data.from_pydata(list(map(v,points)),[],faces)
    data.update()
    o=bpy.data.objects.new(name,data)
    group.objects.link(o)
    rgb,finish=material
    o['color']=rgb;o['finish']=finish
    mat=bpy.data.materials.get(str(rgb))
    if not mat:
        mat=bpy.data.materials.new(str(rgb))
        mat.diffuse_color=[((rgb>>s&255)/255)**2.2 for s in [16,8,0]]+[1]
        mat.metallic=.78 if finish==1 else 0
        mat.roughness=.27 if finish==1 else .66
    data.materials.append(mat)
    for poly in data.polygons:poly.use_smooth=smooth
    if bevel:
        mod=o.modifiers.new('Eased edges','BEVEL');mod.segments=2;mod.width=bevel;mod.harden_normals=True
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
def grid(name,material,u,v,fn,wrap=False,flip=False,smooth=True):
    span=u if wrap else u+1
    pts=[fn(i/u,j/v) for j in range(v+1) for i in range(span)]
    faces=[]
    for j in range(v):
        for i in range(u):
            a=j*span+i;b=j*span+(i+1)%span
            face=[a,a+span,b+span,b]
            faces.append(face[::-1] if flip else face)
    mesh(name,pts,faces,material,smooth=smooth)
def turned(material,profile,x=0,z=0,n=12):
    def ring(u,v):
        y,r=profile[round(v*(len(profile)-1))]
        return (x+r*cos(u*2*pi),y,z+r*sin(u*2*pi))
    grid('Turned rail',material,n,len(profile)-1,ring,True)
def box(material,x,y,z,w,h,d,b=.01):
    p=[(x+i*w*.5,y+j*h*.5,z+k*d*.5) for i in [-1,1] for j in [-1,1] for k in [-1,1]]
    mesh('Carved frame',p,[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]],material,b,False)
def bead(material,x,y,z,r,k=7,sy=1,sz=1):
    grid('Setting',material,k,4,lambda u,v:(x+r*sin(pi*v)*cos(2*pi*u),y-sy*r*cos(pi*v),z+sz*r*sin(pi*v)*sin(2*pi*u)),True)
def strand(material,points,radius=.01,n=5):
    pts=list(map(Vector,points))
    def tube(u,v):
        i=round(v*(len(pts)-1))
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        a=d.cross(Vector((0,0,1)) if abs(d.z)<.9 else Vector((1,0,0))).normalized()
        b=a.cross(d)
        return pts[i]+(a*cos(2*pi*u)+b*sin(2*pi*u))*radius
    grid('Wirework',material,n,len(pts)-1,tube,True)
start('chair')
for x in [-.307,.307]:
    for z in [-.295,.295]:
        turned(oak,[(0,.027),(.048,.04),(.079,.03),(.371,.045),(.4,.06),(.43,.048),(.47,.046),(.49,.063),(.55,.05)],x,z,8)
        turned(brass,[(0,.029),(.043,.041),(.06,.041),(.062,.034)],x,z,8)
        turned(gold,[(.389,.059),(.404,.062),(.413,.057)],x,z,8)
    turned(oak,[(.58,.039),(1.22,.046),(1.342,.063),(1.399,.044),(1.46,.049)],x*1.22,.355,9)
    turned(gold,[(1.35,.069),(1.372,.065),(1.42,.036),(1.453,.045)],x*1.22,.355,9)
    bead(gold,x*1.22,1.468,.355,.051,8,1.35)
box(oak,0,.536,0,.84,.127,.771,.028)
box(brass,0,.55,0,.853,.022,.775,.008)
box(leather,0,.632,-.033,.793,.132,.726,.052)
box(oak,0,1.074,.386,.78,.834,.115,.041)
def top(x):return 1.47+.144*(1-(x/.405)**2)**2
for material,thick,z in [(oak,.054,.365),(gold,.02,.303),(gold,.012,.43)]:
    strand(material,[(x,top(x),z) for x in [(k/10-1)*.395 for k in range(21)]],thick,7)
def cushion(u,v):
    x=(u-.5)*.702
    height=(top(x)-.722)
    shape=sin(pi*u)*sin(pi*v)
    a=3*(u+v)
    b=3*(u-v)
    da=a-round(a); db=b-round(b)
    folds=(abs(sin(a*pi)*sin(b*pi))+.004)**.42
    relief=.052*folds-.022*exp(-32*(da*da+db*db))-.004*(exp(-500*da*da)+exp(-500*db*db))
    pleat=sin(126*da+17*db)*exp(-140*da*da)+cos(110*db-14*da)*exp(-110*db*db)
    z=.321-(.029+.011*shape+relief+.0024*pleat)*(1-exp(-36*shape))
    return x,.689+v*height,z
grid('Diamond tufted velvet',leather,42,42,cushion)
for i in range(1,6):
    for j in range(1,6):
        if (i+j)%2:continue
        x,y,z=cushion(i/6,j/6)
        bead(gold,x,y,z-.016,.016,6,1,.74)
def signed(x,p):return math.copysign(abs(x)**p,x)
strand(leather,[(.397*signed(cos(j*pi/20),.163),.635,-.033+.363*signed(sin(j*pi/20),.163)) for j in range(41)],.006)
strand(leather,[(x,y,z-.011) for x,y,z in [cushion(i/32,.994) for i in range(33)]],.008)
for x in [-.36,.36]:
    for j in range(10):bead(brass,x,.73+j*.074,.299,.009,5)
bead(brass,0,1.661,.361,.052,10,1.25,.84)
bead(jade,0,1.661,.31,.028,8,1.15,.55)
# The distance mesh uses the same backrest profile and colour breaks.
start('chairfar')
for x in [-.307,.307]:
    for z in [-.295,.295]:
        turned(oak,[(0,.031),(.52,.052)],x,z,5)
    turned(oak,[(.58,.04),(1.342,.058)],x*1.22,.355,6)
    turned(gold,[(1.342,.063),(1.418,.037),(1.474,.055),(1.524,.008)],x*1.22,.355,6)
box(oak,0,.536,0,.84,.127,.771,0)
box(leather,0,.632,-.033,.793,.132,.726,0)
box(oak,0,1.067,.386,.78,.812,.115,0)
grid('Distant upholstery',leather,8,8,cushion)
for mat,r,z in [(oak,.049,.365),(gold,.019,.302)]:
    strand(mat,[(x,top(x),z) for x in [(k/4-1)*.395 for k in range(9)]],r,4)
bead(jade,0,1.638,.316,.043,6)
start('regalia')
# Jewellery around the existing coronet, independent of player perspective.
for h,r,d in [(.211,.427,.016),(.243,.425,.008),(.368,.466,.01),(.401,.466,.014)]:
    turned(gold,[(h-d,r-d),(h-d*.7,r+d*.7),(h,r+d),(h+d*.86,r+d*.7),(h+d,r-d)],n=48)
for j in range(8):
    a=j*pi/4
    def point(angle,h,r):return (r*cos(angle),h,r*sin(angle))
    def arc(t):
        return point(a+t*pi/4,.395+.19*(2*t-1)**2,.468+.024*(2*t-1)**2)
    strand(gold,[arc(k/14) for k in range(15)],.018,8)
    strand(bright,[point(a,.385+.292*sin(k*pi/24),.398*cos(k*pi/24)) for k in range(13)],.015,6)
    for k in range(4):
        bead(bright,*point(a+(k+.5)*pi/16,.239,.445),.014,6)
    for side in [-1,1]:
        strand(gold,[point(a+pi/8+(k-6)*.039,.299+side*.044*sin(k*pi/12),.455) for k in range(13)],.009,5)
    bead(jade if j%2 else ruby,*point(a+pi/8,.299,.457),.032,8,1.23)
    bead(bright,*point(a+pi/8,.422,.47),.025,7)
bead(ruby,0,.738,0,.07,12,1.32)
# Fluted velvet cap, pierced gold leaf points and individually set jewels.
turned(brass,[(.188,.409),(.217,.425),(.255,.425),(.354,.466),(.393,.463),(.413,.444)],n=48)
def cap(u,v):
    a=2*pi*u
    r=(.418+.017*sin(a*8)**2)*cos(v*pi*.5)
    return r*cos(a),.373+.287*sin(v*pi*.5),r*sin(a)
grid('Cloth of state',velvet,64,12,cap,True)
turned(gold,[(.632,.047),(.672,.08),(.683,.072),(.692,.054)],n=24)
for j in range(8):
    a=j*pi/4
    height=.315 if j%2==0 else .232
    def petal(u,v):
        q=(2*u-1)
        extent=.331*(1-v)**1.56+.007
        return point(a+extent*q,.381+height*v,.458+.057*v+.041*(1-abs(q))*sin(pi*(v+.1)*.9))
    grid('Repoussé leaf',gold,6,8,petal,False,False,False)
    for u in [0,.5,1]:
        strand(bright,[petal(u,k/8) for k in range(9)],.009,5)
    bead(gold,*petal(.5,1),.043,10,1.17)
    bead(ruby if j%2 else jade,*point(a,.46,.51),.029,8,1.56)
    bead(gold,*point(a,.299,.46),.065,10,1.05)
    bead(jade if j%2 else ruby,*point(a,.299,.488),.047,8,1.18)
start('taper')
turned(brass,[(.0,.008),(.0,.146),(.012,.159),(.024,.159),(.032,.145),(.04,.141),(.056,.102),(.085,.066),(.098,.049),(.123,.037),(.154,.041),(.181,.051),(.205,.086),(.219,.119),(.22,.142),(.234,.147),(.24,.14),(.253,.126),(.26,.121),(.26,.003)],n=24)
for y,r in [(.032,.146),(.084,.078),(.146,.059),(.159,.058),(.215,.13),(.248,.144)]:
    turned(gold,[(y-.01,r-.004),(y-.006,r+.005),(y+.005,r+.005),(y+.009,r-.004)],n=20)
wax=(0xfadca0,4)
turned(wax,[(.256,.077),(.271,.081),(.494,.08),(.573,.078),(.594,.073),(.596,.058),(.577,.039),(.569,0)],n=24)
for j in range(9):
    a=j*2*pi/9
    drop=.026+.129*sin(a*7+.77)**4
    r=.006+.004*cos(j)**2
    strand(wax,[point(a,.589-drop*t/6,.076+.002*sin(t)) for t in range(7)],r)
    bead(wax,*point(a,.59-drop,.076),r*1.05,6,1.7)
turned((0x1f1711,0),[(.565,.006),(.616,.005)],n=6)
def flame(u,v):
    a=u*2*pi
    r=.042*max(0,sin(v*pi))**.64*(1.3-v)
    return r*cos(a)+.022*v**3,.597+.19*v,r*sin(a)
grid('Flame',(0xffe48e,3),10,8,flame,True)
start('mantle')
# Pleats widen below the belt, with a long tail and shorter split at the front.
def drape(u,v):
    a=.49+u*(2*pi-.98)
    c=cos(a)
    wave=.024*cos(a*17+1.4*v)+.011*cos(a*9-1.9*v)
    fall=1-v
    hem=.225+.18*max(c,0)+.042*cos(a*4)
    rad=(.285+fall*.089)+wave*fall**.5
    return rad*sin(a),hem+(1.311-hem)*v,rad*(c*.95-.21)-.045*fall
grid('Wool mantle',wool,74,11,drape,False,True)
for u in [0,1]:
    strand(trim,[drape(u,j/16) for j in range(17)],.007)
strand(trim,[drape(i/74,.027) for i in range(75)],.006)
strand(trim,[drape(i/74,.052) for i in range(75)],.0027)
for u in [.012,.988]:
    strand(trim,[drape(u,j/16) for j in range(17)],.003)
# Soft shoulder folds, double chain of office and brooch.
def yoke(u,v):
    a=.28+u*(2*pi-.56)
    r=.177+.183*(1-v)**.66+.013*sin(13*a+3*v)
    return r*sin(a),1.289+.214*v-.036*cos(a)+.014*cos(4*a),r*.695*cos(a)-.007
grid('Folded capelet',wool,48,8,yoke,False,True)
for t in [.02,.12]:
    strand(trim,[yoke(i/48,t) for i in range(49)],.005)
for i in [-1,1]:
    bead(trim,i*.206,1.329,.194,.047,12,1,.54)
    bead((0x072d2b,0),i*.206,1.329,.213,.034,10,1,.59)
for k in [0,1]:
    strand(trim,[((u-.5)*.412,1.329-(.107+k*.064)*(1-(2*u-1)**2),.197+.008*sin(pi*u)) for u in [i/16 for i in range(17)]],.004)
for i in range(5):
    bead(trim,0,.993-.052*i,.164+.007*i,.009,6)
start('veil')
# Raised almond-shaped eye openings and fluted cheek plates.
# A radial annulus avoids overlapping coplanar polygons at the eye line.
for side in [-1,1]:
    def profile(a,t):
        c=cos(a);s=sin(a)
        x=.076+.047*c
        y=1.658+.013*c+.018*s*(.43+.57*abs(s))
        # Follow the bridge, temple, brow, and point of each cheek.
        bx=.079+.079*signed(c,.64)
        by=1.657+(.108 if s>0 else .116)*signed(s,.72)+.029*c
        if s<0:by-=.037*exp(-((c+.33)*4)**2)
        x=x+(bx-x)*t
        y=y+(by-y)*t
        arc=.188-.102*(x/.162)**2+.02*exp(-780*x*x)
        z=arc+.009*cos(8*a)*sin(t*pi)+.017*sin(t*pi)+.008*(1-t)
        return x*side,y,z
    grid('Chased mask',gold,36,6,lambda u,v:profile(2*pi*u,v),True,side<0)
    for t,r,m in [(0,.006,brass),(.105,.003,bright),(.976,.005,trim)]:
        strand(m,[profile(2*pi*j/36,t) for j in range(37)],r,6)
    for j in [22,24,26,28,30,32]:
        strand(trim,[profile(j*pi/18,.22+.70*i/8) for i in range(9)],.0028,5)
    bead(jade,side*.126,1.621,.148,.011,8,1.37,.77)
    # Feather settings fit over the lower cheek flutes.
    for j in range(5):
        x=.036+j*.019
        bead(bright,side*x,1.619-j*.007,.214-.102*(x/.162)**2,.0058,6)
def bridge(u,v):
    x=u*2-1
    return x*(.014+.013*v),1.521+.226*v+.024*abs(x),.213+(.038-.009*v)*(1-abs(x))-.019*v
grid('Bridge',gold,4,7,bridge,False,True,False)
strand(bright,[bridge(.5,i/7) for i in range(8)],.004,6)
# Fan-shaped brows, ridged crown of the mask, a set of separately inlaid feathers.
for s in [-1,1]:
    for j in range(5):
        base=.024+j*.021
        pts=[(s*base,1.691,.215-j*.012),(s*(base+.027),1.68,.214-j*.012),(s*(.105+.024*j),1.857-.016*j,.046),(s*(base+.017),1.736,.22-j*.012)]
        mesh('Mask fan',pts,[(0,1,3),(1,2,3),(0,3,2),(3,1,0),(3,2,1),(2,3,0)],face if j%2 else trim,smooth=False)
bead(trim,0,1.752,.218,.039,8,1.24)
bead((0x11313b,0),0,1.751,.249,.027,10,1.33,.48)
# The left and right clothing sets keep distinct hip and shoulder pivots.
boot=(0x251919,0)
glove=(0x2f2120,0)
for side in [-1,1]:
    start('arm'+str(side))
    def clothProfile(name,material,rows,panels=14,fold=0):
        def cut(u,v):
            y,x,z,w,d=rows[round(v*(len(rows)-1))]
            angle=u*pi*2
            k=1+fold*(cos(angle*7+v*8)*.48+cos(angle*9-v*5)*.44+cos(v*pi*12+angle)*.44)
            return x*side+w*k*cos(angle),y,z+d*k*sin(angle)
        grid(name,material,panels,len(rows)-1,cut,True)
    clothProfile('Gathered sleeve',wool,[
        (.808,.313,.101,.063,.072),(.851,.314,.092,.066,.079),(.867,.314,.09,.078,.09),
        (.88,.319,.083,.073,.084),(.932,.325,.054,.078,.091),(.986,.326,.011,.083,.089),
        (1.033,.321,-.013,.081,.094),(1.056,.319,-.02,.093,.099),(1.071,.316,-.022,.076,.084),
        (1.096,.314,-.024,.092,.094),(1.163,.306,-.015,.087,.1),(1.224,.29,-.009,.104,.119),
        (1.294,.276,0,.109,.126),(1.363,.265,0,.112,.12),(1.415,.259,0,.082,.09),
        (1.444,.228,0,.01,.012)],16,.067)
    for material,y,h,w in [(lining,.776,.093,.079),(trim,.78,.012,.083),(trim,.799,.005,.082),(trim,.858,.008,.083)]:
        clothProfile('Cuff',material,[(y,.311,.109,w,w*1.12),(y+h,.311,.109-h*.34,w,w*1.12)],12)
    for j in range(3):bead(trim,side*.375,.807+j*.019,.145-j*.006,.008,6)
    bead(glove,side*.304,.749,.118,.055,10,1.15,1.13)
    for j in range(4):
        z=.081+j*.025
        strand(glove,[(side*x,y,z) for x,y in [(.309,.742),(.305,.703),(.292,.669+.004*abs(1-j)),(.272,.659+.01*abs(1-j))]],.014,7)
    strand(glove,[(side*.29,.777,.149),(side*.283,.734,.183),(side*.252,.708,.18)],.018,8)
    start('leg'+str(side))
    clothProfile('Breeches',lining,[(.395,.112,0,.072,.079),(.446,.112,0,.084,.098),(.499,.112,0,.095,.099),(.536,.112,-.014,.085,.087),(.624,.112,0,.089,.102),(.747,.112,0,.094,.121),(.909,.112,0,.098,.12)],12,.064)
    clothProfile('Turned boot',boot,[(.01,.112,.052,.079,.155),(.034,.112,.052,.085,.161),(.061,.112,.052,.086,.159),(.087,.112,.053,.08,.145),(.116,.112,.012,.075,.104),(.147,.112,.0,.071,.091),(.167,.112,-.006,.076,.093),(.188,.112,-.008,.071,.084),(.279,.112,-.017,.078,.089),(.368,.112,-.019,.081,.091),(.434,.112,-.015,.078,.086)],16,.022)
    clothProfile('Sole',lining,[(0,.112,.049,.084,.161),(.029,.112,.049,.087,.165)],14)
    for h,d,w,m in [(.14,.048,.081,lining),(.396,.057,.093,lining),(.449,.007,.093,trim)]:
        clothProfile('Strap',m,[(h,.112,-.009,w,w*1.16),(h+d,.112,-.009,w,w*1.16)],14)
    box(brass,side*.116,.169,.085,.062,.029,.014,.004)

# Source .blend and a compact tool-independent runtime mesh with signed normals.
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
out=bytearray()
for col in bpy.context.scene.collection.children:
    batches={}
    for o in col.objects:
        obj=o.evaluated_get(deps);data=obj.data
        data.calc_loop_triangles()
        points,indices,lookup=batches.setdefault((o['color'],o['finish']),([],[],{}))
        for tri in data.loop_triangles:
            for loop in tri.loops:
                vert=data.vertices[data.loops[loop].vertex_index]
                a=vert.co;n=data.corner_normals[loop].vector
                record=struct.pack('<hhhhhh',*[round(v*12500) for v in (a.x,a.z,-a.y)],*[round(v*32767) for v in (n.x,n.z,-n.y)])
                if record not in lookup:
                    lookup[record]=len(points)
                    points.append(record)
                indices.append(lookup[record])
    for (rgb,finish),(points,indices,_) in batches.items():
        out+=struct.pack('<12sIIII',col.name.encode(),rgb,finish,len(points),len(indices))
        out+=b''.join(points)+struct.pack('<'+'H'*len(indices),*indices)
    print(col.name,sum(len(x[1])//3 for x in batches.values()),'triangles')
Path('public/materials/atelier.bin').write_bytes(out)
for i,col in enumerate(bpy.context.scene.collection.children):
    for obj in col.objects:obj.location.x={'chair':-2,'chairfar':-3.4,'taper':.98,'regalia':0,'mantle':2,'veil':2}.get(col.name,2)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('studio/Atelier.blend'),compress=True)
