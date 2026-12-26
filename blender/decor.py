# Décor : tout est écrit en coordonnées « jeu » (x, y haut, z avant) puis converti pour Blender.
import bpy,bmesh,math,os,sys,random
import numpy as np
from mathutils import Vector,Matrix
from PIL import Image,ImageDraw,ImageFont,ImageFilter
bpy.ops.wm.read_factory_settings(use_empty=True)
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'sortie','');T=O+'textures/';os.makedirs(T,exist_ok=True);random.seed(4)
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
V=lambda x,y,z:Vector((x,-z,y))
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)];return [v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c]
MM={}
def mat(nom,c='#ffffff',rug=.8,met=0,tex=None,alpha=None,coupe=False,em=None):
    if nom in MM:return MM[nom]
    m=MM[nom]=bpy.data.materials.new(nom);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;b=n['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(c),1);b.inputs['Roughness'].default_value=rug;b.inputs['Metallic'].default_value=met
    if tex:
        t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(tex);l.new(t.outputs['Color'],b.inputs['Base Color'])
        if coupe:
            r=n.new('ShaderNodeMath');r.operation='ROUND';l.new(t.outputs['Alpha'],r.inputs[0]);l.new(r.outputs[0],b.inputs['Alpha'])
    if alpha:b.inputs['Alpha'].default_value=alpha
    if em:b.inputs['Emission Color'].default_value=(*lin(em),1);b.inputs['Emission Strength'].default_value=1
    m.use_backface_culling=not coupe;return m
class Obj:
    """accumule des pièces dans un seul maillage"""
    def __init__(s,nom):s.nom=nom;s.bm=bmesh.new();s.uv=s.bm.loops.layers.uv.new('UVMap');s.mats=[]
    def _m(s,m):
        if m not in s.mats:s.mats.append(m)
        return s.mats.index(m)
    def fin(s,faces,m,k=1.,lisse=True):
        i=s._m(m)
        for f in faces:
            f.material_index=i;f.smooth=lisse;f.normal_update();n=f.normal;a=max(range(3),key=lambda j:abs(n[j]))
            for lo in f.loops:
                c=lo.vert.co;lo[s.uv].uv=Vector((c.y,c.z) if a==0 else (c.x,c.z) if a==1 else (c.x,c.y))*k
        return faces
    def boite(s,l,h,p,m,x=0,y=0,z=0,b=0,rot=None,k=1.,seg=2):
        t=bmesh.new();bmesh.ops.create_cube(t,size=1);bmesh.ops.scale(t,vec=(l,p,h),verts=t.verts)
        if b:bmesh.ops.bevel(t,geom=t.edges[:],offset=b,segments=seg,affect='EDGES',profile=.5)
        return s.joindre(t,m,x,y,z,rot,k)
    def cyl(s,r1,r2,h,m,x=0,y=0,z=0,n=16,rot=None,k=1.):
        t=bmesh.new();bmesh.ops.create_cone(t,segments=n,radius1=r2,radius2=r1,depth=h,cap_ends=True);return s.joindre(t,m,x,y,z,rot,k)
    def sph(s,r,m,x,y,z,n=12):
        t=bmesh.new();bmesh.ops.create_uvsphere(t,u_segments=n,v_segments=n//2+1,radius=r);return s.joindre(t,m,x,y,z)
    def tube(s,pts,r,m,n=8):
        t=bmesh.new();P=[V(*p) for p in pts];A=[];r=r if isinstance(r,(list,tuple)) else [r]*len(P)
        for i,p in enumerate(P):
            d=(P[min(i+1,len(P)-1)]-P[max(i-1,0)]).normalized();u=d.cross(Vector((.31,.87,.4))).normalized();w=d.cross(u);A.append([t.verts.new(p+(u*math.cos(a)+w*math.sin(a))*r[i]) for a in [2*math.pi*j/n for j in range(n)]])
        for a,b in zip(A,A[1:]):
            for j in range(n):t.faces.new((a[j],a[(j+1)%n],b[(j+1)%n],b[j]))
        t.faces.new(A[0][::-1]);t.faces.new(A[-1]);bmesh.ops.recalc_face_normals(t,faces=t.faces);return s.joindre(t,m)
    def quad(s,P,m,uv=((0,0),(1,0),(1,1),(0,1)),lisse=False):
        f=s.bm.faces.new([s.bm.verts.new(V(*p)) for p in P]);f.material_index=s._m(m);f.smooth=lisse;f.normal_update()
        for lo,u in zip(f.loops,uv):lo[s.uv].uv=u
        return f
    def joindre(s,t,m,x=0,y=0,z=0,rot=None,k=1.):
        """rot : (axe jeu 'x'|'y'|'z', angle)"""
        if rot:
            ax={'x':(1,0,0),'y':(0,0,1),'z':(0,-1,0)}[rot[0]];bmesh.ops.rotate(t,cent=(0,0,0),matrix=Matrix.Rotation(rot[1],3,Vector(ax)),verts=t.verts)
        bmesh.ops.translate(t,vec=V(x,y,z),verts=t.verts);me=bpy.data.meshes.new('t');t.to_mesh(me);t.free();av=set(s.bm.faces);s.bm.from_mesh(me);bpy.data.meshes.remove(me);self_=[f for f in s.bm.faces if f not in av]
        return s.fin(self_,m,k)
    def objet(s,angle=40):
        me=bpy.data.meshes.new(s.nom);s.bm.to_mesh(me);s.bm.free();o=bpy.data.objects.new(s.nom,me);bpy.context.scene.collection.objects.link(o)
        for m in s.mats:me.materials.append(m)
        if angle:me.set_sharp_from_angle(angle=math.radians(angle))
        return o
def appliquer(o):
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    for m in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=m.name)
def ao(o,dist=.6,mini=.35,sol=True):
    """occultation ambiante calculée par Cycles, rangée dans les couleurs de sommets"""
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=32;w=s.world or bpy.data.worlds.new('w');s.world=w;w.light_settings.distance=dist
    me=o.data;c=me.color_attributes.new('Color','BYTE_COLOR','CORNER');me.color_attributes.active_color=c;me.color_attributes.render_color_index=0
    p=None
    if sol:bpy.ops.mesh.primitive_plane_add(size=30);p=bpy.context.object
    for x in bpy.data.objects:x.hide_render=x not in (o,p)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    if p:bpy.data.objects.remove(p)
    for x in bpy.data.objects:x.hide_render=False
    a=np.zeros(len(c.data)*4,'f');c.data.foreach_get('color',a);a=a.reshape(-1,4);a[:,:3]=mini+(1-mini)*np.clip(a[:,:3]*1.15,0,1);a[:,3]=1;c.data.foreach_set('color',a.ravel())
# ---------------------------------------------------------------- textures
def bruit(S,oct=(4,8,16,32,64),seed=0,g=.6):
    rs=np.random.RandomState(seed);R=np.zeros((S,S));w=1
    for o in oct:
        q=rs.rand(o,o);x=np.arange(S)*o/S;i=x.astype(int);f=x-i;f=f*f*(3-2*f);a=q[i%o];b=q[(i+1)%o];r=a+(b-a)*f[:,None];c=r[:,i%o];d=r[:,(i+1)%o];R+=w*(c+(d-c)*f[None]);w*=g
    R-=R.min();return R/R.max()
def ecrire(nom,a,q=85):Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(T+nom+'.webp',quality=q);return T+nom+'.webp'
def normale(nom,h,f):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*f;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*f;n=np.stack([-dx,dy,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True);ecrire(nom,n*.5+.5,90)
C=lambda h:np.array([int(h[i:i+2],16)/255 for i in (1,3,5)])
def textures():
    S=512;rs=np.random.RandomState(5)
    n=bruit(S,(4,8,16),1);f=bruit(S,(64,128,256),2);h=.5*f+.5*rs.rand(S,S);H=Image.fromarray((h*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6));h=np.asarray(H)/255.
    a=C('#6b8a4c')*(1-n[...,None])+C('#94aa66')*n[...,None];ecrire('herbe',a*(.55+.8*h[...,None]));normale('herbe_n',h,2.2)
    h=rs.rand(S,S)*.7+bruit(S,(128,256),3)*.3;b=bruit(S,(3,6,12),4);ecrire('bitume',C('#4b4e55')*(.72+.42*h[...,None])*(.9+.2*b[...,None]));normale('bitume_n',np.asarray(Image.fromarray((h*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)))/255.,1.4)
    # pavés en quinconce, modélisés puis « photographiés » par le relief
    S=1024;y,x=np.mgrid[0:S,0:S]/S;ny,nx=8,4;r=np.floor(y*ny).astype(int);u=x*nx+(r%2)*.5;ci=np.floor(u).astype(int)%nx;fu=u%1;fv=(y*ny)%1
    d=np.minimum(np.minimum(fu,1-fu)*2,np.minimum(fv,1-fv));e=np.clip((d-.035)/.10,0,1);e=e*e*(3-2*e);teinte=rs.rand(ny,nx)[r,ci];g=bruit(S,(32,64,128,256),7);gr=rs.rand(S,S)
    P=(C('#c9b695')*(1-teinte[...,None])+C('#e4d6ba')*teinte[...,None])*(.86+.2*g[...,None]+.05*gr[...,None]);j=C('#ab9f86')*(.8+.3*gr[...,None]);ecrire('pave',j*(1-e[...,None])+P*e[...,None]);normale('pave_n',e*.75+teinte*.08*e+g*.12,9)
    # dalles de béton des allées
    S=512;y,x=np.mgrid[0:S,0:S]/S;n=2;fx=(x*n)%1;fy=(y*n)%1;d=np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy));e=np.clip((d-.008)/.012,0,1);g=bruit(S,(8,16,64,128),9);q=rs.rand(n,n)[(y*n).astype(int),(x*n).astype(int)]
    ecrire('dalle',C('#cfc8ba')*((.84+.2*g+.05*q)*(.62+.38*e)+.03*rs.rand(S,S))[...,None]);normale('dalle_n',e*.6+g*.12,5)
    g=bruit(S,(32,64,128,256),11);ecrire('enduit',np.repeat((.86+.14*g*(.8+.2*rs.rand(S,S)))[...,None],3,2));normale('enduit_n',g,2.5)
    # feuillage
    S=512;im=Image.new('RGBA',(S,S),(70,110,45,0));R=random.Random(2)
    for i in range(230):
        a=R.uniform(0,6.28);d=R.random()**.6*205;cx,cy=S/2+math.cos(a)*d,S/2+math.sin(a)*d;L=R.uniform(20,34);w=L*.44;ang=R.uniform(0,360);k=R.uniform(.62,1.25)
        f=Image.new('RGBA',(80,80),(0,0,0,0));D=ImageDraw.Draw(f);co=tuple(int(min(255,v*k)) for v in (92+R.randint(-10,24),142+R.randint(-10,14),58));D.ellipse((40-L,40-w,40+L,40+w),fill=co+(255,));D.line((40-L,40,40+L,40),fill=tuple(int(v*.8) for v in co)+(255,),width=2)
        f=f.rotate(ang,resample=Image.BICUBIC);im.alpha_composite(f,(int(cx-40),int(cy-40)))
    im.save(T+'feuilles.png')
    h=bruit(256,(4,8,32),13);st=np.asarray(Image.fromarray((rs.rand(8,256)*255).astype('uint8')).resize((256,256)))/255.;ecrire('ecorce',C('#7d6350')*(.5+.45*st[...,None]+.25*h[...,None]))
    st=np.repeat(rs.rand(1,256),256,0)*.35+bruit(256,(2,8,64),14)*.4;ecrire('bois',C('#b5793f')*(.68+.55*st.T[...,None]))
    # vitres : trois états (rideau, voilage, nu) + pièce éclairée
    im=Image.new('RGB',(512,256));D=ImageDraw.Draw(im)
    for i in range(4):
        for yy in range(256):D.line((i*128,yy,i*128+127,yy),fill=tuple(int(a+(b-a)*yy/255) for a,b in zip((26,38,52),(58,76,94)) ) if i<3 else tuple(int(a+(b-a)*yy/255) for a,b in zip((168,132,84),(120,88,58))))
        if i==0:
            for k in range(0,34,1):s=.8+.2*math.sin(k*.9);D.line((i*128+k,0,i*128+k,255),fill=(int(196*s),int(150*s),int(122*s)));D.line((i*128+127-k,0,i*128+127-k,255),fill=(int(196*s),int(150*s),int(122*s)))
        if i==1:
            for k in range(128):s=.86+.14*math.sin(k*.55);D.line((i*128+k,0,i*128+k,190),fill=(int(196*s),int(204*s),int(210*s)))
        if i==2:D.rectangle((i*128+70,150,i*128+110,255),fill=(34,40,48))
    im.save(T+'vitres.png')
    def txt(nom,t,fond,enc,w,h):
        im=Image.new('RGB',(w,h),fond);D=ImageDraw.Draw(im);s=h
        while True:
            f=ImageFont.truetype(FONT,s);b=D.textbbox((0,0),t,font=f)
            if b[2]-b[0]<w*.95 and b[3]-b[1]<h*.72:break
            s-=2
        D.text(((w-b[2]-b[0])/2,(h-b[3]-b[1])/2),t,font=f,fill=enc);im.save(T+nom+'.png');return T+nom+'.png'
    txt('bande','GENDARMERIE','#f4f6fa','#14265f',1024,128)
textures()
# ---------------------------------------------------------------- voiture
def voiture():
    car=mat('carrosserie','#ffffff',.28,.35);noir=mat('plastique','#15171b',.6);pneu=mat('pneu','#101114',.9);jante=mat('jante','#c4c9d1',.28,.9);verre=mat('verre','#8fb3c4',.05,0,alpha=.3);inter=mat('interieur','#2b2e36',.85);siege=mat('siege','#3a3e49',.9);chrome=mat('chrome','#e6e9ee',.15,1)
    ph=mat('phare','#fff8e0',.15,em='#fff3cc');feu=mat('feu','#d01820',.25,em='#c01018');cli=mat('clignotant','#e8851c',.3);plaque=mat('plaque','#f3f3ee',.5)
    # sections : z, demi-largeur, bas, ceinture, bombé
    Z=[(2.15,.62,.36,.66,.02),(2.12,.74,.30,.76,.03),(2.02,.83,.25,.86,.04),(1.75,.885,.22,.945,.05),(1.35,.90,.21,1.0,.05),(.95,.90,.21,1.045,.04),(.5,.90,.21,1.06,.02),(-.4,.905,.21,1.07,.02),(-1.2,.905,.21,1.085,.02),(-1.75,.895,.21,1.10,.03),(-2.2,.87,.24,1.10,.03),(-2.42,.83,.29,1.06,.03),(-2.5,.74,.36,.98,.02)]
    def sec(z,w,b,c,k):
        h=c-b;return [(0,b,z),(w*.6,b,z),(w*.9,b+.02,z),(w*.985,b+.10,z),(w,b+h*.34,z),(w*.985,b+h*.52,z),(w*1.0,b+h*.68,z),(w*.985,b+h*.86,z),(w*.94,c-.022,z),(w*.86,c+k*.15,z),(w*.5,c+k*.75,z),(0,c+k,z)]
    t=bmesh.new();A=[]
    for q in Z:
        s=sec(*q);A.append([t.verts.new(V(*p)) for p in s]+[t.verts.new(V(-p[0],p[1],p[2])) for p in s[-2:0:-1]])
    n=len(A[0])
    for a,b in zip(A,A[1:]):
        for j in range(n):t.faces.new((a[j],a[(j+1)%n],b[(j+1)%n],b[j]))
    t.faces.new(A[0]);t.faces.new(A[-1][::-1]);bmesh.ops.recalc_face_normals(t,faces=t.faces)
    c=Obj('caisse');c.joindre(t,car);co=c.objet(0)
    sb=co.modifiers.new('s','SUBSURF');sb.levels=1;appliquer(co)
    plein=co.copy();plein.data=co.data.copy();bpy.context.scene.collection.objects.link(plein);affleure=[]
    def affl(f,m,ep):      # pièce affleurante : intersection d'une boîte et de la carrosserie légèrement gonflée
        k=plein.copy();k.data=plein.data.copy();bpy.context.scene.collection.objects.link(k)
        for v,n in zip(k.data.vertices,[v.normal.copy() for v in plein.data.vertices]):v.co+=n*ep
        k.data.materials.clear();k.data.materials.append(m);o=Obj('b');f(o,m);bo=o.objet(0);b=k.modifiers.new('b','BOOLEAN');b.operation='INTERSECT';b.object=bo;b.solver='EXACT';appliquer(k);bpy.data.objects.remove(bo)
        k.data.materials.clear();k.data.materials.append(m)
        for p in k.data.polygons:p.material_index=0;p.use_smooth=True
        k.data.set_sharp_from_angle(angle=math.radians(35));affleure.append(k)
    for s in (1,-1):
        affl(lambda o,m:o.boite(.42,.15,.55,m,s*.66,.77,1.98,b=.05,seg=3,rot=('z',s*.12)),ph,.007)
        affl(lambda o,m:o.boite(.46,.19,.60,m,s*.66,.77,1.98,b=.06,seg=3,rot=('z',s*.12)),noir,.003)
        affl(lambda o,m:o.boite(.30,.30,.30,m,s*.72,.86,-2.42,b=.05,seg=3),feu,.007);affl(lambda o,m:o.boite(.30,.05,.34,m,s*.72,.80,-2.42),ph,.010)
        affl(lambda o,m:o.boite(.12,.05,.20,m,s*.62,.45,2.08,b=.015),ph,.009)
    affl(lambda o,m:o.boite(.74,.13,.5,m,0,.76,2.05,b=.04,seg=3),noir,.005);affl(lambda o,m:o.boite(1.42,.15,.6,m,0,.45,2.02,b=.04,seg=3),noir,.004);affl(lambda o,m:o.boite(1.5,.16,.5,m,0,.42,-2.4,b=.04,seg=3),noir,.005)
    for y in (.735,.785):affl(lambda o,m:o.boite(.70,.012,.5,m,0,y,2.05),chrome,.010)
    affl(lambda o,m:o.cyl(.05,.05,.5,m,0,.76,2.05,n=24,rot=('x',math.pi/2)),chrome,.014)
    bpy.data.objects.remove(plein);outils=[]
    def outil(f,m=noir):
        o=Obj('outil');f(o,m);k=o.objet(0);outils.append(k);return k
    outil(lambda o,m:o.boite(1.5,1.3,2.42,m,0,.98,-.36,b=.05))                       # habitacle
    for z in (1.35,-1.75):
        for s in (1,-1):outil(lambda o,m:o.cyl(.415,.415,.36,m,s*.80,.36,z,n=40,rot=('z',math.pi/2)))
    for s in (1,-1):                                                               # joints des portes, capot
        for z in (.86,-.42,-1.42):outil(lambda o,m:o.boite(.03,.72,.009,m,s*.905,.72,z))
        outil(lambda o,m:o.boite(.03,.009,2.28,m,s*.905,.345,-.28))
    outil(lambda o,m:o.boite(1.44,.03,.009,m,0,1.07,.99));outil(lambda o,m:o.boite(1.4,.35,.03,m,0,.93,-2.51))
    for k in outils:
        b=co.modifiers.new('b','BOOLEAN');b.operation='DIFFERENCE';b.object=k;b.solver='EXACT'
        try:b.material_mode='TRANSFER'
        except Exception:pass
    appliquer(co)
    for k in outils:bpy.data.objects.remove(k)
    for p in co.data.polygons:p.use_smooth=True
    co.data.set_sharp_from_angle(angle=math.radians(32))
    d=Obj('detail')
    # pavillon et montants
    t=bmesh.new();R=[]
    for z,w,y in [(.44,.60,1.655),(.36,.64,1.69),(.1,.665,1.715),(-.45,.68,1.725),(-1.0,.67,1.71),(-1.38,.645,1.675),(-1.48,.61,1.64)]:
        R.append([t.verts.new(V(x*w,y-dy,z)) for x,dy in ((-1,.045),(-.94,.008),(-.5,-.012),(0,-.016),(.5,-.012),(.94,.008),(1,.045),(.9,.055),(0,.045),(-.9,.055))])
    for a,b in zip(R,R[1:]):
        for j in range(10):t.faces.new((a[j],a[(j+1)%10],b[(j+1)%10],b[j]))
    t.faces.new(R[0]);t.faces.new(R[-1][::-1]);bmesh.ops.recalc_face_normals(t,faces=t.faces);d.joindre(t,car)
    def montant(p,q,lx,lz,m):
        t=bmesh.new();a=[];
        for P,k in ((p,1),(q,.8)):a.append([t.verts.new(V(P[0]+dx*lx*k,P[1],P[2]+dz*lz*k)) for dx,dz in ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))])
        for j in range(4):t.faces.new((a[0][j],a[0][(j+1)%4],a[1][(j+1)%4],a[1][j]))
        t.faces.new(a[0]);t.faces.new(a[1]);bmesh.ops.recalc_face_normals(t,faces=t.faces);d.joindre(t,m)
    for s in (1,-1):
        montant((s*.80,1.04,.98),(s*.625,1.665,.40),.06,.075,car);montant((s*.815,1.05,-.42),(s*.655,1.69,-.44),.04,.10,noir);montant((s*.80,1.07,-1.72),(s*.63,1.65,-1.42),.05,.17,car)
        d.quad([(s*.80,1.075,-.47),(s*.80,1.085,-1.60),(s*.642,1.655,-1.36),(s*.662,1.685,-.48)][::s],verre)
        d.boite(.022,.022,1.36,noir,s*.862,1.068,.24);d.boite(.022,.022,1.2,noir,s*.862,1.08,-1.03)
        # rétroviseurs, poignées, bas de caisse
        d.boite(.10,.05,.05,noir,s*.89,1.09,.74,b=.012);d.boite(.17,.125,.10,car,s*1.0,1.135,.76,b=.035,seg=3);d.boite(.14,.095,.006,chrome,s*1.0,1.135,.707)
        for z in (-.24,-1.22):d.boite(.024,.03,.17,car,s*.908,.93,z,b=.009)
        d.boite(.03,.07,2.55,noir,s*.893,.27,-.2,b=.012)
        # phares et feux
        # sièges
        d.boite(.47,.15,.50,siege,s*.4,.42,.02,b=.05,seg=3);d.boite(.46,.62,.13,siege,s*.4,.80,-.30,b=.05,seg=3,rot=('x',-.16));d.boite(.25,.16,.09,siege,s*.4,1.22,-.375,b=.035,rot=('x',-.12))
        d.boite(.06,.42,1.15,inter,s*.765,.80,.22,b=.02)
        for z in (1.35,-1.75):                                                     # roues
            x=s*.80;q=('z',math.pi/2);t=bmesh.new();pr=[(.222,-.10),(.30,-.115),(.338,-.105),(.35,-.075),(.35,.075),(.338,.105),(.30,.115),(.222,.10)];A=[[t.verts.new(V(x+v,.35+r*math.cos(a),z+r*math.sin(a))) for r,v in pr] for a in [2*math.pi*i/40 for i in range(40)]]
            for i in range(40):
                a,b=A[i],A[(i+1)%40]
                for j in range(len(pr)-1):t.faces.new((a[j],a[j+1],b[j+1],b[j]))
            bmesh.ops.recalc_face_normals(t,faces=t.faces);d.joindre(t,pneu)
            d.cyl(.235,.235,.13,noir,x,.35,z,n=32,rot=q);d.cyl(.05,.06,.05,jante,x+s*.085,.35,z,n=16,rot=('z',-s*math.pi/2))
            t=bmesh.new();A=[[t.verts.new(V(x+v*s,.35+r*math.cos(a),z+r*math.sin(a))) for r,v in ((.205,.06),(.21,.10),(.232,.108),(.238,.085))] for a in [2*math.pi*i/32 for i in range(32)]]
            for i in range(32):
                for j in range(3):t.faces.new((A[i][j],A[i][j+1],A[(i+1)%32][j+1],A[(i+1)%32][j]))
            bmesh.ops.recalc_face_normals(t,faces=t.faces);d.joindre(t,mat('jante2','#c4c9d1',.28,.9));
            for i in range(5):a=2*math.pi*i/5;d.boite(.03,.19,.052,jante,x+s*.083,.35+.125*math.cos(a),z+.125*math.sin(a),b=.01,rot=('x',a))
    mat('jante2').use_backface_culling=False
    d.quad([(-.78,1.07,.99),(.78,1.07,.99),(.60,1.655,.43),(-.60,1.655,.43)],verre);d.quad([(.76,1.10,-1.80),(-.76,1.10,-1.80),(-.59,1.635,-1.49),(.59,1.635,-1.49)],verre)
    d.boite(.46,.10,.012,plaque,0,.565,2.135);d.boite(.46,.10,.012,plaque,0,.78,-2.52);d.cyl(.035,.035,.16,chrome,-.55,.30,-2.5,rot=('x',math.pi/2));d.cyl(.04,.04,.02,chrome,0,.90,-2.495,rot=('x',math.pi/2))
    # habitacle
    d.boite(1.5,.05,2.4,inter,0,.24,-.35);d.boite(1.48,.22,.34,inter,0,.98,.80,b=.06,seg=3);d.boite(.38,.09,.20,inter,.4,1.08,.70,b=.03);d.boite(.18,.32,.75,inter,0,.42,.35,b=.04);d.boite(1.36,.14,.5,siege,0,.44,-1.05,b=.05);d.boite(1.36,.6,.14,siege,0,.82,-1.38,b=.05,rot=('x',-.18));d.boite(1.42,.04,.36,inter,0,1.06,-1.58)
    d.boite(.24,.12,.02,mat('ecran','#0f2a44',.2,em='#0c2238'),0,1.07,.62,rot=('x',-.2));d.boite(.24,.06,.03,inter,0,1.575,.42,b=.012)
    t=bmesh.new();A=[]
    for i in range(28):
        a=2*math.pi*i/28;A.append([t.verts.new(V(.4+(.178+.014*math.cos(b))*math.cos(a),(.178+.014*math.cos(b))*math.sin(a)*.92+1.0+.014*math.sin(b)*.4,.50+(.178)*math.sin(a)*.42+.014*math.sin(b))) for b in [2*math.pi*k/8 for k in range(8)]])
    for i in range(28):
        for k in range(8):t.faces.new((A[i][k],A[i][(k+1)%8],A[(i+1)%28][(k+1)%8],A[(i+1)%28][k]))
    bmesh.ops.recalc_face_normals(t,faces=t.faces);d.joindre(t,noir);d.boite(.32,.045,.02,noir,.4,1.0,.505,b=.008);d.cyl(.05,.05,.03,noir,.4,1.0,.505,rot=('x',math.pi/2-.4));d.tube([(.4,1.0,.52),(.4,.95,.75)],.022,noir)
    do=d.objet(35);bpy.ops.object.select_all(action='DESELECT');do.select_set(True);co.select_set(True);[k.select_set(True) for k in affleure];bpy.context.view_layer.objects.active=co;bpy.ops.object.join();co.name=co.data.name='voiture';ao(co,.5,.3)
    v=Obj('voiture_vitres_av')
    for s in (1,-1):v.quad([(s*.80,1.06,.90),(s*.80,1.07,-.37),(s*.662,1.685,-.40),(s*.635,1.66,.36)][::s],verre)
    v.objet(0)
    g=Obj('voiture_gyro');g.boite(1.05,.05,.24,noir,0,1.765,-.35,b=.02);bl=mat('gyro','#1f6bff',.15,em='#1c5cff')
    for s in (1,-1):g.boite(.40,.095,.22,bl,s*.31,1.815,-.35,b=.035,seg=3)
    bd=mat('bande',tex=T+'bande.png',rug=.5)
    for s in (1,-1):g.quad([(s*.916,.50,.80),(s*.916,.50,-1.28),(s*.913,.70,-1.28),(s*.913,.70,.80)][::s],bd,uv=((0,0),(1,0),(1,1),(0,1)) if s>0 else ((1,1),(0,1),(0,0),(1,0)))
    g.objet(35)
voiture()
# ---------------------------------------------------------------- végétation
def feuillage(o,boules,dens,taille):
    fe=mat('feuilles',tex=T+'feuilles.png',rug=.85,coupe=True);N=[]
    ct=Vector((0,0,0))
    for b in boules:ct+=Vector(b[:3])
    ct/=len(boules)
    for x,y,z,r in boules:
        for i in range(int(dens*r*r)):
            u=random.uniform(-1,1);a=random.uniform(0,6.283);q=math.sqrt(1-u*u);dr=Vector((q*math.cos(a),u,q*math.sin(a)));k=r*random.uniform(.62,1.0);c=Vector((x,y,z))+dr*k
            if any((c-Vector(b[:3])).length<b[3]*.55 for b in boules):continue
            n=(dr+Vector([random.uniform(-.6,.6) for _ in range(3)])).normalized();t=n.cross(Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1)))).normalized();w=n.cross(t);s=taille*random.uniform(.75,1.25)
            P=[c+(t*i_+w*j_)*s/2 for i_,j_ in ((-1,-1),(1,-1),(1,1),(-1,1))];f=o.quad([tuple(p) for p in P],fe,lisse=True);N.append((f.index if False else len(o.bm.faces)-1,(c-ct),k/r,(c.y)))
    return N
def arbre(nom,boules,H,dens=52,taille=.78):
    o=Obj(nom);ec=mat('ecorce',tex=T+'ecorce.webp',rug=.95)
    if H:
        o.tube([(0,-.1,0),(.02,.25,0),(-.03,H*.5,.03),(.03,H,0),(.02,H+1.2,.0)],[.24,.16,.13,.11,.05],ec,10)
        for x,y,z,r in boules[1:]:o.tube([(0,H*.82,0),(x*.45,(H+y)/2,z*.45),(x*.9,y,z*.9)],[.08,.06,.025],ec,6)
    N=feuillage(o,boules,dens,taille);ob=o.objet(0);me=ob.data
    c=me.color_attributes.new('Color','BYTE_COLOR','CORNER');me.color_attributes.active_color=c
    ys=[n[3] for n in N];y0,y1=min(ys),max(ys);no=[tuple(l.vector) for l in me.corner_normals]
    for d in c.data:d.color=(.8,.8,.8,1)
    for i,dr,k,y in N:
        p=me.polygons[i];d=Vector((dr.x,dr.y*1.0+.25,dr.z)).normalized();v=(.42+.58*(y-y0)/(y1-y0))*(.6+.4*(k-.62)/.38)*random.uniform(.88,1.1)
        for li in p.loop_indices:no[li]=tuple(V(*d));c.data[li].color=(min(1,v*random.uniform(.95,1.05)),min(1,v),min(1,v*.92),1)
    me.normals_split_custom_set(no);return ob
arbre('arbre1',[(0,3.6,0,1.35),(1.0,3.0,.4,.95),(-.95,3.1,-.35,1.0),(.2,2.95,-1.0,.85),(-.2,3.05,1.0,.85),(.1,4.6,-.1,.95)],2.2)
arbre('arbre2',[(0,3.3,0,1.05),(.25,4.3,.1,1.0),(-.2,5.2,0,.75),(.6,3.0,-.5,.7),(-.65,2.9,.45,.7)],2.0)
arbre('buisson',[(0,.35,0,.5),(.45,.28,.2,.4),(-.42,.3,-.15,.42)],0,75,.42)
# ---------------------------------------------------------------- mobilier
bois=mat('bois',tex=T+'bois.webp',rug=.7);fonte=mat('fonte','#262b35',.45,.6);beton=mat('beton',tex=T+'dalle.webp',rug=.9)
def banc():
    o=Obj('banc')
    for i,(z,y) in enumerate([(.20,.455),(.09,.465),(-.02,.465),(-.13,.46)]):o.boite(2,.035,.095,bois,0,y,z,b=.008,k=1.3)
    for y,z in ((.62,-.235),(.74,-.265),(.86,-.295)):o.boite(2,.095,.032,bois,0,y,z,b=.008,k=1.3,rot=('x',-.22))
    for x in (-.8,.8):
        o.tube([(x,0,.24),(x,.43,.20)],.022,fonte);o.tube([(x,0,-.26),(x,.43,-.16),(x,.92,-.30)],.022,fonte);o.tube([(x,.435,.25),(x,.435,-.17)],.02,fonte);o.tube([(x,.44,.20),(x,.64,.18),(x,.66,-.05),(x,.64,-.22)],.018,fonte);o.boite(.12,.02,.12,fonte,x,.01,.24);o.boite(.12,.02,.12,fonte,x,.01,-.26)
    ao(o.objet(),.4)
def lampadaire():
    o=Obj('lampadaire');o.cyl(.13,.16,.18,fonte,0,.09,0,n=20);o.cyl(.07,.10,.9,fonte,0,.6,0,n=20);o.cyl(.045,.065,4.3,fonte,0,3.15,0,n=16);o.tube([(0,5.2,0),(0,5.38,.06),(0,5.46,.25),(0,5.47,.85)],.032,fonte,10);o.boite(.26,.07,.62,fonte,0,5.47,1.0,b=.025);o.boite(.19,.02,.46,mat('lampe','#fff6da',.3,em='#ffe9b0'),0,5.428,1.0);o.boite(.12,.28,.012,mat('trappe','#1b1f27',.5),0,.62,.088);o.objet()
def jardiniere():
    o=Obj('jardiniere');t=1.5
    for x,z,l,p in ((0,1.41,3,.18),(0,-1.41,3,.18),(1.41,0,.18,2.64),(-1.41,0,.18,2.64)):o.boite(l,.7,p,beton,x,.35,z,b=.02,k=.5)
    for x,z,l,p in ((0,1.36,3.06,.36),(0,-1.36,3.06,.36),(1.36,0,.36,2.36),(-1.36,0,.36,2.36)):o.boite(l,.05,p,bois,x,.725,z,b=.012,k=1.3)
    o.boite(2.66,.06,2.66,mat('terre','#4a3626',1),0,.60,0);ao(o.objet(),.5)
def jeux():
    o=Obj('jeux');sol=mat('souple','#c8795a',.95);bl=mat('jbleu','#2766ad',.45);ja=mat('jjaune','#efb92a',.45);ro=mat('jrouge','#d4313d',.4);o.cyl(5.2,5.2,.06,sol,0,.03,0,n=64);o.cyl(5.32,5.32,.045,beton,0,.0225,0,n=64)
    for x in (-2.4,-.8):
        for z in (-.8,.8):o.cyl(.055,.055,2.75,bl,x,1.37,z,n=14);o.sph(.075,ja,x,2.78,z)
    o.boite(1.75,.08,1.75,bois,-1.6,1.4,0,b=.01,k=1.2)
    for i in range(5):
        z=-.6+i*.3
        if i not in (2,):o.cyl(.018,.018,.75,ro,-2.4,1.85,z,n=8)
    o.tube([(-2.4,2.22,-.8),(-2.4,2.22,.8)],.022,ro)
    for zz in (-.8,.8):
        o.tube([(-2.4,2.22,zz),(-.8,2.22,zz)],.022,ro);o.boite(1.4,.6,.03,ja,-1.6,1.78,zz,b=.01)
    t=bmesh.new();c=t.verts.new(V(-1.6,3.55,0));q=[t.verts.new(V(-1.6+a*1.15,2.72,b*1.15)) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
    for i in range(4):t.faces.new((q[i],q[(i+1)%4],c))
    t.faces.new(q);bmesh.ops.recalc_face_normals(t,faces=t.faces);o.joindre(t,ro)
    # toboggan
    t=bmesh.new();A=[];pr=[(-.75,1.44),(-.4,1.40),(1.35,.32),(1.75,.20),(2.05,.19)]
    for x,y in pr:A.append([t.verts.new(V(x,y+dy,z)) for z,dy in ((-.36,.22),(-.33,.02),(0,-.02),(.33,.02),(.36,.22),(.39,.22),(.37,-.03),(0,-.06),(-.37,-.03),(-.39,.22))])
    for a,b in zip(A,A[1:]):
        for j in range(10):t.faces.new((a[j],a[(j+1)%10],b[(j+1)%10],b[j]))
    t.faces.new(A[0]);t.faces.new(A[-1]);bmesh.ops.recalc_face_normals(t,faces=t.faces);o.joindre(t,ja);o.cyl(.04,.04,.7,bl,.7,.35,0)
    for z in (-.35,.35):o.tube([(-3.1,.05,z),(-2.4,1.42,z)],.03,bl)
    for i in range(6):k=(i+.7)/6.4;o.tube([(-3.1+.7*k,.05+1.37*k,-.35),(-3.1+.7*k,.05+1.37*k,.35)],.022,ro)
    # jeu à ressort
    for i,(x,z) in enumerate([(1.6,2.9),(3.1,-1.6)]):
        o.tube([(x+.07*math.cos(a),.05+a*.013,z+.07*math.sin(a)) for a in np.linspace(0,25,70)],.014,fonte,6);o.boite(.85,.16,.22,ro if i else bl,x,.48,z,b=.06,seg=3);o.boite(.16,.42,.18,ro if i else bl,x+.33,.68,z,b=.06,seg=3);o.tube([(x+.25,.75,z-.2),(x+.25,.75,z+.2)],.018,ja)
    ao(o.objet(),.7)
def terrain():
    o=Obj('terrain');s=mat('sport','#3c6f93',.9);r=mat('sport2','#b0563f',.9);bl=mat('ligne','#f2f2ee',.8);o.boite(16,.05,11,s,0,.025,0)
    L=lambda l,p,x,z:o.boite(l,.012,p,bl,x,.052,z)
    L(15,.07,0,5);L(15,.07,0,-5);L(.07,10,7.5,0);L(.07,10,-7.5,0);L(.07,10,0,0)
    def arc(cx,cz,R,a0,a1,n=40):
        for i in range(n):
            a,b=a0+(a1-a0)*i/n,a0+(a1-a0)*(i+1)/n;P=[(cx+(R+w)*math.cos(q),.0585,cz+(R+w)*math.sin(q)) for q,w in ((a,.035),(a,-.035),(b,-.035),(b,.035))];f=o.quad(P,bl)
            if f.normal.z<0:f.normal_flip()
    arc(0,0,1.8,0,2*math.pi)
    for q in (1,-1):
        o.boite(4.6,.008,3.6,r,q*5.2,.052,0);L(4.6,.07,q*5.2,1.8);L(4.6,.07,q*5.2,-1.8);L(.07,3.6,q*2.9,0);arc(q*6.95,0,5.0,*( (math.pi*.52,math.pi*1.48) if q>0 else (-math.pi*.48,math.pi*.48)))
        x=q*7.7;o.cyl(.075,.09,3.0,fonte,x,1.5,0,n=16);o.tube([(x,2.95,0),(q*7.38,3.35,0)],.05,fonte);o.tube([(x,2.4,0),(q*7.38,3.0,0)],.04,fonte);o.boite(.05,1.1,1.75,bl,q*7.33,3.35,0,b=.01);ro=mat('jrouge');
        for z in (-.29,.29):o.boite(.012,.42,.03,ro,q*7.30,3.22,z)
        for y in (3.02,3.42):o.boite(.012,.03,.61,ro,q*7.30,y,0)
        ce=[(q*6.98+.23*math.cos(a),3.05,.23*math.sin(a)) for a in np.linspace(0,2*math.pi,29)];o.tube(ce,.013,ro,6);o.boite(.12,.02,.1,ro,q*7.25,3.05,0)
        for i in range(12):
            for sg in (1,-1):
                P=[]
                for k in range(5):
                    a=2*math.pi*i/12+sg*k*.26;R=.225-.028*k;P.append((q*6.98+R*math.cos(a),3.04-.1*k,R*math.sin(a)))
                o.tube(P,.0045,bl,3)
    o.objet()
def poubelle():
    o=Obj('poubelle');v=mat('pvert','#2c5a45',.5);o.cyl(.22,.19,.72,v,0,.48,0,n=20);o.cyl(.235,.235,.05,fonte,0,.86,0,n=20);o.cyl(.17,.17,.02,mat('trou','#08090b',1),0,.888,0,n=20);o.cyl(.05,.05,.14,fonte,0,.07,0);ao(o.objet(),.3)
banc();lampadaire();jardiniere();jeux();terrain();poubelle()
# ---------------------------------------------------------------- immeubles (modules)
mur=mat('mur',tex=T+'enduit.webp',rug=.95);acc=mat('accent',tex=T+'enduit.webp',rug=.9);acc.name='accent';pvc=mat('pvc','#f1f0ec',.45);vit=mat('vitre',tex=T+'vitres.png',rug=.08);vol=mat('volet','#dcd8cf',.6);alu=mat('alu','#8c929b',.4,.7);clair=mat('beton_clair','#e6e1d7',.9);sombre=mat('sombre','#1c232c',.9)
def cadre(o,l,h,x0,x1,y0,y1,m,ep=0,k=.5):
    """panneau l×h percé d'une baie, dans le plan z=0"""
    X=[-l/2,x0,x1,l/2];Y=[0,y0,y1,h]
    for i in range(3):
        for j in range(3):
            if i==1 and j==1:continue
            P=[(X[i],Y[j],0),(X[i+1],Y[j],0),(X[i+1],Y[j+1],0),(X[i],Y[j+1],0)];o.quad(P,m,uv=[(a*k,b*k) for a,b,_ in P])
def fenetre(o,x0,x1,y0,y1,pr,etat,vole,m):
    for P in ([(x0,y0,0),(x0,y1,0),(x0,y1,-pr),(x0,y0,-pr)],[(x1,y0,-pr),(x1,y1,-pr),(x1,y1,0),(x1,y0,0)],[(x0,y1,0),(x1,y1,0),(x1,y1,-pr),(x0,y1,-pr)],[(x0,y0,-pr),(x1,y0,-pr),(x1,y0,0),(x0,y0,0)]):
        o.quad(P,m,uv=((0,0),(.1,0),(.1,.5),(0,.5)))
    z=-pr;xm=(x0+x1)/2
    for a,b,q in ((x0+.05,xm-.03,etat),(xm+.03,x1-.05,etat)):o.quad([(a,y0+.05,z+.02),(b,y0+.05,z+.02),(b,y1-.05,z+.02),(a,y1-.05,z+.02)],vit,uv=((q/4+(.0 if a<xm-.1 else .125),0),(q/4+(.125 if a<xm-.1 else .25),0),(q/4+(.125 if a<xm-.1 else .25),1),(q/4+(.0 if a<xm-.1 else .125),1)))
    for l,h,x,y in ((x1-x0,.07,xm,y0+.035),(x1-x0,.07,xm,y1-.035),(.07,y1-y0,x0+.035,(y0+y1)/2),(.07,y1-y0,x1-.035,(y0+y1)/2),(.10,y1-y0,xm,(y0+y1)/2)):o.boite(l,h,.06,pvc,x,y,z+.04)
    if vole:
        h=(y1-y0)*vole;n=max(2,int(h/.09))
        for i in range(n):o.boite(x1-x0-.02,h/n-.008,.022,vol,xm,y1-h+(i+.5)*h/n,z+.10)
    o.boite(x1-x0+.02,.13,.10,pvc,xm,y1-.065,z+.10)
    o.boite(x1-x0+.16,.05,.16,clair,xm,y0-.025,.04)
def baie(nom,etat,vole):
    o=Obj(nom);cadre(o,3,3,-.78,.78,.86,2.36,mur);fenetre(o,-.78,.78,.86,2.36,.20,etat,vole,mur);o.boite(3,.10,.05,clair,0,2.95,.015);o.objet(30)
baie('baie1',0,0);baie('baie2',1,.32);baie('baie3',2,0);baie('baie4',1,1);baie('baie5',3,0)
def baie_balcon():
    o=Obj('baie_balcon');cadre(o,3,3,-1.05,1.05,.06,2.32,mur);fenetre(o,-1.05,1.05,.06,2.32,.20,1,0,mur);o.boite(3,.10,.05,clair,0,2.95,.015)
    o.boite(2.9,.16,1.25,clair,0,-.02,.62);A=mat('accent');o.boite(2.86,.62,.05,A,0,.40,1.20);
    for x in (-1.42,1.42):o.boite(.05,.62,1.16,A,x,.40,.62)
    o.boite(2.92,.05,.06,alu,0,1.04,1.20)
    for x in (-1.43,1.43):o.boite(.06,.05,1.16,alu,x,1.04,.62)
    for i in range(9):o.boite(.025,.34,.025,alu,-1.36+i*.34,.86,1.20)
    o.objet(30)
baie_balcon()
def rdc():
    o=Obj('baie_rdc');A=mat('accent');cadre(o,3,3.4,-.78,.78,1.5,2.75,A);fenetre(o,-.78,.78,1.5,2.75,.20,2,0,A)
    for i in range(9):o.boite(.022,1.25,.022,fonte,-.72+i*.18,2.125,.02)
    for y in (1.62,2.62):o.boite(1.56,.03,.03,fonte,0,y,.02)
    o.boite(3,.45,.06,clair,0,.225,.01);o.objet(30)
    o=Obj('hall');o.boite(6,3.0,.14,clair,0,1.5,.07);o.boite(3.5,2.62,.06,sombre,0,1.31,.14)
    ve=mat('vitre_hall','#4d6f86',.06,.2)
    for x,l in ((-1.32,.78),(-.42,.92),(.55,.92),(1.38,.66)):o.boite(l,2.42,.03,ve,x,1.27,.185)
    for x in (-1.74,-.90,.065,1.03,1.74):o.boite(.07,2.6,.09,alu,x,1.31,.19)
    for y in (.05,2.55):o.boite(3.55,.09,.09,alu,0,y,.19)
    for x in (-.03,.16):o.tube([(x,.95,.25),(x,1.45,.25)],.014,mat('chrome'))
    o.boite(.22,.42,.05,alu,2.15,1.45,.16,b=.01);o.boite(.10,.12,.01,sombre,2.15,1.55,.19)
    for i in range(5):o.boite(.13,.035,.012,pvc,2.15,1.45-i*.045,.19)
    bl=mat('boites','#9aa3ae',.5,.4);o.boite(5.6,.22,1.75,clair,0,3.02,.88,b=.02);o.boite(5.62,.06,1.77,alu,0,3.10,.88)
    for x in (-2.5,2.5):o.cyl(.07,.07,2.95,alu,x,1.47,1.5,n=16)
    o.boite(4.4,.05,1.6,beton,0,.025,.95,k=.5);o.boite(1.8,.02,.8,sombre,0,.06,.9);ao(o.objet(),.8,.45)
rdc()
def boutique():
    o=Obj('boutique');cr=mat('mur_clair','#e9dfcf',.95);ens=mat('enseigne','#ffffff',.6);ve=mat('vitre_hall');o.boite(7,4.6,10,cr,0,2.3,-5);o.boite(7,.35,10.5,alu,0,4.72,-4.9);o.boite(5.9,2.75,.10,sombre,0,1.45,.02)
    for x,l in ((-1.85,1.85),(.1,1.85)):o.boite(l,2.05,.03,ve,x,1.62,.09)
    o.boite(1.1,2.45,.03,ve,2.05,1.35,.09)
    for x in (-2.85,-.88,1.12,2.72):o.boite(.09,2.75,.12,ens,x,1.42,.10)
    o.boite(5.8,.10,.12,ens,0,2.74,.10);o.boite(3.9,.52,.14,ens,-.88,.30,.10);o.boite(.03,.5,.05,mat('chrome'),1.62,1.25,.16)
    o.boite(6.3,.95,.18,ens,0,3.6,.10,b=.03);to=mat('store','#ffffff',.85)
    for i in range(14):
        x=-3.05+i*(6.1/14);P=[(x,2.62,1.55),(x+6.1/14,2.62,1.55),(x+6.1/14,3.08,.15),(x,3.08,.15)];o.quad(P,to if i%2 else pvc,);o.quad(P[::-1],to if i%2 else pvc);o.quad([(x,2.42,1.56),(x+6.1/14,2.42,1.56),(x+6.1/14,2.62,1.56),(x,2.62,1.56)],to if i%2 else pvc)
    for x in (-3.3,3.3):o.boite(.2,4.4,.08,clair,x,2.2,.03)
    o.boite(1.1,.7,.8,alu,-1.5,5.2,-4,b=.03);ao(o.objet(30),.9,.5)
boutique()
s=bpy.context.scene
for o in list(s.objects):print(o.name,sum(len(p.vertices)-2 for p in o.data.polygons),len(o.data.materials))
bpy.ops.export_scene.gltf(filepath=O+'decor.glb',export_format='GLB',export_image_format='WEBP',export_image_quality=85,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_animations=False)
print(os.path.getsize(O+'decor.glb')//1024,'Ko')

# ---------------------------------------------------------------- façade lointaine : photo d'un mur de 4 x 4 baies
sc=bpy.context.scene;random.seed(9);N=[]
for o in list(sc.objects):o.hide_render=True
for i in range(4):
    for j in range(4):
        k=bpy.data.objects.new('i',bpy.data.objects[random.choice(['baie1','baie1','baie2','baie3','baie3','baie4','baie5','baie2'])].data);k.location=V(i*3-4.5,j*3-6,0);sc.collection.objects.link(k)
w=sc.world;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=1
sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.use_denoising=True;sc.render.resolution_x=sc.render.resolution_y=768;c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(c);sc.camera=c;c.data.type='ORTHO';c.data.ortho_scale=12;c.location=(0,-20,0);c.rotation_euler=(math.pi/2,0,0);sc.view_settings.view_transform='Standard'
sc.render.filepath=T+'facade.png';bpy.ops.render.render(write_still=True);Image.open(T+'facade.png').convert('RGB').save(T+'facade.webp',quality=85)
