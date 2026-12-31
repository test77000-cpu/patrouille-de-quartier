"""Voiture de gendarmerie, étape 1 : modèle Meshy (fichier .glb d'origine) -> maillage léger aux dimensions réelles, textures recalculées.
python meshy_voiture_1.py source.glb"""
import bpy,bmesh,sys,os,math,numpy as np
from mathutils import Matrix
SRC=sys.argv[1];ICI=os.path.dirname(os.path.abspath(__file__));S=os.path.join(ICI,'sortie','')
ECH=2.395                                   # 4,55 m de long
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=SRC);sc=bpy.context.scene
h=[x for x in bpy.data.objects if x.type=='MESH'][0];bpy.context.view_layer.objects.active=h;h.select_set(True);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bm=bmesh.new();bm.from_mesh(h.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6)
bm.transform(Matrix.Scale(ECH,4)@Matrix.Rotation(math.pi/2,4,'Z'));z0=min(v.co.z for v in bm.verts)   # l'avant regarde vers -Y
for v in bm.verts:v.co.z-=z0
bm.to_mesh(h.data);bm.free();h.data.polygons.foreach_set('use_smooth',[True]*len(h.data.polygons))
if h.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
# caisse et roues allégées séparément
b=h.copy();b.data=h.data.copy();sc.collection.objects.link(b);bpy.ops.object.select_all(action='DESELECT');b.select_set(True);bpy.context.view_layer.objects.active=b
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.separate(type='LOOSE');bpy.ops.object.mode_set(mode='OBJECT')
L=[x for x in sc.objects if x.type=='MESH' and x is not h]
for o in L:
    n=len(o.data.polygons);but=36000 if n>300000 else 2600 if n>25000 else 700
    bpy.context.view_layer.objects.active=o;m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,but/n);bpy.ops.object.modifier_apply(modifier='d');print('piece',n,'->',len(o.data.polygons))
bpy.ops.object.select_all(action='DESELECT')
for o in L:o.select_set(True)
b=max(L,key=lambda o:len(o.data.polygons));bpy.context.view_layer.objects.active=b;bpy.ops.object.join()
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.0012,area_weight=.3);bpy.ops.object.mode_set(mode='OBJECT')
T=2048;mb=bpy.data.materials.new('caisse');mb.use_nodes=True;b.data.materials.clear();b.data.materials.append(mb);nt=mb.node_tree
def cible(nom,flot=False,data=False):
    i=bpy.data.images.new(nom,T,T,float_buffer=flot);i.colorspace_settings.name='Non-Color' if data else 'sRGB';n=nt.nodes.new('ShaderNodeTexImage');n.image=i;nt.nodes.active=n;return i,n
sc.render.engine='CYCLES';sc.cycles.samples=1;sc.cycles.use_denoising=False
mh=h.data.materials[0];nh=mh.node_tree;ps=[n for n in nh.nodes if n.type=='BSDF_PRINCIPLED'][0];so=[n for n in nh.nodes if n.type=='OUTPUT_MATERIAL'][0];em=nh.nodes.new('ShaderNodeEmission')
def cuire(typ,e=.012,r=.03):
    bpy.ops.object.select_all(action='DESELECT');h.select_set(True);b.select_set(True);bpy.context.view_layer.objects.active=b
    bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=e,max_ray_distance=r,margin=6)
R={}
R['normales'],_=cible('normales',data=True);cuire('NORMAL')
nh.links.new(em.outputs[0],so.inputs['Surface'])
def source(nom):
    for l in list(em.inputs['Color'].links):nh.links.remove(l)
    k=ps.inputs[nom]
    if k.links:nh.links.new(k.links[0].from_socket,em.inputs['Color'])
    else:v=k.default_value;em.inputs['Color'].default_value=(v,v,v,1) if isinstance(v,float) else v
source('Base Color');R['secours'],_=cible('secours');cuire('EMIT',.04,.1);R['couleur'],_=cible('couleur');cuire('EMIT')
source('Roughness');R['rugueux'],_=cible('rugueux',data=True);cuire('EMIT');source('Metallic');R['metal'],_=cible('metal',data=True);cuire('EMIT')
geo=nt.nodes.new('ShaderNodeNewGeometry');e2=nt.nodes.new('ShaderNodeEmission');o2=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0];nt.links.new(e2.outputs[0],o2.inputs['Surface']);h.hide_render=True
for nom,sortie in (('position','Position'),('direction','True Normal')):
    nt.links.new(geo.outputs[sortie],e2.inputs['Color']);R[nom],_=cible(nom,True,True);bpy.ops.object.select_all(action='DESELECT');b.select_set(True);bpy.context.view_layer.objects.active=b;bpy.ops.object.bake(type='EMIT',margin=0)
A={k:np.array(i.pixels[:],dtype=np.float32).reshape(T,T,4) for k,i in R.items()};trou=A['couleur'][...,:3].max(2)<.004;A['couleur'][trou]=A['secours'][trou];del A['secours']
np.savez(S+'voiture.npz',**{k:v[...,:3] if k not in('rugueux','metal') else v[...,0] for k,v in A.items()},plein=A['position'][...,3]>0)
bpy.data.objects.remove(h);b.name='voiture_maille';mb.node_tree.nodes.clear()
for i in list(bpy.data.images):bpy.data.images.remove(i)
bpy.ops.outliner.orphans_purge(do_recursive=True);bpy.ops.wm.save_as_mainfile(filepath=S+'voiture_1.blend')
