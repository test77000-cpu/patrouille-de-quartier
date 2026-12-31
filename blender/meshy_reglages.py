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
   ring=[(232,205,395),(285,210,500),(355,208,550),(420,205,590)],pinky=[(215,140,405),(280,142,470),(335,146,507),(392,150,540)],thumb=[(340,310,215),(405,395,320),(440,415,410),(457,435,488)])))}
