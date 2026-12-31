"""Mesures propres à chaque modèle Meshy : redressement, inscriptions et articulations (mètres, repère du fichier d'origine, pieds à z=0)."""
import math
from mathutils import Vector
def redresseur(cx,cy,deg):
    """remet le corps de face ; la tête, déjà de face, ne tourne pas"""
    def f(p):
        k=1-min(1,max(0,(p.z-1.56)/.10));a=math.radians(deg)*(k*k*(3-2*k));x,y=p.x-cx,p.y-cy
        return Vector((x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a),p.z))
    return f
REGLAGES={'chef':dict(triangles=38000,redresse=redresseur(.022,.03,11),axe_y=0,
 # à effacer : centre x, centre z, largeur, hauteur, face (1 devant, -1 dos), couleur (None = tissu voisin)
 efface=[(-.068,1.418,.17,.125,1,None),(0,1.418,.30,.10,-1,None)],
 # plaques : centre x, centre z, largeur, hauteur, face, grenade seule ?
 plaques=[(-.075,1.392,.140,.034,1,False),(-.075,1.436,.030,.040,1,True),(0,1.418,.285,.066,-1,False)],
 os=dict(pelvis=(.02,.022,.95),spine_01=(.022,.022,1.03),spine_02=(.023,.024,1.13),spine_03=(.024,.028,1.24),neck_01=(.026,.05,1.56),head=(.02,.005,1.65),sommet=(.014,-.01,1.82),
  D=dict(clavicle=(.0,.035,1.50),upperarm=(-.19,.085,1.47),lowerarm=(-.279,.13,1.19),hand=(-.3294,.0513,.948),thigh=(-.075,.03,.92),calf=(-.112,.052,.52),foot=(-.135,.095,.10),ball=(-.178,-.05,.03),orteil=(-.19,-.115,.02)),
  G=dict(clavicle=(.05,.03,1.50),upperarm=(.235,.0,1.47),lowerarm=(.315,.005,1.19),hand=(.336,-.097,.948),thigh=(.12,-.005,.92),calf=(.17,.002,.52),foot=(.213,.027,.10),ball=(.238,-.135,.03),orteil=(.243,-.205,.02)),
  # doigts de la main droite, relevés sur deux vues : (x de la vue de face, y de la vue de côté, hauteur) en pixels
  doigts=dict(index=[(290,335,380),(300,365,515),(345,383,580),(405,385,635)],middle=[(255,270,385),(290,285,510),(360,285,575),(425,280,622)],
   ring=[(232,205,395),(285,210,500),(355,208,550),(420,205,590)],pinky=[(215,140,405),(280,142,470),(335,146,507),(392,150,540)],thumb=[(340,310,215),(405,395,320),(440,415,410),(457,435,488)]))),
'collegue_g':dict(triangles=38000,redresse=lambda p:Vector(p),axe_y=0,echelle=.945,cheveux=1.60,
 etui=(1.12,.260),manche=(.17,-.03,.115,1.33,1.47),ecussons=(.048,1.422),   # étuis : hauteur max, limite avec le bras à 1,05 m ; manche : x min, y, y, z, z ; écussons : y, z
 efface=[(-.060,1.408,.15,.10,1,None),(0,1.419,.30,.10,-1,None)],
 plaques=[(-.062,1.390,.140,.034,1,False),(-.062,1.434,.030,.040,1,True),(0,1.419,.285,.066,-1,False)],
 os=dict(pelvis=(0,.015,.95),spine_01=(0,.010,1.03),spine_02=(0,.005,1.13),spine_03=(0,.012,1.24),neck_01=(0,.045,1.56),head=(0,.020,1.65),sommet=(0,-.01,1.82),origine_y=.13,
  D=dict(clavicle=(-.025,.035,1.50),upperarm=(-.186,.045,1.475),lowerarm=(-.267,.066,1.19),hand=(-.328,.007,.955),thigh=(-.095,.015,.92),calf=(-.125,.027,.52),foot=(-.155,.065,.10),ball=(-.170,-.07,.03),orteil=(-.175,-.145,.02)),
  G=dict(clavicle=(.025,.035,1.50),upperarm=(.186,.045,1.475),lowerarm=(.267,.066,1.19),hand=(.327,.007,.955),thigh=(.095,.015,.92),calf=(.125,.027,.52),foot=(.155,.065,.10),ball=(.170,-.07,.03),orteil=(.175,-.145,.02)),
  doigts=dict(index=[(255,435,355),(270,440,440),(297,432,515),(328,428,572)],middle=[(232,378,355),(262,388,465),(297,392,545),(328,392,615)],
   ring=[(225,318,355),(255,327,455),(292,328,530),(328,327,590)],pinky=[(235,255,355),(255,262,440),(285,270,500),(315,276,545)],thumb=[(335,390,200),(355,440,310),(378,478,400),(388,495,468)]))),
'collegue_d':dict(triangles=38000,redresse=lambda p:Vector(p),axe_y=0,ceinture_noire=True,etui=(1.12,.262),polo=(.93,.90,.90),
 efface=[(-.075,1.420,.16,.11,1,None),(0,1.432,.30,.07,-1,None)],
 plaques=[(-.075,1.400,.140,.034,1,False),(-.075,1.444,.030,.040,1,True),(0,1.428,.285,.066,-1,False)],
 os=dict(pelvis=(0,.015,.95),spine_01=(0,.012,1.03),spine_02=(0,.010,1.13),spine_03=(0,.015,1.24),neck_01=(0,.05,1.56),head=(0,.025,1.65),sommet=(0,-.01,1.82),origine_y=.06,
  D=dict(clavicle=(-.025,.035,1.50),upperarm=(-.212,.040,1.475),lowerarm=(-.296,.038,1.19),hand=(-.339,-.038,.955),thigh=(-.100,.015,.92),calf=(-.140,.022,.52),foot=(-.172,.050,.11),ball=(-.190,-.08,.03),orteil=(-.200,-.155,.02)),
  G=dict(clavicle=(.025,.035,1.50),upperarm=(.212,.040,1.475),lowerarm=(.290,.038,1.19),hand=(.336,-.038,.955),thigh=(.100,.015,.92),calf=(.137,.022,.52),foot=(.163,.050,.11),ball=(.181,-.08,.03),orteil=(.190,-.155,.02)),
  doigts=dict(index=[(245,455,375),(270,462,490),(318,445,560),(372,418,620)],middle=[(188,395,380),(218,392,495),(300,372,590),(380,338,645)],
   ring=[(185,322,385),(205,318,490),(270,312,565),(355,298,612)],pinky=[(190,250,385),(205,248,470),(245,247,535),(312,243,572)],thumb=[(345,360,200),(385,435,310),(395,435,400),(412,418,485)])))}
