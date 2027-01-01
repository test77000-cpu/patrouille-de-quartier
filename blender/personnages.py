import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from atelier import *
SORTIE=os.path.join(os.path.dirname(os.path.abspath(__file__)),'sortie','')
import numpy as np, math, bmesh, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
T=SORTIE+'tex_%s/'%sys.argv[1];os.makedirs(T,exist_ok=True)
TG=MPFB+'data/targets/'
rgb=lambda h:np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.
C=D+'clothes/'
def pantalon(nom,S):
    y,x=np.mgrid[0:S,0:S]/S
    return {'male_casualsuit02':(y>.41)&(x<np.where(y<.58,.785,np.where(y<.72,.755,.735))),'female_casualsuit01':(y>.42)&(x<.735)}.get(nom,(y>.42)&(x<.79))
def tex_habit(nom,haut,bas,sortie,S=1024):
    y_=np.mgrid[0:S,0:S][0]/S;d=np.asarray(Image.open(C+f'{nom}/{nom}_diffuse.png').convert('RGB').resize((S,S),Image.LANCZOS))/255.
    ao=np.asarray(Image.open(C+f'{nom}/{nom}_ao.png').convert('L').resize((S,S),Image.LANCZOS))/255.
    if sortie=='habit_gendarme':ao=np.where((y_>.41)&(y_<.54),1,np.maximum(ao,.45))   # plus de t-shirt par-dessus la taille : pas d'ombre gravée
    L=d.mean(2);P=pantalon(nom,S)
    if nom=='male_casualsuit05' and haut:x_=np.mgrid[0:S,0:S][1]/S;P=(x_<.6)&(y_>.55)&(L>.02)   # le jean occupe le bas à gauche, le reste est la veste
    rs=np.random.RandomState(3)
    tr=(rs.rand(S,S)-.5)*.05+.02*np.sin(np.arange(S)*2.4)[None]+.02*np.sin(np.arange(S)*2.4)[:,None]
    a=(.45+.55*ao)[...,None]
    top=rgb(haut)*(1+tr[...,None])*a if haut else d*a
    if bas:
        m=np.median(L[P&(L>.1)]) if sortie!='habit_gendarme' else np.asarray(Image.fromarray((np.where(P&(L>.1)&(y_>.455),L,np.median(L[P&(L>.1)]))*255).astype('uint8')).filter(ImageFilter.GaussianBlur(22)))/255.;pant=rgb(bas)*np.clip(1+(L-m)*(.9 if sortie!='habit_gendarme' else np.where(y_>.47,.45,0))+tr,.5,1.6)[...,None]*a
    else: pant=d*a
    Image.fromarray((np.clip(np.where(P[...,None],pant,top),0,1)*255).astype('uint8')).save(T+sortie+'.png');return T+sortie+'.png'
def redim(src,nom,S,teinte=None,gain=1.,eclat=None):
    im=Image.open(src);im=im.convert('RGBA' if im.mode in('RGBA','LA','P') else 'RGB').resize((S,S),Image.LANCZOS)
    if teinte:
        a=np.asarray(im).astype(float)/255;L=a[...,:3].mean(2);m=np.average(L,weights=a[...,3]+1e-6) if a.shape[2]==4 else L.mean()
        m=m if m>.02 else 1;L=np.clip(L/m,.25,1.45);L=np.where(a[...,3]>.35,L,1) if a.shape[2]==4 else L;a=a.copy();a[...,:3]=np.clip(rgb(teinte)*(gain*L)[...,None],0,1);im=Image.fromarray((a*255).astype('uint8'))
    if eclat:im=Image.fromarray((np.clip(np.asarray(im)/255.*np.array(eclat),0,1)*255).astype('uint8'))
    im.save(T+nom+'.png');return T+nom+'.png'
IM={}
def image(p,data=False):
    if p not in IM:
        IM[p]=bpy.data.images.load(p);IM[p].name=os.path.basename(p)[:-4]
        if data:IM[p].colorspace_settings.name='Non-Color'
    return IM[p]
def mat(nom,tex=None,norm=None,couleur='#ffffff',rug=.8,metal=0,alpha=False,double=False,fn=1.):
    if nom in bpy.data.materials:return bpy.data.materials[nom]
    m=bpy.data.materials.new(nom);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;b=n['Principled BSDF']
    b.inputs['Roughness'].default_value=rug;b.inputs['Metallic'].default_value=metal
    c=rgb(couleur);b.inputs['Base Color'].default_value=(*np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4),1)
    if tex:
        t=n.new('ShaderNodeTexImage');t.image=image(tex);l.new(t.outputs['Color'],b.inputs['Base Color'])
        if alpha:
            r=n.new('ShaderNodeMath');r.operation='ROUND';l.new(t.outputs['Alpha'],r.inputs[0]);l.new(r.outputs[0],b.inputs['Alpha'])
    if norm:
        t=n.new('ShaderNodeTexImage');t.image=image(norm,True);k=n.new('ShaderNodeNormalMap');k.inputs['Strength'].default_value=fn;l.new(t.outputs['Color'],k.inputs['Color']);l.new(k.outputs['Normal'],b.inputs['Normal'])
    m.use_backface_culling=not(double or alpha);return m
def poser_mat(o,m):
    o.data.materials.clear();o.data.materials.append(m)
    for p in o.data.polygons:p.material_index=0
# ---- textures communes ----
def tissu(nom,c,S=256,g=.10):
    rs=np.random.RandomState(1);y,x=np.mgrid[0:S,0:S];h=((x//2+y//2)%2)*.5+rs.rand(S,S)*.5
    Image.fromarray((np.clip(rgb(c)*(1+(h-.5)[...,None]*g*2),0,1)*255).astype('uint8')).save(T+nom+'.png');return T+nom+'.png'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def etiquette(nom,txt,fond,encre,w=512,h=128):
    im=Image.new('RGB',(w,h),fond);d=ImageDraw.Draw(im);s=h
    while True:
        f=ImageFont.truetype(FONT,s);b=d.textbbox((0,0),txt,font=f)
        if b[2]-b[0]<w*.93 and b[3]-b[1]<h*.7:break
        s-=2
    d.text(((w-b[2]-b[0])/2,(h-b[3]-b[1])/2),txt,font=f,fill=encre);im.save(T+nom+'.png');return T+nom+'.png'
# ---- outils de maillage ----
def objet(nom,bm,m,col=None):
    me=bpy.data.meshes.new(nom);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(nom,me);bpy.context.scene.collection.objects.link(o)
    if m:me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    return o
def uvboite(bm,k=8):
    u=bm.loops.layers.uv.verify()
    for f in bm.faces:
        n=f.normal;a=max(range(3),key=lambda i:abs(n[i]))
        for lo in f.loops:
            c=lo.vert.co;lo[u].uv=((c.y,c.z) if a==0 else (c.x,c.z) if a==1 else (c.x,c.y));lo[u].uv*=k
def lier(o,rig,os_):
    g=o.vertex_groups.new(name=os_);g.add(range(len(o.data.vertices)),1,'REPLACE');attacher(o,rig)
def attacher(o,rig):
    o.parent=rig;a=o.modifiers.new('Armature','ARMATURE');a.object=rig
def bloc(nom,dim,pos,sortie,m,rig,os_,haut=Vector((0,0,1)),b=.006):
    """boîte biseautée posée à pos, face avant tournée vers 'sortie'"""
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
    bmesh.ops.scale(bm,vec=dim,verts=bm.verts);bmesh.ops.bevel(bm,geom=bm.edges[:],offset=b,segments=2,affect='EDGES',profile=.6)
    y=Vector(sortie).normalized();x=haut.cross(y).normalized();z=y.cross(x)
    bmesh.ops.transform(bm,matrix=Matrix((x,y,z)).transposed().to_4x4(),verts=bm.verts);bmesh.ops.translate(bm,vec=pos,verts=bm.verts);bm.normal_update();uvboite(bm)
    o=objet(nom,bm,m);lier(o,rig,os_);return o
def arbre(objs):
    v=[];f=[]
    for o in objs:
        k=len(v);v+=[o.matrix_world@x.co for x in o.data.vertices];f+=[[i+k for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(v,f)
def anneau(t,z,n=48,r0=.5,marge=0,cx=0,cy=0):
    """contour extérieur du corps à la hauteur z"""
    R=[]
    for i in range(n):
        a=2*math.pi*i/n;d=Vector((math.cos(a),math.sin(a),0));h=t.ray_cast(Vector((cx,cy,z))+d*r0,-d,r0)
        R.append(((h[0]-Vector((cx,cy,z))).length if h[0] else None))
    ok=[r for r in R if r];mo=sum(ok)/len(ok);R=[r or mo for r in R]
    for _ in range(2):R=[(R[i-1]+2*R[i]+R[(i+1)%n])/4 for i in range(n)]
    return [Vector((cx+math.cos(2*math.pi*i/n)*(r+marge),cy+math.sin(2*math.pi*i/n)*(r+marge),z)) for i,r in enumerate(R)]
def loft(nom,anneaux,m,ferme_haut=True,ferme_bas=False,k=10):
    bm=bmesh.new();V=[[bm.verts.new(p) for p in a] for a in anneaux];n=len(V[0])
    for a,b in zip(V,V[1:]):
        for i in range(n):bm.faces.new((a[i],a[(i+1)%n],b[(i+1)%n],b[i]))
    if ferme_haut:bm.faces.new(V[-1])
    if ferme_bas:bm.faces.new(V[0][::-1])
    bm.normal_update();uvboite(bm,k);o=objet(nom,bm,m);return o
def decal(nom,t,centre,dirn,l,h,m,rig,os_,ecart=.0025):
    """étiquette plaquée sur la surface t, projetée selon -dirn"""
    d=Vector(dirn).normalized();x=Vector((0,0,1)).cross(d).normalized();bm=bmesh.new();u=bm.loops.layers.uv.verify();N=14;M=4;V={}
    for i in range(N+1):
        for j in range(M+1):
            p=Vector(centre)+x*(i/N-.5)*l+Vector((0,0,1))*(j/M-.5)*h;hit=t.ray_cast(p+d*.4,-d,.8);V[i,j]=bm.verts.new((hit[0] if hit[0] else p)+d*ecart)
    for i in range(N):
        for j in range(M):
            f=bm.faces.new((V[i,j],V[i+1,j],V[i+1,j+1],V[i,j+1]))
            for lo,(a,b) in zip(f.loops,((i,j),(i+1,j),(i+1,j+1),(i,j+1))):lo[u].uv=(a/N,b/M)
    bm.normal_update();o=objet(nom,bm,m);lier(o,rig,os_);return o
def capuche(t,rig,m):
    """capuche rabattue : un bourrelet de tissu autour du cou, épais dans le dos et fin devant"""
    c=rig.matrix_world@rig.data.bones['neck_01'].head_local;N=36;K=12;A=[]
    for i in range(N+1):
        a=math.radians(-152+304*i/N);d=Vector((math.sin(a),math.cos(a),0));w=(.5+.5*math.cos(a))**1.4;p=Vector((c.x,c.y-.01,c.z+.012))
        h=t.ray_cast(p+d*.4,-d,.4);r=min(.115,max(.06,(h[0]-p).length if h[0] else .08));e=.013+.042*w;v=.024+.066*w;b=min(1,i/3,(N-i)/3)**.5 if 0<i<N else .05
        q=p+d*(r*.92+e*.6)+Vector((0,0,.014-.05*w));A.append([q+d*(math.cos(u)*e*b)+Vector((0,0,1))*(math.sin(u)*v*b*(1 if math.sin(u)>0 else 1.25)) for u in (2*math.pi*j/K for j in range(K))])
    o=loft('capuche',A,m,True,True);lier(o,rig,'spine_03')
    for f_ in o.data.polygons:f_.use_smooth=True
    return o
# ---- personnage ----
def humain(nom,s):
    info=TargetService.get_default_macro_info_dict();info.update(s['macro']);h=HumanService.create_human(macro_detail_dict=info)
    for t,w in s.get('traits',[]):
        if os.path.exists(TG+t+'.target.gz'):TargetService.load_target(h,TG+t+'.target.gz',weight=w)
        else:print('trait absent',t)
    rig=HumanService.add_builtin_rig(h,'game_engine');objs={'corps':h}
    for a,t in [('eyes/low-poly/low-poly','Eyes'),(f'eyebrows/{s["sourcils"]}/{s["sourcils"]}','Eyebrows'),('eyelashes/eyelashes01/eyelashes01','Eyelashes'),(f'hair/{s["coupe"]}/{s["coupe"]}','Hair'),(f'clothes/{s["habit"]}/{s["habit"]}','Clothes'),(f'clothes/{s["chaussures"]}/{s["chaussures"]}','Clothes')]:
        o=HumanService.add_mhclo_asset(D+a+'.mhclo',h,asset_type=t,material_type='GAMEENGINE',subdiv_levels=0);objs[a.split('/')[0] if t!='Clothes' else ('chaussures' if 'shoes' in a else 'habit')]=o
    dg=bpy.context.evaluated_depsgraph_get()
    for k,o in list(objs.items()):          # fige morphologie et masques, garde l'armature
        for md in o.modifiers:
            if md.type=='ARMATURE':md.show_viewport=False
        bpy.context.view_layer.update();ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get());me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get())
        n=bpy.data.objects.new(nom+'_'+k,me);bpy.context.scene.collection.objects.link(n);n.matrix_world=o.matrix_world.copy()
        me.transform(n.matrix_world);n.matrix_world=Matrix()
        for g in o.vertex_groups:
            if g.name not in n.vertex_groups:n.vertex_groups.new(name=g.name)
        for p in me.polygons:p.use_smooth=True
        objs[k]=n;bpy.data.objects.remove(o,do_unlink=True)
    bones={b.name for b in rig.data.bones}
    rig.name=nom;rig.data.name=nom
    for o in objs.values():
        for g in list(o.vertex_groups):
            if g.name not in bones:o.vertex_groups.remove(g)
        attacher(o,rig)
    for o in list(bpy.data.objects):
        if o.type=='EMPTY':bpy.data.objects.remove(o)
    th=arbre([objs['habit']]);me=objs['corps'].data;me.update();N=[v.normal.copy() for v in me.vertices]
    for v,nn in zip(me.vertices,N):       # la peau ne doit pas percer le tissu
        h=th.find_nearest(v.co,.016)
        if h[0]:v.co-=nn*.011
    me=objs['chaussures'].data;zs=max(v.co.z for v in me.vertices)
    for sg in (1,-1):                     # chaussettes resserrées sous le pantalon
        P=[v for v in me.vertices if v.co.x*sg>0];H=[v for v in P if v.co.z>zs-.03];cx=sum(v.co.x for v in H)/len(H);cy=sum(v.co.y for v in H)/len(H)
        for v in P:
            k=min(1,max(0,(v.co.z-(zs-.085))/.04))*.2
            v.co.x+=(cx-v.co.x)*k;v.co.y+=(cy-v.co.y)*k
    for k,q in (('corps',.5),('habit',.62),('chaussures',.42),('hair',1 if s['coupe']=='afro01' else .75)):
        o=objs[k];d=o.modifiers.new('dec','DECIMATE');d.ratio=q;bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
        bpy.ops.object.modifier_move_to_index(modifier='dec',index=0);bpy.ops.object.modifier_apply(modifier='dec')
    p=s['peau'];poser_mat(objs['corps'],mat('peau_'+p,redim(D+f'skins/textures/{p}.png',p,1024,eclat=s.get('eclat')),rug=.62))
    poser_mat(objs['eyes'],mat('yeux_'+s['yeux'],redim(D+f'eyes/materials/{s["yeux"]}_eye.png','oeil_'+s['yeux'],256),rug=.15))
    sc=s['sourcils'];poser_mat(objs['eyebrows'],mat(f'{sc}_{s["poil"]}',redim(D+f'eyebrows/{sc}/{sc}.png',f'{sc}_{s["poil"][1:]}',256,s.get('cils',s['poil']),.6),alpha=True,rug=.8))
    poser_mat(objs['eyelashes'],mat('cils',redim(D+'eyelashes/eyelashes01/eyelashes01.png','cils',256),alpha=True))
    c=s['coupe'];nn=D+f'hair/{c}/{c}_normal.png';hd=[l.split(None,1)[1].strip() for l in open(D+f'hair/{c}/{c}.mhmat') if l.startswith('diffuseTexture')][0]
    poser_mat(objs['hair'],mat(f'{c}_{s["poil"]}',redim(os.path.normpath(D+f'hair/{c}/'+hd),f'{c}_{s["poil"][1:]}',512,s['poil']),redim(nn,c+'_n',512) if os.path.exists(nn) else None,alpha=True,rug=.8 if s['tenue']=='gendarme' else .55))
    a=s['habit'];poser_mat(objs['habit'],mat('habit_'+s['tenue'],tex_habit(a,s['haut'],s['bas'],'habit_'+s['tenue']),redim(C+f'{a}/{a}_normal.png',a+'_n',1024),rug=.88,double=True))
    if s.get('capuche'):capuche(arbre([objs['habit'],objs['corps']]),rig,mat('capuche_'+s['tenue'],couleur=s['capuche'],rug=.92,double=True))
    a=s['chaussures'];poser_mat(objs['chaussures'],mat(a,redim(C+f'{a}/{a}_diffuse.png',a,512),rug=.5))
    return rig,objs
def tete(rig,n):return rig.matrix_world@rig.data.bones[n].head_local
def fusion(nom,rig):
    """une seule maille par personnage"""
    bpy.ops.object.select_all(action='DESELECT');L=[o for o in bpy.data.objects if o.parent==rig and o.type=='MESH']
    for o in L:
        o.select_set(True)
        for i,uv in enumerate(o.data.uv_layers):uv.name='UVMap' if i==0 else 'x%d'%i
        while len(o.data.uv_layers)>1:o.data.uv_layers.remove(o.data.uv_layers[-1])
    bpy.context.view_layer.objects.active=L[0];bpy.ops.object.join();o=bpy.context.object;o.name=nom+'_maille';o.data.name=nom
    print(nom,len(o.data.vertices),'sommets',len(o.data.materials),'matériaux',sum(len(p.vertices)-2 for p in o.data.polygons),'triangles');return o
UNI=dict(habit='male_casualsuit06',tenue='gendarme',haut='#86b7e0',bas='#313542',chaussures='shoes03')
YEUX=[(c+'-eye-scale-incr',.35) for c in ('eyes/l','eyes/r')]   # regard un peu agrandi, comme sur la planche de référence
def M(g,age,mu,we,he,af=0,ca=1,asi=0):return dict(gender=g,age=age,muscle=mu,weight=we,height=he,proportions=.65,race=dict(african=af,caucasian=ca,asian=asi))
SPECS={
 'chef':dict(UNI,macro=M(1,.5,.8,.53,.56),peau='young_lightskinned_male_diffuse3',yeux='brown',sourcils='eyebrow008',coupe='short02',poil='#3d291c',eclat=(.98,.90,.85),montre=True,bottes=True,traits=YEUX+[('chin/chin-width-incr',.5),('chin/chin-jaw-drop-incr',.2),('head/head-rectangular',.35),('torso/torso-vshape-incr',.4)]),
 'collegue_d':dict(UNI,macro=M(1,.5,.84,.53,.57,af=.8,ca=.2),peau='young_darkskinned_male_diffuse',eclat=(1.62,1.56,1.5),yeux='brown',sourcils='eyebrow008',coupe='short01',poil='#17120f',montre=True,traits=YEUX+[('head/head-rectangular',.3),('chin/chin-width-incr',.35),('torso/torso-vshape-incr',.4)]),
 'collegue_g':dict(UNI,macro=M(0,.5,.66,.48,.55),peau='young_lightskinned_female_diffuse',yeux='blue',sourcils='eyebrow006',coupe='ponytail01',poil='#c39a5c',cils='#8a6238',eclat=(.99,.92,.87),chignon=True,traits=YEUX+[('head/head-oval',.4)]),
 'immeuble':dict(habit='male_casualsuit02',tenue='hugo',haut='#d2622f',bas='#4a5b73',chaussures='shoes05',macro=M(1,.45,.5,.45,.52,af=.35,ca=.65),peau='young_lightskinned_male_diffuse3',yeux='brown',sourcils='eyebrow001',coupe='short01',poil='#211a18',traits=[('nose/nose-width1-incr',.3)]),
 'place':dict(habit='female_casualsuit01',tenue='lea',haut='#2f8f83',bas='#31405f',chaussures='shoes06',macro=M(0,.47,.5,.46,.5),peau='young_lightskinned_female_diffuse',yeux='green',sourcils='eyebrow006',coupe='long01',poil='#6d3f25'),
 'conducteur':dict(habit='male_casualsuit05',tenue='conducteur',haut=None,bas=None,chaussures='shoes01',macro=M(1,.62,.5,.58,.5),peau='middleage_lightskinned_male_diffuse',yeux='blue',sourcils='eyebrow009',coupe='short04',poil='#4a3324',traits=[('head/head-square',.4)]),
 'mari':dict(habit='male_casualsuit03',tenue='mari',haut=None,bas=None,chaussures='shoes05',macro=M(1,.58,.58,.6,.54),peau='middleage_lightskinned_male_diffuse',yeux='brown',sourcils='eyebrow009',coupe='short02',poil='#2a201b',traits=[('head/head-square',.25),('chin/chin-width-incr',.25)]),
 'epouse':dict(habit='female_casualsuit01',tenue='epouse',haut='#a98fb8',bas='#565a66',chaussures='shoes06',macro=M(0,.56,.45,.48,.49),peau='young_lightskinned_female_diffuse',yeux='brown',sourcils='eyebrow006',coupe='bob02',poil='#33231a'),
 'victime':dict(habit='female_elegantsuit01',tenue='victime',haut=None,bas=None,chaussures='shoes06',macro=M(0,.66,.45,.55,.48),peau='middleage_lightskinned_female_diffuse',yeux='green',sourcils='eyebrow006',coupe='bob01',poil='#8a5a34'),
 'voisin':dict(habit='male_casualsuit06',tenue='voisin',haut=None,bas=None,chaussures='shoes01',macro=M(1,.78,.45,.58,.5),peau='old_lightskinned_male_diffuse',yeux='blue',sourcils='eyebrow009',coupe='short04',poil='#a9a59d',traits=[('head/head-square',.3)]),
 'suspect':dict(habit='male_casualsuit05',tenue='suspect',haut='#2a2b30',bas=None,capuche='#15161a',chaussures='shoes05',macro=M(1,.53,.5,.4,.62),peau='young_lightskinned_male_diffuse3',yeux='brown',sourcils='eyebrow001',coupe='short02',poil='#3a2619',traits=[('head/head-rectangular',.3)]),
 'promeneur':dict(habit='male_casualsuit05',tenue='promeneur',haut='#2c2d31',bas='#a08c69',chaussures='shoes01',macro=M(1,.77,.5,.62,.47),peau='old_lightskinned_male_diffuse',yeux='blue',sourcils='eyebrow009',coupe='short04',poil='#b9b6ae',traits=[('head/head-round',.4)]),
 'jeune':dict(habit='male_casualsuit02',tenue='jeune',haut='#b3372f',bas=None,capuche='#8f241e',chaussures='shoes05',macro=M(1,.5,.5,.42,.58,af=.1,ca=.9),peau='young_lightskinned_male_diffuse',yeux='green',sourcils='eyebrow008',coupe='short01',poil='#3b281c',traits=[('head/head-oval',.4)]),
 'passager':dict(habit='male_casualsuit04',tenue='passager',haut='#dca92e',bas='#39424f',chaussures='shoes05',macro=M(1,.5,.55,.5,.5,af=.6,ca=.4),peau='young_darkskinned_male_diffuse',yeux='brown',sourcils='eyebrow012',coupe='afro01',poil='#1d1715'),
}
if __name__=='__main__':
    noms=[a for a in sys.argv[1:] if a in SPECS] or list(SPECS);print(os.listdir(D+'eyes/materials')[:30])
    n=noms[0];T_=T
    rig,ob=humain(n,SPECS[n])
    if SPECS[n]['tenue']=='gendarme':import uniforme;uniforme.habiller(n,rig,ob,SPECS[n])
    o=fusion(n,rig);bpy.ops.wm.save_as_mainfile(filepath=f'{SORTIE}{n}.blend')
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);rig.select_set(True)
    p=f'{SORTIE}{n}.glb'
    bpy.ops.export_scene.gltf(filepath=p,export_format='GLB',use_selection=True,export_animations=False,export_morph=False,export_image_format='WEBP',export_image_quality=82,export_yup=True,export_skins=True,export_influence_nb=4)
    print(n,os.path.getsize(p)//1024,'Ko')
