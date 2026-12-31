"""Étape 2 : pose le squelette du jeu (mêmes noms d'os que MPFB « game_engine ») sur le modèle de l'étape 1 et exporte le .glb.
python meshy_2_squelette.py chef"""
import bpy,sys,os,math,numpy as np
from mathutils import Vector,Matrix,Quaternion
from mathutils.kdtree import KDTree
NOM=sys.argv[1];ICI=os.path.dirname(os.path.abspath(__file__));S=os.path.join(ICI,'sortie','');sys.path.insert(0,ICI)
from meshy_reglages import REGLAGES;R=REGLAGES[NOM];J=R['os'];V=Vector;red=lambda p:R['redresse'](V(p))
bpy.ops.wm.open_mainfile(filepath=S+NOM+'_meshy.blend');sc=bpy.context.scene;o=bpy.data.objects[NOM+'_maille'];me=o.data
P={k:red(J[k]) for k in ('pelvis','spine_01','spine_02','spine_03','neck_01','head','sommet')}
for k in P:P[k].x=0 if k not in('head','sommet') else P[k].x
for c,s in (('D','r'),('G','l')):
    for k,p in J[c].items():P[k+'_'+s]=red(p)
# ---- doigts : mesurés à droite, reportés à gauche en ajustant la main droite retournée sur la main gauche ----
e=.26/700;brut={d:[V((-.44+x*e,J.get('origine_y',.13)-y*e,1-z*e)) for x,y,z in L] for d,L in J['doigts'].items()}
mr,ml=V(J['D']['hand']),V(J['G']['hand']);co=[v.co.copy() for v in me.vertices]
MR=[p for p in co if p.z<P['hand_r'].z and p.z>.70 and p.x<P['hand_r'].x+.075 and (p-P['hand_r']).length<.24]
ML=[p for p in co if p.z<P['hand_l'].z and p.z>.70 and p.x>P['hand_l'].x-.075 and (p-P['hand_l']).length<.24]
mir=lambda p:V((-p.x,p.y,p.z));A=np.array([mir(p) for p in MR]);K=KDTree(len(ML))
for i,p in enumerate(ML):K.insert(p,i)
K.balance();best=None
for a0 in range(-60,61,15):                 # recalage rigide, plusieurs orientations de départ
    r=np.array(Matrix.Rotation(math.radians(a0),3,'Z'));t=np.array(P['hand_l'])-r@np.array(mir(P['hand_r']))
    for _ in range(40):
        B=A@r.T+t;Q=[K.find(b) for b in B];D=np.array([q[2] for q in Q]);k=D<=np.quantile(D,.9);X=A[k];Y=np.array([q[0] for q in Q])[k];cx,cy=X.mean(0),Y.mean(0)
        u,_,vt=np.linalg.svd((X-cx).T@(Y-cy));dd=np.diag([1,1,np.linalg.det(vt.T@u.T)]);r=vt.T@dd@u.T;t=cy-r@cx
    er=float(np.mean(np.sort(D)[:int(len(D)*.9)]))
    if best is None or er<best[0]:best=(er,a0,r,t)
er,a0,r,t=best;print('main gauche : écart moyen %.1f mm (départ %d°), %d/%d points'%(er*1000,a0,len(MR),len(ML)))
for d,L in brut.items():
    for i,p in enumerate(L):
        q=red(p);n=(f'{d}_0{i+1}' if i<3 else d+'_bout');P[n+'_r']=q;P[n+'_l']=V(r@np.array(mir(q))+t)
# ---- armature ----
CH=[('Root',None,None),('pelvis','Root','spine_01'),('spine_01','pelvis','spine_02'),('spine_02','spine_01','spine_03'),('spine_03','spine_02','neck_01'),('neck_01','spine_03','head'),('head','neck_01','sommet')]
for s in 'lr':
    CH+=[(a+'_'+s,b if b=='spine_03' or b=='pelvis' else b+'_'+s,c+'_'+s) for a,b,c in (('clavicle','spine_03','upperarm'),('upperarm','clavicle','lowerarm'),('lowerarm','upperarm','hand'),('hand','lowerarm','middle_01'),('thigh','pelvis','calf'),('calf','thigh','foot'),('foot','calf','ball'),('ball','foot','orteil'))]
    for d in brut:CH+=[(f'{d}_0{i}_{s}',f'{d}_0{i-1}_{s}' if i>1 else 'hand_'+s,f'{d}_0{i+1}_{s}' if i<3 else f'{d}_bout_{s}') for i in (1,2,3)]
P['Root']=V((0,0,0));ad=bpy.data.armatures.new(NOM);rig=bpy.data.objects.new(NOM,ad);sc.collection.objects.link(rig);bpy.ops.object.select_all(action='DESELECT');bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
for n,p,f in CH:
    b=ad.edit_bones.new(n);b.head=P[n];b.tail=P[f] if f else V((0,.03,0));b.parent=ad.edit_bones[p] if p else None
    if n in('Root',):b.use_deform=False
bpy.ops.object.mode_set(mode='OBJECT')
# ---- poids : diffusion de chaleur, puis nettoyage des parties rigides ----
bpy.ops.object.select_all(action='DESELECT');o.select_set(True);rig.select_set(True);bpy.context.view_layer.objects.active=rig;bpy.ops.object.parent_set(type='ARMATURE_AUTO')
G={g.index:g.name for g in o.vertex_groups};W=[{G[g.group]:g.weight for g in v.groups if g.weight>1e-4} for v in me.vertices];print('sommets sans poids',sum(not w for w in W))
def seg(p,a,b):
    d=b-a;t=max(0,min(1,(p-a).dot(d)/d.length_squared));return (p-a-d*t).length
def lisse(x,a,b):t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
MAIN=('hand','index','middle','ring','pinky','thumb');bras=lambda n:n.startswith(('upperarm','lowerarm')+MAIN);jambe=lambda n:n.startswith(('thigh','calf','foot','ball'))
im=bpy.data.images['couleur'];TX=im.size[0];PX=np.array(im.pixels[:],dtype=np.float32).reshape(TX,TX,4)[...,:3];uv=me.uv_layers[0].data;SO=[[] for _ in W]
for f in me.polygons:                       # couleur de chaque sommet, prise un peu à l'intérieur des faces
    c=sum((uv[l].uv for l in f.loop_indices),V((0,0)))/len(f.loop_indices)
    for l,i in zip(f.loop_indices,f.vertices):q=uv[l].uv.lerp(c,.35);SO[i].append(PX[min(TX-1,int(q.y*TX)),min(TX-1,int(q.x*TX))])
clair=[float(np.median([x.max() for x in L]))>.42 or float(np.median([x[0]-x[2] for x in L]))>.07 for L in SO]   # peau et polo ; sinon gilet, étuis, montre
teint=[(lambda c:c[0]>.13 and (c[0]-c[2])/c[0]>.36 or c[0]>.45 and c[0]-c[2]>.08)(np.median(L,axis=0)) for L in SO]   # couleur de peau, claire ou foncée, même à l'ombre
peau=['etui' in R and float(np.median([x[0]-x[2] for x in L]))>.12 for L in SO]
for i,v in enumerate(me.vertices):          # les écussons sombres font partie des manches
    if abs(v.co.x)>.232 and 1.26<v.co.z<1.50:clair[i]=True
    if 'manche' in R and abs(v.co.x)>R['manche'][0] and R['manche'][1]<v.co.y<R['manche'][2] and R['manche'][3]<v.co.z<R['manche'][4]:clair[i]=True
FIXE=set();BRAS=set()
zc=J['pelvis'][2]+.03                       # hauteur du ceinturon
for i,(v,w) in enumerate(zip(me.vertices,W)):
    p=v.co;s='r' if p.x<0 else 'l';au='l' if s=='r' else 'r'
    for n in list(w):
        if n.endswith('_'+au) and (bras(n) or (jambe(n) and abs(p.x)>.03)):del w[n]
    db=min(seg(p,P['upperarm_'+s],P['lowerarm_'+s]),seg(p,P['lowerarm_'+s],P['hand_'+s])) ;dm=min(seg(p,P['hand_'+s],P['middle_01_'+s]),*[seg(p,P[f'{d}_0{k}_{s}'],P[f'{d}_0{k+1}_{s}' if k<3 else f'{d}_bout_{s}']) for d in brut for k in (1,2,3)])
    membre=(p.z<1.38 and clair[i] and db<.115 and abs(p.x)>.150) or (p.z<1.04 and db<.068 and abs(p.x)>.205+max(0,1.25-p.z)*.12) or (p.z<P['hand_'+s].z+.03 and dm<.055 and abs(p.x)>.235)
    if p.z<1.22 and abs(p.x)<(.222 if clair[i] else .243) and p.z>P['hand_'+s].z+.03:membre=False   # antenne et étuis, tout près de l'avant-bras
    if 'etui' in R and p.z<R['etui'][0]:membre=p.z>.70 and abs(p.x)>(.29 if p.z>.96 and not teint[i] else R['etui'][1]-max(0,p.z-1.05)*.5-(.012 if teint[i] else 0))   # l'avant-bras et la main sont bien détachés des étuis
    elif peau[i] and abs(p.x)>.15 and p.z<1.42:membre=True
    if membre:                              # bras : rien du tronc ni des jambes
        BRAS.add(i);ka=lisse(abs(p.x),.165,.235) if p.z>1.24 else 1
        tr=sum(x for n,x in w.items() if not bras(n));tb_=sum(x for n,x in w.items() if bras(n))
        for n in list(w):
            if not bras(n):w[n]*=1-ka
        w['upperarm_'+s if p.z>1.24 else 'lowerarm_'+s if p.z>P['hand_'+s].z else 'hand_'+s]=w.get('upperarm_'+s if p.z>1.24 else 'lowerarm_'+s if p.z>P['hand_'+s].z else 'hand_'+s,0)+tr*ka
        if not w:w['lowerarm_'+s if p.z>P['hand_'+s].z else 'hand_'+s]=1
    elif p.z<(1.50 if not clair[i] else 1.30):                          # gilet, ceinturon, étuis, jambes : rien du bras
        for n in list(w):
            if bras(n) or n.startswith('clavicle'):del w[n]
        # étuis et pochettes : suivent le bassin, pas la cuisse
        lat=abs(p.x)>.168 and p.z>.80;k=max(lisse(p.z,zc-.10,zc-.045),1 if lat and p.z>.80 else 0)
        if k>0:
            tj=sum(x for n,x in w.items() if jambe(n))*k
            for n in list(w):
                if jambe(n):w[n]*=1-k
            w['pelvis']=w.get('pelvis',0)+tj
        if (lat and p.z<1.09) or (not clair[i] and abs(p.x)>.216 and .80<p.z<1.22):FIXE.add(i);w.clear();w['pelvis']=1
        elif not w:w['pelvis']=1
    if sum(w.values())<1e-6:w.clear();w['spine_03' if p.z>1.2 else 'pelvis' if p.z>zc-.05 else 'thigh_'+s]=1
    if p.z>1.66 or ('cheveux' in R and p.y>.085 and p.z>R['cheveux']):w.clear();w['head']=1
    t_=sum(w.values()) or 1;L=sorted(w.items(),key=lambda x:-x[1])[:4];t_=sum(x for _,x in L);W[i]={n:x/t_ for n,x in L}
# lissage léger des poids le long du maillage
N=[[] for _ in W]
for ed in me.edges:a,b=ed.vertices;N[a].append(b);N[b].append(a)
for _ in range(2):
    W2=[]
    for i,w in enumerate(W):
        z=dict((n,x*2) for n,x in w.items())
        for j in N[i]:
            for n,x in W[j].items():z[n]=z.get(n,0)+x*1.0/len(N[i])*1.5
        L=sorted(z.items(),key=lambda x:-x[1])[:4];q=sum(x for _,x in L);W2.append({n:x/q for n,x in L})
    W=W2
import bmesh                                # faces qui soudaient l'antenne ou un étui au bras : retirées
bm=bmesh.new();bm.from_mesh(me);x_=[f for f in bm.faces if any(v.index in FIXE for v in f.verts) and any(v.index in BRAS for v in f.verts)];print('faces de soudure retirées',len(x_));bmesh.ops.delete(bm,geom=x_,context='FACES_ONLY');bm.to_mesh(me);bm.free()
o.vertex_groups.clear();gr={n:o.vertex_groups.new(name=n) for n,_,_ in CH}
for i,w in enumerate(W):
    for n,x in w.items():gr[n].add([i],x,'REPLACE')
if 'etui' in R:                             # sous les bras, le tissu étiré entre manche et gilet prend la couleur du gilet
    uv=me.uv_layers[0].data;n_=0;tb=[sum(x for n,x in w.items() if bras(n)) for w in W]
    lv={}
    for f in me.polygons:
        for l,i in zip(f.loop_indices,f.vertices):lv.setdefault(i,l)
    vs=[i for i in lv if not clair[i] and 1.1<me.vertices[i].co.z<1.45 and abs(me.vertices[i].co.x)<.15];cs=np.array([np.median(SO[i],axis=0) for i in vs]);marine=uv[lv[vs[int(np.argmin(np.abs(cs-np.median(cs,axis=0)).sum(1)))]]].uv.copy()   # un point du gilet, de couleur moyenne
    from mathutils.bvhtree import BVHTree
    arb=BVHTree.FromPolygons([v.co.copy() for v in me.vertices],[list(f.vertices) for f in me.polygons])
    def visible(f):                         # bras baissés, voit-on cette face de devant, de derrière ou de côté ?
        n=f.normal;c=f.center+n*.002;sg=1 if c.x>0 else -1
        return any(n.dot(d)>.05 and arb.ray_cast(c,d,2)[0] is None for d in (V(t).normalized() for t in ((0,-1,.1),(0,1,.1),(sg*.5,-1,.1),(sg*.5,1,.1),(-sg*.4,-1,.1),(-sg*.4,1,.1),(sg,-.6,.1),(sg,.6,.1),(sg,0,.1))))
    for f in me.polygons:
        q=[tb[i] for i in f.vertices]
        if max(q)-min(q)>.22 and 1.10<f.center.z<1.47 and abs(f.center.x)<.235 and not any(peau[i] for i in f.vertices) and (f.center.z<1.36 or not all(clair[i] for i in f.vertices)) and not visible(f):
            n_+=1
            for k in f.loop_indices:uv[k].uv=marine
    print('faces de soudure recolorées',n_)
pl=[x for x in bpy.data.objects if x.type=='MESH' and x is not o]
KV=KDTree(len(me.vertices))
for v in me.vertices:KV.insert(v.co,v.index)
KV.balance()
for q in pl:
    if '_plaque' in q.name:q.vertex_groups.new(name='spine_03').add(range(len(q.data.vertices)),1,'REPLACE');continue
    for v in q.data.vertices:               # écussons : suivent la manche
        for n,x in W[KV.find(v.co)[1]].items():(q.vertex_groups.get(n) or q.vertex_groups.new(name=n)).add([v.index],x,'REPLACE')
# ---- pose neutre : doigts redressés, pour que le jeu les replie lui-même ----
bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='POSE');pb=rig.pose.bones
def viser(n,d,k):
    bpy.context.view_layer.update();b=pb[n];a=(b.tail-b.head).normalized();q=Quaternion().slerp(a.rotation_difference(d),k);m=b.matrix.copy();h=m.translation.copy();m=(q.to_matrix()@m.to_3x3()).to_4x4();m.translation=h;b.matrix=m
for s in 'lr':
    for d in ('index','middle','ring','pinky'):
        ax=(P['middle_01_'+s]-P['hand_'+s]).normalized()
        for i,k in ((1,.62),(2,.70),(3,.75)):viser(f'{d}_0{i}_{s}',ax if i==1 else (pb[f'{d}_0{i-1}_{s}'].tail-pb[f'{d}_0{i-1}_{s}'].head).normalized(),k)
bpy.context.view_layer.update();bpy.ops.object.mode_set(mode='OBJECT')
for m in [m for m in o.modifiers if m.type=='ARMATURE']:o.modifiers.remove(m)
bpy.ops.object.select_all(action='DESELECT')
for q in pl:q.select_set(True)
o.select_set(True);bpy.context.view_layer.objects.active=o
for q in pl:q.data.uv_layers[0].name=me.uv_layers[0].name
bpy.ops.object.join();a=o.modifiers.new('A','ARMATURE');a.object=rig;bpy.ops.object.modifier_apply(modifier='A')
bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='POSE');bpy.ops.pose.armature_apply();bpy.ops.object.mode_set(mode='OBJECT')
o.parent=rig;a=o.modifiers.new('Armature','ARMATURE');a.object=rig;o.data.name=NOM
if 'echelle' in R:                          # taille du personnage
    rig.scale=(R['echelle'],)*3;bpy.ops.object.select_all(action='DESELECT');o.select_set(True);rig.select_set(True);bpy.context.view_layer.objects.active=rig;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
bpy.ops.wm.save_as_mainfile(filepath=S+NOM+'_meshy_os.blend');bpy.ops.object.select_all(action='DESELECT');o.select_set(True);rig.select_set(True)
bpy.data.images['normales'].scale(1024,1024);f=S+NOM+'.glb';bpy.ops.export_scene.gltf(filepath=f,export_format='GLB',use_selection=True,export_animations=False,export_morph=False,export_image_format='WEBP',export_image_quality=78,export_yup=True,export_skins=True,export_influence_nb=4)
print(NOM,os.path.getsize(f)//1024,'Ko')
