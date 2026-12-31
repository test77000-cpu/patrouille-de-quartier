"""Uniforme de gendarmerie : calot, polo, gilet à sangles, ceinturon garni, poches cargo, écussons."""
from PIL import Image, ImageDraw
from mathutils.kdtree import KDTree
import numpy as np, math, bmesh, bpy
from mathutils import Vector, Matrix
import __main__ as P                       # outils communs du programme principal (personnages.py ou meshy_1_texture.py)
V=Vector
def grenade(d,x,y,r,c):
    """grenade enflammée stylisée : une boule et une gerbe de flammes"""
    d.ellipse((x-r,y-r,x+r,y+r),fill=c)
    t=lambda a,l:(x+math.sin(math.radians(a))*r*l,y-math.cos(math.radians(a))*r*l)
    d.polygon([t(-38,.95),t(-58,1.9),t(-46,2.75),t(-33,2.1),t(-22,3.25),t(-10,2.3),t(0,3.7),t(10,2.3),t(22,3.25),t(33,2.1),t(46,2.75),t(58,1.9),t(38,.95)],fill=c)
def dessin(nom,w,h,f,mode='RGBA',fond=(0,0,0,0)):
    im=Image.new(mode,(w*4,h*4),fond);f(ImageDraw.Draw(im));im.resize((w,h),Image.LANCZOS).save(P.T+nom+'.png');return P.T+nom+'.png'
def badge_rond(d):
    d.ellipse((8,8,504,504),fill='#0b0f1c');d.ellipse((34,34,478,478),fill='#d9c27a');d.ellipse((50,50,462,462),fill='#16356f');d.ellipse((96,96,416,416),outline='#e9edf5',width=9);grenade(d,256,318,54,'#f0f2f6')
def badge_ecu(d):
    e=lambda k:[(256+(x-256)*k,300+(y-300)*k) for x,y in ((60,30),(452,30),(470,320),(400,480),(256,590),(112,480),(42,320))]
    d.polygon(e(1),fill='#0b0f1c');d.polygon(e(.9),fill='#d9c27a');d.polygon(e(.85),fill='#0f1c3c')
    for x,c in ((142,'#2b5fc0'),(218,'#f4f6fa'),(294,'#d5303a')):d.polygon([(x,140),(x+76,140),(x+76,430 if x>250 else 500),(x+(38 if x==218 else 0 if x>250 else 76),520),(x,500 if x>200 else 430)],fill=c)
    d.rectangle((100,72,412,112),fill='#e9edf5')
def bande_nom(nom,h):
    P.etiquette(nom,'GENDARMERIE','#141b33','#f4f6fa',512,h);im=Image.open(P.T+nom+'.png');d=ImageDraw.Draw(im);d.rounded_rectangle((5,5,506,h-6),10,outline='#5a6480',width=4);im.save(P.T+nom+'.png');return P.T+nom+'.png'
def velcro():
    rs=np.random.RandomState(5);a=P.rgb('#1b2236')*(1+(rs.rand(128,128)-.5)[...,None]*.9);Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(P.T+'velcro.png');return P.T+'velcro.png'
def meches(c):
    y,x=np.mgrid[0:128,0:128]/128;a=P.rgb(c)*(1+.24*np.sin(2*math.pi*(x*9+1.1*np.sin(y*5)))+.12*np.sin(2*math.pi*x*23))[...,None];Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).save(P.T+'chignon.png');return P.T+'chignon.png'
def poids(o,src,rig):
    """recopie les poids d'articulation du sommet le plus proche de src"""
    vs=src.data.vertices;k=KDTree(len(vs))
    for v in vs:k.insert(v.co,v.index)
    k.balance();noms={g.index:g.name for g in src.vertex_groups}
    for v in o.data.vertices:
        S={}
        for _,i,d in k.find_n(v.co,3):
            for g in vs[i].groups:S[noms[g.group]]=S.get(noms[g.group],0)+g.weight/(d+.004)
        t=sum(S.values()) or 1
        for n,w in S.items():(o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([v.index],w/t,'REPLACE')
    P.attacher(o,rig)
def coque(nom,t,F,e,m,N=10,M=6,coin=.0,r=.25,uv=None,portee=.7,fond=.004):
    """pièce d'épaisseur e plaquée sur la surface t ; F(u,v) donne le point visé et la direction vers l'extérieur"""
    bm=bmesh.new();l=bm.loops.layers.uv.verify();G={};B={}
    for i in range(N+1):
        for j in range(M+1):
            u,v=i/N,j/M;k=1-coin*max(0,(abs(2*u-1)-(1-r))/r)**2;p,d=F(u,.5+(v-.5)*k);d=d.normalized();h=t.ray_cast(p+d*portee*.5,-d,portee)
            q=h[0] or t.find_nearest(p)[0];G[i,j]=bm.verts.new(q+d*e)
            if i in(0,N) or j in(0,M):B[i,j]=bm.verts.new(q-d*fond)
    def f(vs,uvs):
        a=bm.faces.new(vs)
        for lo,c in zip(a.loops,uvs):lo[l].uv=c
    s=uv or (1,1)
    for i in range(N):
        for j in range(M):
            c=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)];f([G[x] for x in c],[(a/N*s[0],b/M*s[1]) for a,b in c])
    bord=[(i,0) for i in range(N)]+[(N,j) for j in range(M)]+[(i,M) for i in range(N,0,-1)]+[(0,j) for j in range(M,0,-1)]
    if e>.003:
        for a,b in zip(bord,bord[1:]+bord[:1]):f((B[a],B[b],G[b],G[a]),[(x[0]/N*s[0],x[1]/M*s[1]) for x in (a,b,b,a)])
    else:
        for b in B.values():bm.verts.remove(b)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    p,d=F(.5,.5);mi=G[N//2,M//2]
    if mi.link_faces[0].normal.dot(d)<0:bmesh.ops.reverse_faces(bm,faces=bm.faces)
    o=P.objet(nom,bm,m)
    if e>.003:                              # arêtes nettes entre le dessus et la tranche
        o.data.set_sharp_from_angle(angle=.9)
    return o
def plan(c,d,l,h,haut=V((0,0,1))):
    d=V(d).normalized();y=(haut-d*haut.dot(d)).normalized();x=y.cross(d);c=V(c);return lambda u,v:(c+x*(u-.5)*l+y*(v-.5)*h,d)
def tube(nom,pts,r,m,ferme=False,n=6):
    bm=bmesh.new();bm.loops.layers.uv.verify();L=len(pts);R=[]
    for i,p in enumerate(pts):
        a=pts[(i-1)%L] if ferme or i else p;b=pts[(i+1)%L] if ferme or i<L-1 else p;t=(b-a).normalized();x=t.cross(V((.31,.2,.93))).normalized();y=t.cross(x)
        R.append([bm.verts.new(p+(x*math.cos(k*2*math.pi/n)+y*math.sin(k*2*math.pi/n))*r) for k in range(n)])
    for i in range(L if ferme else L-1):
        A,B=R[i],R[(i+1)%L];s=min(range(n),key=lambda s:sum((A[k].co-B[(k+s)%n].co).length for k in range(n))) if ferme and i==L-1 else 0
        for k in range(n):bm.faces.new((A[k],A[(k+1)%n],B[(k+1+s)%n],B[(k+s)%n]))
    if not ferme:bm.faces.new(R[0]);bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return P.objet(nom,bm,m)
def decoupe(bm,f):
    """retire la partie où f<0, en coupant les faces exactement sur le contour f=0"""
    val={v:f(v.co) for v in bm.verts}
    for e in list(bm.edges):
        a,b=e.verts;x,y=val[a],val[b]
        if x*y<0:_,n=bmesh.utils.edge_split(e,a,x/(x-y));val[n]=0
    for fa in list(bm.faces):
        z=[v for v in fa.verts if val[v]==0]
        if len(z)==2 and min(val[v] for v in fa.verts)<0<max(val[v] for v in fa.verts):
            try:bmesh.utils.face_split(fa,z[0],z[1])
            except ValueError:pass
    bmesh.ops.delete(bm,geom=[fa for fa in bm.faces if sum(val[v] for v in fa.verts)<0],context='FACES')
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
def contours(bm):
    R={v:[e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in bm.verts};R={v:x for v,x in R.items() if len(x)==2};vu=set();S=[]
    for v in R:
        if v in vu:continue
        c=[v];vu.add(v);n=R[v][0]
        while n in R and n not in vu:c.append(n);vu.add(n);n=next((x for x in R[n] if x not in vu),v)
        if len(c)>8:S.append([x.co.copy() for x in c])
    return S
def habiller(nom,rig,objs,s):
    M=P.mat;tis=P.tissu;os_=lambda n:P.tete(rig,n)
    noir=M('nylon',tis('nylon','#16181d'),rug=.62);marine=M('gilet',tis('gilet','#333849',g=.06),rug=.8);sangle=M('sangle',tis('sangle','#434959',g=.16),rug=.75);gansé=M('ganse',couleur='#1c2338',rug=.7)
    vel=M('velcro',velcro(),rug=1);plast=M('plastique',couleur='#101216',rug=.38);arg=M('argent',couleur='#d9dce2',rug=.3,metal=.9);drap=M('drap',tis('drap','#2b3148',g=.05),rug=.9);lis=M('lisere',couleur='#e4e8f0',rug=.6)
    polo=M('polo',tis('polo',s['haut'],g=.05),rug=.88,double=True);cargo=M('cargo',tis('cargo',s['bas'],g=.08),rug=.88)
    marque=M('marque',bande_nom('marque',110),rug=.6);insigne=M('insigne',dessin('insigne',96,128,lambda d:grenade(d,192,400,92,'#e6e9f0')),alpha=True,rug=.45)
    habit=objs['habit'];ep=os_('upperarm_l');cou=os_('neck_01');bas=os_('pelvis');xs=abs(ep.x);zc=bas.z+.06;pose=lambda o,src:poids(o,src,rig)
    # le polo est rentré dans le pantalon : ce qui dépasse sous le ceinturon est retiré
    bm=bmesh.new();bm.from_mesh(habit.data);u=bm.loops.layers.uv.active;haut={f for f in bm.faces if sum(l[u].uv.y for l in f.loops)/len(f.loops)>=.58}
    pt=[v.co.z for f in bm.faces if f not in haut for v in f.verts];zp=max(pt);tp=P.BVHTree.FromPolygons([v.co.copy() for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces if f not in haut])
    print('taille pantalon',round(zp,3),'ceinturon',round(zc,3));zc=min(zc,zp-.012)
    G_=[x for f in haut for x in (f,*f.edges,*f.verts)];bmesh.ops.bisect_plane(bm,geom=list(set(G_)),plane_co=(0,0,zc),plane_no=(0,0,-1),clear_outer=True)
    haut={f for f in bm.faces if sum(l[u].uv.y for l in f.loops)/len(f.loops)>=.58};vh={v for f in haut for v in f.verts}
    for v in vh:                            # resserre le bas du polo contre la taille
        if v.co.z<zc+.10:
            q,nn,_,_=tp.find_nearest(V((v.co.x,v.co.y,min(v.co.z,zp-.02))));k=min(1,(zc+.10-v.co.z)/.10)
            if q:
                g=V((q.x-v.co.x,q.y-v.co.y,0));v.co+=g*k*.8
    if s.get('bottes'):                     # pantalon blousé sur les bottes
        for sg in (1,-1):
            L=[v for v in bm.verts if v.co.x*sg>0 and v.co.z<.30 and v not in vh];b=[v for v in L if .14<v.co.z<.26];cx=sum(v.co.x for v in b)/len(b);cy=sum(v.co.y for v in b)/len(b)
            for v in L:
                z=v.co.z;k=1.0+.10*math.exp(-((z-.215)/.03)**2) if z>.19 else 1.04-.55*min(1,(.19-z)/.045)
                v.co.x=cx+(v.co.x-cx)*k;v.co.y=cy+(v.co.y-cy)*k
                if z<.145:v.co.z=.145+(z-.145)*.05
    bm.normal_update();bm.to_mesh(habit.data);bm.free();th=P.arbre([habit]);tc=P.arbre([objs['corps']])
    # ---- gilet : taillé dans le polo, échancré au cou et aux bras, puis épaissi ----
    zb=zc+.072;H=ep.z-zb;bm=bmesh.new();bm.from_mesh(habit.data);u=bm.loops.layers.uv.active
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if sum(l[u].uv.y for l in f.loops)/len(f.loops)<.58],context='FACES');bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.004)
    def coupe(co,no):bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=co,plane_no=no,clear_outer=True)
    coupe((0,0,zb),(0,0,-1))
    for sg in (1,-1):coupe((sg*(xs-.012),0,ep.z),(sg,0,.16))
    bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>.03],cuts=1,use_grid_fill=True);bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    ym=cou.y;larg=xs*.47                    # demi-encolure
    def encolure(p):
        pr=.118 if p.y<ym else .052;return math.hypot(p.x/larg,(p.z-(cou.z+.012))/pr)-1 if p.z<cou.z+.012 else abs(p.x)/larg-1
    def emmanchure(p):
        c=xs*1.13;x=abs(p.x);z0=ep.z-.045
        return math.hypot((x-c)/(xs*.36),(p.z-z0)/.115)-1 if p.z<z0 else (c-xs*.36)-x
    decoupe(bm,lambda p:encolure(p)*.1);decoupe(bm,lambda p:emmanchure(p)*.1)
    ile=[];vu=set()                         # ne garde que le plus grand morceau
    for v in bm.verts:
        if v in vu:continue
        c=[v];vu.add(v)
        for w in c:
            for e in w.link_edges:
                o=e.other_vert(w)
                if o not in vu:vu.add(o);c.append(o)
        ile.append(c)
    ile.sort(key=len);bmesh.ops.delete(bm,geom=[v for c in ile[:-1] for v in c],context='VERTS');bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0025)
    for _ in range(4):bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update();dep={v:v.normal.copy() for v in bm.verts}
    for _ in range(6):dep={v:(nn+sum((dep[e.other_vert(v)] for e in v.link_edges),V())).normalized() for v,nn in dep.items()}
    for _ in range(5):
        n_={v:(v.co*2+sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),V()))/4 for v in bm.verts if sum(e.is_boundary for e in v.link_edges)==2}
        for v,q in n_.items():v.co=q
    for v,nn in dep.items():v.co+=nn*.026
    bm.normal_update();P.uvboite(bm);bords=contours(bm);print('contours du gilet',[len(b) for b in bords])
    g=P.objet(nom+'_gilet',bm,marine)
    for vg in habit.vertex_groups:g.vertex_groups.new(name=vg.name)
    g.data.materials.clear();g.data.materials.append(marine)
    for p in g.data.polygons:p.material_index=0
    so=g.modifiers.new('ep','SOLIDIFY');so.thickness=.022;so.offset=-1
    bpy.context.view_layer.objects.active=g;bpy.ops.object.select_all(action='DESELECT');g.select_set(True);bpy.ops.object.modifier_apply(modifier='ep')
    while len(g.data.uv_layers)>1:g.data.uv_layers.remove(next(l for l in g.data.uv_layers if l.name!=g.data.uv_layers.active.name))
    P.attacher(g,rig);tg=P.arbre([g]);n=nom+'_'
    for i,b in enumerate(bords):pose(tube(n+'ganse%d'%i,b,.0048,gansé,True),g)
    # sangles latérales : deux rangs, velours au milieu, pattes arrondies de chaque côté
    yc=bas.y
    def tour(a0,a1,z0,z1):return lambda u,v:(V((0,yc,z0+(z1-z0)*v)),V((math.cos(math.radians(a0+(a1-a0)*u)),math.sin(math.radians(a0+(a1-a0)*u)),0)))
    for z in (.022,.080):
        z0,z1=zb+z,zb+z+.043
        pose(coque(n+'velours',tg,tour(246,294,z0+.004,z1-.004),.0045,vel,N=10,M=2,uv=(3,1),portee=.9),g)
        for a0,a1 in ((150,248),(292,390)):pose(coque(n+'patte',tg,tour(a0,a1,z0,z1),.010,sangle,N=16,M=4,coin=.32,r=.10,uv=(6,1.2),portee=.9),g)
        for a0,a1 in ((122,151),(29,58)):pose(coque(n+'patte',tg,tour(min(a0,a1),max(a0,a1),z0,z1),.008,sangle,N=6,M=4,coin=.3,r=.25,uv=(2,1.2),portee=.9),g)
    # épaulières
    xe=(larg+xs*.77)/2;le=xs*.77-larg
    for sg in (1,-1):
        c=V((sg*xe,ym+.005,ep.z-.045))
        def arc(b0,b1,k):return lambda u,v:(c+V((sg*(v-.5)*le*k,0,0)),V((0,-math.cos(math.radians(b0+(b1-b0)*u)),math.sin(math.radians(b0+(b1-b0)*u)))))
        pose(coque(n+'epaule',tg,arc(38,140,1.12),.011,sangle,N=14,M=4,coin=.22,r=.12,uv=(4,1.5)),g);pose(coque(n+'epaule_v',tg,arc(8,42,.72),.005,vel,N=6,M=3,uv=(1,1)),g)
    # marquages
    zn=zb+H*.66;pose(coque(n+'poitrine',tg,plan((-xs*.40,yc,zn),(0,-1,0),.140,.034),.0045,marque,N=8,M=2),g)
    pose(coque(n+'grenade',tg,plan((-xs*.40,yc,zn+.040),(0,-1,0),.030,.040),.002,insigne,N=3,M=3),g)
    pose(coque(n+'dos',tg,plan((0,yc,zb+H*.72),(0,1,0),min(.27,xs*1.42),min(.062,xs*.33)),.0055,marque,N=12,M=3),g)
    # ---- col, patte de boutonnage et écussons du polo ----
    zk=cou.z+.028;R=P.anneau(tc,zk,n=48,r0=.2,marge=.007,cy=cou.y+.008);cc=V((0,cou.y+.008,0));bm=bmesh.new();G=[];K=5;nb=40
    for i in range(nb+1):
        t=i/nb;a=math.radians(-90+5+(360-10)*t);f=(1+math.cos(a+math.pi/2))/2       # f=1 devant, 0 derrière
        p=R[int(round((a%(2*math.pi))/(2*math.pi)*48))%48]-cc;p=V((p.x,p.y,0));d=p.normalized();po=max(0,1-min(t,1-t)/.13);z=zk+.013-.028*f**2
        L=[p+V((0,0,z-.050)),p+d*.002+V((0,0,z)),p+d*.008+V((0,0,z+.003)),p+d*(.018-.005*f)+V((0,0,z-.012)),p+d*(.031-.011*f)+V((0,0,z-.034-.024*po))]
        for k in (3,4):                     # ne traverse ni le polo ni le gilet
            q=L[k]+cc
            for tr,mg in ((th,.004),(tg,.003)):
                h=tr.ray_cast(q+V((0,0,.12)),V((0,0,-1)),.17)
                if h[0] and h[0].z+mg>q.z:q.z=h[0].z+mg
            L[k]=q-cc
        G.append([bm.verts.new(q+cc) for q in L])
    for A,B in zip(G,G[1:]):
        for k in range(K-1):bm.faces.new((A[k],B[k],B[k+1],A[k+1]))
    bm.normal_update();P.uvboite(bm,10);o=P.objet(n+'col',bm,polo);so=o.modifiers.new('e','SOLIDIFY');so.thickness=.0035;bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier='e');pose(o,habit)
    for sg,m,l,h in ((1,M('ecu',dessin('ecu',128,152,badge_ecu),alpha=True,rug=.7),.062,.074),(-1,M('rond',dessin('rond',128,128,badge_rond),alpha=True,rug=.7),.066,.066)):
        a=os_('upperarm_l' if sg>0 else 'upperarm_r');b=os_('lowerarm_l' if sg>0 else 'lowerarm_r');d=(b-a).normalized();e=V((sg,0,0));e=(e-d*e.dot(d)).normalized();pose(coque(n+'ecusson',th,plan(a.lerp(b,.34),e,l,h,-d),.003,m,N=8,M=8,portee=.4),habit)
    # ---- ceinturon ----
    tb=P.arbre([habit]);R=P.anneau(tb,zc,marge=.005,cy=bas.y);R2=P.anneau(tb,zc,marge=.015,cy=bas.y);h=V((0,0,.023));pel=lambda o:P.lier(o,rig,'pelvis')
    pel(P.loft(n+'ceinturon',[[p-h for p in R],[p-h*.9 for p in R2],[p+h*.9 for p in R2],[p+h for p in R]],noir,ferme_haut=False))
    def cote(a,d):
        x=a/360*48;i=int(x)%48;p=R2[i].lerp(R2[(i+1)%48],x-int(x));q=p-V((0,bas.y,zc));q.z=0;return p+q.normalized()*d,q.normalized()
    def boite(nm,dim,p,nn,m,b=.006):return P.bloc(n+nm,dim,p,nn,m,rig,'pelvis',b=b)
    p,q=cote(270,.004);boite('boucle',(.040,.012,.048),p,q,plast,.004)
    for sg in (1,-1):boite('boucle',(.016,.011,.054),p+V((sg*.031,.002,0)),q,plast,.004);boite('boucle',(.008,.012,.05),p+V((sg*.052,.004,0)),q,noir,.003)
    def pochette(a,l,e,ht,dz=-.014):
        p,q=cote(a,e/2);boite('pochette',(l,e,ht),p+V((0,0,dz)),q,noir,.007);boite('rabat',(l+.005,e+.005,ht*.42),p+q*.003+V((0,0,dz+ht*.31)),q,plast,.007)
        bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=8,v_segments=5,radius=.0052);bmesh.ops.translate(bm,vec=p+q*(e/2+.005)+V((0,0,dz+ht*.18)),verts=bm.verts);P.uvboite(bm);pel(P.objet(n+'pression',bm,arg))
    for a in (226,314):pochette(a,.050,.032,.085)
    for a,l in ((62,.058),(118,.066)):pochette(a,l,.032,.076)
    p,q=cote(345,.014);boite('radio',(.046,.036,.115),p+V((0,0,-.018)),q,noir,.007);boite('radio2',(.040,.028,.05),p+V((0,0,.055)),q,plast,.006);pel(tube(n+'antenne',[p+V((0,-.010,.07)),p+V((0,-.010,.10)),p+V((0,-.010,.165))],.0045,plast,n=8))
    # étui du pistolet, effilé vers le bas, et crosse inclinée
    p,q=cote(192,.017);t=V((0,0,1)).cross(q)
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=(.066,.036,.185),verts=bm.verts)
    for v in bm.verts:
        if v.co.z<0:v.co.x=v.co.x*.62+.006;v.co.y*=.75
    bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.009,segments=2,affect='EDGES',profile=.6);ma=Matrix((t,q,V((0,0,1)))).transposed().to_4x4();ma.translation=p+V((0,0,-.066));bmesh.ops.transform(bm,matrix=ma,verts=bm.verts);bm.normal_update();P.uvboite(bm);pel(P.objet(n+'etui',bm,plast))
    P.bloc(n+'crosse',(.034,.028,.085),p+V((0,.022,.045)),q,noir,rig,'pelvis',haut=V((0,.42,1)),b=.009);boite('sangle_etui',(.07,.048,.018),p+V((0,0,-.03)),q,noir,.004)
    # ---- poches cargo ----
    for c,sg in (('l',1),('r',-1)):
        a=os_('thigh_'+c);b=os_('calf_'+c);d=(b-a).normalized();e=V((sg,-.12,0));e=(e-d*e.dot(d)).normalized();ce=a.lerp(b,.60);k=(b-a).length
        pose(coque(n+'poche',tb,plan(ce,e,.135,k*.40,-d),.007,cargo,N=8,M=6,uv=(3,4),portee=.5),habit);pose(coque(n+'poche_r',tb,plan(ce-d*k*.185,e,.145,.052,-d),.012,cargo,N=8,M=3,uv=(3,1.4),portee=.5),habit)
        if not s.get('bottes'):continue
        # tige de la botte et laçage
        pied=os_('foot_'+c);mc=objs['chaussures'].data;zs=max(v.co.z for v in mc.vertices if v.co.x*sg>0);A=[]
        cu=M('cuir',couleur='#15161a',rug=.42);top=.225;z0=max(.07,zs-.055)
        ts=P.BVHTree.FromPolygons([v.co.copy() for v in mc.vertices],[list(p.vertices) for p in mc.polygons if p.center.x*sg>0])
        H=[v.co for v in mc.vertices if v.co.x*sg>0 and v.co.z>zs-.03];cx=sum(v.x for v in H)/len(H);cyy=sum(v.y for v in H)/len(H)
        ax=(os_('calf_'+c)-pied).normalized();hz=zs-.012;R0=P.anneau(ts,hz,n=24,r0=.15,marge=.016,cx=cx,cy=cyy)
        A=[P.anneau(ts,z0+(hz-z0)*i/2,n=24,r0=.15,marge=.008+.006*i,cx=cx,cy=cyy) for i in range(2)]+[R0]+[[q+ax*((top-hz)*t/ax.z)+(q-V((cx,cyy,hz)))*-.12*t for q in R0] for t in (.33,.66,1)]
        o=P.loft(n+'tige',A,cu,ferme_haut=False)
        gc=o.vertex_groups.new(name='calf_'+c);gf=o.vertex_groups.new(name='foot_'+c)
        for v in o.data.vertices:w=min(1,max(0,(v.co.z-.07)/.06));gc.add([v.index],w,'REPLACE');gf.add([v.index],1-w,'REPLACE')
        P.attacher(o,rig)
        for i in range(1,6):
            f=min(A[i],key=lambda q:q.y);P.bloc(n+'lacet',(.034,.006,.0045),f+V((0,-.001,0)),(0,-1,.2),plast,rig,'calf_'+c if i>1 else 'foot_'+c,b=.0015)
    # ---- montre au poignet gauche ----
    if s.get('montre'):
        m_=os_('hand_l');av=(m_-os_('lowerarm_l')).normalized();ct=m_-av*.018;ex=av.cross(V((0,1,0))).normalized();ey=av.cross(ex);A=[]
        r=[(tc.ray_cast(ct+(ex*math.cos(w)+ey*math.sin(w))*.09,-(ex*math.cos(w)+ey*math.sin(w)),.09)[0] or ct+(ex*math.cos(w)+ey*math.sin(w))*.028)-ct for w in np.linspace(0,2*math.pi,20,endpoint=False)]
        for dz,k in ((-.011,1.0),(-.010,1.12),(.010,1.12),(.011,1.0)):A.append([ct+av*dz+x*k for x in r])
        P.lier(P.loft(n+'bracelet',A,noir,ferme_haut=False),rig,'lowerarm_l')
        w=min(range(20),key=lambda i:-r[i].normalized().dot(ex if ex.z>0 else -ex));q=r[w].normalized();bm=bmesh.new();bmesh.ops.create_cone(bm,segments=20,radius1=.019,radius2=.017,depth=.009,cap_ends=True);bmesh.ops.transform(bm,matrix=Matrix.Translation(ct+r[w]*1.12+q*.003)@q.to_track_quat('Z','Y').to_matrix().to_4x4(),verts=bm.verts);P.uvboite(bm);P.lier(P.objet(n+'montre',bm,plast),rig,'lowerarm_l')
    # ---- calot : bandeau, soufflet pincé au sommet, liseré et rabat croisé sur le devant ----
    VC=objs['corps'].data.vertices;tm=max(v.co.z for v in VC);ys=[v.co.y for v in VC if v.co.z>tm-.09];cy=(min(ys)+max(ys))/2;zf=tm-.066;pt=lambda k:(k+.0)
    base=P.anneau(tc,zf,marge=.011,cy=cy);hc=.118;PR=[(-.004,.99,.99),(0,1.025,1.02),(.030,1.035,1.03),(.058,.93,1.045),(.076,.76,1.055),(.0765,.735,1.045),(.095,.52,1.05),(.110,.30,1.045),(.113,.20,1.035),(.106,.10,1.01),(.096,.0,.97)];PR=[(z*1.14,x,y) for z,x,y in PR]
    def an(dz,kx,ky,m=0):return [V((p.x*(kx+m),cy+(p.y-cy)*(ky+m),zf+dz-.09*(p.y-cy))) for p in base]
    def sur(a,dz,m=.012):                   # point du calot à l'angle a et à la hauteur dz
        i=next(i for i in range(len(PR)-1) if PR[i+1][0]>=dz);A,B=PR[i],PR[i+1];t=(dz-A[0])/max(1e-6,B[0]-A[0]);r=an(dz,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t,m);x=(a%360)/360*48;j=int(x)%48;return r[j].lerp(r[(j+1)%48],x-int(x))
    tet=lambda o:P.lier(o,rig,'head')
    calot=P.loft(n+'calot',[an(*x) for x in PR],drap);calot.data.set_sharp_from_angle(angle=1.0);tet(calot)
    tet(tube(n+'lisere',[sur(a,.0862,.006) for a in np.arange(0,360,7.5)],.0023,lis,True))
    tet(tube(n+'lisere2',[sur(278-72*t,.085-.080*t**1.15,.008) for t in np.linspace(0,1,16)],.0023,lis))
    tk=P.arbre([calot]);q=sur(287,.040,0);tet(coque(n+'cocarde',tk,plan(q,(.30,-1,.05),.026,.040),.0025,insigne,N=3,M=3,portee=.2))
    # ---- cheveux sous le calot ----
    ch=objs['hair'];bm=bmesh.new();bm.from_mesh(ch.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>zf+.012-(v.co.y-cy)*.09],context='VERTS')
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y<cy-.055 and abs(v.co.x)<.052],context='VERTS')
    if s.get('chignon'):
        yb=max(ys);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.y>yb+.022 or v.co.z<cou.z+.035 or (v.co.y>yb-.03 and abs(v.co.x)<.035 and v.co.z<zf-.075)],context='VERTS')
        c=V((0,yb+.018,zf-.075));cm=M('chignon',meches(s['poil']),rug=.55);b2=bmesh.new();bmesh.ops.create_uvsphere(b2,u_segments=20,v_segments=12,radius=.034,calc_uvs=True)
        for v in b2.verts:v.co*=1+.05*math.sin(math.atan2(v.co.y,v.co.x)*3+v.co.z*110)
        bmesh.ops.scale(b2,vec=(1.05,.95,.8),verts=b2.verts);bmesh.ops.rotate(b2,cent=(0,0,0),matrix=Matrix.Rotation(math.pi/2,3,'X'),verts=b2.verts);bmesh.ops.translate(b2,vec=c,verts=b2.verts);tet(P.objet(n+'chignon',b2,cm))
    bm.to_mesh(ch.data);bm.free()
    for v in ch.data.vertices:              # plaqués sous le bandeau
        if v.co.z>zf-.035:
            c=V((0,cy,v.co.z));d=v.co-c;b=min(base,key=lambda p:(V((p.x,p.y-cy)).normalized()-V((d.x,d.y)).normalized()).length);v.co=c+d*min(1,.985*V((b.x,b.y-cy)).length/max(d.length,1e-6))
