import os,sys
# MPFB_EXTENSIONS : dossier contenant user_default/mpfb (= src/mpfb du dépôt makehumancommunity/mpfb2)
os.environ['BLENDER_USER_EXTENSIONS']=os.environ['MPFB_EXTENSIONS']
import bpy,addon_utils
bpy.ops.wm.read_factory_settings(use_empty=True)
if 'user_default' not in [r.module for r in bpy.context.preferences.extensions.repos]:
    bpy.context.preferences.extensions.repos.new(name='User Default',module='user_default')
P='bl_ext.user_default.mpfb'
assert addon_utils.enable(P,default_set=True), 'mpfb non chargé'
import importlib
def I(m,k): return getattr(importlib.import_module(P+'.services.'+m),k)
HumanService=I('humanservice','HumanService');TargetService=I('targetservice','TargetService')
ExportService=I('exportservice','ExportService');ObjectService=I('objectservice','ObjectService')
# MAKEHUMAN_DATA : dossier data de MakeHuman 1.1 (paquet Debian/Ubuntu makehuman-data), préparé par preparer.py
D=os.path.join(os.environ['MAKEHUMAN_DATA'],'');MPFB=os.path.join(os.environ['MPFB_EXTENSIONS'],'user_default','mpfb','')
