# Armes, menottes et mains gantées (vue à la première personne). Origine : creux de la main ; canon vers +z, haut vers +y.
# Reprend les outils de modélisation de decor.py (tout ce qui précède ses textures).
import os
_d=os.path.join(os.path.dirname(os.path.abspath(__file__)),'decor.py');exec(open(_d).read().split('# ---------------------------------------------------------------- textures')[0])
acier=mat('acier_arme','#24272d',.38,.75);poly=mat('polymere','#15171b',.62);chrome=mat('chrome','#c3c8cf',.22,1);jaune=mat('taser_jaune','#f2c418',.45);gant=mat('gant','#14161c',.8);couture=mat('gant_couture','#262a33',.85);peau=mat('peau_avant_bras','#cf9d7c',.6);noir=mat('trou_arme','#030304',1);vert=mat('ecran','#9cff7a',.4,em='#7dff5a')
X=math.pi/2
def crosse(o,m,l,h,p):
    o.boite(l,h,p,m,0,-.022,-.020,.009,('x',.22),seg=3)
    for s in (-1,1):
        for i in range(5):o.boite(.002,.004,p*.62,poly,s*l/2,-.052+i*.013,-.026+i*.003,.0008,('x',.22),seg=1)
def pistolet():
    o=Obj('pistolet')
    o.boite(.027,.029,.184,acier,0,.056,.044,.005,seg=3)                               # culasse
    o.boite(.0255,.020,.148,poly,0,.0335,.052,.004)                                    # carcasse
    o.boite(.020,.006,.050,poly,0,.0215,.100,.0015)                                    # rail
    for i in range(3):o.boite(.022,.003,.004,noir,0,.0185,.086+i*.013)
    for s in (-1,1):
        for i in range(7):o.boite(.0012,.021,.0022,noir,s*.0135,.056,-.040+i*.0052)    # stries d'armement
        o.boite(.003,.007,.026,acier,s*.0135,.034,.012,.001)
    o.boite(.0012,.013,.030,noir,-.0134,.062,.052)                                     # fenêtre d'éjection
    o.cyl(.0072,.0072,.006,acier,0,.058,.1375,20,('x',X));o.cyl(.0048,.0048,.007,noir,0,.058,.1378,16,('x',X))
    o.boite(.004,.006,.008,acier,0,.0735,.126,.001);o.boite(.003,.003,.001,chrome,0,.0745,.1215)
    for s in (-1,1):o.boite(.006,.007,.008,acier,s*.006,.0735,-.038,.001);o.boite(.0025,.0025,.001,chrome,s*.006,.0745,-.0425)
    o.boite(.008,.012,.008,acier,0,.050,-.052,.002,('x',-.4))                          # chien
    crosse(o,poly,.029,.108,.050)
    o.boite(.030,.008,.054,poly,0,-.077,-.033,.003,('x',.22))                          # talon du chargeur
    o.tube([(0,.026,.066),(0,.004,.066),(0,-.006,.056),(0,-.008,.036),(0,-.004,.010)],.0036,poly,10)
    o.tube([(0,.026,.034),(0,.012,.038),(0,.002,.034)],[.004,.0035,.003],acier,8)
    ao(o.objet(35),.03,.55,False)
def taser():
    o=Obj('taser')
    o.boite(.040,.046,.120,jaune,0,.050,.024,.010,seg=3);o.boite(.034,.016,.105,poly,0,.076,.018,.005)
    o.boite(.043,.044,.030,poly,0,.049,.096,.006)                                      # cartouche
    for s in (-1,1):o.boite(.018,.034,.003,jaune,s*.010,.049,.1115,.001);o.boite(.002,.010,.032,noir,s*.0203,.052,.020,.0005)
    for y in (.041,.058):o.cyl(.0035,.0035,.004,noir,0,y,.1135,12,('x',X))
    o.boite(.020,.014,.002,vert,0,.060,-.037,.0004);o.cyl(.004,.004,.006,noir,0,.030,.108,12,('x',X))
    crosse(o,poly,.033,.104,.048);o.boite(.034,.012,.054,jaune,0,-.074,-.032,.004,('x',.22))
    o.tube([(0,.030,.070),(0,.004,.068),(0,-.006,.056),(0,-.007,.034),(0,-.003,.012)],.0042,jaune,10)
    o.tube([(0,.028,.034),(0,.012,.038),(0,.003,.034)],[.005,.0045,.004],poly,8)
    ao(o.objet(35),.03,.6,False)
def menottes():
    o=Obj('menottes')
    for s in (-1,1):
        P=[(s*.058+.034*math.cos(a),.034*math.sin(a),0) for a in [2*math.pi*i/28 for i in range(29)]]
        for z in (-.004,.004):o.tube([(x,y,z) for x,y,_ in P],.0036,chrome,8)
        o.boite(.020,.022,.014,chrome,s*.030,0,0,.003)
    for i in range(3):
        c=(i-1)*.013;v=i%2
        o.tube([(c+.009*math.cos(a),0 if v else .005*math.sin(a),.005*math.sin(a) if v else 0) for a in [2*math.pi*k/14 for k in range(15)]],.0018,chrome,6)
    ao(o.objet(50),.03,.6,False)
def mains():
    """Mains gantées qui tiennent l'arme, et avant-bras nus (manches courtes)."""
    o=Obj('mains')
    o.boite(.032,.088,.040,gant,-.030,-.012,-.030,.014,('x',.22),seg=4)                # paume droite
    o.boite(.046,.080,.026,gant,-.004,-.014,-.054,.012,('x',.22),seg=4)
    for i in range(3):
        y=-.002-i*.023;z=.014-i*.005;o.tube([(-.040,y,z-.026),(-.030,y,z+.010),(0,y,z+.018),(.026,y,z+.008)],[.0115,.0115,.0112,.0095],gant,12)
        o.tube([(.048,y-.004,z-.022),(.038,y-.004,z+.016),(.006,y-.004,z+.031),(-.026,y-.004,z+.024)],[.012,.0118,.0112,.0095],gant,12)
    o.tube([(-.034,.022,-.024),(-.022,.030,.016),(-.018,.030,.056)],[.011,.0105,.008],gant,12)  # index droit le long de la carcasse
    o.tube([(-.026,.022,-.050),(-.020,.036,-.020),(-.018,.038,.012)],[.013,.0115,.009],gant,12) # pouces
    o.boite(.030,.082,.044,gant,.036,-.018,-.026,.014,('x',.22),seg=4)
    o.tube([(.034,.016,-.040),(.024,.026,-.004),(.020,.028,.034)],[.013,.0115,.009],gant,12)
    for s,x in ((-1,-.022),(1,.036)):
        a=(x,-.036,-.052);b=(x+s*.040,-.082,-.140);c=(x+s*.120,-.170,-.330);d=(x+s*.170,-.230,-.460)
        o.tube([a,((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),b],[.030,.031,.034],gant,18);o.tube([(b[0]-s*.003,b[1]+.004,b[2]+.008),(b[0]+s*.003,b[1]-.004,b[2]-.010)],.0365,couture,18)
        o.tube([b,c,d],[.030,.040,.044],peau,18)
    ao(o.objet(60),.05,.55,False)
pistolet();taser();menottes();mains()
bpy.ops.export_scene.gltf(filepath=O+'armes.glb',export_format='GLB',export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_animations=False)
print(os.path.getsize(O+'armes.glb')//1024,'Ko')
