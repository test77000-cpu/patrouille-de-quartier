"""Voiture de gendarmerie, étape 2 : vitres transparentes, habitacle, roues mobiles, gyrophare et inscriptions nettes -> modeles/patrouille.glb"""
import bpy,bmesh,sys,os,math,numpy as np
from mathutils import Vector as V,Matrix
from mathutils.bvhtree import BVHTree
from types import SimpleNamespace
from PIL import Image,ImageDraw,ImageFont,ImageFilter
ICI=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,ICI);S=os.path.join(ICI,'sortie','')
bpy.ops.wm.open_mainfile(filepath=S+'voiture_1.blend');sc=bpy.context.scene;b=bpy.data.objects['voiture_maille']
import uniforme as U
T=S+'tex_meshy/';os.makedirs(T,exist_ok=True);
def objet(nom,bm,m):
    me=bpy.data.meshes.new(nom);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(nom,me);sc.collection.objects.link(o);me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    return o
U.P=SimpleNamespace(T=T,objet=objet)
Z=np.load(S+'voiture.npz');P,C,NR,RU=Z['position'],Z['couleur'].copy(),Z['normales'].copy(),Z['rugueux'].copy();ME=Z['metal'].copy();DI=Z['direction'];ok=np.abs(P).sum(2)>1e-4;TA=C.shape[0]
X,Y,H=P[...,0],P[...,1],P[...,2];mn,mx=C.min(2),C.max(2)
bleu=np.median(C[ok&(H>.75)&(H<.95)&(abs(Y-.6)<.2)&(abs(X)>.85)&(C[...,2]>.35)&(C[...,0]<.2)],axis=0);print('bleu',bleu)
# ---- vitres ----
v=(mn>.19)&(mx<.42)&(mx-mn<.05)&(H>1.1)&(H<1.76)&(abs(X)<.95)&(Y>-1.45);im=Image.fromarray((v*255).astype('uint8')).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(3.5));flou=np.array(im)/255;verre=flou>.5   # bord adouci : la découpe est lisse
# ---- inscriptions illisibles effacées ----
def effacer(k,c):
    C[k]=c;NR[k]=(.5,.5,1);print('effacé',int(k.sum()))
coteA=ok&(abs(DI[...,0])>.5)&(abs(X)>.8)
effacer(coteA&(Y>-.70)&(Y<.21)&(H>.70)&(H<.785),bleu)                                         # devise
effacer(coteA&(Y>-.70)&(Y<.21)&(H>=.785)&(H<.925),bleu)                                       # nom, reposé plus net
effacer(ok&(DI[...,2]>.6)&(abs(X)<.60)&(Y>-1.72)&(Y<-1.48)&(H>.9),bleu)                       # capot
effacer(ok&(abs(DI[...,0])>.4)&(Y>1.45)&(Y<1.72)&(H>1.29)&(H<1.49)&(mx-mn<.12),(.045,.047,.05))   # logo du montant arrière
effacer(ok&(DI[...,2]>.25)&(abs(X)<.17)&(Y>-2.2)&(Y<-2.045)&(H>.85),bleu)                      # petit mot au bord du capot
# ---- images ----
def image(nom,a,data=False):
    a=np.asarray(a,np.float32);i=bpy.data.images.new(nom,a.shape[1],a.shape[0],alpha=a.shape[2]==4);i.colorspace_settings.name='Non-Color' if data else 'sRGB'
    q=np.ones((*a.shape[:2],4),np.float32);q[...,:a.shape[2]]=a;i.pixels[:]=q.ravel();i.filepath_raw=T+nom+'.png';i.file_format='PNG';i.save();i.pack();return i
A=(1-flou)[...,None];ic=image('caisse',np.concatenate([C,A],2));inn=image('caisse_n',NR,True);inn.scale(1024,1024)
orm=np.stack([np.ones_like(RU),np.clip(RU*.9+.1,.18,1),ME*.8],2);io=image('caisse_orm',orm,True);io.scale(1024,1024)
def mat(nom,c=(1,1,1),rug=.6,met=0,img=None,alpha=None,em=None):
    m=bpy.data.materials.new(nom);m.use_nodes=True;n=m.node_tree;p=n.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rug;p.inputs['Metallic'].default_value=met;m.use_backface_culling=True
    if img:
        t=n.nodes.new('ShaderNodeTexImage');t.image=img;n.links.new(t.outputs['Color'],p.inputs['Base Color'])
        if alpha=='coupe':r=n.nodes.new('ShaderNodeMath');r.operation='ROUND';n.links.new(t.outputs['Alpha'],r.inputs[0]);n.links.new(r.outputs[0],p.inputs['Alpha'])
        if alpha=='doux':n.links.new(t.outputs['Alpha'],p.inputs['Alpha'])
        if em:n.links.new(t.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=em
    return m
def relief(m):
    n=m.node_tree;p=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexImage');t.image=inn;k=n.nodes.new('ShaderNodeNormalMap');n.links.new(t.outputs[0],k.inputs['Color']);n.links.new(k.outputs[0],p.inputs['Normal'])
    t=n.nodes.new('ShaderNodeTexImage');t.image=io;s=n.nodes.new('ShaderNodeSeparateColor');n.links.new(t.outputs[0],s.inputs[0]);n.links.new(s.outputs[1],p.inputs['Roughness']);n.links.new(s.outputs[2],p.inputs['Metallic']);return m
caisse=relief(mat('caisse',img=ic,alpha='coupe'));roue=relief(mat('roue',img=ic));gyro=mat('gyro',rug=.2,img=ic,em=1.);vit=mat('verre',(.02,.028,.034),.05,.3);vit.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.36
# ---- découpe : caisse, vitres, gyrophare, roues ----
me=b.data;uv=np.empty(len(me.loops)*2,np.float32);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,3,2)
W=np.array([(i/6,j/6,1-i/6-j/6) for i in range(7) for j in range(7-i)],np.float32);pt=np.einsum('sk,fkc->fsc',W,uv);px=(pt*TA).astype(int).clip(0,TA-1);fv=verre[px[...,1],px[...,0]].mean(1)
co=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);co=co.reshape(-1,3);tri=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',tri);ce=co[tri.reshape(-1,3)].mean(1)
fg=(ce[:,2]>1.775)&(abs(ce[:,0])<.69)&(ce[:,1]>.28)&(ce[:,1]<.72);pa=np.arange(len(co))                      # pièces séparées : les roues
def rac(i):
    while pa[i]!=i:pa[i]=pa[pa[i]];i=pa[i]
    return i
for e in me.edges:
    a,c=rac(e.vertices[0]),rac(e.vertices[1])
    if a!=c:pa[a]=c
r=np.array([rac(i) for i in range(len(co))]);gr=r[tri.reshape(-1,3)[:,0]];froue=np.zeros(len(ce),int);boites=[]
for g in np.unique(gr):
    k=r==g;lo,hi=co[k].min(0),co[k].max(0)
    if hi[2]<.85 and abs(lo[0]+hi[0])/2>.5:
        n=1+(((lo+hi)/2)[1]>0)*2+(((lo+hi)/2)[0]<0);froue[gr==g]=n
    boites.append((k.sum(),lo.round(2),hi.round(2)))
print('pièces',len(boites),'vitres',int((fv>0).sum()),'gyro',int(fg.sum()),'roues',np.bincount(froue))
def extraire(nom,garde,m,centre=(0,0,0)):
    o=b.copy();o.data=me.copy();o.name=nom;sc.collection.objects.link(o);bm=bmesh.new();bm.from_mesh(o.data);bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(~garde)[0]],context='FACES')
    c=V(centre)
    for x in bm.verts:x.co-=c
    bm.to_mesh(o.data);bm.free();o.data.materials.clear();o.data.materials.append(m);o.location=c;return o
O=[extraire('patrouille_caisse',(froue==0)&~fg&(fv<.999),caisse),extraire('patrouille_vitres',(fv>0)&(froue==0),vit),extraire('patrouille_gyro',fg,gyro)]
for n,nom in ((1,'avg'),(2,'avd'),(3,'arg'),(4,'ard')):
    k=froue==n;q=co[np.unique(tri.reshape(-1,3)[k])];c=(q.min(0)+q.max(0))/2;c[2]=q[:,2].min()+(q[:,2].max()-q[:,2].min())/2;O.append(extraire('patrouille_roue_'+nom,k,roue,c));print('roue',nom,c.round(3),(q.max(0)-q.min(0)).round(3))
# ---- habitacle ----
tis=mat('siege',(.022,.024,.03),.9);tab=mat('tableau',(.012,.013,.016),.75);pieces=[]
def boite(l,p,h,x,y,z,m,rx=0,bis=.05):
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=(l,p,h);bpy.ops.object.transform_apply(scale=True);w=o.modifiers.new('b','BEVEL');w.width=min(bis,min(l,p,h)*.45);w.segments=3;bpy.ops.object.modifier_apply(modifier='b')
    for f in o.data.polygons:f.use_smooth=True
    o.data.materials.append(m);o.rotation_euler=(rx,0,0);o.location=(x,y,z);pieces.append(o)
for x in (.4,-.4):boite(.5,.5,.16,x,-.02,.52,tis,.1);boite(.48,.13,.62,x,.30,.86,tis,-.2);boite(.26,.09,.17,x,.40,1.27,tis,-.12)
boite(1.3,.48,.16,0,.86,.54,tis,.1);boite(1.3,.13,.6,0,1.18,.88,tis,-.22)
for x in (.42,-.42):boite(.24,.08,.14,x,1.29,1.24,tis,-.12)
boite(1.5,.42,.2,0,-.92,.98,tab,.12);boite(.34,.16,.07,.4,-.76,1.1,tab)
c=V((.4,-.52,1.0));ax=V((0,1,.42)).normalized();e1=V((1,0,0));e2=ax.cross(e1);vo=U.tube('volant',[c+(e1*math.cos(a)+e2*math.sin(a))*.18 for a in [i*math.tau/28 for i in range(28)]],.016,tab,True,8)
pieces.append(vo);boite(.34,.05,.06,.4,-.53,1.0,tab,-.4,.02)
bpy.ops.object.select_all(action='DESELECT')
for o in pieces:o.select_set(True)
bpy.context.view_layer.objects.active=pieces[0];bpy.ops.object.join();ha=bpy.context.object;ha.name='patrouille_habitacle';bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);O.append(ha)
# ---- inscriptions ----
def texte(nom,w,h,lignes):
    im=Image.new('RGBA',(w*2,h*2),(255,255,255,0));d=ImageDraw.Draw(im)
    for t,cx,cy,larg,haut,f in lignes:
        s=int(haut*3);F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/'+f,s)
        while True:
            q=d.textbbox((0,0),t,font=F(s))
            if q[2]-q[0]<=larg*2 and q[3]-q[1]<=haut*2:break
            s-=1
        d.text((cx*2-(q[0]+q[2])/2,cy*2-(q[1]+q[3])/2),t,font=F(s),fill=(255,255,255,255))
    im=im.resize((w,h),Image.LANCZOS);a=np.array(im);a[...,:3]=(244,246,250);Image.fromarray(a).save(T+nom+'.png');i=bpy.data.images.load(T+nom+'.png');i.pack();return i
G='liberation/LiberationSans-Bold.ttf'
ic1=texte('nom_cote',1024,256,[('GENDARMERIE',512,88,980,130,G),('NOTRE ENGAGEMENT, VOTRE SÉCURITÉ',512,214,980,44,G)]);ic2=texte('nom_capot',1024,160,[('GENDARMERIE',512,80,1000,140,G)])
im=Image.new('RGBA',(512,384),(255,255,255,0));d=ImageDraw.Draw(im);d.rounded_rectangle((14,14,498,370),44,outline='white',width=16);d.text((40,82),'\u260e',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',200),fill='white');d.text((278,96),'17',font=ImageFont.truetype('/usr/share/fonts/truetype/'+G,180),fill='white')
im=im.resize((256,192),Image.LANCZOS);a=np.array(im);a[...,:3]=(244,246,250);Image.fromarray(a).save(T+'dix_sept.png');ic3=bpy.data.images.load(T+'dix_sept.png');ic3.pack()
arb=BVHTree.FromPolygons([x.co.copy() for x in me.vertices],[list(p.vertices) for p in me.polygons]);k1,k2,k3=[mat('texte_'+n,rug=.5,img=i,alpha='doux') for n,i in (('cote',ic1),('capot',ic2),('17',ic3))]
D=[]
for s in (1,-1):
    D.append(U.coque('t_cote%d'%s,arb,U.plan((s*1.0,-.245,.805),(s,0,0),.86,.215),.003,k1,N=14,M=5,portee=.5));D.append(U.coque('t_17%d'%s,arb,U.plan((s*.85,1.585,1.39),(s,0,.35),.2,.15),.003,k3,N=4,M=4,portee=.5))
D.append(U.coque('t_capot',arb,U.plan((0,-1.6,1.1),(0,-.25,1),1.0,.156,V((0,1,0))),.004,k2,N=14,M=3,portee=.6))
bpy.ops.object.select_all(action='DESELECT')
for o in D:o.select_set(True)
bpy.context.view_layer.objects.active=D[0];bpy.ops.object.join();D[0].name='patrouille_textes';O.append(D[0])
bpy.data.objects.remove(b)
for i in (ic1,ic2,ic3):i.colorspace_settings.name='sRGB'
bpy.ops.wm.save_as_mainfile(filepath=S+'voiture_2.blend');bpy.ops.object.select_all(action='DESELECT')
for o in O:o.select_set(True)
f=os.path.join(ICI,'..','modeles','patrouille.glb');bpy.ops.export_scene.gltf(filepath=f,export_format='GLB',use_selection=True,export_animations=False,export_image_format='WEBP',export_image_quality=84,export_yup=True)
print([(o.name,len(o.data.polygons)) for o in O],os.path.getsize(f)//1024,'Ko')
