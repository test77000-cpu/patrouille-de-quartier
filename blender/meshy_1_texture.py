"""Étape 1 : modèle Meshy (fichier .glb d'origine) -> maillage léger redressé, textures recalculées, inscriptions refaites.
python meshy_1_texture.py source.glb chef"""
import bpy,bmesh,sys,os,math,numpy as np
from mathutils import Vector,Matrix
from PIL import Image,ImageDraw,ImageFont
SRC,NOM=sys.argv[1:3];ICI=os.path.dirname(os.path.abspath(__file__));S=os.path.join(ICI,'sortie','');sys.path.insert(0,ICI)
from meshy_reglages import REGLAGES;R=REGLAGES[NOM]
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=SRC);sc=bpy.context.scene
h=[x for x in bpy.data.objects if x.type=='MESH'][0];bpy.context.view_layer.objects.active=h;h.select_set(True);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bm=bmesh.new();bm.from_mesh(h.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6);z0=min(v.co.z for v in bm.verts)
for v in bm.verts:v.co.z-=z0;v.co=R['redresse'](v.co)
bm.to_mesh(h.data);bm.free()
for p in h.data.polygons:p.use_smooth=True
if h.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
b=h.copy();b.data=h.data.copy();sc.collection.objects.link(b);bpy.ops.object.select_all(action='DESELECT');b.select_set(True);bpy.context.view_layer.objects.active=b
m=b.modifiers.new('d','DECIMATE');m.ratio=R['triangles']/len(b.data.polygons);bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.0015,area_weight=.2);bpy.ops.object.mode_set(mode='OBJECT')
print('triangles',len(b.data.polygons))
T=2048;mb=bpy.data.materials.new(NOM);mb.use_nodes=True;b.data.materials.clear();b.data.materials.append(mb);nt=mb.node_tree
def cible(nom,flot=False,data=False):
    i=bpy.data.images.new(nom,T,T,float_buffer=flot);i.colorspace_settings.name='Non-Color' if data else 'sRGB';n=nt.nodes.new('ShaderNodeTexImage');n.image=i;nt.nodes.active=n;return i,n
sc.render.engine='CYCLES';sc.cycles.samples=1;sc.cycles.use_denoising=False;sc.render.bake.margin=8
# couleur : la matière d'origine devient émissive, puis est projetée sur le maillage léger
mh=h.data.materials[0];nh=mh.node_tree;ps=[n for n in nh.nodes if n.type=='BSDF_PRINCIPLED'][0];so=[n for n in nh.nodes if n.type=='OUTPUT_MATERIAL'][0];em=nh.nodes.new('ShaderNodeEmission')
nh.links.new(ps.inputs['Base Color'].links[0].from_socket,em.inputs['Color'])
def cuire(typ,e=.006,r=.014,**k):
    bpy.ops.object.select_all(action='DESELECT');h.select_set(True);b.select_set(True);bpy.context.view_layer.objects.active=b
    bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=e,max_ray_distance=r,margin=8,**k)
norm,nn=cible('normales',data=True);cuire('NORMAL')
nh.links.new(em.outputs[0],so.inputs['Surface']);secours,_=cible('secours');cuire('EMIT',.02,.05);coul,nc=cible('couleur');cuire('EMIT')
# position de chaque pixel, pour repeindre les inscriptions au bon endroit
geo=nt.nodes.new('ShaderNodeNewGeometry');e2=nt.nodes.new('ShaderNodeEmission');nt.links.new(geo.outputs['Position'],e2.inputs['Color']);o2=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0];pb=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0];nt.links.new(e2.outputs[0],o2.inputs['Surface'])
pos,_=cible('position',True,True);h.hide_render=True;bpy.ops.object.select_all(action='DESELECT');b.select_set(True);bpy.context.view_layer.objects.active=b;bpy.ops.object.bake(type='EMIT',margin=0)
P=np.array(pos.pixels[:]).reshape(T,T,4);C=np.array(coul.pixels[:]).reshape(T,T,4);N=np.array(norm.pixels[:]).reshape(T,T,4);C2=np.array(secours.pixels[:]).reshape(T,T,4);trou=C[...,:3].max(2)<.004;C[trou]=C2[trou];print('trous comblés',int((trou&(P[...,3]>0)).sum()))
# les inscriptions déformées sont effacées ; de vraies plaques, nettes, sont posées par-dessus à la fin
for cx,cz,l,ha,sens,fond in R['efface']:
    k=(abs(P[...,0]-cx)<l/2)&(abs(P[...,2]-cz)<ha/2)&(P[...,1]*sens<R['axe_y']*sens-.05)&(P[...,3]>0)
    if fond is None:                        # couleur moyenne du tissu juste autour
        z=(abs(P[...,0]-cx)<l*.62)&(abs(P[...,2]-cz)<ha*.75)&(P[...,1]*sens<-.05)&(P[...,3]>0)&~k;c=np.median(C[z][:,:3],axis=0)
    C[k,:3]=c*(1+(np.random.RandomState(2).rand(int(k.sum()),1)-.5)*.05);N[k,:3]=N[k,:3]*.25+np.array([.5,.5,1])*.75;print('efface',int(k.sum()),c)
if 'ecussons' in R:                         # écussons illisibles : effacés, de vrais sont posés à la fin
    y,z=R['ecussons'];a=(abs(P[...,0])>.2)&(P[...,3]>0);k=a&(abs(P[...,1]-y)<.064)&(abs(P[...,2]-z)<.062);v=a&~k&(abs(P[...,1]-y)<.075)&(abs(P[...,2]-z)<.072)&(C[...,2]>.6);c=np.median(C[v][:,:3],axis=0);C[k,:3]=c;N[k,:3]=N[k,:3]*.2+np.array([.5,.5,1])*.8;print('ecussons',int(k.sum()),c)
if R.get('ceinture_noire'):                 # ceinturon bleu -> noir, comme celui des autres
    k=(P[...,2]>.94)&(P[...,2]<1.07)&(C[...,2]>.30)&(C[...,2]-C[...,0]>.12)&(C[...,0]<.36)&(P[...,3]>0);C[k,:3]=.05+C[k,:3].mean(1,keepdims=True)*.22;print('ceinturon',int(k.sum()))
if 'polo' in R:k=(C[...,2]>.75)&(C[...,2]-C[...,0]>.12);C[k,:3]*=np.array(R['polo'])
m_=C[...,:3].max(2,keepdims=True);C[...,:3]*=1+.3*np.clip((.36-m_)/.12,0,1)*(C[...,0:1]<=C[...,2:3]+.03)   # le marine se détache mieux à la lumière du jeu
coul.pixels[:]=C.ravel();norm.pixels[:]=N.ravel()
nt.links.new(pb.outputs[0],o2.inputs['Surface']);nt.links.new(nc.outputs['Color'],pb.inputs['Base Color']);k=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(nn.outputs['Color'],k.inputs['Color']);nt.links.new(k.outputs['Normal'],pb.inputs['Normal'])
pb.inputs['Roughness'].default_value=.72;pb.inputs['Metallic'].default_value=0;mb.use_backface_culling=True
for i in (coul,norm):i.filepath_raw=S+f'{NOM}_{i.name}.png';i.file_format='PNG';i.save();i.pack()
bpy.data.objects.remove(h);b.name=NOM+'_maille'
# ---- plaques ----
from types import SimpleNamespace
from mathutils.bvhtree import BVHTree
T=S+'tex_meshy/';os.makedirs(T,exist_ok=True)
def objet(nom,bm,m):
    me=bpy.data.meshes.new(nom);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(nom,me);sc.collection.objects.link(o);me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    return o
def etiquette(nom,txt,fond,encre,w=512,h=128):
    im=Image.new('RGB',(w,h),fond);d=ImageDraw.Draw(im);s=h
    while True:
        f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s);q=d.textbbox((0,0),txt,font=f)
        if q[2]-q[0]<w*.93 and q[3]-q[1]<h*.7:break
        s-=2
    d.text(((w-q[2]-q[0])/2,(h-q[3]-q[1])/2),txt,font=f,fill=encre);im.save(T+nom+'.png')
import uniforme as U
def matiere(nom,f,alpha=False):
    m=bpy.data.materials.new(nom);m.use_nodes=True;n=m.node_tree;p=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(f);t.image.pack();n.links.new(t.outputs['Color'],p.inputs['Base Color']);p.inputs['Roughness'].default_value=.6;m.use_backface_culling=not alpha
    if alpha:r=n.nodes.new('ShaderNodeMath');r.operation='ROUND';n.links.new(t.outputs['Alpha'],r.inputs[0]);n.links.new(r.outputs[0],p.inputs['Alpha'])
    return m
marque=matiere('marque',U.bande_nom('marque',110));insigne=matiere('insigne',U.dessin('insigne',96,128,lambda d:U.grenade(d,192,400,92,'#e6e9f0')),True)
arb=BVHTree.FromPolygons([v.co.copy() for v in b.data.vertices],[list(p.vertices) for p in b.data.polygons])
for i,(cx,cz,l,ha,sens,g) in enumerate(R['plaques']):U.coque(NOM+'_plaque%d'%i,arb,U.plan((cx,R['axe_y'],cz),(0,-sens,0),l,ha),.002 if g else .005,insigne if g else marque,N=3 if g else 12,M=3)
if 'ecussons' in R:
    y,z=R['ecussons']
    for sg,n,m,l,ha in ((1,'ecu',matiere('ecu',U.dessin('ecu',128,152,U.badge_ecu),True),.072,.086),(-1,'rond',matiere('rond',U.dessin('rond',128,128,U.badge_rond),True),.078,.078)):U.coque(f'{NOM}_{n}',arb,U.plan((sg*.26,y,z),(sg,0,0),l,ha),.002,m,N=6,M=6,portee=.2)
for x in list(bpy.data.images):
    if x not in (coul,norm) and not x.name.startswith(('marque','insigne','ecu','rond')):bpy.data.images.remove(x)
bpy.ops.outliner.orphans_purge(do_recursive=True);bpy.ops.wm.save_as_mainfile(filepath=S+NOM+'_meshy.blend')
