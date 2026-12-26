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
    d=np.asarray(Image.open(C+f'{nom}/{nom}_diffuse.png').convert('RGB').resize((S,S),Image.LANCZOS))/255.
    ao=np.asarray(Image.open(C+f'{nom}/{nom}_ao.png').convert('L').resize((S,S),Image.LANCZOS))/255.
    L=d.mean(2);P=pantalon(nom,S);rs=np.random.RandomState(3)
    tr=(rs.rand(S,S)-.5)*.05+.02*np.sin(np.arange(S)*2.4)[None]+.02*np.sin(np.arange(S)*2.4)[:,None]
    a=(.45+.55*ao)[...,None]
    top=rgb(haut)*(1+tr[...,None])*a if haut else d*a
    if bas:
        m=np.median(L[P&(L>.1)]);pant=rgb(bas)*np.clip(1+(L-m)*.9+tr,.5,1.6)[...,None]*a
    else: pant=d*a
    Image.fromarray((np.clip(np.where(P[...,None],pant,top),0,1)*255).astype('uint8')).save(T+sortie+'.png');return T+sortie+'.png'
def redim(src,nom,S,teinte=None,gain=1.):
    im=Image.open(src);im=im.convert('RGBA' if im.mode in('RGBA','LA','P') else 'RGB').resize((S,S),Image.LANCZOS)
    if teinte:
        a=np.asarray(im).astype(float)/255;L=a[...,:3].mean(2);m=np.average(L,weights=a[...,3]+1e-6) if a.shape[2]==4 else L.mean()
        m=m if m>.02 else 1;L=np.clip(L/m,.25,1.45);L=np.where(a[...,3]>.35,L,1) if a.shape[2]==4 else L;a=a.copy();a[...,:3]=np.clip(rgb(teinte)*(gain*L)[...,None],0,1);im=Image.fromarray((a*255).astype('uint8'))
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
    p=s['peau'];poser_mat(objs['corps'],mat('peau_'+p,redim(D+f'skins/textures/{p}.png',p,1024),rug=.62))
    poser_mat(objs['eyes'],mat('yeux_'+s['yeux'],redim(D+f'eyes/materials/{s["yeux"]}_eye.png','oeil_'+s['yeux'],256),rug=.15))
    sc=s['sourcils'];poser_mat(objs['eyebrows'],mat(f'{sc}_{s["poil"]}',redim(D+f'eyebrows/{sc}/{sc}.png',f'{sc}_{s["poil"][1:]}',256,s['poil'],.6),alpha=True,rug=.8))
    poser_mat(objs['eyelashes'],mat('cils',redim(D+'eyelashes/eyelashes01/eyelashes01.png','cils',256),alpha=True))
    c=s['coupe'];nn=D+f'hair/{c}/{c}_normal.png';hd=[l.split(None,1)[1].strip() for l in open(D+f'hair/{c}/{c}.mhmat') if l.startswith('diffuseTexture')][0]
    poser_mat(objs['hair'],mat(f'{c}_{s["poil"]}',redim(os.path.normpath(D+f'hair/{c}/'+hd),f'{c}_{s["poil"][1:]}',512,s['poil']),redim(nn,c+'_n',512) if os.path.exists(nn) else None,alpha=True,rug=.55))
    a=s['habit'];poser_mat(objs['habit'],mat('habit_'+s['tenue'],tex_habit(a,s['haut'],s['bas'],'habit_'+s['tenue']),redim(C+f'{a}/{a}_normal.png',a+'_n',1024),rug=.88,double=True))
    a=s['chaussures'];poser_mat(objs['chaussures'],mat(a,redim(C+f'{a}/{a}_diffuse.png',a,512),rug=.5))
    return rig,objs
def tete(rig,n):return rig.matrix_world@rig.data.bones[n].head_local
def uniforme(nom,rig,objs,chef,feminin=False):
    noir=mat('nylon',tissu('nylon','#15171c'),rug=.7);marine=mat('gilet',tissu('gilet','#1a2442'),rug=.85);cuir=mat('cuir',couleur='#0c0d10',rug=.35);arg=mat('argent',couleur='#d9dce2',rug=.3,metal=.9)
    drap=mat('drap',tissu('drap','#111a38',g=.06),rug=.9);ciel=mat('ciel',couleur='#7fb3e2',rug=.8);grand=mat('marque_dos',etiquette('marque_dos','GENDARMERIE','#1a2442','#f4f6fa'),rug=.6)
    ep=tete(rig,'upperarm_l');cou=tete(rig,'neck_01');bassin=tete(rig,'pelvis');xs=abs(ep.x);habit=objs['habit'];tc=arbre([habit])
    # gilet : découpé dans la chemise puis épaissi
    bm=bmesh.new();bm.from_mesh(habit.data);u=bm.loops.layers.uv.active
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if sum(l[u].uv.y for l in f.loops)/len(f.loops)<.58],context='FACES')
    zb=bassin.z+.075
    def coupe(co,no):bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=co,plane_no=no,clear_outer=True)
    coupe((0,0,zb),(0,0,-1));coupe((0,0,cou.z-.012),(0,0,1))
    for s in (1,-1):coupe((s*(xs-.016),0,ep.z),(s,0,.16))
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.004)
    bm.normal_update()
    for _ in range(3):bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update();dep={v:v.normal.copy() for v in bm.verts}
    for _ in range(6):dep={v:(nn+sum((dep[e.other_vert(v)] for e in v.link_edges),Vector())).normalized() for v,nn in dep.items()}
    for _ in range(4):   # lisse aussi le bord découpé
        np_={v:(v.co*2+sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),Vector()))/4 for v in bm.verts if sum(e.is_boundary for e in v.link_edges)==2}
        for v,q in np_.items():v.co=q
    for v,nn in dep.items():v.co+=nn*.026
    bm.normal_update();uvboite(bm)
    g=objet(nom+'_gilet',bm,marine)
    for vg in habit.vertex_groups:g.vertex_groups.new(name=vg.name)
    g.data.materials.clear();g.data.materials.append(marine)
    for p in g.data.polygons:p.material_index=0
    so=g.modifiers.new('ep','SOLIDIFY');so.thickness=.02;so.offset=-1
    bpy.context.view_layer.objects.active=g;bpy.ops.object.select_all(action='DESELECT');g.select_set(True);bpy.ops.object.modifier_apply(modifier='ep')
    while len(g.data.uv_layers)>1:g.data.uv_layers.remove(g.data.uv_layers[0] if g.data.uv_layers[0].name!=g.data.uv_layers.active.name else g.data.uv_layers[-1])
    attacher(g,rig);tg=arbre([g]);H=ep.z-zb
    decal(nom+'_dos',tg,(0,0,zb+H*.72),(0,1,0),.33,.076,grand,rig,'spine_03');decal(nom+'_poitrine',tg,(.075,0,zb+H*.70),(0,-1,0),.15,.036,grand,rig,'spine_03')
    def surface(t,x,z,d):
        h=t.ray_cast(Vector((x,d*.6,z)),Vector((0,-d,0)),1.2);return h[0] or Vector((x,d*.15,z))
    for x in (-.115,-.035,.045,.12):                      # porte-chargeurs et pochettes
        p=surface(tg,x,zb+H*.27,-1);bloc(nom+'_poche',(.066,.034,.105),p+Vector((0,-.010,0)),(p.x*.9,-.3,0),marine,rig,'spine_02');bloc(nom+'_rabat',(.07,.038,.032),p+Vector((0,-.012,.044)),(p.x*.9,-.3,0),noir,rig,'spine_02',b=.004)
    p=surface(tg,-.10,zb+H*.70,-1);bloc(nom+'_radio',(.052,.032,.10),p+Vector((0,-.012,0)),(-.1,-1,0),noir,rig,'spine_03')
    an=[Vector((p.x-.015+.0045*math.cos(a),p.y-.012+.0045*math.sin(a),p.z+.045)) for a in np.linspace(0,2*math.pi,8,endpoint=False)];o=loft(nom+'_antenne',[an,[q+Vector((0,0,.09)) for q in an]],noir);lier(o,rig,'spine_03')
    # ceinturon et accessoires
    zc=bassin.z+.045;tb=arbre([habit]);R=anneau(tb,zc,marge=.007,cy=bassin.y);R2=anneau(tb,zc,marge=.019,cy=bassin.y);h=Vector((0,0,.024))
    o=loft(nom+'_ceinturon',[[p-h for p in R],[p-h*.9 for p in R2],[p+h*.9 for p in R2],[p+h for p in R]],cuir,ferme_haut=False);lier(o,rig,'pelvis')
    def cote(a,d):
        i=int(round(a/360*48))%48;p=R2[i];n=(p-Vector((0,bassin.y,zc)));n.z=0;return p+n.normalized()*d,n
    p,n=cote(270,.006);bloc(nom+'_boucle',(.05,.012,.045),p,n,arg,rig,'pelvis',b=.004)
    p,n=cote(188,.022);bloc(nom+'_etui',(.062,.045,.17),p+Vector((0,0,-.055)),n,noir,rig,'pelvis',b=.012);bloc(nom+'_crosse',(.03,.055,.06),p+Vector((0,.012,.05)),n,cuir,rig,'pelvis',b=.01)
    for a,d in ((235,(.05,.03,.075)),(305,(.05,.03,.075)),(350,(.045,.04,.12)),(55,(.075,.035,.075)),(125,(.06,.035,.09))):
        p,n=cote(a,.014);bloc(nom+'_etui2',d,p+Vector((0,0,-.012)),n,noir,rig,'pelvis',b=.008)
    # coiffure
    crane=arbre([objs['corps']]);tm=max(v.co.z for v in objs['corps'].data.vertices);cy=tete(rig,'head').y
    ys=[v.co.y for v in objs['corps'].data.vertices if v.co.z>tm-.09];cy=(min(ys)+max(ys))/2
    zf=tm-(.072 if chef else .062);base=anneau(crane,zf,marge=.012,cy=cy)
    inc=lambda p,k:Vector((p.x,p.y,p.z+(p.y-cy)*k))
    if chef:
        ech=lambda k,dz,K=-.10:[inc(Vector((p.x*k,cy+(p.y-cy)*k,zf+dz)),K) for p in base]
        o=loft(nom+'_kepi',[ech(.985,-.004),ech(1.0,0),ech(1.01,.03),ech(.995,.075),ech(.975,.098),ech(.955,.104),ech(.90,.103),ech(.5,.098)],drap,k=10);lier(o,rig,'head')
        for dz,e in ((.002,.0065),(.0105,.006)):
            o=loft(nom+'_galon',[ech(1.0+.012,dz),ech(1.026,dz+.001),ech(1.026,dz+e),ech(1.012,dz+e+.001)],arg,ferme_haut=False);lier(o,rig,'head')
        o=loft(nom+'_passepoil',[ech(.985,.0955),ech(.992,.098),ech(.985,.1015)],ciel,ferme_haut=False);lier(o,rig,'head')
        V=[];n=20                                       # visière
        ra=max(abs(p.x) for p in base);fr=min(p.y for p in base)
        def vis(t,e,z):
            a=math.pi*(1.12+.76*t);r=Vector((math.cos(a)*ra*1.0,cy+math.sin(a)*(cy-fr)*1.0,0));pr=math.sin(math.pi*t)**.7
            q=Vector((r.x*(1+.02*e),r.y-e*.058*pr,zf-.10*(r.y-cy)*0-e*.030*pr+z));return inc(q,-.10)
        bm=bmesh.new()
        def nappe(z,inv):
            G=[[bm.verts.new(vis(i/n,j/4,z)) for j in range(5)] for i in range(n+1)]
            for i in range(n):
                for j in range(4):
                    f=(G[i][j],G[i+1][j],G[i+1][j+1],G[i][j+1]);bm.faces.new(f if inv else f[::-1])
            return G
        A=nappe(.004,False);B=nappe(0,True)
        for i in range(n):bm.faces.new((A[i][4],A[i+1][4],B[i+1][4],B[i][4]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);uvboite(bm);vv=mat('visiere',couleur='#07080b',rug=.12);vv.use_backface_culling=False;o=objet(nom+'_visiere',bm,vv);lier(o,rig,'head')
        p=min(ech(1.0,.055),key=lambda q:q.y);bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=14,v_segments=8,radius=.011);bmesh.ops.scale(bm,vec=(1,.45,1),verts=bm.verts);bmesh.ops.translate(bm,vec=p,verts=bm.verts);uvboite(bm);o=objet(nom+'_insigne',bm,arg);lier(o,rig,'head')
        bm=bmesh.new();bmesh.ops.create_cone(bm,segments=10,radius1=.009,radius2=.001,depth=.018);bmesh.ops.scale(bm,vec=(1,.45,1),verts=bm.verts);bmesh.ops.translate(bm,vec=p+Vector((0,0,.015)),verts=bm.verts);uvboite(bm);o=objet(nom+'_flamme',bm,arg);lier(o,rig,'head')
    else: # calot (bonnet de police)
        L=max(p.y for p in base)-cy
        def ann(kx,ky,dz):return [Vector((p.x*kx,cy+(p.y-cy)*ky,zf+dz+(-.12)*(p.y-cy))) for p in base]
        o=loft(nom+'_calot',[ann(.99,.99,-.004),ann(1.02,1.02,0),ann(1.03,1.03,.03),ann(.90,1.05,.066),ann(.50,1.05,.092),ann(.12,1.02,.101)],drap);lier(o,rig,'head')
        o=loft(nom+'_lisere',[ann(1.025,1.025,.026),ann(1.045,1.045,.028),ann(1.045,1.045,.033),ann(1.025,1.03,.035)],ciel,ferme_haut=False);lier(o,rig,'head')
        q=min(ann(1.04,1.04,.014),key=lambda q:q.y);bloc(nom+'_insigne',(.018,.006,.018),q+Vector((.03,.004,0)),(.3,-1,0),arg,rig,'head',b=.002)
    # cheveux : on retire ce qui dépasserait du couvre-chef
    bm=bmesh.new();bm.from_mesh(objs['hair'].data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>zf+.012-(v.co.y-cy)*.11],context='VERTS');bm.to_mesh(objs['hair'].data);bm.free()
    for v in objs['hair'].data.vertices:   # les plaque sous le bandeau
        if v.co.z>zf-.035:
            c=Vector((0,cy,v.co.z));d=v.co-c;m=min(1,(.985*min(base,key=lambda p:(Vector((p.x,p.y-cy)).normalized()-Vector((d.x,d.y)).normalized()).length).xy.__sub__(Vector((0,cy))).length)/max(d.length,1e-6));v.co=c+d*m
def fusion(nom,rig):
    """une seule maille par personnage"""
    bpy.ops.object.select_all(action='DESELECT');L=[o for o in bpy.data.objects if o.parent==rig and o.type=='MESH']
    for o in L:
        o.select_set(True)
        for i,uv in enumerate(o.data.uv_layers):uv.name='UVMap' if i==0 else 'x%d'%i
        while len(o.data.uv_layers)>1:o.data.uv_layers.remove(o.data.uv_layers[-1])
    bpy.context.view_layer.objects.active=L[0];bpy.ops.object.join();o=bpy.context.object;o.name=nom+'_maille';o.data.name=nom
    print(nom,len(o.data.vertices),'sommets',len(o.data.materials),'matériaux',sum(len(p.vertices)-2 for p in o.data.polygons),'triangles');return o
UNI=dict(habit='male_casualsuit06',tenue='gendarme',haut='#83b4de',bas='#1a2344',chaussures='shoes03')
def M(g,age,mu,we,he,af=0,ca=1,asi=0):return dict(gender=g,age=age,muscle=mu,weight=we,height=he,proportions=.65,race=dict(african=af,caucasian=ca,asian=asi))
SPECS={
 'chef':dict(UNI,macro=M(1,.58,.68,.5,.56),peau='middleage_lightskinned_male_diffuse2',yeux='brown',sourcils='eyebrow001',coupe='short02',poil='#4a3526',traits=[('chin/chin-width-incr',.4),('nose/nose-hump-incr',.3)]),
 'collegue_d':dict(UNI,macro=M(1,.5,.72,.5,.53,af=1,ca=0),peau='young_darkskinned_male_diffuse',yeux='brown',sourcils='eyebrow008',coupe='short01',poil='#17120f',traits=[('head/head-oval',.4)]),
 'collegue_g':dict(UNI,macro=M(0,.5,.6,.48,.55),peau='young_lightskinned_female_diffuse2',yeux='blue',sourcils='eyebrow006',coupe='ponytail01',poil='#b98a4e',traits=[('head/head-oval',.3)]),
 'immeuble':dict(habit='male_casualsuit02',tenue='hugo',haut='#d2622f',bas='#4a5b73',chaussures='shoes05',macro=M(1,.45,.5,.45,.52,af=.35,ca=.65),peau='young_lightskinned_male_diffuse3',yeux='brown',sourcils='eyebrow001',coupe='short01',poil='#211a18',traits=[('nose/nose-width1-incr',.3)]),
 'place':dict(habit='female_casualsuit01',tenue='lea',haut='#2f8f83',bas='#31405f',chaussures='shoes06',macro=M(0,.47,.5,.46,.5),peau='young_lightskinned_female_diffuse',yeux='green',sourcils='eyebrow006',coupe='long01',poil='#6d3f25'),
 'conducteur':dict(habit='male_casualsuit05',tenue='conducteur',haut=None,bas=None,chaussures='shoes01',macro=M(1,.62,.5,.58,.5),peau='middleage_lightskinned_male_diffuse',yeux='blue',sourcils='eyebrow009',coupe='short04',poil='#4a3324',traits=[('head/head-square',.4)]),
 'passager':dict(habit='male_casualsuit04',tenue='passager',haut='#dca92e',bas='#39424f',chaussures='shoes05',macro=M(1,.5,.55,.5,.5,af=.6,ca=.4),peau='young_darkskinned_male_diffuse',yeux='brown',sourcils='eyebrow012',coupe='afro01',poil='#1d1715'),
}
if __name__=='__main__':
    noms=[a for a in sys.argv[1:] if a in SPECS] or list(SPECS);print(os.listdir(D+'eyes/materials')[:30])
    n=noms[0];T_=T
    rig,ob=humain(n,SPECS[n])
    if SPECS[n]['tenue']=='gendarme':uniforme(n,rig,ob,n=='chef')
    o=fusion(n,rig);bpy.ops.wm.save_as_mainfile(filepath=f'{SORTIE}{n}.blend')
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);rig.select_set(True)
    p=f'{SORTIE}{n}.glb'
    bpy.ops.export_scene.gltf(filepath=p,export_format='GLB',use_selection=True,export_animations=False,export_morph=False,export_image_format='WEBP',export_image_quality=82,export_yup=True,export_skins=True,export_influence_nb=4)
    print(n,os.path.getsize(p)//1024,'Ko')
